import { rebaseMovedLinks } from './content/relink.js';
/**
 * Yjs / y-websocket bridge.
 *
 * One Y.Doc per open page, keyed by page id (the room name). We use the
 * reference y-websocket server implementation (setupWSConnection/docs/
 * setPersistence from its bin/utils.cjs) wired manually onto Fastify's
 * underlying http.Server, since this project doesn't depend on
 * @fastify/websocket. That module ships no types, so it's loaded via
 * createRequire and cast to a small local interface describing only the
 * surface we use.
 *
 * The Y.Text named "content" holds the markdown BODY (frontmatter is never
 * part of the CRDT). Persistence:
 *  - bindState: on first open, if the doc is empty, seed it from the locked content row.
 *  - on every update (from any client, or from our own applyMarkdownUpdate/
 *    applyH1Rename below), debounce ~800ms and commit the body and snapshot to Postgres
 *    via storage.writeDocBody (which also patches the in-memory index so
 *    title changes show up immediately).
 *  - writeState: flush immediately when the last connection to a doc closes.
 */
import { setPersistence, docs, WSSharedDoc } from './content/roomRegistry.js';
import { collabUpgradeHandler } from './content/collabUpgrade.js';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import * as Y from 'yjs';
import * as WS from 'ws';
import * as storage from './storage.js';
import * as content from './content/pageContent.js';
import { sameBytes } from './content/bytes.js';
import { excalidrawLiveElementCount } from './content/boardFile.js';
import { setCollabServer } from './content/collabServer.js';
import { mergeFrontmatter } from './frontmatter.js';
import * as session from './auth/session.js';
import { resolveRelative } from './indexV2/resolve.js';
import * as shares from './shares.js';
import { shareGrantsPage } from './export/shareScope.js';
import { shouldStageRoomWrite } from './content/roomWriteMode.js';
import { query } from './db/pool.js';
import { createDebouncedWriter, type DebouncedWriter } from './content/debouncedWriter.js';
import { normalizeEol, replaceYText, stripCarriageReturns } from './content/roomText.js';
import { mergeRoomIntoRow } from './content/roomMerge.js';
import { backupRoomText, pruneTextBackups } from './content/backups.js';
import { editDocBody } from './content/docBodySave.js';
import { maybeAutoRenameSlug } from './content/autoSlug.js';
import { initDocSnapshot, initRoomSnapshot, storeUnsavedRoom, storeClientSnapshot } from './content/roomSnapshot.js';
import { closeRoom, createRoomSave, flushExplicit, structuredPersistOk, type RoomSave, type StructuredPersistStatus } from './content/roomSaveOwner.js';
import { YCjs, yEngineFor } from './content/yjsEngine.js';
import { persistRetryDelay } from './content/retryPolicy.js';
import { badRequest } from './errors.js';
import { tableColumnSchema, tableViewSchema } from '../shared/contracts.js';
import type { PageKind, PageMeta, SavedPageMeta, TableCellValue, TableColumn, TableDoc, TableRow, TableView } from '../shared/contracts.js';
import { savedMeta } from './content/savedPage.js';
import { isTableParseError, parseTableFile } from '../shared/tables/index.js';
import { COLUMN_SCALAR_FIELDS } from '../shared/tableColumns.js';
import { decodeScenePayload, extractScenePayload, renderSceneSvg } from './confluenceWhiteboard.js';
import { orderBoardElements, placeBoundTexts, withBoardIndexes } from './boardOrder.js';
import { deepEquals } from './content/deepEquals.js';
import type { ExcalidrawElement, ExcalidrawScene } from './confluenceWhiteboard.js';


/**
 * P0 FIX (round 8 postmortem, second bug): `yjs` ships as a genuine dual
 * ESM/CJS package — its package.json "exports" map points "import" at
 * dist/yjs.mjs and "require" at dist/yjs.cjs, two SEPARATE build artifacts
 * with two SEPARATE module-level class hierarchies (hence the "Yjs was
 * already imported. This breaks constructor checks" warning this test suite
 * has always printed). `y-websocket/bin/utils.cjs` — required above, CJS —
 * does its own internal `require('yjs')`, and every LIVE (production) doc in
 * this file is constructed via ITS `WSSharedDoc` class (whether by
 * y-websocket's own getYDoc, or by ensureDocSeeded below). Meanwhile this
 * file's `import * as Y from 'yjs'` further down resolves the OTHER (ESM)
 * build — and gitNative.test.ts's "THE DOUBLING fix" suite deliberately
 * calls bindState directly with a plain `new Y.Doc()` (that SAME ESM build)
 * to test its content logic cheaply, without a real WS server.
 *
 * Y.Text/Y.Doc INSTANCE methods (ytext.insert/.delete/.toString, doc.getText,
 * doc.transact, …) are fine regardless of which copy's `Y` you got the
 * object from — they dispatch on the object's own prototype. But STATIC
 * functions that take a doc/update as a plain argument and decode it
 * internally — Y.applyUpdate, Y.encodeStateAsUpdate — are NOT fine: calling
 * one copy's version on a doc the OTHER copy constructed silently corrupts
 * it. Confirmed empirically while building the tests below: after
 * Y.applyUpdate(cjsDoc, snapshot) using the ESM Y, `ytext.length` reported
 * the correct restored length while `ytext.toString()` came back empty for
 * that exact Text — the update's byte-level length bookkeeping applied, but
 * the actual content items weren't recognized as readable content. bindState's
 * own "file differs from restored doc" reconcile then "fixed" the (falsely)
 * apparent mismatch by inserting the real body a second time on top of the
 * still-counted-but-unreadable original — silently doubling `.length`
 * without doubling anything a client's toString() could ever see, and
 * corrupting what got sent over the wire.
 *
 * This mismatch is NOT new to round 8 — bindState has always used the ESM
 * `Y` for these two calls — but it had never been exercised END-TO-END
 * against a REAL, WSSharedDoc-constructed doc with an actual pre-existing
 * snapshot before: gitNative.test.ts's suite always used matching ESM docs
 * on both sides (test doc AND bindState's internal calls happened to be the
 * same instance, so the mismatch never manifested there), and no earlier
 * live-WS test opened a share/collab connection to a page that already had a
 * stored snapshot. The round-8 P0 tests below are the first to do both at
 * once, which is what surfaced it.
 *
 * Fix: `yEngineFor` (right below) picks whichever loaded instance actually
 * constructed a given doc and dispatches through THAT one — correct for
 * production (always WSSharedDoc/CJS) and for gitNative.test.ts's direct
 * plain-`Y.Doc`/ESM unit tests alike, rather than hardcoding either side.
 * This `require('yjs')` call itself resolves to the SAME module-cache entry
 * (keyed by resolved file path) that y-websocket/bin/utils.cjs's own
 * internal require('yjs') already loaded — i.e. genuinely the CJS side of
 * the split, not a third copy.
 */

const WRITE_DEBOUNCE_MS = 800;

const writers = new Map<string, DebouncedWriter>();

const roomSaves = new Map<string, RoomSave>();
/**
 * Round 8 P0 fix: tracks which docs have been FULLY seeded from persisted
 * state (snapshot or file) via a completed bindState call — read by
 * persistDoc's seatbelt below, written only by ensureDocSeeded once its own
 * bindState call has actually resolved. A docName absent here has either
 * never been opened, or is CURRENTLY being seeded (see seedingPromises) —
 * either way, its content isn't yet trustworthy as "the real thing".
 */
const seededDocs = new Map<string, boolean>();

/** True once `docName`'s doc has been through a completed seed (see ensureDocSeeded). */
export function isDocSeeded(docName: string): boolean {
  return seededDocs.get(docName) === true;
}

/**
 * In-flight seed promises, keyed by docName — lets a SECOND connection that
 * arrives while the first one's seed is still running await that SAME
 * promise, instead of either (a) racing ahead into setupWSConnection before
 * seeding finishes (the original P0 bug), or (b) independently constructing
 * a second WSSharedDoc and running bindState a second time (which would
 * reintroduce "THE DOUBLING": two independently-seeded copies of the same
 * content with different, non-merging CRDT op identity).
 */
const seedingPromises = new Map<string, Promise<void>>();

/**
 * Round 8 P0 FIX (root cause). Confirmed via live repro: a share-link guest
 * connecting as the first opener of a page with a real ~650-char body synced
 * an EMPTY doc, typed one sentence, and the debounced write-back replaced
 * the file with just that sentence — real content permanently lost.
 *
 * Root cause: y-websocket's own getYDoc() — called from INSIDE
 * setupWSConnection, i.e. as part of a connection's sync handshake already
 * starting — creates a doc and fires persistence.bindState() WITHOUT
 * awaiting it, then immediately proceeds to speak sync protocol using
 * whatever state the doc happens to have at that exact synchronous instant.
 * For an already-live doc (already in y-websocket's `docs` map) this is
 * harmless — there's nothing left to seed. But for a doc's FIRST open since
 * server boot (or since its last connection closed and evicted it), a
 * client whose own edit reaches the doc before that fire-and-forget
 * bindState promise resolves lands it on a doc bindState hasn't seeded yet.
 * bindState's own "did a concurrent update already land" guard (added for
 * THE DOUBLING fix, above) then sees non-empty text and — reasonably, from
 * its own local point of view — skips seeding entirely, assuming someone
 * else already handled it. In reality no one did: the real persisted
 * content is never restored, and the next debounced write-back overwrites
 * the FILE with just the new client's tiny edit.
 *
 * This was never really a "share vs cookie" divergence — both funnel
 * through the exact same setupWSConnection call in attachToServer below —
 * just a race that a share visit reliably exercises (very often literally
 * the first live open of a rarely-touched page, and a genuine guest's
 * client starts truly empty with nothing to coincidentally mask the race)
 * while routine cookie usage on an already-warm page rarely does.
 *
 * Fix: call this and AWAIT it before ever handing a connection to
 * setupWSConnection. It pre-creates the doc and its `docs` map entry (so
 * setupWSConnection's OWN getYDoc() call later is a pure map hit —
 * map.setIfUndefined never calls its factory when the key is already
 * present, so bindState is not invoked a second time) and waits for
 * bindState to fully complete before returning — so by the time any
 * client's sync handshake can possibly begin, the doc is guaranteed fully
 * seeded. Applies identically to cookie and share-token connections.
 */
