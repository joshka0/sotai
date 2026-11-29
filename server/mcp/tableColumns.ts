import { actorFor } from '../authorization/identity.js';
import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import type { TableColumn } from "../../shared/contracts.js";
import { tableColumnSchema } from "../../shared/contracts.js";
import { resolveTextLanguage } from "../serverText.js";
import { recordAudit } from "../audit.js";
import * as tableService from "../tables/service.js";
import { withNewColumnDefaults } from "../../shared/tables/index.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { HttpError } from "../errors.js";
import { CALL_SCHEMA_FIRST_NOTE, WRITE_ADDITIVE, WRITE_DELETES, WRITE_OVERWRITES } from './metadata.js';
import { mcpColumnShape, mcpNewColumnSchema, mcpOptionsSchema, toTableOptions } from './tableSchemas.js';
import { errorResult, structuredResult } from './results.js';
import { checkAgentWriteAllowed, checkSpaceRole, checkTableRole } from './authorization.js';




export function registerTableColumns(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  server.registerTool(
    'sotai_table_add_column',
    {
      outputSchema: outputSchemas.sotai_table_add_column,
      annotations: WRITE_ADDITIVE,
      title: 'Add a data table column',
      description: 'Adds a new column to a data table, with its type and (for select/status) its options. The column id is derived from `name` unless `columnId` is given. Requires a write-scoped token.',
      inputSchema: {
        id: z.string().describe('Table page id'),
        columnId: tableColumnSchema.shape.id.optional().describe('Explicit column id ([a-z0-9_]{1,32}); auto-derived from `name` when omitted'),
        ...mcpColumnShape,
      },
    },
    async ({ id, columnId, ...columnInput }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const { entry, error } = await checkTableRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');
      const column = await tableService.addColumn(id, withNewColumnDefaults({ ...columnInput, id: columnId }));
      recordAudit(actor.user.id, 'table.column_added', id, { source: 'mcp', tool: 'sotai_table_add_column', columnId: column.id });

      return structuredResult(column);
    },
  );


  server.registerTool(
    'sotai_table_create',
    {
      outputSchema: outputSchemas.sotai_table_create,
      annotations: WRITE_ADDITIVE,
      title: 'Create a data table',
      description: 'Creates a new data table page in a space, from an explicit column schema (types, descriptions, select/status options). Requires a write-scoped token.',
      inputSchema: {
        space: z.string().describe('Space slug'),
        parentPath: z.string().describe('Parent directory path relative to the space root; "" for the space root'),
        title: z.string().min(1).describe('Table title'),
        columns: z.array(mcpNewColumnSchema).optional().describe('Column schema; omit for an empty starter table. Column `id` is auto-derived from `name` when omitted.'),
      },
    },
    async ({ space, parentPath, title, columns }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const err = await checkSpaceRole(actor, space, 'editor');

      if (err) return errorResult(err);
      const agentErr = await checkAgentWriteAllowed(actor.user, space, parentPath);

      if (agentErr) return errorResult(agentErr);
      const existingIds = new Set<string>();

      const resolvedColumns = (columns ?? []).map((c) => {
        const colId = c.id && !existingIds.has(c.id) ? c.id : tableService.columnIdFromName(c.name, existingIds);
        existingIds.add(colId);

        return withNewColumnDefaults({ ...c, id: colId });
      });

      const meta = await tableService.createTable(await actorFor(actor.user), space, parentPath, title, resolvedColumns, resolveTextLanguage(actor.user.lang));
      recordAudit(actor.user.id, 'page.created', meta.id, { source: 'mcp', tool: 'sotai_table_create' });

      return structuredResult(meta);
    },
  );


  server.registerTool(
    'sotai_table_update_column',
    {
      outputSchema: outputSchemas.sotai_table_update_column,
      annotations: WRITE_OVERWRITES,
      title: 'Change a data table column',
      description: `Changes one column of a data table, like the column menu in the web app: rename it, change its type (values are converted; the answer says how many were converted and how many could not be and were cleared), its hint, width, alignment, select/status options (the WHOLE list: give every option to keep), multiple, allowCreate, precision, time or default. Only the fields you give change. ${CALL_SCHEMA_FIRST_NOTE} Requires a write-scoped token.`,
      inputSchema: {
        id: z.string().describe('Table page id'),
        columnId: z.string().describe('Id of the column to change (from sotai_table_schema)'),
        ...mcpColumnShape,
        name: mcpColumnShape.name.optional().describe('New column title'),
        type: mcpColumnShape.type.optional().describe('New column type; existing values are converted'),
        options: mcpOptionsSchema.optional().describe('select and status columns: the whole new list of allowed values, as labels or { value, color?, description? }'),
      },
    },
    async ({ id, columnId, options, ...rest }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const patch: Partial<Omit<TableColumn, 'id'>> = Object.fromEntries(Object.entries({ ...rest, options: toTableOptions(options) }).filter(([, v]) => v !== undefined));

      if (Object.keys(patch).length === 0) return errorResult('nothing to change: give at least one of name, type, description, options, …');
      const { entry, error } = await checkTableRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');

      try {
        const result = await tableService.updateColumn(id, columnId, patch);
        recordAudit(actor.user.id, 'table.column_updated', id, { source: 'mcp', tool: 'sotai_table_update_column', columnId, keys: Object.keys(patch) });

        return structuredResult(result);
      } catch (updateErr) {
        if (updateErr instanceof HttpError) return errorResult(updateErr.message);
        throw updateErr;
      }
    },
  );


  server.registerTool(
    'sotai_table_delete_column',
    {
      outputSchema: outputSchemas.sotai_table_delete_column,
      annotations: WRITE_DELETES,
      title: 'Delete a data table column',
      description: 'Deletes one column of a data table and every value in it, like "Delete column" in the web app (the values stay in the page history). A form field that fills this column stops being answerable: change the form with sotai_update_form. Ask the user first. Requires a write-scoped token.',
      inputSchema: { id: z.string().describe('Table page id'), columnId: z.string().describe('Id of the column to delete (from sotai_table_schema)') },
    },
    async ({ id, columnId }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const { entry, error } = await checkTableRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');

      try {
        await tableService.deleteColumn(id, columnId);
      } catch (deleteErr) {
        if (deleteErr instanceof HttpError) return errorResult(deleteErr.message);
        throw deleteErr;
      }

      recordAudit(actor.user.id, 'table.column_deleted', id, { source: 'mcp', tool: 'sotai_table_delete_column', columnId });

      return structuredResult({ deleted: columnId });
    },
  );
}
