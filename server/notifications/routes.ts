import { canReceiveCommentNotice } from '../authorization/commentNoticeAccess.js';
/**
 * Round 31 (notifications and access requests) — the routes of the feed and
 * of the requests. The contracts are already described in
 * shared/contracts.ts, section "Notifications and access requests"; here are
 * exactly those, nothing on top.
 *
 * As in server/access/routes.ts, every handler is a thin wrapper around an
 * exported function: this repository has no HTTP-level harness for Fastify,
 * and the tests (routes.test.ts) call these functions directly against a real
 * PG test schema. For the same reason authorization lives INSIDE the
 * functions, not in the handler: the right to decide a request is "an admin
 * of this space OR an instance admin", and it has to be checked where the
 * space of the request is known.
 */
import type { FastifyInstance } from 'fastify';
import {
  createAccessRequestBodySchema,
  decideAccessRequestBodySchema,
  markNotificationsReadBodySchema,
  type AccessRequestSummary,
  type CreateAccessRequestBody,
  type DecideAccessRequestBody,
  type MarkNotificationsReadBody,
  type NotificationItem,
  type NotificationListResponse,
  type User,
} from '../../shared/contracts.js';
import * as storage from '../storage.js';
import * as session from '../auth/session.js';
import * as authorization from '../authorization/store.js';
import { actorFor } from '../authorization/identity.js';
import { badRequest, conflict, forbidden, notFound } from '../errors.js';
import { parseBody, queryString } from '../validate.js';
import * as store from './store.js';
import * as dispatch from './dispatch.js';

/** A PG unique index violation — here it is always access_requests_pending_uniq. */
const PG_UNIQUE_VIOLATION = '23505';

/** Somebody else's row will not be updated by id in any case (WHERE user_id), but non-uuid "ids" are better filtered out before the cast to uuid[]. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------------------
// POST /api/access-requests — "let me into this space".
// ---------------------------------------------------------------------------

/**
 * Idempotent: a repeated click (or a second tab) returns THE SAME live
 * request, does not breed a row and does not wake the administrators twice.
 * The "no live request" check is made both before the insert (the usual
 * path) and after a unique violation (a race of two tabs) — the index here is
 * not a failure but the database's regular answer to concurrency.
 */
export async function createAccessRequest(actor: User, body: CreateAccessRequestBody): Promise<AccessRequestSummary> {
  const space = body.space;

  if (!(await storage.spaceExists(space))) throw notFound('space');

  // Access is already there (explicit membership, or the space is visible to
  // the whole instance) — a request is pointless, and creating one so that an
  // administrator later "grants" what is granted is worse than a plain error.
  const role = await session.effectiveRole(actor, space);

  if (role) throw conflict('you already have access to this space');

  const existing = await store.findPendingAccessRequest(space, actor.id);

  if (existing) return (await store.getAccessRequestSummary(existing.id))!;

  let created: store.AccessRequestRow;

  try {
    created = await store.createAccessRequest(space, actor.id);
  } catch (err) {
    if ((err as { code?: string }).code !== PG_UNIQUE_VIOLATION) throw err;
    const raced = await store.findPendingAccessRequest(space, actor.id);

    if (!raced) throw err;

    return (await store.getAccessRequestSummary(raced.id))!;
  }

  const recipients = await store.listAccessRequestRecipients(space, actor.id);
  await dispatch.deliver(recipients, 'access_request', created.id);

  return (await store.getAccessRequestSummary(created.id))!;
}

// ---------------------------------------------------------------------------
// GET /api/notifications — the feed of the current user.
// ---------------------------------------------------------------------------

/**
 * The comment and task rows of a feed hold the start of a comment or the title of a page, so each one passes the
 * granted page read of its recipient NOW, not when it was sent: a user who lost
 * that read sees neither the row nor the count, even if admin read remains.
 */
async function readablePages(actor: User, pageIds: string[]): Promise<Set<string>> {
  const readable = new Set<string>();

  for (const pageId of new Set(pageIds)) {
    const entry = await storage.getEntry(pageId);

    if (entry && await canReceiveCommentNotice(actor, entry)) readable.add(pageId);
  }

  return readable;
}

