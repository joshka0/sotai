import { canReceiveCommentNotice } from '../authorization/commentNoticeAccess.js';
/**
 * Page comment threads (ADR 0017, layer 1): the rules. The routes (routes.ts)
 * check the right to the page and hand the entry, the user and what the user
 * may do here; this file holds the thread state rules and the notifications.
 *
 * Rights: the read right lists, the edit right writes, an author edits or
 * deletes only their own comment, a page administrator deletes any. No right
 * enters the authorization kernel.
 *
 * Every write runs in one transaction that locks the live page content row and
 * then the thread row, so a write cannot land in a thread that another request
 * just resolved or deleted, or on a page that was trashed, restored or purged
 * since the right was checked. The notifications a comment owes are written in
 * that same transaction; only the socket signal goes out after the commit.
 *
 * Deleting: an author deletes their own comment, which stays as a tombstone so
 * the replies of other people remain. A page administrator who deletes another
 * author's first comment deletes the whole thread. A thread with no live comment
 * left is deleted.
 */
import type { PoolClient } from 'pg';
import type { CommentThread, CommentThreadsResponse, CreateCommentThreadBody, NotificationKind, User } from '../../shared/contracts.js';
import { recordAudit } from '../audit.js';
import { withTransaction, withReadTransaction } from '../db/pool.js';
import { badRequest, conflict, forbidden, notFound } from '../errors.js';
import * as dispatch from '../notifications/dispatch.js';
import { insertCommentNotifications, type InsertedNotification } from '../notifications/store.js';
import type { PageIndexEntry } from '../storage.js';
import { mentionedHandles } from './mentions.js';
import * as store from './store.js';

/** What the caller may do on the page. The route computes it once per request. */
export interface CommentRights {
  /** The kernel `Comment` action on the page (commenter and above), and a write scope for a token. */
  mayComment: boolean;
  /** The edit right on the page, and a write scope for a token: resolve and reopen. */
  mayResolve: boolean;
  /** The administrator right on the page. */
  isAdmin: boolean;
}

const viewerOf = (user: User, rights: CommentRights): store.Viewer => ({ userId: user.id, mayComment: rights.mayComment, isAdmin: rights.isAdmin });

function requireComment(rights: CommentRights): void {
  if (!rights.mayComment) throw forbidden('commenting requires the commenter role');
}

export async function listThreads(user: User, entry: PageIndexEntry, rights: CommentRights): Promise<CommentThreadsResponse> {
  const threads = await withReadTransaction((db) => store.listThreads(db, entry.id, viewerOf(user, rights)));

  return { threads, canComment: rights.mayComment, canResolve: rights.mayResolve };
}

/** Locks the live page, then a live thread of it; 404 for a trashed page, another page's thread, a deleted one or an unknown id. */
async function lockThread(db: PoolClient, entry: PageIndexEntry, threadId: string, viewer: store.Viewer): Promise<CommentThread> {
  await lockPage(db, entry);

  if (!UUID_RE.test(threadId)) throw notFound('comment thread');
  const thread = await store.getThread(db, entry.id, threadId, viewer, true);

  if (!thread) throw notFound('comment thread');

  return thread;
}

