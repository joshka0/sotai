/** Table-kind persistence: the room's Yjs update merges into the locked snapshot (rules 2 and 3). */
import * as Y from 'yjs';
import type { TableDoc } from '../../shared/contracts.js';
import { isOverHardRowLimit, isTableParseError, parseTableFile } from '../../shared/tables/index.js';
import { badRequest } from '../errors.js';
import * as storage from '../storage.js';
import {
  applyEitherPatch,
  isDocSeeded,
  isTableYDocSeeded,
  roomDoc,
  seedTableYDoc,
  TABLE_EDIT_ORIGIN,
  TABLE_SEEDED_KEY,
  tableDocFromYDoc,
  tableRoots,
  withSerializableProse,
  type TableEditPatch,
  type TableEntry,
} from '../collab.js';
import * as content from './pageContent.js';
import { sameBytes } from './bytes.js';
import { yEngineFor } from './yjsEngine.js';
import type { StructuredPersistStatus } from './roomSaveOwner.js';

// ---------------------------------------------------------------------------
// The table write path + its seatbelt
// ---------------------------------------------------------------------------

/**
 * The table-kind analogue of persistDoc's round-8 seatbelt — and deliberately
 * NOT the same test. The doc-kind guard is "is the new body shorter than the
 * file"; spec §6 asks for something stronger than a string-length heuristic
 * for tables, because a table's catastrophic failure mode is structural, not
 * short: a Y.Doc that lost its rows array but kept a long `head` is not
 * "shorter", and a legitimate bulk row delete IS.
 *
 * The signal that actually separates them is whether this Y.Doc was ever
 * populated with the real thing:
 *
 *  (a) NO in-CRDT `seeded` marker — this doc never went through a completed
 *      seed/reconcile, so whatever it holds is not authoritative. Refused
 *      unconditionally. This is the "server restarted mid-sync and an empty
 *      Y.Doc got treated as the truth" case, and it is refused whether the
 *      row count went down, up, or nowhere.
 *  (b) The doc's `meta.id` disagrees with the file's — this is not that
 *      file's document at all.
 *  (c) The doc fails schema validation — writing a half-understood schema is
 *      the same class of silent destruction the codec refuses on read.
 *  (d) The process-level seed flag is false (isDocSeeded — the cold-doc race
 *      of round 8) AND the doc has strictly fewer rows or columns than the
 *      file. A user can only delete rows they were shown, which requires a
 *      completed seed, so a legitimate delete never reaches this branch.
 *  (e) BOTH rows and columns are empty while the file has both. No single
 *      user action produces that: deleting every row keeps the schema,
 *      deleting every column keeps the rows. It is only ever the signature of
 *      a blank/partial doc, so it is refused even for a seeded doc.
 *
 * Returns the refusal reason, or undefined to allow the write.
 */
export function tableWriteRefusal(docName: string, ydoc: Y.Doc, doc: TableDoc | undefined, file: TableDoc | undefined, explicit = false): string | undefined {
  if (!isTableYDocSeeded(ydoc)) {
    return 'this Y.Doc carries no `seeded` marker — it was never populated from the file or a snapshot';
  }

  if (!doc) return 'the Y.Doc does not hold a structurally valid table';

  if (file) {
    if (doc.meta.id !== file.meta.id) {
      return `the Y.Doc's table id (${doc.meta.id || '<empty>'}) does not match the file's (${file.meta.id})`;
    }

    if (!explicit && !isDocSeeded(docName) && (doc.rows.length < file.rows.length || doc.columns.length < file.columns.length)) {
      return (
        `the Y.Doc has ${doc.rows.length} row(s)/${doc.columns.length} column(s) against the file's ` +
        `${file.rows.length}/${file.columns.length}, and this doc was never confirmed fully seeded`
      );
    }

    if (!explicit && doc.rows.length === 0 && doc.columns.length === 0 && (file.rows.length > 0 || file.columns.length > 0)) {
      return 'the Y.Doc has no rows AND no columns while the file has both — the signature of a blank/partial doc, not of any single user action';
    }
  }

  return undefined;
}

/**
 * Table-kind branch of persistDoc. Rule 2 and finding 4: the room's Yjs update
 * merges into the LOCKED committed snapshot, the merged document is serialized
 * into the whole `.table.md` text, and body and snapshot commit together. The
 * seatbelt reads the locked body, never a file captured before the lock.
 */
