/**
 * AI assistant — RunManager (05.09.2026, db/migrations/024_ai_runs.sql).
 *
 * The principle: an agent run is a server job (an `ai_runs` row + in-memory
 * RunState), NOT an action that lasts inside one HTTP request. `startRun`
 * returns `{ runId, conversationId }` at once; the run itself, through the
 * provider-neutral `executeAssistantRuntime` (runtime.ts), is fire-and-forget
 * (`executeRun`, not awaited by the caller). The HTTP level (routes.ts) only subscribes to events through
 * `subscribe`/`peek`/`loadTerminalFromDb` — a dropped connection NEVER
 * cancels a run, only an explicit `stop()` does.
 *
 * The event buffer of a run (everything except `ping`) is kept in memory with
 * a sequential `seq`, so a late or repeated subscriber (after F5, or a second
 * viewer) gets replay(seq > since) and then live events. The terminal event
 * (complete/stopped/error) sits in the buffer too — so a subscription that
 * joined AFTER the run finished (while it is still in memory, until the
 * 15-minute eviction) gets the replay with the terminal event at once and
 * waits for nothing live.
 *
 * Persistence to the database (`ai_runs.text`/`step_status`/`step_label`) is
 * throttled to once per 5 s, SO THAT after F5 or a restart the database shows
 * what the agent managed to do; the terminal fields
 * (`status`/`finished_at`/`error`/`message_id`) are written synchronously and
 * unconditionally at the moment of completion.
 *
 * `onTextDelta` calls (a provider emits them practically per token) do
 * NOT become `delta` events one to one — they go through `deltaBatcher.ts`,
 * which coalesces them into ~DELTA_BATCH_MS windows before `emit()`
 * (22.09.2026, the "one letter at a time" complaint). `run.text` (the
 * snapshot for F5/reconnect) stays synchronous every time; only the outgoing
 * event is batched.
 */
import { randomUUID } from 'node:crypto';
import type {
  AssistantRunEvent,
  AssistantRunInfo,
  AssistantRunMode,
  AssistantRunStatus,
  AssistantRunStep,
  AssistantStep,
  User,
} from '../../shared/contracts.js';
import { conflict, HttpError } from '../errors.js';
import { dbInsertRun, dbPersistProgress } from './runStore.js';

export { loadTerminalFromDb, recoverAfterRestart } from './runStore.js';

import { endSteps, finishCancelled, finishDone, finishError, settle } from './runTerminal.js';
import { hasActiveRunOutside, RUNTIME_SHUTDOWN_MS } from './runDrain.js';
import { withPersonalDataWrite } from '../auth/personalData.js';
import { RunWrites } from '../db/runWrites.js';
import * as assistantStore from './store.js';
import type { AssistantConversationRow } from './store.js';
import { executeAssistantRuntime, type RuntimeSelection } from './runtime.js';
import { AssistantRunCancelledError } from './runtimeErrors.js';
import { cachedPolicy } from './runtimePolicy.js';
import { createDeltaBatcher } from './deltaBatcher.js';
import { authorizeAssistantNavigation } from './access.js';
import { recordableStep, upsertStep } from './steps.js';
import {
  activeByConversation,
  DELTA_BATCH_MS,
  emit,
  PERSIST_THROTTLE_MS,
  PING_INTERVAL_MS,
  pingAll,
  runsById,
  toRunInfo,
  type RunState,
} from './runState.js';

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface StartRunInput {
  user: User;
  conversation: AssistantConversationRow;
  message: string;
  runMode: AssistantRunMode;
  currentPath: string | null;
  space: string | null;
  pageId: string | null;
  /** The runtime, model and policy revision this run is admitted under; a later policy change never alters it. */
  selection: RuntimeSelection;
  /** Public sites: the published space an anonymous visitor's run is confined to (Ask-only; user = the public visitor system user). */
  publicSpace?: string | null;
}

