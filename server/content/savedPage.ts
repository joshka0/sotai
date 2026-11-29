/**
 * The answer of a save: the page as its index row shows it, and `indexPending` when that index does not show the
 * committed content yet (ADR 0025). One statement reads both, after the save's own index ran or gave up: a save
 * whose index did not finish in time, or that a later write overtook, answers `indexPending: true`.
 *
 * The read has its own deadline (RESPONSE_READ_MS) on the index executor, so a database that stops answering after
 * the commit cannot hold the response: the save then answers success from the metadata it already holds, with
 * `indexPending: true`. Inside an open authorization transaction the read joins it; the outer operation answers
 * after its own commit.
 */
import { DatabaseError } from 'pg';
import type { PageMeta, SavedPageMeta } from '../../shared/contracts.js';
import { activeTransactionClient, queryOne } from '../db/pool.js';
import { RunEndedWriteError } from '../db/runWrites.js';
import { HttpError, notFound } from '../errors.js';
import { INDEX_BEHIND_SQL } from '../indexV2/dirty.js';
import { DeadlineError, withIndexRun } from '../indexV2/indexRun.js';
import { rowToEntry, toPageMeta, type PagesIndexRow } from '../storage.js';

const RESPONSE_READ_MS = 1_000;

/** SQLSTATEs of a backend that went away or was stopped: connection exception (08*), admin shutdown, crash shutdown, cannot connect now, query cancel. */
const UNAVAILABLE_STATE = /^(08...|57P01|57P02|57P03|57014)$/;

/**
 * The read could not finish: its deadline passed, shutdown began, its run ended, the backend was terminated or the
 * statement cancelled, or the driver lost the connection (an error that Postgres did not send). A DatabaseError of any
 * other SQLSTATE is a fault in the statement and is thrown.
 */
function unanswered(err: unknown): boolean {
  if (err instanceof DeadlineError || err instanceof RunEndedWriteError) return true;

  if (err instanceof DatabaseError) return UNAVAILABLE_STATE.test(err.code ?? '');

  return err instanceof Error;
}

async function readRow<T extends object>(text: string, params: unknown[]): Promise<T | undefined> {
  if (activeTransactionClient()) return queryOne<T>(text, params);

  return withIndexRun(Date.now() + RESPONSE_READ_MS, (run) => run.transaction('READ ONLY', async (db) => (await db.query<T>(text, params)).rows[0], true));
}

/** The saved page and its index state. `held` (metadata the caller already has) answers when the read cannot finish. */
export async function savedMeta(id: string, held: PageMeta): Promise<SavedPageMeta> {
  let row: (PagesIndexRow & { index_behind: boolean | null }) | undefined;

  try {
    row = await readRow(`SELECT p.*, ${INDEX_BEHIND_SQL} AS index_behind FROM pages_index p LEFT JOIN page_content c ON c.page_id = p.id WHERE p.id = $1`, [id]);
  } catch (err) {
    if (unanswered(err)) return { ...held, indexPending: true };
    throw err;
  }

  if (!row) throw notFound('page');
  const meta = toPageMeta(rowToEntry(row));

  return row.index_behind ? { ...meta, indexPending: true } : meta;
}

/** A create's answer, a replay's too. A replay of a create whose page was deleted since answers the create as recorded. */
export async function createdMeta(meta: PageMeta, repeated: boolean): Promise<SavedPageMeta> {
  try {
    return await savedMeta(meta.id, meta);
  } catch (error) {
    if (repeated && error instanceof HttpError && error.status === 404) return meta;
    throw error;
  }
}

/** True when the page's index does not show its committed content, or when that cannot be read in time. */
export async function indexBehind(id: string): Promise<boolean> {
  try {
    const row = await readRow<{ behind: boolean }>(`SELECT ${INDEX_BEHIND_SQL} AS behind FROM page_content c WHERE c.page_id = $1`, [id]);

    return row?.behind === true;
  } catch (err) {
    if (unanswered(err)) return true;
    throw err;
  }
}