async function ensureDocSeeded(docName: string): Promise<void> {
  if (docs.has(docName)) {
    const inFlight = seedingPromises.get(docName);
    if (inFlight) await inFlight;
    return;
  }
  const doc = new WSSharedDoc(docName);
  docs.set(docName, doc);
  const seed = bindState(docName, doc)
    .then(() => {
      seededDocs.set(docName, true);
    })
    .catch((err: unknown) => {
      // N7: a failed seed must not leave an empty room that the next
      // connection trusts. Remove it, so a retry seeds from the committed row.
      if (docs.get(docName) === doc) docs.delete(docName);
      // N9: the abandoned WSSharedDoc owns an Awareness interval. Destroy it,
      // or every failed open keeps a timer and room for the process lifetime.
      doc.destroy();
      throw err;
    })
    .finally(() => {
      seedingPromises.delete(docName);
    });
  seedingPromises.set(docName, seed);
  await seed;
}


export interface PersistOptions {
  /** An explicit API write commits its own `page_versions` row (rule 6), not the 90 s timer (rule 7). */
  version?: boolean;
}

export async function persistDoc(docName: string, ydoc: Y.Doc, opts: PersistOptions = {}): Promise<boolean> {
  let current: storage.PageIndexEntry | undefined;
  try {
    current = await storage.getEntry(docName);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`[collab] could not look up page ${docName} to persist it:`, err);
    // Same rule as a failed file write: the room state must not live only in this process.
    await storeUnsavedRoom(docName, ydoc).catch((snapErr) => {
      // eslint-disable-next-line no-console
      console.error(`[collab] ALSO failed to store the snapshot of page ${docName}; its latest text is only in memory:`, snapErr);
    });
    return false;
  }
  // F5: a debounced save has nothing to write for a removed index row, but an
  // explicit API request may not answer success without a commit.
  if (!current) return opts.version !== true;
  // Round 26: a table page's body is not a Y.Text at all — it is the six-root
  // structured Y.Doc above, serialized through shared/tables. Everything below
  // this branch is the ORIGINAL doc-kind path, unchanged.
  if (isTableEntry(current)) {
    try {
      const { persistTableDoc } = await import('./content/tablePersist.js');
      return structuredPersistOk(await persistTableDoc(docName, ydoc, current, opts.version === true), opts.version === true);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`[collab] failed to persist table ${docName}:`, err);
      return false;
    }
  }
  if (isBoardEntry(current)) {
    try {
      return structuredPersistOk(await persistBoardDoc(docName, ydoc, current, opts.version === true), opts.version === true);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`[collab] failed to persist board ${docName}:`, err);
      return false;
    }
  }
  if (current.kind !== 'doc') return true;
  try {
    const newBody = ydoc.getText('content').toString();
    if (!isDocSeeded(docName)) {
      // Line endings aside: a room never holds "\r", the committed body of a CRLF page keeps them.
      const committed = normalizeEol(await storage.readFreshDocBody(docName).catch(() => ''));
      if (newBody.length < committed.length) {
        // eslint-disable-next-line no-console
        console.error(
          `[collab] SEATBELT: refusing to persist page ${docName} — new content is ${newBody.length} chars, ` +
            `shorter than the ${committed.length} chars currently committed, and this doc was never confirmed fully ` +
            `seeded from its persisted state. This is the exact signature of the cold-doc race (an edit landing ` +
            `before bindState could restore the real content) — refusing the write to avoid clobbering real data. ` +
            `If this page genuinely has no meaningful prior content, this is a false trip worth investigating ` +
            `(isDocSeeded should have been true by now).`,
        );
        return true;
      }
    }
    const titleBefore = current.title ?? null;

    // A room save starts the page's index; an explicit save (REST, MCP) waits for it (ADR 0025 R4).
    const result = await content.writePageContent(
      'own',
      docName,
      (row) => mergeRoomIntoRow(row, ydoc),
      { collabFlush: true, index: opts.version === true ? 'wait' : 'schedule' },
    );
    if (result.status !== 'committed') return true; // deleted or missing: nothing to persist to
    // Title edited in the H1 (the usual way a new page gets its name): follow
    // with the slug while it is still the auto-derived one — see maybeAutoRenameSlug.
    const titleAfter = storage.extractH1(newBody);
    if (titleAfter && titleAfter !== titleBefore) {
      void maybeAutoRenameSlug(docName, titleBefore, titleAfter);
    }
    return true;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`[collab] failed to persist page ${docName}:`, err);
    return false;
  }
}


export const TABLE_EDIT_ORIGIN = 'sotai:table:edit';
/**
 * Transaction origin for the server's own seed/reconcile passes. Clients
 * scope their Y.UndoManager to their OWN origin (spec §6 rule 7), so tagging
 * these separately keeps "the file changed while you were away" out of every
 * collaborator's undo stack.
 */
export const TABLE_SEED_ORIGIN = 'sotai:table:seed';

/** Marker inside `meta` recording that this Y.Doc was really populated from a file/snapshot. */
export const TABLE_SEEDED_KEY = 'seeded';

type TableOption = NonNullable<TableColumn['options']>[number];
type YMapAny = Y.Map<unknown>;


export type TablePatch =
  | { kind: 'rows:create'; at: number; rows: TableRow[] }
  | { kind: 'rows:update'; rows: { id: string; values: Record<string, TableCellValue> }[] }
  | { kind: 'rows:delete'; ids: string[] }
  | { kind: 'rows:move'; id: string; to: number }
  | { kind: 'columns:create'; at: number; column: TableColumn }
  | { kind: 'columns:update'; id: string; patch: Partial<TableColumn> }
  | { kind: 'columns:delete'; id: string }
  | { kind: 'views:create'; view: TableView }
  | { kind: 'views:update'; id: string; patch: Partial<TableView> }
  | { kind: 'views:delete'; id: string };


export type TableDocPatch =
  | { type: 'insertRows'; rows: TableRow[] }
  | { type: 'replaceRows'; rows: TableRow[] }
  | { type: 'updateRows'; rowIds: string[]; values: Record<string, TableCellValue> }
  | { type: 'deleteRows'; rowIds: string[] }
  | { type: 'addColumn'; column: TableColumn }
  | { type: 'updateColumn'; columnId: string; column: Partial<Omit<TableColumn, 'id'>>; rowValues?: Record<string, TableCellValue> }
  | { type: 'deleteColumn'; columnId: string }
  | { type: 'addView'; view: TableView }
  | { type: 'updateView'; viewId: string; view: Partial<Omit<TableView, 'id'>> }
  | { type: 'deleteView'; viewId: string }
  // `head`/`tail` optional: absent = "leave the prose alone" (YAML import),
  // present = replace it (restore-to-sha). Kept in sync by hand with
  // server/tables/service.ts's canonical copy — see this type's doc comment.
  | { type: 'replaceAll'; columns: TableColumn[]; views: TableView[]; rows: TableRow[]; head?: string; tail?: string };

/** Either patch vocabulary — see TableDocPatch's comment for why there are two. */
export type TableEditPatch = TablePatch | TableDocPatch;

/** Narrows a page index entry to a table page, so the branches below read as branches, not casts. */
export type TableEntry = storage.PageIndexEntry & { kind: 'table' };
function isTableEntry(entry: storage.PageIndexEntry | undefined): entry is TableEntry {
  return entry !== undefined && entry.kind === 'table';
}

// ---------------------------------------------------------------------------
// Y-type guards that survive the ESM/CJS split
//
// `v instanceof Y.Text` answers "was this built by the ESM copy of Yjs" — for
// a production doc (always WSSharedDoc, i.e. CJS) that is FALSE for every
// nested type it holds. Same dual-instance hazard yEngineFor exists for, one
// level down. Checking BOTH copies is the whole fix.
// ---------------------------------------------------------------------------

function isYText(v: unknown): v is Y.Text {
  return v instanceof Y.Text || v instanceof YCjs.Text;
}
function isYMap(v: unknown): v is YMapAny {
  return v instanceof Y.Map || v instanceof YCjs.Map;
}
function isYArray(v: unknown): v is Y.Array<unknown> {
  return v instanceof Y.Array || v instanceof YCjs.Array;
}

export interface TableRoots {
  meta: YMapAny;
  head: Y.Text;
  tail: Y.Text;
  columns: Y.Array<YMapAny>;
  rows: Y.Array<YMapAny>;
  views: Y.Array<YMapAny>;
}

/** The six root types of a table room. Instance methods only — safe for either Yjs copy. */
export function tableRoots(ydoc: Y.Doc): TableRoots {
  return {
    meta: ydoc.getMap<unknown>('meta'),
    head: ydoc.getText('head'),
    tail: ydoc.getText('tail'),
    columns: ydoc.getArray<YMapAny>('columns'),
    rows: ydoc.getArray<YMapAny>('rows'),
    views: ydoc.getArray<YMapAny>('views'),
  };
}

/** True once the table snapshot has been initialized. */
export function isTableYDocSeeded(ydoc: Y.Doc): boolean {
  return tableRoots(ydoc).meta.get(TABLE_SEEDED_KEY) === true;
}

// ---------------------------------------------------------------------------
// Builders (plain value -> Y types). EVERY constructor goes through the `E`
// engine handed in by yEngineFor — see yEngineFor's doc comment. A Y.Map built
// by the wrong copy and inserted into a doc built by the other one is the
// silent-corruption case that comment describes, one level down.
// ---------------------------------------------------------------------------

function newText(E: typeof Y, value: string): Y.Text {
  const t = new E.Text();
  if (value) t.insert(0, value);
  return t;
}

function buildOptionMap(E: typeof Y, opt: TableOption): YMapAny {
  const m = new E.Map<unknown>();
  m.set('value', opt.value);
  m.set('color', opt.color);
  if (opt.description !== undefined) m.set('description', opt.description);
  return m;
}

function buildColumnMap(E: typeof Y, col: TableColumn): YMapAny {
  const m = new E.Map<unknown>();
  m.set('id', col.id);
  applyColumnFields(E, m, col);
  return m;
}

/** Optional column fields, written only when present so `toJSON()` doesn't grow `undefined`s. */

