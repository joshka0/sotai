// Update-level tests for editing text, number and date cells (GR-27 to GR-34, GR-36, GR-37, GR-43), through the Messages the grid sends.
import { describe, expect, test } from 'vitest';
import type { TableColumn } from '@shared/contracts';
import { Message } from './message';
import { COLUMNS, DUE, NAME, NOTES, QTY, activeIndexes, at, change, draft, editing, editorFocus, gridFocused, inEditor, key, makeDoc, makeRow, patches, pressed, readyModel, rowId, run, send, writes } from './acceptance.steps';

const base = () => readyModel(makeDoc(30));

describe('starting an edit', () => {
  test('GR-27 Enter, F2 and a double click open an edit on the active cell with its value, and the editor takes focus', () => {
    for (const start of [(m: ReturnType<typeof base>) => run(at(m, 3, NAME), key('Enter')), (m: ReturnType<typeof base>) => run(at(m, 3, NAME), key('F2')),
      (m: ReturnType<typeof base>) => run(m, Message.CellDoublePressed({ rowId: rowId(3), colId: 'name' }))]) {
      const step = start(base());
      expect(step.model.edit).toMatchObject({ rowId: rowId(3), colId: 'name', draft: 'Task 3' });
      expect(editorFocus(step)).toHaveLength(1);
    }
  });

  test('GR-27 a printable key opens an edit whose draft is that key, not the old value, and keys typed before the editor has focus are not lost', () => {
    const first = run(at(base(), 3, NAME), key('k'));
    expect(first.model.edit).toMatchObject({ rowId: rowId(3), colId: 'name', draft: 'k' });
    expect(run(run(at(base(), 3, NAME), key('k')).model, key('o')).model.edit?.draft).toBe('ko');
  });

  test('GR-43/TP-157 a longtext cell edits in place: Enter adds a line, Cmd or Ctrl+Enter and a click elsewhere finish it, Escape cancels', () => {
    const open = (model: ReturnType<typeof base>) => editing(model, 3, NOTES);

    for (const start of [run(at(base(), 3, NOTES), key('Enter')), run(at(base(), 3, NOTES), key('x')), run(base(), Message.CellDoublePressed({ rowId: rowId(3), colId: 'notes' }))]) {
      expect(start.model.edit).toMatchObject({ rowId: rowId(3), colId: 'notes' });
      expect(editorFocus(start)).toHaveLength(1);
    }

    const typed = draft(open(base()), 'first');
    const lined = run(typed, inEditor('Enter')).model;
    expect(lined.edit?.draft).toBe('first\n');
    expect(writes(run(typed, inEditor('Enter')))).toBe(0);
    const finished = run(draft(lined, 'first\nsecond'), key('Enter', { inEditor: true, mod: true }));
    expect(patches(finished)).toEqual([[{ kind: 'rows:update', rows: [{ id: rowId(3), values: { notes: 'first\nsecond' } }] }]]);
    expect(finished.model.edit).toBeNull();
    expect(patches(run(draft(open(base()), 'by click'), pressed(9, 2)))).toEqual([[{ kind: 'rows:update', rows: [{ id: rowId(3), values: { notes: 'by click' } }] }]]);
    const cancelled = run(draft(open(base()), 'dropped'), inEditor('Escape'));
    expect(writes(cancelled)).toBe(0);
    expect(cancelled.model.edit).toBeNull();
  });
});

