/**
 * Settle after a policy change and Stop wait for every run that has not yet
 * stored its terminal row and emitted its terminal event, whatever its
 * in-memory status (tla/assistant-runtime, ShutdownWaitsForTerminal). A run
 * sets its status before the terminal save, so the status alone cannot tell.
 * The provider and the terminal save are held open by the test; PostgreSQL
 * is real for everything else.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AssistantRunEvent } from '../../shared/contracts.js';
import { RunWrites } from '../db/runWrites.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

const held = vi.hoisted(() => ({
  provider: null as null | { resolve: (text: string) => void; reject: (error: unknown) => void; signal: AbortSignal },
  terminalSave: null as null | { started: () => void; release: Promise<void> },
  /** Every terminal save fails with this error instead of writing. */
  terminalError: null as null | Error,
}));

vi.mock('./runtime.js', () => ({
  executeAssistantRuntime: vi.fn(
    ({ signal }: { signal: AbortSignal }) =>
      new Promise<string>((resolve, reject) => {
        held.provider = { resolve, reject, signal };
      }),
  ),
}));

vi.mock('./runStore.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('./runStore.js')>();

  return {
    ...original,
    dbFinishRun: vi.fn(async (...args: Parameters<typeof original.dbFinishRun>) => {
      if (held.terminalSave) {
        held.terminalSave.started();
        await held.terminalSave.release;
      }

      if (held.terminalError) throw held.terminalError;

      return original.dbFinishRun(...args);
    }),
  };
});

const { setUpTestSchema } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const assistantStore = await import('./store.js');

const runs = await import('./runs.js');

const { settleRunsOutside } = await import('./runDrain.js');

const runtimePolicy = await import('./runtimePolicy.js');

const { buildAssistantTools } = await import('./cursorTools.js');

const { admitRuntime } = await import('./admission.js');

const { getPool, query } = await import('../db/pool.js');