function applyColumnFields(E: typeof Y, m: YMapAny, patch: Partial<TableColumn>): void {
  for (const key of COLUMN_SCALAR_FIELDS) {
    if (!(key in patch)) continue;
    const value = patch[key];
    if (value === undefined) m.delete(key);
    else if (m.get(key) !== value) m.set(key, value);
  }
  if ('options' in patch) {
    if (patch.options === undefined) m.delete('options');
    else {
      const arr = new E.Array<YMapAny>();
      arr.push(patch.options.map((o) => buildOptionMap(E, o)));
      m.set('options', arr);
    }
  }
}

function cellToY(E: typeof Y, col: TableColumn, value: TableCellValue): unknown {
  if (col.type === 'longtext') return newText(E, value == null ? '' : String(value));
  return value ?? null;
}

function buildRowMap(E: typeof Y, columns: readonly TableColumn[], row: TableRow): YMapAny {
  const m = new E.Map<unknown>();
  m.set('id', row.id);
  for (const col of columns) m.set(col.id, cellToY(E, col, row.values[col.id] ?? null));
  return m;
}

const VIEW_FIELDS = ['name', 'icon', 'columns', 'sort', 'filter', 'frozen', 'rowHeight'] as const;

function buildViewMap(E: typeof Y, view: TableView): YMapAny {
  const m = new E.Map<unknown>();
  m.set('id', view.id);
  applyViewFields(m, view);
  return m;
}

function applyViewFields(m: YMapAny, patch: Partial<TableView>): void {
  for (const key of VIEW_FIELDS) {
    if (!(key in patch)) continue;
    const value = patch[key];
    if (value === undefined) m.delete(key);
    // Plain JSON for the nested config objects — spec §6.1's outcome for two
    // people editing one view is "last one wins", which is what this gives.
    else if (!deepEquals(m.get(key), value)) m.set(key, structuredClone(value));
  }
}

// ---------------------------------------------------------------------------
// Readers (Y types -> plain values)
// ---------------------------------------------------------------------------

function plainOf(v: unknown): unknown {
  if (isYText(v)) return v.toString();
  if (isYMap(v) || isYArray(v)) return (v as { toJSON: () => unknown }).toJSON();
  return v;
}

function columnFromY(m: YMapAny): TableColumn {
  const raw: Record<string, unknown> = {};
  for (const [k, v] of m.entries()) raw[k] = plainOf(v);
  const parsed = tableColumnSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`table Y.Doc holds an invalid column ${JSON.stringify(raw.id)}: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }
  return parsed.data;
}

function viewFromY(m: YMapAny): TableView {
  const raw: Record<string, unknown> = {};
  for (const [k, v] of m.entries()) raw[k] = plainOf(v);
  const parsed = tableViewSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`table Y.Doc holds an invalid view ${JSON.stringify(raw.id)}: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }
  return parsed.data;
}

function cellFromY(col: TableColumn, raw: unknown): TableCellValue {
  if (isYText(raw)) {
    const s = raw.toString();
    return s === '' ? null : s;
  }
  if (raw === undefined) return null;
  return raw as TableCellValue;
}

/**
 * One row, projected through the CURRENT column set. Keys in the Y.Map that
 * no column claims are simply not read — that is the whole mechanism behind
 * spec §6.1's "one person deletes a column, another writes into its cell": the orphaned
 * value stays in the CRDT (so undoing the column deletion brings it back) and
 * is dropped at serialization, never written to the file.
 */
function rowFromY(m: YMapAny, columns: readonly TableColumn[]): TableRow {
  const values: Record<string, TableCellValue> = {};
  for (const col of columns) values[col.id] = cellFromY(col, m.get(col.id));
  return { id: String(m.get('id') ?? ''), values };
}

/**
 * The live Y.Doc as a `TableDoc` — the exact value that gets handed to
 * serializeTableFile, returned from getLiveTable, and sent to REST callers.
 * Throws if the doc holds a structurally invalid column/view: writing a
 * half-understood schema to the file is precisely the silent-data-destruction
 * mode shared/tables/codec.ts refuses on the way in, so this refuses it on
 * the way out too. Callers catch (see persistTableDoc's seatbelt).
 */
export function tableDocFromYDoc(ydoc: Y.Doc): TableDoc {
  const r = tableRoots(ydoc);
  const columns = r.columns.toArray().map(columnFromY);
  const columnIds = new Set(columns.map((c) => c.id));
  const rowIds = r.meta.get('rowIds');
  return {
    meta: {
      id: String(r.meta.get('id') ?? ''),
      version: 1,
      rowIds: rowIds === 'none' ? 'none' : 'column',
    },
    head: r.head.toString(),
    tail: r.tail.toString(),
    columns,
    views: r.views.toArray().map((m) => pruneDanglingColumnRefs(viewFromY(m), columnIds)),
    rows: r.rows.toArray().map((m) => rowFromY(m, columns)),
  };
}

/**
 * Drops a view's references to columns that no longer exist. The same rule
 * rowFromY applies to cell values, one level up: when one user deletes a
 * column while another has it hidden/sorted/filtered in their view, the
 * reference stays in the CRDT (so undoing the deletion restores the view
 * exactly) but is never SERIALIZED — a `sort:` or `filter:` entry naming a
 * column the schema doesn't have would make the file's own frontmatter
 * self-inconsistent, and every reader of it would have to guess.
 */
function pruneDanglingColumnRefs(view: TableView, columnIds: ReadonlySet<string>): TableView {
  const hidden = view.columns.hidden.filter((id) => columnIds.has(id));
  const order = view.columns.order.filter((id) => columnIds.has(id));
  const width = Object.fromEntries(Object.entries(view.columns.width).filter(([id]) => columnIds.has(id)));
  const sort = view.sort.filter((s) => columnIds.has(s.column));
  const rules = view.filter.rules.filter((rule) => columnIds.has(rule.column));
  const unchanged =
    hidden.length === view.columns.hidden.length &&
    order.length === view.columns.order.length &&
    Object.keys(width).length === Object.keys(view.columns.width).length &&
    sort.length === view.sort.length &&
    rules.length === view.filter.rules.length;
  if (unchanged) return view;
  return { ...view, columns: { hidden, order, width }, sort, filter: { ...view.filter, rules } };
}

// ---------------------------------------------------------------------------
// Small value helpers
// ---------------------------------------------------------------------------

/**
 * Rewrites `t` to `next` touching only the part that actually differs
 * (common prefix/suffix trimmed off). Matters for two reasons: an unchanged
 * head/tail produces ZERO CRDT ops (no spurious remote update, no phantom
 * undo entry), and a one-word change to a paragraph doesn't blow away every
 * collaborator's cursor inside it the way a whole-text replace would.
 */
