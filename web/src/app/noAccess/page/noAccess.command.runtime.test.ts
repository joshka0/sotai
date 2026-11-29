// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { Effect } from 'effect';
import { jsonResponse } from '../../fk/network.steps';
import { RequestAccess } from './command';
import { Message } from './message';

afterEach(() => { vi.unstubAllGlobals(); });

const run = (status: number, body: unknown) => {
  const fetch = vi.fn().mockResolvedValue(jsonResponse(body, status));
  vi.stubGlobal('fetch', fetch);

  return Effect.runPromise(RequestAccess({ space: 'secret' }).effect).then(message => ({ message, fetch }));
};

test('SC-15 the request posts the space and a 201 answers Requested', async () => {
  const { message, fetch } = await run(201, { request: { id: 'r1' } });
  expect(message).toEqual(Message.Requested());
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
  expect(url).toBe('/api/access-requests');
  expect(init.method).toBe('POST');
  expect(JSON.parse(String(init.body))).toEqual({ space: 'secret' });
});

test('SC-15 a 409 means the viewer already has access, not a failure', async () => {
  expect((await run(409, { error: 'already a member' })).message).toEqual(Message.AlreadyHasAccess());
});

test('SC-15 a 500 keeps its status and the server words for the error text', async () => {
  expect((await run(500, { error: 'database down' })).message)
    .toEqual(Message.FailedRequest({ failure: { status: 500, message: 'database down' } }));
});
