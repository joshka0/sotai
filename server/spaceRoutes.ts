import type { FastifyInstance } from 'fastify';
import { createSpaceBodySchema, AGENT_FOLDER, officeFormat } from '../shared/contracts.js';
import type { PageMeta, SpaceInfo, TreeNode, SpaceTagsResponse, GraphResponse, UnresolvedLinksResponse, OrphansResponse } from '../shared/contracts.js';
import * as storage from './storage.js';
import * as session from './auth/session.js';
import * as binaryPages from './content/binaryPages.js';
import * as indexRead from './indexV2/read.js';
import * as graph from './graph.js';
import * as authzResources from './authorization/resources.js';
import { actorFrom as authzActor } from './authorization/identity.js';
import { userViewer } from './authorization/visibility.js';
import { readablePageCounts } from './authorization/pageCounts.js';
import { reportsForSpaces } from './importJobs.js';
import { inspectFilePageUpload } from './filePages.js';
import { badRequest } from './errors.js';
import { parseBody, queryString } from './validate.js';
import { assertNotDemo } from './demo.js';
import { recordPageChange, snapshotPageChange } from './pageChanges.js';
import { spaceMyAccess } from './authorization/myAccess.js';

/**
 * Builds `SpaceInfo.agentRules` for one space (owner report, 22.09.2026: a
 * viewer had no sign that space rules even exist). `used`/`pages` go to
 * every member — `pages` is only ever a count, nothing from inside `.agent`
 * a non-admin isn't already allowed to know. `path` (the link target GET
 * /api/spaces's caller uses to open the section) is included ONLY when
 * `canAdminister` is true, same gate as canAdministerSpace elsewhere.
 * Pulled out as a pure function so the viewer-vs-admin shape is unit
 * testable without a running Fastify app or a DB — see routes.test.ts.
 */
export function buildAgentRulesInfo(pages: number, canAdminister: boolean): NonNullable<SpaceInfo['agentRules']> {
  return { used: pages > 0, pages, ...(canAdminister ? { path: AGENT_FOLDER } : {}) };
}

