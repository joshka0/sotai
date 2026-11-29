// Update-level tests for the active cell and the keyboard (GR-13 to GR-19, GR-23 to GR-25), through the Messages the grid's event listener sends.
import { describe, expect, test } from 'vitest';
import { ROW_HEIGHT_PX } from '../../../tables/types';
import { Message } from './message';
import { COLUMNS, SIZE, activeIndexes, at, key, makeDoc, pressed, range, readyModel, rowId, run, scrolls, send, writes } from './acceptance.steps';

const LAST_ROW = 199;

const LAST_COL = COLUMNS.length - 1;

const base = () => readyModel(makeDoc(200));

const row = ROW_HEIGHT_PX.short;

const visibleRows = (SIZE.height - 36) / row;

describe('moving the active cell', () => {
  test('GR-13 a click makes the cell active, and a later click moves it', () => {
    const model = send(base(), pressed(4, 2), Message.PointerReleased());
    expect(activeIndexes(model)).toEqual([4, 2]);
    expect(activeIndexes(send(model, pressed(7, 5), Message.PointerReleased()))).toEqual([7, 5]);
  });

  test.each([
    ['ArrowUp', [4, 3]], ['ArrowDown', [6, 3]], ['ArrowLeft', [5, 2]], ['ArrowRight', [5, 4]],
  ] as const)('GR-14 %s moves one cell', (name, expected) => {
    expect(activeIndexes(run(at(base(), 5, 3), key(name)).model)).toEqual(expected);
  });

  test.each([
    ['ArrowUp', 0, 3, [0, 3]], ['ArrowLeft', 3, 0, [3, 0]], ['ArrowDown', LAST_ROW, 3, [LAST_ROW, 3]], ['ArrowRight', 3, LAST_COL, [3, LAST_COL]],
  ] as const)('GR-14 %s stops at the edge without wrapping', (name, rowIndex, colIndex, expected) => {
    expect(activeIndexes(run(at(base(), rowIndex, colIndex), key(name)).model)).toEqual(expected);
  });

  test('GR-15 Tab moves right and Shift+Tab left, and at a row end Tab goes to the next row\'s first cell', () => {
    expect(activeIndexes(run(at(base(), 2, 1), key('Tab')).model)).toEqual([2, 2]);
    expect(activeIndexes(run(at(base(), 2, 2), key('Tab', { shift: true })).model)).toEqual([2, 1]);
    expect(activeIndexes(run(at(base(), 2, LAST_COL), key('Tab')).model)).toEqual([3, 0]);
    expect(activeIndexes(run(at(base(), 3, 0), key('Tab', { shift: true })).model)).toEqual([2, LAST_COL]);
    expect(activeIndexes(run(at(base(), LAST_ROW, LAST_COL), key('Tab')).model)).toEqual([LAST_ROW, LAST_COL]);
  });

  test('GR-16 Home and End move within the row, and with Ctrl or Cmd they move to the table corners', () => {
    expect(activeIndexes(run(at(base(), 50, 4), key('Home')).model)).toEqual([50, 0]);
    expect(activeIndexes(run(at(base(), 50, 4), key('End')).model)).toEqual([50, LAST_COL]);
    expect(activeIndexes(run(at(base(), 50, 4), key('Home', { mod: true })).model)).toEqual([0, 0]);
    expect(activeIndexes(run(at(base(), 50, 4), key('End', { mod: true })).model)).toEqual([LAST_ROW, LAST_COL]);
  });

  test('GR-17 Page Down and Page Up move by the visible row count, and stop at the table edges', () => {
    expect(visibleRows).toBe(10);
    expect(activeIndexes(run(at(base(), 20, 2), key('PageDown')).model)).toEqual([20 + visibleRows, 2]);
    expect(activeIndexes(run(at(base(), 20, 2), key('PageUp')).model)).toEqual([20 - visibleRows, 2]);
    expect(activeIndexes(run(at(base(), 3, 2), key('PageUp')).model)).toEqual([0, 2]);
    expect(activeIndexes(run(at(base(), LAST_ROW - 2, 2), key('PageDown')).model)).toEqual([LAST_ROW, 2]);
  });
});

