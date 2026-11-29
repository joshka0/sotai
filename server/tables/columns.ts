import { translitSlug } from "../translit.js";
import { checkColumnCount, checkOptionCount, convertColumnType, convertMultipleToSingle } from "../../shared/tables/index.js";
import type { TableCellValue, TableColumn } from "../../shared/contracts.js";
import { updateTableDoc } from '../content/derivedWrites.js';
import { applyTablePatch } from './patch.js';
import { applyPatch, enforceHardLimit, findColumn, loadDoc } from './core.js';


// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

/** New column ids, spec §2.3: translit+slug of the name, `_2`/`_3`… on collision. Mirrors shared/tables/csv.ts's inferColumns slugifier (not exported from there — see this file's own header note in the round report on why this is a small, deliberate duplication rather than a shared/tables export). */
export function columnIdFromName(name: string, existing: Set<string>): string {
  let base = translitSlug(name).replace(/-/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);

  if (base === '') base = 'col';
  let candidate = base;
  let n = 2;

  while (existing.has(candidate)) {
    const suffix = `_${n++}`;
    candidate = `${base.slice(0, Math.max(1, 32 - suffix.length))}${suffix}`;
  }

  return candidate;
}


export type NewColumnInput = Omit<TableColumn, 'id'> & { id?: string };


export async function addColumn(pageId: string, input: NewColumnInput): Promise<TableColumn> {
  const doc = await loadDoc(pageId);
  enforceHardLimit(checkColumnCount(doc.columns.length + 1));

  if (input.options) enforceHardLimit(checkOptionCount(input.options.length));

  const existingIds = new Set(doc.columns.map((c) => c.id));
  const id = input.id && !existingIds.has(input.id) ? input.id : columnIdFromName(input.name, existingIds);
  const column: TableColumn = { ...input, id };

  await applyPatch(pageId, { type: 'addColumn', column });

  return column;
}


export interface UpdateColumnResult {
  column: TableColumn;
  converted: number;
  cleared: number;
}


/**
 * PATCH /api/tables/:pageId/columns/:colId — spec §8: "changing the type of a
 * column returns a report of what was lost". A type change (or a multiple:true->false
 * narrowing) re-derives every row's value for this column through
 * convertColumnType/convertMultipleToSingle (shared/tables/values.ts) and
 * folds BOTH the column definition change and the resulting row values into
 * ONE patch, applied atomically — never two separate writes (which could
 * observably race a concurrent read between them).
 */
export async function updateColumn(pageId: string, columnId: string, patch: Partial<Omit<TableColumn, 'id'>>): Promise<UpdateColumnResult> {
  let report!: UpdateColumnResult;
  await updateTableDoc(pageId, (doc) => {
    const oldCol = findColumn(doc, columnId);

    if (patch.options) enforceHardLimit(checkOptionCount(patch.options.length));
    const newCol: TableColumn = { ...oldCol, ...patch, id: oldCol.id };

    const typeChanged = patch.type !== undefined && patch.type !== oldCol.type;
    const narrowedToSingle = patch.multiple === false && oldCol.multiple === true && !typeChanged;

    let rowValues: Record<string, TableCellValue> | undefined;
    let converted = 0;
    let cleared = 0;

    if (typeChanged || narrowedToSingle) {
      const values = doc.rows.map((r) => r.values[columnId] ?? null);
      const result = typeChanged ? convertColumnType(oldCol, newCol, values) : convertMultipleToSingle(values);
      converted = result.converted;
      cleared = result.cleared;
      rowValues = {};
      doc.rows.forEach((r, i) => {
        rowValues![r.id] = result.values[i];
      });
    }

    report = { column: newCol, converted, cleared };

    return { doc: applyTablePatch(doc, { type: 'updateColumn', columnId, column: patch, rowValues }) };
  });

  return report;
}


export async function deleteColumn(pageId: string, columnId: string): Promise<void> {
  const doc = await loadDoc(pageId);
  findColumn(doc, columnId); // 404 if unknown, before writing
  await applyPatch(pageId, { type: 'deleteColumn', columnId });
}

