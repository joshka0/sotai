/**
 * `.agent/**` write contract, MCP. Over MCP nobody writes under `.agent`: a token is an agent, never an
 * administrator, and an editor's assistant runs with the editor's rights. Every create tool aimed at `.agent`
 * is refused and every change tool aimed at a `.agent` page answers "page not found"; nothing changes. Ordinary
 * paths, `notes/.agent/` included, are unchanged. Real PostgreSQL and the real tool server:
 * `DATABASE_URL=… npx vitest run server/agentWriteMcp.test.ts`.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { transferCaller } from './assetTransfer/session.js';
import { resolveIdentity } from './auth/identity.js';
import { buildSotaiMcpServer, type McpActor } from './mcp.js';
import { useAgentWorld } from './agentHidden.fixture.js';

type Writer = 'editorToken' | 'spaceAdminToken' | 'editorAssistant';

const WRITERS: Writer[] = ['editorToken', 'spaceAdminToken', 'editorAssistant'];

describe('.agent write contract: MCP (real PG)', () => {
  const w = useAgentWorld();

  async function actorOf(writer: Writer): Promise<McpActor> {
    if (writer === 'editorAssistant') return { user: w.users.editor, scopes: ['read', 'write'], tokenId: 'assistant-run', assistant: true };
    const identity = await resolveIdentity({ authorization: `Bearer ${w.tokens[writer]}` }, 'mcp');

    if (!identity) throw new Error(`no MCP identity for ${writer}`);

    return { user: identity.user, scopes: identity.scopes ?? [], tokenId: identity.credentialId, credential: transferCaller({ authorization: `Bearer ${w.tokens[writer]}` }, identity.kind, identity.credentialId) };
  }

  async function tool(writer: Writer, name: string, args: Record<string, unknown>): Promise<{ isError: boolean; text: string }> {
    const server = buildSotaiMcpServer(await actorOf(writer));
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '1.0.0' });
    await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);

    try {
      const result = await client.callTool({ name, arguments: args });

      return { isError: result.isError === true, text: JSON.stringify(result) };
    } finally {
      await client.close();
    }
  }

  const sketch = { nodes: [{ id: 'a', type: 'rectangle', x: 0, y: 0, w: 80, h: 40, label: 'A' }], edges: [] };

  const creates = (parentPath: string): Array<[string, Record<string, unknown>]> => [
    ['sotai_create_page', { space: w.space, parentPath, title: 'Sneaky page', markdown: '# Sneaky page\n\nrules\n' }],
    ['sotai_create_page', { space: w.space, parentPath, title: 'Sneaky table', kind: 'table' }],
    ['sotai_create_board', { space: w.space, parentPath, title: 'Sneaky board', sketch }],
    ['sotai_create_form', { space: w.space, parentPath, title: 'Sneaky form', fields: [{ label: 'Name', type: 'text' }] }],
    ['sotai_table_create', { space: w.space, parentPath, title: 'Sneaky data' }],
    ['sotai_save_base', { space: w.space, path: `${parentPath}/sneaky.base`, yaml: 'views:\n  - type: table\n    name: All\n' }],
  ];

  it.each(WRITERS)('%s: every create tool aimed at .agent or a folder in it is refused, and nothing is created', async (writer) => {
    const before = await w.snapshot();

    for (const parentPath of ['.agent', '.agent/sub']) {
      for (const [name, args] of creates(parentPath)) {
        const res = await tool(writer, name, args);
        expect(res.isError, `${writer} ${name} ${parentPath}: ${res.text.slice(0, 160)}`).toBe(true);
      }
    }

    expect(await w.snapshot()).toBe(before);
  });

  it.each(WRITERS)('%s: change tools aimed at a .agent page answer "page not found", and nothing changes', async (writer) => {
    const before = await w.snapshot();

    for (const id of [w.ids.rules, w.ids.deep]) {
      for (const [name, args] of [
        ['sotai_update_page', { id, markdown: '# Rewritten\n' }],
        ['sotai_set_page_properties', { id, properties: { hijacked: true }, merge: true }],
        ['sotai_update_board', { id, sketch }],
        ['sotai_save_base', { space: w.space, id, yaml: 'views:\n  - type: table\n    name: All\n' }],
        ['sotai_rename_tag', { space: w.space, from: w.tag, to: 'hijacked' }],
      ] as Array<[string, Record<string, unknown>]>) {
        const res = await tool(writer, name, args);

        if (name === 'sotai_rename_tag') {
          expect(res.text, `${writer} ${name}: a tag only the rules carry is not found, so nothing is renamed`).not.toMatch(/"pagesChanged":[1-9]/);
        } else {
          expect(res.isError, `${writer} ${name} ${id}: ${res.text.slice(0, 160)}`).toBe(true);
        }
      }
    }

    expect(await w.snapshot()).toBe(before);
  });

  it('ordinary paths are unchanged: tokens and the assistant create in notes/ and notes/.agent/ and update their pages', async () => {
    for (const writer of WRITERS) {
      for (const parentPath of ['notes', 'notes/.agent']) {
        const res = await tool(writer, 'sotai_create_page', { space: w.space, parentPath, title: `Ordinary ${writer}`, markdown: `# Ordinary ${writer}\n` });
        expect(res.isError, `${writer} ${parentPath}: ${res.text.slice(0, 160)}`).toBe(false);
      }
    }

    // The same six tools, with the same arguments, succeed on an ordinary path: they are refused above for the folder only.
    for (const [name, args] of creates('notes/mcp')) {
      const res = await tool('editorToken', name, name === 'sotai_save_base' ? { ...args, path: 'notes/mcp/ordinary.base' } : args);
      expect(res.isError, `editorToken ${name}: ${res.text.slice(0, 160)}`).toBe(false);
    }

    // The same change tools, with the same arguments, succeed on an ordinary page.
    const board = (await w.call('editor', 'POST', '/api/pages', { space: w.space, parentPath: 'notes', title: 'Ordinary board', kind: 'board' })).json().id as string;

    for (const [name, args] of [
      ['sotai_set_page_properties', { id: w.ids.guide, properties: { reviewed: true }, merge: true }],
      ['sotai_update_board', { id: board, sketch }],
      ['sotai_save_base', { space: w.space, id: w.ids.base, yaml: 'views:\n  - type: table\n    name: All\n' }],
    ] as Array<[string, Record<string, unknown>]>) {
      const res = await tool('editorToken', name, args);
      expect(res.isError, `editorToken ${name}: ${res.text.slice(0, 160)}`).toBe(false);
    }

    const updated = await tool('editorToken', 'sotai_update_page', { id: w.ids.deeper, markdown: '# Deeper agent note\n\nedited\n' });
    expect(updated.isError, updated.text.slice(0, 160)).toBe(false);
  });
});
