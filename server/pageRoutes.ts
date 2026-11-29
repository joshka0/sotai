import type { FastifyInstance } from 'fastify';
import { createPageBodySchema, validateRecentPagesBodySchema, officeFormat } from '../shared/contracts.js';
import type { ReplaceFilePageResponse } from '../shared/contracts.js';
import { parseBaseConfig } from '../shared/bases/parse.js';
import * as storage from './storage.js';
import * as session from './auth/session.js';
import * as authzStore from './authorization/store.js';
import { actorFrom as authzActor, requestFrom as auditRequest } from './authorization/identity.js';
import { recordContentRead } from './authorization/readAudit.js';
import { userViewer } from './authorization/visibility.js';
import { buildPageDoc } from './pageDoc.js';
import { inspectFilePageUpload, replaceFilePage } from './filePages.js';
import { recordAudit } from './audit.js';
import { badRequest } from './errors.js';
import { resolveTextLanguage } from './serverText.js';
import { parseBody } from './validate.js';
import { createPageRecorded } from './pageChanges.js';

/** Creating and reading one page, replacing its file, and the caller's role on it. */
export function registerPageRoutes(app: FastifyInstance): void {
  app.post('/api/pages/validate-recents', async (request) => {
    const body = parseBody(validateRecentPagesBodySchema, request.body);
    const user = request.authUser!;
    const valid: string[] = [];

    for (const item of body.pages) {
      const entry = await storage.getEntry(item.id);

      if (!entry || entry.space !== item.space) continue;
      const role = await session.effectivePageRole(user, entry);

      if (role) valid.push(`${item.space}:${item.id}`);
    }

    return { valid };
  });

  // --- Pages ------------------------------------------------------------

  /**
   * OFFLINE CREATION: `body.id` (a client-minted ULID) and `body.ydocState` are
   * optional; without them this is exactly the ordinary create.
   *
   *  - `id` already taken by a page of the SAME space and kind -> 200 with that
   *    page's meta, nothing changed: an idempotent replay (the first attempt
   *    succeeded, its response was lost, the client retries). It passes the same
   *    permission gates as a create and records NO second page change.
   *  - `id` taken by anything else -> 409.
   *  - `ydocState` without `id` -> 400 (the snapshot is keyed by the page id, and
   *    the client's local doc can only be reconnected to a page it named itself).
   *  - `ydocState` that is not a complete Yjs update -> 400 (collab.decodeClientState).
   *
   * The body limit is raised for this route only: the contract lets `ydocState`
   * carry up to 8,000,000 base64 chars (a board with embedded images), which
   * Fastify's 1 MiB default would answer with a 413 before we ever looked at it.
   */
  app.post('/api/pages', { bodyLimit: 10 * 1024 * 1024 }, async (request, reply) => {
    if (request.body && typeof request.body === 'object' && 'id' in request.body) authzStore.invalid();
    const parsed = createPageBodySchema.safeParse(request.body);

    if (!parsed.success) authzStore.invalid();
    const body = parsed.data;

    if (body.kind === 'base' && body.base !== undefined && parseBaseConfig(body.base).error) authzStore.invalid();
    const result = await createPageRecorded(await authzActor(request), request.authUser!.id, body, resolveTextLanguage(request.authUser?.lang, request.headers['accept-language']));
    reply.status(result.repeated ? 200 : 201);

    return result.meta;
  });

  app.get('/api/pages/:id', async (request) => {
    const { id } = request.params as { id: string };
    const entry = await session.requirePageRole(request, id, 'viewer');
    const page = await buildPageDoc(entry, userViewer(request.authUser!));
    await recordContentRead(await auditRequest(request), [id]);

    return page;
  });

  /**
   * Replaces the file of a pdf/office page with a new version (multipart field
   * "file", same size limit and checks as the upload that created the page).
   * The page keeps its id, slug, place in the tree, links, stars and access;
   * a different extension (deck.pptx -> deck.pdf) renames the file and
   * rewrites incoming links, see server/filePages.ts. One commit per replace,
   * so the previous version stays restorable from the page history. Editor+
   * (a viewer gets 403); not available through share links.
   */
  app.post('/api/pages/:id/file', async (request) => {
    const { id } = request.params as { id: string };
    const entry = await session.requirePageRole(request, id, 'editor');
    session.requireWriteScope(request);

    if (entry.kind !== 'pdf' && entry.kind !== 'office' && entry.kind !== 'artifact') throw badRequest('page is not a file');
    const file = await request.file();

    if (!file) throw badRequest('no file uploaded (expected multipart field "file")');

    if (!/\.(pdf|html)$/i.test(file.filename) && !officeFormat(file.filename)) throw badRequest('expected a .pdf, .docx, .xlsx, .pptx or .html file');
    const buffer = await file.toBuffer();
    const ext = inspectFilePageUpload(file.filename, buffer);

    const user = request.authUser!;
    const result = await replaceFilePage(id, ext, buffer, { name: user.name, email: user.email });
    recordAudit(user.id, 'page.file.replaced', id, { from: result.previousPath, to: result.meta.path, size: buffer.length });
    const response: ReplaceFilePageResponse = { ...result.meta, previousRev: result.previousRev };

    return response;
  });

  app.get('/api/pages/:id/my-role', async (request) => {
    const { id } = request.params as { id: string };
    const entry = await session.requirePageRole(request, id, 'viewer');

    return { role: await session.effectivePageRole(request.authUser!, entry) };
  });
}
