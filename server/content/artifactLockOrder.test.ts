import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Client } from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { setUpTestSchema } from '../db/testSchema.js';
import { query } from '../db/pool.js';
import * as fixture from '../fixture.js';
import { replaceFilePage, restoreFilePageVersion } from '../filePages.js';
import { readArtifactBytes } from '../htmlArtifactStore.js';
import { readFilePageBytes, uploadFilePage, writeFilePageBytes } from './binaryPages.js';

// D1–D6 come from the independent failure list, not the implementation.
const author = { name: 'Editor', email: 'editor@acme.example' };
const original = Buffer.from('<p>Original artifact at acme.example</p>');
const replacement = Buffer.from('<p>Replaced artifact at acme.example</p>');
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const writers = ['replace', 'import'] as const;
type Writer = typeof writers[number];
let cleanup: (() => Promise<void>) | undefined;
let space: string;
let sequence = 0;

beforeAll(async () => {
  cleanup = await setUpTestSchema();
  await query('UPDATE instance_settings SET html_artifacts_enabled=true WHERE id=1');
  space = (await fixture.createSpace('Artifact lock order', null)).slug;
}, 30_000);

afterAll(async () => { await cleanup?.(); }, 30_000);

async function artifact() {
  return fixture.uploadFilePage(space, '', `artifact-${++sequence}.html`, '.html', original);
}

async function session() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not set');
  const schema = process.env.DB_SCHEMA;
  if (!schema || !/^test_[a-f0-9]+$/.test(schema)) throw new Error('An isolated test schema is required');
  const client = new Client({ connectionString, options: `-c search_path=${schema},public -c statement_timeout=8000` });
  await client.connect();
  return client;
}

async function write(writer: Writer, id: string, bytes: Buffer) {
  return writer === 'replace'
    ? replaceFilePage(id, '.html', bytes, author)
    : writeFilePageBytes(id, bytes);
}

async function settled<T>(promise: Promise<T>) {
  try {
    return { ok: true, value: await promise } as const;
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error : new Error(String(error)) } as const;
  }
}

async function waitForPageWait(observer: Client, holderPid: number) {
  // PostgreSQL confirms the schedule. No elapsed delay stands in for a row lock.
  await expect.poll(async () => {
    const result = await observer.query<{ pid: number }>(
      'SELECT pid FROM pg_stat_activity WHERE datname=current_database() AND $1=ANY(pg_blocking_pids(pid))', [holderPid]);
    return result.rows.length;
  }, { timeout: 4_000, interval: 10 }).toBe(1);
}

async function race(writer: Writer, bytes: Buffer) {
  const page = await artifact();
  const holder = await session();
  const observer = await session();
  let pending: ReturnType<typeof settled<Awaited<ReturnType<typeof write>>>> | undefined;
  try {
    await holder.query('BEGIN');
    const { rows: [backend] } = await holder.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    await holder.query('SELECT 1 FROM page_content WHERE page_id=$1 FOR UPDATE', [page.id]);
    await holder.query('UPDATE page_content SET properties=$2 WHERE page_id=$1', [page.id, 'owner: parallel-editor\n']);
    const orphan = Buffer.from(`Unreferenced upload ${page.id}`);
    await holder.query('INSERT INTO html_artifact_blobs(sha256,bytes) VALUES($1,$2)', [sha(orphan), orphan]);
    pending = settled(write(writer, page.id, bytes));
    await waitForPageWait(observer, backend.pid);
    const commit = await settled(holder.query('COMMIT'));
    const written = await pending;
    expect(commit.ok, commit.ok ? 'ordinary page update committed' : `ordinary page update: ${String(commit.error)}`).toBe(true);
    expect(written.ok, written.ok ? 'file writer succeeded' : `real file writer: ${String(written.error)}`).toBe(true);
    if (written.ok && writer === 'replace') {
      expect(written.value).toMatchObject({ previousPath: page.path, pathChanged: false, previousRev: 1, meta: { id: page.id, path: page.path, kind: 'artifact' } });
    }
    return { page, orphanHash: sha(orphan) };
  } finally {
    await holder.query('ROLLBACK');
    await pending;
    await holder.end();
    await observer.end();
  }
}

