// @vitest-environment jsdom
// FD-82 (docs/foldkit/shell-parity-failures-5.md): the History dialog.
import * as Dialog from '@foldkit/ui/dialog';
import { Effect, Schema } from 'effect';
import { Mount as FoldkitMount } from 'foldkit';
import { expect as sceneExpect, given, Mount, role, scene } from 'foldkit/scene';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../../api';
import { runCommand, text, useEnglish } from '../../sidebar/page/dialogs.steps';
import { h, only, run, start, target } from './actions.steps';
import { headerDialogsView } from './dialogsView';
import { bodyOf, clearBodies } from './historyBodies';
import { LoadVersion, RestoreVersion } from './historyCommand';
import { Message } from './message';
import { type Model } from './model';
import { update } from './update';

beforeAll(useEnglish);

afterEach(() => { vi.restoreAllMocks(); clearBodies(); });

const ENTRIES = [{ rev: 5, createdAt: '2026-11-04T09:00:00.000Z' }, { rev: 4, createdAt: '2026-11-03T09:00:00.000Z' }, { rev: 3, createdAt: '2026-11-02T09:00:00.000Z' }];

const slot = () => h.span([], []);

const sceneOf = { update, view: (model: Model, b: typeof h) => headerDialogsView(model, { locale: 'en', slot }, b) };

/** The Markdown version draws through a Mount that tells the island which version to show. */
const ShowVersion = FoldkitMount.define('HeaderHistoryShowVersion', { args: { rev: Schema.Number }, messages: [Message.EffectFinished], execute: () => Effect.succeed(Message.EffectFinished()) });

const dialogMount = Mount.resolveAll([Dialog.AcquireResources({ id: 'header-dialog-1', focusSelector: '[autofocus]' }), Dialog.Message.SucceededAcquireResources()]);

const versionMount = Mount.resolveAll([ShowVersion({ rev: 5 }), Message.EffectFinished()]);

const open = (overrides: Parameters<typeof target>[0] = {}) => run(start({ actions: target(overrides) }), Message.HistoryOpened());

const listed = (overrides: Parameters<typeof target>[0] = {}, ...more: Parameters<typeof run>[1][]) =>
  run(open(overrides).model, Message.HistoryLoaded({ pageId: 'page-runbook', entries: ENTRIES }), ...more);

const markdown = (...more: Parameters<typeof run>[1][]) => listed({}, Message.VersionLoaded({ pageId: 'page-runbook', rev: 5, ok: true, kind: 'markdown', file: null }), ...more);

const version = (rev: number, body: unknown, file: unknown = null) => vi.spyOn(api, 'getPageHistoryVersion').mockResolvedValueOnce({ body, file } as never) && rev;

describe('FD-82 opening and selecting', () => {
  it('opening reads the list, and the newest version is selected and read', () => {
    expect(only(open().commands, 'HeaderLoadHistory')).toHaveLength(1);
    const loaded = listed();
    expect(loaded.model.actions.history).toMatchObject({ selected: 5, version: { status: 'loading' } });
    expect(only(loaded.commands, 'HeaderLoadVersion').map(command => command.args)).toEqual([{ pageId: 'page-runbook', rev: 5, pagePath: 'ops/runbook.md', compare: false }]);
  });

  it('a later read of the list keeps the version that the person chose', () => {
    const picked = listed({}, Message.HistoryPicked({ rev: 3 }));
    const again = run(picked.model, Message.HistoryLoaded({ pageId: 'page-runbook', entries: ENTRIES }));
    expect(again.model.actions.history.selected).toBe(3);
  });

  it('a late answer for another row or another page is ignored', () => {
    const picked = listed({}, Message.HistoryPicked({ rev: 4 })).model;
    const lateRow = run(picked, Message.VersionLoaded({ pageId: 'page-runbook', rev: 5, ok: true, kind: 'markdown', file: null })).model;
    expect(lateRow.actions.history.version.status).toBe('loading');
    const latePage = run(picked, Message.VersionLoaded({ pageId: 'page-other', rev: 4, ok: true, kind: 'markdown', file: null })).model;
    expect(latePage.actions.history.version.status).toBe('loading');
    expect(run(open().model, Message.HistoryLoaded({ pageId: 'page-other', entries: ENTRIES })).model.actions.history.list._tag).toBe('Loading');
  });

  it('a failed list shows Retry, and Retry reads again', () => {
    const failed = run(open().model, Message.HistoryLoaded({ pageId: 'page-runbook', entries: null }));
    scene(sceneOf, given(failed.model), dialogMount, sceneExpect(role('button', { name: text('auth.retry') })).toExist());
    expect(only(run(failed.model, Message.HistoryRetried()).commands, 'HeaderLoadHistory')).toHaveLength(1);
  });
});