async function countUnread(actor: User): Promise<number> {
  const { access, noticePages } = await store.unreadParts(actor.id);
  const readable = await readablePages(actor, noticePages);

  return access + noticePages.filter((pageId) => readable.has(pageId)).length;
}

/** Candidates are read in windows this big. */
const FEED_WINDOW = store.NOTIFICATION_LIMIT;

const CURSOR_RE = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z)\|([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** The pattern allows month 99; PostgreSQL would then fail the cast. A real calendar date and time round-trips through Date. */
function isRealUtcTime(text: string): boolean {
  const date = new Date(`${text.slice(0, 19)}Z`);

  // PostgreSQL has no year 0000.
  return Number(text.slice(0, 4)) >= 1 && !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 19) === text.slice(0, 19);
}

const toCursor = (key: store.FeedKey): string => `${key.createdAt}|${key.id}`;

function fromCursor(cursor: string | undefined): store.FeedKey | undefined {
  if (!cursor) return undefined;
  const match = CURSOR_RE.exec(cursor);

  if (!match || !isRealUtcTime(match[1])) throw badRequest('invalid cursor');

  return { createdAt: match[1], id: match[2] };
}

/**
 * One page of the feed, newest first, after `cursor`. The page right is applied
 * BEFORE the limit and there is no cap on the scan: rows of pages the user lost
 * must not push readable rows out of the feed, however many there are. A page is
 * at most NOTIFICATION_LIMIT rows; `nextCursor` is set exactly when a further
 * readable row exists, and reading from it continues where this page stopped.
 */
export async function listNotifications(actor: User, cursor?: string): Promise<NotificationListResponse> {
  let after = fromCursor(cursor);
  const readable = new Map<string, boolean>();
  const items: NotificationItem[] = [];
  let lastReturned: store.FeedKey | undefined;

  for (;;) {
    const keys = await store.listFeedKeys(actor.id, after, FEED_WINDOW);

    if (keys.length === 0) break;
    const rows = await store.listNotificationsByIds(keys.map((key) => key.id));
    const pageOf = (item: NotificationItem): string | undefined => (item.comment ?? item.task)?.pageId;

    const unknown = rows.flatMap((item) => {
      const pageId = pageOf(item);

      return pageId !== undefined && !readable.has(pageId) ? [pageId] : [];
    });

    const fresh = await readablePages(actor, unknown);

    for (const pageId of new Set(unknown)) readable.set(pageId, fresh.has(pageId));

    for (const item of rows) {
      const pageId = pageOf(item);

      if (pageId !== undefined && !readable.get(pageId)) continue;

      if (items.length === store.NOTIFICATION_LIMIT) return { items, unread: await countUnread(actor), nextCursor: toCursor(lastReturned!) };
      items.push(item);
      lastReturned = keys.find((key) => key.id === item.id);
    }

    if (keys.length < FEED_WINDOW) break;
    after = keys[keys.length - 1];
  }

  // unread counts the readable unread rows of the WHOLE feed, not only this page: the counter
  // on the bell must not shrink just because the feed is truncated.
  return { items, unread: await countUnread(actor), nextCursor: null };
}

// ---------------------------------------------------------------------------
// POST /api/notifications/read — mark one's own as read.
// ---------------------------------------------------------------------------

export async function markNotificationsRead(actor: User, body: MarkNotificationsReadBody): Promise<{ unread: number }> {
  if (!body.ids || body.ids.length === 0) {
    // The contract: a missing or empty list means "all of mine".
    await store.markNotificationsRead(actor.id);
  } else {
    // A list was given — but not a single item looks like an id: marking
    // EVERYTHING then would be the worst possible reading of "these ones".
    const ids = body.ids.filter((id) => UUID_RE.test(id));

    if (ids.length > 0) await store.markNotificationsRead(actor.id, ids);
  }

  // Other people's rows are not touched even by an explicit id — the
  // `user_id = $1` filter is in the UPDATE itself (store.markNotificationsRead), not here.
  return { unread: await countUnread(actor) };
}

// ---------------------------------------------------------------------------
// POST /api/access-requests/:id/decision — the administrator's decision.
// ---------------------------------------------------------------------------

/**
 * The right is the same `canAdministerSpace` as for the rest of membership
 * management (an admin of this space OR an instance admin). Granting the role
 * is NOT duplicated here: `applyAccessBulk` from server/access/routes.ts is
 * called — exactly the path by which access is granted from the admin
 * screen, with its checks (the last admin of a space, the user exists) and
 * its audit record (`access.grant`/`access.self_grant`). An INSERT of our own
 * into space_members would be a second way of granting access, with holes of its own.
 */
export async function decideAccessRequest(actor: User, id: string, body: DecideAccessRequestBody): Promise<AccessRequestSummary> {
  if (!UUID_RE.test(id)) throw notFound('access request');
  const request = await store.findAccessRequest(id);

  if (!request) throw notFound('access request');

  if (!(await session.canAdministerSpace(actor, request.space_slug))) {
    throw forbidden('requires instance admin, or admin role in this space');
  }

  if (request.status !== 'pending') throw conflict('access request is already decided');

  const approving = body.decision === 'approve';
  const role = approving ? body.role! : null;

  // The state is changed FIRST and conditionally (WHERE status = 'pending'):
  // the race of two administrators is won by the one whose UPDATE arrived
  // earlier, the other gets a 409 instead of silently overwriting the decision.
  const decided = await store.decideAccessRequest(id, approving ? 'approved' : 'denied', role, actor.id);

  if (!decided) throw conflict('access request is already decided');

  if (approving) {
    await authorization.transaction(async () => {
      await authorization.apply(await actorFor(actor), { $: 'Grant', resource: await authorization.id('node', request.space_slug), grantee: { $: 'User', id: await authorization.id('user', request.requester_user_id) }, role: role === 'admin' ? 4 : role === 'editor' ? 3 : 1 });
    });
  }

  // The requester learns of the decision from a row in their feed — both on
  // approval and on refusal: a silent refusal is no different from "it got lost".
  await dispatch.deliver([request.requester_user_id], 'access_decision', id);

  // The other administrators get only "re-read": their row with the buttons
  // is stale, but they need no separate event about somebody else's decision.
  const stale = (await store.listNotifiedRecipients(id, 'access_request')).filter((userId) => userId !== request.requester_user_id);
  dispatch.notifyRefresh(stale);

  return (await store.getAccessRequestSummary(id))!;
}

// ---------------------------------------------------------------------------
// Registration. Cookie-only (like the /events socket): the notification feed
// is a browser thing, a PAT does not come here, just as it does not go to /collab.
// ---------------------------------------------------------------------------

export function registerNotificationRoutes(app: FastifyInstance): void {
  app.post('/api/access-requests', async (request, reply) => {
    session.requireCookieAuth(request);
    session.requireWriteScope(request);
    const body = parseBody(createAccessRequestBodySchema, request.body);
    const created = await createAccessRequest(request.authUser!, body);
    reply.status(201);

    return { request: created };
  });

  app.get('/api/notifications', async (request) => {
    session.requireCookieAuth(request);

    return listNotifications(request.authUser!, queryString(request.query, 'cursor'));
  });

  app.post('/api/notifications/read', async (request) => {
    session.requireCookieAuth(request);
    session.requireWriteScope(request);
    const body = parseBody(markNotificationsReadBodySchema, request.body);

    return markNotificationsRead(request.authUser!, body);
  });

  app.post('/api/access-requests/:id/decision', async (request) => {
    session.requireCookieAuth(request);
    session.requireWriteScope(request);
    const { id } = request.params as { id: string };
    const body = parseBody(decideAccessRequestBodySchema, request.body);

    return { request: await decideAccessRequest(request.authUser!, id, body) };
  });
}
