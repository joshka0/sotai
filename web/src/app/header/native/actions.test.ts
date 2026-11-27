// @vitest-environment jsdom
// FD-70 to FD-73 (docs/foldkit/shell-parity-failures-5.md): the page row, the star, Create form and Replace file.
import { QueryClient } from '@tanstack/react-query';
import { expect as sceneExpect, given, role, scene } from 'foldkit/scene';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { api } from '../../api';
import { runCommand, text, useEnglish } from '../../sidebar/page/dialogs.steps';
import { ReplaceFile, ToggleStar } from './actionsCommand';
import { desktopActionsView } from './actionsView';
import { h, labels, only, run, start, target } from './actions.steps';
import { Message } from './message';
import { type Model } from './model';
import { update } from './update';

beforeAll(useEnglish);

afterEach(() => {
  vi.restoreAllMocks();
});

const TABLE = {
  activeViewId: 'v-open',
  views: [
    { id: 'v-open', name: 'Open' },
    { id: 'v-all', name: 'All' },
  ],
};

const slot = () => h.span([], []);

const row = (model: Model) => labels(desktopActionsView(model, { locale: 'en', slot }, h));

const sceneOf = { update, view: (model: Model, b: typeof h) => desktopActionsView(model, { locale: 'en', slot }, b) };

const page = (overrides: Parameters<typeof target>[0] = {}) => start({ actions: target(overrides) });

describe('FD-70 the order of the row', () => {
  it('an editor of a table page sees history, share, export, create form, access and star, in that order', () => {
    expect(row(page({ table: TABLE }))).toEqual([
      text('header.history'),
      text('share.button'),
      text('export.button'),
      text('routes.form.createFromTable'),
      'Page access',
      text('star.add', { noun: 'page' }),
    ]);
  });

  it('an editor of a file page sees history, share, replace and the file links before create form, access and star; export is gone', () => {
    const labelsOfFile = row(page({ fileActions: true }));
    expect(labelsOfFile.slice(0, 3)).toEqual([text('header.history'), text('share.button'), text('files.replace.action')]);
    expect(labelsOfFile.at(-2)).toBe('Page access');
    expect(labelsOfFile).not.toContain(text('export.button'));
  });

  it('a viewer sees no share, no replace and no create form', () => {
    expect(row(page({ canEdit: false, table: TABLE }))).toEqual([
      text('header.history'),
      text('export.button'),
      'Page access',
      text('star.add', { noun: 'page' }),
    ]);
    const viewerOfFile = row(page({ canEdit: false, fileActions: true }));
    expect(viewerOfFile).not.toContain(text('files.replace.action'));
    expect(viewerOfFile).not.toContain(text('share.button'));
  });
});

describe('FD-71 the star', () => {
  const starred = (...pages: string[]) => ({ spaces: [], pages });

  it('is optimistic, then settles with the server', async () => {
    const client = new QueryClient();
    client.setQueryData(['stars'], starred());
    let during: unknown;
    vi.spyOn(api, 'setPageStar').mockImplementation(async () => {
      during = client.getQueryData(['stars']);

      return undefined as never;
    });
    await runCommand(ToggleStar({ id: 'page-runbook', starred: true }), { client });
    expect(during).toEqual(starred('page-runbook'));
    expect(api.setPageStar).toHaveBeenCalledWith('page-runbook', true);
  });

  it('rolls back when the server refuses', async () => {
    const client = new QueryClient();
    client.setQueryData(['stars'], starred('page-other'));
    vi.spyOn(api, 'setPageStar').mockRejectedValue(new Error('offline'));
    await runCommand(ToggleStar({ id: 'page-runbook', starred: true }), { client });
    expect(client.getQueryData(['stars'])).toEqual(starred('page-other'));
  });

  it('asks for the opposite of what the cache holds, and follows a change made elsewhere', () => {
    const unstarred = page();
    expect(only(run(unstarred, Message.StarToggled()).commands, 'HeaderToggleStar').map((command) => command.args)).toEqual([
      { id: 'page-runbook', starred: true },
    ]);
    const elsewhere = run(unstarred, Message.GotStars({ stars: starred('page-runbook') })).model;
    scene(sceneOf, given(elsewhere), sceneExpect(role('button', { name: text('star.remove', { noun: 'page' }) })).toHaveAttr('aria-pressed', 'true'));
    expect(only(run(elsewhere, Message.StarToggled()).commands, 'HeaderToggleStar').map((command) => command.args)).toEqual([
      { id: 'page-runbook', starred: false },
    ]);
  });
});

