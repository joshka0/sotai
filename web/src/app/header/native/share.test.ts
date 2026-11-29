// @vitest-environment jsdom
// FD-81 (docs/foldkit/shell-parity-failures-5.md): the Share panel.
import { expect as sceneExpect, given, Mount, role, scene, selector } from 'foldkit/scene';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../../api';
import { runCommand, text, useEnglish } from '../../sidebar/page/dialogs.steps';
import { h, only, run, start, target } from './actions.steps';
import { SharePanel } from './bellMount';
import { CopyShare, CreateShare, LoadShares, RevokeShare } from './shareCommand';
import { desktopActionsView } from './actionsView';
import { Message } from './message';
import { type Model } from './model';
import { update } from './update';

beforeAll(useEnglish);

afterEach(() => {
  vi.restoreAllMocks();
});

const slot = () => h.span([], []);

const sceneOf = { update, view: (model: Model, b: typeof h) => desktopActionsView(model, { locale: 'en', slot }, b) };

/** The panel's Mount answers by closing it, so a scene asserts first and lets the Mount end the panel last. */
const inPanel = (model: Model, ...steps: Parameters<typeof scene<Model, Message>> extends [unknown, ...infer Rest] ? Rest : never) =>
  scene(
    sceneOf,
    given(model),
    ...steps,
    Mount.resolveAll([SharePanel({ buttonId: 'header-action-share-desktop' }), Message.ShareClosed({ restoreFocus: false })]),
    Mount.expectEnded(SharePanel({ buttonId: 'header-action-share-desktop' })),
  );

const LINK = { id: 'sh-1', url: 'https://wiki.example.com/s/Xk3pQ9vL', mdUrl: 'https://wiki.example.com/s/Xk3pQ9vL.md', createdAt: '2026-11-01T09:00:00.000Z' };

const opened = (...more: Parameters<typeof run>[1][]) => run(start(), Message.ShareToggled({ placement: 'desktop' }), ...more);

const clipboard = (writeText = vi.fn(async () => {})) => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

  return writeText;
};

describe('FD-81 opening', () => {
  it('reads the links again each time, and shows a line when the read fails', () => {
    const first = opened();
    expect(only(first.commands, 'HeaderLoadShares').map((command) => command.args)).toEqual([{ pageId: 'page-runbook' }]);
    const second = run(first.model, Message.ShareToggled({ placement: 'desktop' }), Message.ShareToggled({ placement: 'desktop' }));
    expect(only(second.commands, 'HeaderLoadShares')).toHaveLength(1);
    const failed = run(first.model, Message.ShareLoaded({ pageId: 'page-runbook', keys: null })).model;
    inPanel(
      failed,
      sceneExpect(selector('[data-header-panel]')).toContainText(text('share.createFailed')),
      sceneExpect(role('button', { name: text('share.createLink') })).not.toExist(),
    );
  });

  it('a failed read is the null answer, whatever the failure', async () => {
    vi.spyOn(api, 'getPageShares').mockRejectedValue(new ApiError(500, 'boom'));
    expect((await runCommand(LoadShares({ pageId: 'page-runbook' }))).message).toEqual(Message.ShareLoaded({ pageId: 'page-runbook', keys: null }));
  });

  it('a viewer has no Share', () => {
    const viewer = start({ actions: target({ canEdit: false }) });
    expect(run(viewer, Message.ShareToggled({ placement: 'desktop' })).model).toEqual(viewer);
  });
});

describe('FD-81 Create', () => {
  const shares = () => vi.spyOn(api, 'getPageShares').mockResolvedValue({ shares: [LINK] } as never);

  it('sends the expiry as a UTC ISO time, and none when the field is empty', async () => {
    vi.spyOn(api, 'createShareLink').mockResolvedValue({ id: 'sh-1' } as never);
    shares();
    clipboard();
    await runCommand(CreateShare({ pageId: 'page-runbook', expiresAt: '2026-12-01T09:30', locale: 'en' }));
    const sent = vi.mocked(api.createShareLink).mock.calls[0]?.[1] as { expiresAt: string };
    expect(sent.expiresAt).toMatch(/^2026-12-01T\d\d:30:00\.000Z$/);
    expect(new Date(sent.expiresAt).getTime()).toBe(new Date(2026, 11, 1, 9, 30).getTime());
    await runCommand(CreateShare({ pageId: 'page-runbook', expiresAt: null, locale: 'en' }));
    expect(vi.mocked(api.createShareLink).mock.calls[1]?.[1]).toEqual({});
  });

  it('copies the new address and says so', async () => {
    vi.spyOn(api, 'createShareLink').mockResolvedValue({ id: 'sh-1' } as never);
    shares();
    const writeText = clipboard();
    const { message, toasts } = await runCommand(CreateShare({ pageId: 'page-runbook', expiresAt: null, locale: 'en' }));
    expect(writeText).toHaveBeenCalledWith(LINK.url);
    expect(toasts.map((toast) => toast.text)).toEqual([text('share.linkCopied')]);
    expect(message).toMatchObject({ _tag: 'ShareCreated', pageId: 'page-runbook', keys: [expect.stringMatching(/^share-\d+$/)] });
  });

  it('a refused create shows a toast and leaves the list as it was', async () => {
    vi.spyOn(api, 'createShareLink').mockRejectedValue(new ApiError(500, 'boom'));
    const listed = opened(Message.ShareLoaded({ pageId: 'page-runbook', keys: ['sh-0'] }), Message.ShareCreateRequested());
    const { message, toasts } = await runCommand(only(listed.commands, 'HeaderCreateShare')[0]!);
    expect(toasts.map((toast) => toast.tone)).toEqual(['error']);
    expect(run(listed.model, message).model.actions.share).toMatchObject({ creating: false, links: ['sh-0'] });
  });

  it('a second press while it runs sends nothing', () => {
    const creating = opened(
      Message.ShareLoaded({ pageId: 'page-runbook', keys: [] }),
      Message.ShareExpiry({ value: '2026-12-01T09:30' }),
      Message.ShareCreateRequested(),
    );

    expect(only(creating.commands, 'HeaderCreateShare').map((command) => command.args)).toEqual([
      { pageId: 'page-runbook', expiresAt: '2026-12-01T09:30', locale: 'en' },
    ]);
    expect(only(run(creating.model, Message.ShareCreateRequested()).commands, 'HeaderCreateShare')).toEqual([]);
  });
});

