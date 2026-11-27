// Update-level tests for checkbox, select, status and user cells (GR-38 to GR-41), through the Messages the grid sends.
import { describe, expect, test } from 'vitest';
import { Message } from './message';
import { DONE, LABELS, OWNER, STAGE, STATUS, at, change, draft, editing, inEditor, key, makeDoc, makeRow, optionWrites, patches, pressed, readyModel, rowId, run, writes } from './acceptance.steps';

const base = () => readyModel(makeDoc(10));

const updates = (step: ReturnType<typeof run>) => patches(step).flat().flatMap(patch => patch.kind === 'rows:update' ? patch.rows : []);

const toggled = (value: boolean) => readyModel(makeDoc(10, { rows: makeDoc(10).rows.map(row => row.id === rowId(3) ? { ...row, values: { ...row.values, done: value } } : row) }));

describe('checkbox cells', () => {
  test('GR-38 a click on the box toggles it and never opens an editor, in both directions', () => {
    const on = run(base(), Message.CellPressed({ rowId: rowId(3), colId: 'done', shift: false, onCheckbox: true }));
    expect(updates(on)).toEqual([{ id: rowId(3), values: { done: true } }]);
    expect(on.model.edit).toBeNull();
    const off = run(toggled(true), Message.CellPressed({ rowId: rowId(3), colId: 'done', shift: false, onCheckbox: true }));
    expect(updates(off)).toEqual([{ id: rowId(3), values: { done: false } }]);
  });

  test('GR-38 a click beside the box only activates the cell', () => {
    expect(writes(run(base(), pressed(3, DONE)))).toBe(0);
  });

  test('GR-38 Space toggles the active checkbox, and Enter, F2 and a double click open no editor', () => {
    expect(updates(run(at(base(), 3, DONE), key(' ')))).toEqual([{ id: rowId(3), values: { done: true } }]);
    expect(updates(run(at(toggled(true), 3, DONE), key(' ')))).toEqual([{ id: rowId(3), values: { done: false } }]);

    for (const step of [run(at(base(), 3, DONE), key('Enter')), run(at(base(), 3, DONE), key('F2')), run(base(), Message.CellDoublePressed({ rowId: rowId(3), colId: 'done' })), run(at(base(), 3, DONE), key('x'))]) {
      expect(step.model.edit).toBeNull();
      expect(writes(step)).toBe(0);
    }
  });
});

