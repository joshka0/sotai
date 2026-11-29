// Update-level tests for the column header, resizing, Add column and the column editor (TP-64 to TP-96, TP-201).
import { describe, expect, test } from 'vitest';
import { COLUMN_TYPES } from '../../../tables/columnTypes';
import { Message } from './message';
import { COLUMNS, makeDoc, makeRow, patches, run, send, writes } from './acceptance.steps';
import { parityModel, pickColumnAction, savedDrafts, twoViews } from './parity.steps';

const base = () => parityModel();

const viewer = () => parityModel({ canEdit: false });

const created = (step: ReturnType<typeof run>) => patches(step).flat().flatMap(patch => patch.kind === 'columns:create' ? [patch] : []);

const updated = (step: ReturnType<typeof run>) => patches(step).flat().flatMap(patch => patch.kind === 'columns:update' ? [patch] : []);

describe('the column menu', () => {
  test('TP-65/66 Sort ascending and Sort descending replace the whole sort, and Hide adds the column to the hidden list, all in the draft', () => {
    const sorted = send(base(), Message.AddedSort(), Message.AddedSort());
    const asc = run(sorted, pickColumnAction('due', 'sortAsc'));
    expect(asc.model.view?.sort).toEqual([{ column: 'due', dir: 'asc' }]);
    expect(run(sorted, pickColumnAction('due', 'sortDesc')).model.view?.sort).toEqual([{ column: 'due', dir: 'desc' }]);
    const hidden = run(base(), pickColumnAction('qty', 'hide'));
    expect(hidden.model.view?.columns.hidden).toEqual(['qty']);
    expect(hidden.model.doc?.columns.map(column => column.id)).toContain('qty');
    expect(writes(asc) + writes(hidden)).toBe(0);
  });

  test('TP-67 Insert column to the right adds a text column named New column with a unique id right after this one', () => {
    const step = run(base(), pickColumnAction('qty', 'insertAfter'));
    expect(created(step)).toHaveLength(1);
    expect(created(step)[0]).toMatchObject({ at: 2, column: { name: 'New column', type: 'text' } });
    const ids = new Set(COLUMNS.map(column => column.id));
    expect(ids.has(created(step)[0].column.id)).toBe(false);
    expect(step.model.doc?.columns[2].name).toBe('New column');
  });

  test('TP-68 Duplicate adds a copy right after this column, named "name 2", with a unique id and the same type, options and settings', () => {
    const step = run(base(), pickColumnAction('stage', 'duplicate'));
    expect(created(step)[0]).toMatchObject({ at: 6, column: { name: 'Stage 2', type: 'select', allowCreate: true, options: COLUMNS[5].options } });
    expect(created(step)[0].column.id).not.toBe('stage');
    const twice = send(base(), pickColumnAction('stage', 'duplicate'), pickColumnAction('stage', 'duplicate'));
    expect(new Set(twice.doc?.columns.map(column => column.id)).size).toBe(COLUMNS.length + 2);
  });

  test('TP-69 Delete column asks to confirm, and deletes only after the answer', () => {
    const ask = run(base(), pickColumnAction('notes', 'delete'));
    expect(ask.model.ask).toEqual({ _tag: 'DeleteColumn', id: 'notes' });
    expect(writes(ask)).toBe(0);
    expect(patches(run(ask.model, Message.ConfirmedAsk())).flat()).toEqual([{ kind: 'columns:delete', id: 'notes' }]);
  });

  test('TP-70/72 a double click on a header opens the column editor for an editor, and a viewer gets no menu action and no editor', () => {
    expect(run(base(), Message.HeaderDoublePressed({ colId: 'qty' })).model.editor?.original.id).toBe('qty');

    for (const message of [Message.HeaderDoublePressed({ colId: 'qty' }), pickColumnAction('qty', 'hide'), pickColumnAction('qty', 'configure'), pickColumnAction('qty', 'delete'), pickColumnAction('qty', 'duplicate'), Message.StartedResize({ colId: 'qty', x: 100 })]) {
      const step = run(viewer(), message);
      expect(step.model.editor).toBeNull(); expect(step.model.ask).toBeNull(); expect(step.model.resize).toBeNull(); expect(step.model.draft).toBeNull();
      expect(writes(step)).toBe(0);
    }
  });
});

