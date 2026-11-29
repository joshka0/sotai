/**
 * Run steps on a public site (ADR 0027): a visitor's Ask AI run records its tool calls with name, status and input
 * only. No result and no reasoning is emitted, stored or replayed, even when the runtime reports them. Checked on the
 * public events route, on the public conversation route and in ai_messages.steps.
 *
 * Real PostgreSQL (per-file schema), the real public routes via Fastify inject, the real RunManager and Cursor
 * adapter. Only the Cursor SDK is replaced; its run reports a thinking passage and a tool call with a result.
 */
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AssistantStep, PublicAssistantConversation, PublicAssistantRunStarted } from '../../shared/contracts.js';

const sdkMock = vi.hoisted(() => {
  const events = [
    { type: 'thinking', text: 'PUBLIC_THOUGHT_MARK the visitor must not see this.' },
    { type: 'tool_call', call_id: 'call-1', name: 'sotai_search_pages', status: 'running', args: { query: 'install' } },
    { type: 'tool_call', call_id: 'call-1', name: 'sotai_search_pages', status: 'completed', args: { query: 'install' }, result: 'PUBLIC_RESULT_MARK page text' },
  ];

  const run = {
    supports: () => true,
    async *stream() { yield* events; },
    wait: async () => ({ status: 'finished', result: 'Install with npm.' }),
    cancel: async () => {},
  };

  const agent = { reload: async () => {}, send: vi.fn(async () => run), close: async () => {} };

  return { resume: vi.fn(async () => agent), create: vi.fn(async () => agent), configure: vi.fn() };
});

vi.mock('@cursor/sdk', () => ({
  Cursor: { configure: sdkMock.configure },
  JsonlLocalAgentStore: class {},
  Agent: { resume: sdkMock.resume, create: sdkMock.create },
}));

// Writes ~/.cursor/cli-config.json: must never run from a test.
vi.mock('./cursorCliConfig.js', () => ({ ensureAssistantCursorPermissions: vi.fn() }));

const realNodeVersions = process.versions;

{
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);

  if (major < 22 || (major === 22 && minor < 13)) {
    Object.defineProperty(process, 'versions', { value: { ...process.versions, node: '22.13.0' }, configurable: true });
  }
}

const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'sotai-public-steps-ws-'));

const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sotai-public-steps-state-'));

process.env.CURSOR_AGENT_WORKSPACE_ROOT = workspaceRoot;

process.env.CURSOR_AGENT_STATE_DIR = stateDir;

const { loadEnv } = await import('../env.js');

loadEnv();

const saved = { secret: process.env.FOLIO_SECRET, cursorKey: process.env.CURSOR_API_KEY };

process.env.FOLIO_SECRET = 'public-steps-test-secret-0123456789abcdef';

delete process.env.CURSOR_API_KEY;

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const authStore = await import('../fixture.js');

const storage = await import('../fixture.js');

const { setSpacePublicSettings } = await import('../publicSites.js');

const sharedKeys = await import('./sharedKeys.js');

const runs = await import('./runs.js');

const { query } = await import('../db/pool.js');

const { buildApp, waitUntil } = await import('./publicRoutes.testApp.js');

