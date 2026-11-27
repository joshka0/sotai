/**
 * The one writer of a page's derived index (ADR 0025 R1, R3, R5): a
 * compare-and-set against the committed revision.
 *
 * One attempt reads the committed content row with no lock and derives the
 * index with no transaction open (derive.ts). Then, in one transaction on one
 * connection: lock the content row FOR UPDATE and end the attempt when its rev
 * moved; stop when the page is not dirty; lock the own `pages_index` row FOR NO
 * KEY UPDATE; read the space generations, then resolve the own links; lock the
 * live link targets FOR KEY SHARE NOWAIT (a locked one rolls the whole
 * transaction back); replace the own rows, write every derived column, copy
 * `updated_at` from the content row and set `indexed_rev = rev`; commit.
 *
 * Every statement goes through the run's executor (indexRun.ts): one deadline,
 * at most 3 attempts. A run that ends without a commit leaves the page dirty:
 * the sweeper (sweeper.ts) indexes it later.
 */
import type { PageKind } from '../../shared/contracts.js';
import type { Db } from '../db/pool.js';
import { RunEndedWriteError } from '../db/runWrites.js';
import { capForTsvector } from './searchText.js';
import { derive, IndexParseError, type Derived } from './derive.js';
import { STALE_LINK_SQL } from './dirty.js';
import { DeadlineError, FOREGROUND_RUN_MS, withIndexRun, type IndexRun } from './indexRun.js';
import { writePageRows } from './pageMeta.js';
import { linkSpaces, readGenerations, resolveOwnLinks } from './store.js';
import { wakeSweeper } from './sweeper.js';

export const MAX_ATTEMPTS = 3;

/** How a run ended: committed, nothing to do, page gone, or no commit (the page stays dirty). */
export type IndexOutcome =
  | { status: 'indexed' | 'clean' | 'gone' }
  | { status: 'pending'; parseFailure: boolean; error?: unknown };

type Attempt = 'indexed' | 'clean' | 'gone' | 'retry';

interface Committed {
  body: string;
  properties: string;
  rev: number;
  space: string;
  path: string;
  kind: PageKind;
}

/** Step 1: the committed row, read with no row lock in a short read-only transaction. */
async function readCommitted(db: Db, pageId: string): Promise<Committed | undefined> {
  const { rows } = await db.query<{ body: string; properties: string; rev: string; space_slug: string; path: string; kind: PageKind; deleted: boolean }>(
    `SELECT c.body, c.properties, c.rev, c.space_slug, c.path, p.kind, c.deleted
       FROM page_content c JOIN pages_index p ON p.id = c.page_id WHERE c.page_id = $1`,
    [pageId],
  );

  const row = rows[0];

  if (!row || row.deleted) return undefined;

  return { body: row.body, properties: row.properties, rev: Number(row.rev), space: row.space_slug, path: row.path, kind: row.kind };
}

async function attempt(run: IndexRun, pageId: string): Promise<Attempt> {
  const read = await run.transaction('READ ONLY', (db) => readCommitted(db, pageId), true);

  if (!read) return 'gone';
  const derived = await derive({ kind: read.kind, relPath: read.path, body: read.body, properties: read.properties }, run);
  await run.connect();

  try {
    await run.begin();
    const outcome = await writeIndex(run.db, pageId, read, derived);

    if (outcome === 'indexed') await run.commit();

    return outcome;
  } finally {
    await run.rollback();
  }
}

