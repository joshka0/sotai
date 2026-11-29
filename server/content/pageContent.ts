import type { PageIndexEntry } from '../storage.js';
import { saveActorId } from '../tasks/saveActor.js';
/**
 * The content store (ADR 0007, layer 1): the body of every text page lives in
 * `page_content`, and every write of it commits Postgres before anything else.
 * One row holds the body, the Yjs snapshot (`ydoc`) and the revision `rev`, so
 * one row lock covers rules 1 to 3. This module owns the one statement order a
 * body write follows — the protocol in `tla/page-write-order/PROTOCOL.md`,
 * rules 1 to 6 and 13 — and the plain row read.
 *
 * A body write is one transaction: lock the row (`SELECT ... FOR UPDATE`), read
 * the body, `rev`, the trash flag and the Yjs snapshot from the locked row,
 * build the new body, update `page_content` (body, `ydoc`, `rev = rev + 1`),
 * insert an explicit `page_versions` row, then COMMIT. Only after the commit
 * does the room receive the snapshot and, for a collab flush, the version
 * deadline restart (rule 7).
 *
 * Called from inside an `authorizationTransaction` (a structural write: create,
 * move, rename, delete, restore), the caller passes that transaction's client,
 * so the content, its version and the authorization event commit together
 * (rule 15). The lock order is the authz tail first, then the row (rule 12): a
 * body write that opens its own transaction locks only its own row.
 *
 * Every write that bumps `rev` also stamps `updated_at` (never backwards) and
 * resets the index retry state (ADR 0025 R1, R4): the page is then dirty and
 * due. The owner of the commit indexes it after the commit (indexPage.ts).
 */
import type { PoolClient } from 'pg';
import { afterCommit, noteContentCommit, transactionClient } from '../authorization/store.js';
import { queryOne, withTransaction, type Db } from '../db/pool.js';
import { indexAfterCommit, scheduleIndex } from '../indexV2/indexPage.js';
import * as versions from './versions.js';
import { notFound } from '../errors.js';
import { mergeLiveSnapshot, publishSnapshot } from './liveSnapshot.js';
import { announceAssigned, recordAssignments } from '../tasks/assignments.js';

/** The text kinds of ADR 0007: a page whose whole file text lives in `page_content`. */
export const TEXT_KINDS = ['doc', 'board', 'table', 'form', 'base'] as const;

export type TextKind = (typeof TEXT_KINDS)[number];

export interface PageContentRow {
  pageId: string;
  space: string;
  /** Logical path relative to the space root. */
  path: string;
  body: string;
  rev: number;
  deleted: boolean;
  /** The trash location after a delete, else null. */
  trashPath: string | null;
  /** The committed Yjs snapshot of a room kind (doc, table, board), else null. */
  ydoc: Uint8Array | null;
  /** The snapshot holds room edits the body lacks (shutdown stored a room it could not save): the next room seeding saves it. */
  ydocAhead: boolean;
  properties: string;
}

interface ContentRowShape {
  page_id: string;
  space_slug: string;
  path: string;
  body: string;
  rev: string | number;
  deleted: boolean;
  trash_path: string | null;
  ydoc: Buffer | null;
  ydoc_ahead: boolean;
  properties: string;
}

function toRow(row: ContentRowShape): PageContentRow {
  return {
    pageId: row.page_id,
    space: row.space_slug,
    path: row.path,
    body: row.body,
    rev: Number(row.rev),
    deleted: row.deleted,
    trashPath: row.trash_path,
    ydoc: row.ydoc ? new Uint8Array(row.ydoc) : null,
    ydocAhead: row.ydoc_ahead,
    properties: row.properties,
  };
}

const SELECT_ROW = 'SELECT page_id, space_slug, path, body, rev, deleted, trash_path, ydoc, ydoc_ahead, properties FROM page_content';

/** Read committed content without a row lock. */
export async function readPageContentRow(pageId: string): Promise<PageContentRow | undefined> {
  const row = await queryOne<ContentRowShape>(`${SELECT_ROW} WHERE page_id = $1`, [pageId]);

  return row ? toRow(row) : undefined;
}

/**
 * The columns a content commit sets beside its new `rev` (ADR 0025 R1, runtime
 * contract transition 1): the content modification time, never backwards, and
 * a fresh retry state, due at once.
 */
export const CONTENT_COMMIT = `updated_at = GREATEST(updated_at, clock_timestamp()), index_attempts = 0, index_retry_at = now()`;

/** Where a content write runs: its own transaction, or the open authorization transaction's client (R6). */
export type WriteScope = 'own' | Db;