function setYText(t: Y.Text, next: string): void {
  const cur = t.toString();
  if (cur === next) return;
  const max = Math.min(cur.length, next.length);
  let prefix = 0;
  while (prefix < max && cur[prefix] === next[prefix]) prefix++;
  let suffix = 0;
  while (suffix < max - prefix && cur[cur.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix++;
  const removed = cur.length - prefix - suffix;
  const inserted = next.slice(prefix, next.length - suffix);
  if (removed > 0) t.delete(prefix, removed);
  if (inserted) t.insert(prefix, inserted);
}

/** Deep copy of a Y.Map into a fresh, unintegrated one built by `E` — a Y type can only be integrated once. */
function cloneYMap(E: typeof Y, m: YMapAny): YMapAny {
  const out = new E.Map<unknown>();
  for (const [k, v] of m.entries()) out.set(k, cloneYValue(E, v));
  return out;
}

function cloneYValue(E: typeof Y, v: unknown): unknown {
  if (isYText(v)) return newText(E, v.toString());
  if (isYMap(v)) return cloneYMap(E, v);
  if (isYArray(v)) {
    const arr = new E.Array<unknown>();
    arr.push(v.toArray().map((x) => cloneYValue(E, x)));
    return arr;
  }
  return v;
}


function stableKeepSet(current: readonly string[], target: readonly string[]): Set<string> {
  const targetPos = new Map<string, number>();
  target.forEach((id, i) => targetPos.set(id, i));

  const positions: number[] = [];
  const ids: string[] = [];
  for (const id of current) {
    const p = targetPos.get(id);
    if (p === undefined) continue; // not in target: it gets deleted, never "kept"
    positions.push(p);
    ids.push(id);
  }

  const tails: number[] = []; // indices into `positions`
  const prev = new Array<number>(positions.length).fill(-1);
  for (let i = 0; i < positions.length; i++) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (positions[tails[mid]] < positions[i]) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[i] = tails[lo - 1];
    if (lo === tails.length) tails.push(i);
    else tails[lo] = i;
  }

  const keep = new Set<string>();
  let k = tails.length > 0 ? tails[tails.length - 1] : -1;
  while (k !== -1) {
    keep.add(ids[k]);
    k = prev[k];
  }
  return keep;
}

/** Element id of an array member, as stored in its own Y.Map. */
function idOf(m: YMapAny): string {
  return String(m.get('id') ?? '');
}

/**
 * Permutes `arr` into `targetIds` order by moving as few elements as
 * possible. Yjs 13 has no Y.Array move operation, so a moved element must be
 * deleted and reinserted as a fresh clone — which costs it its CRDT identity.
 * That cost is why this computes the minimal move set instead of reordering
 * everything: rows nobody moved are never touched at all, and keep every
 * in-flight concurrent edit. (KNOWN LIMITATION, flagged: a row that DID move
 * loses concurrent character-level edits to its `longtext` cells made in the
 * same instant. Only reachable via an external file reorder during a live
 * session; a real Y.Array move op would remove it entirely.)
 */
function reorderByKey(E: typeof Y, arr: Y.Array<YMapAny>, targetIds: readonly string[]): void {
  const current = arr.toArray().map(idOf);
  if (current.length === targetIds.length && current.every((id, i) => id === targetIds[i])) return;

  const keep = stableKeepSet(current, targetIds);

  // Clone the movers BEFORE deleting them — a deleted Y.Map reads back empty.
  const movers = new Map<string, YMapAny>();
  for (let i = 0; i < arr.length; i++) {
    const m = arr.get(i);
    const id = idOf(m);
    if (!keep.has(id)) movers.set(id, cloneYMap(E, m));
  }
  for (let i = arr.length - 1; i >= 0; i--) {
    if (!keep.has(idOf(arr.get(i)))) arr.delete(i, 1);
  }

  let cursor = 0;
  for (const id of targetIds) {
    if (keep.has(id)) {
      cursor++;
      continue;
    }
    const m = movers.get(id);
    if (m) {
      arr.insert(cursor, [m]);
      cursor++;
    }
  }
}

/**
 * By-key upsert of one collection: delete elements the file no longer has,
 * merge the ones it still has IN PLACE, append the new ones. Order is left
 * alone here on purpose — reorderByKey applies it afterwards as a permutation.
 */
function upsertByKey<T>(
  arr: Y.Array<YMapAny>,
  items: readonly T[],
  keyOf: (item: T) => string,
  build: (item: T) => YMapAny,
  merge: (m: YMapAny, item: T) => void,
): void {
  const wanted = new Map<string, T>();
  for (const item of items) wanted.set(keyOf(item), item);

  for (let i = arr.length - 1; i >= 0; i--) {
    if (!wanted.has(idOf(arr.get(i)))) arr.delete(i, 1);
  }

  const present = new Set<string>();
  for (let i = 0; i < arr.length; i++) {
    const m = arr.get(i);
    const item = wanted.get(idOf(m));
    if (item !== undefined) {
      merge(m, item);
      present.add(idOf(m));
    }
  }

  for (const item of items) {
    if (!present.has(keyOf(item))) arr.push([build(item)]);
  }
}

/** In-place cell merge. Compares before writing so an unchanged row emits no operations at all. */
function reconcileRowMap(E: typeof Y, m: YMapAny, columns: readonly TableColumn[], row: TableRow): void {
  for (const col of columns) {
    const want = row.values[col.id] ?? null;
    const cur = m.get(col.id);
    if (col.type === 'longtext') {
      const wantText = want == null ? '' : String(want);
      if (isYText(cur)) setYText(cur, wantText);
      else m.set(col.id, newText(E, wantText));
      continue;
    }
    // A Y.Text left over from a type change back out of longtext still reads
    // as a plain string through cellFromY, so compare against that.
    const curPlain = isYText(cur) ? cur.toString() : cur;
    if (cur === undefined || !deepEquals(curPlain, want)) m.set(col.id, want);
  }
  // Orphaned keys (columns that no longer exist) are deliberately left alone — spec §6.1.
}

function reconcileColumnMap(E: typeof Y, m: YMapAny, col: TableColumn): void {
  // Pass the full column so absent optional fields are explicitly removed
  // rather than lingering from an older revision of the schema.
  const full: Partial<TableColumn> = { options: undefined };
  for (const key of COLUMN_SCALAR_FIELDS) (full as Record<string, unknown>)[key] = col[key];
  if (col.options !== undefined) full.options = col.options;
  const currentOptions = m.get('options');
  const currentPlain = isYArray(currentOptions) ? currentOptions.toJSON() : undefined;
  if (deepEquals(currentPlain, col.options)) delete full.options; // unchanged: don't rebuild the Y.Array
  applyColumnFields(E, m, full);
}

function reconcileViewMap(m: YMapAny, view: TableView): void {
  applyViewFields(m, view);
}

/** Seed a blank Y.Doc from the locked body. */
export function seedTableYDoc(ydoc: Y.Doc, file: TableDoc): void {
  const E = yEngineFor(ydoc);
  const r = tableRoots(ydoc);
  r.meta.set('id', file.meta.id);
  r.meta.set('version', file.meta.version);
  r.meta.set('rowIds', file.meta.rowIds);
  if (file.head) r.head.insert(0, file.head);
  if (file.tail) r.tail.insert(0, file.tail);
  r.columns.push(file.columns.map((c) => buildColumnMap(E, c)));
  r.rows.push(file.rows.map((row) => buildRowMap(E, file.columns, row)));
  r.views.push(file.views.map((v) => buildViewMap(E, v)));
}

/**
 * serializeTableFile writes `${head}<!-- sotai:table:begin -->`, relying on
 * parseTableFile's own invariant that `head` is either empty or ends with a
 * newline. A collaborator who deletes the last newline of the prose above the
 * table would otherwise glue the marker onto their sentence — and the marker
 * line no longer being a marker line means the NEXT parse fails and the whole
 * table opens as a raw file. One character of normalization closes that.
 */
export function withSerializableProse(doc: TableDoc): TableDoc {
  if (doc.head === '' || doc.head.endsWith('\n')) return doc;
  return { ...doc, head: `${doc.head}\n` };
}


async function bindTableState(docName: string, ydoc: Y.Doc, _entry: TableEntry): Promise<boolean> {
  tableRoots(ydoc);
  return initRoomSnapshot(docName, ydoc, (body) => {
    const parsed = parseTableFile(body);
    if (isTableParseError(parsed)) throw badRequest(`table is invalid: ${parsed.message}`);
    ydoc.transact(() => {
      seedTableYDoc(ydoc, parsed);
      tableRoots(ydoc).meta.set(TABLE_SEEDED_KEY, true);
    }, TABLE_SEED_ORIGIN);
  });
}

// ---------------------------------------------------------------------------
// Patch application — the write API SERVER-TABLES calls
// ---------------------------------------------------------------------------

function findIndexById(arr: Y.Array<YMapAny>, id: string): number {
  for (let i = 0; i < arr.length; i++) if (idOf(arr.get(i)) === id) return i;
  return -1;
}

function applyTablePatch(E: typeof Y, ydoc: Y.Doc, patch: TablePatch): void {
  const r = tableRoots(ydoc);
  const columns = () => r.columns.toArray().map(columnFromY);

  switch (patch.kind) {
    case 'rows:create': {
      const cols = columns();
      const at = Math.max(0, Math.min(patch.at, r.rows.length));
      r.rows.insert(at, patch.rows.map((row) => buildRowMap(E, cols, row)));
      return;
    }
    case 'rows:update': {
      const cols = columns();
      const byId = new Map(cols.map((c) => [c.id, c]));
      for (const update of patch.rows) {
        const i = findIndexById(r.rows, update.id);
        if (i === -1) continue; // row deleted concurrently: the edit dissolves (spec §6.1)
        const m = r.rows.get(i);
        for (const [colId, value] of Object.entries(update.values)) {
          const col = byId.get(colId);
          if (!col) continue; // column deleted concurrently: don't mint an orphan key
          if (col.type === 'longtext') {
            const cur = m.get(colId);
            const next = value == null ? '' : String(value);
            if (isYText(cur)) setYText(cur, next);
            else m.set(colId, newText(E, next));
            continue;
          }
          m.set(colId, value ?? null);
        }
      }
      return;
    }
    case 'rows:delete': {
      const doomed = new Set(patch.ids);
      for (let i = r.rows.length - 1; i >= 0; i--) if (doomed.has(idOf(r.rows.get(i)))) r.rows.delete(i, 1);
      return;
    }
    case 'rows:move': {
      const from = findIndexById(r.rows, patch.id);
      if (from === -1) return;
      // No Y.Array move op in Yjs 13 — clone, delete, reinsert. See reorderByKey.
      const clone = cloneYMap(E, r.rows.get(from));
      r.rows.delete(from, 1);
      r.rows.insert(Math.max(0, Math.min(patch.to, r.rows.length)), [clone]);
      return;
    }
    case 'columns:create': {
      if (findIndexById(r.columns, patch.column.id) !== -1) return; // id already taken
      r.columns.insert(Math.max(0, Math.min(patch.at, r.columns.length)), [buildColumnMap(E, patch.column)]);
      return;
    }
    case 'columns:update': {
      const i = findIndexById(r.columns, patch.id);
      if (i === -1) return;
      applyColumnFields(E, r.columns.get(i), patch.patch);
      return;
    }
    case 'columns:delete': {
      const i = findIndexById(r.columns, patch.id);
      if (i === -1) return;
      r.columns.delete(i, 1);
      // Per-row values for this column are LEFT in their Y.Maps on purpose —
      // spec §6.1: they stop being serialized, and undoing this deletion
      // brings them back.
      return;
    }
    case 'views:create': {
      if (findIndexById(r.views, patch.view.id) !== -1) return;
      r.views.push([buildViewMap(E, patch.view)]);
      return;
    }
    case 'views:update': {
      const i = findIndexById(r.views, patch.id);
      if (i === -1) return;
      applyViewFields(r.views.get(i), patch.patch);
      return;
    }
    case 'views:delete': {
      if (r.views.length <= 1) return; // spec §5: the last view can't be deleted
      const i = findIndexById(r.views, patch.id);
      if (i === -1) return;
      r.views.delete(i, 1);
      return;
    }
    default:
      return;
  }
}

/** The REST/MCP patch vocabulary, applied natively over the same Y.Doc. */
function applyTableDocPatch(E: typeof Y, ydoc: Y.Doc, patch: TableDocPatch): void {
  const r = tableRoots(ydoc);
  const columns = () => r.columns.toArray().map(columnFromY);

  switch (patch.type) {
    case 'insertRows': {
      const cols = columns();
      r.rows.push(patch.rows.map((row) => buildRowMap(E, cols, row)));
      return;
    }
    case 'replaceRows':
    case 'replaceAll': {
      // A whole-collection replace is still applied BY KEY, not as "clear and
      // reinsert": a row/column/view whose id survives the replace keeps its
      // CRDT identity (and any concurrent in-flight edit to it), and only
      // genuinely-changed values produce operations. For an import of all-new
      // ids this degrades to a full replace anyway — it just never destroys
      // more than it has to.
      if (patch.type === 'replaceAll') {
        upsertByKey(r.columns, patch.columns, (c) => c.id, (c) => buildColumnMap(E, c), (m, c) => reconcileColumnMap(E, m, c));
        reorderByKey(E, r.columns, patch.columns.map((c) => c.id));
        upsertByKey(r.views, patch.views, (v) => v.id, (v) => buildViewMap(E, v), (m, v) => reconcileViewMap(m, v));
        reorderByKey(E, r.views, patch.views.map((v) => v.id));
        // Prose, when the patch carries it (a restore does, a YAML import
        // doesn't — see the patch type). setYText, not clear-and-reinsert, so
        // a collaborator's cursor in the untouched part of the prose survives.
        if (patch.head !== undefined) setYText(r.head, patch.head);
        if (patch.tail !== undefined) setYText(r.tail, patch.tail);
      }
      const cols = columns();
      upsertByKey(r.rows, patch.rows, (row) => row.id, (row) => buildRowMap(E, cols, row), (m, row) => reconcileRowMap(E, m, cols, row));
      reorderByKey(E, r.rows, patch.rows.map((row) => row.id));
      return;
    }
    case 'updateRows': {
      const rows = patch.rowIds.map((id) => ({ id, values: patch.values }));
      applyTablePatch(E, ydoc, { kind: 'rows:update', rows });
      return;
    }
    case 'deleteRows':
      applyTablePatch(E, ydoc, { kind: 'rows:delete', ids: patch.rowIds });
      return;
    case 'addColumn':
      applyTablePatch(E, ydoc, { kind: 'columns:create', at: r.columns.length, column: patch.column });
      return;
    case 'updateColumn': {
      applyTablePatch(E, ydoc, { kind: 'columns:update', id: patch.columnId, patch: patch.column });
      // A type change arrives with every affected row's re-derived value in
      // the SAME patch (service.ts folds them together deliberately), so the
      // schema change and the values it implies land in one transaction —
      // there is never an instant where the column says `number` and the
      // cells still hold select labels.
      if (patch.rowValues) {
        const cols = columns();
        const col = cols.find((c) => c.id === patch.columnId);
        if (col) {
          for (const [rowId, value] of Object.entries(patch.rowValues)) {
            const i = findIndexById(r.rows, rowId);
            if (i === -1) continue;
            const m = r.rows.get(i);
            if (col.type === 'longtext') {
              const cur = m.get(col.id);
              const next = value == null ? '' : String(value);
              if (isYText(cur)) setYText(cur, next);
              else m.set(col.id, newText(E, next));
            } else {
              m.set(col.id, value ?? null);
            }
          }
        }
      }
      return;
    }
    case 'deleteColumn':
      applyTablePatch(E, ydoc, { kind: 'columns:delete', id: patch.columnId });
      return;
    case 'addView':
      applyTablePatch(E, ydoc, { kind: 'views:create', view: patch.view });
      return;
    case 'updateView':
      applyTablePatch(E, ydoc, { kind: 'views:update', id: patch.viewId, patch: patch.view });
      return;
    case 'deleteView':
      applyTablePatch(E, ydoc, { kind: 'views:delete', id: patch.viewId });
      return;
    default:
      return;
  }
}

export function applyEitherPatch(E: typeof Y, ydoc: Y.Doc, patch: TableEditPatch): void {
  if ('kind' in patch) applyTablePatch(E, ydoc, patch);
  else applyTableDocPatch(E, ydoc, patch);
}

/**
 * True when page `id` has a live collab room holding a fully-seeded table.
 * `isDocLive` alone only says "some room is open"; this additionally says
 * "and editTableDoc will work on it", which is the condition callers actually
 * want before routing a write through the CRDT.
 */
export function isLiveTable(id: string): boolean {
  const ydoc = docs.get(id);
  return ydoc !== undefined && isTableYDocSeeded(ydoc);
}

/**
 * The committed table snapshot after a full replace with `target` (rule 2: a
 * full replace keeps the CRDT history and removes the items it replaces).
 * Closed-room writes use this because storage.ts cannot import the table Y.Doc
 * code without a module cycle. The result carries the seeded marker, so a room
 * that opens from it trusts its own structure.
 */
export function tableSnapshotFor(existing: Uint8Array | null, target: TableDoc): Uint8Array {
  const doc = new Y.Doc();
  try {
    const E = yEngineFor(doc);
    if (existing) E.applyUpdate(doc, existing);
    doc.transact(() => applyTableReplace(E, doc, target), TABLE_SEED_ORIGIN);
    return E.encodeStateAsUpdate(doc);
  } finally {
    doc.destroy();
  }
}

/**
 * A restore's whole-table replace (rule 2): upsert everything the target has by
 * key, delete the rows/columns/views it does not have, and keep the seeded
 * marker. One Yjs transaction, so the live room sees it as one edit.
 */
export function applyTableReplace(E: typeof Y, ydoc: Y.Doc, target: TableDoc): void {
  const r = tableRoots(ydoc);
  const keepRows = new Set(target.rows.map((row) => row.id));
  const keepColumns = new Set(target.columns.map((column) => column.id));
  const keepViews = new Set(target.views.map((view) => view.id));
  const extraRows = r.rows.toArray().map(idOf).filter((id) => !keepRows.has(id));
  if (extraRows.length > 0) applyTablePatch(E, ydoc, { kind: 'rows:delete', ids: extraRows });
  for (const id of r.columns.toArray().map(idOf).filter((id) => !keepColumns.has(id))) {
    const index = findIndexById(r.columns, id);
    if (index !== -1) r.columns.delete(index, 1);
  }
  for (const id of r.views.toArray().map(idOf).filter((id) => !keepViews.has(id))) {
    const index = findIndexById(r.views, id);
    if (index !== -1 && r.views.length > 1) r.views.delete(index, 1);
  }
  applyTableDocPatch(E, ydoc, {
    type: 'replaceAll',
    columns: target.columns,
    views: target.views,
    rows: target.rows,
    head: target.head,
    tail: target.tail,
  });
  // F15: the target's table metadata is part of the restored state. Omitting
  // `rowIds` left the room on the current mode, so the next flush serialized a
  // different table than the version that was restored.
  r.meta.set('id', target.meta.id);
  r.meta.set('version', target.meta.version);
  r.meta.set('rowIds', target.meta.rowIds);
  r.meta.set(TABLE_SEEDED_KEY, true);
}

/**
 * A restore of a table with a live room. The replace commits first, on a copy
 * of the room's state, and reaches the room only after the commit (rules 6,
 * 13). An error answer therefore means that the room and the row are unchanged.
 */
export async function replaceTableInRoom(id: string, target: TableDoc): Promise<void> {
  const ydoc = docs.get(id);
  if (!ydoc || !isTableYDocSeeded(ydoc)) throw new Error(`[collab] replaceTableInRoom: no live seeded table room for ${id}`);
  const entry = await storage.getEntry(id);
  if (!isTableEntry(entry)) throw new Error(`[collab] replaceTableInRoom: page ${id} is not a data table`);
  const { writeTableInTransaction } = await import('./content/tablePersist.js');
  await writeTableInTransaction(id, (E, merged) => applyTableReplace(E, merged, target), entry, ydoc);
}

/**
 * The live `TableDoc` for a page, or undefined when no room is open for it
 * (or the doc isn't a trustworthy table yet). SERVER-TABLES' read path uses
 * this the way the doc path uses getLiveText: live room -> the CRDT is the
 * truth; nothing live -> read the file.
 */
export function getLiveTable(id: string): TableDoc | undefined {
  const ydoc = docs.get(id);
  if (!ydoc || !isTableYDocSeeded(ydoc)) return undefined;
  try {
    return tableDocFromYDoc(ydoc);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`[collab] live table ${id} is not structurally valid:`, err);
    return undefined;
  }
}