describe('keeping the active cell in view', () => {
  const bodyHeight = SIZE.height - 36;

  const clear = (model: ReturnType<typeof base>) => {
    const [index] = activeIndexes(model);
    expect(index * row).toBeGreaterThanOrEqual(model.scrollTop);
    expect((index + 1) * row).toBeLessThanOrEqual(model.scrollTop + bodyHeight);
  };

  test('GR-18 a move below or above the viewport scrolls the cell fully into view, and asks the scroller to move', () => {
    let step = run(at(base(), visibleRows - 1, 0), key('ArrowDown'));
    clear(step.model);
    expect(scrolls(step).at(-1)?.top).toBe(step.model.scrollTop);
    expect(step.model.scrollTop).toBeGreaterThan(0);

    for (let n = 0; n < 5; n += 1) { step = run(step.model, key('PageDown')); clear(step.model); }

    expect(activeIndexes(step.model)[0]).toBe(visibleRows + 5 * visibleRows);
    step = run(at(send(base(), Message.Scrolled({ top: 3200, left: 0 })), 100, 0), key('ArrowUp'));
    clear(step.model);
    expect(step.model.scrollTop).toBeLessThanOrEqual(99 * row);
    step = run(at(base(), 0, 0), key('End', { mod: true }));
    clear(step.model);
  });

  test('GR-18 a move to a column beyond the viewport scrolls it fully into view horizontally', () => {
    const model = at(readyModel(makeDoc(30), { size: { width: 500, height: SIZE.height } }), 0, 0);
    const step = run(model, key('End'));
    expect(step.model.scrollLeft).toBeGreaterThan(0);
    expect(scrolls(step).at(-1)?.left).toBe(step.model.scrollLeft);
    const back = run(step.model, key('Home'));
    expect(back.model.scrollLeft).toBe(0);
  });

  test('GR-19 a scroll that removes the active row from the window keeps the active cell, and a later key moves from it', () => {
    const scrolled = send(at(base(), 3, 1), Message.Scrolled({ top: 4000, left: 0 }));
    expect(activeIndexes(scrolled)).toEqual([3, 1]);
    expect(activeIndexes(run(scrolled, key('ArrowDown')).model)).toEqual([4, 1]);
    expect(activeIndexes(run(scrolled, key('Tab')).model)).toEqual([3, 2]);
  });

  test('GR-57 a remote insert above keeps the active cell and the selected rows on their rows', () => {
    const model = send(at(base(), 5, 2), Message.ToggledRow({ rowId: rowId(8) }));
    const doc = { ...makeDoc(200), rows: [{ id: 'r-remote', values: { name: 'Inserted by Tomas' } }, ...makeDoc(200).rows] };
    const next = send(model, Message.DocChanged({ doc, seeded: true, invalid: false }));
    expect(next.active).toEqual({ rowId: rowId(5), colId: 'due' });
    expect(next.rows[6].id).toBe(rowId(5));
    expect(next.selected).toEqual([rowId(8)]);
  });
});

describe('range selection', () => {
  test('GR-23 Shift with an arrow extends from the anchor, and a move without Shift clears the range', () => {
    let model = at(base(), 2, 1);
    model = run(run(run(model, key('ArrowDown', { shift: true })).model, key('ArrowDown', { shift: true })).model, key('ArrowRight', { shift: true })).model;
    expect(range(model)).toEqual({ anchor: [2, 1], focus: [4, 2] });
    expect(range(run(model, key('ArrowLeft', { shift: true })).model)).toEqual({ anchor: [2, 1], focus: [4, 1] });
    expect(run(model, key('ArrowDown')).model.range).toBeNull();
    expect(run(model, key('Tab')).model.range).toBeNull();
  });

  test('GR-24 a pointer drag selects a range, and it ends on pointer up', () => {
    const dragged = send(base(), pressed(2, 1), Message.CellEntered({ rowId: rowId(3), colId: 'due' }), Message.CellEntered({ rowId: rowId(5), colId: 'done' }));
    expect(range(dragged)).toEqual({ anchor: [2, 1], focus: [5, 3] });
    const released = send(dragged, Message.PointerReleased());
    const late = send(released, Message.CellEntered({ rowId: rowId(9), colId: 'notes' }));
    expect(range(late)).toEqual({ anchor: [2, 1], focus: [5, 3] });
  });

  test('GR-24 a shift click extends the range from the active cell', () => {
    expect(range(send(at(base(), 2, 1), pressed(6, 4, true), Message.PointerReleased()))).toEqual({ anchor: [2, 1], focus: [6, 4] });
  });

  test('GR-25 Ctrl or Cmd+A selects every row and column of the view, including rows out of view', () => {
    const model = run(at(base(), 7, 3), key('a', { mod: true })).model;
    expect(range(model)).toEqual({ anchor: [0, 0], focus: [LAST_ROW, LAST_COL] });
    const filtered = send(base(), Message.ChangedSearch({ search: 'task 12' }));
    expect(range(run(at(filtered, 1, 1), key('a', { mod: true })).model)).toEqual({ anchor: [0, 0], focus: [filtered.rows.length - 1, LAST_COL] });
  });

  test('GR-26 a range extended past the rendered window keeps its anchor and its far end', () => {
    let model = at(base(), 0, 0);

    for (let n = 0; n < 21; n += 1) model = run(model, key('PageDown', { shift: true })).model;
    expect(range(model)).toEqual({ anchor: [0, 0], focus: [LAST_ROW, 0] });
    expect(model.scrollTop).toBeGreaterThan(100 * row);
    expect(writes(run(model, key('ArrowDown', { shift: true })))).toBe(0);
  });
});