/** Steps 2.1 to 2.6 of R1 inside the open transaction. Anything but 'indexed' rolls back. */
async function writeIndex(db: Db, pageId: string, read: Committed, derived: Derived): Promise<Attempt> {
  const locked = await db.query<{ rev: string; deleted: boolean; indexed_rev: string; index_failed_rev: string | null; updated_at: Date; blob_sha256: string | null; artifact_sha256: string | null; stale: boolean }>(
    `SELECT c.rev, c.deleted, c.indexed_rev, c.index_failed_rev, c.updated_at, c.blob_sha256, c.artifact_sha256, ${STALE_LINK_SQL} AS stale
       FROM page_content c WHERE c.page_id = $1 FOR UPDATE OF c`,
    [pageId],
  );

  const row = locked.rows[0];

  if (!row || row.deleted) return 'gone';
  const rev = Number(row.rev);

  if (rev !== read.rev) return 'retry';
  const failed = row.index_failed_rev !== null && Number(row.index_failed_rev) === rev;

  if (failed || (Number(row.indexed_rev) >= rev && !row.stale)) return 'clean';

  const own = await db.query<{ space_slug: string; path: string; kind: PageKind }>('SELECT space_slug, path, kind FROM pages_index WHERE id = $1 FOR NO KEY UPDATE', [pageId]);
  const page = own.rows[0];

  if (!page) return 'gone';

  if (page.space_slug !== read.space || page.path !== read.path || page.kind !== read.kind) return 'retry';

  const gens = await readGenerations(db, linkSpaces(derived.meta.links, read.space));
  const links = await resolveOwnLinks(db, read.space, read.path, derived.meta.links, gens);
  const targets = [...new Set(links.flatMap((l) => (l.targetPageId ? [l.targetPageId] : [])))].sort();

  if (targets.length > 0) {
    // A target that a rename or a delete holds fails the statement (lock_not_available): the run retries (R5).
    const held = await db.query('SELECT id FROM pages_index WHERE id = ANY($1::text[]) ORDER BY id FOR KEY SHARE NOWAIT', [targets]);

    if (held.rows.length !== targets.length) return 'retry';
  }

  let plainText = derived.plainText;
  let fileSize: number | null = null;

  if ((read.kind === 'pdf' || read.kind === 'office') && row.blob_sha256) {
    const blob = await db.query<{ size: string; ocr: string | null }>(
      `SELECT a.size, o.text AS ocr FROM assets a
         LEFT JOIN page_ocr o ON o.page_id = $1 AND o.blob_sha256 = a.sha256 AND o.status = 'done'
        WHERE a.sha256 = $2`,
      [pageId, row.blob_sha256],
    );

    fileSize = blob.rows[0] ? Number(blob.rows[0].size) : null;

    if (read.kind === 'pdf') plainText = blob.rows[0]?.ocr ?? null;
  }

  if (read.kind === 'artifact' && row.artifact_sha256) {
    const blob = await db.query<{ size: number }>('SELECT size FROM html_artifact_blobs WHERE sha256=$1', [row.artifact_sha256]);
    fileSize = blob.rows[0]?.size ?? null;
  }

  await writePageRows(db, pageId, derived.meta, links, derived.frontmatter);
  const p = derived.presentation;
  await db.query(
    `UPDATE pages_index SET
       title = $2, plain_text = $3, updated_at = $4,
       tsv = setweight(to_tsvector('simple', unaccent($2)), 'A') || setweight(to_tsvector('simple', unaccent(coalesce($5, ''))), 'B'),
       sort_order = CASE WHEN $6 THEN $7 ELSE sort_order END,
       status = CASE WHEN $6 THEN $8 ELSE status END,
       icon = CASE WHEN $6 THEN $9 ELSE icon END,
       cover = CASE WHEN $6 THEN $10 ELSE cover END,
       file_size = COALESCE($11, file_size)
     WHERE id = $1`,
    [pageId, derived.title, plainText, row.updated_at, plainText === null ? null : capForTsvector(plainText), p !== undefined, p?.order ?? null, p?.status ?? null, p?.icon ?? null, p?.cover ?? null, fileSize],
  );
  await db.query('UPDATE page_content SET indexed_rev = rev, index_attempts = 0, index_retry_at = now() WHERE page_id = $1', [pageId]);

  return 'indexed';
}

function sqlState(err: unknown): string | undefined {
  return typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
}

/** Indexes `pageId` within `run`: at most MAX_ATTEMPTS attempts, none after the deadline. */
export async function indexPage(pageId: string, run: IndexRun): Promise<IndexOutcome> {
  let last: unknown;

  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    try {
      const outcome = await attempt(run, pageId);

      if (outcome !== 'retry') return { status: outcome };
    } catch (err) {
      if (err instanceof IndexParseError) return { status: 'pending', parseFailure: true, error: err };

      if (err instanceof DeadlineError) return { status: 'pending', parseFailure: false, error: err };

      // lock_not_available: a NOWAIT target or a lock_timeout. The next attempt runs only while time remains.
      if (sqlState(err) !== '55P03') return { status: 'pending', parseFailure: false, error: err };
      last = err;
    }
  }

  return { status: 'pending', parseFailure: false, error: last };
}

function logPending(pageId: string, outcome: IndexOutcome): void {
  if (outcome.status !== 'pending') return;
  const err = outcome.error;

  if (err === undefined || err instanceof DeadlineError || err instanceof RunEndedWriteError || sqlState(err) === '55P03' || sqlState(err) === '57014') return;
  // eslint-disable-next-line no-console
  console.error(`[index] index of page ${pageId} did not commit; the sweeper retries it:`, err);
}

/**
 * Runs the index of pages whose content committed at `committedAt` (ms since the epoch), one after the other, within
 * one foreground deadline. A page left dirty wakes the sweeper.
 */
async function indexForeground(pageIds: readonly string[], committedAt: number): Promise<void> {
  const deadline = committedAt + FOREGROUND_RUN_MS;
  let pending = false;

  for (const id of pageIds) {
    const outcome = await withIndexRun(deadline, (run) => indexPage(id, run)).catch((err: unknown): IndexOutcome => ({ status: 'pending', parseFailure: false, error: err }));
    logPending(id, outcome);

    if (outcome.status === 'pending') pending = true;
  }

  if (pending) wakeSweeper();
}

/** A REST or MCP save: waits for the index of the committed page, or its deadline (the answer then reads `indexPending`). */
export async function indexAfterCommit(pageId: string, committedAt: number): Promise<void> {
  await indexForeground([pageId], committedAt);
}

/** A collab flush: starts the index of the committed page and does not wait for it. */
export function scheduleIndex(pageId: string, committedAt: number): void {
  void indexForeground([pageId], committedAt);
}

/** The pages an authorization transaction committed, after its queue and client are released (R6). */
export async function indexCommittedPages(pageIds: readonly string[], committedAt: number): Promise<void> {
  await indexForeground(pageIds, committedAt);
}
