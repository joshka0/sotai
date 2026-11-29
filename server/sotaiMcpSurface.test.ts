import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { User } from '../shared/contracts.js';
import { buildSotaiMcpServer, MCP_WRITE_TOOL_NAMES } from './mcp.js';
import { openAssistantTools } from './assistant/tools.js';
import { RunWrites } from './db/runWrites.js';

const user: User = { id: 'rename-user', name: 'Morgan', email: 'morgan@example.com', isAdmin: false, createdAt: '2026-01-01T00:00:00.000Z', username: 'morgan' };

async function connected(scopes: ('read' | 'write')[], assistant = false) {
  const server = buildSotaiMcpServer({ user, scopes, assistant, tokenId: 'rename-surface' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'rename-contract', version: '1' });
  await Promise.all([client.connect(a), server.connect(b)]);

  return { client, close: async () => { await client.close(); await server.close(); } };
}

const required = ['sotai_share_node', 'sotai_list_my_tasks', 'sotai_search', 'sotai_fetch', 'sotai_resolve_url', 'sotai_list_spaces', 'sotai_read_page', 'sotai_create_page', 'sotai_create_board', 'sotai_create_form', 'sotai_set_page_properties', 'sotai_get_graph', 'sotai_begin_asset_upload', 'sotai_write_asset_upload_chunk', 'sotai_complete_asset_upload', 'sotai_cancel_asset_upload', 'sotai_table_schema', 'sotai_table_query', 'sotai_table_insert'];

describe('M1 and M2: external MCP names and write classification', () => {
  it('registers the renamed tool families once and rate-limits exactly the advertised writes', async () => {
    const handle = await connected(['read', 'write']);

    try {
      const { tools } = await handle.client.listTools();
      const names = tools.map(tool => tool.name);
      expect(names.filter(name => !name.startsWith('sotai_'))).toEqual([]);
      expect(names.filter(name => name.startsWith('sotai_sotai_'))).toEqual([]);

      for (const name of required) expect(names, name).toContain(name);
      const writes = tools.filter(tool => tool.annotations?.readOnlyHint === false).map(tool => tool.name).sort();
      expect(writes.length).toBeGreaterThan(10);
      expect([...MCP_WRITE_TOOL_NAMES].sort()).toEqual(writes);
    } finally { await handle.close(); }
  });

  it('refuses former external tool names at protocol dispatch, including the former resolver names', async () => {
    const handle = await connected(['read', 'write']);

    try {
      for (const name of ['share_node', 'list_my_tasks', 'search', 'fetch', 'create_page', 'begin_asset_upload', 'resolve_folio_url', 'resolve_sotai_url', 'folio_table_schema']) {
        let response = '';

        try { response = JSON.stringify(await handle.client.callTool({ name, arguments: {} })); }
        catch (error) { response = String(error); }

        expect(response, name).toMatch(/(?:unknown tool|tool[^\n]*not found|not found[^\n]*tool)/i);
      }
    } finally { await handle.close(); }
  });

  it('offers Ask no writes and excludes sharing, transfer and deep-research aliases from assistant runs', async () => {
    for (const mode of ['ask', 'agent'] as const) {
      const handle = await openAssistantTools(user, mode, { runId: 'rename-test', conversationId: 'rename-test', space: null, pageId: null, signal: new AbortController().signal, writes: new RunWrites() });

      try {
        const names = handle.definitions.map(tool => tool.name);

        for (const name of ['sotai_search', 'sotai_fetch', 'sotai_share_node', 'sotai_begin_asset_upload', 'sotai_write_asset_upload_chunk', 'sotai_get_asset_upload', 'sotai_complete_asset_upload', 'sotai_cancel_asset_upload']) expect(names).not.toContain(name);
        expect(names).toContain('sotai_read_page');

        if (mode === 'ask') expect(names.filter(name => MCP_WRITE_TOOL_NAMES.has(name))).toEqual([]);
        else expect(names).toContain('sotai_create_page');
      } finally { await handle.close(); }
    }
  });

  it('excludes private history, properties, tasks and writes from public-site assistant runs', async () => {
    const handle = await openAssistantTools(user, 'ask', { runId: 'rename-public', conversationId: 'rename-public', space: null, pageId: null, publicSpace: 'public-example', signal: new AbortController().signal, writes: new RunWrites() });

    try {
      const names = handle.definitions.map(tool => tool.name);

      for (const name of ['sotai_page_history', 'sotai_page_at_sha', 'sotai_list_properties', 'sotai_list_my_tasks']) expect(names).not.toContain(name);
      expect(names.filter(name => MCP_WRITE_TOOL_NAMES.has(name))).toEqual([]);
      expect(names).toContain('sotai_read_page');
    } finally { await handle.close(); }
  });
});
