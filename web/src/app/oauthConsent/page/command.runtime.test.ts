// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Effect } from 'effect';
import { jsonResponse } from '../../fk/network.steps';
import { LoadClient, SendAnswer } from './command';
import { Message } from './message';

const SIGNATURE = 'sig-9d41c0ffee-private';

const STATE = 'state-b7e2-private';

const at = (query: string) => window.history.replaceState(null, '', `/oauth/consent${query}`);

const signed = `?client_id=mcp-client-7f3a&scope=read+write&redirect_uri=https%3A%2F%2Fapp.example%2Fcb&state=${STATE}&sig=${SIGNATURE}`
  + ['client_id', 'scope', 'redirect_uri', 'state', 'ba_param'].map(name => `&ba_param=${name}`).join('');

const stub = (response: Response) => {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetch);

  return fetch;
};

beforeEach(() => { at(''); });

afterEach(() => { vi.unstubAllGlobals(); at(''); });

test.each([
  ['no client_id', `?scope=read&sig=${SIGNATURE}`],
  ['an empty client_id', `?client_id=&sig=${SIGNATURE}`],
  ['no sig', '?client_id=mcp-client-7f3a&scope=read'],
  ['no query at all', ''],
])('SC-40 %s is an invalid request and sends nothing', async (_name, query) => {
  at(query);
  const fetch = stub(jsonResponse({ client_name: 'Claude Desktop' }));
  expect(await Effect.runPromise(LoadClient().effect)).toEqual(Message.InvalidRequest());
  expect(fetch).not.toHaveBeenCalled();
});

test('SC-48 the client read keeps only what the screen shows: the id, the name and the scopes', async () => {
  at(signed);
  const fetch = stub(jsonResponse({ client_name: 'Claude Desktop' }));
  const message = await Effect.runPromise(LoadClient().effect);
  expect(message).toEqual(Message.LoadedClient({ clientId: 'mcp-client-7f3a', name: 'Claude Desktop', scopes: ['read', 'write'] }));
  expect(JSON.stringify(message)).not.toContain(SIGNATURE);
  expect(JSON.stringify(message)).not.toContain(STATE);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(String(fetch.mock.calls[0][0])).toContain('client_id=mcp-client-7f3a');
});

test('SC-42 a client with no name comes back with a blank name, not a missing one', async () => {
  at(signed);
  stub(jsonResponse({ client_name: null }));
  expect(await Effect.runPromise(LoadClient().effect)).toEqual(Message.LoadedClient({ clientId: 'mcp-client-7f3a', name: '', scopes: ['read', 'write'] }));
});

test('SC-43 a missing or blank scope parameter gives an empty scope list', async () => {
  at(`?client_id=mcp-client-7f3a&scope=%20%20&sig=${SIGNATURE}`);
  stub(jsonResponse({ client_name: 'Claude Desktop' }));
  expect(await Effect.runPromise(LoadClient().effect)).toMatchObject({ _tag: 'LoadedClient', scopes: [] });
});

test('SC-41 a refused client read keeps its status and the server words, not the error object', async () => {
  at(signed);
  stub(jsonResponse({ message: 'client not found' }, 404));
  const message = await Effect.runPromise(LoadClient().effect);
  expect(message).toMatchObject({ _tag: 'FailedClient', failure: { status: 404 } });
  expect(JSON.stringify(message)).not.toContain(SIGNATURE);
});

test('SC-44 and SC-48 the answer sends accept with the signed query added by the auth client, and returns an empty Answered', async () => {
  at(signed);
  const target = `${window.location.href}#answered`;
  const fetch = stub(jsonResponse({ redirect: true, url: target }));
  const command = SendAnswer({ accept: false });
  expect(JSON.stringify(command)).not.toContain(SIGNATURE);
  expect(await Effect.runPromise(command.effect)).toEqual(Message.Answered());
  const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
  expect(String(url)).toContain('/api/auth/oauth2/consent');
  const body = JSON.parse(String(init.body)) as { accept: boolean; oauth_query?: string };
  expect(body.accept).toBe(false);
  expect(body.oauth_query).toContain(`sig=${SIGNATURE}`);
});

test('SC-47 on success the browser opens the address in the response', async () => {
  at(signed);
  stub(jsonResponse({ redirect: true, url: `${window.location.href}#opened-by-answer` }));
  await Effect.runPromise(SendAnswer({ accept: true }).effect);
  expect(window.location.hash).toBe('#opened-by-answer');
});

test('SC-46 a refused answer becomes FailedAnswer with its status', async () => {
  at(signed);
  stub(jsonResponse({ message: 'invalid signature' }, 400));
  expect(await Effect.runPromise(SendAnswer({ accept: true }).effect)).toMatchObject({ _tag: 'FailedAnswer', failure: { status: 400 } });
});