/**
 * The scope of a helper that runs both on its own and inside an authorization transaction (a table patch, which a
 * form submission makes inside one; the self-heal of a form's table path): that transaction's client, else its own.
 */
export function callerWriteScope(): WriteScope {
  return transactionClient() ?? 'own';
}


export interface PageContentWrite {
  properties?: string;
  /** The new whole-file text, frontmatter included (rule 19). */
  body: string;
  /** New Yjs snapshot built with this body (it clears `ydocAhead`), or undefined to keep the locked one (a kind without a room). */
  ydoc?: Uint8Array;
  /** Insert an explicit `page_versions` row for the new rev (rule 6). */
  version?: boolean;
  /** Nothing changed: write nothing and commit nothing (a room closing on an unedited page). */
  skip?: boolean;
}

export type PageContentWriteResult =
  | { status: 'committed'; row: PageContentRow }
  | { status: 'unchanged' }
  | { status: 'deleted' }
  | { status: 'missing' };

export interface WritePageContentOptions {
  /** A committed collab flush restarts the page's version deadline (rule 7). */
  collabFlush?: boolean;
  /** After its own COMMIT: wait for the page's index (REST, MCP) or only start it (a room save). Default: a collab flush schedules, any other write waits. */
  index?: 'wait' | 'schedule';
}

/**
 * One body write under the row lock. `apply` gets the locked row and the
 * transaction's client — every read it makes goes through that client — and
 * returns the new body and, for a room kind, the Yjs snapshot merged into the
 * locked `ydoc` (rule 2; the live room is the caller's business, rule 13). A
 * page whose trash flag is set writes nothing (rule 4): the caller answers 404.
 *
 * `scope` 'own' opens the transaction and, after COMMIT, indexes the page: a
 * collab flush schedules it, any other write waits for it. Given the
 * authorization transaction's client, the write joins it; that transaction
 * publishes after its COMMIT and indexes once its queue is released (R6).
 */
export async function writePageContent(
  scope: WriteScope,
  pageId: string,
  apply: (current: PageContentRow, db: Db) => PageContentWrite | Promise<PageContentWrite>,
  options: WritePageContentOptions = {},
): Promise<PageContentWriteResult> {
  let assigned: string[] = [];

  const write = async (client: Db) => {
    const locked = await client.query<ContentRowShape>(`${SELECT_ROW} WHERE page_id = $1 FOR UPDATE`, [pageId]);
    const shape = locked.rows[0];

    if (!shape) {
      if (!options.collabFlush) throw notFound('page');

      return { status: 'missing' } as const;
    }

    const current = toRow(shape);

    if (current.deleted) {
      if (!options.collabFlush) throw notFound('page');

      return { status: 'deleted' } as const;
    }

    const working = options.collabFlush ? current : { ...current, ydoc: mergeLiveSnapshot(pageId, current.ydoc) };
    const next = await apply(working, client);

    if (next.skip) return { status: 'unchanged' } as const;
    const rev = current.rev + 1;
    const ydoc = next.ydoc ?? current.ydoc;
    const properties = next.properties ?? current.properties;
    // A body stored with its own snapshot holds everything that snapshot holds: the room edits are saved.
    const ydocAhead = next.ydoc === undefined && current.ydocAhead;
    await client.query(
      `UPDATE page_content SET body = $2, ydoc = $3, rev = $4, properties = $5, ydoc_ahead = $6, ${CONTENT_COMMIT} WHERE page_id = $1`,
      [pageId, next.body, ydoc, rev, properties, ydocAhead],
    );

    if (next.version) await insertVersion(client, pageId, rev, next.body);
    // Task assignments (ADR 0018): the notices commit with the body that adds the assignee.
    assigned = await recordAssignments(client, { pageId, before: current.body, after: next.body });

    return { status: 'committed', row: { ...current, body: next.body, rev, ydoc, ydocAhead, properties } } as const;
  };

  const result = scope === 'own' ? await withTransaction(write) : await write(scope);
  const committedAt = Date.now();

  if (result.status !== 'committed') return result;

  const after = (): void => {
    if (result.row.ydoc) publishSnapshot(pageId, result.row.ydoc);

    if (options.collabFlush) versions.noteCommittedFlush(pageId, result.row.rev);
    announceAssigned(assigned);
  };

  if (scope !== 'own') {
    // Inside the authz transaction the COMMIT has not happened yet; its
    // afterCommit publishes the room snapshot once the content is durable.
    afterCommit(after);
    noteContentCommit(pageId);

    return result;
  }

  after();

  if ((options.index ?? (options.collabFlush ? 'schedule' : 'wait')) === 'schedule') {
    scheduleIndex(pageId, committedAt);

    return result;
  }

  await indexAfterCommit(pageId, committedAt);

  return result;
}

