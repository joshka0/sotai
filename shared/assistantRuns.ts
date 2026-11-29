/**
 * The assistant run contract (moved out of contracts.ts, which re-exports it). The principle: an agent run is a
 * server job, not an HTTP request.
 */
import type { AssistantRunMode, AssistantStreamEvent } from './contracts.js';

// ---------- AI assistant: continuous runs, 05.09.2026 — the orchestrator's contract ----------
// The principle: an agent run is a server job, not an HTTP request. The event
// stream is only a subscription to the job: a dropped connection, a reload or
// navigation do NOT cancel the agent; only an explicit stop does. The client
// can reconnect from any place of the buffer (`since`), so after F5 the UI
// shows the same run.

export type AssistantRunStatus = 'running' | 'done' | 'error' | 'cancelled';

export type AssistantRunStep = { status: 'starting' | 'thinking' | 'tool' | 'writing'; label?: string };

/**
 * One tool call or reasoning passage of a run (ADR 0027). `id` is unique within the run. A value cut at its cap
 * sets `truncated`. Public visitors get tool steps without `output`, and no reasoning.
 */
export type AssistantStep =
  | { kind: 'tool'; id: string; name: string; status: 'running' | 'complete' | 'error'; input?: string; output?: string; truncated?: boolean }
  | { kind: 'reasoning'; id: string; text: string; truncated?: boolean };

export interface AssistantRunInfo {
  runId: string;
  conversationId: string;
  runMode: AssistantRunMode;
  status: AssistantRunStatus;
  /** The last known step (for the indicator). */
  step: AssistantRunStep | null;
  /** The tool calls and reasoning so far, in order. */
  steps: AssistantStep[];
  /** The text of the answer accumulated so far (partial while running). */
  text: string;
  /** The sequence number of the last event in the buffer — pass it as `since` when reconnecting. */
  seq: number;
  error: string | null;
  /** The id of the saved assistant message after `done`. */
  messageId: string | null;
  startedAt: string;
  finishedAt: string | null;
}

/**
 * POST /api/assistant/runs — starts a run and AT ONCE returns 202 `{ conversationId, runId }`
 * (the body is the same SendAssistantMessageBody). Then the client subscribes to the events.
 */
export interface StartAssistantRunResponse {
  conversationId: string;
  runId: string;
}

/**
 * GET /api/assistant/runs/:runId/events?since=<seq> — NDJSON: first a replay
 * of the buffer with seq > since, then live until the terminal event
 * (complete/stopped/error). A `ping` every ~15 s keeps the connection alive
 * through proxies; it is not buffered. Every event except ping has a `seq`.
 */
export type AssistantRunEvent =
  | ({ seq: number } & Exclude<AssistantStreamEvent, { type: 'conversation' }>)
  | { type: 'ping' };

/** GET /api/assistant/runs/active → `{ run: AssistantRunInfo | null }` — the user's active run (for the indicator and for reconnecting after F5). */
export interface ActiveAssistantRunResponse {
  run: AssistantRunInfo | null;
}
