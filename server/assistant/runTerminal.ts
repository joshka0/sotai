/**
 * The terminal paths of an assistant run (runs.ts): the end of provider work,
 * the bounded terminal save of each outcome (done, cancelled, error) and
 * settlement. A run is quiesced when its adapter has returned, and settled
 * once its terminal row is stored, or its bounded write failed, and its
 * terminal event is emitted.
 */
import { dbFinishRun, isTerminalWriteTimeout, serializeMessage, terminalWriteTimeoutMs } from './runStore.js';
import * as assistantStore from './store.js';
import { AssistantProviderError } from './runtimeErrors.js';
import { activeByConversation, emit, RETAIN_MS, runsById, type RunState } from './runState.js';

/**
 * Called in the same tick as the provider adapter returns, before any terminal
 * I/O: the run aborts its own signal and counts as quiesced. The provider SDK
 * may still deliver a queued tool callback, and its close() cannot be awaited;
 * the tool handle and every provider step check this signal, so nothing
 * starts after the run ended. Admission of another runtime waits for this
 * point, not for the terminal save.
 */
export function endSteps(run: RunState): void {
  run.abort.abort();

  if (run.quiesced) return;
  run.quiesced = true;
  run.resolveQuiesced();
}

/**
 * The terminal save did not store the run's row: its bound ran out
 * (runStore.ts, terminalWriteTimeoutMs), it failed, or its update matched no
 * `running` row. Only a confirmed update counts as stored. The run ends as an
 * error without its terminal row and leaves the registry at once, and Off or a
 * runtime change waiting for it answers the bounded failure. A row that stays
 * `running` is closed by restart recovery with the content-free update of
 * ADR 0014 amendment 1.
 */
function abandonTerminalSave(run: RunState, err: unknown): void {
  console.warn(`assistant run ${run.id}: terminal row not stored; restart recovery closes a row that stays running:`, err instanceof Error ? err.message : err);
  run.storageFailed = true;
  run.status = 'error';
  run.finishedAt ??= new Date().toISOString();
  emit(run, { type: 'error', code: 'ASSISTANT_PROVIDER_FAILED' });
  settle(run);
  runsById.delete(run.id);
}

export async function finishDone(run: RunState, replyText: string): Promise<void> {
  if (run.removed) return;
  // Any text still sitting in the batcher's buffer becomes its own `delta`
  // event now, ahead of `complete` — a live subscriber's streamText should
  // already equal the final text by the time `complete` arrives, not jump.
  run.deltaBatcher.flush();
  let saved: Awaited<ReturnType<typeof assistantStore.insertMessage>>;
  let stored: boolean;

  try {
    saved = await assistantStore.insertMessage(run.conversationId, 'assistant', replyText, { statementTimeoutMs: terminalWriteTimeoutMs() }, run.steps);
    run.status = 'done';
    run.text = replyText;
    run.messageId = saved.id;
    run.finishedAt = new Date().toISOString();
    stored = await dbFinishRun(run.id, run.userId, { status: 'done', text: replyText, messageId: saved.id, error: null, failureCategory: null });
  } catch (err) {
    // A timeout gives up at once; any other failure becomes an error outcome, whose own save decides.
    if (!isTerminalWriteTimeout(err)) throw err;
    abandonTerminalSave(run, err);

    return;
  }

  if (!stored) {
    abandonTerminalSave(run, 'no running row matched');

    return;
  }

  console.log(`assistant run ${run.id}: done (conversation ${run.conversationId})`);
  emit(run, { type: 'complete', conversationId: run.conversationId, message: serializeMessage(saved) });
  settle(run);
}

export async function finishCancelled(run: RunState): Promise<void> {
  if (run.removed) return;
  run.deltaBatcher.flush();
  let stored: boolean;

  try {
    if (run.text.trim()) {
      const saved = await assistantStore.insertMessage(run.conversationId, 'assistant', run.text, { statementTimeoutMs: terminalWriteTimeoutMs() }, run.steps);
      run.messageId = saved.id;
    }

    run.status = 'cancelled';
    run.finishedAt = new Date().toISOString();
    stored = await dbFinishRun(run.id, run.userId, { status: 'cancelled', text: run.text, messageId: run.messageId, error: null, failureCategory: null });
  } catch (err) {
    if (!isTerminalWriteTimeout(err)) throw err;
    abandonTerminalSave(run, err);

    return;
  }

  if (!stored) {
    abandonTerminalSave(run, 'no running row matched');

    return;
  }

  console.log(`assistant run ${run.id}: cancelled (conversation ${run.conversationId})`);
  emit(run, { type: 'stopped', conversationId: run.conversationId });
  settle(run);
}

export async function finishError(run: RunState, err: unknown): Promise<void> {
  if (run.removed || run.settled) return;
  run.deltaBatcher.flush();
  const reason = err instanceof AssistantProviderError ? err.reason : undefined;
  const message = err instanceof Error ? err.message : String(err);
  run.status = 'error';
  run.error = message;
  run.finishedAt = new Date().toISOString();
  let stored: boolean;

  try {
    stored = await dbFinishRun(run.id, run.userId, { status: 'error', text: run.text, messageId: null, error: message, failureCategory: reason ?? null });
  } catch (dbErr) {
    abandonTerminalSave(run, dbErr);

    return;
  }

  if (!stored) {
    abandonTerminalSave(run, 'no running row matched');

    return;
  }

  console.warn(`assistant run ${run.id}: provider failed (conversation ${run.conversationId}): ${message}`);
  emit(run, { type: 'error', code: 'ASSISTANT_PROVIDER_FAILED', ...(reason ? { reason } : {}) });
  settle(run);
}

export function settle(run: RunState): void {
  if (run.pingTimer) clearInterval(run.pingTimer);
  run.deltaBatcher.dispose(); // each finish* already flushed; this only guards a path that somehow didn't

  if (activeByConversation.get(run.conversationId) === run.id) activeByConversation.delete(run.conversationId);
  run.settled = true;
  run.resolveDone();
  const evictTimer = setTimeout(() => runsById.delete(run.id), RETAIN_MS);
  evictTimer.unref?.();
}