describe('FD-82 the versions', () => {
  it('a Markdown version keeps its text for the island, and the answer holds none of it', async () => {
    version(5, '# Deploy runbook\nRoll back with the previous tag.');
    const { message } = await runCommand(LoadVersion({ pageId: 'page-runbook', rev: 5, pagePath: 'ops/runbook.md', compare: false }));
    expect(message).toEqual(Message.VersionLoaded({ pageId: 'page-runbook', rev: 5, ok: true, kind: 'markdown', file: null }));
    expect(bodyOf(5)).toBe('# Deploy runbook\nRoll back with the previous tag.');
    expect(JSON.stringify(message)).not.toContain('Roll back');
  });

  it('a board version is an svg, a file version carries its file, and a version with no text is empty', async () => {
    version(5, '<svg/>');
    expect((await runCommand(LoadVersion({ pageId: 'page-runbook', rev: 5, pagePath: 'maps/flow.excalidraw.svg', compare: false }))).message).toMatchObject({ kind: 'svg' });
    version(4, null, { path: 'files/runbook.pdf', ext: '.pdf', size: 20480 });
    expect((await runCommand(LoadVersion({ pageId: 'page-runbook', rev: 4, pagePath: 'files/runbook.pdf', compare: false }))).message).toMatchObject({ kind: 'file', file: { ext: '.pdf' } });
    version(3, null);
    expect((await runCommand(LoadVersion({ pageId: 'page-runbook', rev: 3, pagePath: 'ops/runbook.md', compare: false }))).message).toMatchObject({ kind: 'empty' });
  });

  it('a version that cannot be read is a failure, and a failed one shows its line', async () => {
    vi.spyOn(api, 'getPageHistoryVersion').mockRejectedValue(new ApiError(500, 'boom'));
    const { message } = await runCommand(LoadVersion({ pageId: 'page-runbook', rev: 5, pagePath: 'ops/runbook.md', compare: false }));
    expect(message).toMatchObject({ ok: false });
    const failed = run(listed().model, message).model;
    scene(sceneOf, given(failed), dialogMount, sceneExpect(role('dialog')).toContainText(text('history.panel.contentLoadFailed')));
  });
});

describe('FD-82 Restore', () => {
  const restore = () => role('button', { name: text('history.panel.restoreThisVersion') });

  it('is off while the version loads, and asks nothing until it is ready', () => {
    scene(sceneOf, given(listed().model), dialogMount, sceneExpect(restore()).toBeDisabled());
    expect(run(listed().model, Message.RestoreAsked()).model.actions.history.confirming).toBe(false);
    expect(run(markdown().model, Message.RestoreAsked()).model.actions.history.confirming).toBe(true);
  });

  it('is for editors only', () => {
    const viewer = listed({ canEdit: false }, Message.VersionLoaded({ pageId: 'page-runbook', rev: 5, ok: true, kind: 'markdown', file: null }));
    scene(sceneOf, given(viewer.model), dialogMount, versionMount, sceneExpect(restore()).not.toExist());
    expect(run(viewer.model, Message.RestoreAsked()).model.actions.history.confirming).toBe(false);
  });

  it('a success refreshes the page, the tree and the history, and closes the dialog', async () => {
    vi.spyOn(api, 'restoreVersion').mockResolvedValue(undefined as never);
    const confirmed = markdown(Message.RestoreAsked(), Message.RestoreConfirmed());
    expect(only(confirmed.commands, 'HeaderRestoreVersion').map(command => command.args)).toEqual([{ pageId: 'page-runbook', space: 'one', rev: 5, locale: 'en' }]);
    const { message, client } = await runCommand(RestoreVersion({ pageId: 'page-runbook', space: 'one', rev: 5, locale: 'en' }));
    const invalidated = vi.spyOn(client, 'invalidateQueries');
    expect(message).toEqual(Message.Restored({ pageId: 'page-runbook', ok: true }));
    await runCommand(RestoreVersion({ pageId: 'page-runbook', space: 'one', rev: 5, locale: 'en' }), { client });
    expect(invalidated.mock.calls.map(call => (call[0] as { queryKey: unknown[] }).queryKey)).toEqual([['page', 'page-runbook'], ['tree', 'one'], ['history', 'page-runbook']]);
    const done = run(confirmed.model, message);
    expect(done.model.dialog.isOpen).toBe(false);
    expect(done.model.actions.history.open).toBe(false);
  });

  it('a refusal keeps the dialog and the question state, with a toast', async () => {
    vi.spyOn(api, 'restoreVersion').mockRejectedValue(new ApiError(500, 'boom'));
    const confirmed = markdown(Message.RestoreAsked(), Message.RestoreConfirmed());
    const { message, toasts } = await runCommand(RestoreVersion({ pageId: 'page-runbook', space: 'one', rev: 5, locale: 'en' }));
    expect(toasts.map(toast => toast.tone)).toEqual(['error']);
    expect(run(confirmed.model, message).model.actions.history).toMatchObject({ open: true, restoring: false });
  });
});

describe('FD-82 closing', () => {
  it('clears the held text', () => {
    const closed = run(markdown().model, Message.GotDialog({ message: Dialog.Message.RequestedClose() }));
    expect(only(closed.commands, 'HeaderClearHistory')).toHaveLength(1);
    expect(closed.model.actions.history.open).toBe(false);
  });
});
