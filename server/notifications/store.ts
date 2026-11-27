import { withPersonalDataWrite } from '../auth/personalData.js';
import * as users from '../auth/store.js';
import { canAdministerSpace } from '../auth/session.js';
/**
 * Round 31 (notifications) — all the SQL of access requests and of the
 * notification feed. Routes (routes.ts) and delivery (dispatch.ts) do not
 * write queries themselves: this is the only place that knows about the
 * columns of access_requests/notifications, just as server/auth/store.ts
 * holds all the SQL of access.
 *
 * A feed row comes back already expanded into AccessRequestSummary
 * (shared/contracts.ts): the client needs the name of the space and of the
 * requester, and fetching them with separate requests per row is N+1 for nothing.
 */
import type { PoolClient } from 'pg';
import { query, queryOne } from '../db/pool.js';
import type { AccessRequestStatus, AccessRequestSummary, CommentNotice, NotificationItem, NotificationKind, SpaceRole, TaskNotice } from '../../shared/contracts.js';

/** How many feed rows are returned at a time: a feed is "what happened recently", not an archive. */
export const NOTIFICATION_LIMIT = 50;

export interface AccessRequestRow {
  id: string;
  space_slug: string;
  requester_user_id: string;
  status: AccessRequestStatus;
  granted_role: SpaceRole | null;
  decided_by_user_id: string | null;
  created_at: Date;
  decided_at: Date | null;
}

/**
 * One source of truth for the shape of a request: both the feed and the
 * route's answer show the same object, so the columns and joins are described
 * once, and the two queries below only add their own to them.
 */
const SUMMARY_COLUMNS = `ar.id,
         ar.space_slug,
         ar.status,
         ar.granted_role,
         ar.created_at,
         ar.decided_at,
         s.name       AS space_name,
         req.id       AS requester_id,
         req.name     AS requester_name,
         req.username AS requester_username,
         dec.id       AS decider_id,
         dec.name     AS decider_name,
         dec.username AS decider_username`;

const SUMMARY_JOINS = `JOIN spaces s ON s.slug = ar.space_slug
    JOIN users req ON req.id = ar.requester_user_id
    LEFT JOIN users dec ON dec.id = ar.decided_by_user_id`;

const SUMMARY_SELECT = `SELECT ${SUMMARY_COLUMNS}
    FROM access_requests ar
    ${SUMMARY_JOINS}`;

interface SummaryRow {
  id: string;
  space_slug: string;
  status: AccessRequestStatus;
  granted_role: SpaceRole | null;
  created_at: Date;
  decided_at: Date | null;
  space_name: string;
  requester_id: string;
  requester_name: string;
  requester_username: string | null;
  decider_id: string | null;
  decider_name: string | null;
  decider_username: string | null;
}

function toSummary(row: SummaryRow): AccessRequestSummary {
  return {
    id: row.id,
    space: row.space_slug,
    spaceName: row.space_name,
    requester: { id: row.requester_id, name: row.requester_name, username: row.requester_username },
    status: row.status,
    createdAt: row.created_at.toISOString(),
    decidedAt: row.decided_at ? row.decided_at.toISOString() : null,
    decidedBy: row.decider_id ? { id: row.decider_id, name: row.decider_name!, username: row.decider_username } : null,
    grantedRole: row.granted_role,
  };
}

export async function getAccessRequestSummary(id: string): Promise<AccessRequestSummary | undefined> {
  const row = await queryOne<SummaryRow>(`${SUMMARY_SELECT} WHERE ar.id = $1`, [id]);

  return row ? toSummary(row) : undefined;
}

export async function findAccessRequest(id: string): Promise<AccessRequestRow | undefined> {
  return queryOne<AccessRequestRow>('SELECT * FROM access_requests WHERE id = $1', [id]);
}

