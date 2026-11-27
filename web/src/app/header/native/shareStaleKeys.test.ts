// @vitest-environment jsdom
// The header Share panel with a row key that the last answer does not hold. The race: two reads are in flight, the newer
// answer is held first and the older answer reaches the Model last, so the panel lists a key that holds nothing.
import { expect as sceneExpect, given, Mount, role, scene, selector } from 'foldkit/scene';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { api } from '../../api';
import { runCommand, text, useEnglish } from '../../sidebar/page/dialogs.steps';
import { drive, h, only, recordedJson, run, start } from './actions.steps';
import { SharePanel } from './bellMount';
import { desktopActionsView } from './actionsView';
import { CopyShare, LoadShares, RevokeShare } from './shareCommand';
import { Message } from './message';
import { type Model } from './model';
import { update } from './update';

beforeAll(useEnglish);

afterEach(() => { vi.restoreAllMocks(); Reflect.deleteProperty(navigator, 'clipboard'); });

const TOKEN = 'Te2tF5xT8rEt2sTf6Xt9Re2EsTf7Xt0Re3EsTf8XtUr';

const URL_OF_TOKEN = `https://wiki.example.com/share/${TOKEN}`;

const LINK = { id: TOKEN, url: URL_OF_TOKEN, mdUrl: `${URL_OF_TOKEN}.md`, createdAt: '2026-11-01T09:00:00.000Z' };

const PAGE = 'page-runbook';

const sceneOf = { update, view: (model: Model, b: typeof h) => desktopActionsView(model, { locale: 'en', slot: () => h.span([], []) }, b) };

const inPanel = (model: Model, ...steps: Parameters<typeof scene<Model, Message>> extends [unknown, ...infer Rest] ? Rest : never) => scene(sceneOf, given(model), ...steps,
  Mount.resolveAll([SharePanel({ buttonId: 'header-action-share-desktop' }), Message.ShareClosed({ restoreFocus: false })]), Mount.expectEnded(SharePanel({ buttonId: 'header-action-share-desktop' })));

const clipboard = () => {
  const writeText = vi.fn(async (_value: string) => {});
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

  return writeText;
};

const keysOf = (message: unknown) => (message as { keys: ReadonlyArray<string> }).keys;

/** The panel lists the older answer's key while `shareLinks` holds only the newer answer's key for the same link. */
const stalePanel = async () => {
  vi.spyOn(api, 'getPageShares').mockResolvedValue({ shares: [LINK] } as never);
  const older = (await runCommand(LoadShares({ pageId: PAGE }))).message;
  const newer = (await runCommand(LoadShares({ pageId: PAGE }))).message;
  const model = run(start(), Message.ShareToggled({ placement: 'desktop' }), older as Message).model;

  return { model, olderKey: keysOf(older)[0]!, newerKey: keysOf(newer)[0]!, newer: newer as Message };
};

describe('the header Share panel with a row key that holds nothing', () => {
  it('[5] draws no address for the stale key, and does for the key that the last answer holds', async () => {
    const { model, olderKey, newerKey, newer } = await stalePanel();
    expect(olderKey).not.toBe(newerKey);
    expect(model.actions.share.links).toEqual([olderKey]);
    inPanel(model,
      sceneExpect(selector('[data-header-panel]')).not.toContainText(TOKEN),
      sceneExpect(selector('[data-header-panel]')).not.toContainText('https://'),
      sceneExpect(role('link')).not.toExist(),
      sceneExpect(role('button', { name: text('share.copyLink') })).not.toExist());
    // Control: the same panel, shown with the newer key, draws the address.
    inPanel(run(model, newer).model, sceneExpect(role('link')).toExist(), sceneExpect(selector('[data-header-panel]')).toContainText(URL_OF_TOKEN));
  });

  it('[5] copy with the stale key writes nothing and shows the copy-failed error toast', async () => {
    const { model, olderKey } = await stalePanel();
    const writeText = clipboard();
    const asked = run(model, Message.ShareCopyRequested({ id: olderKey }));
    const [command] = only(asked.commands, 'HeaderCopyShare');
    expect(command).toBeDefined();
    const { toasts } = await runCommand(command!);
    expect(writeText).not.toHaveBeenCalled();
    expect(toasts).toEqual([expect.objectContaining({ tone: 'error', text: text('share.copyFailed') })]);
    const markdown = await runCommand(CopyShare({ id: olderKey, markdown: true, locale: 'en' }));
    expect(writeText).not.toHaveBeenCalled();
    expect(markdown.toasts).toEqual([expect.objectContaining({ tone: 'error', text: text('share.mdCopyFailed') })]);
  });

  it('[5] revoke with a stale key, or a key never issued, sends no request and the answer is a failure', async () => {
    const { model, olderKey } = await stalePanel();
    const revoke = vi.spyOn(api, 'revokeShareLink').mockResolvedValue(undefined as never);
    const confirmed = run(model, Message.ShareRevokeAsked({ id: olderKey }), Message.ShareRevokeConfirmed());
    const [command] = only(confirmed.commands, 'HeaderRevokeShare');
    const { message, toasts } = await runCommand(command!);
    expect(message).toEqual(Message.ShareRevoked({ pageId: PAGE, ok: false, keys: null }));
    expect(toasts.map(toast => toast.tone)).toEqual(['error']);
    const never = await runCommand(RevokeShare({ id: 'share-never-issued', pageId: PAGE, locale: 'en' }));
    expect(never.message).toEqual(Message.ShareRevoked({ pageId: PAGE, ok: false, keys: null }));
    expect(never.toasts.map(toast => toast.tone)).toEqual(['error']);
    expect(revoke).not.toHaveBeenCalled();
    // The question stays open on the panel, so a person can answer it again.
    expect(run(confirmed.model, message).model.actions.share).toMatchObject({ revoking: olderKey, busy: false });
  });

  it('[6] after a stale copy and a stale revoke, no link id or address is in a Model, a Message or a Command argument', async () => {
    const { model, olderKey } = await stalePanel();
    vi.spyOn(api, 'revokeShareLink').mockResolvedValue(undefined as never);
    clipboard();
    const done = await drive(model, [Message.ShareCopyRequested({ id: olderKey }), Message.ShareRevokeAsked({ id: olderKey }), Message.ShareRevokeConfirmed()], ['HeaderCopyShare', 'HeaderRevokeShare']);
    expect(done.recorded.commands.map(command => command.name)).toEqual(expect.arrayContaining(['HeaderCopyShare', 'HeaderRevokeShare']));
    const json = recordedJson(done.recorded);
    expect(json).toContain(olderKey); // the recording holds the keys, so the checks below can fail

    for (const secret of [TOKEN, URL_OF_TOKEN, 'https://', '/share/']) expect(json).not.toContain(secret);
    expect(api.revokeShareLink).not.toHaveBeenCalled();
  });
});