/**
 * ==== SERVER-TABLES' DEPENDENCY — this signature is the contract. ====
 *
 *   editTableDoc(
 *     id: string,
 *     patch: TableEditPatch | readonly TableEditPatch[],
 *   ): Promise<TableDoc>
 *
 * Applies one patch — or a batch, as ONE Yjs transaction, i.e. one undo step,
 * one debounce window, one commit — to the LIVE Y.Doc of table page `id`, and
 * returns the resulting structural snapshot. `TableEditPatch` accepts BOTH
 * patch vocabularies: server/tables/service.ts's `type`-discriminated
 * `TableDocPatch` and the grid's `kind`-discriminated `TablePatch`.
 *
 * The patch commits before it reaches the room; callers never write the file
 * themselves.
 *
 * THROWS when `id` has no live, seeded table room. Guard with `isLiveTable(id)`
 * (or the coarser `isDocLive(id)`) and take the direct-file path instead — the
 * throw is for the genuinely broken cases: no room open at all, the page isn't
 * a table, or bindState could not parse the file and deliberately left the doc
 * unseeded so the seatbelt would refuse to overwrite it. Silently returning a
 * stale doc in any of those would let a caller believe a write landed when it
 * did not.
 *
 * Unknown row/column/view ids inside an otherwise-valid patch are ignored
 * rather than erroring: by the time a REST patch lands, a collaborator may
 * legitimately have deleted its target, and spec §6.1's outcome for that is
 * "the edit dissolves", not a 500.
 */
export async function editTableDoc(id: string, patch: TableEditPatch | readonly TableEditPatch[]): Promise<TableDoc> {
  const ydoc = docs.get(id);
  if (!ydoc) throw new Error(`[collab] editTableDoc: no live collab room for page ${id} — guard with isLiveTable(id)`);
  const entry = await storage.getEntry(id);
  if (!isTableEntry(entry)) throw new Error(`[collab] editTableDoc: page ${id} is not a data table`);
  if (!isTableYDocSeeded(ydoc)) {
    throw new Error(`[collab] editTableDoc: table ${id} is not seeded — its file could not be parsed, so writing to it is refused`);
  }

  const patches: readonly TableEditPatch[] = Array.isArray(patch) ? (patch as readonly TableEditPatch[]) : [patch as TableEditPatch];
  // Every caller stages: the patch commits on a copy of the room's state and
  // reaches the room only after the commit. A success answer means the row is
  // committed; an error answer means the room is unchanged (rules 6, 13).
  const { writeTableInTransaction } = await import('./content/tablePersist.js');
  return writeTableInTransaction(id, patches, entry, ydoc);
}


export type BoardEntry = storage.PageIndexEntry & { kind: 'board' };
function isBoardEntry(entry: storage.PageIndexEntry | undefined): entry is BoardEntry {
  return entry !== undefined && entry.kind === 'board';
}

/** Transaction origin for a full-scene write on an agent's/legacy PUT's behalf. */
export const BOARD_EDIT_ORIGIN = 'sotai:board:edit';
/** Transaction origin for the server's own seed/reconcile passes (see TABLE_SEED_ORIGIN's rationale). */
export const BOARD_SEED_ORIGIN = 'sotai:board:seed';

