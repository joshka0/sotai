/**
 * Off, Stop, user removal and a deadline all abort the run signal. No provider
 * request or tool call may start after that, and an open provider request is
 * closed before the run settles (tla/assistant-runtime, NoStepAfterOffOrAbort;
 * ADR 0014 rule 3). PostgreSQL, storage and MCP are real; only Cursor is mocked.
 */
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../../shared/contracts.js';
import { RunWrites } from '../db/runWrites.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });

  return { promise, resolve };
}

const sdkMock = vi.hoisted(() => {
  const agent = {
    reload: vi.fn(async () => {}),
    send: vi.fn(async (): Promise<unknown> => { throw new Error('send not stubbed'); }),
    close: vi.fn(async () => {}),
  };

  return { agent, resume: vi.fn(async () => agent), create: vi.fn(async () => agent), configure: vi.fn() };
});

vi.mock('@cursor/sdk', () => ({
  Cursor: { configure: sdkMock.configure },
  JsonlLocalAgentStore: class {},
  Agent: { resume: sdkMock.resume, create: sdkMock.create },
}));

vi.mock('./cursorCliConfig.js', () => ({ ensureAssistantCursorPermissions: vi.fn() }));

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

const { setUpTestSchema } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const { runCursorAssistant } = await import('./cursorRuntime.js');

const { buildAssistantTools } = await import('./cursorTools.js');

const { AssistantRunCancelledError } = await import('./runtimeErrors.js');

const assistantStore = await import('./store.js');

const runStore = await import('./runStore.js');

const { query } = await import('../db/pool.js');

const runs = await import('./runs.js');

const runtimePolicy = await import('./runtimePolicy.js');

/** A provider run whose stream stays open until it is cancelled; `cancelled` resolves when cancel() is called, `finishCancel` lets cancel() return. */
function openRun() {
  const cancelCalled = deferred<void>();
  const cancelDone = deferred<void>();
  const closed = deferred<void>();

  const run = {
    supports: () => true,
    async *stream() {
      yield { type: 'thinking' };
      await closed.promise;
    },
    wait: async () => ({ status: 'cancelled' }),
    cancel: vi.fn(async () => {
      cancelCalled.resolve();
      await cancelDone.promise;
      closed.resolve();
    }),
  };

  return { run, cancelCalled: cancelCalled.promise, finishCancel: () => cancelDone.resolve() };
}

