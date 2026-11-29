/**
 * The committed Yjs snapshot of a page: read, merge and store (rules 3, 4 and
 * 17). A snapshot-only write changes neither the body, `rev` nor `updated_at`:
 * the content and the index keep their modification time (ADR 0025 R1).
 */
import * as Y from 'yjs';
import { queryOne, withTransaction, type Db } from '../db/pool.js';
import { yEngineFor } from './yjsEngine.js';
import { normalizeEol } from './roomText.js';
import { splitStoredFile } from '../frontmatterBlock.js';

/**
 * Loads a page's committed Yjs state from `page_content.ydoc` (rule 17: a room
 * opens from the committed snapshot, never seeded from the file). Returns
 * undefined if the page has no snapshot yet.
 */
export async function loadSnapshot(pageId: string): Promise<Uint8Array | undefined> {
  const row = await queryOne<{ ydoc: Buffer | null }>('SELECT ydoc FROM page_content WHERE page_id = $1', [pageId]);

  return row?.ydoc ? new Uint8Array(row.ydoc) : undefined;
}

/**
 * Persists a page's full Yjs state when no body changes with it — the initial
 * snapshot on open. A body write stores its snapshot in the SAME transaction
 * through `pageContent.writePageContent` (rule 3), never here.
 */
export async function storeSnapshot(pageId: string, ydoc: Y.Doc): Promise<void> {
  // yEngineFor, not the plain ESM `Y` import directly — see its doc comment up top.
  await storeClientSnapshot(pageId, yEngineFor(ydoc).encodeStateAsUpdate(ydoc));
}

/**
 * Stores raw snapshot bytes on a page, merged into the locked committed snapshot
 * (rule 3). An unconditional write could replace a newer commit that landed while
 * the room was opening (review finding 3); a deleted page keeps its row (rule 4).
 * The body and `rev` do not change: a real body write goes through
 * `writePageContent`.
 */
export async function storeClientSnapshot(pageId: string, snapshot: Uint8Array): Promise<void> {
  await withTransaction((db) => mergeSnapshot(db, pageId, snapshot, false));
}

/**
 * Stores the state of a room whose save did not commit (shutdown ran out of time, or the save could not look its
 * page up), and marks the row: its snapshot holds edits the body lacks. The next seeding of that room saves it
 * (`initDocSnapshot`, `initRoomSnapshot`); a write that stores a snapshot with its body clears the mark.
 */
export async function storeUnsavedRoom(pageId: string, ydoc: Y.Doc): Promise<void> {
  const snapshot = yEngineFor(ydoc).encodeStateAsUpdate(ydoc);
  await withTransaction((db) => mergeSnapshot(db, pageId, snapshot, true));
}

async function mergeSnapshot(db: Db, pageId: string, snapshot: Uint8Array, unsaved: boolean): Promise<void> {
  const locked = await db.query<{ ydoc: Buffer | null; deleted: boolean }>(
    'SELECT ydoc, deleted FROM page_content WHERE page_id = $1 FOR UPDATE',
    [pageId],
  );

  const row = locked.rows[0];

  if (!row || row.deleted) return;
  const merged = new Y.Doc();

  try {
    if (row.ydoc) yEngineFor(merged).applyUpdate(merged, new Uint8Array(row.ydoc));
    yEngineFor(merged).applyUpdate(merged, snapshot);
    await db.query(
      'UPDATE page_content SET ydoc = $2, ydoc_ahead = ydoc_ahead OR $3 WHERE page_id = $1',
      [pageId, Buffer.from(yEngineFor(merged).encodeStateAsUpdate(merged)), unsaved],
    );
  } finally {
    merged.destroy();
  }
}


/**
 * F3: the first open is one locked transition. The room starts empty, so no
 * independent seed exists to tombstone while the lock is held:
 *  - if a snapshot now exists (a REST write committed while the room opened),
 *    apply it. That is idempotent: a live write's own publication is already in
 *    the room, and applying the same operations again changes nothing. Never
 *    delete the room's text here — that would tombstone the live commit.
 *  - otherwise insert the locked body and store the room's snapshot.
 * The room is not connected yet (ensureDocSeeded awaits bindState), so an
 * insert cannot drop a client edit.
 *
 * Returns true when the snapshot holds edits the body lacks (`storeUnsavedRoom`): the caller saves the room.
 */
export function initDocSnapshot(pageId: string, ydoc: Y.Doc): Promise<boolean> {
  return initRoomSnapshot(pageId, ydoc, (body) => {
    ydoc.getText('content').insert(0, normalizeEol(splitStoredFile(body).body));
  });
}

/**
 * Read and seed one history while holding the same lock as every writer: from the snapshot when the row has one,
 * else from its body. Returns true when the snapshot holds edits the body lacks (`storeUnsavedRoom`): the caller
 * saves the room. Seeding alone never makes a room unsaved.
 */
export async function initRoomSnapshot(pageId: string, ydoc: Y.Doc, seed: (body: string) => void): Promise<boolean> {
  return withTransaction(async (db) => {
    const locked = await db.query<{ body: string; ydoc: Buffer | null; ydoc_ahead: boolean; deleted: boolean }>(
      'SELECT body, ydoc, ydoc_ahead, deleted FROM page_content WHERE page_id = $1 FOR UPDATE', [pageId],
    );

    const row = locked.rows[0];

    if (!row || row.deleted) return false;
    const E = yEngineFor(ydoc);

    if (row.ydoc) {
      E.applyUpdate(ydoc, new Uint8Array(row.ydoc));

      return row.ydoc_ahead;
    }

    seed(row.body);
    await db.query('UPDATE page_content SET ydoc = $2 WHERE page_id = $1', [pageId, Buffer.from(E.encodeStateAsUpdate(ydoc))]);

    return false;
  });
}