/** The live request of this person for this space — the one a repeated request returns. */
export async function findPendingAccessRequest(space: string, requesterId: string): Promise<AccessRequestRow | undefined> {
  return queryOne<AccessRequestRow>(
    "SELECT * FROM access_requests WHERE space_slug = $1 AND requester_user_id = $2 AND status = 'pending'",
    [space, requesterId],
  );
}

export async function createAccessRequest(space: string, requesterId: string): Promise<AccessRequestRow> {
  return withPersonalDataWrite(requesterId, async () => {
    const row = await queryOne<AccessRequestRow>(
      `INSERT INTO access_requests (space_slug, requester_user_id, status)
       VALUES ($1, $2, 'pending')
       RETURNING *`,
      [space, requesterId],
    );

    return row!;
  });
}

/**
 * The pending → approved/denied transition with the condition right in the
 * UPDATE: when two administrators press the button at once, the second gets
 * undefined and, higher up the stack, an honest 409 — not a silent overwrite
 * of somebody else's decision.
 */
export async function decideAccessRequest(
  id: string,
  status: Exclude<AccessRequestStatus, 'pending'>,
  grantedRole: SpaceRole | null,
  decidedByUserId: string,
): Promise<AccessRequestRow | undefined> {
  const owner = await queryOne<{ requester_user_id: string }>('SELECT requester_user_id FROM access_requests WHERE id=$1', [id]);

  if (!owner) return;

  return withPersonalDataWrite(owner.requester_user_id, async () => {
    return queryOne<AccessRequestRow>(
      `UPDATE access_requests
          SET status = $2, granted_role = $3, decided_by_user_id = $4, decided_at = now()
        WHERE id = $1 AND status = 'pending'
        RETURNING *`,
      [id, status, grantedRole, decidedByUserId],
    );
  });
}

/** Putting a request back to pending — the rollback when granting the role right after "approve" failed. */
export async function revertAccessRequestToPending(id: string): Promise<void> {
  const owner = await queryOne<{ requester_user_id: string }>('SELECT requester_user_id FROM access_requests WHERE id=$1', [id]);

  if (!owner) return;

  return withPersonalDataWrite(owner.requester_user_id, async () => {
    await query(
      `UPDATE access_requests
          SET status = 'pending', granted_role = NULL, decided_by_user_id = NULL, decided_at = NULL
        WHERE id = $1`,
      [id],
    );
  });
}

/**
 * Who a request goes to: the administrators of THIS space plus the instance
 * administrators — in one query and without duplicates (UNION removes them).
 * The requester is not on the list even when they are an instance admin:
 * asking yourself for access makes no sense. Disabled users are not on it
 * either — a feed nobody will open only hides the request from live administrators.
 */
export async function listAccessRequestRecipients(space: string, requesterId: string): Promise<string[]> {
  const recipients: string[] = [];

  for (const user of await users.listUsers()) {
    if (user.id !== requesterId && !user.disabled && await canAdministerSpace(user, space)) recipients.push(user.id);
  }

  return recipients;
}

/**
 * Those who already have a row about this request in their feed — they are
 * the ones to be told "re-read" after the decision, because their row is stale.
 */
export async function listNotifiedRecipients(accessRequestId: string, kind: NotificationKind): Promise<string[]> {
  const rows = await query<{ user_id: string }>('SELECT DISTINCT user_id FROM notifications WHERE access_request_id = $1 AND kind = $2', [
    accessRequestId,
    kind,
  ]);

  return rows.map((r) => r.user_id);
}

export interface InsertedNotification {
  id: string;
  userId: string;
}

export async function insertNotifications(userIds: string[], kind: NotificationKind, accessRequestId: string): Promise<InsertedNotification[]> {
  const rows = await Promise.all([...new Set(userIds)].map(userId => withPersonalDataWrite(userId, async () => {
    const row = await queryOne<{ id: string; user_id: string }>(
      'INSERT INTO notifications (user_id, kind, access_request_id) VALUES ($1,$2,$3) RETURNING id,user_id',
      [userId, kind, accessRequestId],
    );

    return { id: row!.id, userId: row!.user_id };
  })));

  return rows;
}

