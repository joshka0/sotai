import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { queryBaseForAgent, AGENT_BASE_MAX_ROWS } from "../bases/agent.js";
import { NOT_ON_PUBLIC_SITE, READ_ONLY } from './metadata.js';
import { checkPageRole, publicSpaceOf, viewerOf } from './authorization.js';
import { errorResult } from './results.js';

export function registerBaseReads(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  server.registerTool(
    'sotai_query_base',
    {
      outputSchema: outputSchemas.sotai_query_base,
      annotations: READ_ONLY,
      title: 'Query a base',
      description:
        'Runs one view of a base page (an Obsidian `.base` file, kind "base": a saved query over the pages of its space) and returns its rows: one page per row, its values by column (note properties, file.* fields, formula.* results), the groups and column summaries of the view. Only pages the caller can open are rows. Read-only: change a value with sotai_update_page on that page\'s front matter. Use sotai_read_page on the base for its YAML (filters, formulas, views).',
      inputSchema: {
        id: z.string().describe('Page id of the base (kind "base")'),
        view: z.string().optional().describe('View name; the first view when omitted'),
        limit: z.number().int().optional().describe(`Rows to return, 1-${AGENT_BASE_MAX_ROWS} (default 100)`),
        offset: z.number().int().optional().describe('Rows to skip (paging)'),
      },
    },
    async ({ id, view, limit, offset }) => {
      // A base shows page properties, which a public site does not publish.
      if (publicSpaceOf(actor) !== undefined) return errorResult(NOT_ON_PUBLIC_SITE);
      const { entry, error } = await checkPageRole(actor, id, 'viewer');

      if (error || !entry) return errorResult(error ?? 'page not found');

      if (entry.kind !== 'base') return errorResult('this page is not a base (kind "base")');
      const result = await queryBaseForAgent(entry, viewerOf(actor), { view, limit, offset });

      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result as unknown as Record<string, unknown> };
    },
  );
}
