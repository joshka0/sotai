// @vitest-environment jsdom
// FD-60 to FD-64 (docs/foldkit/shell-parity-failures-5.md): New page, New base and Save as base.
import { expect as sceneExpect, given, Mount, role, scene, selector } from 'foldkit/scene';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { api } from '../../api';
import * as reveal from '../treeRevealStore';
import { CreateBase } from './baseCommand';
import { dialogMount, dialogScene, names, only, run, runCommand, shows, start, text, useEnglish } from './dialogs.steps';
import { SelectOnFocus } from './createMount';
import { Message } from './message';
import { type Model } from './model';

beforeAll(useEnglish);

afterEach(() => { vi.restoreAllMocks(); });

const page = (id: string, title: string, path: string) => ({ id, title, path, kind: 'doc', space: 'one', order: 0, status: 'published', updatedAt: '2026-11-01T09:00:00.000Z', children: [] });

const TREE = { tree: [
  page('p-notes', 'Release notes', 'release-notes.md'),
  { ...page('f-archive', 'Archive', 'archive'), kind: 'folder', children: [page('p-old', 'Q3 plan', 'archive/q3-plan.md')] },
] };

const ready = () => run(start(), Message.GotTree({ space: 'one', status: 'ready', tree: TREE as never })).model;

const dialog = (model: Model) => model.dialog ?? (() => { throw new Error('No dialog is open'); })();

const NAME = '#sidebar-create-name';

/** New base also draws the name field with its own Mount. */
const showsBase = (model: Model, ...steps: Parameters<typeof shows> extends [unknown, ...infer Rest] ? Rest : never) => scene(dialogScene, given(model), Mount.resolveAll(dialogMount, [SelectOnFocus(), Message.EffectFinished()]), ...steps);

const sent = (model: Model, name: string, ...more: Parameters<typeof run>[1][]) => only(run(model, ...more).commands, name);

describe('FD-60 the page name', () => {
  const naming = (value: string) => run(ready(), Message.OpenedTaskBoard(), Message.ChosePageKind({ kind: 'doc', viaKey: false }), Message.EditedPageName({ value })).model;

  it('a blank name keeps Create and Enter off', () => {
    shows(given(naming('   ')), sceneExpect(role('button', { name: 'Create' })).toBeDisabled());
    expect(sent(naming('   '), 'SidebarCreateNewPage', Message.SubmittedDialog())).toEqual([]);
  });

  it('a name that clashes in the folder, ignoring case, keeps Create and Enter off and offers Open it', () => {
    const clash = naming('RELEASE NOTES');
    shows(given(clash), sceneExpect(role('button', { name: 'Create' })).toBeDisabled(), sceneExpect(role('button', { name: 'Open it' })).toExist());
    expect(sent(clash, 'SidebarCreateNewPage', Message.SubmittedDialog())).toEqual([]);
  });

  it('the same name in another folder is free', () => {
    const elsewhere = run(naming('Release notes'), Message.ChosePagePlace({ path: 'archive' })).model;
    expect(sent(elsewhere, 'SidebarCreateNewPage', Message.SubmittedDialog()).map(command => command.args)).toEqual([
      { space: 'one', title: 'Release notes', kind: 'doc', parentId: 'f-archive', parentPath: 'archive', administersSpace: false }]);
  });

  it('Open it closes the dialog and goes to the page that has the name', () => {
    const opened = run(naming('release notes'), Message.OpenedExistingPage({ id: 'p-notes' }));
    expect(opened.model.dialog).toBeNull();
    expect(opened.outs).toEqual([{ _tag: 'Navigate', url: '/s/one/p/p-notes' }]);
  });
});

describe('FD-61 the task board', () => {
  const board = () => run(ready(), Message.OpenedTaskBoard()).model;

  it('opens named Task board, with the tasks folder fixed', () => {
    shows(given(board()), sceneExpect(selector(NAME)).toHaveValue('Task board'));
    expect(sent(board(), 'SidebarCreateNewPage', Message.SubmittedDialog()).map(command => command.args)).toEqual([
      { space: 'one', title: 'Task board', kind: 'taskboard', parentId: '', parentPath: 'Tasks', administersSpace: false }]);
  });

  it('leaving the kind clears the name only when nobody touched it', () => {
    expect(dialog(run(board(), Message.ChosePageKind({ kind: 'doc', viaKey: false })).model)).toMatchObject({ kind: 'doc', name: '' });
    const renamed = run(board(), Message.EditedPageName({ value: 'Sprint 12' }), Message.ChosePageKind({ kind: 'doc', viaKey: false })).model;
    expect(dialog(renamed)).toMatchObject({ kind: 'doc', name: 'Sprint 12' });
  });
});

