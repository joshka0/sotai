import type { TableCellValue } from '@shared/contracts';
import { parseCellText } from '../../../tables/core';
import { serializeExport } from '../../../tables/export';
import { hasOptions, updatePatch } from '../grid/cells';
import { openAsk } from './ask';
import { DownloadText, tableTitle } from './fileCommand';
import { type Model } from './model';
import { closePanel } from './panel';
import { type Result, applied, chain } from './result';

export const clearedSelection = (model: Model): Result => model.selected.length === 0 ? { model } : { model: { ...model, selected: [] } };

/** The selected rows in view order, with the columns the view shows, as CSV named after the table. */
export const exportedSelection = (model: Model): Result => {
  const doc = model.doc;

  if (!doc || model.selected.length === 0) return { model };
  const chosen = new Set(model.selected);
  const text = serializeExport('csv', { doc, rows: model.rows.filter(row => chosen.has(row.id)), columns: [...model.columns] });

  return { model, commands: [DownloadText({ title: `${tableTitle(doc)}-selection`, format: 'csv', text })] };
};

export const askedDeleteSelected = (model: Model): Result =>
  model.canEdit && model.selected.length > 0 ? openAsk(model, { _tag: 'DeleteRows' }) : { model };

/** One delete patch for the selected rows, then the selection clears. */
export const deletedSelected = (model: Model): Result =>
  applied({ ...model, selected: [] }, [{ kind: 'rows:delete', ids: [...model.selected] }]);

/** Opens the Set value panel on the first column. A second press while it is open keeps the panel and its text. */
export const openedBulk = (model: Model): Result => model.panel === 'bulk' ? { model }
  : { model: { ...model, panel: 'bulk', picker: null, bulk: { column: model.doc?.columns[0]?.id ?? '', value: null } } };

export const changedBulkColumn = (model: Model, column: string): Result => ({ model: { ...model, picker: null, bulk: { column, value: null } } });

export const changedBulkValue = (model: Model, value: TableCellValue): Result => ({ model: { ...model, bulk: { ...model.bulk, value } } });

/** Writes the value to the chosen column of every selected row in one patch. Text goes through the column's parser. */
export const appliedBulk = (model: Model): Result => {
  const column = model.doc?.columns.find(item => item.id === model.bulk.column);

  if (!column || !model.canEdit || model.selected.length === 0) return { model };
  const raw = model.bulk.value;

  const value = column.type === 'checkbox' ? raw === true
    : typeof raw === 'string' && !hasOptions(column) ? parseCellText(column, raw) : raw;

  if (column.type === 'number' && value === null && typeof raw === 'string' && raw.trim() !== '') return closePanel(model, true);
  const written = applied(model, updatePatch(model.selected.map(id => ({ id, values: { [column.id]: value } }))));

  return chain(written, next => closePanel(next, true));
};