/** The space list, space creation, and the space-wide reads: index, graph, tree, templates, and file upload. */
export function registerSpaceRoutes(app: FastifyInstance): void {
  app.get('/api/spaces', async (request) => {
    const user = request.authUser!;
    const myRoles = await session.membershipsFor(user);
    const allSpaces = await storage.listSpaces();
    const memberSpaces = allSpaces.filter((s) => s.slug in myRoles);
    // `.agent/**` rules (22.09.2026): `used`/`pages` go to EVERY member (a
    // count, never content or paths from inside `.agent`). `path` stays
    // admin-only, the canAdministerSpace rule (instance admin, or an explicit
    // 'admin' membership; membershipsFor's implicit grant never reaches it).
    const adminSlugs = new Set(memberSpaces.filter((s) => user.isAdmin || myRoles[s.slug] === 'admin').map((s) => s.slug));
    const agentCounts = await storage.countAgentPages(memberSpaces.map((s) => s.slug));
    const importReports = await reportsForSpaces(memberSpaces.map(s => s.slug), user.id, user.isAdmin);
    // Same "only while actually conflicted" gate as buildAdminSpacesList —
    // this list is polled (Sidebar/ConflictBanner/SpaceSwitcher all share
    // the ['spaces'] query), so a `git grep` per space would be wasted work
    // for the overwhelming majority that aren't conflicted.
    const pageCounts = await readablePageCounts(user, memberSpaces.filter(s => myRoles[s.slug] !== 'guest').map(s => s.slug));

    const spaces: SpaceInfo[] = memberSpaces.map((s): SpaceInfo => {
      if (myRoles[s.slug] === 'guest') return { slug: s.slug, name: s.name, myRole: 'guest' };
      // The page count is what this user may read: restricted pages are not counted.
      const info: SpaceInfo = { ...s, pageCount: pageCounts.get(s.slug) ?? 0, myRole: myRoles[s.slug] };
      // The ignore list names folders of the repository: space admins only (the effective `lightFootprint` flag is not a secret).
      info.agentRules = buildAgentRulesInfo(agentCounts.get(s.slug) ?? 0, adminSlugs.has(s.slug));
      const report = importReports.get(s.slug);

      if (report) info.importJobId = report;

      return info;
    });

    return { spaces, firstRun: user.isAdmin && allSpaces.length === 0 };
  });

  app.post('/api/spaces', async (request, reply) => {
    assertNotDemo('Creating a space');
    const body = parseBody(createSpaceBodySchema, request.body);
    const created = await authzResources.createSpace(await authzActor(request), request.authUser!, body.name, body.template);
    reply.status(201);

    return created;
  });

  // Index v2 (Obsidian brief wave 1b): space-wide reads of the page index, viewer+, filtered in SQL to the pages
  // the caller may read (accessSql.ts) — counts and lists never include a closed page.
  app.get('/api/spaces/:space/tags', async (request) => {
    const { space } = request.params as { space: string };
    await session.requireReadableSpace(request, space);
    const response: SpaceTagsResponse = { tags: await indexRead.listSpaceTags(space, userViewer(request.authUser!)) };

    return response;
  });

  app.get('/api/spaces/:space/unresolved-links', async (request) => {
    const { space } = request.params as { space: string };
    await session.requireReadableSpace(request, space);
    const limit = indexRead.clampUnresolvedLimit(queryString(request.query, 'limit'));
    const offset = indexRead.clampOffset(queryString(request.query, 'offset'));
    const response: UnresolvedLinksResponse = await indexRead.listUnresolvedLinks(space, userViewer(request.authUser!), { limit, offset });

    return response;
  });

  app.get('/api/spaces/:space/orphans', async (request) => {
    const { space } = request.params as { space: string };
    await session.requireReadableSpace(request, space);
    const response: OrphansResponse = { pages: await indexRead.listOrphans(space, userViewer(request.authUser!)) };

    return response;
  });

  // Graph view (16.10.2026): the space's links as nodes and edges, viewer+, filtered in SQL with the same rules
  // (server/graph.ts) — a page the caller cannot open is never a node, and a link to it is not drawn at all.
  app.get('/api/spaces/:space/graph', async (request) => {
    const { space } = request.params as { space: string };
    await session.requireReadableSpace(request, space);
    const q = request.query as Record<string, unknown>;
    const response: GraphResponse = await graph.getSpaceGraph(space, userViewer(request.authUser!), graph.parseGraphOptions(q), graph.clampGraphLimit(q?.limit));

    return response;
  });

  app.get('/api/spaces/:space/tree', async (request) => {
    const { space } = request.params as { space: string };
    await session.requireReadableSpace(request, space);
    const allowed = await session.readablePageIds(request.authUser!, space);
    const tree: TreeNode[] = await storage.getTree(space, allowed, await session.readableFolderIds(request.authUser!,space));

    return { tree };
  });

  // Guest UX: the caller's space role, or for a guest their top-level entries with role and create (ADR 0038).
  app.get('/api/spaces/:space/my-access', async (request) => {
    const { space } = request.params as { space: string };

    return spaceMyAccess(request, space);
  });

  app.get('/api/spaces/:space/templates', async (request) => {
    const { space } = request.params as { space: string };
    await session.requireSpaceRole(request, space, 'viewer');
    const templates: PageMeta[] = await storage.listTemplates(space);

    return { templates };
  });

  /**
   * Uploads a pdf/docx/xlsx/pptx as a new page — the ONLY way a pdf/office
   * page is created other than a scan finding one already in the repo
   * (storage.createPage rejects kind:'pdf'/'office' outright, see its own
   * doc comment). Guard mirrors POST /api/pages exactly (editor+ on the
   * space, write scope) since this is, from a permissions standpoint,
   * exactly that: creating a page in a parent directory.
   *
   * Round OFFICE: this was `/api/spaces/:space/pdf`, pdf-only. One route now
   * covers all four extensions — a docx/xlsx/pptx is, from this route's own
   * standpoint, exactly the same operation a pdf upload already was (write
   * the bytes verbatim, let the next scan index them), so a second route
   * would only have duplicated this one's body.
   *
   * Multipart field "file" (same convention as the asset upload above);
   * optional field "parentPath" (a plain text field alongside it, read off
   * `file.fields` — @fastify/multipart buffers a field that arrives before
   * the file part it shares a body with) is the parent directory, same
   * meaning as createPageBodySchema's own `parentPath` ("" for the space
   * root when omitted).
   *
   * The global multipart size limit (server/index.ts: 50MB) already covers
   * this route — no separate raise needed.
   */
  app.post('/api/spaces/:space/file', async (request, reply) => {
    const { space } = request.params as { space: string };
    await session.requireSpaceRole(request, space, 'editor');
    session.requireWriteScope(request);
    const file = await request.file();

    if (!file) throw badRequest('no file uploaded (expected multipart field "file")');
    const parentPathField = file.fields.parentPath;
    const parentPathValue = !Array.isArray(parentPathField) && parentPathField?.type === 'field' ? parentPathField.value : undefined;
    const parentPath = typeof parentPathValue === 'string' ? parentPathValue : '';

    // Name and magic-byte checks are shared with the replace route (filePages.ts).
    if (!/\.(pdf|html)$/i.test(file.filename) && !officeFormat(file.filename)) throw badRequest('expected a .pdf, .docx, .xlsx, .pptx or .html file');
    const buffer = await file.toBuffer();
    const ext = inspectFilePageUpload(file.filename, buffer);

    const meta = await authzResources.createWrittenPage(await authzActor(request), space, parentPath, () => binaryPages.uploadFilePage(space, parentPath, file.filename, ext, buffer));
    const after = snapshotPageChange(await storage.requireEntry(meta.id));
    await recordPageChange(request.authUser!.id, 'page.create', meta.id, space, undefined, after);
    reply.status(201);

    return meta;
  });
}