describe('ending an edit', () => {
  test('GR-28 and GR-31 Enter commits one rows:update patch with only the changed cell, and moves down', () => {
    const step = run(draft(editing(base(), 3, NAME), 'Renamed task'), inEditor('Enter'));
    expect(patches(step)).toEqual([[{ kind: 'rows:update', rows: [{ id: rowId(3), values: { name: 'Renamed task' } }] }]]);
    expect(step.model.edit).toBeNull();
    expect(activeIndexes(step.model)).toEqual([4, NAME]);
    expect(gridFocused(step)).toBe(true);
  });

  test('GR-28 Tab commits and moves right, and Shift+Tab commits and moves left', () => {
    const tab = run(draft(editing(base(), 3, NAME), 'Renamed task'), inEditor('Tab'));
    expect(patches(tab)).toHaveLength(1);
    expect(activeIndexes(tab.model)).toEqual([3, NAME + 1]);
    const back = run(draft(editing(base(), 3, QTY), '77'), inEditor('Tab', true));
    expect(patches(back)).toHaveLength(1);
    expect(activeIndexes(back.model)).toEqual([3, NAME]);
  });

  test('GR-28 a click elsewhere commits the draft and activates the clicked cell', () => {
    const step = run(draft(editing(base(), 3, NAME), 'Renamed task'), pressed(9, 2));
    expect(patches(step)).toEqual([[{ kind: 'rows:update', rows: [{ id: rowId(3), values: { name: 'Renamed task' } }] }]]);
    expect(step.model.edit).toBeNull();
    expect(activeIndexes(step.model)).toEqual([9, 2]);
  });

  test('GR-29 Escape cancels: no patch, the edit closes, the old value stays and focus returns to the grid', () => {
    const step = run(draft(editing(base(), 3, NAME), 'Renamed task'), inEditor('Escape'));
    expect(step.model.edit).toBeNull();
    expect(writes(step)).toBe(0);
    expect(gridFocused(step)).toBe(true);
    expect(step.model.rows[3].values.name).toBe('Task 3');
    expect(activeIndexes(step.model)).toEqual([3, NAME]);
  });

  test.each([['Enter'], ['Tab']])('GR-30 and GR-52 %s on an edit that changed nothing sends no patch', name => {
    expect(writes(run(editing(base(), 3, NAME), inEditor(name)))).toBe(0);
    expect(writes(run(draft(editing(base(), 3, NAME), 'Task 3'), inEditor(name)))).toBe(0);
    expect(writes(run(editing(base(), 3, QTY), inEditor(name)))).toBe(0);
  });

  test('GR-30 clearing a cell commits null for a value that was there, and nothing for one that was already empty', () => {
    expect(patches(run(draft(editing(base(), 3, NAME), ''), inEditor('Enter')))[0]).toEqual([{ kind: 'rows:update', rows: [{ id: rowId(3), values: { name: null } }] }]);
    expect(writes(run(draft(editing(readyModel(makeDoc(3, { rows: [makeRow(0, { name: null })] })), 0, NAME), ''), inEditor('Enter')))).toBe(0);
  });
});

