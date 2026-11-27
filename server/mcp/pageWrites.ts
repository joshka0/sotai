import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import * as storage from "../storage.js";
import { resolveTextLanguage } from "../serverText.js";
import * as collab from "../collab.js";
import { createPage as createAuthorizedPage } from "../authorization/resources.js";
import { actorFor as authorizationActor } from "../authorization/identity.js";
import { recordAudit } from "../audit.js";
import * as tableService from "../tables/service.js";
import { withNewColumnDefaults } from "../../shared/tables/index.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { WRITE_ADDITIVE, WRITE_OVERWRITES } from './metadata.js';
import { mcpNewColumnSchema } from './tableSchemas.js';
import { errorResult, structuredResult } from './results.js';
import { HttpError } from '../errors.js';
import { checkAgentWriteAllowed, checkPageRole, checkSpaceRole } from './authorization.js';


export function registerPageWrites(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  server.registerTool(
    'sotai_create_page',
    {
      outputSchema: outputSchemas.page,
      annotations: WRITE_ADDITIVE,
      title: 'Create a page',
      description:
        'Creates a new page in a space — a document (default) or, since round 26, a data table. Requires a write-scoped token. For kind "table", use sotai_table_create instead if you want a fuller, dedicated schema-authoring tool; this one also accepts an optional starter `columns` schema for convenience.',
      inputSchema: {
        space: z.string().describe('Space slug'),
        parentPath: z.string().describe('Parent directory path relative to the space root; "" for the space root'),
        title: z.string().min(1).describe('Page title'),
        kind: z.enum(['doc', 'table']).optional().describe('"doc" (default) or "table" (round 26 data table). markdown is ignored for "table".'),
        markdown: z
          .string()
          .optional()
          .describe(
            'Initial body markdown (doc only); omit for a blank starter page (just the title as an H1). A page\'s title is the first "# Heading" of its body: if your markdown does not open with one, "# <title>" is added above it, so you can send body text only. If it does open with an H1, that heading is kept as is and becomes the page title (the `title` argument then only names the file) — the reply shows the resulting title. A leading front matter block with icon/cover is applied as page metadata. Underline is `++text++` (no `<ins>`/`<u>` tags). Ignored for "table".',
          ),
        columns: z.array(mcpNewColumnSchema).optional().describe('Table only: starter column schema. Column `id` is auto-derived from `name` when omitted.'),
      },
    },
    async ({ space, parentPath, title, kind, markdown, columns }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const err = await checkSpaceRole(actor, space, 'editor');

      if (err) return errorResult(err);
      const agentErr = await checkAgentWriteAllowed(actor.user, space, parentPath);

      if (agentErr) return errorResult(agentErr);

      if (kind === 'table') {
        const existingIds = new Set<string>();

        const resolvedColumns = (columns ?? []).map((c) => {
          const id = c.id && !existingIds.has(c.id) ? c.id : tableService.columnIdFromName(c.name, existingIds);
          existingIds.add(id);

          return withNewColumnDefaults({ ...c, id });
        });

        const meta = (await createAuthorizedPage(await authorizationActor(actor.user), { space, parentPath, title, kind: 'table', columns: resolvedColumns }, resolveTextLanguage(actor.user.lang))).meta;
        recordAudit(actor.user.id, 'page.created', meta.id, { source: 'mcp', tool: 'sotai_create_page', kind: 'table' });

        return structuredResult(meta);
      }

      // A leading front matter block is checked before the page exists: one that is not YAML is refused.
      let sent: ReturnType<typeof storage.splitLeadingFrontmatter> | undefined;

      try {
        sent = markdown === undefined ? undefined : storage.splitLeadingFrontmatter(markdown);
      } catch (splitErr) {
        if (splitErr instanceof HttpError) return errorResult(splitErr.message);
        throw splitErr;
      }

      const meta = (await createAuthorizedPage(await authorizationActor(actor.user), { space, parentPath, title, kind: 'doc' })).meta;
      let result = meta;

      if (sent !== undefined) {
        // `markdown` replaces the whole starter body, `# <title>` line included — and a doc's
        // title is its first H1. Without this step a body that does not open with a heading
        // retitles the page to its file slug (observed: "Release notes" came back as
        // "release-notes"). A front matter block is split off the way the REST save does it
        // (icon/cover become page metadata) so it is neither left in the body nor mistaken
        // for the first line. If the body opens with its own H1 that heading stays and is the
        // page's title — see storage.ensureLeadingTitle for why we do not rewrite it.
        result = await collab.editDocBody(meta.id, storage.ensureLeadingTitle(sent.body, title), sent.icon, sent.cover);
      }

      recordAudit(actor.user.id, 'page.created', meta.id, { source: 'mcp', tool: 'sotai_create_page' });

      return structuredResult(result);
    },
  );


  server.registerTool(
    'sotai_update_page',
    {
      outputSchema: outputSchemas.page,
      annotations: WRITE_OVERWRITES,
      title: 'Update a page',
      description:
        "Replaces a document page's body markdown. Routes through the same live-collaborative-doc-aware path the web editor's own save uses, so it merges safely with anyone editing the page at the same moment instead of overwriting their changes. Underline is written `++text++`, never `<ins>`/`<u>`. Does NOT support data tables — a table has no single body to replace; use sotai_table_insert/sotai_table_update/sotai_table_add_column instead. Requires a write-scoped token.",
      inputSchema: { id: z.string().describe('Page id'), markdown: z.string().describe('New body markdown') },
    },
    async ({ id, markdown }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const { entry, error } = await checkPageRole(actor, id, 'editor');

      if (error || !entry) return errorResult(error ?? 'page not found');

      if (entry.kind === 'table') return errorResult('sotai_update_page does not support data tables — use sotai_table_insert/sotai_table_update/sotai_table_add_column instead');

      if (entry.kind !== 'doc') return errorResult('sotai_update_page only supports document pages, not boards');
      let result;

      try {
        // A leading front matter block is checked the way the REST save checks it: not YAML is refused.
        result = await collab.editDocBody(id, markdown);
      } catch (writeErr) {
        if (writeErr instanceof HttpError) return errorResult(writeErr.message);
        throw writeErr;
      }

      recordAudit(actor.user.id, 'page.updated', id, { source: 'mcp', tool: 'sotai_update_page' });

      return structuredResult(result);
    },
  );
}