describe('FD-72 Create form', () => {
  const FORM = Message.FormRequested();

  it('is off while it runs, and a second press sends nothing', () => {
    const running = run(page({ table: TABLE }), FORM);
    expect(only(running.commands, 'HeaderCreateForm').map((command) => command.args)).toEqual([{ pageId: 'page-runbook', space: 'one', locale: 'en' }]);
    scene(sceneOf, given(running.model), sceneExpect(role('button', { name: text('routes.form.createFromTable') })).toBeDisabled());
    expect(only(run(running.model, FORM).commands, 'HeaderCreateForm')).toEqual([]);
  });

  it('a viewer, and a page that is not a table, send nothing', () => {
    expect(run(page({ table: TABLE, canEdit: false }), FORM).commands).toEqual([]);
    expect(run(page(), FORM).commands).toEqual([]);
  });

  it('a made form opens only while the page is still the same', () => {
    const running = run(page({ table: TABLE }), FORM).model;
    expect(run(running, Message.FormSettled({ pageId: 'page-runbook', created: 'form-1' })).outs).toEqual([{ _tag: 'Navigate', url: '/s/one/p/form-1' }]);
    const away = run(running, Message.Synced({ context: { ...running.context, actions: target({ pageId: 'page-other', routeLifetime: 2 }) } }));
    expect(run(away.model, Message.FormSettled({ pageId: 'page-runbook', created: 'form-1' })).outs).toEqual([]);
  });

  it('a refused form shows a toast and enables the button again', async () => {
    vi.spyOn(api, 'createFormFromTable').mockRejectedValue(new Error('boom'));
    const running = run(page({ table: TABLE }), FORM);
    const { message, toasts } = await runCommand(only(running.commands, 'HeaderCreateForm')[0]!);
    expect(toasts.map((toast) => toast.tone)).toEqual(['error']);
    expect(run(running.model, message).model.actions.creatingForm).toBe(false);
  });
});

describe('FD-73 Replace file', () => {
  const file = () => new File([new Uint8Array(2048)], 'runbook-v2.pdf', { type: 'application/pdf' });
  const replacing = () => run(page({ fileActions: true }), Message.FileChosen({ file: file() }));

  it('is off and spins while it runs, and a second file sends nothing', () => {
    const running = replacing();
    scene(sceneOf, given(running.model), sceneExpect(role('button', { name: text('files.replace.action') })).toBeDisabled());
    expect(only(run(running.model, Message.FileChosen({ file: file() })).commands, 'HeaderReplaceFile')).toEqual([]);
    expect(run(running.model, Message.ReplaceSettled({ pageId: 'page-runbook' })).model.actions.replacing).toBe(false);
  });

  it('an unchanged file toasts that nothing changed', async () => {
    vi.spyOn(api, 'replacePageFile').mockResolvedValue({ id: 'page-runbook', previousRev: null } as never);
    const { toasts } = await runCommand(ReplaceFile({ pageId: 'page-runbook', space: 'one', file: file(), locale: 'en' }));
    expect(toasts.map((toast) => toast.text)).toEqual([text('files.replace.same')]);
  });

  it('a changed file toasts with Undo, which restores the previous revision', async () => {
    vi.spyOn(api, 'replacePageFile').mockResolvedValue({ id: 'page-runbook', previousRev: 3 } as never);
    vi.spyOn(api, 'restoreVersion').mockResolvedValue(undefined as never);
    const { toasts } = await runCommand(ReplaceFile({ pageId: 'page-runbook', space: 'one', file: file(), locale: 'en' }));
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({ text: text('files.replace.done'), label: text('files.replace.undo') });
    toasts[0]?.onAction?.();
    await vi.waitFor(() => expect(api.restoreVersion).toHaveBeenCalledWith('page-runbook', 3));
  });

  it('a refused upload shows a toast and lets the button work again', async () => {
    vi.spyOn(api, 'replacePageFile').mockRejectedValue(new Error('boom'));
    const { message, toasts } = await runCommand(ReplaceFile({ pageId: 'page-runbook', space: 'one', file: file(), locale: 'en' }));
    expect(toasts.map((toast) => toast.tone)).toEqual(['error']);
    expect(run(replacing().model, message).model.actions.replacing).toBe(false);
  });
});