/**
 * One run per conversation at a time — a second start while one is `running` is a 409, same as the pre-runs.ts `activeConversations` guard.
 *
 * The `space`/`pageId` come from the client, so they are authorized here
 * first (security review F-05): a run for a space the user cannot read is
 * refused before it leaves a message, a run row or a workspace behind. The
 * routes already did this before touching the conversation; this keeps the
 * guarantee for any other caller of the RunManager.
 */
export async function startRun(input: StartRunInput): Promise<{ runId: string; conversationId: string }> {
  let prepared: RunState | undefined;

  try {
    const run = await withPersonalDataWrite(input.user.id, async () => {
      prepared = await prepareRun(input);

      return prepared;
    });

    run.execution = executeRun(run, input);

    return { runId: run.id, conversationId: run.conversationId };
  } catch (error) {
    if (prepared) await discardRun(prepared);
    throw error;
  }
}

async function prepareRun(input: StartRunInput): Promise<RunState> {
  await authorizeAssistantNavigation(input.user, input);

  if (input.publicSpace && input.runMode !== 'ask') throw conflict('a public-site assistant run is Ask-only');
  const conversationId = input.conversation.id;

  if (activeByConversation.has(conversationId)) throw conflict('This assistant conversation is already processing a message');

  const runId = randomUUID();
  // Reserve the slot synchronously (before the first await) so two concurrent
  // POSTs for the same conversation can't both pass the check above.
  activeByConversation.set(conversationId, runId);

  try {
    const userMessage = await assistantStore.insertMessage(conversationId, 'user', input.message);
    const { selection } = input;
    await dbInsertRun({
      id: runId,
      conversationId,
      userId: input.user.id,
      runMode: input.runMode,
      space: input.space ?? null,
      pageId: input.pageId ?? null,
      userMessageId: userMessage.id,
      runtime: selection.runtime,
      modelId: selection.runtime === 'bedrock' ? selection.modelId : input.conversation.model,
      region: selection.runtime === 'bedrock' ? selection.region : null,
      configRevision: selection.revision,
    });
  } catch (err) {
    activeByConversation.delete(conversationId);
    throw err;
  }

  let resolveDone!: () => void;

  const donePromise = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });

  let resolveQuiesced!: () => void;

  const quiescedPromise = new Promise<void>((resolve) => {
    resolveQuiesced = resolve;
  });

  // deltaBatcher's onFlush closes over `run`, which doesn't exist yet at
  // object-literal time — declared with `let` and assigned right after.
  let run!: RunState;

  const deltaBatcher = createDeltaBatcher({
    intervalMs: DELTA_BATCH_MS,
    onFlush: (text) => emit(run, { type: 'delta', text }),
  });

  run = {
    id: runId,
    conversationId,
    userId: input.user.id,
    runMode: input.runMode,
    runtime: input.selection.runtime,
    status: 'running',
    step: { status: 'starting' },
    steps: [],
    publicRun: input.publicSpace != null,
    text: '',
    error: null,
    messageId: null,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    events: [],
    seq: 0,
    subscribers: new Set(),
    abort: new AbortController(),
    writes: new RunWrites(),
    lastPersist: 0,
    quiesced: false,
    quiescedPromise,
    resolveQuiesced,
    settled: false,
    storageFailed: false,
    donePromise,
    resolveDone,
    deltaBatcher,
    removed: false,
  };
  runsById.set(runId, run);

  // The policy may have changed while this run was being admitted, even away and back (Cursor, Bedrock, Cursor): the run
  // starts only under the exact revision it was admitted under, and only when no run of another runtime still has provider work.
  if (cachedPolicy()?.revision !== input.selection.revision || hasActiveRunOutside(run.runtime)) run.abort.abort();
  run.pingTimer = setInterval(() => pingAll(run), PING_INTERVAL_MS);
  run.pingTimer.unref?.();
  emit(run, { type: 'status', status: 'starting' });
  console.log(`assistant run ${runId}: started (conversation ${conversationId}, mode ${input.runMode})`);

  return run;
}

