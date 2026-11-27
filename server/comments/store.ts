/**
 * All the SQL of page comments (ADR 0017). Every function takes the client of
 * the caller's transaction: `query()` would not join a plain `withTransaction`,
 * and a thread must stay locked from the check to the write. A read through the
 * pool from inside that transaction needs a second connection while the first is
 * held: ten such requests at once would wait for each other for good.
 */
import type { PoolClient } from 'pg';
import { rowToUser, type UserRow } from '../auth/userRecord.js';
import type { CommentAnchor, CommentPerson, CommentThread, PageComment, RelativePositionJson, User } from '../../shared/contracts.js';

export type Db = Pick<PoolClient, 'query'>;

/** Who is asking, and what they may do on this page. Decides `canEdit` and `canDelete`. */
export interface Viewer {
  userId: string;
  /** The comment right on the page, and a write scope for a token. */
  mayComment: boolean;
  /** The administrator right on the page. */
  isAdmin: boolean;
}

interface ThreadRow {
  id: string;
  page_id: string;
  /** All three are null for a page-level thread, or none is (a table constraint). */
  anchor_start: RelativePositionJson | null;
  anchor_end: RelativePositionJson | null;
  quote: string | null;
  created_at: Date;
  resolved_at: Date | null;
  resolved_by: string | null;
  resolver_name: string | null;
  resolver_username: string | null;
}

interface CommentRow {
  id: string;
  thread_id: string;
  author_id: string;
  author_name: string;
  author_username: string | null;
  body: string;
  created_at: Date;
  edited_at: Date | null;
  deleted: boolean;
}

const THREAD_SELECT = `SELECT t.id, t.page_id, t.anchor_start, t.anchor_end, t.quote, t.created_at, t.resolved_at, t.resolved_by,
       r.name AS resolver_name, r.username AS resolver_username
  FROM page_comment_threads t
  LEFT JOIN users r ON r.id = t.resolved_by`;

const COMMENT_SELECT = `SELECT c.id, c.thread_id, c.author_id, u.name AS author_name, u.username AS author_username,
       c.body, c.created_at, c.edited_at, c.deleted
  FROM page_comments c
  JOIN users u ON u.id = c.author_id`;

function toComment(row: CommentRow, viewer: Viewer): PageComment {
  const own = row.author_id === viewer.userId;

  return {
    id: row.id,
    author: { id: row.author_id, name: row.author_name, username: row.author_username },
    body: row.deleted ? '' : row.body,
    createdAt: row.created_at.toISOString(),
    editedAt: row.edited_at ? row.edited_at.toISOString() : null,
    deleted: row.deleted,
    canEdit: !row.deleted && viewer.mayComment && own,
    canDelete: !row.deleted && viewer.mayComment && (own || viewer.isAdmin),
  };
}

function toThread(row: ThreadRow, comments: CommentRow[], viewer: Viewer): CommentThread {
  const resolvedBy: CommentPerson | null = row.resolved_by
    ? { id: row.resolved_by, name: row.resolver_name ?? '', username: row.resolver_username }
    : null;

  const target =
    row.anchor_start && row.anchor_end && row.quote !== null
      ? { anchor: { start: row.anchor_start, end: row.anchor_end }, quote: row.quote }
      : { anchor: null, quote: null };

  return {
    id: row.id,
    ...target,
    createdAt: row.created_at.toISOString(),
    resolvedAt: row.resolved_at ? row.resolved_at.toISOString() : null,
    resolvedBy,
    comments: comments.map((comment) => toComment(comment, viewer)),
  };
}

/** The live threads of a page, oldest first, each with its comments in the order they were written. */
export async function listThreads(db: Db, pageId: string, viewer: Viewer): Promise<CommentThread[]> {
  const threads = (await db.query<ThreadRow>(`${THREAD_SELECT} WHERE t.page_id = $1 AND t.deleted_at IS NULL ORDER BY t.created_at, t.id`, [pageId])).rows;

  if (threads.length === 0) return [];
  const comments = (await db.query<CommentRow>(`${COMMENT_SELECT} WHERE c.thread_id = ANY($1::uuid[]) ORDER BY c.seq`, [threads.map((t) => t.id)])).rows;
  const byThread = new Map<string, CommentRow[]>();

  for (const comment of comments) byThread.set(comment.thread_id, [...(byThread.get(comment.thread_id) ?? []), comment]);

  return threads.map((thread) => toThread(thread, byThread.get(thread.id) ?? [], viewer));
}

/** One live thread of THIS page, or undefined. Locks the row when `lock` is set, so a reply cannot race a delete. */
export async function getThread(db: Db, pageId: string, threadId: string, viewer: Viewer, lock = false): Promise<CommentThread | undefined> {
  const row = (
    await db.query<ThreadRow>(
      `${THREAD_SELECT} WHERE t.id = $1 AND t.page_id = $2 AND t.deleted_at IS NULL${lock ? ' FOR UPDATE OF t' : ''}`,
      [threadId, pageId],
    )
  ).rows[0];

  if (!row) return undefined;
  const comments = (await db.query<CommentRow>(`${COMMENT_SELECT} WHERE c.thread_id = $1 ORDER BY c.seq`, [threadId])).rows;

  return toThread(row, comments, viewer);
}

