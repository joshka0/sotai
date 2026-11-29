import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ARCH_LIMITS, ARCH_SIDES, checkArchDiagram } from '../../shared/archDiagram.pure.js';
import { ARCHITECTURE_ICON_NAMES } from '../../shared/diagramIcons.js';
import { READ_ONLY } from './metadata.js';
import { structuredResult } from './results.js';

const outputSchema = {
  ok: z.boolean().describe('True when the diagram passed every check'),
  markdown: z.string().optional().describe('With ok: the Mermaid block and the source list, to put on a page as it is'),
  errors: z
    .array(z.looseObject({ at: z.string().describe('Path of the problem, for example nodes[2].icon'), message: z.string() }))
    .optional()
    .describe('Without ok: every problem found; fix them all, then call again'),
};

/**
 * sotai_check_diagram: no space or page is touched, so it needs no role check. The agent fills nodes, edges and groups;
 * the pure checker (shared/archDiagram.pure.ts) answers with errors to repair, or with Markdown to pass to
 * sotai_create_page or sotai_update_page. The input fields are loose on purpose: the checker reports every problem with its path.
 */
export function registerDiagrams(server: McpServer): void {
  server.registerTool(
    'sotai_check_diagram',
    {
      outputSchema,
      annotations: READ_ONLY,
      title: 'Check architecture diagram',
      description:
        `Checks an architecture diagram you describe and returns it as Markdown for sotai_create_page or sotai_update_page. Nothing is saved. You never write Mermaid: give nodes, edges and groups. ` +
        `When ok is false, fix every error (each has the path of the problem) and call again. When ok is true, put markdown on a page as it is. ` +
        `Every node needs a source: an https URL, or a repository path such as src/app.ts or src/app.ts:42; the check looks at its shape only, so read the source yourself. ` +
        `Limits: ${ARCH_LIMITS.nodes} nodes, ${ARCH_LIMITS.edges} edges, ${ARCH_LIMITS.groups} groups, labels of ${ARCH_LIMITS.label} characters without brackets, quotes or colons. ` +
        `Icons: ${ARCHITECTURE_ICON_NAMES.join(', ')}; azure:<name> icons also work.`,
      inputSchema: {
        nodes: z.array(z.unknown()).describe('Each node: { id (letters, digits, _; no Mermaid keyword), label, icon, group (a group id, optional), source }'),
        edges: z.array(z.unknown()).optional().describe(`Each edge: { from, to } node ids; optional fromSide and toSide (${ARCH_SIDES.join(', ')}; default R and L), arrow (true draws an arrow head at to)`),
        groups: z.array(z.unknown()).optional().describe('Each group: { id, label, icon (optional), parent (a group id, optional) }'),
      },
    },
    async ({ nodes, edges, groups }) => {
      const result = checkArchDiagram({ nodes, edges, groups });

      return structuredResult(result.ok ? { ok: true, markdown: result.markdown } : { ok: false, errors: result.errors });
    },
  );
}
