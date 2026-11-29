import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { copyPageBodySchema, duplicatePageBodySchema, movePageBodySchema, renamePageBodySchema } from '../shared/contracts.js';
import type { PageMeta } from '../shared/contracts.js';
import * as storage from './storage.js';
import * as session from './auth/session.js';
import * as collab from './collab.js';
import * as forms from './forms/service.js';
import * as authzResources from './authorization/resources.js';
import { actorFrom as authzActor } from './authorization/identity.js';
import { liveCopyContent } from './content/liveCopyContent.js';
import { savedMeta } from './content/savedPage.js';
import { badRequest } from './errors.js';
import { parseBody } from './validate.js';
import { assertDemoAgentRootIntact } from './demo.js';
import { resolveCopyScope } from './copyScope.js';
import { findTrashItemId, recordPageChange, snapshotPageChange } from './pageChanges.js';

const renamePageSlugBodySchema = z.object({
  slug: z.string().min(1).max(storage.MAX_SLUG_LENGTH * 4),
});

/** Changes to a page's place or name in the tree: move, copy, duplicate, rename, slug, delete. */
export function registerPageStructureRoutes(app: FastifyInstance): void {
  app.post('/api/pages/:id/move', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseBody(movePageBodySchema, request.body);
    const entry = await session.requirePageRole(request, id, 'editor');
    assertDemoAgentRootIntact(request.authUser!, entry.relPath, 'Moving the .agent folder');
    const before = snapshotPageChange(entry);
    session.requireWriteScope(request);
    await session.requireAgentWriteAllowed(request.authUser!, entry.space, storage.normalizeDirParam(body.toParentPath));
    const author = { name: request.authUser!.name, email: request.authUser!.email };
    // Rewrites links broken by the new location and commits the move as one unit (collab.movePage).
    const result = await authzResources.movePageToPath(await authzActor(request), id, body.toParentPath, request.authUser!);
    const after = snapshotPageChange(await storage.requireEntry(id));

    if (before.path !== after.path) await recordPageChange(request.authUser!.id, 'page.move', id, entry.space, before, after);

    return result;
  });

  app.post('/api/pages/:id/copy', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = parseBody(copyPageBodySchema, request.body);
    const entry = await session.requirePageRole(request, id, 'viewer');
    await session.requireSpaceRole(request, body.toSpace, 'editor');
    session.requireWriteScope(request);
    await session.requireAgentWriteAllowed(request.authUser!, body.toSpace, storage.normalizeDirParam(body.toParentPath));

    // What this caller may not take along (pages page access hides from them, their private files, .agent) and whose the restricted copies become.
    const scope = await resolveCopyScope(request.authUser!, entry, body.includeChildren);
    const content = await liveCopyContent(entry);
    const result = await authzResources.createWrittenPage(await authzActor(request), body.toSpace, body.toParentPath, () => storage.copyPage(id, body.toSpace, body.toParentPath, content, body.includeChildren, scope));
    const after = snapshotPageChange(await storage.requireEntry(result.id));
    await recordPageChange(request.authUser!.id, 'page.copy', result.id, body.toSpace, undefined, after);
    reply.status(201);

    return result;
  });

  /**
   * "Duplicate" (the owner, 01.10.2026): the page copied next to itself, whole
   * subtree included — see storage.duplicatePage. The same gates as /copy with
   * the destination filled in: read the source, write where it sits.
   */
  app.post('/api/pages/:id/duplicate', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = parseBody(duplicatePageBodySchema, request.body ?? {});
    const entry = await session.requirePageRole(request, id, 'viewer');
    await session.requireSpaceRole(request, entry.space, 'editor');
    session.requireWriteScope(request);
    await session.requireAgentWriteAllowed(request.authUser!, entry.space, storage.duplicateParentPath(entry));

    const scope = await resolveCopyScope(request.authUser!, entry, true);
    const content = await liveCopyContent(entry);
    const result = await authzResources.createWrittenPage(await authzActor(request), entry.space, storage.duplicateParentPath(entry), () => storage.duplicatePage(id, content, body.title, scope));
    const after = snapshotPageChange(await storage.requireEntry(result.id));
    await recordPageChange(request.authUser!.id, 'page.copy', result.id, entry.space, undefined, after);
    reply.status(201);

    return result;
  });

  app.post('/api/pages/:id/rename', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseBody(renamePageBodySchema, request.body);
    const entry = await session.requirePageRole(request, id, 'editor');
    assertDemoAgentRootIntact(request.authUser!, entry.relPath, 'Renaming the .agent folder');
    const before = snapshotPageChange(entry);
    session.requireWriteScope(request);

    let result: PageMeta;

    if (entry.kind === 'doc') {
      if (!(await collab.applyH1Rename(id, body.title))) await storage.renameDocDirect(id, body.title);
      // Same rule as the live H1 edit: an auto-derived slug follows the title.
      await collab.maybeAutoRenameSlug(id, entry.title ?? null, body.title);
      result = await savedMeta(id, storage.toPageMeta(entry));
    } else if (entry.kind === 'table') {
      // A table has an H1 too, but it lives in the `head` of a structured
      // Y.Doc. applyH1Rename already knows how to update a live table without
      // racing the CRDT; if the room is not open, only the H1 in the file is rewritten directly.
      result = (await collab.applyH1Rename(id, body.title)) ? await savedMeta(id, storage.toPageMeta(entry)) : await storage.renameTableFile(id, body.title);
    } else if (entry.kind === 'pdf' || entry.kind === 'office' || entry.kind === 'artifact') {
      // A pdf/office page's title IS its filename (server/storage.ts's
      // titleFallback) — there is no separate title to edit; the slug-rename
      // endpoint (which renames the file itself) is the only way to change
      // what a pdf/office page is called.
      throw badRequest('a pdf/office page has no separate title — use the slug rename to change its filename');
    } else if (storage.isFreeNameKind(entry.kind)) {
      // (any valid one — spaces, Unicode), so renaming it is a file rename with the links, sidecar and commit of one.
      result = await collab.renamePageSlug(id, body.title);
    } else if (entry.kind === 'form') {
      // Round FORMS: a form's title is a frontmatter field, not an H1 — no
      // collab room to consult, always a direct write (storage.ts's own note).
      result = await storage.renameFormDirect(id, body.title);
      // Rename the paired table only when this actor may edit it.
      const formDoc = await storage.readFreshFormDoc(id);
      await forms.renamePairedTableBestEffort(entry, formDoc.table, body.title.trim(), await authzActor(request));
    } else {
      // Title only — the file itself (a board's slug) never moves; see
      // setBoardTitle's doc comment for the link-breaking bug this replaced.
      result = await storage.setBoardTitle(id, body.title);
    }

    const after = snapshotPageChange(await storage.requireEntry(id));

    if (storage.isFreeNameKind(entry.kind)) {
      if (before.path !== after.path) await recordPageChange(request.authUser!.id, 'page.slug', id, entry.space, before, after);
    } else if (before.title !== after.title) {
      await recordPageChange(request.authUser!.id, 'page.rename', id, entry.space, before, after);
    }

    return result;
  });

  /**
   * Round 22: change a page's SLUG (its file/directory basename, not its
   * title) — git-friendly renaming, distinct from /rename above (which only
   * ever edits the H1/filename-from-title and never touches incoming
   * links). Rewrites every incoming relative/`[[` link across the space and
   * lands as one dedicated commit; see collab.renamePageSlug's doc comment
   * for the full mechanics. 409 on a name collision, 400 on an invalid slug
   * (collab.renamePageSlug -> storage.renamePageSlug -> storage.validateSlug
   * throws before anything on disk moves).
   */
  app.post('/api/pages/:id/slug', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseBody(renamePageSlugBodySchema, request.body);
    const entry = await session.requirePageRole(request, id, 'editor');
    assertDemoAgentRootIntact(request.authUser!, entry.relPath, 'Renaming the .agent folder');
    const before = snapshotPageChange(entry);
    session.requireWriteScope(request);
    const author = { name: request.authUser!.name, email: request.authUser!.email };
    const result = await authzResources.renamePage(await authzActor(request), id, body.slug, request.authUser!);
    const after = snapshotPageChange(await storage.requireEntry(id));

    if (before.path !== after.path) await recordPageChange(request.authUser!.id, 'page.slug', id, entry.space, before, after);

    return result;
  });

  app.delete('/api/pages/:id', async (request) => {
    const { id } = request.params as { id: string };
    const entry = await session.requirePageRole(request, id, 'editor');
    assertDemoAgentRootIntact(request.authUser!, entry.relPath, 'Deleting the .agent folder');
    session.requireWriteScope(request);
    const before = snapshotPageChange(entry);
    // Trash round: the session user's id becomes trash_items.deleted_by ("who deleted it").
    await authzResources.remove(await authzActor(request), id, request.authUser!);
    // Personal history (undo): attach the trash record that deletePage has
    // just created above, so that undoPageChange can restore the page through
    // trash.restoreTrashItem. A missing id (the INSERT into trash_items did
    // not fail but has not been committed yet) must not break the response itself.
    const trashItemId = await findTrashItemId(id);

    if (trashItemId) {
      await recordPageChange(request.authUser!.id, 'page.delete', id, entry.space, before, { ...before, trashItemId });
    }

    return { ok: true };
  });
}