function setStep(run: RunState, step: AssistantRunStep): void {
  if (run.removed) return;

  if (run.step && run.step.status === step.status && run.step.label === step.label) return;
  // Flush any buffered delta text FIRST — otherwise a status change (tool
  // call, thinking) could reach subscribers before the text that preceded it
  // once that text's own batch timer finally fires, scrambling the visible
  // order (text after "calling tool X" when it was actually written before).
  run.deltaBatcher.flush();
  run.step = step;
  emit(run, { type: 'status', status: step.status, label: step.label });
}

function recordStep(run: RunState, step: AssistantStep): void {
  if (run.removed) return;
  const recorded = recordableStep(step, run.publicRun);

  if (!recorded || !upsertStep(run.steps, recorded)) return;
  // The same order rule as setStep: text written before this step reaches subscribers first.
  run.deltaBatcher.flush();
  emit(run, { type: 'step', step: recorded });
}

function maybePersist(run: RunState): void {
  if (run.removed) return;
  const now = Date.now();

  if (now - run.lastPersist < PERSIST_THROTTLE_MS) return;
  run.lastPersist = now;
  void dbPersistProgress(run.id, run.userId, { text: run.text, stepStatus: run.step?.status ?? null, stepLabel: run.step?.label ?? null }).catch((err) => {
    console.warn(`assistant run ${run.id}: progress persist failed:`, err instanceof Error ? err.message : err);
  });
}

async function executeRun(run: RunState, input: StartRunInput): Promise<void> {
  if (run.removed) return;
  let replyText = '';
  let failure: unknown;
  let failed = false;

  try {
    replyText = await executeAssistantRuntime({
      runId: run.id,
      user: input.user,
      conversation: input.conversation,
      message: input.message,
      currentPath: input.currentPath,
      space: input.space,
      pageId: input.pageId,
      runMode: input.runMode,
      publicSpace: input.publicSpace ?? null,
      selection: input.selection,
      signal: run.abort.signal,
      writes: run.writes,
      progress: {
        onTextDelta: (text) => {
          if (run.removed) return;
          // run.text (the snapshot a reconnecting/F5'd client sees via
          // GET /api/assistant/chat's activeRun, and what maybePersist
          // writes to ai_runs) stays updated on EVERY call, synchronously —
          // only the live `delta` EVENT to subscribers is batched below.
          run.text += text;
          setStep(run, { status: 'writing' }); // no-op after the first delta (see setStep's dedup guard) — flushes only the true first token, not the whole stream
          run.deltaBatcher.push(text);
          maybePersist(run);
        },
        onTool: (name) => {
          setStep(run, { status: 'tool', label: name });
          maybePersist(run);
        },
        onThinking: (label) => {
          setStep(run, label ? { status: 'thinking', label } : { status: 'thinking' });
          maybePersist(run);
        },
        onStep: (step) => recordStep(run, step),
      },
    });
  } catch (err) {
    failed = true;
    failure = err;
  }

  // Stop or a runtime change won the race against the final answer: the run is cancelled, never completed.
  const cancelled = run.abort.signal.aborted || failure instanceof AssistantRunCancelledError;
  // No tool write starts from here on, and the run ends only after the writes already started have settled: an
  // adapter can return while a tool call it does not wait for is still committing. This wait has no cap: Stop, Off
  // and removal bound their answers instead (503), and the tool statement bounds make it end.
  run.abort.abort();
  await run.writes.settled();
  endSteps(run);

  if (run.removed) return;

  try {
    if (cancelled) await finishCancelled(run);
    else if (failed) await finishError(run, failure);
    else await finishDone(run, replyText);
  } catch (err) {
    await finishError(run, err);
  }
}


/**
 * Ends the run of a removed user. Its tool writes that already started settle
 * first; only then is the run stopped, settled and dropped, so neither the
 * removal nor a shutdown waiting for the run answers while such a write is in
 * flight. Both bounds are the existing 10 seconds (503 after that).
 */
