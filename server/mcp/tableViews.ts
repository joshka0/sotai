import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import { recordAudit } from "../audit.js";
import * as tableService from "../tables/service.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { HttpError } from "../errors.js";
import { CALL_SCHEMA_FIRST_NOTE, WRITE_DELETES, WRITE_OVERWRITES } from './metadata.js';
import { mcpFilterSchema, mcpSortSchema, unknownViewColumns } from './tableSchemas.js';
import { errorResult, structuredResult } from './results.js';
import { checkTableRole } from './authorization.js';


export function registerTableViews(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  server.registerTool(
    'sotai_table_save_view',
    {
      outputSchema: outputSchemas.sotai_table_save_view,
      annotations: { ...WRITE_OVERWRITES, idempotentHint: false }, // without viewId every call adds a view
      title: 'Create or change a data table view',
      description: `Creates a view (a tab of a data table: its own filter, sort, hidden columns and column order) or changes one, like the view tabs in the web app. Without \`viewId\` a new view is added (\`name\` required); with it only the fields you give change. \`filter\` and \`sort\` use the same shapes as sotai_table_query. ${CALL_SCHEMA_FIRST_NOTE} Requires a write-scoped token.`,
      inputSchema: {
        id: z.string().describe('Table page id'),
        viewId: z.string().optional().describe('View to change (from sotai_table_schema); omit to create a view'),
        name: z.string().min(1).optional().describe('Tab name; required to create'),
        filter: mcpFilterSchema.optional().describe('Rows the view shows: { op: "and"|"or", rules: [{ column, operator, value? }] }'),
        sort: mcpSortSchema.optional().describe('Sort order: [{ column, dir }]'),
        hiddenColumns: z.array(z.string()).optional().describe('Column ids the view hides'),
        columnOrder: z.array(z.string()).optional().describe('Column ids in the order the view shows them'),
        frozen: z.number().int().min(0).max(4).optional().describe('Columns frozen at the left (0-4)'),
        rowHeight: z.enum(['short', 'medium', 'tall']).optional().describe('Row height'),
      },
    },
    async ({ id, viewId, name, filter, sort, hiddenColumns, columnOrder, frozen, rowHeight }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');

      if (viewId === undefined && !name) return errorResult('name is required to create a view');
      const { entry, error } = await checkTableRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');
      const snapshot = await tableService.getTableSnapshot(id);

      const unknown = unknownViewColumns(snapshot.columns, [
        ...(filter?.rules.map((r) => r.column) ?? []),
        ...(sort?.map((r) => r.column) ?? []),
        ...(hiddenColumns ?? []),
        ...(columnOrder ?? []),
      ]);

      if (unknown.length) return errorResult(`the table has no column ${unknown.join(', ')} (its columns: ${snapshot.columns.map((c) => c.id).join(', ')})`);
      const current = viewId !== undefined ? snapshot.views.find((v) => v.id === viewId) : undefined;

      if (viewId !== undefined && !current) return errorResult(`the table has no view "${viewId}" (its views: ${snapshot.views.map((v) => v.id).join(', ')})`);
      const baseColumns = current?.columns ?? { hidden: [], order: [], width: {} };
      const columns = hiddenColumns !== undefined || columnOrder !== undefined ? { ...baseColumns, hidden: hiddenColumns ?? baseColumns.hidden, order: columnOrder ?? baseColumns.order } : undefined;

      try {
        let view;

        if (viewId === undefined) {
          view = await tableService.addView(id, {
            name: name!,
            columns: columns ?? baseColumns,
            sort: sort ?? [],
            filter: filter ?? { op: 'and', rules: [] },
            frozen: frozen ?? 0,
            rowHeight: rowHeight ?? 'short',
          });
        } else {
          const patch = Object.fromEntries(Object.entries({ name, columns, sort, filter, frozen, rowHeight }).filter(([, v]) => v !== undefined));

          if (Object.keys(patch).length === 0) return errorResult('nothing to change: give at least one of name, filter, sort, hiddenColumns, columnOrder, frozen, rowHeight');
          view = await tableService.updateView(id, viewId, patch);
        }

        recordAudit(actor.user.id, viewId === undefined ? 'table.view_added' : 'table.view_updated', id, { source: 'mcp', tool: 'sotai_table_save_view', viewId: view.id });

        return structuredResult({ created: viewId === undefined, view });
      } catch (viewErr) {
        if (viewErr instanceof HttpError) return errorResult(viewErr.message);
        throw viewErr;
      }
    },
  );


  server.registerTool(
    'sotai_table_delete_view',
    {
      outputSchema: outputSchemas.sotai_table_delete_view,
      annotations: WRITE_DELETES,
      title: 'Delete a data table view',
      description: 'Deletes one view (tab) of a data table; the rows are not touched. The last view of a table cannot be deleted. Requires a write-scoped token.',
      inputSchema: { id: z.string().describe('Table page id'), viewId: z.string().describe('Id of the view to delete (from sotai_table_schema)') },
    },
    async ({ id, viewId }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const { entry, error } = await checkTableRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');

      try {
        await tableService.deleteView(id, viewId);
      } catch (deleteErr) {
        if (deleteErr instanceof HttpError) return errorResult(deleteErr.message);
        throw deleteErr;
      }

      recordAudit(actor.user.id, 'table.view_deleted', id, { source: 'mcp', tool: 'sotai_table_delete_view', viewId });

      return structuredResult({ deleted: viewId });
    },
  );
}
