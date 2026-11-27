import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { setUpTestSchema } from '../db/testSchema.js';
import * as fixture from '../fixture.js';
import { query, queryOne } from '../db/pool.js';
import { startOcrWorker } from './worker.js';
import * as extractor from './extract.js';
import { recoverOcrJobs } from './store.js';
import { createOcrScratch } from './scratch.js';

let teardown: () => Promise<void>;

let space: string;

let stop: (() => Promise<void>) | undefined;

const scratch: string[] = [];

const log = { warn: () => {} };

beforeAll(async () => {
  teardown = await setUpTestSchema();
  const owner = await fixture.createUser({ email: 'ocr-worker@example.com', name: 'Owner', isAdmin: false });
  space = (await fixture.createSpace('OCR worker failures', owner.id)).slug;
});

afterEach(async () => {
  await stop?.(); stop = undefined;
  vi.restoreAllMocks();
  await query('DELETE FROM page_ocr');
  await query("UPDATE page_content SET deleted=true WHERE page_id IN (SELECT id FROM pages_index WHERE kind='pdf')");

  for (const dir of scratch.splice(0)) await fs.rm(dir, { recursive: true, force: true });
});

afterAll(async () => { await teardown(); });

const status = async (id: string) => (await queryOne<{ status: string; error: string | null }>('SELECT o.status,o.error FROM page_ocr o JOIN page_content c ON c.page_id=o.page_id AND c.blob_sha256=o.blob_sha256 WHERE o.page_id=$1', [id]));

async function pdf(name: string) {
  const bytes = await fs.readFile(new URL('../../docs/binary-matrix/fixtures/text.pdf', import.meta.url));

  return fixture.uploadFilePage(space, '', `${name}.pdf`, '.pdf', bytes);
}

async function done(id: string, expected: string) {
  await expect.poll(async () => (await status(id))?.status, { timeout: 20_000, interval: 100 }).toBe(expected);
}

it('sweeps once at startup instead of scanning every idle second', async () => {
  await query('CREATE TABLE ocr_sweep_calls (at timestamptz DEFAULT now())');
  await query(`CREATE FUNCTION count_ocr_sweep() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN INSERT INTO ocr_sweep_calls DEFAULT VALUES; RETURN NULL; END $$`);
  await query('CREATE TRIGGER count_ocr_sweep AFTER INSERT ON page_ocr FOR EACH STATEMENT EXECUTE FUNCTION count_ocr_sweep()');
  stop = startOcrWorker(log);
  await delay(3200);
  await stop(); stop = undefined;
  expect((await queryOne<{ count: number }>('SELECT count(*)::int AS count FROM ocr_sweep_calls'))?.count).toBe(1);
}, 10_000);

it('fails a missing asset finitely and processes the next PDF', async () => {
  const missing = await pdf('Missing asset');
  const sha = 'f'.repeat(64);
  await query("INSERT INTO assets(sha256,mime,size,filename) VALUES($1,'application/pdf',1,'missing.pdf')", [sha]);
  await query('UPDATE page_content SET blob_sha256=$2 WHERE page_id=$1', [missing.id, sha]);
  await recoverOcrJobs();
  const next = await pdf('After missing asset');
  stop = startOcrWorker(log);
  await done(missing.id, 'failed');
  await done(next.id, 'done');
  expect((await status(missing.id))?.error).toMatch(/asset.*unavailable/i);
}, 30_000);

// ADR 0025: an OCR result commits on its own; the index that follows fails and stays dirty for the sweeper.
it('a failing index after an OCR result does not fail the OCR or starve a later PDF', async () => {
  const broken = await pdf('Index failure');
  await query(`CREATE FUNCTION reject_ocr_index() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.id='${broken.id}' AND NEW.plain_text LIKE '%--- page%' THEN
      RAISE EXCEPTION 'controlled OCR index failure'; END IF; RETURN NEW; END $$`);
  await query('CREATE TRIGGER reject_ocr_index BEFORE UPDATE ON pages_index FOR EACH ROW EXECUTE FUNCTION reject_ocr_index()');
  const next = await pdf('After index failure');
  stop = startOcrWorker(log);
  await done(broken.id, 'done');
  await done(next.id, 'done');
  expect((await query<{ behind: boolean }>('SELECT indexed_rev < rev AS behind FROM page_content WHERE page_id = $1', [broken.id]))[0]?.behind).toBe(true);
}, 30_000);

it.each(['ENOSPC', 'TimeoutError'])('retries a transient %s and publishes the recovered result', async kind => {
  const page = await pdf(`Transient ${kind}`);
  const error = Object.assign(new Error('private /tmp/sotai-ocr-private/source.pdf'), { code: kind, name: kind });
  vi.spyOn(extractor, 'extractPdfText').mockRejectedValueOnce(error);
  stop = startOcrWorker(log);
  await done(page.id, 'done');
  expect((await status(page.id))?.error).toBeNull();
}, 30_000);

it('fails persistent temporary storage errors with no private path in the reason', async () => {
  const page = await pdf('Persistent storage error');
  vi.spyOn(extractor, 'extractPdfText').mockRejectedValue(
    Object.assign(new Error("ENOSPC: open '/tmp/sotai-ocr-private/source.pdf'"), { code: 'ENOSPC' }));
  stop = startOcrWorker(log);
  await done(page.id, 'failed');
  const error = (await status(page.id))?.error;
  expect(error).toBe('PDF processing could not obtain temporary storage');
}, 30_000);

it('removes abandoned OCR scratch files and keeps a live process directory', async () => {
  const orphan = await fs.mkdtemp(path.join(tmpdir(), 'sotai-ocr-2147483647-'));
  const live = await fs.mkdtemp(path.join(tmpdir(), `sotai-ocr-${process.pid}-`));
  scratch.push(orphan, live);
  await fs.writeFile(path.join(orphan, 'source.pdf'), 'private bytes');
  await fs.writeFile(path.join(live, 'source.pdf'), 'active bytes');
  stop = startOcrWorker(log);
  await expect.poll(() => fs.access(orphan).then(() => true, () => false), { timeout: 3000 }).toBe(false);
  expect(await fs.readFile(path.join(live, 'source.pdf'), 'utf8')).toBe('active bytes');
}, 10_000);


it('removes a previous process instance after PID reuse and preserves live instances', async () => {
  const active = await createOcrScratch();
  const previousToken = '00000000-0000-4000-8000-000000000000';
  const stale = await fs.mkdtemp(path.join(tmpdir(), `sotai-ocr-${process.pid}-${previousToken}-`));
  const other = await fs.mkdtemp(path.join(tmpdir(), `sotai-ocr-${process.ppid}-${previousToken}-`));
  scratch.push(active, stale, other);
  await fs.writeFile(path.join(active, 'source.pdf'), 'current instance');
  await fs.writeFile(path.join(stale, 'source.pdf'), 'previous instance');
  await fs.writeFile(path.join(other, 'source.pdf'), 'other live process');
  stop = startOcrWorker(log);
  await expect.poll(() => fs.access(stale).then(() => true, () => false), { timeout: 3000 }).toBe(false);
  expect(await fs.readFile(path.join(active, 'source.pdf'), 'utf8')).toBe('current instance');
  expect(await fs.readFile(path.join(other, 'source.pdf'), 'utf8')).toBe('other live process');
}, 10_000);
