/**
 * The tool surface the assistant offers: no file, command or URL tool; Ask
 * offers exactly the read tools and Agent adds exactly the write tools; the
 * MCP server refuses a write tool to a read-scoped actor; read_skill opens
 * shipped skills only. Split from toolAccess.test.ts, which checks what the
 * offered tools return. PostgreSQL, storage and MCP are real; only Cursor is
 * mocked.
 */
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { User } from '../../shared/contracts.js';
import { RunWrites } from '../db/runWrites.js';

const sdkMock = vi.hoisted(() => {
  const run = { supports: () => false, wait: async () => ({ status: 'finished', result: 'Stub reply' }), cancel: async () => {} };
  const agent = { reload: async () => {}, send: vi.fn(async () => run), close: async () => {} };

  return {
    resume: vi.fn(async (_id: string, _options: unknown) => agent),
    create: vi.fn(async (_options: unknown) => agent),
    configure: vi.fn(),
  };
});

vi.mock('@cursor/sdk', () => ({
  Cursor: { configure: sdkMock.configure },
  JsonlLocalAgentStore: class {},
  Agent: { resume: sdkMock.resume, create: sdkMock.create },
}));

vi.mock('./cursorCliConfig.js', () => ({ ensureAssistantCursorPermissions: vi.fn() }));

// cursorRuntime.ts gates on Node >= 22.13; the SDK is mocked, so fake the version on an older Node (same as spaceAccess.test.ts).
const realNodeVersions = process.versions;

{
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);

  if (major < 22 || (major === 22 && minor < 13)) {
    Object.defineProperty(process, 'versions', { value: { ...process.versions, node: '22.13.0' }, configurable: true });
  }
}

const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'sotai-assistant-ws-'));

const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sotai-assistant-state-'));

process.env.CURSOR_AGENT_WORKSPACE_ROOT = workspaceRoot;

process.env.CURSOR_AGENT_STATE_DIR = stateDir;

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const { MCP_ONLY_TOOL_NAMES, READ_SKILL_TOOL } = await import('./tools.js');

const { buildAssistantTools } = await import('./cursorTools.js');

const { MCP_WRITE_TOOL_NAMES } = await import('../mcp.js');

type Tools = Awaited<ReturnType<typeof buildAssistantTools>>;