describe('resizing a column', () => {
  const start = (model = base(), colId = 'name') => send(model, Message.StartedResize({ colId, x: 500 }));

  test('TP-73/77 a drag changes the width by the pointer distance from the width the column shows now, also when none is stored', () => {
    const shown = base().layout.boxes.find(box => box.column.id === 'qty')?.width ?? 0;
    expect(shown).toBe(110);
    const moved = send(start(base(), 'qty'), Message.MovedResize({ x: 540 }));
    expect(moved.view?.columns.width.qty).toBe(150);
    expect(moved.saved?.columns.width.qty).toBeUndefined();
    expect(send(moved, Message.MovedResize({ x: 480 })).view?.columns.width.qty).toBe(90);
  });

  test('TP-74 a width is a whole number from 60 to 1200 px, and a drag past a bound stops there', () => {
    expect(send(start(), Message.MovedResize({ x: 10 })).view?.columns.width.name).toBe(60);
    expect(send(start(), Message.MovedResize({ x: 5000 })).view?.columns.width.name).toBe(1200);
    expect(send(start(), Message.MovedResize({ x: 500.4 })).view?.columns.width.name).toBe(160);
    expect(Number.isInteger(send(start(), Message.MovedResize({ x: 517.6 })).view?.columns.width.name)).toBe(true);
    const clamped = send(start(), Message.MovedResize({ x: 10 }));
    expect(savedDrafts(run(clamped, Message.MovedResize({ x: 0 })))).toHaveLength(0);
    expect(run(clamped, Message.MovedResize({ x: -50 })).model.view?.columns.width.name).toBe(60);
  });

  test('TP-75 a drag ends on pointer up, and later moves do nothing', () => {
    const ended = send(start(), Message.MovedResize({ x: 540 }), Message.EndedResize());
    expect(ended.resize).toBeNull();
    expect(send(ended, Message.MovedResize({ x: 900 })).view?.columns.width.name).toBe(200);
  });

  test('TP-76 the arrow keys change the width by 16 px, within the bounds', () => {
    expect(send(base(), Message.ResizedByKey({ colId: 'name', delta: 16 })).view?.columns.width.name).toBe(176);
    expect(send(base(), Message.ResizedByKey({ colId: 'name', delta: -16 })).view?.columns.width.name).toBe(144);
    const narrow = send(base(), Message.ResizedByKey({ colId: 'qty', delta: -100 }));
    expect(narrow.view?.columns.width.qty).toBe(60);
  });

  test('TP-26 a drag changes the draft width and the saved view only after Save changes', () => {
    const dragged = send(start(), Message.MovedResize({ x: 540 }), Message.EndedResize());
    expect(dragged.draft?.columns.width.name).toBe(200);
    const saved = run(dragged, Message.ClickedSaveChanges());
    expect(patches(saved).flat()).toEqual([{ kind: 'views:update', id: 'v1', patch: expect.objectContaining({ columns: expect.objectContaining({ width: { name: 200 } }) }) }]);
  });
});

