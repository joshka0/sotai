import { rewriteLinksAfterMove, rebaseMovedLinks } from './content/relink.js';
import * as binaryPages from './content/binaryPages.js';
import path from 'node:path';
import type { PageMeta } from '../shared/contracts.js';
import { officeFormat } from '../shared/contracts.js';
import { badRequest, notFound, HttpError } from './errors.js';
import { HTML_ARTIFACT_MAX_BYTES } from '../shared/htmlArtifacts.js';
import * as storage from './storage.js';
import * as collab from './collab.js';
import { getAsset } from './assets.js';
import { queryOne } from './db/pool.js';
import { savedMeta } from './content/savedPage.js';

/**
 * Validates an uploaded file the way every file-page upload does and returns
 * its lowercase extension with the dot. Throws 400 for an unsupported name or
 * bytes that do not look like the claimed format (magic bytes: `%PDF-` for a
 * pdf, the ZIP signature for the OOXML formats).
 */
export function inspectFilePageUpload(filename: string, buffer: Buffer): string {
  if (/\.html$/i.test(filename)) {
    if (buffer.length > HTML_ARTIFACT_MAX_BYTES) throw new HttpError(413, 'HTML artifact exceeds 1 MiB');

    return '.html';
  }

  const isPdfName = /\.pdf$/i.test(filename);
  const office = officeFormat(filename);

  if (!isPdfName && !office) throw badRequest('expected a .pdf, .docx, .xlsx, .pptx or .html file');

  if (isPdfName) {
    // Magic-byte check (spec: "extension .pdf and magic bytes %PDF-") —
    // catches a mislabeled non-pdf before it's ever written to disk.
    if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw badRequest('not a valid pdf file (missing %PDF- header)');

    return '.pdf';
  }

  // Every OOXML format (docx/xlsx/pptx) is a ZIP archive — its magic
  // bytes are the ZIP local-file-header signature "PK\x03\x04".
  if (buffer.subarray(0, 4).toString('latin1') !== 'PK\x03\x04') throw badRequest('not a valid office file (missing PK zip header)');

  return `.${office}`;
}

export interface ReplaceFileResult {
  meta: PageMeta;
  /** The path the page had before; differs from meta.path when the extension changed. */
  previousPath: string;
  pathChanged: boolean;
  /** Commit that holds the version just replaced (what "Undo" restores); null when nothing changed or the page had no history. */
  previousRev: number | null;
}

/**
 * Any of the four file types is accepted for any file page (pdf <-> pptx is a
 * legitimate "the deck is now a PDF"); a different extension renames the file.
 */
export async function replaceFilePage(
  id: string,
  ext: string,
  bytes: Buffer,
  _author: { name: string; email: string },
  commitMessage?: (meta: PageMeta) => string,
): Promise<ReplaceFileResult> {
  const result = await binaryPages.replaceBinaryContent(id, () => binaryPages.storeFilePageBlob(ext, bytes, `file${ext}`), ext);

  if (result.moved.length) await rewriteLinksAfterMove(result.moved);
  // The replace's transaction indexed the page once its queue was released (ADR 0025 R6): read it now.
  const meta = await savedMeta(id, result.meta);

  return { ...result, meta, pathChanged: result.previousPath !== meta.path };
}

/** Restore an immutable blob reference as a new revision of the same page. */
export async function restoreFilePageVersion(id: string, revision: string, author: { name: string; email: string }): Promise<ReplaceFileResult> {
  const row = await queryOne<{ blob_sha256: string | null; artifact_sha256: string | null; path: string | null; properties: string }>(
    'SELECT blob_sha256, artifact_sha256, path, properties FROM page_versions WHERE page_id=$1 AND rev=$2', [id, Number(revision)]);

  if (!row?.path || (!row.blob_sha256 && !row.artifact_sha256)) throw notFound('file page history');
  let blob: binaryPages.BinaryReference;

  if (row.artifact_sha256) blob = { kind: 'artifact', sha256: row.artifact_sha256 };
  else if (row.blob_sha256) blob = { kind: 'asset', sha256: row.blob_sha256 };
  else throw notFound('file page history');

  if (blob.kind === 'asset' && !await getAsset(blob.sha256)) throw notFound('file');
  const result = await binaryPages.replaceBinaryContent(id, async () => blob, path.posix.extname(row.path), row.properties);

  if (result.moved.length) await rewriteLinksAfterMove(result.moved);
  const meta = await savedMeta(id, result.meta);

  return { ...result, meta, pathChanged: result.previousPath !== meta.path };
}
