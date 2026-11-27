import type { Actor } from "../authz/types.js";
import { createPage as createAuthorizedPage } from "../authorization/resources.js";
import { badRequest } from "../errors.js";
import * as storage from "../storage.js";
import { applyFilters, applySort, checkColumnCount, checkRowCount, dumpTableYaml, encodeCell, gridToTableValues, inferColumns, isTableYamlParseError, parseCsv, parseTableYaml, parseTsv, stringifyCsv, stringifyTsv, tableToGrid, type QueryContext } from "../../shared/tables/index.js";
import type { PageMeta, TableColumn } from "../../shared/contracts.js";
import { applyPatch, enforceHardLimit, findView, loadDoc } from './core.js';
import { withFormulaValues, type FormulaReader } from './formulas.js';
import { newRow } from './rows.js';


// ---------------------------------------------------------------------------
// Export / import (spec §10)
// ---------------------------------------------------------------------------

export type ExportFormat = 'csv' | 'tsv' | 'md' | 'yaml' | 'json';


export interface ExportResult {
  contentType: string;
  filename: string;
  data: string;
  /** Referenced pages this export used, for the content read audit. */
  sheetsRead: string[];
}


/** GET /api/tables/:pageId/export — spec §10: exports what's VISIBLE (current view's filter/sort/column order, hidden columns dropped) unless scope=all. `includeId` mirrors the view's "Show service columns" toggle. */
export async function exportTable(
  pageId: string,
  opts: { format: ExportFormat; view?: string; scope?: 'view' | 'all'; includeId?: boolean; ctx?: QueryContext; reader?: FormulaReader },
): Promise<ExportResult> {
  const doc = await loadDoc(pageId);
  const entry = await storage.requireEntry(pageId);
  const scope = opts.scope ?? (opts.view ? 'view' : 'all');

  const computed = await withFormulaValues(pageId, doc, opts.reader, loadDoc);
  let rows = computed.rows;
  let columns = doc.columns;

  if (scope === 'view' && opts.view) {
    const view = findView(doc, opts.view);
    rows = applyFilters(rows, doc.columns, view.filter, opts.ctx);
    rows = applySort(rows, doc.columns, view.sort);
    const hidden = new Set(view.columns.hidden);
    const order = view.columns.order.length > 0 ? view.columns.order : doc.columns.map((c) => c.id);
    columns = order.map((id) => doc.columns.find((c) => c.id === id)).filter((c): c is TableColumn => c !== undefined && !hidden.has(c.id));
  }

  const stem = entry.title || 'table';

  switch (opts.format) {
    case 'csv': {
      const grid = tableToGrid(columns, rows, { includeId: opts.includeId });

      return { contentType: 'text/csv; charset=utf-8', filename: `${stem}.csv`, data: stringifyCsv(grid), sheetsRead: computed.sheetsRead };
    }

    case 'tsv': {
      const grid = tableToGrid(columns, rows, { includeId: opts.includeId });

      return { contentType: 'text/tab-separated-values; charset=utf-8', filename: `${stem}.tsv`, data: stringifyTsv(grid), sheetsRead: computed.sheetsRead };
    }

    case 'yaml': {
      const data = dumpTableYaml({ meta: doc.meta, columns, views: doc.views, rows });

      return { contentType: 'application/yaml; charset=utf-8', filename: `${stem}.yaml`, data, sheetsRead: computed.sheetsRead };
    }

    case 'json': {
      const data = JSON.stringify({ meta: doc.meta, columns, views: doc.views, rows }, null, 2);

      return { contentType: 'application/json; charset=utf-8', filename: `${stem}.json`, data, sheetsRead: computed.sheetsRead };
    }

    case 'md': {
      // The "flat" render — a normal GFM table of what's visible, for pasting into a doc (spec §10). No frontmatter, no sotai:table markers — this is NOT the .table.md file itself.
      const header = `| ${columns.map((c) => c.name).join(' | ')} |`;
      const sep = `| ${columns.map(() => '---').join(' | ')} |`;
      const body = rows.map((r) => `| ${columns.map((c) => encodeCell(c, r.values[c.id] ?? null).replace(/\|/g, '\\|')).join(' | ')} |`);

      return { contentType: 'text/markdown; charset=utf-8', filename: `${stem}.md`, data: [header, sep, ...body].join('\n'), sheetsRead: computed.sheetsRead };
    }

    default:
      throw badRequest(`unsupported export format: ${String(opts.format)}`);
  }
}


