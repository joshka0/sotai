// Update-level tests for rows, the viewer role, the saved view and undo (GR-53 to GR-65), through the Messages the grid sends.
import { describe, expect, test } from 'vitest';
import type { TableColumn } from '@shared/contracts';
import { COLUMNS, DONE, NAME, QTY, VIEW, activeIndexes, at, change, created, draft, key, makeDoc, pressed, range, readyModel, redos, rowId, run, scrolls, send, undos, writes } from './acceptance.steps';
import { Message } from './message';

const base = () => readyModel(makeDoc(30));

const viewer = () => readyModel(makeDoc(30), { canEdit: false });

describe('adding and selecting rows', () => {
  const withDefaults: ReadonlyArray<TableColumn> = COLUMNS.map(column => column.id === 'status' ? { ...column, default: 'Doing' } : column.id === 'qty' ? { ...column, default: 5 } : column);

  test('GR-53 Add row appends one row at the end with the column defaults, and false in a checkbox', () => {
    const step = run(readyModel(makeDoc(30, {}, withDefaults)), Message.ClickedAddRow());
    expect(created(step)).toHaveLength(1);
    expect(created(step)[0].at).toBe(30);
    const rows = created(step)[0].rows as ReadonlyArray<Record<string, unknown>>;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'Doing', qty: 5, done: false, name: null });
  });

  test('GR-53 Add row does nothing with an active sort', () => {
    const sorted = readyModel(makeDoc(30, { views: [{ ...VIEW, sort: [{ column: 'name', dir: 'asc' }] }] }));
    expect(writes(run(sorted, Message.ClickedAddRow()))).toBe(0);
  });

  test('GR-54 a row checkbox selects the row, sends nothing and leaves the active cell where it was', () => {
    const model = at(base(), 5, QTY);
    const step = run(model, Message.ToggledRow({ rowId: rowId(9) }));
    expect(step.model.selected).toEqual([rowId(9)]);
    expect(writes(step)).toBe(0);
    expect(activeIndexes(step.model)).toEqual([5, QTY]);
    expect(run(step.model, Message.ToggledRow({ rowId: rowId(9) })).model.selected).toEqual([]);
  });

  test('GR-55 the header checkbox selects every row of the current view, then clears them', () => {
    const all = run(base(), Message.ToggledAll()).model;
    expect(all.selected).toHaveLength(30);
    expect(run(all, Message.ToggledAll()).model.selected).toEqual([]);
    const filtered = send(base(), Message.ChangedSearch({ search: 'task 2' }));
    expect(run(filtered, Message.ToggledAll()).model.selected).toEqual(filtered.rows.map(row => row.id));
    expect(filtered.rows).toHaveLength(11);
  });

  test('GR-56 a selected row that leaves the view drops out of the selection, by search or by a remote delete', () => {
    const selected = send(base(), Message.ToggledRow({ rowId: rowId(5) }), Message.ToggledRow({ rowId: rowId(25) }));
    expect(send(selected, Message.ChangedSearch({ search: 'task 2' })).selected).toEqual([rowId(25)]);
    expect(change(selected, makeDoc(30, { rows: makeDoc(30).rows.filter(row => row.id !== rowId(25)) })).selected).toEqual([rowId(5)]);
  });
});

describe('the viewer role', () => {
  test('GR-58 no key, pointer, delete or paste path starts an edit or sends a patch', () => {
    const steps = [
      run(at(viewer(), 3, NAME), key('Enter')), run(at(viewer(), 3, NAME), key('F2')), run(at(viewer(), 3, NAME), key('x')), run(at(viewer(), 3, NAME), key(' ')),
      run(at(viewer(), 3, NAME), key('Delete')), run(at(viewer(), 3, NAME), key('Backspace')), run(at(viewer(), 3, NAME), key('z', { mod: true })),
      run(at(viewer(), 3, NAME), key('z', { mod: true, shift: true })), run(at(viewer(), 3, DONE), key(' ')),
      run(viewer(), Message.CellDoublePressed({ rowId: rowId(3), colId: 'name' })),
      run(viewer(), Message.CellPressed({ rowId: rowId(3), colId: 'done', shift: false, onCheckbox: true })),
      run(at(viewer(), 3, NAME), Message.Pasted({ text: 'Alpha\tBeta' })), run(viewer(), Message.ClickedAddRow()),
      run(at(viewer(), 3, NAME), Message.PickedOption({ value: 'Done' })), run(draft(at(viewer(), 3, NAME), 'x'), key('Enter', { inEditor: true })),
    ];

    for (const step of steps) { expect(step.model.edit).toBeNull(); expect(writes(step)).toBe(0); expect(undos(step) + redos(step)).toBe(0); }
  });

  test('GR-59 a viewer can still move the active cell and select a range', () => {
    const moved = run(at(viewer(), 3, NAME), key('ArrowDown')).model;
    expect(activeIndexes(moved)).toEqual([4, NAME]);
    expect(range(run(moved, key('ArrowRight', { shift: true })).model)).toEqual({ anchor: [4, 0], focus: [4, 1] });
    expect(range(run(moved, key('a', { mod: true })).model)?.focus).toEqual([29, COLUMNS.length - 1]);
    expect(range(send(viewer(), pressed(1, 1), Message.CellEntered({ rowId: rowId(3), colId: 'due' })))).toEqual({ anchor: [1, 1], focus: [3, 2] });
  });
});

describe('view data and collaboration', () => {
  test('GR-61 rows follow the saved view: its filter, then the search, then its sort', () => {
    const view = { ...VIEW, filter: { op: 'and' as const, rules: [{ column: 'qty', operator: 'gt' as const, value: 10 }] }, sort: [{ column: 'qty', dir: 'desc' as const }] };
    const model = send(readyModel(makeDoc(30, { views: [view] })), Message.ChangedSearch({ search: 'task 2' }));
    expect(model.rows.map(row => row.id)).toEqual(Array.from({ length: 10 }, (_, n) => rowId(29 - n)));
    expect(readyModel(makeDoc(30, { views: [view] })).rows).toHaveLength(19);
  });

  test('GR-63 a remote change leaves the scroll, the active cell and the range where they were', () => {
    const model = send(at(base(), 6, 2), Message.Scrolled({ top: 96, left: 40 }), key('ArrowDown', { shift: true }));
    const doc = makeDoc(30, { rows: makeDoc(30).rows.map(row => row.id === rowId(20) ? { ...row, values: { ...row.values, name: 'Edited by Tomas' } } : row) });
    const next = change(model, doc);
    expect(next.rows[20].values.name).toBe('Edited by Tomas');
    expect([next.scrollTop, next.scrollLeft]).toEqual([model.scrollTop, model.scrollLeft]);
    expect(next.active).toEqual(model.active);
    expect(next.range).toEqual(model.range);
    expect(range(next)).toEqual({ anchor: [6, 2], focus: [7, 2] });
  });

  test('GR-65 Ctrl or Cmd+Z undoes and Shift redoes, and neither acts during an edit', () => {
    expect(undos(run(at(base(), 3, NAME), key('z', { mod: true })))).toBe(1);
    expect(redos(run(at(base(), 3, NAME), key('z', { mod: true, shift: true })))).toBe(1);
    expect(redos(run(at(base(), 3, NAME), key('Z', { mod: true, shift: true })))).toBe(1);
    const open = send(at(base(), 3, NAME), key('Enter'));

    for (const step of [run(open, key('z', { mod: true })), run(open, key('z', { mod: true, shift: true }))]) expect(undos(step) + redos(step)).toBe(0);
    expect(scrolls(run(open, key('z', { mod: true })))).toHaveLength(0);
  });
});
