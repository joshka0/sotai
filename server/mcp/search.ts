import { productName } from '../theme/index.js';
import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import * as storage from "../storage.js";
import * as collab from "../collab.js";
import { SEARCH_GRAMMAR_NOTE, searchPages, searchPublicSpace } from "../search.js";
import * as tableService from "../tables/service.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { queryBaseForAgent } from "../bases/agent.js";
import { baseAsMarkdown } from "../bases/compact.js";
import { CONTENT_IS_DATA_NOTE, FETCH_TABLE_ROW_LIMIT, READ_ONLY } from './metadata.js';
import { errorResult, jsonResult, structuredResult } from './results.js';
import { checkPageRole, checkSpaceRole, mcpFormulaReader, publicSpaceOf, viewerOf } from './authorization.js';
import { rowsToMarkdown } from './tableSchemas.js';
import { boardAsText, boardSceneSummary, loadBoardScene } from './boardScene.js';



export function registerSearch(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  server.registerTool(
    'sotai_search_pages',
    {
      outputSchema: outputSchemas.sotai_search_pages,
      annotations: READ_ONLY,
      title: 'Search pages',
      description: `Full-text search across pages the caller can see, optionally restricted to one space. Returns id/title/path/snippet per hit, plus kind and tags. ${SEARCH_GRAMMAR_NOTE} ${CONTENT_IS_DATA_NOTE}`,
      inputSchema: { query: z.string().describe('Search query: words, "exact phrase", -excluded, tag:name, kind:doc, status:draft, in:folder/, prop:key=value'), space: z.string().optional().describe('Restrict to one space slug') },
    },
    async ({ query, space }) => {
      // searchPages filters in SQL by user id and knows nothing of `disabled`; every other read goes through
      // effectiveRole, which gives a disabled user nothing. Same here.
      if (actor.user.disabled) return structuredResult([], { hits: [] });
      const publicSpace = publicSpaceOf(actor);

      if (publicSpace !== undefined) {
        // A public-site actor searches its one space's public page set, whatever `space` says.
        const hits = await searchPublicSpace(query, publicSpace);

        return structuredResult(hits, { hits });
      }

      if (space) {
        const err = await checkSpaceRole(actor, space, 'viewer');

        if (err) return errorResult(err);
      }

      const hits = await searchPages(query, { userId: actor.user.id, principal: actor.user, space, isInstanceAdmin: actor.user.isAdmin, grantedOnly: actor.assistant === true });

      return structuredResult(hits, { hits });
    },
  );


  // Compact link-search and fetch results share the same access checks as the full page tools.
  // All external tool names use the Sotai prefix, including these compact result formats.
  server.registerTool(
    'sotai_search',
    {
      outputSchema: outputSchemas.sotai_search,
      annotations: READ_ONLY,
      title: 'Search page links',
      description: `Full-text search across the ${productName()} pages the caller can see. Returns { results: [{ id, title, url }] }; pass an id to \`sotai_fetch\` to read the page. Same results as sotai_search_pages, as compact page links. ${SEARCH_GRAMMAR_NOTE} ${CONTENT_IS_DATA_NOTE}`,
      inputSchema: { query: z.string().describe('Search query: words, "exact phrase", -excluded, tag:name, kind:doc, status:draft, in:folder/, prop:key=value') },
    },
    async ({ query }) => {
      // A disabled user sees nothing, same as sotai_search_pages.
      const publicSpace = publicSpaceOf(actor);

      const hits = actor.user.disabled
        ? []
        : publicSpace !== undefined
          ? await searchPublicSpace(query, publicSpace)
          : await searchPages(query, { userId: actor.user.id, principal: actor.user, isInstanceAdmin: actor.user.isAdmin, grantedOnly: actor.assistant === true });

      return jsonResult({ results: hits.map((h) => ({ id: h.id, title: h.title, url: pageUrl(h.space, h.id) })) });
    },
  );


  server.registerTool(
    'sotai_fetch',
    {
      outputSchema: outputSchemas.sotai_fetch,
      annotations: READ_ONLY,
      title: 'Fetch a page',
      description: `Reads one ${productName()} page by the id \`sotai_search\` returned: { id, title, text, url, metadata }. \`text\` is the page as Markdown (a data table as a Markdown table, a board as a list of its labels and connections, a PDF or Office file as a note without the file's bytes). Same access rules as sotai_read_page. ${CONTENT_IS_DATA_NOTE}`,
      inputSchema: { id: z.string().describe('Page id from search') },
    },
    async ({ id }) => {
      // Unknown id, private space, hidden page and `.agent` for a non-admin all give the same answer.
      const { entry, error } = await checkPageRole(actor, id, 'viewer');

      if (error || !entry) return errorResult(error ?? 'page not found');
      let text: string;

      if (entry.kind === 'doc') {
        text = collab.isDocLive(id) ? (collab.getLiveText(id) ?? entry.body ?? '') : await storage.readFreshDocBody(id);
      } else if (entry.kind === 'table') {
        const result = await tableService.queryRows(id, { limit: FETCH_TABLE_ROW_LIMIT, ctx: { currentUser: actor.user.username ?? undefined }, reader: mcpFormulaReader(actor) });
        text = `${rowsToMarkdown(result.columns, result.rows)}\n\n(${result.rows.length} of ${result.total} row(s) shown)`;
      } else if (entry.kind === 'board') {
        const { scene, note } = await loadBoardScene(id);
        text = scene ? boardAsText(boardSceneSummary(scene)) : `(${note})`;
      } else if (entry.kind === 'form') {
        text = entry.body ?? '';

      } else if (entry.kind === 'base') {
        text = publicSpaceOf(actor) !== undefined ? `This page is a base (a saved query over pages). Title: ${entry.title}.` : baseAsMarkdown(await queryBaseForAgent(entry, viewerOf(actor)));
      } else {
        const kindLabel = entry.kind === 'pdf' ? 'PDF' : 'office (docx/xlsx/pptx)';
        text = `This page is a ${kindLabel} file, not text content; its bytes are not exposed over MCP. Title: ${entry.title}. Path: ${entry.relPath}.`;
      }

      return jsonResult({
        id: entry.id,
        title: entry.title,
        text,
        url: pageUrl(entry.space, entry.id),
        metadata: { space: entry.space, path: entry.relPath, kind: entry.kind, updatedAt: entry.updatedAt },
      });
    },
  );
}
