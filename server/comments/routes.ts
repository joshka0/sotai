import { recordContentRead } from '../authorization/readAudit.js';
import { requestFrom as auditRequest } from '../authorization/identity.js';
/**
 * The HTTP surface of page comment threads (ADR 0017; the contract is in
 * shared/contracts.ts, "Page comments"). Registered in the protected scope.
 *
 *   GET    /api/pages/:id/comment-threads                               viewer+ on the page
 *   POST   /api/pages/:id/comment-threads                               commenter+, cookie or write-scope PAT
 *   PATCH  /api/pages/:id/comment-threads/:threadId                     editor+  (resolve / reopen)
 *   POST   /api/pages/:id/comment-threads/:threadId/comments            commenter+  (reply)
 *   PATCH  /api/pages/:id/comment-threads/:threadId/comments/:commentId commenter+, own comment
 *   DELETE /api/pages/:id/comment-threads/:threadId/comments/:commentId commenter+ and own, or page administrator
 *
 * Commenter is the kernel `Comment` action (ADR 0021); the UI role names fold
 * it into viewer, so it is asked of the kernel directly.
 * The page right comes from the kernel (session.requirePageRole), and the
 * thread is looked up BY THIS PAGE: a thread id of another page is a 404.
 * A page in the trash has no index row, so it has no comments to list.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { commentBodyInputSchema, createCommentThreadBodySchema, setThreadResolvedBodySchema } from '../../shared/contracts.js';
import * as session from '../auth/session.js';
import { forbidden, tooManyRequests } from '../errors.js';
import { rateLimited } from '../rateLimit.js';
import type { PageIndexEntry } from '../storage.js';
import { parseBody } from '../validate.js';
import * as service from './service.js';

/** A person writes a handful of comments a minute; this stops a script, not a discussion. */
const WRITES_PER_MINUTE = 60;

async function rightsOf(request: FastifyRequest, entry: PageIndexEntry): Promise<service.CommentRights> {
  const role = await session.effectivePageRole(request.authUser!, entry);
  const tokenMayWrite = request.tokenScopes === undefined || request.tokenScopes.includes('write');

  return {
    mayComment: tokenMayWrite && (await session.mayCommentOnPage(request.authUser!, entry)),
    mayResolve: tokenMayWrite && session.roleAtLeast(role, 'editor'),
    isAdmin: session.roleAtLeast(role, 'admin'),
  };
}

/** The page for a write: the read right, a write scope, and room in the rate limit. The service checks the comment or resolve right. */
async function pageForWrite(request: FastifyRequest, id: string): Promise<PageIndexEntry> {
  const entry = await session.requirePageRole(request, id, 'viewer');
  session.requireWriteScope(request);

  if (rateLimited('page-comment', request.authUser!.id, WRITES_PER_MINUTE, 60_000)) throw tooManyRequests('too many comments, wait a moment');

  return entry;
}

export function registerCommentRoutes(app: FastifyInstance): void {
  app.get('/api/pages/:id/comment-threads', async (request) => {
    const { id } = request.params as { id: string };
    const user = request.authUser!;

    // A comment names a person: the public-site visitor has no business here.
    if (session.isSystemUser(user)) throw forbidden('sign in to read comments');
    const entry = await session.requirePageRole(request, id, 'viewer');
    const threads = await service.listThreads(user, entry, await rightsOf(request, entry));
    await recordContentRead(await auditRequest(request), [id]);

    return threads;
  });

  app.post('/api/pages/:id/comment-threads', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = parseBody(createCommentThreadBodySchema, request.body);
    const entry = await pageForWrite(request, id);
    const thread = await service.createThread(request.authUser!, entry, await rightsOf(request, entry), body);
    reply.status(201);

    return { thread };
  });

  app.patch('/api/pages/:id/comment-threads/:threadId', async (request) => {
    const { id, threadId } = request.params as { id: string; threadId: string };
    const body = parseBody(setThreadResolvedBodySchema, request.body);
    const entry = await pageForWrite(request, id);

    return { thread: await service.setResolved(request.authUser!, entry, await rightsOf(request, entry), threadId, body.resolved) };
  });

  app.post('/api/pages/:id/comment-threads/:threadId/comments', async (request, reply) => {
    const { id, threadId } = request.params as { id: string; threadId: string };
    const body = parseBody(commentBodyInputSchema, request.body);
    const entry = await pageForWrite(request, id);
    const thread = await service.reply(request.authUser!, entry, await rightsOf(request, entry), threadId, body.body);
    reply.status(201);

    return { thread };
  });

  app.patch('/api/pages/:id/comment-threads/:threadId/comments/:commentId', async (request) => {
    const { id, threadId, commentId } = request.params as { id: string; threadId: string; commentId: string };
    const body = parseBody(commentBodyInputSchema, request.body);
    const entry = await pageForWrite(request, id);

    return { thread: await service.editComment(request.authUser!, entry, await rightsOf(request, entry), threadId, commentId, body.body) };
  });

  app.delete('/api/pages/:id/comment-threads/:threadId/comments/:commentId', async (request) => {
    const { id, threadId, commentId } = request.params as { id: string; threadId: string; commentId: string };
    const entry = await pageForWrite(request, id);

    return { thread: await service.deleteComment(request.authUser!, entry, await rightsOf(request, entry), threadId, commentId) };
  });
}
