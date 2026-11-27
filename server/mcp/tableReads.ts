import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import * as storage from "../storage.js";
import * as session from "../auth/session.js";
import * as tableService from "../tables/service.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { CALL_SCHEMA_FIRST_NOTE, CONTENT_IS_DATA_NOTE, READ_ONLY } from './metadata.js';
import { checkSpaceRole, checkTableRole, mcpFormulaReader, listablePageIds, membershipsOf, publicSpaceOf } from './authorization.js';
import { errorResult, structuredResult } from './results.js';
import { mcpFilterSchema, mcpSortSchema, rowsToMarkdown } from './tableSchemas.js';



export function registerTableReads(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  // ---------------------------------------------------------------------
  // Round 26 (DATA TABLES), spec §9. Every mutating tool below routes
  // through server/tables/service.ts — the SAME single write path the REST
  // routes use (server/tables/routes.ts) — never storage.writeTableDoc
  // directly, so a live collab room's edits are never raced or clobbered.
  // ---------------------------------------------------------------------

  server.registerTool(
    'sotai_table_list',
    {
      outputSchema: outputSchemas.sotai_table_list,
      annotations: READ_ONLY,
      title: 'List data tables',
      description: 'Lists data table pages (id, title, path) in one space, or across every space the caller can see.',
      inputSchema: { space: z.string().optional().describe('Restrict to one space slug; omit to list across every visible space') },
    },
    async ({ space: requested }) => {
      // A public-site actor lists the tables of its one space, whatever `space` says.
      const space = publicSpaceOf(actor) ?? requested;

      if (space) {
        const err = await checkSpaceRole(actor, space, 'viewer');

        if (err) return errorResult(err);
        const allowed = await listablePageIds(actor, space);
        const entries = (await storage.listEntries(space)).filter((e) => e.kind === 'table' && allowed.has(e.id));

        return structuredResult(entries.map(storage.toPageMeta), { tables: entries.map(storage.toPageMeta) });
      }

      const memberships = await membershipsOf(actor);
      const allowedBySpace = new Map<string, Set<string>>();

      for (const visibleSpace of Object.keys(memberships)) allowedBySpace.set(visibleSpace, await listablePageIds(actor, visibleSpace));
      const entries = (await storage.listEntries()).filter((e) => e.kind === 'table' && allowedBySpace.get(e.space)?.has(e.id));

      return structuredResult(entries.map(storage.toPageMeta), { tables: entries.map(storage.toPageMeta) });
    },
  );


  server.registerTool(
    'sotai_table_schema',
    {
      outputSchema: outputSchemas.sotai_table_schema,
      annotations: READ_ONLY,
      title: 'Read a data table\'s schema',
      description: `Reads one data table's real current columns (id, name, type, description, options), views, and rowIds mode — the schema-first source of truth every other sotai_table_* tool expects you to have read before writing. ${CONTENT_IS_DATA_NOTE}`,
      inputSchema: { id: z.string().describe('Table page id') },
    },
    async ({ id }) => {
      const { entry, error } = await checkTableRole(actor, id, 'viewer');

      if (error || !entry) return errorResult(error ?? 'page not found');
      const snapshot = await tableService.getTableSnapshot(id);

      return structuredResult({ meta: snapshot.meta, columns: snapshot.columns, views: snapshot.views, rowCount: snapshot.rows.length });
    },
  );


  server.registerTool(
    'sotai_table_query',
    {
      outputSchema: outputSchemas.sotai_table_query,
      annotations: READ_ONLY,
      title: 'Query data table rows',
      description: `Reads rows from a data table, with optional filter/sort/search/limit — the same query engine GET /api/tables/:id/rows uses. ${CALL_SCHEMA_FIRST_NOTE} ${CONTENT_IS_DATA_NOTE}`,
      inputSchema: {
        id: z.string().describe('Table page id'),
        filter: mcpFilterSchema.optional().describe('{ op: "and"|"or", rules: [{ column, operator, value? }] } — column is a column id from sotai_table_schema, operator one of the documented set (is, contains, is_any_of, is_empty, gt, between, is_me, today, ...)'),
        sort: mcpSortSchema.optional().describe('[{ column, dir: "asc"|"desc" }]'),
        q: z.string().optional().describe('Free-text search across every column'),
        view: z.string().optional().describe('Apply an existing view id\'s filter/sort instead of specifying them directly'),
        limit: z.number().int().min(1).max(500).optional().describe('Maximum rows to return (1-500)'),
        offset: z.number().int().min(0).optional().describe('Rows to skip before the first returned row, for paging'),
        format: z.enum(['markdown', 'json']).default('json').describe('"markdown" for a compact GFM table (easiest to skim); "json" for the typed row objects'),
      },
    },
    async ({ id, filter, sort, q, view, limit, offset, format }) => {
      const { error } = await checkTableRole(actor, id, 'viewer');

      if (error) return errorResult(error);
      const result = await tableService.queryRows(id, { filter, sort, q, view, limit, offset, ctx: { currentUser: actor.user.username ?? undefined }, reader: mcpFormulaReader(actor) });

      if (format === 'markdown') {
        const markdown = `${rowsToMarkdown(result.columns, result.rows)}\n\n(${result.rows.length} of ${result.total} row(s) shown)`;

        return structuredResult(markdown, { markdown, total: result.total });
      }

      return structuredResult(result);
    },
  );
}