describe('settle and Stop wait for the terminal save, not the in-memory status', () => {
  let teardownSchema: (() => Promise<void>) | undefined;
  let adminId: string;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    adminId = (await fixture.createUser({ email: `settle-admin-${Date.now()}@test.local`, name: 'Settle Admin', isAdmin: true })).id;
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
  });

  afterAll(async () => {
    await teardownSchema?.();
  });

  it('a run whose error save is pending when Off is stored: settle answers only after the terminal row and event (Shutdown trace)', async () => {
    const user = await fixture.createUser({ email: `settle-${Date.now()}@test.local`, name: 'Settle Tester', isAdmin: false });
    const conversation = await assistantStore.insertConversation({ userId: user.id, title: 'settle', cursorAgentId: `agent-${Date.now()}`, model: 'auto' });
    const saveStarted = deferred<void>();
    const release = deferred<void>();
    held.terminalSave = { started: () => saveStarted.resolve(), release: release.promise };

    const { runId } = await runs.startRun({
      user,
      conversation,
      message: 'Hello',
      runMode: 'ask',
      currentPath: null,
      space: null,
      pageId: null,
      selection: { runtime: 'cursor', revision: 1, apiKey: 'test-key' },
    });

    const events: AssistantRunEvent[] = [];
    runs.subscribe(runId, 0, (event) => events.push(event));
    held.provider!.reject(new Error('provider failed'));
    await saveStarted.promise;
    expect(runs.peek(runId)?.status).toBe('error');

    await runtimePolicy.savePolicy({ runtime: 'off' }, adminId);
    let settledAt: number | null = null;

    const settle = settleRunsOutside('off', 2_000).then((ok) => {
      settledAt = events.length;

      return ok;
    });

    let stopped = false;

    const stop = runs.stop(runId, user.id).then((found) => {
      stopped = true;

      return found;
    });

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(settledAt).toBeNull();
    expect(stopped).toBe(false);

    release.resolve();
    expect(await settle).toBe(true);
    expect(await stop).toBe(true);
    expect(events.slice(0, settledAt!).some((event) => event.type === 'error')).toBe(true);
  });

  it('a run whose error save is pending when Off is stored: its signal aborts, so a queued tool callback cannot pass the tool-handle check', async () => {
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
    const user = await fixture.createUser({ email: `settle-abort-${Date.now()}@test.local`, name: 'Settle Abort Tester', isAdmin: false });

    const conversation = await assistantStore.insertConversation({
      userId: user.id,
      title: 'settle abort',
      cursorAgentId: `agent-${Date.now()}`,
      model: 'auto',
    });

    const saveStarted = deferred<void>();
    const release = deferred<void>();
    held.terminalSave = { started: () => saveStarted.resolve(), release: release.promise };

    const { runId } = await runs.startRun({
      user,
      conversation,
      message: 'Hello',
      runMode: 'ask',
      currentPath: null,
      space: null,
      pageId: null,
      selection: { runtime: 'cursor', revision: 3, apiKey: 'test-key' },
    });

    const { signal } = held.provider!;
    held.provider!.reject(new Error('provider failed'));
    await saveStarted.promise;
    expect(runs.peek(runId)?.status).toBe('error');
    // The run aborts its own signal when it turns terminal, before the terminal save (fix round 3).
    expect(signal.aborted).toBe(true);

    await runtimePolicy.savePolicy({ runtime: 'off' }, adminId);
    expect(signal.aborted).toBe(true);
    release.resolve();
    expect(await settleRunsOutside('off', 2_000)).toBe(true);
  });

  it('a tool callback the SDK delivers after the terminal save never reaches the tool', async () => {
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
    held.terminalSave = null;
    const user = await fixture.createUser({ email: `settle-late-${Date.now()}@test.local`, name: 'Late Callback Tester', isAdmin: false });

    const conversation = await assistantStore.insertConversation({
      userId: user.id,
      title: 'late callback',
      cursorAgentId: `agent-${Date.now()}`,
      model: 'auto',
    });

    const { runId } = await runs.startRun({
      user,
      conversation,
      message: 'Hello',
      runMode: 'ask',
      currentPath: null,
      space: null,
      pageId: null,
      selection: { runtime: 'cursor', revision: 5, apiKey: 'test-key' },
    });

    const { signal } = held.provider!;

    const handle = await buildAssistantTools(user, 'ask', {
      writes: new RunWrites(),
      runId,
      conversationId: conversation.id,
      space: null,
      pageId: null,
      signal,
    });

    try {
      const terminal = deferred<void>();
      runs.subscribe(runId, 0, (event) => {
        if (event.type === 'complete') terminal.resolve();
      });
      held.provider!.resolve('Answer');
      await terminal.promise;
      const report = handle.tools.report_unanswered_question!;
      await Promise.resolve(report.execute({ question: 'Where is the runbook?', reason: 'no_answer' }, {} as never)).catch(() => undefined);
      expect(await query('SELECT 1 FROM ai_unanswered_questions WHERE run_id = $1', [runId])).toHaveLength(0);
    } finally {
      await handle.close();
    }
  });

  it('a switch to Bedrock keeps Bedrock admission closed until the Cursor run that is still stopping has settled', async () => {
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
    held.terminalSave = null;
    const user = await fixture.createUser({ email: `settle-switch-${Date.now()}@test.local`, name: 'Switch Tester', isAdmin: false });
    const conversation = await assistantStore.insertConversation({ userId: user.id, title: 'switch', cursorAgentId: `agent-${Date.now()}`, model: 'auto' });

    const { runId } = await runs.startRun({
      user,
      conversation,
      message: 'Hello',
      runMode: 'ask',
      currentPath: null,
      space: null,
      pageId: null,
      selection: { runtime: 'cursor', revision: runtimePolicy.cachedPolicy()!.revision, apiKey: 'test-key' },
    });

    // The Cursor provider is slow to cancel: it ends only when the test releases it.
    const cursorRun = held.provider!;

    vi.stubEnv('AWS_REGION', 'eu-west-1');
    vi.stubEnv('AWS_CONFIG_FILE', '/nonexistent/sotai-test-aws-config');
    vi.stubEnv('AWS_SHARED_CREDENTIALS_FILE', '/nonexistent/sotai-test-aws-credentials');

    try {
      await runtimePolicy.savePolicy({ runtime: 'bedrock', bedrockModelId: 'eu.anthropic.claude-haiku-5-5' }, adminId);
      expect(cursorRun.signal.aborted).toBe(true);
      let admitted = false;

      const admission = admitRuntime(user, null, false).then((selection) => {
        admitted = true;

        return selection;
      });

      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(admitted).toBe(false);

      cursorRun.reject(new Error('cancelled'));
      expect(await admission).toMatchObject({ runtime: 'bedrock' });
      expect(runs.peek(runId)?.status).toBe('cancelled');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('Cursor to Bedrock and back to Cursor: a run admitted before the switches, or while the Bedrock run is still stopping, starts no provider step', async () => {
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
    held.terminalSave = null;
    const user = await fixture.createUser({ email: `settle-aba-${Date.now()}@test.local`, name: 'ABA Tester', isAdmin: false });

    const newConversation = async (title: string) =>
      assistantStore.insertConversation({ userId: user.id, title, cursorAgentId: `agent-${title}-${Date.now()}`, model: 'auto' });

    // A Cursor admission that read the policy before the switches registers only at the end.
    const staleCursor = { runtime: 'cursor' as const, revision: runtimePolicy.cachedPolicy()!.revision, apiKey: 'test-key' };

    const bedrock = await runtimePolicy.savePolicy({ runtime: 'bedrock', bedrockModelId: 'eu.anthropic.claude-haiku-5-5' }, adminId);
    await runs.startRun({
      user,
      conversation: await newConversation('bedrock'),
      message: 'Hello',
      runMode: 'ask',
      currentPath: null,
      space: null,
      pageId: null,
      selection: { runtime: 'bedrock', revision: bedrock.revision, modelId: 'eu.anthropic.claude-haiku-5-5', region: 'eu-west-1', endpoint: null },
    });
    // The Bedrock provider is slow to stop: the run stays unsettled until the test releases it.
    const bedrockRun = held.provider!;
    const cursor = await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
    expect(bedrockRun.signal.aborted).toBe(true);

    await runs.startRun({
      user,
      conversation: await newConversation('stale'),
      message: 'Hello',
      runMode: 'ask',
      currentPath: null,
      space: null,
      pageId: null,
      selection: staleCursor,
    });
    const stale = held.provider!;
    expect(stale.signal.aborted).toBe(true);

    await runs.startRun({
      user,
      conversation: await newConversation('current'),
      message: 'Hello',
      runMode: 'ask',
      currentPath: null,
      space: null,
      pageId: null,
      selection: { runtime: 'cursor', revision: cursor.revision, apiKey: 'test-key' },
    });
    const current = held.provider!;
    expect(current.signal.aborted).toBe(true);

    for (const run of [bedrockRun, stale, current]) run.reject(new Error('cancelled'));
    expect(await settleRunsOutside('cursor', 2_000)).toBe(true);
  });

  /** Bedrock admission reads the AWS environment; the test supplies a region and no shared configuration. */
  function stubAwsEnvironment() {
    vi.stubEnv('AWS_REGION', 'eu-west-1');
    vi.stubEnv('AWS_CONFIG_FILE', '/nonexistent/sotai-test-aws-config');
    vi.stubEnv('AWS_SHARED_CREDENTIALS_FILE', '/nonexistent/sotai-test-aws-credentials');
  }

  async function heldCursorRun(name: string) {
    const user = await fixture.createUser({ email: `settle-${name}-${Date.now()}@test.local`, name, isAdmin: false });
    const conversation = await assistantStore.insertConversation({ userId: user.id, title: name, cursorAgentId: `agent-${name}-${Date.now()}`, model: 'auto' });

    const { runId } = await runs.startRun({
      user,
      conversation,
      message: 'Hello',
      runMode: 'ask',
      currentPath: null,
      space: null,
      pageId: null,
      selection: { runtime: 'cursor', revision: runtimePolicy.cachedPolicy()!.revision, apiKey: 'test-key' },
    });

    return { user, runId, provider: held.provider! };
  }

  it('a Cursor run whose provider work stopped but whose terminal save is held does not close Bedrock for another user', async () => {
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
    const saveStarted = deferred<void>();
    const release = deferred<void>();
    held.terminalSave = { started: () => saveStarted.resolve(), release: release.promise };
    const old = await heldCursorRun('held-save');
    old.provider.reject(new Error('provider failed'));
    await saveStarted.promise;
    held.terminalSave = null;

    stubAwsEnvironment();

    try {
      await runtimePolicy.savePolicy({ runtime: 'bedrock', bedrockModelId: 'eu.anthropic.claude-haiku-5-5' }, adminId);
      const other = await fixture.createUser({ email: `settle-other-${Date.now()}@test.local`, name: 'Other', isAdmin: false });

      const conversation = await assistantStore.insertConversation({
        userId: other.id,
        title: 'other',
        runtime: 'bedrock',
        cursorAgentId: null,
        model: 'eu.anthropic.claude-haiku-5-5',
      });

      const late = new Promise<'late'>((resolve) => setTimeout(() => resolve('late'), 1_000));
      const selection = await Promise.race([admitRuntime(other, null, false), late]);
      expect(selection).toMatchObject({ runtime: 'bedrock' });
      await runs.startRun({
        user: other,
        conversation,
        message: 'Hello',
        runMode: 'ask',
        currentPath: null,
        space: null,
        pageId: null,
        selection: selection as Exclude<typeof selection, 'late'>,
      });
      const started = held.provider!;
      expect(started.signal.aborted).toBe(false);
      started.reject(new Error('done'));
    } finally {
      vi.unstubAllEnvs();
      release.resolve();
    }

    expect(await settleRunsOutside('bedrock', 2_000)).toBe(true);
  });

  it('a terminal save blocked by a row lock fails within its bound: the run leaves the registry, the row stays for restart recovery, and settle reports the failure', async () => {
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
    held.terminalSave = null;
    vi.stubEnv('ASSISTANT_TERMINAL_WRITE_TIMEOUT_MS', '300');
    const old = await heldCursorRun('row-lock');
    const locker = await getPool().connect();

    try {
      await locker.query('BEGIN');
      await locker.query('SELECT 1 FROM ai_runs WHERE id = $1 FOR UPDATE', [old.runId]);
      const events: AssistantRunEvent[] = [];
      runs.subscribe(old.runId, 0, (event) => events.push(event));
      const settled = settleRunsOutside('off', 5_000);
      old.provider.reject(new Error('provider failed'));
      expect(await settled).toBe(false);
      expect(runs.peek(old.runId)).toBeNull();
      expect(events.at(-1)).toMatchObject({ type: 'error' });
    } finally {
      await locker.query('ROLLBACK');
      locker.release();
      vi.unstubAllEnvs();
    }

    expect(await query('SELECT status FROM ai_runs WHERE id = $1', [old.runId])).toEqual([{ status: 'running' }]);
  });

  for (const outcome of ['error', 'done'] as const) {
    it(`${outcome === 'error' ? 'an error' : 'a done'} run whose terminal save fails with a non-timeout error leaves the registry, and settle reports the failure`, async () => {
      await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
      held.terminalSave = null;
      const old = await heldCursorRun(`save-error-${outcome}`);
      held.terminalError = new Error('Connection terminated unexpectedly');

      try {
        const settled = settleRunsOutside('off', 5_000);

        if (outcome === 'error') old.provider.reject(new Error('provider failed'));
        else old.provider.resolve('Answer');
        expect(await settled).toBe(false);
        expect(runs.peek(old.runId)).toBeNull();
      } finally {
        held.terminalError = null;
      }
    });
  }

  it('a terminal UPDATE that matches no row counts as not stored', async () => {
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
    held.terminalSave = null;
    const old = await heldCursorRun('no-row');
    await query('UPDATE ai_runs SET status = $2 WHERE id = $1', [old.runId, 'error']);
    const settled = settleRunsOutside('off', 5_000);
    old.provider.reject(new Error('provider failed'));
    expect(await settled).toBe(false);
    expect(runs.peek(old.runId)).toBeNull();
  });
});
