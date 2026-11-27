/**
 * `.agent/**` read contract, MCP. Over MCP nobody reads the `.agent` pages: a token is an agent, not the person,
 * so an administrator's token does not count (a signed-in administrator's cookie is not accepted on MCP), and an
 * editor's assistant runs with the editor's rights. list/search/read/meta/graph/base tools answer as for a page
 * that is not there. Real PostgreSQL, the real tool server and the real token identity:
 * `DATABASE_URL=… npx vitest run server/agentHiddenMcp.test.ts`.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { resolveIdentity } from './auth/identity.js';
import { transferCaller } from './assetTransfer/session.js';
import { buildSotaiMcpServer, type McpActor } from './mcp.js';
import { useAgentWorld } from './agentHidden.fixture.js';

type Reader = 'editorToken' | 'spaceAdminToken' | 'instanceAdminToken' | 'editorAssistant';

const READERS: Reader[] = ['editorToken', 'spaceAdminToken', 'instanceAdminToken', 'editorAssistant'];

describe('.agent read contract: MCP (real PG)', () => {
  const w = useAgentWorld();

  async function actorOf(reader: Reader): Promise<McpActor> {
    if (reader === 'editorAssistant') return { user: w.users.editor, scopes: ['read'], tokenId: 'assistant-run', assistant: true };
    const identity = await resolveIdentity({ authorization: `Bearer ${w.tokens[reader]}` }, 'mcp');

    if (!identity) throw new Error(`no MCP identity for ${reader}`);
    const credential = transferCaller({ authorization: `Bearer ${w.tokens[reader]}` }, identity.kind, identity.credentialId);

    return { user: identity.user, scopes: identity.scopes ?? [], tokenId: identity.credentialId, credential };
  }

  async function tool(reader: Reader, name: string, args: Record<string, unknown>): Promise<{ isError: boolean; text: string }> {
    const server = buildSotaiMcpServer(await actorOf(reader));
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

  // (Not the title or the path: the guide page, which an editor may read, links to the rules page by both.)
  const leaks = (text: string) => [w.body, w.tag, w.prop, w.ids.rules, w.ids.deep].filter((needle) => text.includes(needle));

  it.each(READERS)('%s: sotai_read_page, sotai_get_page_metadata, fetch and sotai_get_backlinks on a .agent page answer "page not found" and leak nothing', async (reader) => {
    for (const [name, args] of [['sotai_read_page', { id: w.ids.rules }], ['sotai_get_page_metadata', { id: w.ids.rules }], ['sotai_fetch', { id: w.ids.rules }], ['sotai_get_backlinks', { id: w.ids.rules }], ['sotai_read_page', { id: w.ids.deep }]] as const) {
      const res = await tool(reader, name, args);
      expect(res.isError, `${reader} ${name}`).toBe(true);
      expect(leaks(res.text), `${reader} ${name}`).toEqual([]);
    }
  });

  it.each(READERS)('%s: the lists and searches of the space leave the .agent pages out', async (reader) => {
    const calls: Array<[string, Record<string, unknown>]> = [
      ['sotai_list_tree', { space: w.space }],
      ['sotai_search_pages', { query: 'zebrafin' }],
      ['sotai_search_pages', { query: w.body, space: w.space }],
      ['sotai_search_pages', { query: `${w.title}x` }],
      ['sotai_search', { query: 'zebrafin' }],
      ['sotai_list_tags', { space: w.space }],
      ['sotai_list_orphans', { space: w.space }],
      ['sotai_list_unresolved_links', { space: w.space }],
      ['sotai_list_properties', { space: w.space }],
      ['sotai_get_graph', { space: w.space }],
      ['sotai_get_graph', { space: w.space, page: w.ids.guide }],
      ['sotai_get_backlinks', { id: w.ids.guide }],
      ['sotai_query_base', { id: w.ids.base }],
      ['sotai_list_spaces', {}],
    ];

    for (const [name, args] of calls) {
      const res = await tool(reader, name, args);
      expect(leaks(res.text), `${reader} ${name} ${JSON.stringify(args)}`).toEqual([]);
    }
  });

  it('the control that the tools work: the editor token reads the guide and finds the deeper notes/.agent page', async () => {
    const guide = await tool('editorToken', 'sotai_read_page', { id: w.ids.guide });
    expect(guide.isError).toBe(false);
    expect(guide.text).toContain('Read the');
    const found = await tool('editorToken', 'sotai_search_pages', { query: 'deeper agent', space: w.space });
    expect(found.text).toContain(w.ids.deeper);
    const deeper = await tool('editorAssistant', 'sotai_read_page', { id: w.ids.deeper });
    expect(deeper.isError).toBe(false);
    const base = await tool('editorToken', 'sotai_query_base', { id: w.ids.base });
    expect(base.text).toContain(w.ids.guide);
  });

  it.each(['editorToken', 'spaceAdminToken'] as const)('%s: an attachment upload can be started on a guide page and not on a .agent page', async (reader) => {
    const upload = (pageId: string) => tool(reader, 'sotai_begin_asset_upload', { space: w.space, pageId, filename: 'a.txt', size: 1, sha256: '0'.repeat(64), retryKey: 'k'.repeat(30) });
    const control = await upload(w.ids.guide);
    expect(control.text, reader).toContain('uploadId');
    const hidden = await upload(w.ids.rules);
    expect(hidden.text, reader).toContain('page_not_found');
    expect(hidden.text, reader).not.toContain('uploadId');
  });
});