export interface BoardRoots {
  elements: Y.Map<ExcalidrawElement>;
  board: YMapAny;
  files: YMapAny;
}

/** The three root types of a board room. Instance methods only — safe for either Yjs copy (see isYText/isYMap/isYArray's comment). */
export function boardRoots(ydoc: Y.Doc): BoardRoots {
  return {
    elements: ydoc.getMap<ExcalidrawElement>('elements'),
    board: ydoc.getMap<unknown>('board'),
    files: ydoc.getMap<unknown>('files'),
  };
}

/**
 * Board-kind alias of isDocSeeded. Unlike a table room, a board room needs no
 * separate IN-CRDT seeded marker: a table's marker has to survive being read
 * back out of a Y.Doc reconstructed from nothing but a stored snapshot
 * (tableWriteRefusal must still work after that reconstruction), but a
 * board's seatbelt (persistBoardDoc, below) only ever needs to ask "did THIS
 * PROCESS finish seeding THIS room" — exactly what the doc-kind branch's
 * per-process `seededDocs` map already answers, and its lifetime already
 * coincides 1:1 with the room's lifetime in y-websocket's own `docs` map (see
 * ensureDocSeeded / writeState's `seededDocs.delete`).
 */
export function isBoardYDocSeeded(docName: string): boolean {
  return isDocSeeded(docName);
}

/** An externally authored scene may omit an element's id; the room needs one. */
export function withSceneIds(scene: ExcalidrawScene): ExcalidrawScene {
  return scene.elements.every((el) => el.id) ? scene : { ...scene, elements: scene.elements.map((el, index) => (el.id ? el : { ...el, id: `el-${index}` })) };
}

/** Yjs cannot encode `undefined`; an externally authored scene may carry it. */
function jsonSafe<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

/** Local-only viewport fields that never leave a client's own view — see the section comment's `board` bullet. */
const BOARD_LOCAL_VIEWPORT_KEYS = new Set(['scrollX', 'scrollY', 'zoom', 'width', 'height', 'offsetLeft', 'offsetTop', 'shouldCacheIgnoreZoom']);

function boardAppStateEntries(appState: Record<string, unknown> | undefined): [string, unknown][] {
  return Object.entries(appState ?? {}).filter(([k]) => !BOARD_LOCAL_VIEWPORT_KEYS.has(k));
}

/** True while this room holds at least one non-tombstoned element — the same "was there really something to lose" question writeBoardSvg's own guard asks of the FILE. */
function boardHasLiveElements(roots: BoardRoots): boolean {
  for (const el of roots.elements.values()) {
    if (!el.isDeleted) return true;
  }
  return false;
}

/**
 * Wholesale population of a blank room from a parsed file/payload. Only ever runs when the room is genuinely empty.
 *
 * The room is a Y.Map and has no order of its own, so elements the file carries
 * without an `index` are given one here, from the array order of the file
 * (withBoardIndexes) — otherwise their z-order would be lost the moment they
 * are put in the room, and every reader would fall back to id order.
 */
function seedBoardYDoc(roots: BoardRoots, scene: ExcalidrawScene): void {
  for (const el of withBoardIndexes(scene.elements)) roots.elements.set(el.id, jsonSafe(el));
  for (const [k, v] of boardAppStateEntries(scene.appState)) roots.board.set(k, jsonSafe(v));
  for (const [fid, f] of Object.entries(scene.files ?? {})) roots.files.set(fid, jsonSafe(f));
}

/**
 * "Snapshot vs file", BY VERSION (see the section comment's reconciliation
 * rule) — bindBoardState's restore path, when the room resumes from a stored
 * snapshot and the FILE may have moved on independently. Only ever touches an
 * element when the file's copy actually wins; never tombstones an element the
 * file doesn't mention (the live room may simply be ahead of a stale/
 * debounce-lagging file — that is not evidence the element was deleted).
 * Board-level fields are last-file-wins (they carry no version at all); files
 * merge additively (an embedded image blob is immutable once created, so
 * there is nothing to "reconcile" about one, only to add).
 */
function reconcileBoardYDoc(roots: BoardRoots, file: ExcalidrawScene): void {
  for (const el of withBoardIndexes(file.elements)) {
    const cur = roots.elements.get(el.id);
    if (!cur) {
      roots.elements.set(el.id, jsonSafe(el));
      continue;
    }
    if (deepEquals(cur, el)) continue;
    const fileWins = el.version > cur.version || (el.version === cur.version && el.versionNonce > cur.versionNonce);
    if (fileWins) roots.elements.set(el.id, jsonSafe(el));
  }
  for (const [k, v] of boardAppStateEntries(file.appState)) {
    if (!deepEquals(roots.board.get(k), v)) roots.board.set(k, jsonSafe(v));
  }
  for (const [fid, f] of Object.entries(file.files ?? {})) {
    if (!roots.files.has(fid)) roots.files.set(fid, jsonSafe(f));
  }
}

/** An element without the counters Excalidraw bumps on every change (and the timestamp that goes with them): what is left is what the element IS. */
function elementContent(el: ExcalidrawElement): Record<string, unknown> {
  const content: Record<string, unknown> = { ...el };
  delete content.version;
  delete content.versionNonce;
  delete content.updated;
  return content;
}

/** Monotonic, in-process tombstone versionNonce — see applyAgentBoardScene. Doesn't need to be globally unique, only to differ from whatever the element already held. */
let boardTombstoneNonce = 1;

/**
 * The write API `editBoardScene` applies inside a live room: upsert every
 * element the new scene carries (only when it actually differs — an
 * unchanged element emits zero Yjs ops, exactly like a table's cell), then
 * tombstone (never delete the key) every element the room still holds that
 * the new scene DOESN'T mention — spec: "mark with isDeleted: true those that
 * are not in the new scene". Deliberately NOT version-gated — see the section
 * comment for why a full-scene write always wins.
 *
 * Z-order: the room keeps it in each element's `index`, and a scene built on the
 * server (a sketch, a Confluence import, sotai_board_ops adding a shape) carries none
 * on some or all of its elements — so the missing ones are given keys from the
 * array order of the scene (withBoardIndexes), new elements landing on top.
 * An element that only changes because it got a key is written with a version
 * above the room's: with equal versions a peer may keep the element it holds
 * (the nonce decides), so a key written without raising the version might
 * never reach an open tab. It is compared WITHOUT the change counters, so
 * handing over the same scene again changes nothing in the room.
 */
export function applyAgentBoardScene(roots: BoardRoots, scene: ExcalidrawScene): void {
  const given = new Map(scene.elements.map((e) => [e.id, e]));
  const elements = withBoardIndexes(scene.elements);
  const nextIds = new Set(elements.map((e) => e.id));
  for (const el of elements) {
    const cur = roots.elements.get(el.id);
    if (!cur) {
      roots.elements.set(el.id, el);
      continue;
    }
    const gotKey = given.get(el.id) !== el;
    if (!gotKey) {
      if (!deepEquals(cur, el)) roots.elements.set(el.id, el);
      continue;
    }
    if (deepEquals(elementContent(cur), elementContent(el))) continue;
    const version = Math.max(cur.version ?? 0, el.version ?? 0) + 1;
    roots.elements.set(el.id, { ...el, version, versionNonce: boardTombstoneNonce++ });
  }
  for (const key of [...roots.elements.keys()]) {
    if (nextIds.has(key)) continue;
    const cur = roots.elements.get(key);
    if (cur && !cur.isDeleted) {
      roots.elements.set(key, { ...cur, isDeleted: true, version: (cur.version ?? 0) + 1, versionNonce: boardTombstoneNonce++, updated: Date.now() });
    }
  }
  for (const [k, v] of boardAppStateEntries(scene.appState)) {
    if (!deepEquals(roots.board.get(k), v)) roots.board.set(k, jsonSafe(v));
  }
  for (const [fid, f] of Object.entries(scene.files ?? {})) {
    if (!deepEquals(roots.files.get(fid), f)) roots.files.set(fid, f);
  }
}


export function resetBoardYDoc(roots: BoardRoots, file: ExcalidrawScene): void {
  const inFile = new Set<string>();
  for (const el of withBoardIndexes(file.elements)) {
    inFile.add(el.id);
    const cur = roots.elements.get(el.id);
    if (!cur) {
      roots.elements.set(el.id, jsonSafe(el));
      continue;
    }
    if (deepEquals(elementContent(cur), elementContent(el))) continue;
    roots.elements.set(el.id, { ...jsonSafe(el), version: Math.max(cur.version ?? 0, el.version ?? 0) + 1, versionNonce: boardTombstoneNonce++ });
  }
  for (const [key, cur] of [...roots.elements.entries()]) {
    if (inFile.has(key) || cur.isDeleted) continue;
    roots.elements.set(key, { ...cur, isDeleted: true, version: (cur.version ?? 0) + 1, versionNonce: boardTombstoneNonce++, updated: Date.now() });
  }
  const fileFields = new Map(boardAppStateEntries(file.appState));
  for (const [k, v] of fileFields) {
    if (!deepEquals(roots.board.get(k), v)) roots.board.set(k, jsonSafe(v));
  }
  for (const k of [...roots.board.keys()]) {
    if (fileFields.has(k)) continue;
    // A file without a background colour means white (boardSceneFromYDoc's default).
    if (k === 'viewBackgroundColor') roots.board.set(k, '#ffffff');
    else roots.board.delete(k);
  }
  for (const [fid, f] of Object.entries(file.files ?? {})) {
    if (!roots.files.has(fid)) roots.files.set(fid, jsonSafe(f));
  }
}

/**
 * Element order of the room = z-order (server/boardOrder.ts): by `index`
 * (fractional), a bound text right after its container, ties by `id`.
 *
 * The room's Y.Map has no order of its own, so the elements are first put in id
 * order — the one deterministic order available — and orderBoardElements keeps
 * that order wherever indexes are missing or equal. A room whose elements all
 * carry an `index` (every scene put in a room since elements are given keys on
 * the way in) comes out as it always did, except that a bound text now follows
 * its container.
 */