export async function persistTableDoc(docName: string, ydoc: Y.Doc, entry: TableEntry, explicitVersion: boolean): Promise<StructuredPersistStatus> {
  if (!isTableYDocSeeded(ydoc)) {
    // eslint-disable-next-line no-console
    console.error(
      `[collab] TABLE SEATBELT: refusing to persist table ${docName} — this Y.Doc carries no \`seeded\` marker, ` +
        'so it was never populated from committed state. Refusing rather than replacing real data.',
    );

    return 'refused';
  }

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

        const parsed = parseTableFile(row.body);
        const file = isTableParseError(parsed) ? undefined : parsed;
        let doc: TableDoc | undefined;

        try {
          doc = withSerializableProse(tableDocFromYDoc(merged));
          // A room that was seeded INDEPENDENTLY of the committed snapshot (the
          // cold-doc race) merges as a second copy of every array item: Yjs
          // concatenates arrays from docs without shared history. That is the
          // seatbelt's signature — refuse it rather than write duplicates.
          // Row, column and view ids are separate namespaces (N4): a column
          // named "All" may share the default view's id without being a
          // duplicate, so each collection is checked on its own.
          const duplicated = (ids: string[]): boolean => new Set(ids).size !== ids.length;

          if (
            duplicated(doc.rows.map((row) => row.id)) ||
            duplicated(doc.columns.map((column) => column.id)) ||
            duplicated(doc.views.map((view) => view.id))
          ) {
            doc = undefined;
          }
        } catch {
          doc = undefined;
        }

        const refusal = tableWriteRefusal(docName, merged, doc, file, explicitVersion);

        if (refusal || !doc) {
          // eslint-disable-next-line no-console
          console.error(
            `[collab] TABLE SEATBELT: refusing to persist table ${docName} — ${refusal ?? 'unknown reason'}. ` +
              'Refusing rather than replacing real data with a doc that cannot be trusted.',
          );
          refused = true;

          return { body: row.body, skip: true };
        }

        if (isOverHardRowLimit(doc.rows.length)) {
          // eslint-disable-next-line no-console
          console.warn(`[collab] table ${docName} has ${doc.rows.length} rows, over the hard limit (spec §13).`);
        }

        const body = storage.composeTableFile(doc, entry, row.body);
        const snapshot = yEngineFor(merged).encodeStateAsUpdate(merged);

        if (row.body === body && sameBytes(row.ydoc, snapshot) && !explicitVersion && !row.ydocAhead) return { body, skip: true };

        return { body, ydoc: snapshot, version: explicitVersion };
      } finally {
        merged.destroy();
      }
    },
    // A room save starts the table's index; an explicit save (REST, MCP) waits for it.
    { collabFlush: true, index: explicitVersion ? 'wait' : 'schedule' },
  );

  // F5: a deliberate seatbelt refusal must not read as a committed write to an
  // explicit API request; a genuine no-op still does.
  return result.status === 'unchanged' && refused ? 'refused' : result.status;
}


/**
 * The table's working state inside an authorization transaction: the LOCKED
 * committed snapshot (read on this transaction's client) merged with the live
 * room's pending history, WITHOUT mutating the room. Schema checks must see
 * the same state the writer builds from, or a pending live column and a
 * transaction-added column can fork into two items with one id (N10).
 */
export async function readTableWithPending(id: string): Promise<TableDoc> {
  const live = roomDoc(id);

  if (!live || !isTableYDocSeeded(live)) return storage.readFreshTableDoc(id);
  const row = await content.readPageContentRow(id);

  if (!row) return storage.readFreshTableDoc(id);
  const merged = new Y.Doc();

  try {
    const E = yEngineFor(merged);

    if (row.ydoc) E.applyUpdate(merged, row.ydoc);
    else {
      const parsed = parseTableFile(row.body);

      if (isTableParseError(parsed)) throw badRequest(`table file is invalid: ${parsed.message}`);
      seedTableYDoc(merged, parsed);
      tableRoots(merged).meta.set(TABLE_SEEDED_KEY, true);
    }

    E.applyUpdate(merged, E.encodeStateAsUpdate(live));

    return tableDocFromYDoc(merged);
  } finally {
    merged.destroy();
  }
}

/**
 * A table write inside an authorization transaction (N6, N10). The patch is
 * applied to a doc built from the LOCKED committed snapshot PLUS the live
 * room's pending history, so a pending live column keeps one identity. The
 * result commits through the transaction's client; the room is untouched
 * until COMMIT and then receives the committed snapshot. A rollback leaves
 * neither the patch nor a cleared dirty generation.
 */
export async function writeTableInTransaction(
  id: string,
  change: readonly TableEditPatch[] | ((engine: typeof Y, merged: Y.Doc) => void),
  entry: TableEntry,
  ydoc: Y.Doc,
): Promise<TableDoc> {
  let committed: Uint8Array | undefined;
  let nextDoc: TableDoc | undefined;

  const result = await content.writePageContent(
    content.callerWriteScope(),
    id,
    (row) => {
      const merged = new Y.Doc();

      try {
        const E = yEngineFor(merged);

        if (row.ydoc) E.applyUpdate(merged, row.ydoc);
        else {
          const parsed = parseTableFile(row.body);

          if (isTableParseError(parsed)) throw badRequest(`table file is invalid: ${parsed.message}`);
          seedTableYDoc(merged, parsed);
          tableRoots(merged).meta.set(TABLE_SEEDED_KEY, true);
        }

        E.applyUpdate(merged, E.encodeStateAsUpdate(ydoc));
        merged.transact(() => {
          if (typeof change === 'function') change(E, merged);
          else for (const p of change) applyEitherPatch(E, merged, p);
        }, TABLE_EDIT_ORIGIN);
        const doc = withSerializableProse(tableDocFromYDoc(merged));
        const duplicated = (ids: string[]): boolean => new Set(ids).size !== ids.length;

        if (
          duplicated(doc.rows.map((r) => r.id)) ||
          duplicated(doc.columns.map((c) => c.id)) ||
          duplicated(doc.views.map((v) => v.id))
        ) {
          throw badRequest('the table has duplicate ids after this edit; reload it');
        }

        const parsed = parseTableFile(row.body);
        const file = isTableParseError(parsed) ? undefined : parsed;
        const refusal = tableWriteRefusal(id, merged, doc, file, true);

        if (refusal) throw badRequest(`table write refused: ${refusal}`);
        const snapshot = E.encodeStateAsUpdate(merged);
        committed = snapshot;
        nextDoc = doc;

        return { body: storage.composeTableFile(doc, entry, row.body), ydoc: snapshot, version: true };
      } finally {
        merged.destroy();
      }
    },
    { collabFlush: true, index: 'wait' },
  );

  if (result.status !== 'committed' || !committed || !nextDoc) {
    throw new Error(`[collab] the explicit table commit for page ${id} failed`);
  }

  return nextDoc;
}