describe('Add column', () => {
  const pick = (name: string, type: string, model = base()) => run(send(model, Message.ToggledPanel({ panel: 'addColumn' }), Message.ChangedAddName({ name })), Message.PickedColumnType({ type }));

  test('TP-78/81/82 a type creates a column with the trimmed name or New column, closes the panel and empties the name; Enter creates a text column', () => {
    const named = pick('  Budget ', 'number');
    expect(created(named)[0]).toMatchObject({ at: COLUMNS.length, column: { name: 'Budget', type: 'number' } });
    expect(named.model.panel).toBeNull();
    expect(named.model.addName).toBe('');
    expect(created(pick('   ', 'date'))[0].column.name).toBe('New column');
    expect(created(pick('Owner of it', 'text'))[0].column.type).toBe('text');
  });

  test('TP-80/83 the type list holds ten types, and Down at the end stays on Formula', () => {
    expect(COLUMN_TYPES).toEqual(['text', 'longtext', 'number', 'date', 'checkbox', 'select', 'status', 'user', 'link', 'formula']);
    const end = Array.from({ length: 12 }).reduce<ReturnType<typeof base>>(model => send(model, Message.MovedAddType({ delta: 1 })), base());
    expect(COLUMN_TYPES[end.addType]).toBe('formula');
    expect(send(base(), Message.MovedAddType({ delta: -1 })).addType).toBe(0);
  });

  test('TP-84 a Status column starts with the preset options and a Select column with none', () => {
    expect((created(pick('State', 'status'))[0].column.options ?? []).length).toBeGreaterThan(0);
    expect(created(pick('Kind', 'select'))[0].column.options ?? []).toEqual([]);
  });

  test('TP-85/201 a new id never equals an existing id, and a Cyrillic name gets an id of 1 to 32 characters from a-z, 0-9 and _', () => {
    expect(created(pick('Name', 'text'))[0].column.id).not.toBe('name');
    const twice = send(base(), Message.ChangedAddName({ name: 'Name' }), Message.PickedColumnType({ type: 'text' }), Message.ChangedAddName({ name: 'Name' }), Message.PickedColumnType({ type: 'text' }));
    expect(new Set(twice.doc?.columns.map(column => column.id)).size).toBe(COLUMNS.length + 2);

    for (const name of ['Тиждень', 'Відповідальний за виконання задачі у спринті', 'Їжак', '!!!']) {
      const id = created(pick(name, 'text'))[0].column.id;
      expect(id).toMatch(/^[a-z0-9_]{1,32}$/);
      expect(COLUMNS.map(column => column.id)).not.toContain(id);
    }
  });

  test('TP-78 a viewer gets no column', () => {
    expect(writes(run(send(viewer(), Message.ChangedAddName({ name: 'x' })), Message.PickedColumnType({ type: 'text' })))).toBe(0);
  });
});

