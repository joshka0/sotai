/**
 * The Cursor agent receives MCP tools only: its built-in file or shell tools
 * could bypass the access checks of the Sotai tools (toolAccess.test.ts).
 * PostgreSQL, storage and MCP are real; only Cursor is mocked.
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

// cursorRuntime.ts gates on Node >= 22.13; the SDK is mocked, so fake the version on an older Node (same as toolAccess.test.ts).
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

const authStore = await import('../fixture.js');

const storage = await import('../fixture.js');

const { runCursorAssistant, ASSISTANT_BUILTIN_TOOLS } = await import('./cursorRuntime.js');

const assistantStore = await import('./store.js');

describe('the Cursor agent is offered the MCP tool family only (real PG, mocked Cursor SDK)', () => {
  let teardownSchema: () => Promise<void>;
  const stamp = Date.now();
  let alice: User;
  let slugA: string;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    alice = await authStore.createUser({ email: `builtin-alice-${stamp}@test.local`, name: 'Alice', isAdmin: false });
    slugA = (await storage.createSpace(`Builtin Alpha ${stamp}`, alice.id)).slug;
    await authStore.setMembership(slugA, alice.id, 'admin');
  });

  afterAll(async () => {
    await deleteTestSpace(slugA).catch(() => {});
    await teardownSchema();
    Object.defineProperty(process, 'versions', { value: realNodeVersions, configurable: true });
    await fs.rm(workspaceRoot, { recursive: true, force: true }).catch(() => {});
    await fs.rm(stateDir, { recursive: true, force: true }).catch(() => {});
  });

  // -------------------------------------------------------------------------
  // No OS sandbox: the Cursor agent must be offered the MCP tool family only
  // -------------------------------------------------------------------------

  it('every run restricts the Cursor agent\'s built-in tools to `mcp` — on create and on resume — so no shell/read/grep/glob/web tool exists to open files outside the Sotai tools', async () => {
    expect(ASSISTANT_BUILTIN_TOOLS).toEqual(['mcp']);
    const conversation = await assistantStore.insertConversation({ userId: alice.id, title: 'x', cursorAgentId: `agent-${stamp}`, model: 'composer-2' });

    const run = (mode: 'ask' | 'agent') =>
      runCursorAssistant({ writes: new RunWrites(), runId: 'r1', apiKey: 'k', user: alice, conversation, message: 'hi', currentPath: null, space: slugA, pageId: null, runMode: mode });

    sdkMock.resume.mockClear();
    sdkMock.create.mockClear();
    // First: resume finds nothing -> create is used.
    sdkMock.resume.mockRejectedValueOnce(new Error('agent not found'));
    expect(await run('ask')).toBe('Stub reply');
    expect(sdkMock.create).toHaveBeenCalledTimes(1);
    expect((sdkMock.create.mock.calls[0]![0] as { tools?: string[] }).tools).toEqual(['mcp']);
    // Second: an existing agent is resumed — the restriction is not persisted by the SDK, so it must be passed again.
    expect(await run('agent')).toBe('Stub reply');
    expect(sdkMock.resume).toHaveBeenCalledTimes(2);
    expect((sdkMock.resume.mock.calls[1]![1] as { tools?: string[] }).tools).toEqual(['mcp']);

    for (const call of [...sdkMock.create.mock.calls.map((c) => c[0]), ...sdkMock.resume.mock.calls.map((c) => c[1])]) {
      const options = call as { tools?: string[]; disallowedTools?: string[]; local?: { customTools?: Record<string, unknown> } };
      expect(options.tools).toBeDefined();
      expect(Object.keys(options.local?.customTools ?? {})).toContain('read_skill');
    }
  });
});
