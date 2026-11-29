/**
 * sotai_check_diagram (server/mcp/diagrams.ts): an agent describes an architecture diagram and gets either errors to repair
 * or Markdown for sotai_create_page. It touches no space or page, so every token gets the same answer. Uses the SDK's
 * in-memory transport, so tool registration, zod input schemas and the output schema are real.
 */
import { describe, expect, it } from 'vitest';
import type { User } from '../shared/contracts.js';
import { FOLIO_MCP_INSTRUCTIONS, type McpActor } from './mcp.js';
import { connectedClient, resultJson, resultText } from './mcpCases/common0.js';

const readToken: McpActor = { user: { id: 'reader' } as User, scopes: ['read'], tokenId: 'check-diagram-read' };

const writeToken: McpActor = { user: { id: 'writer' } as User, scopes: ['read', 'write'], tokenId: 'check-diagram-write' };

const GOOD = {
  groups: [{ id: 'platform', label: 'Platform', icon: 'cloud' }],
  nodes: [
    { id: 'api', label: 'Orders API', icon: 'api', group: 'platform', source: 'server/orders.ts:42' },
    { id: 'db', label: 'Orders DB', icon: 'database', group: 'platform', source: 'https://example.com/docs/orders-db' },
  ],
  edges: [{ from: 'api', to: 'db', arrow: true }],
};

const BAD = { nodes: [{ id: 'in', label: 'Bad: label', icon: 'unicorn', source: '/etc/passwd' }] };

async function check(actor: McpActor, args: Record<string, unknown>) {
  const { client, close } = await connectedClient(actor);

  try {
    return await client.callTool({ name: 'sotai_check_diagram', arguments: args });
  } finally {
    await close();
  }
}

describe('sotai_check_diagram MCP tool', () => {
  it('is listed as a read-only tool with a title and an output schema', async () => {
    const { client, close } = await connectedClient(readToken);

    try {
      const tool = (await client.listTools()).tools.find((t) => t.name === 'sotai_check_diagram');
      expect(tool).toBeDefined();
      expect(tool!.annotations?.title ?? tool!.title).toBeTruthy();
      expect(tool!.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
      expect(tool!.outputSchema?.properties).toHaveProperty('ok');
      expect(tool!.inputSchema.required).toEqual(['nodes']);
    } finally {
      await close();
    }
  });

  it('is also listed for a write token, and gives the same answers to a read and a write token', async () => {
    const asReader = await check(readToken, GOOD);
    const asWriter = await check(writeToken, GOOD);
    expect(asWriter).toEqual(asReader);
    expect(resultJson(asReader)).toMatchObject({ ok: true });
    expect(resultJson(await check(readToken, BAD))).toEqual(resultJson(await check(writeToken, BAD)));
  });

  it('returns ok and the Markdown for a good candidate, with no errors key', async () => {
    const result = await check(readToken, GOOD);
    const body = resultJson(result) as { ok: boolean; markdown: string; errors?: unknown };
    expect(result.isError).toBeFalsy();
    expect(body.ok).toBe(true);
    expect(body).not.toHaveProperty('errors');
    expect(body.markdown).toContain('```mermaid\narchitecture-beta\n');
    expect(body.markdown).toContain('    api:R --> L:db');
    expect(body.markdown).toContain('- Orders API: server/orders.ts:42');
    expect(result.structuredContent).toEqual(body);
  });

  it('returns every error with its path for a bad candidate, and does not mark the call as failed', async () => {
    const result = await check(readToken, BAD);
    const body = resultJson(result) as { ok: boolean; errors: Array<{ at: string; message: string }>; markdown?: unknown };
    expect(result.isError).toBeFalsy();
    expect(body.ok).toBe(false);
    expect(body).not.toHaveProperty('markdown');
    expect(body.errors.map((e) => e.at)).toEqual(['nodes[0].id', 'nodes[0].label', 'nodes[0].icon', 'nodes[0].source']);
    expect(result.structuredContent).toEqual(body);
  });

  it.each([['missing', {}], ['a string', { nodes: 'x' }], ['an object', { nodes: { id: 'a' } }], ['edges not an array', { nodes: GOOD.nodes, edges: 'x' }]])(
    'answers an input-shape error, not a crash, when nodes is %s',
    async (_label, args) => {
      const { client, close } = await connectedClient(readToken);

      try {
        const outcome = await client.callTool({ name: 'sotai_check_diagram', arguments: args }).then(
          (result) => ({ rejected: false as const, result }),
          (error: unknown) => ({ rejected: true as const, error }),
        );

        if (outcome.rejected) expect(String(outcome.error)).toMatch(/nodes|edges|invalid/i);
        else {
          expect(outcome.result.isError).toBe(true);
          expect(resultText(outcome.result)).toMatch(/nodes|edges|invalid/i);
        }

        // The session still works afterwards.
        expect(resultJson(await client.callTool({ name: 'sotai_check_diagram', arguments: GOOD }))).toMatchObject({ ok: true });
      } finally {
        await close();
      }
    },
  );

  it('passes items of the wrong type to the checker, which answers with a path error', async () => {
    const body = resultJson(await check(readToken, { nodes: [1], edges: ['x'], groups: [null] })) as { ok: boolean; errors: Array<{ at: string }> };
    expect(body.ok).toBe(false);
    expect(body.errors.map((e) => e.at)).toEqual(['groups[0]', 'nodes[0]', 'edges[0]']);
  });

  it('never returns the checked diagram object, only ok with markdown or errors', async () => {
    for (const args of [GOOD, BAD]) {
      const result = await check(readToken, args);
      expect(Object.keys(result.structuredContent as object)).not.toContain('diagram');
      expect(resultText(result)).not.toContain('"diagram"');
    }
  });

  it('is named in the server instructions, so an agent knows to call it', () => {
    expect(FOLIO_MCP_INSTRUCTIONS).toContain('sotai_check_diagram');
  });
});