describe('Cursor adapter: no provider step after abort, and the provider request closes before the run settles', () => {
  let teardownSchema: () => Promise<void>;
  let alice: User;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    alice = await fixture.createUser({ email: `abort-alice-${Date.now()}@test.local`, name: 'Alice', isAdmin: false });
  });

  afterAll(async () => {
    await teardownSchema();
    Object.defineProperty(process, 'versions', { value: realNodeVersions, configurable: true });
    await fs.rm(workspaceRoot, { recursive: true, force: true }).catch(() => {});
    await fs.rm(stateDir, { recursive: true, force: true }).catch(() => {});
  });

  beforeEach(() => {
    sdkMock.agent.reload.mockReset().mockResolvedValue(undefined);
    sdkMock.agent.send.mockReset();
  });

  const start = async (signal: AbortSignal) => {
    const conversation = await assistantStore.insertConversation({ userId: alice.id, title: 'x', cursorAgentId: `agent-${randomUUID()}`, model: 'composer-2' });

    return runCursorAssistant({ writes: new RunWrites(), runId: randomUUID(), apiKey: 'k', user: alice, conversation, message: 'hi', currentPath: null, space: null, pageId: null, runMode: 'ask', signal });
  };

  it('a run admitted under an older revision of the same runtime, with no other run in the registry, never reaches the provider', async () => {
    const admin = await fixture.createUser({ email: `abort-admin-${Date.now()}@test.local`, name: 'Admin', isAdmin: true });
    const admitted = await runtimePolicy.savePolicy({ runtime: 'cursor' }, admin.id);
    // A second save while that admission is in flight: same runtime, new revision, and no run of another runtime exists.
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, admin.id);
    sdkMock.resume.mockClear();
    sdkMock.create.mockClear();
    const conversation = await assistantStore.insertConversation({ userId: alice.id, title: 'stale', cursorAgentId: `agent-${randomUUID()}`, model: 'composer-2' });

    const { runId } = await runs.startRun({
      user: alice, conversation, message: 'hi', runMode: 'ask', currentPath: null, space: null, pageId: null,
      selection: { runtime: 'cursor', revision: admitted.revision, apiKey: 'k' },
    });

    await vi.waitFor(() => expect(runs.peek(runId)?.status).toBe('cancelled'));
    expect(sdkMock.resume).not.toHaveBeenCalled();
    expect(sdkMock.create).not.toHaveBeenCalled();
    expect(sdkMock.agent.send).not.toHaveBeenCalled();
  });

  it('Off during agent setup: the model request is never sent (TLA+ counterexample, state 5)', async () => {
    const abort = new AbortController();
    sdkMock.agent.reload.mockImplementation(async () => { abort.abort(); });
    await expect(start(abort.signal)).rejects.toBeInstanceOf(AssistantRunCancelledError);
    expect(sdkMock.agent.send).not.toHaveBeenCalled();
  });

  it('abort while send is pending: the run it starts is cancelled before the adapter settles', async () => {
    const abort = new AbortController();
    const sent = deferred<unknown>();
    sdkMock.agent.send.mockImplementation(() => sent.promise);
    const { run, finishCancel } = openRun();
    finishCancel();
    const result = start(abort.signal);
    await vi.waitFor(() => expect(sdkMock.agent.send).toHaveBeenCalled());
    abort.abort();
    sent.resolve(run);
    await expect(result).rejects.toBeInstanceOf(AssistantRunCancelledError);
    expect(run.cancel).toHaveBeenCalledTimes(1);
  });

  it('abort during the stream: the adapter settles only after the provider run is cancelled (user-removal W3)', async () => {
    const abort = new AbortController();
    const { run, cancelCalled, finishCancel } = openRun();
    sdkMock.agent.send.mockResolvedValue(run);
    let settled = false;
    const result = start(abort.signal).finally(() => { settled = true; });
    result.catch(() => undefined);
    await vi.waitFor(() => expect(sdkMock.agent.send).toHaveBeenCalled());
    abort.abort();
    await cancelCalled;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(settled).toBe(false);
    finishCancel();
    await expect(result).rejects.toBeInstanceOf(AssistantRunCancelledError);
  });

  it('a tool call after abort never reaches the tool', async () => {
    const conversation = await assistantStore.insertConversation({ userId: alice.id, title: 'tool', cursorAgentId: `agent-${randomUUID()}`, model: 'composer-2' });
    const question = await assistantStore.insertMessage(conversation.id, 'user', 'Where is the runbook?');
    const runId = randomUUID();
    await runStore.dbInsertRun({ id: runId, conversationId: conversation.id, userId: alice.id, runMode: 'ask', space: null, pageId: null, userMessageId: question.id, runtime: 'cursor', modelId: 'composer-2', region: null, configRevision: 1 });
    const abort = new AbortController();
    const handle = await buildAssistantTools(alice, 'ask', { writes: new RunWrites(), runId, conversationId: conversation.id, space: null, pageId: null, signal: abort.signal });

    try {
      abort.abort();
      const report = handle.tools.report_unanswered_question!;
      await Promise.resolve(report.execute({ question: 'Where is the runbook?', reason: 'no_answer' }, {} as never)).catch(() => undefined);
      expect(await query('SELECT 1 FROM ai_unanswered_questions WHERE run_id = $1', [runId])).toHaveLength(0);
    } finally {
      await handle.close();
    }
  });
});
