/**
 * RunManager (runs.ts) — buffer/seq/replay/terminal-close, without touching
 * a provider: `./runtime.js`'s `executeAssistantRuntime` is mocked so the test
 * controls exactly when the "agent" emits a delta and when it finishes,
 * instead of racing a real provider call.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AssistantRunEvent } from '../../shared/contracts.js';

// A short ping interval ONLY for this file (runs.ts reads it once at module
// load — see its own comment on PING_INTERVAL_MS) so the ping-is-not-
// buffered assertion doesn't need a real 15s wait or fake timers fighting
// the real DB I/O the rest of this test relies on.
process.env.ASSISTANT_RUN_PING_INTERVAL_MS = '20';

// Same reasoning for the delta-coalescing window (deltaBatcher.ts, wired in
// via runs.ts's DELTA_BATCH_MS) — short enough that this test's waitUntil
// polling (5ms) actually observes a batched flush instead of timing out.
process.env.ASSISTANT_DELTA_BATCH_MS = '20';

interface CapturedRunOptions {
  progress: { onTextDelta: (text: string) => void; onTool: (name: string) => void; onThinking: (label?: string) => void };
}

const cursorMock = vi.hoisted(() => {
  let captured: CapturedRunOptions | null = null;
  let resolveRun: ((text: string) => void) | null = null;
  let rejectRun: ((error: unknown) => void) | null = null;

  return {
    executeAssistantRuntime: vi.fn((opts: CapturedRunOptions) => {
      captured = opts;

      return new Promise<string>((resolve, reject) => {
        resolveRun = resolve;
        rejectRun = reject;
      });
    }),
    opts: () => captured!.progress,
    resolve: (text: string) => resolveRun?.(text),
    reject: (error: unknown) => rejectRun?.(error),
  };
});

vi.mock('./runtime.js', () => ({
  executeAssistantRuntime: cursorMock.executeAssistantRuntime,
}));

const { setUpTestSchema } = await import('../db/testSchema.js');

const authStore = await import('../fixture.js');

const assistantStore = await import('./store.js');

const runs = await import('./runs.js');

const runtimePolicy = await import('./runtimePolicy.js');

const runStore = await import('./runStore.js');

const { AssistantRunCancelledError } = await import('./runtimeErrors.js');

const { query } = await import('../db/pool.js');

async function waitUntil(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now();

  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error('waitUntil: condition not met in time');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

describe('RunManager (server/assistant/runs.ts)', () => {
  let teardownSchema: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    // Every instance starts with the assistant off (docs/adr/0016-assistant-runtime.md); these are Cursor runs.
    const admin = await authStore.createUser({ email: `assistant-runs-admin-${Date.now()}@test.local`, name: 'Runs Admin', isAdmin: true });
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, admin.id);
  });

  afterAll(async () => {
    await teardownSchema?.();
  });

  it('buffers status/delta/terminal events with seq, replays only seq > since, delivers to multiple subscribers, and never buffers ping', async () => {
    const user = await authStore.createUser({
      email: `assistant-runs-${Date.now()}@test.local`,
      name: 'Runs Tester',
      isAdmin: false,
    });

    const conversation = await assistantStore.insertConversation({
      userId: user.id,
      title: 'Test conversation',
      cursorAgentId: `agent-${Date.now()}`,
      model: 'auto',
    });

    const { runId, conversationId } = await runs.startRun({
      user,
      conversation,
      message: 'Hello',
      runMode: 'ask',
      currentPath: null,
      space: null,
      pageId: null,
      selection: { runtime: 'cursor', revision: 1, apiKey: 'test-key' },
    });

    expect(conversationId).toBe(conversation.id);
    expect(cursorMock.executeAssistantRuntime).toHaveBeenCalledTimes(1);

    // Subscriber A: from the very start — replay gives it the 'starting' status immediately (seq 1).
    const eventsA: AssistantRunEvent[] = [];
    const unsubA = runs.subscribe(runId, 0, (event) => eventsA.push(event));
    expect(unsubA).not.toBeNull();
    expect(eventsA).toEqual([{ type: 'status', status: 'starting', seq: 1 }]);

    // Drive two deltas through the mocked "agent", back-to-back — runs.ts's
    // delta batching (deltaBatcher.ts) coalesces rapid deltas like this into
    // ONE `delta` event instead of two, same as a real token-cadence burst
    // (the "it writes one letter at a time" fix) would.
    cursorMock.opts().onTextDelta?.('Hello, ');
    cursorMock.opts().onTextDelta?.('world!');

    // Subscriber B joins mid-stream with since=1 — must skip the already-seen
    // 'starting' event and get only what came after it. The batched delta
    // hasn't flushed yet at subscribe time (it's on ASSISTANT_DELTA_BATCH_MS's
    // own timer), so it arrives a beat later as a LIVE event, not in the replay.
    const eventsB: AssistantRunEvent[] = [];
    const unsubB = runs.subscribe(runId, 1, (event) => eventsB.push(event));
    expect(unsubB).not.toBeNull();
    await waitUntil(() => eventsB.some((e) => e.type === 'delta'));
    // Filter out 'ping' — this file's short PING_INTERVAL_MS/DELTA_BATCH_MS
    // overrides (both 20ms, for fast waitUntil polling) can legitimately race
    // a ping into this window; pings are asserted separately below.
    expect(eventsB.filter((e) => e.type !== 'ping').map((e) => e.type)).toEqual(['status', 'delta']);
    expect(eventsB.filter((e) => e.type === 'delta').map((e: any) => e.text)).toEqual(['Hello, world!']);

    // Live ping: both current subscribers get it, but it must never land in the buffer.
    await waitUntil(() => eventsA.some((e) => e.type === 'ping') && eventsB.some((e) => e.type === 'ping'));

    // Resolve the "agent" run — RunManager should persist the assistant
    // message, flip status to 'done', and emit exactly one terminal event.
    // Wait for the 'complete' EVENT itself, not run.status flipping —
    // finishDone sets `status = 'done'` before its dbFinishRun await, well
    // before it actually emits `complete` a beat later; polling status alone
    // races (a ping, or the batched delta's own flush, can still be the
    // LAST thing in eventsA/eventsB at that earlier moment).
    cursorMock.resolve('Hello, world!');
    await waitUntil(() => eventsA.some((e) => e.type === 'complete'));

    expect(eventsA.at(-1)).toMatchObject({ type: 'complete', conversationId });
    expect(eventsB.at(-1)).toMatchObject({ type: 'complete', conversationId });
    unsubA?.();
    unsubB?.();

    // Late subscriber, after the run has settled: pure replay of the full
    // buffer (status starting → status writing → delta (batched) → complete),
    // ending in the same terminal event — and, crucially, no 'ping' in it,
    // even though live subscribers above definitely received at least one.
    const eventsC: AssistantRunEvent[] = [];
    const unsubC = runs.subscribe(runId, 0, (event) => eventsC.push(event));
    expect(eventsC.length).toBeGreaterThan(0);
    expect(eventsC.at(-1)).toMatchObject({ type: 'complete', conversationId });
    expect(eventsC.some((e) => e.type === 'ping')).toBe(false);
    // A terminal run's subscribe() is a no-op unsubscribe (nothing live left to detach from).
    expect(unsubC).toBeTruthy();

    // A subscriber asking for events strictly after the last one gets nothing.
    const lastSeq = eventsC.at(-1)!.type === 'ping' ? 0 : (eventsC.at(-1) as { seq: number }).seq;
    const eventsD: AssistantRunEvent[] = [];
    runs.subscribe(runId, lastSeq, (event) => eventsD.push(event));
    expect(eventsD).toEqual([]);
  });

  it('loadTerminalFromDb\'s reconstructed event always beats a reconnecting client\'s `since` — regression for "run finished, but its terminal event was lost across the reconnect"', async () => {
    // Reproduces the prod bug directly: a run that streamed well past seq 1
    // before the caller lost its subscription (e.g. a server restart, or the
    // 15-minute in-memory eviction) — loadTerminalFromDb is the ONLY thing
    // GET /runs/:runId/events has left to answer a reconnect with once
    // `runs.peek()` no longer finds it in memory, and previously stamped
    // that reconstruction with a hardcoded seq: 1. Any client whose `since`
    // was already >= 1 (i.e. almost every real run) then hit routes.ts's
    // `event.seq > since` gate, got a silently empty response instead of the
    // terminal event, and reconnected forever — this asserts the seq it
    // hands back is high enough that no realistic `since` can suppress it.
    const user = await authStore.createUser({
      email: `assistant-runs-historical-${Date.now()}@test.local`,
      name: 'Runs Tester 2',
      isAdmin: false,
    });

    const conversation = await assistantStore.insertConversation({
      userId: user.id,
      title: 'Test conversation 2',
      cursorAgentId: `agent-${Date.now()}-2`,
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
      selection: { runtime: 'cursor', revision: 1, apiKey: 'test-key' },
    });

    // Drive several deltas so the run's own live seq climbs well past 1 —
    // exactly the "already saw plenty of real events" case the old hardcoded
    // seq: 1 got wrong.
    const events: AssistantRunEvent[] = [];
    runs.subscribe(runId, 0, (event) => events.push(event));
    cursorMock.opts().onTextDelta?.('One, ');
    cursorMock.opts().onTextDelta?.('two, ');
    cursorMock.opts().onTextDelta?.('three.');
    cursorMock.resolve('One, two, three.');
    // Wait for the terminal event itself (not just run.status flipping in
    // memory) — dbFinishRun's UPDATE only completes right before it's
    // emitted, and loadTerminalFromDb reads that same row straight back out.
    await waitUntil(() => events.some((e) => e.type === 'complete'));

    // loadTerminalFromDb reads straight from `ai_runs`, independent of
    // whether the run is still in the in-memory buffer — same data a
    // reconnect would see after eviction/restart. A client that already had
    // `since` up around the run's real live seq count (>= 5: starting +
    // 3 deltas + writing-status + complete) must still receive this event.
    const historical = await runs.loadTerminalFromDb(runId);
    expect(historical).not.toBeNull();
    expect(historical!.event.type).toBe('complete');

    if (historical!.event.type === 'ping') throw new Error('unreachable: loadTerminalFromDb never returns ping');
    expect(historical!.event.seq).toBeGreaterThan(5);
    // ...and comfortably beyond any real run's seq count, not just this one's.
    expect(historical!.event.seq).toBeGreaterThan(1_000_000);
  });

  it('delivers the terminal event to a subscriber that joins while the terminal state is being stored', async () => {
    // Regression (Bedrock gate A13.invented_tool, 2026-10-27): the status turned
    // terminal before the terminal row update finished and the terminal event
    // was emitted; a subscriber joining in that window was never registered and
    // its stream stayed open with no terminal event.
    const user = await authStore.createUser({ email: `assistant-runs-late-${Date.now()}@test.local`, name: 'Runs Tester 3', isAdmin: false });
    const conversation = await assistantStore.insertConversation({ userId: user.id, title: 'Late subscriber', cursorAgentId: `agent-${Date.now()}-3`, model: 'auto' });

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

    await query(`CREATE FUNCTION runs_test_slow_finish() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id = '${runId}'::uuid AND NEW.status <> 'running' THEN PERFORM pg_sleep(0.5); END IF; RETURN NEW; END $$`);
    await query('CREATE TRIGGER runs_test_slow_finish BEFORE UPDATE ON ai_runs FOR EACH ROW EXECUTE FUNCTION runs_test_slow_finish()');

    try {
      cursorMock.resolve('Done.');
      await waitUntil(() => runs.peek(runId)?.status === 'done');
      const events: AssistantRunEvent[] = [];
      runs.subscribe(runId, 0, (event) => events.push(event));
      await waitUntil(() => events.some((e) => e.type === 'complete'));
    } finally {
      await query('DROP TRIGGER runs_test_slow_finish ON ai_runs');
      await query('DROP FUNCTION runs_test_slow_finish()');
    }
  });

  // ADR 0014 amendment 1 (Bedrock gate R08): the fence admits one content-free terminal update after the owner is disabled.
  it('ends the run of an owner disabled mid-run with a status-only terminal update, and refuses every other write', async () => {
    const user = await authStore.createUser({ email: `assistant-runs-disabled-${Date.now()}@test.local`, name: 'Runs Tester 4', isAdmin: false });
    const conversation = await assistantStore.insertConversation({ userId: user.id, title: 'Disabled owner', cursorAgentId: `agent-${Date.now()}-4`, model: 'auto' });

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
    await query('UPDATE users SET disabled = true WHERE id = $1', [user.id]);
    cursorMock.reject(new AssistantRunCancelledError());
    await waitUntil(() => events.some((e) => e.type === 'stopped' || e.type === 'error'));
    const [row] = await query<{ status: string; text: string; message_id: string | null; finished_at: Date | null }>('SELECT status, text, message_id, finished_at FROM ai_runs WHERE id = $1', [runId]);
    expect(row).toMatchObject({ status: 'cancelled', text: '', message_id: null });
    expect(row!.finished_at).not.toBeNull();
    await expect(runStore.dbPersistProgress(runId, user.id, { text: 'late', stepStatus: null, stepLabel: null })).rejects.toMatchObject({ status: 401 });
  });

  it('restart recovery ends a running row of a disabled owner with a status-only update', async () => {
    const user = await authStore.createUser({ email: `assistant-runs-recovery-${Date.now()}@test.local`, name: 'Runs Tester 5', isAdmin: false });
    const conversation = await assistantStore.insertConversation({ userId: user.id, title: 'Orphan', cursorAgentId: `agent-${Date.now()}-5`, model: 'auto' });
    const question = await assistantStore.insertMessage(conversation.id, 'user', 'Hello');
    const runId = crypto.randomUUID();
    await runStore.dbInsertRun({ id: runId, conversationId: conversation.id, userId: user.id, runMode: 'ask', space: null, pageId: null, userMessageId: question.id, runtime: 'cursor', modelId: 'auto', region: null, configRevision: 1 });
    await runStore.dbPersistProgress(runId, user.id, { text: 'partial answer', stepStatus: 'writing', stepLabel: null });
    await query('UPDATE users SET disabled = true WHERE id = $1', [user.id]);
    await runStore.recoverAfterRestart();
    const [row] = await query<{ status: string; text: string; message_id: string | null }>('SELECT status, text, message_id FROM ai_runs WHERE id = $1', [runId]);
    expect(row).toMatchObject({ status: 'error', text: 'partial answer', message_id: null });
  });
});
