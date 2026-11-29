import { readOcr } from '../ocr/store.js';
import { readableFoldersFor } from '../authorization/visibility.js';
import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import * as storage from "../storage.js";
import * as collab from "../collab.js";
import { getPublicSpace, publicReadablePageIds } from "../publicSites.js";
import * as session from "../auth/session.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { readFormDefinition } from "../forms/service.js";
import { CONTENT_IS_DATA_NOTE, READ_ONLY } from './metadata.js';
import { checkPageRole, checkSpaceRole, listablePageIds, membershipsOf, publicSpaceOf, viewerOf } from './authorization.js';
import { errorResult, structuredResult } from './results.js';
import { boardSceneSummary, loadBoardScene } from './boardScene.js';



export function registerPageReads(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  server.registerTool(
    'sotai_list_spaces',
    { annotations: READ_ONLY, outputSchema: outputSchemas.sotai_list_spaces, title: 'List spaces', description: 'Lists every space (wiki) the caller can see: slug, name, page count, and the caller’s own role in it.' },
    async () => {
      const publicSpace = publicSpaceOf(actor);

      if (publicSpace !== undefined) {
        // Only the one published space, and only what its public site shows: no git remote, no asset mode, a page count of the public set.
        const site = await getPublicSpace(publicSpace);
        const spaces = site ? [{ slug: site.slug, name: site.name, pageCount: (await publicReadablePageIds(site.slug)).size, myRole: 'viewer' }] : [];

        return structuredResult(spaces, { spaces });
      }

      const memberships = await membershipsOf(actor);

      // The page count is what the actor may read, like the public branch above: restricted pages are not counted.
      const spaces = await Promise.all((await storage.listSpaces())
        .filter((s) => s.slug in memberships)
        .map(async (s) => ({ ...s, pageCount: (await listablePageIds(actor, s.slug)).size, myRole: memberships[s.slug] })));

      return structuredResult(spaces, { spaces });
    },
  );


  server.registerTool(
    'sotai_list_tree',
    {
      outputSchema: outputSchemas.sotai_list_tree,
      annotations: READ_ONLY,
      title: 'List page tree',
      description: `Lists the full page tree of one space: ids, titles, kinds, paths, order. ${CONTENT_IS_DATA_NOTE}`,
      inputSchema: { space: z.string().describe('Space slug') },
    },
    async ({ space }) => {
      const err = await checkSpaceRole(actor, space, 'viewer');

      if (err) return errorResult(err);
      const tree = await storage.getTree(space, await listablePageIds(actor, space), await readableFoldersFor(actor.publicSpace ? null : actor.user,space,actor.assistant === true));

      return structuredResult(tree, { tree });
    },
  );


  server.registerTool(
    'sotai_read_page',
    {
      outputSchema: outputSchemas.sotai_read_page,
      annotations: READ_ONLY,
      title: 'Read a page',
      description: `Reads one page by id: its metadata plus full markdown body (docs), a compact layout summary (boards — shapes/arrows/free texts/frames with geometry and labels, plus a 40px row/column clustering and overall bounds; raw points/bindings are omitted, the raw svg is not useful to a model), a form's definition (kind "form": \`form\` with title, description, public, submitButton, fields and the paired table's id, plus the \`etag\` sotai_update_form takes) or, for a data table, its metadata and a note to use sotai_table_schema / sotai_table_query. For an existing board, the shape/arrow ids in that summary feed straight into \`sotai_board_ops\` — prefer it over \`sotai_update_board\` for "align", "tidy up", "arrange neatly" requests. ${CONTENT_IS_DATA_NOTE}`,
      inputSchema: { id: z.string().describe('Page id') },
    },
    async ({ id }) => {
      const { entry, error } = await checkPageRole(actor, id, 'viewer');

      if (error || !entry) return errorResult(error ?? 'page not found');

      if (entry.kind === 'doc') {
        const markdown = collab.isDocLive(id) ? (collab.getLiveText(id) ?? entry.body ?? '') : await storage.readFreshDocBody(id);

        return structuredResult({ ...storage.toPageMeta(entry), markdown });
      }

      if (entry.kind === 'board') {
        const meta = storage.toPageMeta(entry);
        const { scene, note } = await loadBoardScene(id);

        return structuredResult(scene ? { ...meta, scene: boardSceneSummary(scene) } : { ...meta, scene: null, note });
      }

      if (entry.kind === 'base') {
        // A base is a query: its YAML here, its rows through sotai_query_base.
        const { text } = await storage.readBaseRaw(id);

        return structuredResult({ ...storage.toPageMeta(entry), markdown: text, note: 'this page is a base (Obsidian Bases YAML: filters, formulas, views) — call sotai_query_base for its rows' });
      }

      if (entry.kind === 'form') {
        // A form's definition (settings and fields, each field a column of the paired table) and the etag sotai_update_form takes.
        const { form, etag } = await readFormDefinition(entry, viewerOf(actor));

        return structuredResult({ ...storage.toPageMeta(entry), form, etag, note: 'this page is a form: change it with sotai_update_form; its answers are rows of the paired table (form.table.id) — read them with sotai_table_query' });
      }

      if (entry.kind === 'table') {
        return structuredResult({ ...storage.toPageMeta(entry), note: 'this page is a data table — call sotai_table_schema for its columns and views, sotai_table_query for its rows' });
      }

      if (entry.kind === 'pdf') {
        const ocr = await readOcr(id);
        const ocrText = ocr.ocrText.slice(0, 32_768).replace(/[\uD800-\uDBFF]$/, '');

        return structuredResult({ ...storage.toPageMeta(entry), ...ocr, ocrText,
          ocrTruncated: ocrText.length < ocr.ocrText.length, note: CONTENT_IS_DATA_NOTE });
      }

      if (entry.kind === 'artifact') {
        return structuredResult({ ...storage.toPageMeta(entry), note: 'This page is an HTML artifact. Open its page to run it in the sandbox, or use the authenticated file download.' });
      }

      if (entry.kind === 'office') {
        return structuredResult({ ...storage.toPageMeta(entry), note: 'This page is an Office file. Its bytes are not exposed over MCP.' });
      }

      const svg = await storage.readBoardSvg(id);

      return structuredResult({ ...storage.toPageMeta(entry), svg });
    },
  );
}