function sortBoardElements(elements: ExcalidrawElement[]): ExcalidrawElement[] {
  return orderBoardElements([...elements].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
}

/** The live room as an ExcalidrawScene — includes tombstones, in z-order. Used by persistBoardDoc and by getLiveBoardScene. */
export function boardSceneFromYDoc(ydoc: Y.Doc): ExcalidrawScene {
  const roots = boardRoots(ydoc);
  const elements = sortBoardElements([...roots.elements.values()]);
  const appState: Record<string, unknown> = { viewBackgroundColor: '#ffffff', ...roots.board.toJSON() };
  const files = roots.files.toJSON() as Record<string, unknown>;
  return { type: 'excalidraw', version: 2, source: 'sotai-board', elements, appState, files };
}

/** Initialize the board from one locked body and snapshot. */
async function bindBoardState(docName: string, ydoc: Y.Doc, _entry: BoardEntry): Promise<boolean> {
  boardRoots(ydoc);
  return initRoomSnapshot(docName, ydoc, (body) => {
    const payload = extractScenePayload(body);
    if (!payload) return;
    const scene = withSceneIds(decodeScenePayload(payload));
    ydoc.transact(() => seedBoardYDoc(boardRoots(ydoc), scene), BOARD_SEED_ORIGIN);
  });
}


/** True when the board file `svg` already holds `scene`: the room save and a snapshot copy then keep that file, preview and all. */
export function boardSceneHasFileContent(scene: ExcalidrawScene, svg: string): boolean {
  let file: ExcalidrawScene;
  try {
    const payload = extractScenePayload(svg);
    if (!payload) return false;
    file = decodeScenePayload(payload);
  } catch {
    return false;
  }
  const live = (elements: ExcalidrawElement[]): Record<string, unknown>[] =>
    placeBoundTexts(elements.filter((e) => !e.isDeleted)).map((el) => {
      const content = elementContent(el);
      delete content.index;
      return content;
    });
  if (!deepEquals(live(scene.elements), live(file.elements))) return false;
  return deepEquals({ viewBackgroundColor: '#ffffff', ...Object.fromEntries(boardAppStateEntries(file.appState)) }, scene.appState);
}


async function persistBoardDoc(docName: string, ydoc: Y.Doc, entry: BoardEntry, explicitVersion: boolean): Promise<StructuredPersistStatus> {
  const roomUpdate = yEngineFor(ydoc).encodeStateAsUpdate(ydoc);
  let refused = false;
  const result = await content.writePageContent(
    'own',
    docName,
    (row) => {
      const merged = new Y.Doc();
      try {
        if (row.ydoc) yEngineFor(merged).applyUpdate(merged, row.ydoc);
        yEngineFor(merged).applyUpdate(merged, roomUpdate);
        const scene = boardSceneFromYDoc(merged);
        const newLiveCount = boardSceneFromYDoc(ydoc).elements.filter((e) => !e.isDeleted).length;
        if (!explicitVersion && !isBoardYDocSeeded(docName)) {
          const committedLiveCount = excalidrawLiveElementCount(row.body);
          if (committedLiveCount !== null && newLiveCount < committedLiveCount) {
            // eslint-disable-next-line no-console
            console.error(
              `[collab] BOARD SEATBELT: refusing to persist board ${docName} — new scene has ${newLiveCount} live element(s), ` +
                `fewer than the ${committedLiveCount} currently committed, and this room was never confirmed fully seeded. ` +
                'Refusing the write to avoid clobbering real data.',
            );
            refused = true;
            return { body: row.body, skip: true };
          }
        }

        const snapshot = yEngineFor(merged).encodeStateAsUpdate(merged);
        if (boardSceneHasFileContent(scene, row.body)) {
          // Nothing in the body changed: the snapshot still follows the room, so a
          // reopened room starts from the same versions (body and snapshot in step).
          if (sameBytes(row.ydoc, snapshot) && !explicitVersion && !row.ydocAhead) return { body: row.body, skip: true };
          return { body: row.body, ydoc: snapshot, version: explicitVersion };
        }
        const svg = renderSceneSvg(scene);
        const { title, icon, order } = storage.splitBoardHeader(row.body);
        const body = storage.withBoardHeader(svg, entry.id, order, title, icon);
        if (row.body === body && sameBytes(row.ydoc, snapshot) && !explicitVersion) return { body, skip: true };
        return { body, ydoc: snapshot, version: explicitVersion };
      } finally {
        merged.destroy();
      }
    },
    { collabFlush: true, index: explicitVersion ? 'wait' : 'schedule' },
  );
  return result.status === 'unchanged' && refused ? 'refused' : result.status;
}

/**
 * True when page `id` has a live board room open — the board analogue of
 * isDocLive (deliberately NOT gated on isBoardYDocSeeded: an incoming EDIT
 * landing on a room this process hasn't finished seeding yet is fine — same
 * as applyMarkdownUpdate/editDocBody for docs — the risk is handled entirely
 * at the PERSIST layer, by persistBoardDoc's own seatbelt above).
 */
export function isLiveBoard(id: string): boolean {
  return docs.has(id);
}

/**
 * The live scene for a board page, or undefined when no room is open for it
 * — the board analogue of getLiveTable/getLiveText. sotai_read_page (MCP) consults
 * this before falling back to disk.
 */
export function getLiveBoardScene(id: string): ExcalidrawScene | undefined {
  const ydoc = docs.get(id);
  if (!ydoc) return undefined;
  return boardSceneFromYDoc(ydoc);
}

/**
 * The committed board snapshot after a full replace with the scene in `svg`
 * (rule 2: keep the CRDT history, tombstone the elements the replace removes).
 * A closed-room write uses this so the body and the snapshot stay in step
 * (finding 4). Returns undefined when the svg carries no scene payload.
 */
export function boardSnapshotForSvg(existing: Uint8Array | null, svg: string): Uint8Array | undefined {
  const payload = extractScenePayload(svg);
  let scene: ExcalidrawScene;
  try {
    scene = payload
      ? withSceneIds(decodeScenePayload(payload))
      : { type: 'excalidraw', version: 2, source: 'sotai-board', elements: [], appState: {}, files: {} };
  } catch {
    // F4: the body is the authority. A payload this build cannot read (or none)
    // is an empty scene; keeping the old snapshot would resurrect its elements.
    scene = { type: 'excalidraw', version: 2, source: 'sotai-board', elements: [], appState: {}, files: {} };
  }
  const doc = new Y.Doc();
  try {
    const E = yEngineFor(doc);
    if (existing) E.applyUpdate(doc, existing);
    const roots = boardRoots(doc);
    doc.transact(() => resetBoardYDoc(roots, scene), BOARD_SEED_ORIGIN);
    return E.encodeStateAsUpdate(doc);
  } finally {
    doc.destroy();
  }
}

/**
 * ==== The write API sotai_create_board/sotai_update_board/sotai_board_ops (MCP) and the
 * legacy PUT{svg} route call — this signature is the contract. ====
 *
 *   editBoardScene(id: string, scene: ExcalidrawScene): Promise<PageMeta>
 *
 * Live room open -> upsert every element the new scene carries and tombstone
 * every element the room holds that the scene no longer mentions, in one Yjs
 * transaction that every open tab sees. An assistant tool call commits first
 * and publishes after (content/boardPersist.ts). No live room ->
 * storage.writeBoardSvg (never `force` — see the section comment).
 *
 * Both paths refuse a scene with no live element over a board (room or file)
 * that has some, with writeBoardSvg's own message: never a silent wipe.
 */
export async function editBoardScene(id: string, scene: ExcalidrawScene): Promise<SavedPageMeta> {
  const ydoc = docs.get(id);
  if (ydoc) {
    const entry = await storage.getEntry(id);
    if (!isBoardEntry(entry)) throw badRequest('page is not a board');
    const roots = boardRoots(ydoc);
    const nextHasLive = scene.elements.some((e) => !e.isDeleted);
    if (!nextHasLive && boardHasLiveElements(roots)) {
      throw badRequest('empty scene over a non-empty board; reload the board');
    }
    if (shouldStageRoomWrite()) await (await import('./content/boardPersist.js')).writeBoardSceneCommitted(id, entry, ydoc, scene);
    else {
      ydoc.transact(() => applyAgentBoardScene(roots, scene), BOARD_EDIT_ORIGIN);
      await flushDocExplicit(id); // explicitly versioned durability (rules 6, 13; finding 5)
    }
    return savedMeta(id, storage.toPageMeta(entry));
  }
  return storage.writeBoardSvg(id, renderSceneSvg(scene));
}

/**
 * THE DOUBLING fix: re-seeding a FRESH Y.Doc from the file on every restart
 * (tsx watch restarts constantly in dev) gave the seed insert NEW CRDT
 * operation identity each time. A client that held the page open across the
 * restart still has its OWN copy of the OLD identity's insert ops; on
 * reconnect, Yjs has no way to know the two inserts represent "the same"
 * text — they're structurally independent edits from its point of view — so
 * they merge as two real edits: body+body.
 *
 * Fix: restore the doc's ACTUAL prior state (Y.applyUpdate from a stored
 * snapshot) so identity survives a restart — a reconnecting client merges
 * into the SAME ops, not a parallel copy. Only fall back to reseeding from
 * the file for a doc that's never had a snapshot at all, and in that case
 * store the resulting snapshot immediately, closing the restart window for
 * this doc from that point on.
 */
export async function bindState(docName: string, ydoc: Y.Doc): Promise<void> {
  // F5: register the save owner BEFORE structured binding. A REST write can
  // reach a room that is already live-seeded but still storing its first
  // snapshot; an explicit flush in that window must find an owner instead of
  // acknowledging a write nothing will persist. The update listener is
  // attached only after binding, so the seed itself does not dirty the room.
  //
  const roomSave = createRoomSave(
    docName,
    ydoc,
    WRITE_DEBOUNCE_MS,
    () => isOpenRoom(docName, ydoc),
    (opts) => persistDoc(docName, ydoc, opts),
  );
  writers.set(docName, roomSave.writer);
  roomSaves.set(docName, roomSave);

  // A snapshot that holds edits its body lacks (stored by shutdown) makes the room unsaved: its save commits them.
  let unsaved = false;
  try {
    const entry = await storage.getEntry(docName);
    const ytext = ydoc.getText('content');

    if (isTableEntry(entry)) {
      // Round 26 table branch: restore the committed snapshot (rule 17).
      unsaved = await bindTableState(docName, ydoc, entry);
    } else if (isBoardEntry(entry)) {
      // Round 29 board branch — see the "BOARD COLLAB" section below.
      unsaved = await bindBoardState(docName, ydoc, entry);
    } else if (entry && entry.kind === 'doc') {
      unsaved = await initDocSnapshot(docName, ydoc);
      stripCarriageReturns(ytext);
    }
  } catch (err) {
    if (roomSaves.get(docName)?.ydoc === ydoc) roomSaves.delete(docName);
    if (writers.get(docName) === roomSave.writer) writers.delete(docName);
    throw err;
  }

  ydoc.on('update', () => roomSave.onUpdate());
  if (unsaved) roomSave.onUpdate();
}

/** True while `ydoc` is the room y-websocket serves for `docName` — not one already closed (and maybe replaced). */
function isOpenRoom(docName: string, ydoc: Y.Doc): boolean {
  return docs.get(docName) === ydoc;
}


/**
 * Flushes the debounced writer immediately, which — since it's the SAME
 * closure bindState armed above — already covers storing the snapshot too;
 * no separate snapshot-store call is needed here.
 *
 * Finding 2: y-websocket calls this and then deletes the room from `docs` and
 * destroys the doc as soon as it resolves. A save that fails must not be
 * discarded, so this keeps saving until the row commits (or the page is gone)
 * before it resolves. Rule 14.
 */
export function writeState(docName: string, ydoc: Y.Doc): Promise<void> {
  return closeRoom({ docs, seededDocs, roomSaves, writers, persist: persistDoc }, docName, ydoc);
}

/** Registers the persistence hooks with y-websocket. Call once at server boot. */
export function initCollab(): void {
  setPersistence({ bindState, writeState });
  // page_text_backups is pruned per page on insert; a page nobody touches
  // again keeps its rows, so everything past retention also goes at boot and daily.
  void pruneTextBackups();
  setInterval(() => void pruneTextBackups(), 24 * 60 * 60 * 1000).unref();
}


/** The live room doc for a page, or undefined (used by the restore writers). */
export function roomDoc(id: string): import('yjs').Doc | undefined {
  return docs.get(id);
}

export function isDocLive(id: string): boolean {
  return docs.has(id);
}

export function getLiveText(id: string): string | undefined {
  return docs.get(id)?.getText('content').toString();
}

/**
 * Routes a PUT's markdown through the live Y.Doc (full-text replace inside a
 * transaction) instead of writing the file directly. The doc's own 'update'
 * listener (attached in bindState) picks this up and debounces the disk
 * write; we additionally patch the in-memory index synchronously so the
 * caller's response (and any immediate GET/search) reflects it right away.
 */
export async function applyMarkdownUpdate(id: string, rawMarkdown: string, overrideIcon?: string | null, overrideCover?: string | null): Promise<void> {
  await editDocBody(id, rawMarkdown, overrideIcon, overrideCover);
}

/**
 * A replace that derives its text from the LOCKED committed body (rule 5):
 * `transform` receives the current body and returns the new one, or the same
 * body for no change. Callers that used to read a body before the lock
 * (link rewriting, tag rename) use this so a concurrent write is not erased.
 */
export async function editDocBodyWith(
  scope: content.WriteScope,
  id: string,
  transform: (currentBody: string) => string,
  overrideIcon?: string | null,
  overrideCover?: string | null,
): Promise<SavedPageMeta> {
  const entry = await storage.requireEntry(id);
  if (entry.kind !== 'doc') throw badRequest('page is not a document');
  let snapshot: Uint8Array | undefined;
  const result = await content.writePageContent(scope, id, (row) => {
    const merged = new Y.Doc();
    try {
      if (row.ydoc) yEngineFor(merged).applyUpdate(merged, row.ydoc);
      // F8: the transform must see the MERGED locked state. Reading the live
      // room alone misses an update the PUT committed but has not published
      // into the room yet, and the replace below would then erase it. An empty
      // merged text is a valid state (the user deleted all prose), not a missing
      // seed; the committed body is the fallback only when there is no snapshot.
      const mergedText = merged.getText('content').toString();
      const current = row.ydoc ? mergedText : storage.splitStoredFile(row.body).body;
      const next = normalizeEol(transform(current));
      replaceYText(merged.getText('content'), next);
      snapshot = yEngineFor(merged).encodeStateAsUpdate(merged);
      const sotai = storage.currentSotaiKeys(row.body); // {} when not YAML: mergeFrontmatter keeps that block
      const icon = storage.resolveIconCoverOverride(overrideIcon, sotai.icon);
      const cover = storage.resolveIconCoverOverride(overrideCover, sotai.cover);
      if (row.body === mergeFrontmatter(row.body, { ...sotai, icon, cover }, next) && next === current) {
        return { body: row.body, skip: true };
      }
      return { body: mergeFrontmatter(row.body, { ...sotai, icon, cover }, next), ydoc: snapshot, version: true };
    } finally {
      merged.destroy();
    }
  });
  return savedMeta(id, storage.toPageMeta(entry));
}

export { editDocBody };


/**
 * A doc write that derives BOTH the frontmatter block and the body from the
 * LOCKED row (rule 5; finding 8). `transform` gets the committed whole text and
 * the current body (the live room's text when one is open) and returns the new
 * whole text and body, or null for no change. The live room is merged and
 * receives the committed document like editDocBody does (rule 13).
 */
export async function editDocContentWith(
  id: string,
  transform: (raw: string, currentBody: string) => { raw?: string; body: string } | null,
): Promise<{ meta: SavedPageMeta; written: boolean }> {
  const entry = await storage.requireEntry(id);
  if (entry.kind !== 'doc') throw badRequest('page is not a document');
  let written = false;
  let snapshot: Uint8Array | undefined;
  const result = await content.writePageContent('own', id, (row) => {
    const merged = new Y.Doc();
    try {
      if (row.ydoc) yEngineFor(merged).applyUpdate(merged, row.ydoc);
      // F8: derive from the merged locked state, including a commit the live
      // room has not received yet — same reason as editDocBodyWith. Empty text
      // is valid; fall back to the committed body only without a snapshot.
      const mergedText = merged.getText('content').toString();
      const current = row.ydoc ? mergedText : storage.splitStoredFile(row.body).body;
      const next = transform(row.body, current);
      if (!next) return { body: row.body, skip: true };
      const nextBody = normalizeEol(next.body);
      replaceYText(merged.getText('content'), nextBody);
      snapshot = yEngineFor(merged).encodeStateAsUpdate(merged);
      const body = mergeFrontmatter(next.raw ?? row.body, {}, nextBody);
      if (body === row.body && !docs.has(id)) return { body, skip: true };
      written = true;
      return { body, ydoc: snapshot, version: true };
    } finally {
      merged.destroy();
    }
  });
  return { meta: await savedMeta(id, storage.toPageMeta(entry)), written: result.status === 'committed' && written };
}


/** Same idea as applyMarkdownUpdate, for H1-only renames. Returns false if no live doc is open. */
export async function applyH1Rename(id: string, title: string): Promise<boolean> {
  const doc = docs.get(id);
  const entry = await storage.getEntry(id);
  if (!doc || !entry) return false;
  if (isTableEntry(entry)) {
    if (!isTableYDocSeeded(doc)) return false;
    await storage.renameTableFile(id, title);
    return true;
  }
  if (entry.kind !== 'doc') return false;
  await storage.renameDocDirect(id, normalizeEol(title));
  return true;
}

export { maybeAutoRenameSlug };

/** Flushes every pending debounced write immediately. Used on graceful shutdown. */
export async function flushAll(): Promise<void> {
  await Promise.all([...writers.values()].map((w) => w.flush()));
}

/** Flushes ONE doc's pending debounced write now; a no-op for a doc that is not live or has nothing scheduled. renamePageSlug uses it so a live backlinking page's rewritten link is saved before that operation's own commit, not after the ~800ms debounce. */
export async function flushDoc(id: string): Promise<void> {
  await writers.get(id)?.flush();
}

/**
 * A synchronous, explicitly versioned commit for a structured API write
 * (findings 5 and 6): the live room's state is persisted before the caller
 * answers, and the commit inserts its own `page_versions` row (rule 6).
 */
export async function flushDocExplicit(id: string): Promise<void> {
  await flushExplicit({ docs, seededDocs, roomSaves, writers, persist: persistDoc }, id);
}


export async function renamePageSlug(id: string, newSlug: string): Promise<PageMeta> {
  const result = await storage.renamePageSlug(id,newSlug);
  await rebaseMovedLinks(result);
  return result.meta;
}

/**
 * The link half of a path change (slug rename, file-page extension change):
 * every document that linked to something that moved gets its link rewritten
 * through the live-doc-aware editDocBody and flushed to disk, so the caller's
 * dedicated commit captures it. Does not commit.
 */



/**
 * Move orchestration: storage.movePageTracked does the mechanical move (and
 * snapshots every moved page's backlinks first); this layer then fixes the
 * links a changed LOCATION breaks — unlike a slug rename, which keeps depth.
 * Two kinds of document need a rewrite, handled in ONE pass per document so a
 * page that is both moved and linked-to is read and written once:
 *  - every moved doc (the page plus its subtree): its own outgoing relative
 *    links and images now start from a different directory;
 *  - every doc linking to something that moved (page backlinks, and asset
 *    links into a moved directory).
 * Each rewrite goes through the live-doc-aware editDocBody + flushDoc, like
 * rewriteLinksAfterMove, so the one dedicated commit ("docs: move <old> ->
 * <new>") captures the file moves and every link fix together. Board, table,
 * form and pdf pages move as plain files (only docs carry markdown links) but
 * can still be link targets.
 */
export async function movePage(id: string, toParentPath: string, author: Pick<import('../shared/contracts.js').User, 'name' | 'email'>): Promise<PageMeta> {
  const result = await storage.movePageTracked(id,toParentPath);
  await rebaseMovedLinks(result);
  return result.meta;
}


/** Wires a ws.Server onto the Fastify http.Server for upgrade requests under /collab/<pageId>. */
export function attachToServer(httpServer: HttpServer): void {
  const wss = new WS.WebSocketServer({ noServer: true });
  setCollabServer(wss);
  httpServer.on('upgrade', collabUpgradeHandler(wss, ensureDocSeeded, isDocSeeded));
}
