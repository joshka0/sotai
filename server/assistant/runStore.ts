import type { AssistantMessage, AssistantRunEvent, AssistantRunMode, AssistantRunStatus, AssistantStep } from '../../shared/contracts.js';
import type { RuntimeSelection } from './runtime.js';
import * as assistantStore from './store.js';
import { query, queryOne, withTransaction } from '../db/pool.js';
import { withPersonalDataWrite } from '../auth/personalData.js';
import { HttpError } from '../errors.js';

export interface RawRunRow {
  id: string;
  conversation_id: string;
  user_id: string;
  run_mode: AssistantRunMode;
  status: AssistantRunStatus;
  step_status: string | null;
  step_label: string | null;
  text: string;
  error: string | null;
  message_id: string | null;
  started_at: Date;
  updated_at: Date;
  finished_at: Date | null;
}

export async function dbInsertRun(row: {
  id: string;
  conversationId: string;
  userId: string;
  runMode: AssistantRunMode;
  space: string | null;
  pageId: string | null;
  userMessageId: string;
  runtime: RuntimeSelection['runtime'];
  modelId: string;
  region: string | null;
  configRevision: number;
}): Promise<void> {
  return withPersonalDataWrite(row.userId, async () => {
    await query(
      `INSERT INTO ai_runs (id, conversation_id, user_id, run_mode, status, space, page_id, user_message_id, runtime, model_id, region, config_revision)
       VALUES ($1, $2, $3, $4, 'running', $5, $6, $7, $8, $9, $10, $11)`,
      [row.id, row.conversationId, row.userId, row.runMode, row.space, row.pageId, row.userMessageId, row.runtime, row.modelId, row.region, row.configRevision],
    );
  });
}

/** Stores the progress of a run that is still `running`; a late write never changes a terminal row. */
export async function dbPersistProgress(runId: string, userId: string, progress: { text: string; stepStatus: string | null; stepLabel: string | null }): Promise<void> {
  return withPersonalDataWrite(userId, async () => {
    await query(
      `UPDATE ai_runs SET text = $2, step_status = $3, step_label = $4, updated_at = now() WHERE id = $1 AND status = 'running'`,
      [runId, progress.text, progress.stepStatus, progress.stepLabel],
    );
  });
}

/**
 * The bound of each terminal write of a run (its reply message, its terminal
 * row). A write that cannot finish in time, for example behind a row lock,
 * is cancelled by PostgreSQL (error 57014) instead of waiting forever: the run
 * then settles without its terminal row, and restart recovery closes the row.
 */
export function terminalWriteTimeoutMs(): number {
  return Number(process.env.ASSISTANT_TERMINAL_WRITE_TIMEOUT_MS) || 5_000;
}

/** A terminal write that ran out of its bound. */
export function isTerminalWriteTimeout(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === '57014';
}

/**
 * Stores the terminal state of a run, once: the update applies only while the
 * row is still `running`, so a competing caller (restart recovery) writes
 * nothing. While the owner is enabled, the final text and message are stored
 * under the fence. After the owner is disabled or removed, the fence refuses
 * them, and the run ends with the content-free update of ADR 0014
 * amendment 1 instead. True only when this call updated the row; false when
 * no `running` row matched.
 */
export async function dbFinishRun(
  runId: string,
  userId: string,
  final: { status: 'done' | 'error' | 'cancelled'; text: string; messageId: string | null; error: string | null; failureCategory: string | null },
): Promise<boolean> {
  try {
    return await withPersonalDataWrite(userId, async () => {
      const rows = await query(
        `UPDATE ai_runs SET status = $2, text = $3, message_id = $4, error = $5, finished_at = now(), updated_at = now() WHERE id = $1 AND status = 'running' RETURNING id`,
        [runId, final.status, final.text, final.messageId, final.error],
      );

      return rows.length === 1;
    }, { statementTimeoutMs: terminalWriteTimeoutMs() });
  } catch (error) {
    if (!(error instanceof HttpError && error.status === 401)) throw error;

    // A reply that can no longer be stored is not an answer: the run ends as an error.
    if (final.status === 'cancelled') return dbEndRunWithoutContent(runId, 'cancelled', null);

    return dbEndRunWithoutContent(runId, 'error', final.failureCategory ?? 'owner disabled');
  }
}

/**
 * ADR 0014 amendment 1: the one terminal update the fence admits after the
 * owner is disabled or removed. It sets only the status, its timestamps and a
 * failure category in `error`; it writes no text, message or tool result, so
 * it needs no fence. Only a `running` row changes.
 */