describe('run steps on a public site (real PG, fastify inject, mocked Cursor SDK)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let slug = '';
  const stamp = Date.now();

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const admin = await authStore.createUser({ email: `pubsteps-admin-${stamp}@test.local`, name: 'Admin', isAdmin: true });
    await (await import('./runtimePolicy.js')).savePolicy({ runtime: 'cursor' }, admin.id);
    slug = (await storage.createSpace(`Pub Steps ${stamp}`, admin.id)).slug;
    await authStore.setMembership(slug, admin.id, 'admin');
    await authStore.setSpaceVisibility(slug, 'public');
    await setSpacePublicSettings(slug, { subdomain: null, domain: null, allowDownload: false, allowAssistant: true });
    await sharedKeys.saveSpaceKey(slug, 'space-key-pub', 'pub-key', null, admin.id);
    app = await buildApp();
  });

  afterAll(async () => {
    await app?.close();
    await deleteTestSpace(slug).catch(() => {});
    await teardownSchema();
    const restore = (name: string, value: string | undefined) => (value === undefined ? delete process.env[name] : (process.env[name] = value));
    restore('FOLIO_SECRET', saved.secret);
    restore('CURSOR_API_KEY', saved.cursorKey);
    Object.defineProperty(process, 'versions', { value: realNodeVersions, configurable: true });
    await fs.rm(workspaceRoot, { recursive: true, force: true }).catch(() => {});
    await fs.rm(stateDir, { recursive: true, force: true }).catch(() => {});
  });

  async function ask() {
    const res = await app.inject({ method: 'POST', url: `/api/public/spaces/${slug}/assistant/runs`, payload: { message: 'How do I install it?' }, remoteAddress: '203.0.113.9' });
    expect(res.statusCode).toBe(202);
    const started = res.json<PublicAssistantRunStarted>();
    await waitUntil(() => runs.peek(started.runId)?.status === 'done');

    return started;
  }

  const eventsBody = async (started: PublicAssistantRunStarted, since = 0) =>
    (await app.inject({ method: 'GET', url: `/api/public/spaces/${slug}/assistant/runs/${started.runId}/events?since=${since}&guestToken=${started.guestToken}` })).body;

  const parse = (body: string) => body.split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, any>); // eslint-disable-line @typescript-eslint/no-explicit-any
  const marks = /PUBLIC_RESULT_MARK|PUBLIC_THOUGHT_MARK/;

  it('AS17 the events route sends tool steps with name, status and input only: never a result, never reasoning', async () => {
    const started = await ask();
    const body = await eventsBody(started);
    const events = parse(body);
    const steps = events.filter((e) => e.type === 'step').map((e) => e.step as AssistantStep);
    expect(steps.length).toBeGreaterThan(0); // positive control: the visitor does get tool steps

    for (const step of steps) {
      expect(step.kind).toBe('tool');
      expect(step).toMatchObject({ name: 'sotai_search_pages' });
      expect(step).not.toHaveProperty('output');
    }

    expect(steps.map((s) => (s as { status: string }).status)).toContain('complete');
    expect(JSON.parse((steps[0] as { input: string }).input)).toEqual({ query: 'install' });
    expect(body).not.toMatch(marks);
    expect(events.at(-1)!.type).toBe('complete');

    // A reconnect replays the same restricted steps.
    const firstStep = events.find((e) => e.type === 'step')!;
    const replay = await eventsBody(started, firstStep.seq - 1);
    expect(parse(replay).filter((e) => e.type === 'step')).toHaveLength(steps.length);
    expect(replay).not.toMatch(marks);
  });

  it('AS17 the public conversation route returns the saved tool steps without output and no reasoning, and nothing more is stored', async () => {
    const started = await ask();
    const res = await app.inject({ method: 'GET', url: `/api/public/spaces/${slug}/assistant/conversations/${started.conversationId}?guestToken=${started.guestToken}` });
    expect(res.statusCode).toBe(200);
    const conversation = res.json<PublicAssistantConversation>();
    const answer = conversation.messages.find((m) => m.role === 'assistant')!;
    expect(answer.content).toBe('Install with npm.');
    expect(answer.steps).toMatchObject([{ kind: 'tool', name: 'sotai_search_pages', status: 'complete' }]);
    expect(answer.steps![0]).not.toHaveProperty('output');
    expect(res.body).not.toMatch(marks);

    const rows = await query<{ steps: unknown }>("SELECT steps FROM ai_messages WHERE conversation_id = $1 AND role = 'assistant'", [started.conversationId]);
    expect(JSON.stringify(rows)).not.toMatch(marks);
    expect(JSON.stringify(rows)).not.toContain('"reasoning"');
  });
});