/**
 * Comment notifications are written in the transaction of the comment itself
 * (server/comments/service.ts): a reply is stored together with every
 * notification it owes, or not at all. Same fence as `withPersonalDataWrite`
 * (ADR 0014): the recipient row is locked FOR SHARE in this transaction. A
 * recipient who was disabled or removed meanwhile is skipped, not an error: the
 * reply is not theirs to fail. Recipients are locked in id order.
 */
export async function insertCommentNotifications(
  db: Pick<PoolClient, 'query'>,
  userIds: string[],
  kind: NotificationKind,
  commentId: string,
): Promise<InsertedNotification[]> {
  const inserted: InsertedNotification[] = [];

  for (const userId of [...new Set(userIds)].sort()) {
    const live = await db.query('SELECT 1 FROM users WHERE id = $1 AND disabled = false FOR SHARE', [userId]);

    if (live.rowCount !== 1) continue;

    const row = (
      await db.query<{ id: string }>('INSERT INTO notifications (user_id, kind, comment_id) VALUES ($1,$2,$3) RETURNING id', [userId, kind, commentId])
    ).rows[0];

    inserted.push({ id: row.id, userId });
  }

  return inserted;
}

/**
 * Task notifications are written in the transaction of the page save itself
 * (server/tasks/assignments.ts): the save stores the properties together with
 * every notice it owes, or not at all. Same per-recipient fence as
 * `insertCommentNotifications`: the recipient row is locked FOR SHARE in this
 * transaction, in id order, and a recipient who was disabled or removed
 * meanwhile is skipped. `assignedBy` is the saving user, or null.
 */
export async function insertTaskNotifications(
  db: Pick<PoolClient, 'query'>,
  userIds: string[],
  pageId: string,
  assignedBy: string | null,
): Promise<InsertedNotification[]> {
  const inserted: InsertedNotification[] = [];

  for (const userId of [...new Set(userIds)].sort()) {
    const live = await db.query('SELECT 1 FROM users WHERE id = $1 AND disabled = false FOR SHARE', [userId]);

    if (live.rowCount !== 1) continue;

    const row = (
      await db.query<{ id: string }>(
        "INSERT INTO notifications (user_id, kind, task_page_id, assigned_by) VALUES ($1,'task_assigned',$2,$3) RETURNING id",
        [userId, pageId, assignedBy],
      )
    ).rows[0];

    inserted.push({ id: row.id, userId });
  }

  return inserted;
}

interface NotificationRow extends SummaryRow {
  notification_id: string;
  kind: NotificationKind;
  notification_created_at: Date;
  read_at: Date | null;
}

// JOIN (not LEFT JOIN) on access_requests — a row without a request does not
// get into the access part of the feed; the comment rows have their own query below.
const NOTIFICATION_SELECT = `SELECT n.id AS notification_id,
         n.kind,
         n.created_at AS notification_created_at,
         n.read_at,
         ${SUMMARY_COLUMNS}
    FROM notifications n
    JOIN access_requests ar ON ar.id = n.access_request_id
    ${SUMMARY_JOINS}`;

function toItem(row: NotificationRow): NotificationItem {
  return {
    id: row.notification_id,
    kind: row.kind,
    createdAt: row.notification_created_at.toISOString(),
    readAt: row.read_at ? row.read_at.toISOString() : null,
    accessRequest: toSummary(row),
  };
}

/** How much of a comment body a notification carries. */
const EXCERPT_LENGTH = 200;

interface CommentNotificationRow {
  notification_id: string;
  kind: NotificationKind;
  notification_created_at: Date;
  read_at: Date | null;
  comment_id: string;
  thread_id: string;
  page_id: string;
  space_slug: string;
  page_title: string;
  author_id: string;
  author_name: string;
  author_username: string | null;
  excerpt: string;
}

