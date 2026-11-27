/**
 * Round 26 (DATA TABLES) — the SINGLE write path for a table's rows,
 * columns and views (spec §8: "Writing to a table whose collab room is open
 * is possible only through server-side application to the Y.Doc — writing
 * straight to the file past the room is forbidden ... This is an invariant,
 * not an implementation detail"). Every mutating function in this module funnels
 * through `applyPatch` below, and NOTHING ELSE in server/tables/routes.ts or
 * server/mcp.ts is allowed to call storage.writeTableDoc directly.
 *
 * Reads prefer the live collab snapshot when one exists
 * (`collab.getLiveTable`), falling back to the file otherwise
 * (`storage.readFreshTableDoc`) — the same "live room is the truth, else the
 * file is" shape a doc's own read path uses (collab.getLiveText). Writes
 * check `collab.isLiveTable` (not the coarser `isDocLive`): it additionally
 * confirms the room's table Y.Doc is fully seeded, which is exactly the
 * condition `collab.editTableDoc` itself requires before it will accept a
 * patch (it throws otherwise) — see its doc comment in collab.ts.
 *
 * ## Integration with `collab.ts` (COLLAB-TABLES, landed)
 *
 * `collab.editTableDoc(id, patch)` accepts EITHER this module's `type`-
 * discriminated `TableDocPatch` (defined below) or the grid's own `kind`-
 * discriminated `TablePatch` — collab.ts deliberately keeps its own
 * structurally-identical copy of this module's `TableDocPatch` (see that
 * file's doc comment on why: importing this module's copy into collab.ts
 * would create a require cycle, since this module already imports
 * collab.ts). SERVER-TABLES (this file) owns the canonical declaration;
 * collab.ts's copy is expected to be kept in sync with it by hand.
 */
import { badRequest, notFound } from "../errors.js";
import * as storage from "../storage.js";
import * as collab from "../collab.js";
import { activeTransactionClient } from "../db/pool.js";
import { readTableWithPending } from "../content/tablePersist.js";
import { checkCellLength, encodeCell, isTableParseError, parseTableFile } from "../../shared/tables/index.js";
import type { PageMeta, SavedPageMeta, TableCellValue, TableColumn, TableDoc, TableRow, TableView } from "../../shared/contracts.js";
import { savedMeta } from "../content/savedPage.js";
import { applyTablePatch, type TableDocPatch } from './patch.js';
import { withFormulaValues, type FormulaReader } from './formulas.js';


/**
 * THE single write path (spec §8's invariant, quoted in the module doc
 * comment). `collab.isLiveTable` (not the coarser `isDocLive`) additionally
 * confirms the room's Y.Doc is a fully-seeded table — the exact
 * precondition `collab.editTableDoc` itself enforces (it throws otherwise,
 * per its own doc comment), so checking it here means this function never
 * calls editTableDoc in a state where it's documented to throw.
 */
export async function applyPatch(pageId: string, patch: TableDocPatch, opts: { force?: boolean } = {}): Promise<TableDoc> {
  if (collab.isLiveTable(pageId)) {
    return collab.editTableDoc(pageId, patch);
  }

  // Rule 1 (finding 8): the patch is applied to the LOCKED table inside the row
  // lock, not to a copy read before it. Two closed-room patches on different
  // cells can no longer erase each other, and a concurrent writer's cells are
  // kept. The snapshot follows the same transition (finding 4).
  const { doc } = await (await import('../content/derivedWrites.js')).updateTableDoc(
    pageId,
    (current) => ({ doc: applyTablePatch(current, patch) }),
    { force: opts.force },
  );

  return doc;
}


/**
 * Live room -> the CRDT is the truth (collab.getLiveTable); nothing live -> the
 * file is. Inside an authorization transaction the live room is deliberately
 * NOT mutated before COMMIT (N6), so the staged row on this transaction's
 * client is the truth: it includes an earlier patch in the same transaction.
 */
export async function loadDoc(pageId: string): Promise<TableDoc> {
  // N6/N10: a transaction's staged row and the live room's pending history
  // together are the working state; schema checks must see both.
  if (activeTransactionClient()) return readTableWithPending(pageId);

  return collab.getLiveTable(pageId) ?? (await storage.readFreshTableDoc(pageId));
}