describe('FD-81 Revoke', () => {
  /** The panel as it is after the read of the page's links and Revoke on the first one. The key is the row key that the read made up, not the server's id. */
  const askedOf = async () => {
    vi.spyOn(api, 'getPageShares').mockResolvedValue({ shares: [LINK] } as never);
    const { message } = await runCommand(LoadShares({ pageId: 'page-runbook' }));
    const key = (message as { keys: ReadonlyArray<string> }).keys[0]!;

    return { key, model: opened(message as Message, Message.ShareRevokeAsked({ id: key })).model };
  };

  it('asks inline first', async () => {
    const { model } = await askedOf();
    inPanel(model, sceneExpect(role('alertdialog', { name: text('share.revokeConfirmTitle') })).toExist());
    expect(only(run(model, Message.ShareRevokeCancelled()).commands, 'HeaderRevokeShare')).toEqual([]);
    expect(run(model, Message.ShareRevokeCancelled()).model.actions.share.revoking).toBeNull();
  });

  it('a refusal keeps the question open, with a toast', async () => {
    vi.spyOn(api, 'revokeShareLink').mockRejectedValue(new ApiError(500, 'boom'));
    const { key, model } = await askedOf();
    const confirmed = run(model, Message.ShareRevokeConfirmed());
    const { message, toasts } = await runCommand(only(confirmed.commands, 'HeaderRevokeShare')[0]!);
    expect(api.revokeShareLink).toHaveBeenCalledExactlyOnceWith('sh-1');
    expect(toasts.map((toast) => toast.tone)).toEqual(['error']);
    expect(run(confirmed.model, message).model.actions.share).toMatchObject({ revoking: key, busy: false });
  });

  it('a success closes the question and shows the list that the server now holds', async () => {
    vi.spyOn(api, 'revokeShareLink').mockResolvedValue(undefined as never);
    const { key, model } = await askedOf();
    vi.spyOn(api, 'getPageShares').mockResolvedValue({ shares: [] } as never);
    const confirmed = run(model, Message.ShareRevokeConfirmed());
    const { message } = await runCommand(RevokeShare({ id: key, pageId: 'page-runbook', locale: 'en' }));
    expect(api.revokeShareLink).toHaveBeenCalledExactlyOnceWith('sh-1');
    expect(run(confirmed.model, message).model.actions.share).toMatchObject({ revoking: null, busy: false, links: [] });
  });
});

describe('FD-81 the list and Copy', () => {
  it('leaves the loading line once the links arrive, and offers Create link', () => {
    inPanel(
      opened().model,
      sceneExpect(selector('[data-header-panel]')).toContainText(text('ui.loading')),
      sceneExpect(role('button', { name: text('share.createLink') })).not.toExist(),
    );
    inPanel(opened(Message.ShareLoaded({ pageId: 'page-runbook', keys: [] })).model, sceneExpect(role('button', { name: text('share.createLink') })).toExist());
  });

  let key = '';

  const copy = async (markdown: boolean, writeText?: () => Promise<void>) => {
    vi.spyOn(api, 'getPageShares').mockResolvedValue({ shares: [LINK] } as never);
    vi.spyOn(api, 'createShareLink').mockResolvedValue({ id: 'sh-1' } as never);

    if (writeText) clipboard(vi.fn(writeText));
    else Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    const created = await runCommand(CreateShare({ pageId: 'page-runbook', expiresAt: null, locale: 'en' }));
    key = (created.message as { keys: ReadonlyArray<string> }).keys[0]!;

    return runCommand(CopyShare({ id: key, markdown, locale: 'en' }));
  };

  it('copies the md address of the link when the Markdown mode is on, and the human address otherwise', async () => {
    const writeText = clipboard();
    expect((await copy(true, async () => {})).toasts.map((toast) => toast.text)).toEqual([text('share.mdCopied')]);
    clipboard(writeText);
    await runCommand(CopyShare({ id: key, markdown: false, locale: 'en' }));
    expect(vi.mocked(writeText).mock.calls.map((call) => (call as unknown as string[])[0])).toContain(LINK.url);
  });

  it('a clipboard that refuses, or no clipboard at all, says so in an error toast and does not throw', async () => {
    const denied = await copy(true, async () => {
      throw new Error('denied');
    });

    expect(denied.toasts).toEqual([expect.objectContaining({ tone: 'error', text: text('share.mdCopyFailed') })]);
    const none = await copy(false);
    expect(none.toasts).toEqual([expect.objectContaining({ tone: 'error', text: text('share.copyFailed') })]);
  });
});