// INNER JOIN on pages_index: a trashed page has no row there, so its comment
// notifications leave the feed until a restore, and a deleted comment or thread
// leaves it for good — the feed never opens an error page or shows deleted text.
const COMMENT_NOTIFICATION_SELECT = `SELECT n.id AS notification_id,
         n.kind,
         n.created_at AS notification_created_at,
         n.read_at,
         c.id AS comment_id,
         c.thread_id,
         t.page_id,
         p.space_slug,
         p.title AS page_title,
         u.id AS author_id,
         u.name AS author_name,
         u.username AS author_username,
         left(c.body, ${EXCERPT_LENGTH}) AS excerpt
    FROM notifications n
    JOIN page_comments c ON c.id = n.comment_id AND NOT c.deleted
    JOIN page_comment_threads t ON t.id = c.thread_id AND t.deleted_at IS NULL
    JOIN pages_index p ON p.id = t.page_id
    JOIN users u ON u.id = c.author_id`;

function toCommentItem(row: CommentNotificationRow): NotificationItem {
  const comment: CommentNotice = {
    commentId: row.comment_id,
    threadId: row.thread_id,
    pageId: row.page_id,
    space: row.space_slug,
    pageTitle: row.page_title,
    author: { id: row.author_id, name: row.author_name, username: row.author_username },
    excerpt: row.excerpt,
  };

  return {
    id: row.notification_id,
    kind: row.kind,
    createdAt: row.notification_created_at.toISOString(),
    readAt: row.read_at ? row.read_at.toISOString() : null,
    comment,
  };
}

interface TaskNotificationRow {
  notification_id: string;
  kind: NotificationKind;
  notification_created_at: Date;
  read_at: Date | null;
  page_id: string;
  space_slug: string;
  page_title: string;
  assigner_id: string | null;
  assigner_name: string | null;
  assigner_username: string | null;
}

// INNER JOIN on pages_index: a trashed page has no row there, so its task notices leave the feed until a restore.
const TASK_NOTIFICATION_SELECT = `SELECT n.id AS notification_id,
         n.kind,
         n.created_at AS notification_created_at,
         n.read_at,
         p.id AS page_id,
         p.space_slug,
         p.title AS page_title,
         u.id AS assigner_id,
         u.name AS assigner_name,
         u.username AS assigner_username
    FROM notifications n
    JOIN pages_index p ON p.id = n.task_page_id
    LEFT JOIN users u ON u.id = n.assigned_by`;

function toTaskItem(row: TaskNotificationRow): NotificationItem {
  const task: TaskNotice = {
    pageId: row.page_id,
    space: row.space_slug,
    pageTitle: row.page_title,
    assignedBy: row.assigner_id ? { id: row.assigner_id, name: row.assigner_name!, username: row.assigner_username } : null,
  };

  return {
    id: row.notification_id,
    kind: row.kind,
    createdAt: row.notification_created_at.toISOString(),
    readAt: row.read_at ? row.read_at.toISOString() : null,
    task,
  };
}

/** Where a feed window stops: the position of a row in the order newest first. `createdAt` has microseconds. */
export interface FeedKey {
  createdAt: string;
  id: string;
}

/**
 * The positions of the feed rows that may still be shown, newest first, after
 * `after` (the start of the feed when absent): access rows, and comment rows whose
 * comment and thread are live and whose page is not in the trash, and task rows whose
 * page is not in the trash. The page right
 * of the user is not in SQL; the caller applies it and asks for the next window
 * (notifications/routes.ts). Keyset, not offset: a row that arrives while the user
 * pages through the feed moves nothing.
 */
