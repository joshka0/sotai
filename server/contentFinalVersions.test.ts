import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import { writePageContent } from './content/pageContent.js';
import { listPageVersions } from './content/history.js';
import { cancelVersionTimer } from './content/versions.js';

const control = vi.hoisted(() => ({ fail: false, attempts: 0, pause: undefined as undefined | (() => Promise<void>), running: new Set<Promise<unknown>>() }));

vi.mock('./db/pool.js', async original => {
  const actual = await original<typeof import('./db/pool.js')>();

  return { ...actual, withTransaction: async <T,>(fn: Parameters<typeof actual.withTransaction<T>>[0]) => {
    const pause = control.pause; control.pause = undefined;

    if (pause) await pause();

    if (control.fail) { control.attempts++; throw new Error('database unavailable'); }

    const transaction = actual.withTransaction(fn);
    control.running.add(transaction);

    try { return await transaction; } finally { control.running.delete(transaction); }
  } };
});

let cleanup: () => Promise<void>;

const pages: Array<{ id: string; space: string }> = [];

beforeAll(async () => {
  cleanup = await setUpTestSchema();
  // The pool's connect timeout (ADR 0025) runs on setTimeout, which these tests fake: advancing their clock would
  // fail a connection that is still being opened.
  const { getPool } = await import('./db/pool.js');
  getPool().options.connectionTimeoutMillis = 0;
});

afterEach(async () => {
  control.fail = false; control.pause = undefined;
  vi.useRealTimers();

  for (const p of pages.splice(0)) { cancelVersionTimer(p.id); await deleteTestSpace(p.space); }
});

afterAll(async () => { await cleanup(); });

async function page() {
  const space = await storage.createSpace(`Final versions ${Date.now()}-${Math.random()}`, null);
  const p = await storage.createPage({ space: space.slug, parentPath: '', title: 'Version', kind: 'doc' });
  pages.push({ id: p.id, space: space.slug });

  return p.id;
}

async function flush(id: string, body: string) {
  return writePageContent('own', id, () => ({ body }), { collabFlush: true });
}

async function drain() {
  await Promise.resolve();
  await Promise.all([...control.running]);
}

it('FR8: failed quiet-version work retries without another edit', async () => {
  const id = await page();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  await flush(id, '# Version\n\nSaved\n');
  control.fail = true;
  await vi.advanceTimersByTimeAsync(90_000); await drain();
  expect(control.attempts).toBeGreaterThan(0);
  control.fail = false;
  await vi.advanceTimersByTimeAsync(60_000); await drain();
  expect((await listPageVersions(id))[0].rev).toBe(2);
});

it('FR8: an old timer waiting for a transaction cannot version a new flush early', async () => {
  const id = await page();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  await flush(id, '# Version\n\nFirst\n');
  let release!: () => void, entered!: () => void;
  const reached = new Promise<void>(r => { entered = r; });
  const resume = new Promise<void>(r => { release = r; });
  control.pause = async () => { entered(); await resume; };

  await vi.advanceTimersByTimeAsync(90_000); await reached;
  await flush(id, '# Version\n\nSecond\n');
  release(); await drain();
  expect((await listPageVersions(id)).map(v => v.rev)).not.toContain(3);
  await vi.advanceTimersByTimeAsync(90_000); await drain();
  expect((await listPageVersions(id))[0].rev).toBe(3);
});
