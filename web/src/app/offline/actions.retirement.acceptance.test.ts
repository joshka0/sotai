// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ownerKey } from './ownership';
import { installSession } from '../fk/session/unauthorized';
import { QueryClient } from '@tanstack/react-query';
import { createPageOfflineAware } from './createPage';
import { discardOfflinePage } from './discardPage';
import { createLocalPage, listLocalPages, resetLocalPagesForTests, updateLocalPage, type LocalPage } from './localPages';
import { resetDirtyDocsForTests, type DirtyDoc } from './dirtyDocs';
import { memoryStore } from './db';
import { resetConnectivityForTests } from './connectivity';
import { retireSessionWork } from './sessionWork';
import { retryLocalPage } from './syncEngine';
import { waitFor } from '@testing-library/react';

function hold<T>() {
  let release = (_: T) => {};

  const promise = new Promise<T>((resolve) => {
    release = resolve;
  });

  return { promise, release };
}

beforeEach(() => {
  installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, 'owner');
});

beforeEach(() => {
  resetLocalPagesForTests(memoryStore<LocalPage>((page) => ownerKey(page.ownerId, page.id)));
  resetDirtyDocsForTests(memoryStore<DirtyDoc>((doc) => ownerKey(doc.ownerId, doc.pageId)));
  resetConnectivityForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('S3A2-114 actual offline-aware create joins retirement even when its server ignores cancellation', async () => {
  const response = hold<Response>();
  let signal: AbortSignal | null | undefined;
  vi.stubGlobal(
    'fetch',
    vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      signal = init?.signal;

      return response.promise;
    }),
  );
  const old = new QueryClient();
  const current = new QueryClient();
  current.setQueryData(['sentinel'], 'new');
  const create = createPageOfflineAware(old, { space: 'docs', parentPath: '', title: 'Committed', kind: 'doc' });
  const rejected = expect(create).rejects.toMatchObject({ name: 'AbortError' });
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  const stopped = retireSessionWork(old);
  const done = vi.fn();
  void stopped.then(done);
  await Promise.resolve();
  expect(signal?.aborted).toBe(true);
  expect(done).not.toHaveBeenCalled();
  response.release(
    new Response(
      JSON.stringify({
        id: 'committed',
        space: 'docs',
        path: 'committed.md',
        title: 'Committed',
        kind: 'doc',
        order: 0,
        status: 'draft',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
      { status: 200 },
    ),
  );
  await rejected;
  await stopped;
  expect(done).toHaveBeenCalledTimes(1);
  expect(current.getQueryData(['sentinel'])).toBe('new');
  expect(current.getQueryData(['page', 'committed'])).toBeUndefined();
  expect(old.getQueryData(['page', 'committed'])).toBeUndefined();
  expect(listLocalPages()).toEqual([]);
});

for (const action of ['discard', 'retry'] as const)
  test(`S3A2-115/116 actual ${action} joins its held store mutation before retirement returns`, async () => {
    const held = hold<void>();
    let holdWrites = false;
    const entered = vi.fn();
    const disk = memoryStore<LocalPage>((page) => ownerKey(page.ownerId, page.id));
    resetLocalPagesForTests({
      ...disk,
      put: async (page) => {
        if (holdWrites && action === 'retry') {
          entered();
          await held.promise;
        }

        await disk.put(page);
      },
      delete: async (id) => {
        if (holdWrites && action === 'discard') {
          entered();
          await held.promise;
        }

        await disk.delete(id);
      },
    });
    const page = await createLocalPage({ space: 'docs', parentPath: '', title: 'Held action', kind: 'doc' });
    await updateLocalPage(page.id, { state: 'failed', error: 'refused' });
    holdWrites = true;
    const client = new QueryClient();
    const work = action === 'discard' ? discardOfflinePage(client, page.id) : retryLocalPage(page.id, client);
    await waitFor(() => expect(entered).toHaveBeenCalledTimes(1));
    const stopped = retireSessionWork(client);
    const done = vi.fn();
    void stopped.then(done);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    held.release();
    await work;
    await stopped;
    expect(done).toHaveBeenCalledTimes(1);
    const stored = await disk.getAll();
    expect(stored.map((p) => p.id)).toEqual(action === 'discard' ? [] : [page.id]);

    if (action === 'retry') expect(stored[0].state).toBe('pending');
  });