async function assertStoredRace(writer: Writer, bytes: Buffer) {
  const { page, orphanHash } = await race(writer, bytes);
  const [content] = await query<{ rev: number; properties: string; artifact_sha256: string; blob_sha256: string | null }>(
    'SELECT rev::integer AS rev,properties,artifact_sha256,blob_sha256 FROM page_content WHERE page_id=$1', [page.id]);
  expect(content).toMatchObject({ rev: 2, properties: 'owner: parallel-editor\n', artifact_sha256: sha(bytes), blob_sha256: null });
  const versions = await query<{ rev: number; properties: string; artifact_sha256: string; blob_sha256: string | null }>(
    'SELECT rev::integer AS rev,properties,artifact_sha256,blob_sha256 FROM page_versions WHERE page_id=$1 ORDER BY rev', [page.id]);
  expect(versions).toEqual([
    { rev: 1, properties: '', artifact_sha256: sha(original), blob_sha256: null },
    { rev: 2, properties: 'owner: parallel-editor\n', artifact_sha256: sha(bytes), blob_sha256: null },
  ]);
  expect(await readArtifactBytes(page.id)).toEqual(bytes);
  expect(await readArtifactBytes(page.id, 1)).toEqual(original);
  expect(await readArtifactBytes(page.id, 2)).toEqual(bytes);
  expect(await query('SELECT sha256 FROM html_artifact_blobs WHERE sha256=$1', [orphanHash])).toEqual([]);
  expect(await query(`SELECT r.sha256 FROM (
      SELECT artifact_sha256 AS sha256 FROM page_content WHERE artifact_sha256 IS NOT NULL
      UNION SELECT artifact_sha256 FROM page_versions WHERE artifact_sha256 IS NOT NULL
    ) r LEFT JOIN html_artifact_blobs b USING(sha256) WHERE b.sha256 IS NULL`)).toEqual([]);
  expect(await query(`SELECT b.sha256 FROM html_artifact_blobs b
    WHERE NOT EXISTS(SELECT 1 FROM page_content c WHERE c.artifact_sha256=b.sha256)
      AND NOT EXISTS(SELECT 1 FROM page_versions v WHERE v.artifact_sha256=b.sha256)`)).toEqual([]);
}

it('D1 same-byte replaceFilePage and an ordinary artifact page update both commit', async () => {
  await assertStoredRace('replace', original);
}, 15_000);

it('D2 same-byte writeFilePageBytes and an ordinary artifact page update both commit', async () => {
  await assertStoredRace('import', original);
}, 15_000);

it.each(writers)('D3 %s leaves the artifact blob unlocked while waiting for the page', async writer => {
  const page = await artifact();
  const holder = await session();
  const observer = await session();
  let pending: ReturnType<typeof settled<Awaited<ReturnType<typeof write>>>> | undefined;
  try {
    await holder.query('BEGIN');
    const { rows: [backend] } = await holder.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    await holder.query('SELECT 1 FROM page_content WHERE page_id=$1 FOR UPDATE', [page.id]);
    pending = settled(write(writer, page.id, original));
    await waitForPageWait(observer, backend.pid);
    await observer.query('BEGIN');
    const probe = await settled(observer.query('SELECT 1 FROM html_artifact_blobs WHERE sha256=$1 FOR UPDATE NOWAIT', [sha(original)]));
    await observer.query('ROLLBACK');
    expect(probe.ok, probe.ok ? 'blob row is available' : `page-blocked writer holds blob: ${String(probe.error)}`).toBe(true);
    if (probe.ok) expect(probe.value.rows).toHaveLength(1);
  } finally {
    await observer.query('ROLLBACK');
    await holder.query('ROLLBACK');
    const written = await pending;
    await holder.end();
    await observer.end();
    if (written) expect(written).toMatchObject({ ok: true });
  }
}, 15_000);

