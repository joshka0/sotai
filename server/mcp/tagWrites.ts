import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import { recordAudit } from "../audit.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { HttpError } from "../errors.js";
import { normalizeRenameTags, renameTag } from "../tags.js";
import { WRITE_OVERWRITES } from './metadata.js';
import { errorResult, structuredResult } from './results.js';
import { checkSpaceRole } from './authorization.js';

export function registerTagWrites(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  // ---------------------------------------------------------------------
  // Tags, properties and bases (16.10.2026). Each routes through the SAME code as the REST route of the web app
  // (tags.ts renameTag, properties.ts savePageProperties, bases/service.ts writeBase, storage.createPage) —
  // the access rules, the Git commit and the audit row are those routes'.
  // ---------------------------------------------------------------------

  server.registerTool(
    'sotai_rename_tag',
    {
      outputSchema: outputSchemas.sotai_rename_tag,
      annotations: { ...WRITE_OVERWRITES, idempotentHint: false }, // rewrites tags in many files; renaming the same pair again finds nothing
      title: 'Rename a tag',
      description:
        'Renames a tag across one space, like the tag rename in the web app: `#from` in page bodies (never in code, links or HTML), `from` in tags:/labels: front matter (each entry edited in place, in its own style; labels: stays labels:), and the tags of tables, forms, boards, PDFs and Office files; a child tag from/x becomes to/x. Everything else in a page stays byte for byte. One transaction for all changes. Only pages the caller can edit are changed; pages the caller can open but not edit are counted in pagesSkipped and keep the old tag (pages the caller cannot open are never changed or counted). If `to` already exists the tags merge. Names are normalized (lowercase, no #). Requires an editor role in the space and a write-scoped token.',
      inputSchema: {
        space: z.string().describe('Space slug'),
        from: z.string().describe('Tag to rename, e.g. "project/alpha" (a leading # is ignored); its children are renamed too'),
        to: z.string().describe('New name, e.g. "project/beta"; must contain a letter and must not look like a colour (#fff)'),
      },
    },
    async ({ space, from, to }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');
      const err = await checkSpaceRole(actor, space, 'editor');

      if (err) return errorResult(err);

      try {
        const names = normalizeRenameTags(from, to);
        const result = await renameTag({ space, from: names.from, to: names.to, user: actor.user, actor: { name: actor.user.name, email: actor.user.email } });
        recordAudit(actor.user.id, 'space.tag_rename', space, { from: names.from, to: names.to, pagesChanged: result.pagesChanged, source: 'mcp', tool: 'sotai_rename_tag' });

        return structuredResult({ from: names.from, to: names.to, ...result });
      } catch (renameErr) {
        if (renameErr instanceof HttpError) return errorResult(renameErr.message);
        throw renameErr;
      }
    },
  );
}
