import type { FastifyInstance } from 'fastify';
import type { PageDoc, PageLinkRef, PublicPageLinks, ShareLinkInfo, SharedPagePayload } from '../shared/contracts.js';
import * as storage from './storage.js';
import * as session from './auth/session.js';
import * as indexRead from './indexV2/read.js';
import * as shares from './shares.js';
import { buildPageDoc } from './pageDoc.js';
import { resolveShareScope } from './export/shareScope.js';
import { subtreeFromCollected } from './export/collect.js';
import { shareMayReadFile } from './fileAccess.js';
import { requestOrigin } from './requestOrigin.js';
import { notFound } from './errors.js';
import { queryString } from './validate.js';

export function registerPageShareRoutes(app: FastifyInstance): void {
  // --- Share links (round 8) -----------------------------------------------

  // Cookie-only, all four: a share link IS a credential (ShareLinkInfo.url
  // embeds the live token, and an `edit` token writes the page as a guest,
  // outside any PAT scope and under a different audit identity). Same
  // reasoning as the invite routes below — security review F-03 found a
  // `scopes: ['read']` token of an editor reading back live edit URLs here.
  app.get('/api/pages/:id/shares', async (request) => {
    const { id } = request.params as { id: string };
    session.requireCookieAuth(request);
    await session.requirePageRole(request, id, 'editor');
    const list: ShareLinkInfo[] = await shares.listSharesForPage(id, requestOrigin(request));

    return { shares: list };
  });
}


/**
 * Public (round 8): no session needed at all — registered in index.ts's
 * PUBLIC scope alongside /api/auth/*, never the protected one. A share
 * token grants access to exactly the ONE page it was created for; nothing
 * here ever touches a space-level or instance-level permission.
 */
export function registerPublicShareRoutes(app: FastifyInstance): void {
  app.get('/api/share/:token', async (request, reply): Promise<SharedPagePayload> => {
    const { token } = request.params as { token: string };
    // R23 tail (child navigation): resolveShareScope instead of the old
    // resolveShareToken + getEntry pair — same resolve path (revoked/unknown/
    // page-gone all come back undefined and 404 identically, so revocation
    // still kills the root AND every child fetch instantly), plus the
    // collected subtree this payload now carries.
    const scope = await resolveShareScope(token);

    if (!scope) throw notFound('share link');
    const { share } = scope;

    // Search engines must never index a page reachable only because someone has
    // the secret link — this is "unlisted", not "public".
    reply.header('X-Robots-Tag', 'noindex');

    /**
     * `?page=<id>` (R23 tail): the same payload with a CHILD of the shared
     * subtree as `page`, so a human can OPEN the pages the token already
     * collates. Membership is `collected.ids` — the index-based set behind
     * shareGrantsPage (shareScope.ts), never a path-prefix comparison, so
     * `foo-bar.md` does not pass as a child of `foo.md`. A token without
     * includeChildren has only its own page in the set, and any miss is the
     * same non-probing 404 as an unknown token (never a 403: a public
     * endpoint must not let a prober distinguish "real token, page outside
     * its scope" from "no such token").
     */
    const requestedId = queryString(request.query, 'page');
    let entry = scope.root;
    let mode = share.mode;

    if (requestedId && requestedId !== scope.root.id) {
      if (!scope.collected.ids.has(requestedId)) throw notFound('share link');
      const childEntry = await storage.getEntry(requestedId);

      if (!childEntry) throw notFound('share link'); // indexed a moment ago, deleted since
      entry = childEntry;
      // Children through a share are READ-ONLY by construction, whatever the
      // token's mode: the collab WS gate (server/collab.ts) grants a share
      // token exactly its own page's room, and PUT /api/share/:token/board
      // writes the token's own page — an "edit" child payload would promise a
      // surface that either cannot connect or, worse for boards, would save
      // over the ROOT page. The mode field stays honest instead.
      mode = 'view';
    }

    const spaceInfo = await storage.getSpaceInfo(entry.space);
    const spaceName = spaceInfo?.name ?? entry.space;

    const page: PageDoc = await buildPageDoc(entry, { kind: 'share', pageIds: scope.collected.ids });

    const payload: SharedPagePayload = { mode, page, spaceName };

    if (share.includeChildren) {
      // Attached on EVERY payload of a subtree token (root and child alike),
      // so the guest's navigation survives opening a child. Absent otherwise —
      // old clients and single-page shares see the exact pre-R23-tail shape.
      payload.children = subtreeFromCollected(scope.collected);
      payload.rootPageId = scope.root.id;
    }

    return payload;
  });

  /**
   * The FILE links of a shared page (`![[diagram.png]]` found in `attachments/`, `![[spec.pdf]]`), for the reading view
   * and the live editor of a guest: what was written -> where the file is. Nothing else leaves: no page link, no id, no
   * line context, and only a file the share itself may read (the same decision as GET /files/...?share=), so a by-name
   * target outside the share's scope stays as written (and 403s as before). The page is the token's own or, with
   * includeChildren, a member of its collected set - any other id is the same 404 as an unknown token.
   */
  app.get('/api/share/:token/links', async (request, reply): Promise<PublicPageLinks> => {
    const { token } = request.params as { token: string };
    const scope = await resolveShareScope(token);

    if (!scope) throw notFound('share link');
    reply.header('X-Robots-Tag', 'noindex');
    const pageId = queryString(request.query, 'page') || scope.root.id;

    if (!scope.collected.ids.has(pageId)) throw notFound('share link');
    const all = await indexRead.getPageLinks(pageId, { kind: 'user', userId: '00000000-0000-0000-0000-000000000000', isInstanceAdmin: true });
    const links: PageLinkRef[] = [];

    for (const link of all) {
      const isFile = link.kind === 'asset' || (link.kind === 'page' && !/\.md$/i.test(link.targetPath) && /\.[a-z0-9]+$/i.test(link.targetPath));

      if (!isFile || !link.targetPath) continue;

      if (!(await shareMayReadFile(scope, scope.root.space, link.targetPath))) continue;
      links.push({ ...link, kind: 'asset', targetPageId: null, fragment: null, fragmentKind: null, fragmentResolved: null, displayText: null, context: '' });
    }

    return { links };
  });


}
