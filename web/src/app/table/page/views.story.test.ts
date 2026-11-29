// Update-level tests for saved views and the draft view (TP-01 to TP-26), through the Messages the page's tabs, menus and dialog send.
import { describe, expect, test } from 'vitest';
import { Message } from './message';
import { patches, run, send, writes } from './acceptance.steps';
import { ALL, OPEN, clearedDrafts, createdViews, pickAddView, pickTab, pickViewAction, parityModel, savedDrafts, twoViews } from './parity.steps';

const base = () => parityModel();

const written = (step: ReturnType<typeof run>) => patches(step).flat();

const viewer = () => parityModel({ canEdit: false });

describe('views and tabs', () => {
  test('TP-01/02 the first view is active on open, and a tab click shows that view\'s filter, sort, height and frozen columns', () => {
    const open = base();
    expect(open.saved?.id).toBe('v1');
    expect(open.rows).toHaveLength(30);
    const second = send(open, pickTab('v2', 1));
    expect(second.saved?.id).toBe('v2');
    expect(second.view).toMatchObject({ rowHeight: 'medium', frozen: 1, sort: [{ column: 'qty', dir: 'desc' }] });
    expect(second.rows).toHaveLength(19);
    expect(second.rows[0].values.qty).toBe(29);
  });

  test('TP-05 when the active view is deleted by someone else, the first view becomes active', () => {
    const second = send(base(), pickTab('v2', 1));
    const next = send(second, Message.DocChanged({ doc: twoViews(30, { views: [ALL] }), seeded: true, invalid: false }));
    expect(next.saved?.id).toBe('v1');
  });

  test('TP-06/08 Add view asks for a name suggested as New view, does nothing on an empty name, and the new view becomes active', () => {
    const empty = run(base(), pickAddView('empty')).model;
    expect(empty.ask).toEqual({ _tag: 'NewView', copy: false, name: 'New view' });
    const blank = run(send(empty, Message.ChangedAskName({ name: '   ' })), Message.ConfirmedAsk());
    expect(createdViews(blank)).toHaveLength(0);
    expect(blank.model.ask).not.toBeNull();
    const confirmed = run(send(empty, Message.ChangedAskName({ name: ' Roadmap ' })), Message.ConfirmedAsk());
    expect(createdViews(confirmed)).toEqual([expect.objectContaining({ name: 'Roadmap', from: null })]);
    const view = { ...ALL, id: 'view-new', name: 'Roadmap' };
    expect(send(base(), Message.CreatedView({ view })).saved?.id).toBe('view-new');
  });

  test('TP-07 Copy of the current one copies what the screen shows, draft changes included', () => {
    const drafted = send(base(), Message.ChangedRowHeight({ rowHeight: 'tall' }));
    const ask = run(drafted, pickAddView('copy')).model;
    expect(ask.ask).toMatchObject({ _tag: 'NewView', copy: true });
    const step = run(ask, Message.ConfirmedAsk());
    expect(createdViews(step)).toHaveLength(1);
    expect(createdViews(step)[0].from).toMatchObject({ id: 'v1', rowHeight: 'tall' });
  });

  test('TP-10/11 Rename asks with the current name and renames only the name, and Duplicate copies the saved view as "name 2" without a question', () => {
    const rename = run(base(), pickViewAction('rename')).model;
    expect(rename.ask).toEqual({ _tag: 'RenameView', id: 'v1', name: 'All tasks' });
    expect(writes(run(send(rename, Message.ChangedAskName({ name: '' })), Message.ConfirmedAsk()))).toBe(0);
    const done = run(send(rename, Message.ChangedAskName({ name: 'Everything' })), Message.ConfirmedAsk());
    expect(written(done)).toEqual([{ kind: 'views:update', id: 'v1', patch: { name: 'Everything' } }]);
    const drafted = send(base(), Message.ChangedRowHeight({ rowHeight: 'tall' }));
    const duplicate = run(drafted, pickViewAction('duplicate'));
    expect(duplicate.model.ask).toBeNull();
    expect(createdViews(duplicate)).toEqual([expect.objectContaining({ name: 'All tasks 2', from: expect.objectContaining({ id: 'v1', rowHeight: 'short' }) })]);
  });

  test('TP-12/13 Delete view asks first, then deletes the view and its draft and makes the first remaining view active, and is not offered for the last view', () => {
    const on = send(base(), pickTab('v2', 1));
    const ask = run(on, pickViewAction('delete')).model;
    expect(ask.ask).toEqual({ _tag: 'DeleteView', id: 'v2' });
    expect(writes(run(on, pickViewAction('delete')))).toBe(0);
    const done = run(ask, Message.ConfirmedAsk());
    expect(written(done)).toEqual([{ kind: 'views:delete', id: 'v2' }]);
    expect(clearedDrafts(done)).toEqual([expect.objectContaining({ viewId: 'v2' })]);
    expect(done.model.saved?.id).toBe('v1');
    const single = parityModel({}, twoViews(30, { views: [ALL] }));
    expect(run(single, pickViewAction('delete')).model.ask).toBeNull();
  });

  test('TP-14 a viewer switches views and gets no way to add, rename, duplicate or delete one', () => {
    expect(send(viewer(), pickTab('v2', 1)).saved?.id).toBe('v2');

    for (const message of [pickAddView('empty'), pickViewAction('rename'), pickViewAction('duplicate'), pickViewAction('delete')]) {
      const step = run(viewer(), message);
      expect(step.model.ask).toBeNull();
      expect(createdViews(step)).toHaveLength(0);
    }

    expect(run(send(viewer(), Message.ChangedAskName({ name: 'x' })), Message.ConfirmedAsk()).model.ask).toBeNull();
  });
});