it('D3 upload of a new page with shared bytes does not wait for an existing page row', async () => {
  const page = await artifact();
  const holder = await session();
  let pending: ReturnType<typeof settled<Awaited<ReturnType<typeof uploadFilePage>>>> | undefined;
  try {
    await holder.query('BEGIN');
    await holder.query('SELECT 1 FROM page_content WHERE page_id=$1 FOR UPDATE', [page.id]);
    let finished = false;
    pending = settled(uploadFilePage(space, '', `new-${++sequence}.html`, '.html', original)).then(result => {
      finished = true;
      return result;
    });
    await expect.poll(() => finished, { timeout: 4_000, interval: 10 }).toBe(true);
    const result = await pending;
    expect(result).toMatchObject({ ok: true });
    if (!result.ok) throw result.error;
    const uploaded = result.value;
    expect(uploaded.id).not.toBe(page.id);
    expect(await readArtifactBytes(uploaded.id)).toEqual(original);
  } finally {
    await holder.query('ROLLBACK');
    await pending;
    await holder.end();
  }
}, 15_000);

it.each(writers)('D4 %s preserves both changes, both byte versions and complete references, and collects orphan bytes', async writer => {
  await assertStoredRace(writer, replacement);
}, 15_000);

it('D5 new artifact upload and restoration preserve answers, private bytes and revision history', async () => {
  const page = await artifact();
  expect(page).toMatchObject({ kind: 'artifact', path: `artifact-${sequence}.html` });
  expect(await readArtifactBytes(page.id)).toEqual(original);
  await replaceFilePage(page.id, '.html', replacement, author);
  const restored = await restoreFilePageVersion(page.id, '1', author);
  expect(restored).toMatchObject({ previousPath: page.path, pathChanged: false, previousRev: 2, meta: { id: page.id, path: page.path, kind: 'artifact' } });
  expect(await readArtifactBytes(page.id)).toEqual(original);
  const versions = await query<{ rev: number; artifact_sha256: string; blob_sha256: string | null }>(
    'SELECT rev::integer AS rev,artifact_sha256,blob_sha256 FROM page_versions WHERE page_id=$1 ORDER BY rev', [page.id]);
  expect(versions).toEqual([
    { rev: 1, artifact_sha256: sha(original), blob_sha256: null },
    { rev: 2, artifact_sha256: sha(replacement), blob_sha256: null },
    { rev: 3, artifact_sha256: sha(original), blob_sha256: null },
  ]);
  expect(await readArtifactBytes(page.id, 2)).toEqual(replacement);
});

it('D5 replacing a non-artifact file keeps its identity, public bytes and versions', async () => {
  const before = Buffer.from('%PDF-1.4\n% Original acme.example\n%%EOF');
  const after = Buffer.from('%PDF-1.4\n% Replacement acme.example\n%%EOF');
  const page = await fixture.uploadFilePage(space, '', 'report.pdf', '.pdf', before);
  const result = await replaceFilePage(page.id, '.pdf', after, author);
  expect(result).toMatchObject({ previousPath: 'report.pdf', pathChanged: false, previousRev: 1, meta: { id: page.id, path: 'report.pdf', kind: 'pdf' } });
  expect(await readFilePageBytes(page.id)).toEqual(after);
  expect(await query('SELECT rev::integer AS rev,blob_sha256,artifact_sha256 FROM page_versions WHERE page_id=$1 ORDER BY rev', [page.id])).toEqual([
    { rev: 1, blob_sha256: sha(before), artifact_sha256: null },
    { rev: 2, blob_sha256: sha(after), artifact_sha256: null },
  ]);
});

it('D6 ADR 0045 states the page-before-blob lock order for every writer and explains new uploads', async () => {
  const adr = await readFile(new URL('../../docs/adr/0045-html-artifacts.md', import.meta.url), 'utf8');
  const decision = adr.slice(adr.indexOf('### Lock order:'));
  expect(decision).toMatch(/Every writer[\s\S]*page_content[\s\S]*before[\s\S]*artifact blob/);
  expect(decision).toMatch(/file replace[\s\S]*import write/);
  expect(decision).toMatch(/Uploading a new page locks no existing page/);
});