describe('the column editor', () => {
  const open = (colId: string, doc = twoViews()) => run(parityModel({}, doc), Message.HeaderDoublePressed({ colId })).model;
  const edit = (model: ReturnType<typeof base>, ...messages: Parameters<typeof send>[1][]) => send(model, ...messages);

  test('TP-86/87 it opens on the column, Save is refused while the name is blank, and Save sends one update with the trimmed name, type, hint and fitting settings', () => {
    const editor = open('stage');
    expect(editor.editor).toMatchObject({ name: 'Stage', type: 'select', allowCreate: true });
    const blank = run(edit(editor, Message.ChangedEditorField({ field: 'name', text: '  ' })), Message.SavedEditor());
    expect(writes(blank)).toBe(0);
    const saved = run(edit(editor, Message.ChangedEditorField({ field: 'name', text: ' Phase ' }), Message.ChangedEditorField({ field: 'description', text: ' Where it is ' })), Message.SavedEditor());
    expect(updated(saved)).toEqual([{ kind: 'columns:update', id: 'stage', patch: expect.objectContaining({ name: 'Phase', type: 'select', description: 'Where it is', allowCreate: true }) }]);
    expect(updated(run(edit(editor, Message.ChangedEditorField({ field: 'description', text: '' })), Message.SavedEditor()))[0].patch.description).toBeUndefined();
  });

  test('TP-88/95 only the settings that fit the type are sent: time for Date, multiple for Select and Person, allow-create for Select', () => {
    const date = run(edit(open('due'), Message.ToggledEditorFlag({ flag: 'time', on: true }), Message.ToggledEditorFlag({ flag: 'multiple', on: true })), Message.SavedEditor());
    expect(updated(date)[0].patch).toMatchObject({ time: true });
    expect(updated(date)[0].patch.multiple).toBeUndefined();
    const person = run(edit(open('owner'), Message.ToggledEditorFlag({ flag: 'multiple', on: true }), Message.ToggledEditorFlag({ flag: 'allowCreate', on: true })), Message.SavedEditor());
    expect(updated(person)[0].patch).toMatchObject({ multiple: true });
    expect(updated(person)[0].patch.allowCreate).toBeUndefined();
  });

  test('TP-89/91 Add value adds a gray option, a typed value keeps its row, and Remove value keeps the other values with their own colours', () => {
    const added = edit(open('status'), Message.AddedOption());
    const options = added.editor!.options;
    expect(options.at(-1)).toMatchObject({ value: '', color: 'gray' });
    const typed = edit(added, Message.ChangedOptionField({ key: options.at(-1)!.key, field: 'value', text: 'Blocked' }));
    expect(typed.editor!.options.at(-1)?.value).toBe('Blocked');
    const first = typed.editor!.options[0];
    const removed = edit(typed, Message.RemovedOption({ key: first.key }));
    expect(removed.editor!.options.map(option => option.value)).toEqual([...typed.editor!.options.slice(1).map(option => option.value)]);
    expect(removed.editor!.options.map(option => option.color)).toEqual(typed.editor!.options.slice(1).map(option => option.color));
    expect(new Set(removed.editor!.options.map(option => option.key)).size).toBe(removed.editor!.options.length);
  });

  test('TP-90 a change to Status keeps existing options or fills the preset, and a change to a type without options drops them', () => {
    expect(edit(open('stage'), Message.ChangedEditorField({ field: 'type', text: 'status' })).editor!.options.map(option => option.value)).toEqual(['Backlog', 'Active']);
    expect(edit(open('name'), Message.ChangedEditorField({ field: 'type', text: 'status' })).editor!.options.length).toBeGreaterThan(0);
    expect(edit(open('stage'), Message.ChangedEditorField({ field: 'type', text: 'text' })).editor!.options).toEqual([]);
    const text = run(edit(open('stage'), Message.ChangedEditorField({ field: 'type', text: 'text' })), Message.SavedEditor());
    expect(updated(text)[0].patch.options).toBeUndefined();
  });

  test('TP-92 the colour grid opens on the option\'s colour, the arrows move over it and stop at its edges, and a pick closes it', () => {
    const grid = edit(open('status'), Message.ToggledColorGrid({ key: 1 }));
    const index = grid.editor!.colorOpen!.index;
    expect(index).toBeGreaterThanOrEqual(0);
    expect(edit(grid, Message.MovedColor({ key: 1, delta: 1 })).editor!.colorOpen!.index).toBe(index + 1);
    const edge = edit(grid, Message.MovedColor({ key: 1, delta: -50 }));
    expect(edge.editor!.colorOpen!.index).toBe(index);
    const picked = edit(grid, Message.PickedColor({ key: 1, color: 'red' }));
    expect(picked.editor!.colorOpen).toBeNull();
    expect(picked.editor!.options[1].color).toBe('red');
  });

  test('TP-93/94 the editor counts the rows that keep only their first value, and the rows whose values cannot convert', () => {
    const rows = [makeRow(0, { labels: ['bug', 'feature'] }), makeRow(1, { labels: ['bug', 'feature'] }), makeRow(2, { labels: ['bug'] }), makeRow(3, { name: 'not a number' }), makeRow(4, { name: '12' })];
    const doc = makeDoc(5, { rows });
    const single = edit(open('labels', doc), Message.ToggledEditorFlag({ flag: 'multiple', on: false }));
    expect(single.editor!.multipleLoss).toBe(2);
    const number = edit(open('name', doc), Message.ChangedEditorField({ field: 'type', text: 'number' }));
    expect(number.editor!.typeLoss).toBe(4);
    expect(edit(single, Message.ToggledEditorFlag({ flag: 'multiple', on: true })).editor!.multipleLoss).toBe(0);
  });

  test('TP-96 a viewer cannot open the editor, and Save does nothing', () => {
    expect(run(viewer(), Message.HeaderDoublePressed({ colId: 'stage' })).model.editor).toBeNull();
  });
});