describe('FD-62 a double submit and a failure', () => {
  it('New page sends one request, and a failure keeps the dialog and enables Create again', () => {
    const named = run(ready(), Message.OpenedTaskBoard(), Message.ChosePageKind({ kind: 'doc', viaKey: false }), Message.EditedPageName({ value: 'Incident review' })).model;
    expect(sent(named, 'SidebarCreateNewPage', Message.SubmittedDialog(), Message.SubmittedDialog())).toHaveLength(1);
    const failed = run(named, Message.SubmittedDialog(), Message.PageMakeFailed({ text: 'Disk full' })).model;
    expect(dialog(failed)).toMatchObject({ _tag: 'CreatePage', pending: false, error: 'Disk full', name: 'Incident review' });
    shows(given(failed), sceneExpect(role('button', { name: 'Create' })).toBeEnabled());
  });

  it('New base sends one request, and a failure keeps the dialog', () => {
    const base = run(ready(), Message.OpenedNewBase({ dir: '' })).model;
    expect(sent(base, 'SidebarCreateBase', Message.SubmittedDialog(), Message.SubmittedDialog())).toHaveLength(1);
    expect(dialog(run(base, Message.SubmittedDialog(), Message.BaseFailed({ text: 'Disk full' })).model)).toMatchObject({ _tag: 'NewBase', pending: false, error: 'Disk full' });
  });

  it('Save as base sends one request, and a failure keeps the dialog', () => {
    const save = run(ready(), Message.OpenedSaveBase({ query: 'tag:runbook' })).model;
    expect(sent(save, 'SidebarCreateSavedBase', Message.SubmittedDialog(), Message.SubmittedDialog())).toHaveLength(1);
    expect(dialog(run(save, Message.SubmittedDialog(), Message.BaseFailed({ text: 'Disk full' })).model)).toMatchObject({ _tag: 'SaveBase', pending: false, error: 'Disk full' });
  });
});

describe('FD-63 New base', () => {
  const create = (value: string) => run(ready(), Message.OpenedNewBase({ dir: '' }), Message.EditedBaseField({ field: 'name', value }));

  it.each([['a slash', 'a/b'], ['an empty name', ''], ['a blank name', '   '], ['a trailing dot', 'Roadmap.']])('refuses %s', (_label, value) => {
    const refused = create(value);
    expect(sent(refused.model, 'SidebarCreateBase', Message.SubmittedDialog())).toEqual([]);
    showsBase(refused.model, sceneExpect(role('button', { name: text('new.create', undefined, 'bases') })).toBeDisabled());
  });

  it('a valid name is sent with its folder', () => {
    expect(sent(create('Roadmap Q4').model, 'SidebarCreateBase', Message.SubmittedDialog()).map(command => command.args)).toEqual([
      expect.objectContaining({ space: 'one', dir: '', title: 'Roadmap Q4' })]);
  });

  it('a created base opens in configure mode, and the command reveals the row and shows a toast', async () => {
    vi.spyOn(api, 'createPage').mockResolvedValue({ id: 'b-new', path: 'roadmap-q4.base' } as never);
    const requestReveal = vi.spyOn(reveal, 'requestTreeReveal');
    const { message, toasts } = await runCommand(CreateBase({ space: 'one', locale: 'en', dir: '', title: 'Roadmap Q4', limitTo: '', location: 'Space root' }));
    expect(message).toEqual(Message.BaseCreated({ space: 'one', id: 'b-new', configure: true }));
    expect(requestReveal).toHaveBeenCalledWith('one', 'b-new');
    expect(toasts.map(toast => toast.text)).toEqual([text('new.created', { location: 'Space root' }, 'bases')]);
    const done = run(create('Roadmap Q4').model, message);
    expect(done.model.dialog).toBeNull();
    expect(done.outs).toEqual([{ _tag: 'NavigateToNewBase', url: '/s/one/p/b-new', pageId: 'b-new' }]);
  });

  it('a refused create keeps the dialog and shows the failure text', async () => {
    vi.spyOn(api, 'createPage').mockRejectedValue(new Error('Disk full'));
    const { message } = await runCommand(CreateBase({ space: 'one', locale: 'en', dir: '', title: 'Roadmap Q4', limitTo: '', location: 'Space root' }));
    expect(message._tag).toBe('BaseFailed');
    expect(names(run(create('Roadmap Q4').model, message).commands)).toEqual([]);
  });
});