describe('the assistant tool surface (real PG, in-process MCP, mocked Cursor SDK)', () => {
  let teardownSchema: () => Promise<void>;
  const stamp = Date.now();
  const open: Tools[] = [];

  // bob administers a space of his own; alice administers space A with one page; eve is a member of nothing.
  let alice: User;
  let bob: User;
  let eve: User;
  let slugA: string;
  let slugBob: string;
  const ids = { a: '' };

  async function tools(user: User, mode: 'ask' | 'agent' = 'ask'): Promise<Tools> {
    const handle = await buildAssistantTools(user, mode, { writes: new RunWrites(), runId: 'r', conversationId: 'c', space: null, pageId: null, signal: new AbortController().signal });
    open.push(handle);

    return handle;
  }

  /** Calls one tool and returns the whole answer as text, whether it succeeded or not. */
  async function call(handle: Tools, name: string, args: Record<string, unknown> = {}): Promise<{ text: string; isError: boolean }> {
    const tool = handle.tools[name];

    if (!tool) throw new Error(`tool ${name} is not offered`);
    const result = (await tool.execute(args as never, {} as never)) as unknown;

    if (typeof result === 'string') return { text: result, isError: false };
    const r = result as { content?: Array<{ text?: string }>; isError?: boolean };

    return { text: (r.content ?? []).map((c) => c.text ?? '').join('\n'), isError: !!r.isError };
  }

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const mk = (name: string) => fixture.createUser({ email: `surface-${name}-${stamp}@test.local`, name, isAdmin: false });
    [alice, bob, eve] = await Promise.all([mk('alice'), mk('bob'), mk('eve')]);
    slugA = (await fixture.createSpace(`Surface Alpha ${stamp}`, alice.id)).slug;
    slugBob = (await fixture.createSpace(`Surface Bravo ${stamp}`, bob.id)).slug;
    await fixture.setMembership(slugA, alice.id, 'admin');
    await fixture.setMembership(slugBob, bob.id, 'admin');
    ids.a = (await fixture.createPage({ space: slugA, parentPath: '', title: `Alpha notes ${stamp}`, kind: 'doc' }, { docBody: '# Alpha notes\n\nOpen notes.\n' })).id;
  });

  afterAll(async () => {
    await Promise.all(open.map((h) => h.close()));

    for (const slug of [slugA, slugBob]) await deleteTestSpace(slug).catch(() => {});
    await teardownSchema();
    Object.defineProperty(process, 'versions', { value: realNodeVersions, configurable: true });
    await fs.rm(workspaceRoot, { recursive: true, force: true }).catch(() => {});
    await fs.rm(stateDir, { recursive: true, force: true }).catch(() => {});
  });


  it('the model is offered no tool that takes a file path, a command or a URL', async () => {
    const names = Object.keys((await tools(bob, 'agent')).tools);
    expect(names.sort()).toEqual(
      [
        'sotai_board_ops', 'sotai_check_diagram', 'sotai_create_board', 'sotai_create_form', 'sotai_create_page', 'sotai_table_add_column', 'sotai_table_create', 'sotai_table_delete',
        'sotai_table_delete_column', 'sotai_table_delete_view', 'sotai_table_insert', 'sotai_table_list', 'sotai_table_query', 'sotai_table_save_view', 'sotai_table_schema',
        'sotai_table_update', 'sotai_table_update_column', 'sotai_get_backlinks', 'sotai_get_graph', 'sotai_get_page_metadata', 'sotai_list_my_tasks', 'sotai_list_orphans', 'sotai_list_properties', 'sotai_list_spaces', 'sotai_list_tags',
        'sotai_list_tree', 'sotai_list_unresolved_links', 'sotai_query_base', 'sotai_read_page', 'read_skill', 'sotai_rename_tag', 'report_unanswered_question',
        'sotai_resolve_url', 'sotai_save_base', 'sotai_search_pages', 'sotai_set_page_properties', 'sotai_update_board', 'sotai_update_form', 'sotai_update_page',
      ].sort(),
    );
    // `sotai_search` / `sotai_fetch` are the ChatGPT-named MCP wrappers; the assistant has sotai_search_pages / sotai_read_page instead, in either mode.
    const askNames = Object.keys((await tools(bob, 'ask')).tools);
    expect(askNames).not.toContain('sotai_search');
    expect(askNames).not.toContain('sotai_fetch');

    // Ask mode reads tags and properties but offers no tool that edits them or a base.
    for (const name of ['sotai_list_tags', 'sotai_list_properties']) expect(askNames).toContain(name);

    for (const name of ['sotai_rename_tag', 'sotai_set_page_properties', 'sotai_save_base']) expect(askNames).not.toContain(name);
  });

  it('Ask offers exactly the read tools and Agent adds exactly the write tools: one list (MCP_WRITE_TOOL_NAMES), forms, tables, bases and sotai_board_ops included', async () => {
    const agentNames = Object.keys((await tools(bob, 'agent')).tools).sort();
    const askNames = Object.keys((await tools(bob, 'ask')).tools).sort();
    expect(agentNames.filter((name) => !MCP_WRITE_TOOL_NAMES.has(name))).toEqual(askNames);

    // MCP-only tools (search, fetch and the attachment transfer) reach neither mode; every other writer reaches Agent only.
    for (const name of MCP_ONLY_TOOL_NAMES) {
      expect(agentNames, name).not.toContain(name);
      expect(askNames, name).not.toContain(name);
    }

    for (const name of [...MCP_WRITE_TOOL_NAMES].filter((tool) => !MCP_ONLY_TOOL_NAMES.has(tool))) {
      expect(agentNames, name).toContain(name);
      expect(askNames, name).not.toContain(name);
    }

    // Reading a form, a table's views, a base and the tags stays available in Ask.
    for (const name of ['sotai_read_page', 'sotai_table_schema', 'sotai_table_query', 'sotai_query_base', 'sotai_list_tags', 'sotai_list_properties', 'sotai_check_diagram']) expect(askNames).toContain(name);
    // sotai_board_ops used to slip into Ask through a hand-kept copy of the write list.
    expect(askNames).not.toContain('sotai_board_ops');
  });

  it('a write tool reaching an Ask actor anyway is still refused by the MCP server: the actor holds only the read scope', async () => {
    const ask = await tools(alice, 'ask');
    expect(ask.tools.sotai_create_form).toBeUndefined();
    const { buildSotaiMcpServer } = await import('../mcp.js');
    const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
    const { InMemoryTransport } = await import('@modelcontextprotocol/sdk/inMemory.js');
    const server = buildSotaiMcpServer({ user: alice, scopes: ['read'], tokenId: 'assistant' });
    const [c, s] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 't', version: '1' });
    await Promise.all([client.connect(c), server.connect(s)]);

    try {
      for (const [name, args] of [
        ['sotai_create_form', { space: slugA, title: 'Nope', fields: [{ label: 'Q' }] }],
        ['sotai_update_form', { id: ids.a, title: 'Nope' }],
        ['sotai_table_save_view', { id: ids.a, name: 'Nope' }],
      ] as const) {
        const r = await client.callTool({ name, arguments: args });
        expect(r.isError, name).toBe(true);
        expect((r.content as Array<{ text?: string }>)[0]?.text, name).toContain('write scope');
      }
    } finally {
      await client.close();
    }
  });

  it('read_skill returns a shipped skill and nothing else: a path is not a skill name', async () => {
    const t = await tools(eve);
    const ok = await call(t, READ_SKILL_TOOL, { name: 'sotai-mcp' });
    expect(ok.isError).toBe(false);
    expect(ok.text).toContain('sotai_list_spaces');
    // The builders' skills ship too: forms (sotai_create_form/sotai_update_form) and bases (sotai_save_base syntax with an example).
    expect((await call(t, READ_SKILL_TOOL, { name: 'sotai-forms' })).text).toContain('sotai_create_form');
    expect((await call(t, READ_SKILL_TOOL, { name: 'sotai-bases' })).text).toContain('sotai_save_base');

    for (const name of ['../../../.env', '/etc/passwd', 'sotai-mcp/../sotai-tables', '..', '', 'SOTAI-MCP']) {
      const out = await call(t, READ_SKILL_TOOL, { name });
      expect(out.isError, name).toBe(true);
      expect(out.text).toContain('Unknown skill');
    }

    expect((await call(t, READ_SKILL_TOOL, {})).isError).toBe(true);
  });
});
