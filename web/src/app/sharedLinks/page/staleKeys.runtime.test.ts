// @vitest-environment jsdom
// A row key that the last answer does not hold finds no link: the secret behind a key lives only in `addresses.ts`.
// The race that makes it real: two reads are in flight, the newer answer is held first and the older answer reaches the Model last.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import i18next from 'i18next';
import { jsonResponse } from '../../fk/network.steps';
import { installSession } from '../../fk/session/unauthorized';
import { CopyLink, LoadList, RevokeLink } from './command';
import { Message } from './message';
import { type Model } from './model';
import { init, update } from './update';
import { handbookLink, roadmapLink, runCommand } from './acceptance.steps';

const COPY_FAILED = 'Could not copy — copy the link manually';

let uninstall = () => {};

beforeEach(async () => { await i18next.changeLanguage('en'); uninstall = installSession({ instance: 'shared-links-stale-keys', generation: 1 }, () => {}); });

afterEach(() => { uninstall(); vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, 'clipboard'); });

const stubClipboard = () => {
  const writeText = vi.fn(async (_value: string) => {});
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

  return writeText;
};

const stubFetch = (...bodies: unknown[]) => {
  const fetch = vi.fn();

  for (const body of bodies) fetch.mockImplementationOnce(() => Promise.resolve(jsonResponse(body)));
  vi.stubGlobal('fetch', fetch);

  return fetch;
};

const load = async (links: object[]) => {
  stubFetch({ shares: links });

  return (await runCommand(LoadList({}))).message as Extract<Message, { _tag: 'LoadedList' }>;
};

const keysOf = (loaded: { rows: ReadonlyArray<{ id: string }> }) => loaded.rows.map(row => row.id);

const rowTitles = (model: Model) => model.list._tag === 'Ready' ? model.list.rows.map(row => row.title) : [];

/** The Model shows the older answer's rows while the newer answer is the one that `addresses.ts` holds. */
const staleScreen = async () => {
  const older = await load([roadmapLink, handbookLink]);
  const newer = await load([roadmapLink, handbookLink]); // the same links, under new keys
  const model = update(init({ locale: 'en' }).model, older).model;

  return { model, olderKeys: keysOf(older), newerKeys: keysOf(newer) };
};

const recordSecrets = (recorded: unknown) => {
  const json = JSON.stringify(recorded);
  expect(json).toContain('Quarterly roadmap'); // the recording holds the rows, so the checks below can fail

  for (const secret of [roadmapLink.id, handbookLink.id, roadmapLink.url, handbookLink.url, roadmapLink.mdUrl, 'https://', '/share/']) expect(json).not.toContain(secret);
};

test('SL-60 [1] copy with a row key that the last answer never held writes nothing and shows the copy-failed toast', async () => {
  await load([roadmapLink, handbookLink]);
  const writeText = stubClipboard();
  const { message, toasts } = await runCommand(CopyLink({ id: 'link-never-issued', locale: 'en' }));
  expect(writeText).not.toHaveBeenCalled();
  expect(toasts).toEqual([{ text: COPY_FAILED, tone: 'error', href: null, label: null }]);
  expect(message).toEqual(Message.EffectFinished());
});