export async function listFeedKeys(userId: string, after: FeedKey | undefined, limit: number): Promise<FeedKey[]> {
  const rows = await query<{ id: string; created_at: string }>(
    `SELECT n.id, to_char(n.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at
       FROM notifications n
      WHERE n.user_id = $1
        AND ($2::timestamptz IS NULL OR (n.created_at, n.id) < ($2::timestamptz, $3::uuid))
        AND (n.access_request_id IS NOT NULL
             OR EXISTS (
              SELECT 1 FROM page_comments c
                JOIN page_comment_threads t ON t.id = c.thread_id AND t.deleted_at IS NULL
                JOIN pages_index p ON p.id = t.page_id
               WHERE c.id = n.comment_id AND NOT c.deleted)
             OR EXISTS (SELECT 1 FROM pages_index p WHERE p.id = n.task_page_id))
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT $4`,
    [userId, after?.createdAt ?? null, after?.id ?? null, limit],
  );

  return rows.map((row) => ({ id: row.id, createdAt: row.created_at }));
}

/** Rows by id, in the order of `ids`: a window of the feed, or a just created notification for the socket. */
export async function listNotificationsByIds(ids: string[]): Promise<NotificationItem[]> {
  if (ids.length === 0) return [];

  const [access, comments, tasks] = await Promise.all([
    query<NotificationRow>(`${NOTIFICATION_SELECT} WHERE n.id = ANY($1::uuid[])`, [ids]),
    query<CommentNotificationRow>(`${COMMENT_NOTIFICATION_SELECT} WHERE n.id = ANY($1::uuid[])`, [ids]),
    query<TaskNotificationRow>(`${TASK_NOTIFICATION_SELECT} WHERE n.id = ANY($1::uuid[])`, [ids]),
  ]);

  const byId = new Map([...access.map(toItem), ...comments.map(toCommentItem), ...tasks.map(toTaskItem)].map((item) => [item.id, item]));

  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** The unread count of the access rows, and the pages of the unread comment and task rows (to apply the page right to each). */
export async function unreadParts(userId: string): Promise<{ access: number; noticePages: string[] }> {
  const [access, comments, tasks] = await Promise.all([
    queryOne<{ count: string }>(
      `SELECT COUNT(*) FROM notifications n JOIN access_requests ar ON ar.id = n.access_request_id WHERE n.user_id = $1 AND n.read_at IS NULL`,
      [userId],
    ),
    query<{ page_id: string }>(`SELECT t.page_id FROM notifications n
        JOIN page_comments c ON c.id = n.comment_id AND NOT c.deleted
        JOIN page_comment_threads t ON t.id = c.thread_id AND t.deleted_at IS NULL
        JOIN pages_index p ON p.id = t.page_id
       WHERE n.user_id = $1 AND n.read_at IS NULL`, [userId]),
    query<{ page_id: string }>(`SELECT p.id AS page_id FROM notifications n
        JOIN pages_index p ON p.id = n.task_page_id
       WHERE n.user_id = $1 AND n.read_at IS NULL`, [userId]),
  ]);

  return { access: Number(access?.count ?? '0'), noticePages: [...comments, ...tasks].map((row) => row.page_id) };
}

/**
 * Mark one's OWN rows as read: `user_id = $1` is always in the WHERE, and the
 * list of ids only narrows it — an explicit id of somebody else's row simply
 * does not match and stays untouched (there is deliberately no separate
 * "whose row is this" check: it would be a second place where this invariant
 * could be forgotten). An empty or missing list means "all of mine".
 */
export async function markNotificationsRead(userId: string, ids?: string[]): Promise<number> {
  return withPersonalDataWrite(userId, async () => {
    const rows = await query<{ id: string }>(
      `UPDATE notifications
          SET read_at = now()
        WHERE user_id = $1
          AND read_at IS NULL
          AND ($2::uuid[] IS NULL OR id = ANY($2::uuid[]))
        RETURNING id`,
      [userId, ids && ids.length > 0 ? ids : null],
    );

    return rows.length;
  });
}