describe('FD-63 New base, folder and scope', () => {
  const inOps = () => run(ready(), Message.OpenedNewBase({ dir: 'ops' }));
  const created = (model: Model, ...more: Parameters<typeof run>[1][]) => only(run(model, ...more, Message.SubmittedDialog()).commands, 'SidebarCreateBase').map(command => command.args);

  it('opens with the default name in the given folder and lists only that folder and below', () => {
    expect(dialog(inOps().model)).toMatchObject({ name: text('new.defaultName', undefined, 'bases'), dir: 'ops', scoped: true });
    expect(created(inOps().model)).toEqual([expect.objectContaining({ dir: 'ops', limitTo: 'ops', title: text('new.defaultName', undefined, 'bases') })]);
  });

  it('can list the whole space instead, and at the space root there is nothing to limit', () => {
    expect(created(inOps().model, Message.ChoseBaseScope({ scoped: false }))).toEqual([expect.objectContaining({ dir: 'ops', limitTo: '' })]);
    expect(created(run(ready(), Message.OpenedNewBase({ dir: '' })).model)).toEqual([expect.objectContaining({ dir: '', limitTo: '' })]);
  });

  it('a picked location changes the folder and closes the list, and the one that is chosen already leaves the list open', () => {
    const picking = run(inOps().model, Message.ToggledBasePicker(), Message.EditedBaseField({ field: 'filter', value: 'run' })).model;
    expect(dialog(run(picking, Message.PickedBaseDir({ dir: 'ops/runbooks' })).model)).toMatchObject({ dir: 'ops/runbooks', picking: false, filter: '' });
    expect(dialog(run(picking, Message.PickedBaseDir({ dir: 'ops' })).model)).toMatchObject({ dir: 'ops', picking: true, filter: 'run' });
  });

  it('the page of the base is made in the folder from the starter text, limited to it', async () => {
    vi.spyOn(api, 'createPage').mockResolvedValue({ id: 'b-new', path: 'ops/roadmap.base' } as never);
    await runCommand(CreateBase({ space: 'one', locale: 'en', dir: 'ops', title: 'Roadmap', limitTo: 'ops', location: 'Ops' }));
    expect(api.createPage).toHaveBeenCalledWith(expect.objectContaining({ space: 'one', parentPath: 'ops', title: 'Roadmap', kind: 'base', base: expect.stringContaining('file.inFolder("ops")') }));
  });
});

describe('FD-64 Save as base', () => {
  const saving = (query: string) => dialog(run(ready(), Message.OpenedSaveBase({ query })).model);

  it('takes its name and folder from the query', () => {
    expect(saving('deploy tag:runbook in:Ops/Runbooks/')).toMatchObject({ name: 'deploy runbook', folder: 'Ops/Runbooks', nothing: false });
  });

  it('trims the slashes of the folder it sends', () => {
    const save = run(ready(), Message.OpenedSaveBase({ query: 'tag:runbook' }), Message.EditedBaseField({ field: 'folder', value: '/Ops/Runbooks/' }));
    expect(only(run(save.model, Message.SubmittedDialog()).commands, 'SidebarCreateSavedBase').map(command => command.args)).toEqual([expect.objectContaining({ parentPath: 'Ops/Runbooks' })]);
  });

  it('warns when nothing of the query can be kept, and not when a filter can', () => {
    expect(saving('deploy')).toMatchObject({ nothing: true });
    shows(given(run(ready(), Message.OpenedSaveBase({ query: 'deploy' })).model), sceneExpect(selector('dialog')).toContainText(text('saveAs.nothing', undefined, 'bases')));
    shows(given(run(ready(), Message.OpenedSaveBase({ query: 'tag:runbook' })).model), sceneExpect(selector('dialog')).not.toContainText(text('saveAs.nothing', undefined, 'bases')));
  });

  it('a result that comes after the dialog closed still goes to the base', () => {
    const closed = run(ready(), Message.OpenedSaveBase({ query: 'tag:runbook' }), Message.ClosedDialog()).model;
    expect(run(closed, Message.BaseCreated({ space: 'one', id: 'b-saved', configure: false })).outs).toEqual([{ _tag: 'Navigate', url: '/s/one/p/b-saved' }]);
  });
});