function discardRun(run: RunState): Promise<void> {
  run.removed = true;
  run.abort.abort();
  run.deltaBatcher.dispose();

  const ended = run.writes.settled().then(() => {
    run.status = 'cancelled';
    emit(run, { type: 'stopped', conversationId: run.conversationId });
    settle(run);
    run.text = '';
    run.steps.length = 0;
    run.events.length = 0;
    run.subscribers.clear();
    runsById.delete(run.id);
  });

  let timer: ReturnType<typeof setTimeout>;

  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new HttpError(503, 'User removed; assistant shutdown timed out', 'ASSISTANT_SHUTDOWN_INCOMPLETE')), 10_000);
  });

  return Promise.race([ended.then(() => run.execution), deadline])
    .then(() => undefined).finally(() => clearTimeout(timer));
}

export async function cancelRemovedUserRuns(userId: string): Promise<void> {
  await Promise.all([...runsById.values()].filter(run => run.userId === userId).map(discardRun));
}

/** `runId` ownership + status, without the replay side effects of `subscribe` — routes.ts uses this to decide between the live path and the DB fallback, and to 404 a run that belongs to someone else before hijacking the response. */
export function peek(runId: string): { userId: string; conversationId: string; status: AssistantRunStatus } | null {
  const run = runsById.get(runId);

  return run ? { userId: run.userId, conversationId: run.conversationId, status: run.status } : null;
}

/**
 * Replays buffered events with `seq > since`, then (unless the run is
 * already terminal — the replay above already included its terminal event)
 * registers `onEvent` for live events. Returns an unsubscribe function, or
 * `null` if the run isn't in memory (evicted or never existed — the caller
 * should fall back to `loadTerminalFromDb`).
 */
export function subscribe(runId: string, since: number, onEvent: (event: AssistantRunEvent) => void): (() => void) | null {
  const run = runsById.get(runId);

  if (!run) return null;

  for (const event of run.events) {
    if (event.seq > since) onEvent(event);
  }

  // The terminal event, not the status, ends a subscription: the status turns terminal before the terminal row is stored and the event is emitted.
  const last = run.events[run.events.length - 1];

  if (last && (last.type === 'complete' || last.type === 'stopped' || last.type === 'error')) return () => {};

  run.subscribers.add(onEvent);

  return () => run.subscribers.delete(onEvent);
}

/** `stop(runId, userId)` — the only way a run is cancelled. Returns `false` for a 404 (unknown run, or one that belongs to another user); `true` once the run has settled: cancelled, or the terminal state it had already reached, with its terminal row stored. Throws 503 `ASSISTANT_SHUTDOWN_INCOMPLETE` when the run has not settled within RUNTIME_SHUTDOWN_MS, as Off does. */
export async function stop(runId: string, userId: string): Promise<boolean> {
  const run = runsById.get(runId);

  if (!run || run.userId !== userId) return false;

  if (run.status === 'running') {
    console.log(`assistant run ${runId}: stop requested`);
    run.abort.abort();
  }

  // Bounded like Off: a tool write that has not settled yet keeps the run going, and Stop answers the bounded failure.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<false>((resolve) => { timer = setTimeout(() => resolve(false), RUNTIME_SHUTDOWN_MS); });
  const settled = await Promise.race([run.donePromise.then(() => true as const), late]).finally(() => clearTimeout(timer));

  if (!settled) throw new HttpError(503, 'The assistant run is still stopping', 'ASSISTANT_SHUTDOWN_INCOMPLETE');

  return true;
}

export function getActiveRunForUser(userId: string): AssistantRunInfo | null {
  for (const run of runsById.values()) {
    if (run.userId === userId && run.status === 'running') return toRunInfo(run);
  }

  return null;
}

export function getActiveRunForConversation(conversationId: string): AssistantRunInfo | null {
  const runId = activeByConversation.get(conversationId);

  if (!runId) return null;
  const run = runsById.get(runId);

  return run && run.status === 'running' ? toRunInfo(run) : null;
}
