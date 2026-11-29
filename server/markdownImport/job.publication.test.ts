/**
 * F01: a Markdown import writes attachment objects before it enters the
 * authorization queue, so a page with many attachments never holds the queue
 * across object-store IO, and the job deadline cancels those writes. The
 * deadline is shortened for this file. Real PG, the worker called directly.
 * G01: the deadline also bounds the whole page transaction: metadata work
 * stops when it fires, however many attachments remain.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { User } from '../../shared/contracts.js';

const store = vi.hoisted(() => ({ inQueue: [] as boolean[], delayMs: 0, metadataSleep: 0 }));

vi.mock('../db/pool.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db/pool.js')>();

  return { ...actual, query: async (...args: Parameters<typeof actual.query>) => {
    // A slow metadata statement, run in the page transaction where pg can cancel it.
    if (store.metadataSleep && args[0].startsWith('INSERT INTO assets')) await actual.query(`SELECT pg_sleep(${store.metadataSleep})`);

    return actual.query(...args);
  } };
});

vi.mock('../../shared/contracts.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../shared/contracts.js')>();

  return { ...actual, MARKDOWN_IMPORT_LIMITS: { ...actual.MARKDOWN_IMPORT_LIMITS, conversionMs: 6000 } };
});

vi.mock('../assets.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../assets.js')>();
  const queue = await import('../authorization/store.js');

  return { ...actual, storeBlob: async (...args: Parameters<typeof actual.storeBlob>) => {
    store.inQueue.push(queue.transactionClient() !== undefined);
    const cancel = args[3];

    if (store.delayMs) await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, store.delayMs);
      cancel?.addEventListener('abort', () => { clearTimeout(timer); reject(cancel.reason); }, { once: true });
    });

    return actual.storeBlob(...args);
  } };
});

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const { getStoredJob, insertJob, newJob } = await import('../importJobs.js');

const { buildManifest } = await import('./manifest.js');

const { runMarkdownImport } = await import('./job.js');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

describe('attachment publication of a Markdown import (F01)', () => {
  let teardown: () => Promise<void>;
  let importer: User;
  const spaces: string[] = [];

  async function run(files: Record<string, Buffer | string>) {
    const space = (await fixture.createSpace(`Import publication ${Date.now()}`, importer.id)).slug;
    spaces.push(space);
    await fixture.setMembership(space, importer.id, 'admin');
    const job = newJob(randomUUID(), 'markdown', space);
    await insertJob(job, importer.id);
    const caller = { userId: importer.id, kind: 'session' as const, credentialId: 'job-test', reauthenticate: async () => ({ user: importer, kind: 'session' as const, credentialId: 'job-test' }) };
    const manifest = buildManifest(Object.entries(files).map(([path, bytes]) => ({ path, bytes: Buffer.from(bytes) })));
    await runMarkdownImport(job.id, caller, { space, targetPath: '', name: `Import ${randomUUID().slice(0, 8)}` }, manifest);

    return (await getStoredJob(job.id))!;
  }

  const image = () => Buffer.concat([PNG, randomBytes(16)]);

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    importer = await fixture.createUser({ email: `import-publication-${Date.now()}@test.local`, name: 'Importer', isAdmin: false });
  }, 30_000);
  afterAll(async () => {
    await Promise.all(spaces.map((s) => deleteTestSpace(s).catch(() => {})));
    await teardown();
  });

  it('writes every attachment object outside the authorization queue', async () => {
    store.inQueue.length = 0;
    store.delayMs = 0;
    const job = await run({ 'note.md': '# Note\n\n![a](a.png) ![b](b.png) [c](c.png)\n', 'a.png': image(), 'b.png': image(), 'c.png': image() });
    expect(job.status).toBe('done');
    expect(store.inQueue).toEqual([false, false, false]);
  });

  it('stops the page transaction at the deadline while attachment metadata remains (G01)', async () => {
    store.delayMs = 0;
    store.metadataSleep = 0.3;
    const files: Record<string, Buffer | string> = {};
    const refs: string[] = [];

    for (let i = 0; i < 40; i++) { files[`d${i}/image.png`] = image(); refs.push(`![i${i}](d${i}/image.png)`); }

    files['note.md'] = `# Note\n\n${refs.join('\n\n')}\n`;
    const started = Date.now();
    const job = await run(files);
    const elapsed = Date.now() - started;
    store.metadataSleep = 0;
    expect(job).toMatchObject({ status: 'error', reasonCode: 'timeout' });
    expect(elapsed).toBeLessThan(6000 + 3000);
  }, 60_000);

  it('cancels attachment writes at the job deadline and never records done', async () => {
    store.delayMs = 30_000;
    const job = await run({ 'note.md': '# Note\n\n![a](a.png)\n', 'a.png': image() });
    store.delayMs = 0;
    expect(job).toMatchObject({ status: 'error', reasonCode: 'timeout' });
    expect(job.report.imported).toEqual([]);
  }, 60_000);
});
