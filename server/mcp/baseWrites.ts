import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import * as storage from "../storage.js";
import { resolveTextLanguage } from "../serverText.js";
import { createPage as createAuthorizedPage } from "../authorization/resources.js";
import { actorFor as authorizationActor } from "../authorization/identity.js";
import { recordAudit } from "../audit.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { queryBaseForAgent } from "../bases/agent.js";
import { HttpError } from "../errors.js";
import { baseErrorText, BaseConflictError, baseEtag, writeBase } from "../bases/service.js";
import { parseBaseConfig } from "../../shared/bases/parse.js";
import { BASE_MAX_BYTES } from "../../shared/bases/types.js";
import { MCP_BASE_PREVIEW_ROWS, WRITE_OVERWRITES } from './metadata.js';
import { errorResult, structuredResult } from './results.js';
import { indexBehind } from '../content/savedPage.js';
import { checkAgentWriteAllowed, checkPageRole, checkSpaceRole, viewerOf } from './authorization.js';

export function registerBaseWrites(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  server.registerTool(
    'sotai_save_base',
    {
      outputSchema: outputSchemas.sotai_save_base,
      annotations: { ...WRITE_OVERWRITES, idempotentHint: false }, // creating the same path twice is refused
      title: 'Create or update a base',
      description:
        'Creates a base (an Obsidian `.base` file, kind "base": a saved query over the pages of a space) or replaces the YAML of an existing one. Give `path` (e.g. "views/tasks.base", must end in .base, must not exist yet) to create, or `id` (a base page id) to update; `yaml` is the whole file: top-level filters, formulas, properties, summaries, views (type table/cards/list, name, filters, order, sort, groupBy, limit). The YAML is checked before anything is written: invalid YAML or a file too large comes back as an error with the line number. Keys this server does not know are kept as written; parts it reads leniently (a filter of an unknown shape) come back in `warnings`. Use sotai_read_page on a base for an example of its YAML, sotai_list_properties for the property names (note.<key>, file.name, file.mtime, formula.<name>). Returns id, path, etag and a preview of the first view (columns and its first 10 rows, as sotai_query_base would answer). One explicit content revision. Requires an editor role and a write-scoped token.',
      inputSchema: {
        space: z.string().describe('Space slug'),
        yaml: z.string().describe('The whole .base file as YAML text'),
        path: z.string().optional().describe('Create: path relative to the space root, ending in .base, e.g. "views/tasks.base" (folders are created); exactly one of path and id'),
        id: z.string().optional().describe('Update: page id of the base to replace; exactly one of path and id'),
        etag: z.string().optional().describe('Update only: the etag the file had when you read it (from this tool); a mismatch refuses the write. Without it the write goes through'),
      },
    },
    async ({ space, yaml, path: requestedPath, id, etag }) => {
      if (!hasWriteScope) return errorResult('this action requires a token with write scope');

      if ((requestedPath === undefined) === (id === undefined)) return errorResult('provide exactly one of path (create a base) or id (update one)');

      if (etag !== undefined && id === undefined) return errorResult('etag only applies to an update (id)');
      const parsed = parseBaseConfig(yaml);

      if (parsed.error) return errorResult(`not a valid base: ${baseErrorText(parsed.error)}`);

      if (yaml.length > BASE_MAX_BYTES) return errorResult(`the base file would be too large (over ${BASE_MAX_BYTES / 1024} KB)`);
      const warnings = [...parsed.warnings];

      let baseId: string;
      let created: boolean;
      let written = true;

      if (id !== undefined) {
        const { entry, error } = await checkPageRole(actor, id, 'editor');

        if (error || !entry || entry.space !== space) return errorResult(error ?? 'page not found');

        if (entry.kind !== 'base') return errorResult('this page is not a base (kind "base")');

        try {
          const result = await writeBase(id, { etag, source: yaml });
          written = result.written;
        } catch (writeErr) {
          if (writeErr instanceof BaseConflictError) return errorResult(`the base changed since it was read (current etag: ${writeErr.current.etag}); re-read it with sotai_read_page, apply your change and retry with this etag`);

          if (writeErr instanceof HttpError) return errorResult(writeErr.message);
          throw writeErr;
        }

        if (written) {
          recordAudit(actor.user.id, 'page.base', id, { mode: 'source', source: 'mcp', tool: 'sotai_save_base' });
        }

        baseId = id;
        created = false;
      } else {
        const err = await checkSpaceRole(actor, space, 'editor');

        if (err) return errorResult(err);
        let relPath: string;

        try {
          relPath = storage.normalizeDirParam(requestedPath as string);
        } catch (pathErr) {
          return errorResult(pathErr instanceof HttpError ? pathErr.message : 'invalid path');
        }

        const parts = relPath.split('/');
        const fileName = parts.pop() ?? '';

        if (!/\.base$/i.test(fileName) || fileName.length <= '.base'.length) return errorResult('path must be a file name ending in .base, e.g. "views/tasks.base"');
        const parentPath = parts.join('/');
        const agentErr = await checkAgentWriteAllowed(actor.user, space, parentPath);

        if (agentErr) return errorResult(agentErr);

        if (await storage.getEntryIdByExactPath(space, relPath)) return errorResult(`a page already exists at ${relPath}; pass its id to update it`);
        let meta;

        try {
          meta = (await createAuthorizedPage(await authorizationActor(actor.user), { space, parentPath, title: fileName.slice(0, -'.base'.length), kind: 'base', base: yaml }, resolveTextLanguage(actor.user.lang))).meta;
        } catch (createErr) {
          if (createErr instanceof HttpError) return errorResult(createErr.message);
          throw createErr;
        }

        recordAudit(actor.user.id, 'page.created', meta.id, { source: 'mcp', tool: 'sotai_save_base', kind: 'base' });

        if (meta.path !== relPath) warnings.push(`created as ${meta.path}: the name ${relPath} was adjusted to a file name the space accepts`);
        baseId = meta.id;
        created = true;
      }

      const entry = await storage.requireEntry(baseId);
      const { text } = await storage.readBaseRaw(baseId);
      const preview = await queryBaseForAgent(entry, viewerOf(actor), { limit: MCP_BASE_PREVIEW_ROWS });
      const indexPending = (await indexBehind(baseId)) ? { indexPending: true } : {};

      return structuredResult({ id: baseId, space: entry.space, path: entry.relPath, created, written, etag: baseEtag(text), ...indexPending, warnings, preview });
    },
  );
}
