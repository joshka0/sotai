import type { TableDoc, TableRow, TableView } from '@shared/contracts';
import { applyFilters, applySearch, applySort } from '../../../tables/core';
import { visibleColumns } from '../../../tables/viewColumns';
import { ROW_HEIGHT_PX } from '../../../tables/types';
import { isDirty } from '../../../tables/views/viewDraft';
import { layoutColumns } from '../grid/layout';
import { type Model, rowIndex } from './model';

export const readRows = (doc: TableDoc, view: TableView, search: string, ignoreFilters = false): ReadonlyArray<TableRow> =>
  applySort(applySearch(ignoreFilters ? doc.rows : applyFilters(doc.rows, doc.columns, view.filter), doc.columns, search), doc.columns, view.sort);

/** The saved view and the view the grid shows. A draft of another view, or one equal to its saved view, does not count. */
const resolveViews = (model: Model, doc: TableDoc): Readonly<{ saved: TableView | null; draft: Model['draft']; view: TableView | null }> => {
  const saved = doc.views.find(view => view.id === model.activeViewId) ?? doc.views[0] ?? null;

  if (!saved) return { saved, draft: null, view: null };
  const merged = model.draft && model.draftFor === saved.id ? { ...saved, ...model.draft } : null;

  return merged && isDirty(saved, merged) ? { saved, draft: model.draft, view: merged } : { saved, draft: null, view: saved };
};

/** Recomputes what the view shows. Selection, active cell and edit follow their row by id. */
export const project = (model: Model, doc: TableDoc | null, search: string): Model => {
  const resolved = doc ? resolveViews(model, doc) : null;
  const view = resolved?.view ?? null;

  if (!doc || !resolved || !view) return { ...model, doc, saved: null, view: null, draft: null, search, rows: [], columns: [], selected: [], active: null, range: null, edit: null, openRow: null, menu: null };
  const rows = readRows(doc, view, search, model.ignoreFilters);
  const columns = visibleColumns(doc.columns, view);
  const visible = new Set(rows.map(row => row.id));
  const selected = model.selected.filter(id => visible.has(id));
  const columnIds = new Set(columns.map(column => column.id));
  const previousIndex = model.active ? rowIndex(model.rows, model.active.rowId) : -1;
  const fallback = rows[Math.min(Math.max(previousIndex, 0), rows.length - 1)];

  const active = !model.active ? null
    : visible.has(model.active.rowId) && columnIds.has(model.active.colId) ? model.active
    : fallback && columns[0] ? { rowId: fallback.id, colId: columnIds.has(model.active.colId) ? model.active.colId : columns[0].id } : null;

  const rangeLive = model.range && visible.has(model.range.anchor.rowId) && visible.has(model.range.focus.rowId)
    && columnIds.has(model.range.anchor.colId) && columnIds.has(model.range.focus.colId);

  const editLive = model.edit && doc.rows.some(row => row.id === model.edit?.rowId) && columnIds.has(model.edit.colId);
  const openRow = model.openRow !== null && visible.has(model.openRow) ? model.openRow : null;
  const panel = model.panel === 'bulk' && selected.length === 0 ? null : model.panel;

  return { ...model, panel, doc, saved: resolved.saved, draft: resolved.draft, view, search, rows, columns, selected, active, openRow, range: rangeLive ? model.range : null,
    edit: editLive ? model.edit : null, layout: layoutColumns(columns, view, model.viewportWidth) };
};

export const rowHeight = (model: Model): number => model.view ? ROW_HEIGHT_PX[model.view.rowHeight] : ROW_HEIGHT_PX.short;
