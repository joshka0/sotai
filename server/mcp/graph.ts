import type { McpActor } from './metadata.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from "zod";
import * as graph from "../graph.js";
import { outputSchemas } from "../mcpOutputSchemas.js";
import { MCP_GRAPH_DEFAULT_PAGES, MCP_GRAPH_MAX_PAGES, READ_ONLY } from './metadata.js';
import { checkPageRole, checkSpaceRole, viewerOf } from './authorization.js';
import { errorResult } from './results.js';

export function registerGraph(server: McpServer, actor: McpActor, hasWriteScope: boolean, pageUrl: (space: string, id: string) => string, options: { origin?: string }): void {


  // Graph view (16.10.2026): the link graph, with the REST routes' access rules (server/graph.ts).
  server.registerTool(
    'sotai_get_graph',
    {
      outputSchema: outputSchemas.sotai_get_graph,
      annotations: READ_ONLY,
      title: 'Get link graph',
      description:
        'Returns the link graph of one space as nodes and edges, from pages the caller can see: each node is a page (id, title, kind, path, tags, degree = distinct neighbours) and each edge a link source -> target with its count. With page, only that page and the pages within depth link hops of it (1-3, default 1), following links out of it, into it, or both. Optional nodes: tags (page -> tag edges), files (attachments linked from pages), unresolved (link targets that do not exist). Use it to find hub pages, clusters and how pages connect; sotai_read_page a node id for its content. Pages beyond limit (default 300) are left out, most recently changed kept, and truncated says so.',
      inputSchema: {
        space: z.string().describe('Space slug'),
        page: z.string().optional().describe('Page id: return only its neighbourhood'),
        depth: z.number().int().optional().describe('Link hops from page, 1-3 (default 1)'),
        direction: z.enum(['both', 'in', 'out']).optional().describe('With page: follow links out of it, into it, or both (default)'),
        tags: z.boolean().optional().describe('Include tags as nodes (default false)'),
        files: z.boolean().optional().describe('Include linked space files as nodes (default false)'),
        unresolved: z.boolean().optional().describe('Include link targets that do not exist (default false)'),
        orphans: z.boolean().optional().describe('Keep pages without links (default true)'),
        limit: z.number().int().optional().describe('Maximum number of pages (1-2000, default 300)'),
      },
    },
    async ({ space, page, depth, direction, tags, files, unresolved, orphans, limit }) => {
      const err = await checkSpaceRole(actor, space, 'viewer');

      if (err) return errorResult(err);
      const options = graph.parseGraphOptions({ tags, files, unresolved, orphans });
      const cap = Math.min(MCP_GRAPH_MAX_PAGES, graph.clampGraphLimit(limit, MCP_GRAPH_DEFAULT_PAGES));
      let result;

      if (page) {
        const { entry, error } = await checkPageRole(actor, page, 'viewer');

        if (error || !entry || entry.space !== space) return errorResult(error ?? 'page not found');
        result = await graph.getLocalGraph({ id: entry.id, space: entry.space }, viewerOf(actor), {
          depth: graph.clampDepth(depth),
          direction: graph.parseDirection(direction),
          options,
          limit: cap,
        });
      } else {
        result = await graph.getSpaceGraph(space, viewerOf(actor), options, cap);
      }

      // Compact for a model's context: no timestamps or statuses, no empty tag lists.
      const nodes = result.nodes.map((n) => ({ id: n.id, title: n.title, kind: n.kind, ...(n.path ? { path: n.path } : {}), ...(n.tags?.length ? { tags: n.tags } : {}), degree: n.degree }));
      const compact = { nodes, edges: result.edges, totalPages: result.totalPages, truncated: result.truncated, limit: result.limit, ...(result.center ? { center: result.center } : {}) };

      return { content: [{ type: 'text', text: JSON.stringify(compact) }], structuredContent: compact };
    },
  );
}