async function dbEndRunWithoutContent(runId: string, status: 'error' | 'cancelled', failureCategory: string | null): Promise<boolean> {
  return withTransaction(async (client) => {
    await client.query(`SET LOCAL statement_timeout = ${terminalWriteTimeoutMs()}`);

    const result = await client.query(
      `UPDATE ai_runs SET status = $2, error = $3, finished_at = now(), updated_at = now() WHERE id = $1 AND status = 'running'`,
      [runId, status, failureCategory],
    );

    return result.rowCount === 1;
  });
}

/** The token counts the agent service reports when a run completes; bounded like a terminal write. */
export async function dbRecordRunUsage(runId: string, userId: string, usage: { inputTokens: number; outputTokens: number }): Promise<void> {
  return withPersonalDataWrite(userId, async () => {
    await query(`UPDATE ai_runs SET input_tokens = $2, output_tokens = $3 WHERE id = $1 AND status = 'running'`, [runId, usage.inputTokens, usage.outputTokens]);
  }, { statementTimeoutMs: terminalWriteTimeoutMs() });
}

export async function dbGetRun(runId: string): Promise<RawRunRow | undefined> {
  return queryOne<RawRunRow>('SELECT * FROM ai_runs WHERE id = $1', [runId]);
}

/**
 * Boot recovery (server/index.ts, after runMigrations): a `running` row means
 * the process died mid-run. There is no in-memory RunState to resume it into,
 * so it is lost and marked `error` with the category `server restarted`. This
 * is the content-free terminal update of ADR 0014 amendment 1, for every
 * owner, disabled or not.
 */
export async function recoverAfterRestart(): Promise<number> {
  const rows = await query<{ id: string }>("UPDATE ai_runs SET status = 'error', error = 'server restarted', finished_at = now(), updated_at = now() WHERE status = 'running' RETURNING id");

  return rows.length;
}

/**
 * seq stamped on a DB-reconstructed terminal event (loadTerminalFromDb below)
 * — deliberately NOT part of the run's own buffer numbering, because there
 * is no buffer left by the time this is used. It must beat any `since` a
 * reconnecting client could legitimately send, or GET /runs/:runId/events's
 * own `event.seq > since` gate silently drops it and the client (seeing a
 * clean-but-empty response, not an error) just reconnects again forever.
 *
 * This used to be hardcoded to `1`, on the reasoning that "since is at most
 * the run's own last live seq" — backwards: `since` is exactly the count of
 * real events the client already received live BEFORE the run left memory
 * (eviction after RETAIN_MS, or a server restart mid-run), which is often
 * well past 1 for anything but a one-liner reply. Any run with real seq
 * history reconnecting after eviction got `1 > since` = false, an empty
 * body, and `streamOnce` read that as "closed cleanly, no terminal event" —
 * exactly the prod symptom (narration visible, then stuck on
 * "Reconnecting…" with a Stop button, no error, no answer, forever): each
 * reconnect "succeeded" (200, empty body) so subscribeAssistantRun's own
 * give-up budget kept resetting to 0 on every cycle instead of ever
 * expiring into a surfaced error.
 */
const HISTORICAL_EVENT_SEQ = Number.MAX_SAFE_INTEGER;

/** Rebuilds a terminal AssistantRunEvent for a run that is no longer in memory (evicted after RETAIN_MS, or lost across a restart) — used by GET /runs/:runId/events as the one-shot fallback. See HISTORICAL_EVENT_SEQ for why its seq is what it is. */
export async function loadTerminalFromDb(runId: string): Promise<{ userId: string; conversationId: string; event: AssistantRunEvent } | null> {
  const row = await dbGetRun(runId);

  if (!row) return null;
  let event: AssistantRunEvent;

  if (row.status === 'done' && row.message_id) {
    const message = await assistantStore.findMessageById(row.message_id);
    event = message
      ? { type: 'complete', conversationId: row.conversation_id, seq: HISTORICAL_EVENT_SEQ, message: serializeMessage(message) }
      : { type: 'error', code: 'ASSISTANT_PROVIDER_FAILED', seq: HISTORICAL_EVENT_SEQ };
  } else if (row.status === 'cancelled') {
    event = { type: 'stopped', conversationId: row.conversation_id, seq: HISTORICAL_EVENT_SEQ };
  } else {
    // 'error', or a stale 'running' this call raced with recoverAfterRestart on — both surface as an error to the client.
    event = { type: 'error', code: 'ASSISTANT_PROVIDER_FAILED', seq: HISTORICAL_EVENT_SEQ };
  }

  return { userId: row.user_id, conversationId: row.conversation_id, event };
}

export function serializeMessage(row: { id: string; role: 'user' | 'assistant'; content: string; createdAt: Date; steps: AssistantStep[] | null }): AssistantMessage {
  return { id: row.id, role: row.role, content: row.content, createdAt: row.createdAt.toISOString(), ...(row.steps?.length ? { steps: row.steps } : {}) };
}