describe('the draft view', () => {
  const changes: ReadonlyArray<readonly [string, Message]> = [
    ['row height', Message.ChangedRowHeight({ rowHeight: 'tall' })],
    ['a filter', Message.AddedFilter()],
    ['a sort', Message.AddedSort()],
    ['a hidden column', Message.ToggledColumn({ column: 'notes', visible: false })],
    ['a column width', Message.ResizedByKey({ colId: 'name', delta: 16 })],
  ];

  test.each(changes)('TP-15/16 a change of %s makes a draft, and writes nothing to the saved view or to the table', (_label, message) => {
    const step = run(base(), message);
    expect(step.model.draft).not.toBeNull();
    expect(step.model.saved).toEqual(ALL);
    expect(step.model.view?.name).toBe('All tasks');
    expect(writes(step)).toBe(0);
    expect(savedDrafts(step)).toHaveLength(1);
  });

  test('TP-19 a stored draft that equals the saved view is dropped, and one for another view is ignored', () => {
    const same = send(base(), Message.LoadedDraft({ viewId: 'v1', draft: { columns: ALL.columns, sort: ALL.sort, filter: ALL.filter, rowHeight: ALL.rowHeight, frozen: ALL.frozen } }));
    expect(same.draft).toBeNull();
    const other = send(base(), Message.LoadedDraft({ viewId: 'v2', draft: { ...OPEN, rowHeight: 'tall' } }));
    expect(other.draft).toBeNull();
    const real = send(base(), Message.LoadedDraft({ viewId: 'v1', draft: { columns: ALL.columns, sort: ALL.sort, filter: ALL.filter, rowHeight: 'tall', frozen: ALL.frozen } }));
    expect(real.draft?.rowHeight).toBe('tall');
    expect(real.view?.rowHeight).toBe('tall');
  });

  test('TP-18 each view keeps its own draft: a switch asks for the stored draft of the other view', () => {
    const drafted = send(base(), Message.ChangedRowHeight({ rowHeight: 'tall' }));
    const switched = run(drafted, pickTab('v2', 1));
    expect(switched.model.draft).toBeNull();
    expect(switched.model.view?.rowHeight).toBe('medium');
    expect(JSON.stringify(switched.commands)).toContain('v2');
  });

  test('TP-21 Save changes writes the draft to the saved view in one change and removes the draft', () => {
    const drafted = send(base(), Message.ChangedRowHeight({ rowHeight: 'tall' }), Message.ToggledColumn({ column: 'notes', visible: false }));
    const step = run(drafted, Message.ClickedSaveChanges());
    expect(written(step)).toEqual([{ kind: 'views:update', id: 'v1', patch: expect.objectContaining({ rowHeight: 'tall', columns: expect.objectContaining({ hidden: ['notes'] }), sort: [], frozen: 0 }) }]);
    expect(Object.keys((written(step)[0] as { patch: object }).patch).sort()).toEqual(['columns', 'filter', 'frozen', 'rowHeight', 'sort']);
    expect(step.model.draft).toBeNull();
    expect(clearedDrafts(step)).toHaveLength(1);
  });

  test('TP-22 Save as a new view asks for a name, keeps the draft on an empty name, and on a name creates the view and drops the old draft', () => {
    const drafted = send(base(), Message.ChangedRowHeight({ rowHeight: 'tall' }));
    const ask = run(drafted, Message.ClickedSaveAsNew()).model;
    expect(ask.ask).toEqual({ _tag: 'SaveAsNew', name: 'New view' });
    const blank = run(send(ask, Message.ChangedAskName({ name: ' ' })), Message.ConfirmedAsk());
    expect(createdViews(blank)).toHaveLength(0);
    expect(blank.model.draft).not.toBeNull();
    const done = run(send(ask, Message.ChangedAskName({ name: 'Tall' })), Message.ConfirmedAsk());
    expect(createdViews(done)).toEqual([expect.objectContaining({ name: 'Tall', from: expect.objectContaining({ rowHeight: 'tall' }) })]);
    expect(clearedDrafts(done)).toEqual([expect.objectContaining({ viewId: 'v1' })]);
  });

  test('TP-23 Reset removes the draft and shows the saved view again, with its saved column widths', () => {
    const saved = parityModel({}, twoViews(30, { views: [{ ...ALL, columns: { hidden: [], order: [], width: { name: 300 } } }, OPEN] }));
    const drafted = send(saved, Message.ResizedByKey({ colId: 'name', delta: 16 }), Message.ChangedRowHeight({ rowHeight: 'tall' }));
    expect(drafted.view?.columns.width.name).toBe(316);
    const reset = run(drafted, Message.ClickedResetDraft());
    expect(reset.model.draft).toBeNull();
    expect(reset.model.view?.columns.width.name).toBe(300);
    expect(reset.model.view?.rowHeight).toBe('short');
    expect(clearedDrafts(reset)).toHaveLength(1);
  });

  test('TP-24 a viewer keeps a draft and its Reset, and can neither save it nor save it as a view', () => {
    const drafted = send(viewer(), Message.ChangedRowHeight({ rowHeight: 'tall' }), Message.AddedFilter());
    expect(drafted.draft).not.toBeNull();
    const save = run(drafted, Message.ClickedSaveChanges());
    expect(writes(save)).toBe(0);
    expect(save.model.draft).not.toBeNull();
    expect(run(drafted, Message.ClickedSaveAsNew()).model.ask).toBeNull();
    expect(run(drafted, Message.ClickedResetDraft()).model.draft).toBeNull();
  });

  test('TP-25 a remote change to rows, columns or other views keeps a local draft', () => {
    const drafted = send(base(), Message.ChangedRowHeight({ rowHeight: 'tall' }));
    const doc = twoViews(31, { views: [ALL, { ...OPEN, name: 'Renamed remotely' }], columns: [...twoViews().columns.slice(0, 5)] });
    const next = send(drafted, Message.DocChanged({ doc, seeded: true, invalid: false }));
    expect(next.draft?.rowHeight).toBe('tall');
    expect(next.view?.rowHeight).toBe('tall');
    expect(next.rows).toHaveLength(31);
  });
});