export function findColumn(doc: TableDoc, columnId: string): TableColumn {
  const col = doc.columns.find((c) => c.id === columnId);

  if (!col) throw notFound('column');

  return col;
}


export function findView(doc: TableDoc, viewId: string): TableView {
  const view = doc.views.find((v) => v.id === viewId);

  if (!view) throw notFound('view');

  return view;
}


// ---------------------------------------------------------------------------
// Limits (spec §13) — enforced identically on both write paths, at the
// service layer, BEFORE the patch is built — collab.editTableDoc and the
// direct-file path both just apply whatever patch they're handed, so this is
// the one place these checks live.
// ---------------------------------------------------------------------------

export function enforceHardLimit(check: { level: 'ok' | 'warn' | 'error'; message?: string }): void {
  if (check.level === 'error') throw badRequest(check.message ?? 'limit exceeded');
}


export function checkCellLengths(columns: TableColumn[], values: Record<string, TableCellValue>): void {
  for (const col of columns) {
    if (!(col.id in values)) continue;

    if (col.type === 'formula') throw badRequest(`column "${col.name}" is a formula: its value is computed`);
    const len = encodeCell(col, values[col.id] ?? null).length;
    enforceHardLimit(checkCellLength(len));
  }
}


// ---------------------------------------------------------------------------
// Read API
// ---------------------------------------------------------------------------

export interface TableSnapshot {
  meta: PageMeta;
  columns: TableColumn[];
  views: TableView[];
  rows: TableRow[];
}


export async function getTableSnapshot(pageId: string): Promise<TableSnapshot> {
  const [entry, doc] = await Promise.all([storage.requireEntry(pageId), loadDoc(pageId)]);

  return { meta: storage.toPageMeta(entry), columns: doc.columns, views: doc.views, rows: doc.rows };
}


/** The snapshot as `reader` sees it: formula cells filled in, with the sheets the read used. */
export async function getComputedSnapshot(pageId: string, reader: FormulaReader): Promise<TableSnapshot & { sheetsRead: string[] }> {
  const snapshot = await getTableSnapshot(pageId);
  const { rows, sheetsRead } = await withFormulaValues(pageId, snapshot, reader, loadDoc);

  return { ...snapshot, rows, sheetsRead };
}


/**
 * The table's whole file as markdown, live-room-aware like every other read
 * here. Exists because the generic page routes (`GET /api/pages/:id`, the
 * public `GET /api/share/:token`) hand a table's content back as `markdown`
 * on `PageDoc` — DEV-PLAN R26 is explicit that PageDoc is NOT extended for
 * tables: "the content of a table is markdown (.table.md), and through the
 * page endpoints it travels as markdown". Serializing the live doc (rather than
 * reading the file) is what makes an unsaved live edit visible to those
 * routes, exactly as collab.getLiveText does for a prose page.
 */
export async function readTableMarkdown(pageId: string): Promise<string> {
  const [entry, doc] = await Promise.all([storage.requireEntry(pageId), loadDoc(pageId)]);
  const prev = await storage.readCommittedBody(pageId).catch(() => undefined);

  return storage.composeTableFile(doc, entry, prev);
}



export async function restoreTableFromMarkdown(pageId: string, raw: string): Promise<SavedPageMeta> {
  const parsed = parseTableFile(raw);

  if (isTableParseError(parsed)) {
    throw badRequest(`this revision is not a valid data table file: ${parsed.message}`);
  }

  const held = storage.toPageMeta(await storage.requireEntry(pageId));

  // One locked transition to the whole version (rules 1 to 3, 6, 8; findings 4,
  // 5, 15, 16). A live room takes the same replace in one Yjs transaction and
  // commits it explicitly; a closed room commits it directly.
  if (collab.isLiveTable(pageId)) {
    await collab.replaceTableInRoom(pageId, parsed);
  } else {
    await (await import('../content/derivedWrites.js')).updateTableDoc(pageId, () => ({ doc: parsed }), { force: true });
  }

  return savedMeta(pageId, held);
}

