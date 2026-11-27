import type { FastifyInstance } from 'fastify';
import type { EmbedPayload, GraphResponse, PageMetadata } from '../shared/contracts.js';
import * as storage from './storage.js';
import * as session from './auth/session.js';
import * as indexRead from './indexV2/read.js';
import * as graph from './graph.js';
import { requestFrom as auditRequest } from './authorization/identity.js';
import { recordContentRead } from './authorization/readAudit.js';
import { userViewer } from './authorization/visibility.js';
import { buildEmbed, parseEmbedDepth } from './embed.js';
import { queryString } from './validate.js';

/** Reads of what the index derives from one page: backlinks, graph, metadata, embed, subtree. */
export function registerPageIndexRoutes(app: FastifyInstance): void {
  app.get('/api/pages/:id/backlinks', async (request) => {
    const { id } = request.params as { id: string };
    // viewer+ on the TARGET; the SOURCES are filtered in SQL (accessSql.ts, search's rules) so a source page the
    // caller can't read never leaks its title/existence. One entry per link, with its syntax/fragment/line/context.
    await session.requirePageRole(request, id, 'viewer');
    const backlinks = await indexRead.getVisibleBacklinks(id, userViewer(request.authUser!));

    return { backlinks };
  });

  /** Graph view: the neighbourhood of a page — `?depth=1..3&direction=both|in|out` plus the space route's options. */
  app.get('/api/pages/:id/graph', async (request) => {
    const { id } = request.params as { id: string };
    const entry = await session.requirePageRole(request, id, 'viewer');
    const q = request.query as Record<string, unknown>;

    const response: GraphResponse = await graph.getLocalGraph({ id: entry.id, space: entry.space }, userViewer(request.authUser!), {
      depth: graph.clampDepth(q?.depth),
      direction: graph.parseDirection(q?.direction),
      options: graph.parseGraphOptions(q),
      limit: graph.clampGraphLimit(q?.limit),
    });

    return response;
  });

  /** Index v2: the page's headings, ^blocks, tags, front matter, typed links and visible backlink count (PageMetadata). */
  app.get('/api/pages/:id/meta', async (request) => {
    const { id } = request.params as { id: string };
    const entry = await session.requirePageRole(request, id, 'viewer');
    const meta: PageMetadata = await indexRead.getPageMetadata(entry, userViewer(request.authUser!));
    await recordContentRead(await auditRequest(request), [id]);

    return meta;
  });

  /**
   * Wave 2 (Obsidian): an embedded note for the reading view's `![[Note#Heading]]` — the whole page, a heading
   * section or a `^block`, as markdown (server/embed.ts). viewer+ on the EMBEDDED page, exactly like reading it
   * (requirePageRole: `.agent` for admins only, a restricted page for its granted people). 400 for a non-document
   * or a `depth` outside 1..EMBED_MAX_DEPTH, 404 `fragment not found`.
   */
  app.get('/api/pages/:id/embed', async (request): Promise<EmbedPayload> => {
    const { id } = request.params as { id: string };
    const entry = await session.requirePageRole(request, id, 'viewer');
    parseEmbedDepth(queryString(request.query, 'depth'));
    const embed = await buildEmbed(entry, queryString(request.query, 'fragment') || null);
    await recordContentRead(await auditRequest(request), [id]);

    return embed;
  });

  /**
   * PROD BUG (round 25): web/src/markdown/PageTree.tsx — the `::pagetree`
   * directive's renderer — has fetched this endpoint since round 13, and the
   * server never had it. Its catch-all degradation ("any failure looks the
   * same from here") turned every 404 into "no child pages", so the directive
   * was broken on EVERY page of the instance, silently. viewer+ on the page's
   * own space, same gate as /backlinks next to it; the subtree never crosses
   * into another space, so there is nothing further to filter.
   */
  app.get('/api/pages/:id/subtree', async (request) => {
    const { id } = request.params as { id: string };
    const entry = await session.requirePageRole(request, id, 'viewer');
    const depth = storage.clampSubtreeDepth(queryString(request.query, 'depth'));
    const children = await storage.getSubtree(entry, depth, await session.readablePageIds(request.authUser!, entry.space));

    return { children };
  });
}
