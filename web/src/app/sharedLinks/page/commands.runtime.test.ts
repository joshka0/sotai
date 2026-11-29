// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import i18next from 'i18next';
import { jsonResponse } from '../../fk/network.steps';
import { installSession } from '../../fk/session/unauthorized';
import { CopyLink, LoadList, RevokeLink } from './command';
import { Message } from './message';
import { init, update } from './update';
import { handbookLink, roadmapLink, rowFrom, runCommand } from './acceptance.steps';

const links = [roadmapLink, handbookLink];

const answer = { shares: links };

let uninstall = () => {};

beforeEach(async () => {
  await i18next.changeLanguage('en');
  uninstall = installSession({ instance: 'shared-links-test', generation: 1 }, () => {});
});

afterEach(() => {
  uninstall();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'clipboard');
});

const stubFetch = (...responses: Array<Response | Error>) => {
  const fetch = vi.fn();

  for (const response of responses) fetch.mockImplementationOnce(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)));
  vi.stubGlobal('fetch', fetch);

  return fetch;
};

const stubClipboard = (writeText: (value: string) => Promise<void>) => {
  const spy = vi.fn(writeText);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: spy } });

  return spy;
};

const load = async (body: unknown = answer) => {
  stubFetch(jsonResponse(body));

  return (await runCommand(LoadList({}))).message;
};

/** The row keys of a load, which the load makes up: the Model, the Messages and the Commands name a link only by one. */
const keysOf = (message: unknown): string[] => (message as { rows: ReadonlyArray<{ id: string }> }).rows.map((row) => row.id);

test('SL-20 a valid answer becomes rows in the server order, without the addresses', async () => {
  const fetch = stubFetch(jsonResponse(answer));
  const { message } = await runCommand(LoadList({}));
  const keys = keysOf(message);
  expect(message).toEqual(Message.LoadedList({ rows: links.map((link, index) => rowFrom(link, keys[index]!)) }));
  expect(new Set(keys).size).toBe(links.length);

  for (const link of links) expect(JSON.stringify(keys)).not.toContain(link.id);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toBe('/api/me/share-links');
  expect(JSON.stringify(message)).not.toContain('https://wiki.example.com');
});

test.each([
  ['null', null],
  ['no shares', {}],
  ['shares is an object', { shares: {} }],
  ['a null link', { shares: [null] }],
  ['no page', { shares: [{ ...roadmapLink, page: undefined }] }],
  ['no works flag', { shares: [{ ...roadmapLink, works: undefined }] }],
  ['works as text', { shares: [{ ...roadmapLink, works: 'true' }] }],
  ['no expiresAt', { shares: [{ ...roadmapLink, expiresAt: undefined }] }],
  ['numeric createdAt', { shares: [{ ...roadmapLink, createdAt: 1790000000 }] }],
  ['no url', { shares: [{ ...roadmapLink, url: undefined }] }],
  ['page title as number', { shares: [{ ...roadmapLink, page: { ...roadmapLink.page, title: 7 } }] }],
] as const)('SL-21 an answer with %s is the failed state', async (_name, body) => {
  expect(await load(body)).toEqual(Message.FailedList());
});

test.each([401, 403, 500])('SL-22 HTTP %i is the failed state', async (status) => {
  stubFetch(jsonResponse({ error: 'refused by the server' }, status));
  expect((await runCommand(LoadList({}))).message).toEqual(Message.FailedList());
});

test('SL-22 a network failure is the failed state', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
  );
  expect((await runCommand(LoadList({}))).message).toEqual(Message.FailedList());
});

test('SL-23 Copy writes the plain address, not the Markdown one, and says Link copied', async () => {
  const [, handbookKey] = keysOf(await load());
  const writeText = stubClipboard(async () => {});
  const { message, toasts } = await runCommand(CopyLink({ id: handbookKey!, locale: 'en' }));
  expect(writeText).toHaveBeenCalledExactlyOnceWith(handbookLink.url);
  expect(writeText).not.toHaveBeenCalledWith(handbookLink.mdUrl);
  expect(toasts).toEqual([{ text: 'Link copied', tone: 'info', href: null, label: null }]);
  expect(message).toEqual(Message.EffectFinished());
});

test.each([
  ['no clipboard', undefined],
  [
    'a clipboard that refuses',
    async () => {
      throw new DOMException('Document is not focused', 'NotAllowedError');
    },
  ],
] as const)('SL-24 %s shows the copy-failed toast and never says Link copied', async (_name, write) => {
  const [roadmapKey] = keysOf(await load());

  if (write) stubClipboard(write);
  const { toasts } = await runCommand(CopyLink({ id: roadmapKey!, locale: 'en' }));
  expect(toasts).toEqual([{ text: 'Could not copy — copy the link manually', tone: 'error', href: null, label: null }]);
});

