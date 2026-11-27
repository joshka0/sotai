import type { TableCellValue } from '@shared/contracts';
import { updatePatch } from '../grid/cells';
import { FocusControl, FocusGrid } from './command';
import { gridId, rowPanelId } from './ids';
import { type Model, rowIndex } from './model';
import { type Result, applied } from './result';

/** Writes one cell of the open row. A value that did not change writes nothing. */
export const writeField = (model: Model, colId: string, value: TableCellValue): Result => {
  const row = model.doc?.rows.find(item => item.id === model.openRow);

  if (!row || !model.canEdit) return { model };

  if (JSON.stringify(row.values[colId] ?? null) === JSON.stringify(value)) return { model };

  return applied(model, updatePatch([{ id: row.id, values: { [colId]: value } }]));
};

export const openedRow = (model: Model, rowId: string): Result =>
  rowIndex(model.rows, rowId) < 0 ? { model } : { model: { ...model, openRow: rowId, fieldText: null, picker: null }, commands: [FocusControl({ id: rowPanelId(model) })] };

export const closedRow = (model: Model): Result =>
  model.openRow === null ? { model } : { model: { ...model, openRow: null, fieldText: null, picker: null }, commands: [FocusGrid({ id: gridId(model) })] };

/** Moves through the rows of the current view. At either end nothing moves. */
export const navigatedRow = (model: Model, delta: number): Result => {
  const next = model.openRow === null ? undefined : model.rows[rowIndex(model.rows, model.openRow) + delta];

  return next ? { model: { ...model, openRow: next.id, fieldText: null, picker: null } } : { model };
};

/** A number field keeps the text as typed. A lone minus or an empty field writes null, text that is not a number writes nothing. */
export const changedFieldText = (model: Model, colId: string, text: string): Result => {
  const typed = { ...model, fieldText: { colId, text } };
  const normal = text.replace(',', '.').trim();

  if (normal === '' || normal === '-') return writeField(typed, colId, null);
  const parsed = Number(normal);

  return Number.isNaN(parsed) ? { model: typed } : writeField(typed, colId, parsed);
};

export const blurredFieldText = (model: Model): Result => model.fieldText === null ? { model } : { model: { ...model, fieldText: null } };
