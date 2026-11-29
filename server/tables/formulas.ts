/**
 * The shell around shared/tables/formula.ts: it loads referenced sheets for one
 * reader. A sheet is loaded only after `canReadSheet` allows it, and a read with
 * no `canReadSheet` gets no sheet at all, so a new caller fails closed.
 */
import { makeBudget } from '../../shared/bases/evaluate.js';
import { computeFormulaRows, referencedSheetIds, type SheetSource } from '../../shared/tables/index.js';
import type { TableColumn, TableRow } from '../../shared/contracts.js';

/** Sheets one read may load, so a wide reference graph has a fixed cost. */
export const MAX_SHEETS_PER_READ = 16;

export interface FormulaReader {
  canReadSheet: (pageId: string) => Promise<boolean>;
}

export type SheetLoader = (pageId: string) => Promise<{ columns: TableColumn[]; rows: TableRow[] }>;

export interface FormulaResult {
  rows: TableRow[];
  /** Referenced pages this read used, for the content read audit. */
  sheetsRead: string[];
}

export async function withFormulaValues(
  pageId: string,
  doc: { columns: TableColumn[]; rows: TableRow[] },
  reader: FormulaReader | undefined,
  load: SheetLoader,
  nowMs: number = Date.now(),
): Promise<FormulaResult> {
  if (!doc.columns.some((c) => c.type === 'formula')) return { rows: doc.rows, sheetsRead: [] };

  const budget = makeBudget();
  const done = new Map<string, SheetSource>();
  const open = new Set<string>([pageId]);
  const sheetsRead = new Set<string>();

  const resolve = async (id: string): Promise<SheetSource> => {
    if (open.has(id)) return { status: 'cycle' };
    const finished = done.get(id);

    if (finished) return finished;

    if (!reader || !(await reader.canReadSheet(id).catch(() => false))) {
      const denied: SheetSource = { status: 'no_access' };
      done.set(id, denied);

      return denied;
    }

    if (sheetsRead.size >= MAX_SHEETS_PER_READ) return { status: 'too_deep' };

    open.add(id);
    let source: SheetSource;

    try {
      const sheet = await load(id);
      sheetsRead.add(id);
      source = { status: 'ok', columns: sheet.columns, rows: await computed(sheet) };
    } catch {
      source = { status: 'no_access' }; // A deleted page and a forbidden page must look the same.
    }

    open.delete(id);
    done.set(id, source);

    return source;
  };

  const computed = async (sheet: { columns: TableColumn[]; rows: TableRow[] }): Promise<TableRow[]> => {
    const sheets: Record<string, SheetSource> = {};

    for (const id of referencedSheetIds(sheet.columns)) sheets[id] = await resolve(id);

    return computeFormulaRows(sheet.columns, sheet.rows, { nowMs, sheets, budget });
  };

  const rows = await computed(doc);

  return { rows, sheetsRead: [...sheetsRead] };
}
