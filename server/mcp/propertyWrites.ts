import { productName } from '../theme/index.js';
import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { HttpError } from "../errors.js";
import { assertNoReservedKey, mergePropertyPatch, PropertiesConflictError, propertiesStoreOf, readPageProperties, savePageProperties } from "../properties.js";
import { CONTENT_IS_DATA_NOTE, WRITE_OVERWRITES } from './metadata.js';
import { errorResult, structuredResult } from './results.js';
import { checkPageRole } from './authorization.js';

export function registerPropertyWrites(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  server.registerTool(
    'sotai_set_page_properties',
    {
      outputSchema: outputSchemas.sotai_set_page_properties,
      annotations: WRITE_OVERWRITES,
      title: "Set a page's properties",
      description:
        "Writes a page's properties (front matter) through the same API as the web app's properties panel, for any page kind: document, data table, form (in their own front matter next to the keys that define the table or form), board, PDF, Office file and base (in the content row). " +
        `By default \`properties\` is the WHOLE map: keys you leave out are removed, a key you send with its current value is left byte for byte as it is, \`null\` writes an empty property (\`key:\`; on a document it removes order, status, icon and cover). Exceptions: ${productName()}'s own keys on a document (id, order, status, icon, cover) holding a value ${productName()} would not write itself, and an existing \`labels:\` list, stay unless you name them. ` +
        'Set `merge: true` to change only the keys you give: every other key stays, `null` removes a key (to keep an empty value, use the whole-map mode). ' +
        'New tags are written as tags:; a page whose only list is labels: keeps it (edited in place). Table and form keys that define the table or form (columns, views, fields, …) are refused. ' +
        'Pass `etag` (the one a previous sotai_set_page_properties call returned) to refuse the write when the properties changed meanwhile: the error then carries the current etag and properties; without it the write goes through (merge mode always guards its own read-modify-write). Returns the properties after the write and their new etag. Requires an editor role and a write-scoped token. ' + CONTENT_IS_DATA_NOTE,
      inputSchema: {
        id: z.string().describe('Page id'),
        properties: z.record(z.string().min(1).max(100), z.unknown()).describe('Property name -> value (string, number, boolean, null, or a list/map of them). Dates as "2026-10-16". The whole map, or only the keys to change with merge: true'),
        etag: z.string().nullable().optional().describe('Etag of the properties you based the change on; a mismatch refuses the write (null: the page had no front matter)'),
        merge: z.boolean().optional().describe('true: change only the given keys (null removes a key); false/omitted: `properties` is the whole map'),
      },
    },
    async ({ id, properties, etag, merge }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const { entry, error } = await checkPageRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');

      if (propertiesStoreOf(entry.kind) === 'none') return errorResult('this page has no properties');
      const audit = { source: 'mcp', tool: 'sotai_set_page_properties' };

      const conflict = (current: Awaited<ReturnType<typeof readPageProperties>>): CallToolResult =>
        errorResult(`the properties of this page changed since they were read (current etag: ${current.etag ?? 'null'}); re-read, apply your change on top and retry with this etag. Current properties: ${JSON.stringify(current.properties)}`);

      try {
        // Merge mode reads the current map, applies the patch and writes the whole map back guarded by that etag;
        // when the caller gave none and someone edited in between, it re-reads and tries again (twice at most).
        for (let attempt = 0; ; attempt++) {
          let body: { properties: Record<string, unknown>; etag?: string | null };

          if (merge) {
            assertNoReservedKey(entry.kind, properties);
            const current = await readPageProperties(entry, true);

            if (!current.canEdit) return errorResult('the properties of this page cannot be edited (its front matter or sidecar cannot be parsed); fix it in the file first');

            if (etag !== undefined && etag !== current.etag) return conflict(current);
            body = { properties: mergePropertyPatch(entry.kind, current.properties, properties), etag: current.etag };
          } else {
            body = { properties, ...(etag !== undefined ? { etag } : {}) };
          }

          try {
            const result = await savePageProperties(entry, actor.user, body, audit);
            const r = result.response;

            return structuredResult({ id, written: result.written, changedKeys: result.keys, etag: r.etag, ...(r.indexPending ? { indexPending: true } : {}), properties: r.properties, types: r.types, foreign: r.foreign, readOnly: r.readOnly });
          } catch (saveErr) {
            if (merge && etag === undefined && attempt < 2 && saveErr instanceof PropertiesConflictError) continue;
            throw saveErr;
          }
        }
      } catch (writeErr) {
        if (writeErr instanceof PropertiesConflictError) return conflict(writeErr.current);

        if (writeErr instanceof HttpError) return errorResult(writeErr.message);
        throw writeErr;
      }
    },
  );
}
