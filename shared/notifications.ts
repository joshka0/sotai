import { z } from 'zod';
import type { CommentNotice, CommentPerson } from './pageComments.js';
import type { PageTimerState, SpaceRole } from './contracts.js';

// ---------- Notifications and access requests (round 31) ----------

/**
 * The kind of a notification: an access request and its decision, or a reply or
 * a mention in a comment thread (ADR 0017), or an assignment in a `person`
 * property (ADR 0018). The kind decides whether a row carries an
 * `accessRequest`, a `comment` or a `task`.
 */
export const notificationKindSchema = z.enum(['access_request', 'access_decision', 'comment_reply', 'comment_mention', 'task_assigned']);

export type NotificationKind = z.infer<typeof notificationKindSchema>;

export type AccessRequestStatus = 'pending' | 'approved' | 'denied';

/** Who is asking: exactly as much as is needed to show the row in the feed, no extra personal data. */
export interface AccessRequestPerson {
  id: string;
  name: string;
  username?: string | null;
}

/**
 * A request for access to a SPACE (owner's decision: not to a page — page
 * rights stay a separate story). It lives as an entity of its own, not as a
 * field inside a notification: there are several administrators, each has a
 * feed of their own, and without a shared status two of them would grant
 * access twice.
 */
export interface AccessRequestSummary {
  id: string;
  space: string;
  spaceName: string;
  requester: AccessRequestPerson;
  status: AccessRequestStatus;
  createdAt: string;
  decidedAt?: string | null;
  decidedBy?: AccessRequestPerson | null;
  /** The role granted on approval — the administrator chooses it at the moment of the decision. */
  grantedRole?: SpaceRole | null;
}

/** The page behind a `task_assigned` notification. `assignedBy` is null when no user saved the change. */
export interface TaskNotice {
  pageId: string;
  space: string;
  pageTitle: string;
  assignedBy: CommentPerson | null;
}

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  createdAt: string;
  readAt: string | null;
  /** For `access_request` and `access_decision`: the same request. The administrator sees the request, the requester sees the decision. */
  accessRequest?: AccessRequestSummary;
  /** For `comment_reply` and `comment_mention`: the comment, with where to open it. */
  comment?: CommentNotice;
  /** For `task_assigned`: the page, with where to open it. */
  task?: TaskNotice;
}

/** GET /api/notifications */
export interface NotificationListResponse {
  items: NotificationItem[];
  unread: number;
  /** Pass it as `?cursor=` to read the next rows of the feed; null when the feed ends here. */
  nextCursor: string | null;
}

/** POST /api/access-requests — the requester asks for access to the space where they hit a 403. */
export const createAccessRequestBodySchema = z.object({ space: z.string().min(1) });

export type CreateAccessRequestBody = z.infer<typeof createAccessRequestBodySchema>;

/** POST /api/notifications/read — mark as read; an empty list means "all". */
export const markNotificationsReadBodySchema = z.object({ ids: z.array(z.string()).optional() });

export type MarkNotificationsReadBody = z.infer<typeof markNotificationsReadBodySchema>;

/**
 * The frames of the `/events` socket (cookie authorization, as in `/collab`;
 * per user, not per page). `refresh` is "something in your feed has changed,
 * re-read it": when ANOTHER administrator closed the request, sending this
 * one somebody else's row makes no sense, but the list must be updated.
 *
 * `tree` is "the sidebar tree of this space changed — fetch it again through
 * the normal API" (server/treeSignal.ts). It is deliberately a bare signal: the
 * space slug and a per-process counter `v` (informational, only ever grows
 * within one server process) — never a title, a path or a page id, so that a
 * reader of the space learns nothing about a page they are not allowed to see.
 * The refetch goes through GET /api/spaces/:space/tree, which does the page
 * access filtering as it always did.
 *
 * `page-properties` (16.10.2026, server/propertiesSignal.ts) is "the properties
 * (front matter / sidecar) of this page changed — read them again": `pageId`
 * and the new `etag` (the GET's `etag`; a tab that already holds it — the
 * writer's own — skips the refetch). Sent only to the sessions that may read
 * THAT page. Without `pageId` it is "many pages of this space changed" (a git
 * sync, a tag rename across the space, a reconnect of the server's listener):
 * the space's readers re-read whatever properties they have open there.
 */
export type NotificationSocketEvent =
  | { type: 'notification'; item: NotificationItem }
  | { type: 'refresh' }
  | { type: 'tree'; space: string; v: number }
  | { type: 'page-properties'; space: string; pageId?: string; etag?: string | null }
  | { type: 'timer'; key: string; timer: PageTimerState | null; rev: number; serverNow: number }
  | { type: 'ping' };
