// @vitest-environment jsdom
// FD-95 (docs/foldkit/shell-parity-failures-5.md): a new page, and answers that arrive late.
import { describe, expect, it } from 'vitest';
import { run, start, target } from './actions.steps';
import { initActions } from './actionsModel';
import { Message } from './message';
import { type Model } from './model';

const TABLE = { activeViewId: 'v-open', views: [{ id: 'v-open', name: 'Open' }, { id: 'v-all', name: 'All' }] };

const STARS = { spaces: [], pages: ['page-runbook'] };

const NODE = { id: 'page-runbook', type: 'page', role: 'manager', can: { manage: true }, restricted: false } as never;

/** The first page, with every slice of the actions touched and the History dialog open. */
const busy = (): Model => run(start({ actions: target({ table: TABLE }) }),
  Message.GotStars({ stars: STARS }), Message.MoreToggled(), Message.FormRequested(), Message.ExportToggled({ placement: 'desktop' }), Message.ExportChildren({ value: true }),
  Message.ShareToggled({ placement: 'desktop' }), Message.ShareMarkdown({ value: true }), Message.HistoryOpened(), Message.HistoryLoaded({ pageId: 'page-runbook', entries: [{ rev: 2, createdAt: '2026-11-04T09:00:00.000Z' }] }),
).model;

const moveTo = (model: Model, pageId: string) => run(model, Message.Synced({ context: { ...model.context, actions: target({ pageId, routeLifetime: 2 }) } }));

describe('FD-95 a new page id', () => {
  it('closes the open dialog, resets every slice and keeps the stars', () => {
    const before = busy();
    expect(before.dialog.isOpen).toBe(true);
    expect(before.actions).toMatchObject({ more: false, creatingForm: true, exports: { open: 'desktop', children: true }, share: { open: 'desktop', markdown: true }, history: { open: true, selected: 2 } });
    const after = moveTo(before, 'page-handbook');
    expect(after.model.dialog.isOpen).toBe(false);
    expect(after.model.actions).toEqual({ ...initActions, stars: STARS });
    expect(after.commands.map(command => command.name)).toEqual(expect.arrayContaining(['HeaderClearHistory', 'HeaderClearInviteLink']));
  });

  it('a change that keeps the page keeps the dialog and the slices', () => {
    const before = busy();
    const same = run(before, Message.Synced({ context: { ...before.context, actions: target({ table: TABLE, canEdit: false }) } })).model;
    expect(same.dialog.isOpen).toBe(true);
    expect(same.actions.history.open).toBe(true);
  });

  it('also closes the access dialog, and the label of the last page does not stay', () => {
    const open = run(start(), Message.GotPageNode({ pageId: 'page-runbook', restricted: true }), Message.AccessOpened({ id: 'page-runbook', title: 'Deploy runbook' }), Message.GotNode({ id: 'page-runbook', status: 'ready', node: NODE })).model;
    const after = moveTo(open, 'page-handbook').model;
    expect(after.dialog.isOpen).toBe(false);
    expect(after.actions.access).toMatchObject({ open: false, restricted: null, node: { status: 'loading', data: null } });
  });
});

describe('FD-95 late answers of the page that was left', () => {
  const late = [
    ['an export', Message.ExportSettled({ pageId: 'page-runbook', outcome: { _tag: 'Clean' } })],
    ['a share list', Message.ShareLoaded({ pageId: 'page-runbook', keys: ['sh-1'] })],
    ['a created share link', Message.ShareCreated({ pageId: 'page-runbook', keys: ['sh-1'] })],
    ['a revoked share link', Message.ShareRevoked({ pageId: 'page-runbook', ok: true, keys: [] })],
    ['a history list', Message.HistoryLoaded({ pageId: 'page-runbook', entries: [{ rev: 9, createdAt: '2026-11-04T09:00:00.000Z' }] })],
    ['a version', Message.VersionLoaded({ pageId: 'page-runbook', rev: 9, ok: true, kind: 'markdown', file: null })],
    ['a restore', Message.Restored({ pageId: 'page-runbook', ok: true })],
    ['a made form', Message.FormSettled({ pageId: 'page-runbook', created: 'form-1' })],
    ['a replaced file', Message.ReplaceSettled({ pageId: 'page-runbook' })],
    ['the lock label', Message.GotPageNode({ pageId: 'page-runbook', restricted: true })],
  ] as const;

  it.each(late)('%s changes nothing and asks for nothing', (_label, message) => {
    const away = moveTo(busy(), 'page-handbook').model;
    const result = run(away, message);
    expect(result.model).toEqual(away);
    expect(result.commands).toEqual([]);
    expect(result.outs).toEqual([]);
  });
});
