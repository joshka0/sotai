// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { SessionResources } from './resources';
import { withSessionWork, retireSessionWork } from '../../offline/sessionWork';
import { rootReleaseBarrier } from '../root/releaseBarrier';
import { mountReact, unmountReact, waitForReactHostReleases } from '../../../editor/react-host';
import { act, renderHook } from '@testing-library/react';
import { clearLiveDocText, publishLiveDocText, useLiveDocText } from '../../liveDocText';
import { clearSessionCaches } from '../../../sessionCaches';
import { fetchPageLinks, cachedPageLinks } from '../../../markdown/wikilinks';

function hold() {
  let release = () => {};

  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });

  return { promise, release };
}

async function settled(work: Promise<unknown>) {
  const marker = vi.fn();
  void work.then(marker, marker);
  await Promise.resolve();
  await Promise.resolve();

  return marker;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  clearSessionCaches();
});

test('S3A2-49/51/52/60 release waits for old island, subscriptions, events and UI work; captures and clears only old client', async () => {
  const withdraw = vi.fn();
  const resources = new SessionResources(withdraw);
  const old = resources.client(1);
  const next = resources.client(2);
  old.setQueryData(['private'], 'old');
  next.setQueryData(['private'], 'new');
  resources.reserveIsland(1);
  const releaseIsland = resources.attachIsland(1);
  const events = resources.events.open(1);
  const subscriptions = resources.subscriptions.open(1);

  if (!events || !subscriptions) throw new Error('Old resources not opened');
  const held = hold();
  let signal: AbortSignal | undefined;

  const task = withSessionWork(old, async (owned) => {
    signal = owned;
    await held.promise;
  });

  await Promise.resolve();
  const release = resources.release(1);
  const finished = await settled(release);
  expect(withdraw).toHaveBeenCalledTimes(1);
  expect(withdraw).toHaveBeenCalledWith(1);
  expect(signal?.aborted).toBe(true);
  expect(events.signal.aborted).toBe(true);
  expect(subscriptions.signal.aborted).toBe(true);
  expect(old.getQueryData(['private'])).toBeUndefined();
  expect(next.getQueryData(['private'])).toBe('new');
  expect(finished).not.toHaveBeenCalled();
  releaseIsland();
  await Promise.resolve();
  expect(finished).not.toHaveBeenCalled();
  events.release();
  subscriptions.release();
  await Promise.resolve();
  expect(finished).not.toHaveBeenCalled();
  held.release();
  await task;
  await release;
  expect(finished).toHaveBeenCalledTimes(1);
  expect(() => resources.client(1)).toThrow(/retired/);
  expect(next.getQueryData(['private'])).toBe('new');
  await resources.release(1);
  expect(withdraw).toHaveBeenCalledTimes(1);
  await resources.release(2);
});

test('S3A2-114/115/116 retirement joins all existing offline UI tasks and forbids new old-client work', async () => {
  const old = new QueryClient();
  const current = new QueryClient();
  const held = hold();
  const completed: string[] = [];

  const tasks = ['create', 'discard', 'retry'].map((action) =>
    withSessionWork(old, async (signal) => {
      await held.promise;
      expect(signal.aborted).toBe(true);
      completed.push(action);
    }),
  );

  await Promise.resolve();
  const release = retireSessionWork(old);
  const finished = await settled(release);
  expect(finished).not.toHaveBeenCalled();
  const late = vi.fn();
  await expect(withSessionWork(old, late)).rejects.toMatchObject({ name: 'AbortError' });
  expect(late).not.toHaveBeenCalled();
  await withSessionWork(current, async (signal) => {
    expect(signal.aborted).toBe(false);
  });
  held.release();
  await Promise.all(tasks);
  await release;
  expect(completed).toEqual(['create', 'discard', 'retry']);
});

test('S3A2-117/124/125 root remount retains a failed barrier and serializes Retry without hiding requested logout', async () => {
  const held = hold();
  let attempts = 0;
  const logout = vi.fn();

  const barrier = rootReleaseBarrier(async (retry) => {
    attempts++;

    if (!retry) throw new Error('close failed');
    await held.promise;
  }, logout);

  await expect(barrier.wait()).rejects.toThrow('close failed');
  expect(barrier.incomplete()).toBe(true);
  barrier.requestLogout();
  expect(logout).toHaveBeenCalledTimes(1);
  const retry = barrier.retry();
  const duplicate = barrier.retry();
  expect(duplicate).toBe(retry);
  const finished = await settled(retry);
  expect(finished).not.toHaveBeenCalled();
  expect(attempts).toBe(2);
  held.release();
  await retry;
  expect(barrier.incomplete()).toBe(false);
});

test('S3A2-111/112 deferred widget cleanup joins before a later root can be released', async () => {
  vi.useFakeTimers();
  const host = document.createElement('div');
  document.body.append(host);
  await act(async () => mountReact(host, <span>old widget</span>));
  expect(host.textContent).toBe('old widget');
  unmountReact(host);
  mountReact(host, <span>new widget</span>);
  const release = waitForReactHostReleases();
  const finished = await settled(release);
  expect(finished).not.toHaveBeenCalled();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
    await release;
  });
  expect(host.textContent).toBe('new widget');
  unmountReact(host);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
    await waitForReactHostReleases();
  });
  host.remove();
});

test('S3A2-109/112 retirement clears live outline text and old cleanup cannot erase the replacement owner', () => {
  const old = Symbol('old');
  const current = Symbol('new');
  const hook = renderHook(() => useLiveDocText('same-page'));
  act(() => publishLiveDocText('same-page', 'private old heading', old));
  expect(hook.result.current).toBe('private old heading');
  act(() => clearSessionCaches());
  expect(hook.result.current).toBeNull();
  act(() => publishLiveDocText('same-page', 'new heading', current));
  act(() => clearLiveDocText('same-page', old));
  expect(hook.result.current).toBe('new heading');
  hook.unmount();
});

test('S3A2-109/110 a late old link response cannot overwrite the same key after retirement', async () => {
  let release = (_: Response) => {};

  const held = new Promise<Response>((resolve) => {
    release = resolve;
  });

  let reads = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(() => (++reads === 1 ? held : Promise.resolve(new Response(JSON.stringify({ links: [] }), { status: 200 })))),
  );
  const old = fetchPageLinks('same-page');
  clearSessionCaches();
  await fetchPageLinks('same-page');
  expect(cachedPageLinks('same-page')).toEqual([]);
  release(new Response(JSON.stringify({ links: [{ id: 'old-secret', title: 'private', path: 'old.md', kind: 'doc' }] }), { status: 200 }));
  await old;
  expect(cachedPageLinks('same-page')).toEqual([]);
  expect(reads).toBe(2);
});