describe('select and status cells', () => {
  test('GR-39 a click on an option commits it, and it is the only value written', () => {
    const step = run(editing(base(), 3, STATUS), Message.PickedOption({ value: 'Done' }));
    expect(updates(step)).toEqual([{ id: rowId(3), values: { status: 'Done' } }]);
    expect(step.model.edit).toBeNull();
  });

  test('GR-39 the keyboard picks: Arrow keys move the highlight and Enter commits the highlighted option', () => {
    const empty = readyModel(makeDoc(10, { rows: makeDoc(10).rows.map(row => ({ ...row, values: { ...row.values, status: null } })) }));
    let model = editing(empty, 3, STATUS);
    model = run(model, inEditor('ArrowDown')).model;
    expect(updates(run(model, inEditor('Enter')))).toEqual([{ id: rowId(3), values: { status: 'Doing' } }]);
  });

  test('GR-39 typing narrows the options, and Enter picks the top match', () => {
    const step = run(draft(editing(base(), 3, STATUS), 'don'), inEditor('Enter'));
    expect(updates(step)).toEqual([{ id: rowId(3), values: { status: 'Done' } }]);
  });

  test('GR-39 Escape closes the picker without a change', () => {
    const step = run(draft(editing(base(), 3, STATUS), 'Done'), inEditor('Escape'));
    expect(step.model.edit).toBeNull();
    expect(writes(step)).toBe(0);
  });

  test('GR-39 a label that is not an option of a status column is not written', () => {
    expect(writes(run(draft(editing(base(), 3, STATUS), 'Cancelled'), inEditor('Tab')))).toBe(0);
  });

  test('GR-40 a new select option goes through one columns:update patch with the old options kept, then the cell takes it', () => {
    const step = run(draft(editing(base(), 3, STAGE), 'Review'), inEditor('Tab'));
    expect(optionWrites(step)).toHaveLength(1);
    expect(optionWrites(step)[0].values).toEqual(['Review']);
    expect((optionWrites(step)[0].column as { id: string }).id).toBe('stage');
    expect(updates(step)).toEqual([{ id: rowId(3), values: { stage: 'Review' } }]);
  });

  test.each([['Active', 'Tab'], ['Active', 'Enter'], ['  Active ', 'Tab']])('GR-40 the existing option "%s" committed with %s adds no second entry', (text, name) => {
    const step = run(draft(editing(base(), 3, STAGE), text), inEditor(name));
    expect(optionWrites(step)).toHaveLength(0);
    expect(updates(step)).toEqual([{ id: rowId(3), values: { stage: 'Active' } }]);
  });

  test('GR-40 an option that differs from an existing one only in letter case is the same option', () => {
    const step = run(draft(editing(base(), 3, STAGE), 'active'), inEditor('Tab'));
    expect(optionWrites(step)).toHaveLength(0);
    expect(updates(step)).toEqual([{ id: rowId(3), values: { stage: 'Active' } }]);
  });

  test('GR-40 once the new option is in the column, committing it again adds nothing', () => {
    const created = change(base(), makeDoc(10, {}, makeDoc(10).columns.map(column => column.id === 'stage' ? { ...column, options: [...(column.options ?? []), { value: 'Review', color: 'gray' as const }] } : column)));
    expect(optionWrites(run(draft(editing(created, 4, STAGE), 'Review'), inEditor('Tab')))).toHaveLength(0);
  });
});

describe('user and multi-value cells', () => {
  test('GR-41 a user cell commits a person from the mentionable list, with or without the @', () => {
    expect(updates(run(draft(editing(base(), 3, OWNER), 'tomas'), inEditor('Enter')))).toEqual([{ id: rowId(3), values: { owner: 'tomas' } }]);
    expect(updates(run(draft(editing(base(), 3, OWNER), '@tomas'), inEditor('Tab')))).toEqual([{ id: rowId(3), values: { owner: 'tomas' } }]);
    expect(updates(run(editing(base(), 3, OWNER), Message.PickedOption({ value: 'mira' })))).toEqual([{ id: rowId(3), values: { owner: 'mira' } }]);
  });

  const labelled = () => readyModel(makeDoc(10, { rows: [makeRow(0), makeRow(1, { labels: ['bug', 'feature'] }), makeRow(2, { labels: ['bug'] })] }));

  test('GR-41 a multi-value select opened and committed unchanged keeps every value and sends no patch', () => {
    expect(editing(labelled(), 1, LABELS).edit?.draft).toBe('bug, feature');
    expect(writes(run(editing(labelled(), 1, LABELS), inEditor('Enter')))).toBe(0);
  });

  test('GR-41 a multi-value select takes several typed values', () => {
    expect(updates(run(draft(editing(labelled(), 0, LABELS), 'bug, feature'), inEditor('Enter')))).toEqual([{ id: rowId(0), values: { labels: ['bug', 'feature'] } }]);
  });

  test('GR-41 picking an option in a multi-value select adds it and keeps the values already there', () => {
    const step = run(editing(labelled(), 2, LABELS), Message.PickedOption({ value: 'feature' }));
    expect(updates(step)).toEqual([{ id: rowId(2), values: { labels: ['bug', 'feature'] } }]);
  });

  test('GR-41 a click elsewhere also keeps the values of a multi-value select', () => {
    expect(writes(run(editing(labelled(), 1, LABELS), pressed(5, 0)))).toBe(0);
  });
});
