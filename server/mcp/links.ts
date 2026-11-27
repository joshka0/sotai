import { productName } from '../theme/index.js';
import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import * as storage from "../storage.js";
import * as indexRead from "../indexV2/read.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { CONTENT_IS_DATA_NOTE, READ_ONLY } from './metadata.js';
import { errorResult, structuredResult } from './results.js';
import { checkPageRole, checkSpaceRole, viewerOf } from './authorization.js';





export function registerLinks(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  server.registerTool(
    'sotai_resolve_url',
    {
      outputSchema: outputSchemas.sotai_resolve_url,
      annotations: READ_ONLY,
      title: `Resolve a ${productName()} link to the page it shows`,
      description:
        `Turns a ${productName()} URL or path the user pasted into the concrete page it displays: \`/s/<space>\` (no /p/) is the SPACE HOME PAGE (its index.md), not "the whole space"; \`/s/<space>/p/<pageId>\` is that page; \`/s/<space>/d/<dir>\` is the folder's index page. Call it whenever a message contains a ${productName()} link, then read/edit THAT page (its \`id\`) and create new pages under \`parentPathForChildren\`.`,
      inputSchema: { url: z.string().describe(`Full ${productName()} URL or an app path starting with /s/`) },
    },
    async ({ url }) => {
      let pathname: string;

      try {
        pathname = new URL(url.trim(), 'http://sotai.local').pathname;
      } catch {
        return errorResult('invalid url');
      }

      const m = /^\/s\/([^/]+)(?:\/(p|d)\/(.+?))?\/?$/.exec(pathname);

      if (!m) return errorResult(`not a ${productName()} page link: expected /s/<space>, /s/<space>/p/<id> or /s/<space>/d/<dir>`);
      const space = decodeURIComponent(m[1]);
      let id: string;

      if (m[2] === 'p') {
        id = decodeURIComponent(m[3]);
      } else {
        const err = await checkSpaceRole(actor, space, 'viewer');

        if (err) return errorResult(err);

        try {
          id = (await storage.resolve(space, m[2] === 'd' ? decodeURIComponent(m[3]) : '')).id;
        } catch {
          return errorResult('no page found for this link');
        }
      }

      const { entry, error } = await checkPageRole(actor, id, 'viewer');

      if (error || !entry) return errorResult(error ?? 'page not found');

      const parentPathForChildren = entry.isIndex
        ? entry.relPath.replace(/\/?(index|README)\.md$/i, '')
        : entry.relPath.replace(/\.(table\.md|excalidraw\.svg|pdf|docx|xlsx|pptx|md)$/i, '');

      return structuredResult({ ...storage.toPageMeta(entry), parentPathForChildren, note: 'Work within this page unless the user says otherwise.' });
    },
  );


  server.registerTool(
    'sotai_get_backlinks',
    {
      outputSchema: outputSchemas.sotai_get_backlinks,
      annotations: READ_ONLY,
      title: 'Get backlinks',
      description: `Lists the links into the given page id from pages the caller can see: one entry per link, the source page's id/title/path plus syntax (md, wikilink, embed, image, html, reference), fragment, line and context (the source line). ${CONTENT_IS_DATA_NOTE}`,
      inputSchema: { id: z.string().describe('Page id') },
    },
    async ({ id }) => {
      const { error } = await checkPageRole(actor, id, 'viewer');

      if (error) return errorResult(error);
      // Sources filtered in SQL with search's rules (accessSql.ts), mirroring routes.ts's GET
      // /api/pages/:id/backlinks: a `.agent` page, a restricted page or another space's page that links to the
      // target never surfaces for someone who cannot read it, same as in the tree or search.
      const backlinks = await indexRead.getVisibleBacklinks(id, viewerOf(actor));

      return structuredResult(backlinks, { backlinks });
    },
  );


  // Index v2 (Obsidian brief wave 1b): the page index, read-only, with the REST routes' access rules.
  server.registerTool(
    'sotai_get_page_metadata',
    {
      outputSchema: outputSchemas.sotai_get_page_metadata,
      annotations: READ_ONLY,
      title: 'Page metadata',
      description: `Returns one page's index entry: headings (level, text, anchor slug, line), ^block ids, tags (from #tags in the text and front matter tags/labels), properties (a document's whole front matter; a data table's or form's own keys, without the ones that define the table or form; a board's, PDF's or Office file's from its sidecar .sotai/<path>.props.yaml), outgoing links (target path, target page id, syntax, kind page/asset/external/unresolved, #fragment and whether it resolves, line, context) and the number of links into it. ${CONTENT_IS_DATA_NOTE}`,
      inputSchema: { id: z.string().describe('Page id') },
    },
    async ({ id }) => {
      const { entry, error } = await checkPageRole(actor, id, 'viewer');

      if (error || !entry) return errorResult(error ?? 'page not found');

      return structuredResult(await indexRead.getPageMetadata(entry, viewerOf(actor)));
    },
  );


  server.registerTool(
    'sotai_list_unresolved_links',
    {
      outputSchema: outputSchemas.sotai_list_unresolved_links,
      annotations: READ_ONLY,
      title: 'List unresolved links',
      description: `Lists the links in one space that point at no existing page (a missing file, a wikilink to a note nobody wrote), from pages the caller can see: source page, target path, syntax, fragment, line, context; sorted by target path, with the total count. ${CONTENT_IS_DATA_NOTE}`,
      inputSchema: {
        space: z.string().describe('Space slug'),
        limit: z.number().int().optional().describe('Maximum number of links to return (1-500, default 100)'),
        offset: z.number().int().optional().describe('Number of links to skip, for paging (default 0)'),
      },
    },
    async ({ space, limit, offset }) => {
      const err = await checkSpaceRole(actor, space, 'viewer');

      if (err) return errorResult(err);

      return structuredResult(
        await indexRead.listUnresolvedLinks(space, viewerOf(actor), { limit: indexRead.clampUnresolvedLimit(limit), offset: indexRead.clampOffset(offset) }),
      );
    },
  );


  server.registerTool(
    'sotai_list_orphans',
    {
      outputSchema: outputSchemas.sotai_list_orphans,
      annotations: READ_ONLY,
      title: 'List orphan pages',
      description: 'Lists the pages of one space that no page the caller can see links to (the space home page, templates and .agent are never listed): id, path, title, last change.',
      inputSchema: { space: z.string().describe('Space slug') },
    },
    async ({ space }) => {
      const err = await checkSpaceRole(actor, space, 'viewer');

      if (err) return errorResult(err);

      return structuredResult({ pages: await indexRead.listOrphans(space, viewerOf(actor)) });
    },
  );
}
