import { productName } from '../theme/index.js';
import { actorFor } from '../authorization/identity.js';
import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import * as storage from "../storage.js";
import { resolveTextLanguage } from "../serverText.js";
import { recordAudit } from "../audit.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { HttpError } from "../errors.js";
import { createFormFromDefinition, FormConflictError, readFormDefinition, updateFormDefinition } from "../forms/service.js";
import { recordPageChange, snapshotPageChange } from "../pageChanges.js";
import { WRITE_ADDITIVE, WRITE_OVERWRITES } from './metadata.js';
import { mcpFormFieldSchema, toFieldInputs } from './tableSchemas.js';
import { errorResult, structuredResult } from './results.js';
import { checkAgentWriteAllowed, checkPageRole, checkSpaceRole, checkTableRole, viewerOf } from './authorization.js';


export function registerForms(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  // ---------------------------------------------------------------------
  // Forms (16.10.2026): the same steps as the web app (forms/service.ts) — "+ -> Form" or "Create a form" on a
  // table, then the form editor's Save, which adds a column to the paired table for each new field.
  // ---------------------------------------------------------------------

  server.registerTool(
    'sotai_create_form',
    {
      outputSchema: outputSchemas.form_write,
      annotations: WRITE_ADDITIVE,
      title: 'Create a form',
      description:
        `Creates a form page: questions people answer, each answer a new row of a data table paired with the form. Without \`table\` a new table is created together with the form, as the form's child page, with one column per field (like "+ → Form" in the web app). With \`table\` (a table page id) the form is placed under that existing table (like "Create a form" on a table; \`parentPath\` is then ignored) and starts with one field per column — or with exactly \`fields\` when given (an existing column by \`columnId\`, a new column without it). Field types: text, longtext, number, date, checkbox, select, status, user, link. ${productName()} adds "Submitted at" and "Submitter" to the table on the first answer. Submitting an answer requires editor access on the form and its paired table. Returns the form, the paired table id, the columns added and the \`etag\` for sotai_update_form. Requires an editor role and a write-scoped token.`,
      inputSchema: {
        space: z.string().describe('Space slug'),
        parentPath: z.string().optional().describe('Parent directory path relative to the space root; "" (default) for the space root. Ignored with `table`'),
        title: z.string().min(1).describe('Form title'),
        table: z.string().optional().describe('Page id of an existing data table to collect the answers in; omit to create a new table with the form'),
        fields: z.array(mcpFormFieldSchema).optional().describe('The questions, in order. Without `table` each becomes a new column of the new table'),
        description: z.string().optional().describe('Text shown above the questions'),
        submitButton: z.string().optional().describe('Label of the submit button (default "Submit" in the reader\'s language)'),
        public: z.boolean().optional().describe('Stored form display flag; does not grant submission rights'),
      },
    },
    async ({ space, parentPath, title, table, fields, description, submitButton, public: isPublic }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const err = await checkSpaceRole(actor, space, 'editor');

      if (err) return errorResult(err);
      let target = parentPath ?? '';

      if (table !== undefined) {
        const { entry: tableEntry, error } = await checkTableRole(actor, table, 'editor');

        if (error || !tableEntry) return errorResult(error ?? 'page not found');

        if (tableEntry.space !== space) return errorResult('the table is in another space');
        target = tableEntry.dirPath;
      }

      const agentErr = await checkAgentWriteAllowed(actor.user, space, target);

      if (agentErr) return errorResult(agentErr);
      let result;

      try {
        result = await createFormFromDefinition(
          await actorFor(actor.user),
          { space, parentPath: target, title, tableId: table, fields: toFieldInputs(fields), description, submitButton, public: isPublic },
          resolveTextLanguage(actor.user.lang),
        );
      } catch (createErr) {
        if (createErr instanceof HttpError) return errorResult(createErr.message);
        throw createErr;
      }

      await recordPageChange(actor.user.id, 'page.create', result.meta.id, space, undefined, snapshotPageChange(await storage.requireEntry(result.meta.id)));
      recordAudit(actor.user.id, 'page.created', result.meta.id, { source: 'mcp', tool: 'sotai_create_form', kind: 'form', table: result.tableId });
      const { form } = await readFormDefinition(await storage.requireEntry(result.meta.id), viewerOf(actor));

      return structuredResult({ ...result.meta, form, etag: result.etag, tableId: result.tableId, columnsAdded: result.columnsAdded });
    },
  );


  server.registerTool(
    'sotai_update_form',
    {
      outputSchema: outputSchemas.form_write,
      annotations: WRITE_OVERWRITES,
      title: 'Change a form',
      description:
        'Changes a form like the form editor of the web app: its title, description, submit button label, public flag, and/or its whole list of `fields` in order. Each field with `columnId` keeps filling that column of the paired table (label, help and required change only when given, e.g. { "columnId": "rating", "required": true }); a field without `columnId` adds a new column; a field you leave out is removed from the form only — its column and the answers already collected stay in the table. Read the form with sotai_read_page first and send its `etag`: if the form changed meanwhile the write is refused and the error carries the current etag. Returns the form after the write, the columns added and the new etag. Requires an editor role and a write-scoped token.',
      inputSchema: {
        id: z.string().describe('Form page id'),
        etag: z.string().optional().describe('The etag sotai_read_page (or a previous sotai_create_form/sotai_update_form) returned; a mismatch refuses the write'),
        title: z.string().min(1).optional().describe('New title'),
        description: z.string().nullable().optional().describe('Text above the questions; null removes it'),
        submitButton: z.string().nullable().optional().describe('Label of the submit button; null restores the default'),
        public: z.boolean().optional().describe('Stored form display flag; does not grant submission rights'),
        fields: z.array(mcpFormFieldSchema).optional().describe('The WHOLE new list of questions, in order; omit to keep the fields as they are'),
      },
    },
    async ({ id, etag, title, description, submitButton, public: isPublic, fields }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const { entry, error } = await checkPageRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');

      if (entry.kind !== 'form') return errorResult('this page is not a form (kind "form")');

      if (title === undefined && description === undefined && submitButton === undefined && isPublic === undefined && fields === undefined) {
        return errorResult('nothing to change: give at least one of title, description, submitButton, public, fields');
      }

      // Field definitions use table metadata; new fields also write columns.
      if (fields) {
        const { form } = await readFormDefinition(entry, viewerOf(actor));
        const addsColumns = fields.some((f) => f.columnId === undefined);

        if (!form.table.id) return errorResult(`${addsColumns ? 'cannot add a column to the paired table' : 'cannot change fields'}: page not found`);

        if (addsColumns) {
          const tableAccess = await checkTableRole(actor, form.table.id, 'editor');

          if (tableAccess.error) return errorResult(`cannot add a column to the paired table: ${tableAccess.error}`);
        }
      }

      let result;

      try {
        result = await updateFormDefinition(entry, { title, description, submitButton, public: isPublic, fields: toFieldInputs(fields) }, viewerOf(actor), etag);
      } catch (updateErr) {
        if (updateErr instanceof FormConflictError) return errorResult(`the form changed since it was read (current etag: ${updateErr.currentEtag}); read it again with sotai_read_page, apply your change and retry with this etag`);

        if (updateErr instanceof HttpError) return errorResult(updateErr.message);
        throw updateErr;
      }

      recordAudit(actor.user.id, 'page.updated', id, { source: 'mcp', tool: 'sotai_update_form', columnsAdded: result.columnsAdded.length });
      const { form } = await readFormDefinition(await storage.requireEntry(id), viewerOf(actor));

      return structuredResult({ ...result.meta, form, etag: result.etag, tableId: result.tableId, columnsAdded: result.columnsAdded });
    },
  );
}
