import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import * as indexRead from "../indexV2/read.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { listPropertySamples, readSpacePropertyTypes } from "../propertyTypes.js";
import { CONTENT_IS_DATA_NOTE, MCP_PROPERTIES_MAX_KEYS, MCP_PROPERTY_SAMPLES, MCP_TAGS_DEFAULT_LIMIT, MCP_TAGS_MAX_LIMIT, NOT_ON_PUBLIC_SITE, READ_ONLY } from './metadata.js';
import { checkSpaceRole, publicSpaceOf, viewerOf } from './authorization.js';
import { errorResult, structuredResult } from './results.js';


export function registerPropertyReads(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  // Tags and properties (16.10.2026): the same index reads as the tags and properties panels, with their access rules.
  server.registerTool(
    'sotai_list_tags',
    {
      outputSchema: outputSchemas.sotai_list_tags,
      annotations: READ_ONLY,
      title: 'List tags',
      description: `Lists the tags of one space as a tree (a/b is a child of a) with page counts, counting only pages the caller can open: a tag used only on pages the caller cannot open is not listed. Each tag has \`pages\` (pages carrying exactly this tag) and \`total\` (this tag or any child). With \`prefix\`, only tags starting with it (\`project/\` lists the children of project). Tags come from #tags in the text and from tags:/labels: in the front matter. Use sotai_search_pages with tag:name to list the pages of a tag; sotai_rename_tag changes a tag across the space. Answers at most limit tags (default ${MCP_TAGS_DEFAULT_LIMIT}).`,
      inputSchema: {
        space: z.string().describe('Space slug'),
        prefix: z.string().optional().describe('Only tags starting with this text, e.g. "project/" (case-insensitive, a leading # is ignored)'),
        limit: z.number().int().optional().describe(`Maximum number of tags to return, 1-${MCP_TAGS_MAX_LIMIT} (default ${MCP_TAGS_DEFAULT_LIMIT})`),
      },
    },
    async ({ space, prefix, limit }) => {
      const err = await checkSpaceRole(actor, space, 'viewer');

      if (err) return errorResult(err);
      const startsWith = (prefix ?? '').trim().replace(/^#+/, '').toLowerCase();
      const cap = Math.min(MCP_TAGS_MAX_LIMIT, Math.max(1, Math.floor(limit ?? MCP_TAGS_DEFAULT_LIMIT)));
      const rows = (await indexRead.listSpaceTagCounts(space, viewerOf(actor))).filter((r) => r.tag.startsWith(startsWith));
      // Depth-first order: a tag, then its children, then the next sibling.
      const segments = new Map(rows.map((r) => [r.tag, r.tag.split('/')]));
      rows.sort((a, b) => {
        const x = segments.get(a.tag)!;
        const y = segments.get(b.tag)!;

        for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;

        return x.length - y.length;
      });
      const kept = rows.slice(0, cap);
      const nodes = new Map<string, { tag: string; name: string; pages: number; total: number; children: unknown[] }>();

      for (const r of kept) nodes.set(r.tag, { tag: r.tag, name: segments.get(r.tag)!.at(-1) ?? r.tag, pages: r.pages, total: r.total, children: [] });
      const roots: unknown[] = [];

      for (const r of kept) {
        const parent = nodes.get(segments.get(r.tag)!.slice(0, -1).join('/'));
        (parent ? parent.children : roots).push(nodes.get(r.tag));
      }

      return structuredResult({ tags: roots, totalTags: rows.length, truncated: rows.length > kept.length });
    },
  );


  server.registerTool(
    'sotai_list_properties',
    {
      outputSchema: outputSchemas.sotai_list_properties,
      annotations: READ_ONLY,
      title: 'List properties',
      description: `Lists the property keys (front matter: documents, data tables, forms, and the properties of boards, PDFs and Office files) used in one space: key, type, how many pages have it and a few sample values. Types come from the space's declared types (.sotai/properties.json, else Obsidian's .obsidian/types.json; \`declared: true\`) and are otherwise inferred from the values. Counts and samples cover only pages the caller can open. Call it before sotai_set_page_properties or before writing a base filter, to use the keys and spellings the space already has. ${CONTENT_IS_DATA_NOTE}`,
      inputSchema: { space: z.string().describe('Space slug') },
    },
    async ({ space }) => {
      // Properties are not part of a public site (same rule as sotai_query_base).
      if (publicSpaceOf(actor) !== undefined) return errorResult(NOT_ON_PUBLIC_SITE);
      const err = await checkSpaceRole(actor, space, 'viewer');

      if (err) return errorResult(err);
      const viewer = viewerOf(actor);
      const [state, samples] = await Promise.all([readSpacePropertyTypes(space, viewer), listPropertySamples(space, viewer, MCP_PROPERTY_SAMPLES)]);
      const rows = state.known.map((k) => ({ key: k.key, type: state.types[k.key] ?? k.inferred, declared: k.key in state.types, pages: k.pages, samples: samples.get(k.key) ?? [] }));
      const seen = new Set(rows.map((r) => r.key));

      // A declared type of a key no page the caller can open uses (yet): the types file is a space setting every reader sees.
      for (const [key, type] of Object.entries(state.types)) if (!seen.has(key)) rows.push({ key, type, declared: true, pages: 0, samples: [] });
      rows.sort((a, b) => b.pages - a.pages || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

      return structuredResult({ properties: rows.slice(0, MCP_PROPERTIES_MAX_KEYS), source: state.source, truncated: rows.length > MCP_PROPERTIES_MAX_KEYS });
    },
  );
}