export async function insertThread(
  db: Db,
  input: { pageId: string; anchor?: CommentAnchor; quote?: string; createdBy: string },
): Promise<string> {
  const row = (
    await db.query<{ id: string }>(
      `INSERT INTO page_comment_threads (page_id, anchor_start, anchor_end, quote, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [
        input.pageId,
        input.anchor ? JSON.stringify(input.anchor.start) : null,
        input.anchor ? JSON.stringify(input.anchor.end) : null,
        input.quote ?? null,
        input.createdBy,
      ],
    )
  ).rows[0];

  return row.id;
}

export async function insertComment(db: Db, threadId: string, authorId: string, body: string): Promise<string> {
  const row = (
    await db.query<{ id: string }>('INSERT INTO page_comments (thread_id, author_id, body) VALUES ($1, $2, $3) RETURNING id', [threadId, authorId, body])
  ).rows[0];

  return row.id;
}

/** A comment of this thread that is not deleted, locked for the write that follows. */
export async function lockLiveComment(db: Db, threadId: string, commentId: string): Promise<{ id: string; authorId: string; body: string } | undefined> {
  const row = (
    await db.query<{ id: string; author_id: string; body: string }>(
      'SELECT id, author_id, body FROM page_comments WHERE id = $1 AND thread_id = $2 AND NOT deleted FOR UPDATE',
      [commentId, threadId],
    )
  ).rows[0];

  return row ? { id: row.id, authorId: row.author_id, body: row.body } : undefined;
}

export async function updateCommentBody(db: Db, commentId: string, body: string): Promise<void> {
  await db.query('UPDATE page_comments SET body = $2, edited_at = now() WHERE id = $1', [commentId, body]);
}

/**
 * Locks the page's content row, which must be live (not in the trash). A write that
 * passed the page right a moment ago stops here when the page was trashed, restored
 * under a new id or purged since: trash and purge wait for this lock, and the thread
 * foreign key references this row (migration 060).
 */
export async function lockLivePage(db: Db, pageId: string): Promise<boolean> {
  return (await db.query('SELECT 1 FROM page_content WHERE page_id = $1 AND NOT deleted FOR SHARE', [pageId])).rowCount === 1;
}

export async function liveCommentCount(db: Db, threadId: string): Promise<number> {
  return Number((await db.query<{ n: string }>('SELECT count(*)::text AS n FROM page_comments WHERE thread_id = $1 AND NOT deleted', [threadId])).rows[0].n);
}

/** The first comment of a thread. */
export async function firstCommentId(db: Db, threadId: string): Promise<string | undefined> {
  return (await db.query<{ id: string }>('SELECT id FROM page_comments WHERE thread_id = $1 ORDER BY seq LIMIT 1', [threadId])).rows[0]?.id;
}

/** The text of a deleted comment is erased, not only hidden. */
export async function deleteComment(db: Db, commentId: string): Promise<void> {
  await db.query("UPDATE page_comments SET deleted = true, body = '' WHERE id = $1", [commentId]);
}

export async function deleteThread(db: Db, threadId: string): Promise<void> {
  await db.query('UPDATE page_comment_threads SET deleted_at = now() WHERE id = $1', [threadId]);
  await db.query("UPDATE page_comments SET deleted = true, body = '' WHERE thread_id = $1 AND NOT deleted", [threadId]);
}

export async function setResolved(db: Db, threadId: string, resolvedBy: string | null): Promise<void> {
  await db.query('UPDATE page_comment_threads SET resolved_at = CASE WHEN $2::uuid IS NULL THEN NULL ELSE now() END, resolved_by = $2 WHERE id = $1', [threadId, resolvedBy]);
}

/**
 * The people who wrote a comment in the thread, except `exceptComment`: the earlier
 * participants a reply notifies. A deleted comment keeps its author, so someone who
 * deleted their reply still took part in the thread.
 */
export async function participantIds(db: Db, threadId: string, exceptComment: string): Promise<string[]> {
  const rows = (
    await db.query<{ author_id: string }>('SELECT DISTINCT author_id FROM page_comments WHERE thread_id = $1 AND id <> $2', [threadId, exceptComment])
  ).rows;

  return rows.map((row) => row.author_id);
}

/** The users with these ids, or that own one of these handles (lower case), read on the transaction's client. */
export async function usersByIdsOrHandles(db: Db, ids: string[], handles: string[]): Promise<{ mentioned: User[]; others: User[] }> {
  const rows = (
    await db.query<UserRow>('SELECT * FROM users WHERE id = ANY($1::uuid[]) OR username = ANY($2::text[])', [ids, handles])
  ).rows;

  const named = new Set(handles);
  const mentioned = rows.filter((row) => row.username !== null && named.has(row.username)).map(rowToUser);
  const mentionedIds = new Set(mentioned.map((user) => user.id));

  return { mentioned, others: rows.map(rowToUser).filter((user) => !mentionedIds.has(user.id)) };
}
