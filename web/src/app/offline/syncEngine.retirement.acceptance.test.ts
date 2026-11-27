import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ownerKey } from './ownership';
import { installSession } from '../fk/session/unauthorized';
import { QueryClient } from '@tanstack/react-query';
import type { CreatePageBody, PageMeta } from '@shared/contracts';
const server = vi.hoisted(() => ({ create: vi.fn<(body: CreatePageBody, signal?: AbortSignal) => Promise<PageMeta>>() }));
vi.mock('../api', () => ({ ApiError: class extends Error {}, api: { createPage: server.create } }));
import { createLocalPage, listLocalPages, resetLocalPagesForTests, type LocalPage } from './localPages';
import { resetDirtyDocsForTests, type DirtyDoc } from './dirtyDocs';
import { memoryStore } from './db';
import { resetConnectivityForTests } from './connectivity';
import { requestSync, startSyncEngine, resetSyncEngineForTests } from './syncEngine';

beforeEach(() => { installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, 'owner'); });

beforeEach(() => {
  vi.useFakeTimers(); vi.stubGlobal('location', new URL('https://example.com/')); vi.stubGlobal('window', { dispatchEvent: vi.fn() });
  resetLocalPagesForTests(memoryStore<LocalPage>(page => ownerKey(page.ownerId, page.id))); resetDirtyDocsForTests(memoryStore<DirtyDoc>(doc => ownerKey(doc.ownerId, doc.pageId)));
  resetSyncEngineForTests(); resetConnectivityForTests(); server.create.mockReset();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
function hold<T>() { let release = (_: T) => {}; const promise = new Promise<T>(resolve => { release = resolve; }); return { promise, release }; }
const meta = (body: CreatePageBody): PageMeta => ({ id: 'server-id', space: body.space, path: 'saved.md', title: body.title, kind: 'doc', order: 0, status: 'draft', updatedAt: '2026-01-01T00:00:00.000Z' });

test('S3A2-79/80/81/83/86/87/88/89 stop waits for an uncertain create, clears queued again, and cannot write a replacement client', async () => {
  const old = new QueryClient(); const current = new QueryClient(); current.setQueryData(['private'], 'new');
  const stopOld = startSyncEngine(old); await vi.advanceTimersByTimeAsync(0);
  const page = await createLocalPage({ space: 'docs', parentPath: '', title: 'Pending', kind: 'doc' });
  const held = hold<PageMeta>(); server.create.mockReturnValueOnce(held.promise);
  const run = requestSync(); await vi.advanceTimersByTimeAsync(0); expect(server.create).toHaveBeenCalledTimes(1);
  const signal = server.create.mock.calls[0][1]; const body = server.create.mock.calls[0][0];
  const again = requestSync(); const stopping = stopOld(); const duplicate = stopOld(); expect(duplicate).toBe(stopping);
  const finished = vi.fn(); void stopping.then(finished); await vi.advanceTimersByTimeAsync(0);
  expect(signal?.aborted).toBe(true); expect(finished).not.toHaveBeenCalled();
  const stopNext = startSyncEngine(current); await vi.advanceTimersByTimeAsync(0); expect(server.create).toHaveBeenCalledTimes(1);
  // Do not let the new engine sync the retained record in this ordering check.
  const closingNext = stopNext(); held.release(meta(body)); await run; await again; await stopping; await closingNext;
  expect(finished).toHaveBeenCalledTimes(1); expect(current.getQueryData(['private'])).toBe('new'); expect(current.getQueryData(['page', 'server-id'])).toBeUndefined();
  expect(listLocalPages().map(p => p.id)).toEqual([page.id]); expect(server.create).toHaveBeenCalledTimes(1); expect(vi.getTimerCount()).toBe(0);
});

test('S3A2-81/82/84 stop during startup awaits readiness and cannot start a delayed run or retry interval', async () => {
  const held = hold<LocalPage[]>(); const store = memoryStore<LocalPage>(page => ownerKey(page.ownerId, page.id));
  resetLocalPagesForTests({ ...store, getAll: () => held.promise });
  const stop = startSyncEngine(new QueryClient()); await vi.advanceTimersByTimeAsync(0);
  const stopping = stop(); const done = vi.fn(); void stopping.then(done); await vi.advanceTimersByTimeAsync(0); expect(done).not.toHaveBeenCalled();
  held.release([]); await stopping; await vi.advanceTimersByTimeAsync(60_000);
  expect(server.create).not.toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0);
  resetLocalPagesForTests(memoryStore<LocalPage>(page => ownerKey(page.ownerId, page.id))); const stopNew = startSyncEngine(new QueryClient()); await vi.advanceTimersByTimeAsync(0); await stopNew();
});