/**
 * Sets the trash flag (rule 18): the body and the snapshot stay on the row, the
 * page leaves the tree, and `trash_path` identifies its saved path. The rev
 * grows by one and the delete gets an explicit version (rules 3, 6).
 */
export async function markPageDeleted(db: Db, pageId: string, trashPath: string): Promise<boolean> {
  const locked = await db.query<{ rev: string | number; body: string; deleted: boolean }>(
    'SELECT rev, body, deleted FROM page_content WHERE page_id = $1 FOR UPDATE',
    [pageId],
  );

  const row = locked.rows[0];

  if (!row || row.deleted) return false;
  const rev = Number(row.rev) + 1;
  await db.query(`UPDATE page_content SET deleted = true, trash_path = $2, rev = $3, ${CONTENT_COMMIT} WHERE page_id = $1`, [pageId, trashPath, rev]);
  await insertVersion(db, pageId, rev, row.body);

  return true;
}

/** The explicit `page_versions` insert (rule 6), in the caller's transaction. */
export async function insertVersion(client: Pick<PoolClient, 'query'>, pageId: string, rev: number, body: string): Promise<void> {
  await client.query(
    `INSERT INTO page_versions (page_id, rev, body, blob_sha256, path, properties, author_id, artifact_sha256) SELECT $1, $2, $3, blob_sha256, path, properties, $4, artifact_sha256 FROM page_content WHERE page_id = $1 ON CONFLICT (page_id, rev) DO NOTHING`,
    [pageId, rev, body, saveActorId() ?? null],
  );
}

/** Create a new content row and its initial explicit version, in the caller's authorization transaction. It is dirty until indexed. */
export async function createContentRow(db: Db, pageId: string, space: string, path: string, body: string, ydoc?: Uint8Array): Promise<void> {
  await db.query(`INSERT INTO page_content (page_id, space_slug, path, body, rev, ydoc)
    VALUES ($1,$2,$3,$4,1,$5)`, [pageId, space, path, body, ydoc ?? null]);
  await insertVersion(db, pageId, 1, body);
  noteContentCommit(pageId);
}

/** Deletes a page's content row (the trash row a restore replaced). */
export async function deleteContentRow(db: Db, pageId: string): Promise<void> {
  await db.query('DELETE FROM page_content WHERE page_id = $1', [pageId]);
}

/**
 * A restore from trash (rule 18): the trashed row's whole-file body and Yjs
 * snapshot become the body and snapshot of a fresh page id, in the caller's
 * authorization transaction. The new `pages_index` row gets the identity, the
 * authoritative fields (order and icon of a base, PDF or Office page, `is_index`,
 * a PDF or Office page's `file_mtime`) and a placeholder title; the index
 * writer derives the rest after the commit (ADR 0025 R1).
 */
export async function restoreContentRow(db: Db, input: {
  pageId: string;
  space: string;
  path: string;
  title: string;
  kind: string;
  body: string;
  ydoc: Uint8Array | null;
  /** The trashed row's `ydoc_ahead`: the snapshot is copied unchanged, so are its unsaved room edits. */
  ydocAhead: boolean;
  /** The trashed row's rev + 1: a restore is the next commit of that content. */
  rev: number;
  blobSha256?: string | null;
  artifactSha256?: string | null;
  properties?: string;
  metadata?: PageIndexEntry;
}): Promise<void> {
  await db.query(
    `INSERT INTO page_content (page_id, space_slug, path, body, rev, deleted, ydoc, ydoc_ahead, blob_sha256, properties, artifact_sha256) VALUES ($1, $2, $3, $4, $5, false, $6, $7, $8, $9, $10)`,
    [input.pageId, input.space, input.path, input.body, input.rev, input.ydoc, input.ydocAhead, input.blobSha256 ?? null, input.properties ?? '', input.artifactSha256 ?? null],
  );
  await insertVersion(db, input.pageId, input.rev, input.body);
  const m = input.metadata;
  const ownsPresentation = input.kind === 'base' || input.kind === 'pdf' || input.kind === 'office' || input.kind === 'artifact';
  await db.query(
    `INSERT INTO pages_index (id, space_slug, path, kind, title, is_index, sort_order, icon, file_mtime)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $9::text IS NULL THEN NULL ELSE now() END)`,
    [input.pageId, input.space, input.path, input.kind, input.title, m?.isIndex ?? false,
      ownsPresentation ? (m?.explicitOrder ?? null) : null, ownsPresentation ? (m?.icon ?? null) : null, input.blobSha256 ?? input.artifactSha256 ?? null],
  );
  noteContentCommit(input.pageId);
}