test('SL-61 [2] revoke with an unknown row key sends no request, toasts the error and answers RevokeFailed, and the row stays to be revoked again', async () => {
  const loaded = await load([roadmapLink, handbookLink]);
  const [roadmapKey] = keysOf(loaded);
  const fetch = stubFetch();
  const { message, toasts } = await runCommand(RevokeLink({ id: 'link-never-issued', locale: 'en' }));
  expect(fetch).not.toHaveBeenCalled();
  expect(message).toEqual(Message.RevokeFailed());
  expect(toasts).toHaveLength(1);
  expect(toasts[0]!.tone).toBe('error');
  expect(toasts[0]!.text.trim()).not.toBe('');

  // The screen that asked: the question is open on a row, the buttons are locked, then the failure lands.
  const ready = update(init({ locale: 'en' }).model, loaded).model;
  const confirming = update(update(ready, Message.RevokeAsked({ id: roadmapKey! })).model, Message.RevokeConfirmed()).model;
  expect(confirming.busy).toBe(true);
  const failed = update(confirming, message as Message).model;
  expect(failed.busy).toBe(false);
  expect(rowTitles(failed)).toEqual(['Quarterly roadmap', 'Team handbook']);
  // Asked again: the same question sends the Command again, and with a key that the answer holds the DELETE goes out once.
  const again = update(failed, Message.RevokeConfirmed());
  expect(again.commands?.map(command => command.name)).toEqual(['RevokeSharedLink']);
  const deleteFetch = stubFetch({ ok: true });
  expect((await runCommand(RevokeLink({ id: roadmapKey!, locale: 'en' }))).message).toEqual(Message.Revoked({ id: roadmapKey! }));
  expect(deleteFetch.mock.calls.map(call => call[0])).toEqual([`/api/share-links/${roadmapLink.id}`]);
});

test('SL-62 [3] a row key of an older answer finds nothing after a newer answer, though the same link is in the newer answer under a new key', async () => {
  const { olderKeys, newerKeys } = await staleScreen();
  expect(newerKeys.filter(key => olderKeys.includes(key))).toEqual([]);
  const writeText = stubClipboard();
  const stale = await runCommand(CopyLink({ id: olderKeys[0]!, locale: 'en' }));
  expect(writeText).not.toHaveBeenCalled();
  expect(stale.toasts).toEqual([{ text: COPY_FAILED, tone: 'error', href: null, label: null }]);
  // Control: the newer key of the same link still copies, so the failure above is the key and not the clipboard.
  const fresh = await runCommand(CopyLink({ id: newerKeys[0]!, locale: 'en' }));
  expect(writeText).toHaveBeenCalledExactlyOnceWith(roadmapLink.url);
  expect(fresh.toasts.map(toast => toast.tone)).toEqual(['info']);
});

test('SL-63 [4] revoke with a key of an older answer never revokes the link that the newer answer holds', async () => {
  const { model, olderKeys } = await staleScreen();
  const confirming = update(update(model, Message.RevokeAsked({ id: olderKeys[0]! })).model, Message.RevokeConfirmed());
  const [command] = confirming.commands ?? [];
  expect(command?.name).toBe('RevokeSharedLink');
  const fetch = stubFetch({ ok: true }, { ok: true });
  const { message, toasts } = await runCommand(command as never);
  expect(message).toEqual(Message.RevokeFailed());
  expect(toasts.map(toast => toast.tone)).toEqual(['error']);
  expect(fetch).not.toHaveBeenCalled();
  expect(update(confirming.model, message as Message).model.busy).toBe(false);
});

test('SL-64 [6] after a stale copy and a stale revoke, no link id or address is in a Model, a Message or a Command argument', async () => {
  stubClipboard();
  const recorded: unknown[] = [];
  const older = await load([roadmapLink, handbookLink]);
  await load([roadmapLink, handbookLink]);
  let step = update(init({ locale: 'en' }).model, older);
  recorded.push(older, step.model);

  const feed = async (message: Message) => {
    step = update(step.model, message);
    recorded.push(message, step.model);

    for (const command of step.commands ?? []) {
      recorded.push(command.args);

      if (command.name === 'RevokeSharedLink' || command.name === 'CopySharedLink') {
        stubFetch();
        const answer = (await runCommand(command as never)).message as Message;
        recorded.push(answer);
        step = update(step.model, answer);
        recorded.push(step.model);
      }
    }
  };

  const [roadmapKey] = keysOf(older);
  await feed(Message.Copy({ id: roadmapKey! }));
  await feed(Message.RevokeAsked({ id: roadmapKey! }));
  await feed(Message.RevokeConfirmed());
  recordSecrets(recorded);
});