test('SL-24 copying a link that the last answer did not list fails with the toast and writes nothing', async () => {
  const [roadmapKey] = keysOf(await load());
  await load({ shares: [handbookLink] });
  const writeText = stubClipboard(async () => {});
  const { toasts } = await runCommand(CopyLink({ id: roadmapKey!, locale: 'en' }));
  expect(writeText).not.toHaveBeenCalled();
  expect(toasts.map((toast) => toast.tone)).toEqual(['error']);
});

test('SL-25 no link address enters a Model, a Message or a Command argument while loading and copying', async () => {
  stubFetch(jsonResponse(answer));
  stubClipboard(async () => {});
  const recorded: unknown[] = [];
  let next = init({ locale: 'en' });
  const queue = [...(next.commands ?? [])];
  let model = next.model;
  recorded.push(model);

  for (let command = queue.shift(); command; command = queue.shift()) {
    recorded.push(command.args);
    const { message } = await runCommand(command as never);
    recorded.push(message);
    next = update(model, message as Message);
    model = next.model;
    recorded.push(model);
    queue.push(...(next.commands ?? []));
  }

  next = update(model, Message.Copy({ id: model.list._tag === 'Ready' ? model.list.rows[0]!.id : '' }));
  recorded.push(next.model, ...(next.commands ?? []).map((command) => command.args));
  const json = JSON.stringify(recorded);
  expect(json).toContain('Quarterly roadmap'); // the recording holds the rows, so the checks below can fail

  for (const address of [roadmapLink.url, roadmapLink.mdUrl, handbookLink.url, handbookLink.mdUrl, 'https://', '/share/']) expect(json).not.toContain(address);
});

test('SL-25 the link token is not in a Model, a Message or a Command argument either: the server sends the token as the link id and the address is made of it', async () => {
  const token = 'Xk3pQ9vL7mTz2cRw8Nd5Ya1HbEu0Fj4Gs6IoPq3VtMx';
  stubFetch(
    jsonResponse({
      shares: [{ ...roadmapLink, id: token, url: `https://wiki.example.com/share/${token}`, mdUrl: `https://wiki.example.com/share/${token}.md` }],
    }),
  );
  const loaded = await runCommand(LoadList({}));
  const loadedModel = update(init({ locale: 'en' }).model, loaded.message as Message);
  const copy = update(loadedModel.model, Message.Copy({ id: token }));
  const revoke = update(update(loadedModel.model, Message.RevokeAsked({ id: token })).model, Message.RevokeConfirmed());

  const recorded = JSON.stringify([
    loaded.message,
    loadedModel.model,
    copy.commands?.map((command) => command.args),
    revoke.model,
    revoke.commands?.map((command) => command.args),
  ]);

  expect(recorded).toContain('Quarterly roadmap');
  expect(recorded).not.toContain(token);
});

test('SL-30 revoke sends one DELETE for the link and answers Revoked with the row key', async () => {
  const [roadmapKey] = keysOf(await load());
  const fetch = stubFetch(jsonResponse({ ok: true }));
  const { message, toasts } = await runCommand(RevokeLink({ id: roadmapKey!, locale: 'en' }));
  expect(message).toEqual(Message.Revoked({ id: roadmapKey! }));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0]).toEqual([`/api/share-links/${roadmapLink.id}`, expect.objectContaining({ method: 'DELETE' })]);
  expect(toasts).toEqual([]);
});

test.each([
  ['a refusal', jsonResponse({ error: 'only the link creator or a space admin can revoke' }, 403)],
  ['a missing link', jsonResponse({ error: 'share link not found' }, 404)],
  ['a server error', jsonResponse({ error: 'boom' }, 500)],
  ['a network failure', new TypeError('Failed to fetch')],
] as const)('SL-31 %s is RevokeFailed with one error toast and no Revoked', async (_name, response) => {
  const [roadmapKey] = keysOf(await load());
  stubFetch(response);
  const { message, toasts } = await runCommand(RevokeLink({ id: roadmapKey!, locale: 'en' }));
  expect(message).toEqual(Message.RevokeFailed());
  expect(toasts).toHaveLength(1);
  expect(toasts[0].tone).toBe('error');
  expect(toasts[0].text.trim()).not.toBe('');
});
