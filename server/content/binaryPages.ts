/**
 * PDF and Office pages: an upload creates the identity row and the content
 * row; a replace commits a new blob. Each runs in an authorization transaction,
 * and the index writer derives title, search text, size and properties after
 * it (ADR 0025 R1).
 */
import { queueOcrAfterCommit } from '../ocr/store.js';
import path from 'node:path';
import { ulid } from 'ulidx';
import { putAsset, getAsset } from '../assets.js';
import { noteContentCommit, noteSpaceChange, transaction, transactionDb } from '../authorization/store.js';
import { recordRenamedPaths } from '../authorization/paths.js';
import { query, queryOne } from '../db/pool.js';
import { badRequest, conflict, notFound } from '../errors.js';
import { getBacklinks } from '../links.js';
import { translitSlug } from '../translit.js';
import { normalizeDirParam, requireEntry, spaceExists, toPageMeta, type SlugRenameMove } from '../storage.js';
import { uniqueRelPath, pagePathOccupied } from './pagePath.js';
import { CONTENT_COMMIT, insertVersion } from './pageContent.js';
import { requireHtmlArtifactsEnabled } from '../htmlArtifactSettings.js';
import { binaryPageKind } from '../htmlArtifacts.pure.js';
import { storeArtifactBlob } from '../htmlArtifactStore.js';

export type BinaryReference = { kind: 'asset'; sha256: string } | { kind: 'artifact'; sha256: string };

export async function storeFilePageBlob(ext: string, bytes: Buffer, filename: string): Promise<BinaryReference> {
  if (ext === '.html') {
    await requireHtmlArtifactsEnabled();

    return { kind: 'artifact', ...(await storeArtifactBlob(bytes)) };
  }

  const asset = await putAsset(bytes, { filename, mime: '' }, null);

  return { kind: 'asset', sha256: asset.sha256 };
}

export async function uploadFilePage(space: string, parent: string, filename: string, ext: string, bytes: Buffer) {
  if (!(await spaceExists(space))) throw notFound('space');

  return transaction(async () => {
    const blob = await storeFilePageBlob(ext, bytes, filename);
    const dir = normalizeDirParam(parent);
    const stem = translitSlug(filename.slice(0, -ext.length)) || 'document';
    const rel = await uniqueRelPath(space, dir, stem, ext);
    const id = ulid(), kind = binaryPageKind(ext);
    await query(`INSERT INTO pages_index (id, space_slug, path, kind, title, file_mtime) VALUES ($1,$2,$3,$4,$5,now())`,
      [id, space, rel, kind, path.posix.basename(rel)]);
    await query(`INSERT INTO page_content (page_id, space_slug, path, body, rev, blob_sha256, artifact_sha256)
      VALUES ($1,$2,$3,'',1,$4,$5)`, [id, space, rel, blob.kind === 'asset' ? blob.sha256 : null, blob.kind === 'artifact' ? blob.sha256 : null]);
    await insertVersion(transactionDb(), id, 1, '');
    noteContentCommit(id);
    noteSpaceChange(space);

    if (kind === 'pdf') queueOcrAfterCommit(id);

    return toPageMeta(await requireEntry(id));
  });
}

export async function readFilePageBytes(id: string): Promise<Buffer> {
  const row = await queryOne<{ blob_sha256: string | null }>(
    'SELECT blob_sha256 FROM page_content WHERE page_id = $1 AND NOT deleted', [id]);

  if (!row?.blob_sha256) throw notFound('file');
  const asset = await getAsset(row.blob_sha256);

  if (!asset) throw notFound('file');

  return asset.data;
}

/**
 * Replaces a file page's bytes with the blob that `newBlob` stores or names. Lock order (ADR 0045, amended
 * 2026-11-17): the page's `page_content` row first, then the blob. `newBlob` runs only after the page lock, because the
 * deferred blob collector of another transaction on this page locks the blob while it holds the page.
 */
export async function replaceBinaryContent(id: string, newBlob: () => Promise<BinaryReference>, ext?: string, properties?: string) {
  return transaction(async () => {
    const row = await queryOne<{ path: string; space_slug: string; rev: string; body: string; deleted: boolean }>(
      'SELECT path, space_slug, rev, body, deleted FROM page_content WHERE page_id = $1 FOR UPDATE', [id]);

    if (!row || row.deleted) throw notFound('page');
    const blob = await newBlob();
    const entry = await requireEntry(id);

    if (entry.kind !== 'pdf' && entry.kind !== 'office' && entry.kind !== 'artifact') throw badRequest('page is not a file');

    if (entry.kind === 'artifact') await requireHtmlArtifactsEnabled();

    if ((blob.kind === 'artifact') !== (entry.kind === 'artifact')) throw badRequest('file blob belongs to another store');

    if (ext && (ext === '.html') !== (entry.kind === 'artifact')) throw badRequest('HTML artifacts cannot change to another file kind');
    const oldExt = path.posix.extname(row.path);
    const newPath = ext ? row.path.slice(0, -oldExt.length) + ext : row.path;
    const moved: SlugRenameMove[] = [];

    if (newPath !== row.path) {
      if (await pagePathOccupied(row.space_slug, newPath)) throw conflict(`a page already exists at ${newPath}`);
      moved.push({ id, oldRelPath: row.path, newRelPath: newPath, backlinks: await getBacklinks(id) });
      await recordRenamedPaths(row.space_slug, [{ id, newRelPath: newPath }]);
    }

    const nextExt = path.posix.extname(newPath), rev = Number(row.rev) + 1;
    await query(`UPDATE page_content SET path=$2, blob_sha256=$3, rev=$4, properties=COALESCE($5,properties), artifact_sha256=$6, ${CONTENT_COMMIT} WHERE page_id=$1`, [id, newPath, blob.kind === 'asset' ? blob.sha256 : null, rev, properties ?? null, blob.kind === 'artifact' ? blob.sha256 : null]);
    // Identity and the file time only; a new extension is a key change, and the space's links resolve again (R3).
    await query(`UPDATE pages_index SET path=$2, kind=$3, file_mtime=(SELECT updated_at FROM page_content WHERE page_id=$1) WHERE id=$1`, [id, newPath, binaryPageKind(nextExt)]);

    if (newPath !== row.path) noteSpaceChange(row.space_slug);
    await insertVersion(transactionDb(), id, rev, row.body);
    noteContentCommit(id);

    if (nextExt === '.pdf') queueOcrAfterCommit(id);

    return { meta: toPageMeta(await requireEntry(id)), previousPath: row.path, previousRev: Number(row.rev), moved };
  });
}

export async function writeFilePageBytes(id: string, bytes: Buffer) {
  const entry = await requireEntry(id);
  await replaceBinaryContent(id, () => storeFilePageBlob(path.posix.extname(entry.relPath), bytes, entry.relPath));

  return toPageMeta(await requireEntry(id));
}