describe('edits and other people', () => {
  test('GR-32 another person\'s change to this or another cell keeps the draft and the open edit', () => {
    const editingModel = draft(editing(base(), 3, NAME), 'Half-typed na');
    const doc = makeDoc(30, { rows: makeDoc(30).rows.map(row => row.id === rowId(3) ? { ...row, values: { ...row.values, qty: 999 } } : row.id === rowId(20) ? { ...row, values: { ...row.values, name: 'Edited by Tomas' } } : row) });
    const next = change(editingModel, doc);
    expect(next.edit).toMatchObject({ rowId: rowId(3), colId: 'name', draft: 'Half-typed na' });
  });

  test('GR-33 a commit goes to the row by id after a remote change moved the row', () => {
    const editingModel = draft(editing(base(), 3, NAME), 'Renamed task');
    const reordered = makeDoc(30, { rows: [...makeDoc(30).rows.slice(10, 20), ...makeDoc(30).rows.slice(0, 10), ...makeDoc(30).rows.slice(20)] });
    const moved = change(editingModel, reordered);
    expect(moved.rows.findIndex(row => row.id === rowId(3))).toBe(13);
    expect(patches(run(moved, inEditor('Enter')))).toEqual([[{ kind: 'rows:update', rows: [{ id: rowId(3), values: { name: 'Renamed task' } }] }]]);
  });

  test('GR-33 a commit still goes to its row when a search hides the row meanwhile', () => {
    const editingModel = draft(editing(base(), 3, NAME), 'Renamed task');
    const filtered = send(editingModel, Message.ChangedSearch({ search: 'Task 2' }));
    const step = run(filtered, inEditor('Enter'));
    expect(patches(step)).toEqual([[{ kind: 'rows:update', rows: [{ id: rowId(3), values: { name: 'Renamed task' } }] }]]);
  });

  test('GR-34 a row deleted by someone else during an edit closes the draft, and the commit sends no patch', () => {
    const editingModel = draft(editing(base(), 3, NAME), 'Renamed task');
    const deleted = change(editingModel, makeDoc(30, { rows: makeDoc(30).rows.filter(row => row.id !== rowId(3)) }));
    expect(deleted.edit).toBeNull();

    for (const name of ['Enter', 'Tab', 'Escape']) expect(writes(run(deleted, inEditor(name)))).toBe(0);
  });

  test('GR-34 the commit is also safe when the delete arrives after the keystroke that ends the edit', () => {
    const editingModel = draft(editing(base(), 3, NAME), 'Renamed task');
    const gone = makeDoc(30, { rows: makeDoc(30).rows.filter(row => row.id !== rowId(3)) });
    const step = run(change(send(editingModel, pressed(9, 2)), gone), key('ArrowDown'));
    expect(step.model.rows).toHaveLength(29);
    expect(patches(step).flat().flatMap(patch => patch.kind === 'rows:update' ? patch.rows.map(row => row.id) : [])).not.toContain(rowId(3));
  });
});

describe('number and date values', () => {
  const withTime: ReadonlyArray<TableColumn> = [...COLUMNS, { id: 'starts', name: 'Starts', type: 'date', time: true }];
  const timed = () => readyModel(makeDoc(5, {}, withTime));

  const value = (step: ReturnType<typeof run>) => {
    const batch = patches(step)[0]?.[0];

    return batch?.kind === 'rows:update' ? batch.rows[0].values : undefined;
  };

  test('GR-36 a number cell stores a number, and a comma decimal is read as a decimal point', () => {
    expect(value(run(draft(editing(base(), 3, QTY), '42'), inEditor('Enter')))).toEqual({ qty: 42 });
    expect(value(run(draft(editing(base(), 3, QTY), '3,5'), inEditor('Enter')))).toEqual({ qty: 3.5 });
    expect(value(run(draft(editing(base(), 3, QTY), ''), inEditor('Enter')))).toEqual({ qty: null });
  });

  test.each(['abc', '12 apples', '--', 'NaN'])('GR-36 the text "%s" in a number cell keeps the old value and sends no patch', text => {
    expect(writes(run(draft(editing(base(), 3, QTY), text), inEditor('Enter')))).toBe(0);
    expect(writes(run(draft(editing(base(), 3, QTY), text), inEditor('Tab')))).toBe(0);
  });

  test('GR-37 a date cell stores the day as YYYY-MM-DD, and an invalid date keeps the old value', () => {
    expect(value(run(draft(editing(base(), 3, DUE), '2026-12-24'), inEditor('Enter')))).toEqual({ due: '2026-12-24' });

    for (const text of ['banana', '2026-13-45', '31/12/2026']) expect(writes(run(draft(editing(base(), 3, DUE), text), inEditor('Enter')))).toBe(0);
  });

  test('GR-37 a date-time cell stores the same text as React\'s DateCell, YYYY-MM-DDTHH:mm', () => {
    expect(value(run(draft(editing(timed(), 2, withTime.length - 1), '2026-12-24T09:30'), inEditor('Enter')))).toEqual({ starts: '2026-12-24T09:30' });
    const stored = readyModel(makeDoc(5, { rows: [makeRow(0, { starts: '2026-08-26T14:30' })] }, withTime));
    expect(editing(stored, 0, withTime.length - 1).edit?.draft).toBe('2026-08-26T14:30');
    expect(writes(run(editing(stored, 0, withTime.length - 1), inEditor('Enter')))).toBe(0);
  });
});