export interface ImportResult {
  imported: number;
  columns: TableColumn[];
}


/**
 * POST /api/tables/:pageId/import — spec §10. `mode: 'append'` adds rows
 * (existing schema kept); `mode: 'replace'` replaces every row but keeps the
 * schema too ("the modes append (add) and replace (replace the rows, keep the
 * schema)"). YAML is the one format that can also carry a full schema —
 * per spec it's the canonical round-trip format — so a YAML import additionally
 * REPLACES columns/views (never for csv/tsv, whose import is rows-only).
 */
export async function importTable(
  pageId: string,
  opts: { format: 'csv' | 'tsv' | 'yaml'; data: string; mode: 'append' | 'replace'; mapping?: Record<string, string> },
): Promise<ImportResult> {
  const doc = await loadDoc(pageId);

  if (opts.format === 'yaml') {
    const parsed = parseTableYaml(opts.data);

    if (isTableYamlParseError(parsed)) throw badRequest(`invalid table YAML: ${parsed.message}`);
    enforceHardLimit(checkRowCount(opts.mode === 'append' ? doc.rows.length + parsed.rows.length : parsed.rows.length));
    enforceHardLimit(checkColumnCount(parsed.columns.length));

    if (opts.mode === 'replace') {
      // Full structural replace: columns/views/rows all come from the import — a YAML
      // "replace" IS a full-schema restore (spec §10: "export -> import gives
      // byte for byte the same table"), routed through the SAME single write path as
      // every other mutation via the dedicated 'replaceAll' patch (see its doc comment
      // on TableDocPatch for the live-collab caveat).
      await applyPatch(pageId, { type: 'replaceAll', columns: parsed.columns, views: parsed.views, rows: parsed.rows });

      return { imported: parsed.rows.length, columns: parsed.columns };
    }

    await applyPatch(pageId, { type: 'insertRows', rows: parsed.rows });

    return { imported: parsed.rows.length, columns: doc.columns };
  }

  const grid = opts.format === 'csv' ? parseCsv(opts.data) : parseTsv(opts.data);

  if (grid.length === 0) return { imported: 0, columns: doc.columns };
  const [header, ...dataRows] = grid;

  // Positional alignment matters: `columnForIndex[i]` must stay the column for
  // HEADER COLUMN i, so an unmatched header cell doesn't shift every later
  // matched column's data left by one (gridToTableValues reads `raw[i]`
  // positionally — filtering `columns` and `dataRows` independently would
  // silently misalign whichever header cells don't match).
  const columnForIndex = header.map((name) => {
    const mappedId = opts.mapping?.[name];

    return mappedId ? doc.columns.find((c) => c.id === mappedId) : doc.columns.find((c) => c.name === name);
  });

  const matchedIndices = columnForIndex.flatMap((c, i) => (c ? [i] : []));

  if (matchedIndices.length === 0) throw badRequest("no matching columns to import into — provide `mapping` or match header names to the table's columns");
  const columns = matchedIndices.map((i) => columnForIndex[i] as TableColumn);
  const alignedDataRows = dataRows.map((row) => matchedIndices.map((i) => row[i] ?? ''));

  const valuesList = gridToTableValues(columns, alignedDataRows);
  enforceHardLimit(checkRowCount(opts.mode === 'append' ? doc.rows.length + valuesList.length : valuesList.length));
  const rows = valuesList.map((values) => newRow(doc.columns, values));

  if (opts.mode === 'replace') {
    await applyPatch(pageId, { type: 'replaceRows', rows });
  } else {
    await applyPatch(pageId, { type: 'insertRows', rows });
  }

  return { imported: rows.length, columns: doc.columns };
}


/** POST /api/tables/:pageId/infer — spec §8/§10.1: type preview for a paste, no write. */
export function inferImportColumns(grid: string[][], opts: { hasHeader?: boolean } = {}): TableColumn[] {
  return inferColumns(grid, opts);
}


// ---------------------------------------------------------------------------
// Table creation (used by the MCP sotai_table_create tool; REST creation
// reuses the generic POST /api/pages with kind:'table', per spec §8)
// ---------------------------------------------------------------------------

export async function createTable(actor: Actor, space: string, parentPath: string, title: string, columns?: TableColumn[], language?: string): Promise<PageMeta> {
  return (await createAuthorizedPage(actor, { space, parentPath, title, kind: 'table', columns }, language)).meta;
}