async function lockPage(db: PoolClient, entry: PageIndexEntry): Promise<void> {
  if (!(await store.lockLivePage(db, entry.id))) throw notFound('page');
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function reread(db: PoolClient, entry: PageIndexEntry, threadId: string, viewer: store.Viewer): Promise<CommentThread> {
  const thread = await store.getThread(db, entry.id, threadId, viewer);

  if (!thread) throw notFound('comment thread');

  return thread;
}

export async function createThread(user: User, entry: PageIndexEntry, rights: CommentRights, input: CreateCommentThreadBody): Promise<CommentThread> {
  requireComment(rights);

  if (entry.kind !== 'doc') throw badRequest('only document pages have comments');
  const viewer = viewerOf(user, rights);

  const { thread, notices } = await withTransaction(async (db) => {
    await lockPage(db, entry);
    const threadId = await store.insertThread(db, { pageId: entry.id, anchor: input.anchor, quote: input.quote, createdBy: user.id });
    const commentId = await store.insertComment(db, threadId, user.id, input.body);
    const notices = await notify(db, user, entry, { commentId, threadId, body: input.body, replyTo: false });

    return { thread: await reread(db, entry, threadId, viewer), notices };
  });

  dispatch.announceCommentNotices(notices);

  return thread;
}

export async function reply(user: User, entry: PageIndexEntry, rights: CommentRights, threadId: string, body: string): Promise<CommentThread> {
  requireComment(rights);
  const viewer = viewerOf(user, rights);

  const { thread, notices } = await withTransaction(async (db) => {
    const locked = await lockThread(db, entry, threadId, viewer);

    if (locked.resolvedAt) throw conflict('this thread is resolved: reopen it to reply');
    const commentId = await store.insertComment(db, threadId, user.id, body);
    const notices = await notify(db, user, entry, { commentId, threadId, body, replyTo: true });

    return { thread: await reread(db, entry, threadId, viewer), notices };
  });

  dispatch.announceCommentNotices(notices);

  return thread;
}

export async function setResolved(user: User, entry: PageIndexEntry, rights: CommentRights, threadId: string, resolved: boolean): Promise<CommentThread> {
  if (!rights.mayResolve) throw forbidden('resolving a thread requires the edit right');
  const viewer = viewerOf(user, rights);

  return withTransaction(async (db) => {
    const locked = await lockThread(db, entry, threadId, viewer);

    // Already in the wanted state: a second click changes nothing, and keeps who resolved it first.
    if ((locked.resolvedAt !== null) !== resolved) await store.setResolved(db, threadId, resolved ? user.id : null);

    return reread(db, entry, threadId, viewer);
  });
}

export async function editComment(user: User, entry: PageIndexEntry, rights: CommentRights, threadId: string, commentId: string, body: string): Promise<CommentThread> {
  requireComment(rights);
  const viewer = viewerOf(user, rights);

  const { thread, notices } = await withTransaction(async (db) => {
    await lockThread(db, entry, threadId, viewer);
    const comment = await lockComment(db, threadId, commentId);

    if (comment.authorId !== user.id) throw forbidden('only the author edits a comment');
    await store.updateCommentBody(db, commentId, body);
    // Only a mention that the edit ADDED notifies.
    const notices = await notify(db, user, entry, { commentId, threadId, body, replyTo: false, previousBody: comment.body });

    return { thread: await reread(db, entry, threadId, viewer), notices };
  });

  dispatch.announceCommentNotices(notices);

  return thread;
}

/** Returns the thread after the delete, or null when the thread went with it. */
export async function deleteComment(user: User, entry: PageIndexEntry, rights: CommentRights, threadId: string, commentId: string): Promise<CommentThread | null> {
  requireComment(rights);
  const viewer = viewerOf(user, rights);

  const outcome = await withTransaction(async (db) => {
    await lockThread(db, entry, threadId, viewer);
    const comment = await lockComment(db, threadId, commentId);
    const own = comment.authorId === user.id;

    if (!own && !rights.isAdmin) throw forbidden('only the author or a page administrator deletes a comment');
    // An administrator deleting somebody else's first comment removes the whole thread; an author deleting
    // their own leaves a tombstone, so the replies of other people stay.
    const wholeThread = !own && (await store.firstCommentId(db, threadId)) === commentId;

    if (!wholeThread) await store.deleteComment(db, commentId);

    if (wholeThread || (await store.liveCommentCount(db, threadId)) === 0) {
      await store.deleteThread(db, threadId);

      return { thread: null, moderated: !own };
    }

    return { thread: await reread(db, entry, threadId, viewer), moderated: !own };
  });

  // The administrator removing somebody else's words is the one deletion worth a trace.
  if (outcome.moderated) recordAudit(user.id, 'comment.delete', entry.id, { thread: threadId, comment: commentId });

  return outcome.thread;
}

async function lockComment(db: PoolClient, threadId: string, commentId: string): Promise<{ id: string; authorId: string; body: string }> {
  if (!UUID_RE.test(commentId)) throw notFound('comment');
  const comment = await store.lockLiveComment(db, threadId, commentId);

  if (!comment) throw notFound('comment');

  return comment;
}

interface NotifyInput {
  commentId: string;
  threadId: string;
  body: string;
  /** A reply notifies the earlier participants of the thread. */
  replyTo: boolean;
  /** For an edit: the body before it, so that only new mentions notify. */
  previousBody?: string;
}

/**
 * The only place that decides who hears about a comment, and it writes the
 * notification rows in the caller's transaction: a comment is stored with every
 * notification it owes or not at all (a failed write fails the request). Rules: a
 * mention notifies the mentioned user, a reply notifies the earlier participants
 * (also those who deleted their comment), nobody hears about their own action,
 * and everybody must have granted read on the page NOW (a mention never reveals a
 * page through admin read alone). A user who is both mentioned and a participant gets one
 * notification, the mention.
 *
 * Returns the recipients, for the socket signal that follows the commit.
 */
async function notify(db: PoolClient, actor: User, entry: PageIndexEntry, input: NotifyInput): Promise<string[]> {
  const before = new Set(input.previousBody === undefined ? [] : mentionedHandles(input.previousBody));
  const handles = mentionedHandles(input.body).filter((handle) => !before.has(handle));
  const participants = input.replyTo ? await store.participantIds(db, input.threadId, input.commentId) : [];
  // One read on the transaction's client. Nothing below touches the pool: the page right is decided from the
  // authorization state in memory (loaded before this request's first check).
  const { mentioned, others } = await store.usersByIdsOrHandles(db, participants, handles);
  const mentionedIds = new Set(mentioned.map((user) => user.id));

  const byKind = new Map<NotificationKind, string[]>();

  for (const user of [...mentioned, ...others]) {
    if (user.id === actor.id || !(await canRead(user, entry))) continue;
    const kind: NotificationKind = mentionedIds.has(user.id) ? 'comment_mention' : 'comment_reply';
    byKind.set(kind, [...(byKind.get(kind) ?? []), user.id]);
  }

  const inserted: InsertedNotification[] = [];

  for (const [kind, recipients] of byKind) inserted.push(...(await insertCommentNotifications(db, recipients, kind, input.commentId)));

  return inserted.map((row) => row.userId);
}

async function canRead(user: User, entry: PageIndexEntry): Promise<boolean> {
  return canReceiveCommentNotice(user, entry);
}
