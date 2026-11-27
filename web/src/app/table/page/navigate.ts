import { ADD_ROW_LINE_PX } from '../../../tables/gridHeight';
import { scrollToCell } from '../grid/layout';
import { ScrollTo } from './command';
import { scrollerId } from './ids';
import { type Cell, type Model, columnIndex, rowIndex } from './model';
import { rowHeight } from './project';
import { type Result } from './result';

export const reveal = (model: Model, cell: Cell): Result => {
  const box = model.layout.boxes[columnIndex(model, cell.colId)];
  const target = scrollToCell({ ...model, viewportHeight: model.viewportHeight - (model.canEdit ? ADD_ROW_LINE_PX : 0) }, rowIndex(model.rows, cell.rowId), rowHeight(model), box, model.layout.frozenWidth);

  if (target.top === model.scrollTop && target.left === model.scrollLeft) return { model };

  return { model: { ...model, scrollTop: target.top, scrollLeft: target.left }, commands: [ScrollTo({ id: scrollerId(model), top: target.top, left: target.left })] };
};

export const cellAt = (model: Model, row: number, col: number): Cell | null => {
  const rowItem = model.rows[Math.min(Math.max(row, 0), model.rows.length - 1)];
  const column = model.columns[Math.min(Math.max(col, 0), model.columns.length - 1)];

  return rowItem && column ? { rowId: rowItem.id, colId: column.id } : null;
};

export const moveFocus = (model: Model, cell: Cell | null, extend: boolean): Result => {
  if (!cell) return { model };

  if (!extend) return reveal({ ...model, active: cell, range: null }, cell);
  const anchor = model.range?.anchor ?? model.active ?? cell;

  return reveal({ ...model, range: { anchor, focus: cell } }, cell);
};

const pageRows = (model: Model): number => Math.max(1, Math.floor((model.viewportHeight - 36) / rowHeight(model)));

export const moveByKey = (model: Model, key: string, shift: boolean, mod: boolean): Result | null => {
  const from = shift ? model.range?.focus ?? model.active : model.active;

  if (!from) return null;
  const row = rowIndex(model.rows, from.rowId);
  const col = columnIndex(model, from.colId);
  const lastCol = model.columns.length - 1;
  const lastRow = model.rows.length - 1;

  if (key === 'ArrowUp') return moveFocus(model, cellAt(model, row - 1, col), shift);

  if (key === 'ArrowDown') return moveFocus(model, cellAt(model, row + 1, col), shift);

  if (key === 'ArrowLeft') return moveFocus(model, cellAt(model, row, col - 1), shift);

  if (key === 'ArrowRight') return moveFocus(model, cellAt(model, row, col + 1), shift);

  if (key === 'Home') return moveFocus(model, mod ? cellAt(model, 0, 0) : cellAt(model, row, 0), shift);

  if (key === 'End') return moveFocus(model, mod ? cellAt(model, lastRow, lastCol) : cellAt(model, row, lastCol), shift);

  if (key === 'PageUp') return moveFocus(model, cellAt(model, row - pageRows(model), col), shift);

  if (key === 'PageDown') return moveFocus(model, cellAt(model, row + pageRows(model), col), shift);

  if (key === 'Tab') {
    if (shift) return moveFocus(model, col > 0 ? cellAt(model, row, col - 1) : row > 0 ? cellAt(model, row - 1, lastCol) : from, false);

    return moveFocus(model, col < lastCol ? cellAt(model, row, col + 1) : row < lastRow ? cellAt(model, row + 1, 0) : from, false);
  }

  return null;
};


export const moveDownFrom = (model: Model, cell: Cell): Cell | null => cellAt(model, rowIndex(model.rows, cell.rowId) + 1, columnIndex(model, cell.colId));
