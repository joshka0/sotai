import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import { recordAudit } from "../audit.js";
import * as tableService from "../tables/service.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { CALL_SCHEMA_FIRST_NOTE, WRITE_ADDITIVE, WRITE_DELETES, WRITE_OVERWRITES } from './metadata.js';
import { cellValueSchema, mcpFilterSchema } from './tableSchemas.js';
import { errorResult, structuredResult } from './results.js';
import { checkTableRole } from './authorization.js';



export function registerTableRows(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  server.registerTool(
    'sotai_table_insert',
    {
      outputSchema: outputSchemas.sotai_table_insert,
      annotations: WRITE_ADDITIVE,
      title: 'Insert data table rows',
      description: `Adds rows to a data table. ${CALL_SCHEMA_FIRST_NOTE} Requires a write-scoped token.`,
      inputSchema: {
        id: z.string().describe('Table page id'),
        rows: z.array(z.record(z.string(), cellValueSchema)).min(1).describe('One object per row: { columnId: value, ... }. Omitted columns get their column\'s default.'),
      },
    },
    async ({ id, rows }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const { entry, error } = await checkTableRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');
      const result = await tableService.insertRows(id, rows);
      recordAudit(actor.user.id, 'table.rows_inserted', id, { source: 'mcp', tool: 'sotai_table_insert', count: result.rows.length });

      return structuredResult(result);
    },
  );


  server.registerTool(
    'sotai_table_update',
    {
      outputSchema: outputSchemas.sotai_table_update,
      annotations: WRITE_OVERWRITES,
      title: 'Update data table cells',
      description: `Updates cell values in a data table, either one row by id, or every row matching a filter (filter usage REQUIRES limit, as a guard against an unbounded bulk edit). ${CALL_SCHEMA_FIRST_NOTE} Requires a write-scoped token.`,
      inputSchema: {
        id: z.string().describe('Table page id'),
        rowId: z.string().optional().describe('Update exactly this row'),
        filter: mcpFilterSchema.optional().describe('Update every row matching this filter instead of one rowId — requires `limit`'),
        limit: z.number().int().min(1).max(500).optional().describe('Required together with `filter`, as a guard against an accidental unbounded bulk edit'),
        values: z.record(z.string(), cellValueSchema).describe('{ columnId: newValue, ... } — only listed columns change'),
      },
    },
    async ({ id, rowId, filter, limit, values }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const { entry, error } = await checkTableRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');

      if (!rowId && !filter) return errorResult('provide either rowId or filter');

      if (filter && !limit) return errorResult('filter requires limit — an unbounded filtered update is not allowed');

      if (rowId) {
        const row = await tableService.updateRowCells(id, rowId, values);
        recordAudit(actor.user.id, 'table.row_updated', id, { source: 'mcp', tool: 'sotai_table_update', rowId });

        return structuredResult(row);
      }

      const matched = await tableService.queryRows(id, { filter, limit, ctx: { currentUser: actor.user.username ?? undefined } });
      const result = await tableService.bulkRows(id, matched.rows.map((r) => r.id), values);
      recordAudit(actor.user.id, 'table.rows_updated', id, { source: 'mcp', tool: 'sotai_table_update', count: result.affected });

      return structuredResult(result);
    },
  );


  server.registerTool(
    'sotai_table_delete',
    {
      outputSchema: outputSchemas.sotai_table_delete,
      annotations: WRITE_DELETES,
      title: 'Delete data table rows',
      description: 'Deletes rows from a data table by id. Requires a write-scoped token.',
      inputSchema: { id: z.string().describe('Table page id'), rowIds: z.array(z.string()).min(1).describe('Row ids to delete') },
    },
    async ({ id, rowIds }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const { entry, error } = await checkTableRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');
      const result = await tableService.bulkRows(id, rowIds);
      recordAudit(actor.user.id, 'table.rows_deleted', id, { source: 'mcp', tool: 'sotai_table_delete', count: result.affected });

      return structuredResult(result);
    },
  );
}
