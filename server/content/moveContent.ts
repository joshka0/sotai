import { noteContentCommit, noteSpaceChange, transactionDb } from '../authorization/store.js';
import { CONTENT_COMMIT, insertVersion } from './pageContent.js';
import { conflict, notFound } from '../errors.js';

export interface ContentMove {
  pageId: string;
  space: string;
  path: string;
}

/**
 * Moves pages in the caller's authorization transaction: the content row's
 * path is a content commit (a new rev and version), the index row takes the new
 * key (path, space) only, and both spaces' generations move on (ADR 0025 R1,
 * R3). The index writer derives the rest after the transaction.
 */
export async function moveContentPaths(moves: readonly ContentMove[]): Promise<void> {
  const db = transactionDb();

  for (const move of moves) {
    const locked = await db.query<{ rev: string; body: string; space_slug: string; path: string; deleted: boolean }>(
      'SELECT rev, body, space_slug, path, deleted FROM page_content WHERE page_id=$1 FOR UPDATE', [move.pageId]);

    const row = locked.rows[0];

    if (!row || row.deleted) throw notFound('page');

    if (row.space_slug === move.space && row.path === move.path) continue;
    const rev = Number(row.rev) + 1;
    await db.query(`UPDATE page_content SET space_slug=$2,path=$3,rev=$4,${CONTENT_COMMIT} WHERE page_id=$1`, [move.pageId,move.space,move.path,rev]);
    await db.query('UPDATE pages_index SET space_slug=$2,path=$3 WHERE id=$1', [move.pageId,move.space,move.path]);
    await insertVersion(db, move.pageId, rev, row.body);
    noteContentCommit(move.pageId);
    noteSpaceChange(row.space_slug);
    noteSpaceChange(move.space);
  }
}

/** Moves the files under a moved page's folder, in the caller's authorization transaction. */
export async function moveTreeFiles(fromSpace: string, toSpace: string, from: string, to: string): Promise<void> {
  if (fromSpace === toSpace && from === to) return;
  const db = transactionDb();

  const rows = await db.query<{ path: string }>(
    `SELECT path FROM space_files WHERE space_slug=$1 AND NOT deleted AND starts_with(path,$2) FOR UPDATE`, [fromSpace, `${from}/`]);

  for (const row of rows.rows) {
    const target = to + row.path.slice(from.length);
    const occupied = await db.query('SELECT 1 FROM space_files WHERE space_slug=$1 AND path=$2', [toSpace,target]);

    if (occupied.rowCount) throw conflict('a file already exists at the destination');
    await db.query('UPDATE space_files SET space_slug=$3,path=$4 WHERE space_slug=$1 AND path=$2', [fromSpace,row.path,toSpace,target]);
  }

  if (rows.rows.length) {
    noteSpaceChange(fromSpace);
    noteSpaceChange(toSpace);
  }
}
