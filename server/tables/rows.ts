import { notFound } from "../errors.js";
import { applyFilters, applySearch, applySort, checkRowCount, defaultCellValue, generateRowId, type QueryContext } from "../../shared/tables/index.js";
import type { TableCellValue, TableColumn, TableRow, TableView } from "../../shared/contracts.js";
import { applyPatch, checkCellLengths, enforceHardLimit, findView, loadDoc } from './core.js';
import { withFormulaValues, type FormulaReader } from './formulas.js';


export interface RowQueryParams {
  view?: string;
  q?: string;
  filter?: TableView['filter'];
  sort?: TableView['sort'];
  limit?: number;
  offset?: number;
  ctx?: QueryContext;
  /** Who reads: decides which sheets a formula may use. Without it, every sheet reference shows #NO_ACCESS. */
  reader?: FormulaReader;
}


export interface RowQueryResult {
  rows: TableRow[];
  total: number;
  columns: TableColumn[];
  /** Referenced pages this read used, for the content read audit. */
  sheetsRead: string[];
}


/** GET /api/tables/:pageId/rows — spec §8. Uses shared/tables' applyFilters/applySort/applySearch directly (no server-side reimplementation, per the round's brief). */
export async function queryRows(pageId: string, params: RowQueryParams): Promise<RowQueryResult> {
  const doc = await loadDoc(pageId);
  let filter = params.filter;
  let sort = params.sort;

  if (params.view) {
    const view = findView(doc, params.view);
    filter = filter ?? view.filter;
    sort = sort ?? view.sort;
  }

  const { rows: computed, sheetsRead } = await withFormulaValues(pageId, doc, params.reader, loadDoc);
  let rows = applyFilters(computed, doc.columns, filter, params.ctx);

  if (params.q) rows = applySearch(rows, doc.columns, params.q);
  rows = applySort(rows, doc.columns, sort);

  const total = rows.length;
  const offset = params.offset ?? 0;
  const sliced = params.limit != null ? rows.slice(offset, offset + params.limit) : rows.slice(offset);

  return { rows: sliced, total, columns: doc.columns, sheetsRead };
}


// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

export function newRow(columns: TableColumn[], values: Record<string, TableCellValue>): TableRow {
  const out: Record<string, TableCellValue> = {};

  for (const col of columns) {
    out[col.id] = col.id in values ? values[col.id] : defaultCellValue(col);
  }

  return { id: generateRowId(), values: out };
}


export async function insertRows(pageId: string, inputs: Record<string, TableCellValue>[]): Promise<{ rows: TableRow[]; rowCountWarning?: string }> {
  const doc = await loadDoc(pageId);

  for (const input of inputs) checkCellLengths(doc.columns, input);
  const rows = inputs.map((input) => newRow(doc.columns, input));

  const rowCheck = checkRowCount(doc.rows.length + rows.length);
  enforceHardLimit(rowCheck);

  await applyPatch(pageId, { type: 'insertRows', rows });

  return { rows, rowCountWarning: rowCheck.level === 'warn' ? rowCheck.message : undefined };
}


export async function updateRowCells(pageId: string, rowId: string, values: Record<string, TableCellValue>): Promise<TableRow> {
  const doc = await loadDoc(pageId);
  const row = doc.rows.find((r) => r.id === rowId);

  if (!row) throw notFound('row');
  checkCellLengths(doc.columns, values);
  const next = await applyPatch(pageId, { type: 'updateRows', rowIds: [rowId], values });
  const updated = next.rows.find((r) => r.id === rowId);

  if (!updated) throw notFound('row');

  return updated;
}


export async function deleteRow(pageId: string, rowId: string): Promise<void> {
  const doc = await loadDoc(pageId);

  if (!doc.rows.some((r) => r.id === rowId)) throw notFound('row');
  await applyPatch(pageId, { type: 'deleteRows', rowIds: [rowId] });
}


export interface BulkRowsResult {
  affected: number;
}


/** POST /api/tables/:pageId/rows/bulk — spec §8. `values` present -> bulk update; absent -> bulk delete. */
export async function bulkRows(pageId: string, rowIds: string[], values?: Record<string, TableCellValue>): Promise<BulkRowsResult> {
  const doc = await loadDoc(pageId);
  const existing = new Set(doc.rows.map((r) => r.id));
  const targetIds = rowIds.filter((id) => existing.has(id));

  if (targetIds.length === 0) return { affected: 0 };

  if (values) {
    checkCellLengths(doc.columns, values);
    await applyPatch(pageId, { type: 'updateRows', rowIds: targetIds, values });
  } else {
    await applyPatch(pageId, { type: 'deleteRows', rowIds: targetIds });
  }

  return { affected: targetIds.length };
}

