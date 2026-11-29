// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query';
import { Effect, Stream } from 'effect';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { jsonResponse } from '../../fk/network.steps';
import { Message } from './message';
import { spacesStream } from './observers';

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

const listing = (spaces: string[], firstRun = false) => ({
  spaces: spaces.map(slug => ({ slug, name: slug })), firstRun,
});

const first = (queryClient: QueryClient, count = 1) =>
  Effect.runPromise(Stream.runCollect(spacesStream(queryClient).pipe(Stream.take(count)))).then(items => [...items]);

beforeEach(() => { localStorage.clear(); });

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

test.each<[string, string | null, string]>([
  ['the remembered space the list holds', 'wiki', 'wiki'],
  ['the first space when the remembered one is not in the list', 'revoked', 'eng'],
  ['the first space when nothing is remembered', null, 'eng'],
])('SC-30 the root opens %s', async (_name, remembered, expected) => {
  if (remembered) localStorage.setItem('sotai:last-space', remembered);
  const queryClient = client();
  queryClient.setQueryData(['spaces'], listing(['eng', 'wiki']));
  expect(await first(queryClient)).toEqual([Message.ListChanged({ listing: { _tag: 'Ready', target: expected, firstRun: false } })]);
});

test.each([true, false])('SC-34 an empty list has no target and carries firstRun=%s', async firstRun => {
  const queryClient = client();
  queryClient.setQueryData(['spaces'], listing([], firstRun));
  expect(await first(queryClient)).toEqual([Message.ListChanged({ listing: { _tag: 'Ready', target: null, firstRun } })]);
});

test('SC-36 a fresh list in the shared cache makes no second request', async () => {
  const fetch = vi.fn().mockResolvedValue(jsonResponse(listing(['other'])));
  vi.stubGlobal('fetch', fetch);
  const queryClient = client();
  queryClient.setQueryData(['spaces'], listing(['eng']));
  expect(await first(queryClient)).toEqual([Message.ListChanged({ listing: { _tag: 'Ready', target: 'eng', firstRun: false } })]);
  expect(fetch).not.toHaveBeenCalled();
});

test('SC-32 and SC-36 with no list yet the screen is loading, then ready after one request', async () => {
  const fetch = vi.fn().mockResolvedValue(jsonResponse(listing(['eng'])));
  vi.stubGlobal('fetch', fetch);
  expect(await first(client(), 2)).toEqual([
    Message.ListChanged({ listing: { _tag: 'Loading' } }),
    Message.ListChanged({ listing: { _tag: 'Ready', target: 'eng', firstRun: false } }),
  ]);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('SC-33 a failed list is reported as Failed, never as an empty list', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'database down' }, 500)));
  const items = await first(client(), 2);
  expect(items.at(-1)).toEqual(Message.ListChanged({ listing: { _tag: 'Failed' } }));
  expect(JSON.stringify(items)).not.toContain('"target"');
});
