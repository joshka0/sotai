/**
 * The one provider-neutral execution boundary of an assistant run
 * (docs/adr/0016-assistant-runtime.md). runs.ts calls only this: it passes the
 * authorized turn, the immutable runtime selection made at admission, an abort
 * signal and the normalized progress callbacks, and gets the final text back.
 *
 * Only the Cursor branch receives a resolved Cursor key; the Bedrock branch
 * receives a region and a model ID, never stored key material; the agent branch
 * receives neither (agentRuntime.ts).
 *
 * The deadlines live here, for every runtime: the total deadline starts before
 * any setup (credentials, context, tools) and includes every model and tool
 * step; the idle deadline resets on real model or tool activity only. A
 * deadline aborts the runtime the same way Stop does, then surfaces as a
 * `timeout` failure instead of a cancellation.
 *
 * Progress and activity callbacks are delivered only while the execution is
 * open: once it has returned or its signal has aborted, a callback that the
 * provider SDK still delivers changes nothing (no timer, text, event or write).
 */
import type { AssistantRunMode, AssistantStep, BedrockModelId, User } from '../../shared/contracts.js';
import type { AssistantConversationRow } from './store.js';
import type { RunWrites } from '../db/runWrites.js';
import { AssistantProviderError, AssistantRunCancelledError } from './runtimeErrors.js';
import { runCursorAssistant } from './cursorRuntime.js';
import { runBedrockAssistant } from './bedrock/turn.js';
import { runAgentAssistant } from './agentRuntime.js';

export type RuntimeSelection =
  | { runtime: 'cursor'; revision: number; apiKey: string }
  | { runtime: 'bedrock'; revision: number; modelId: BedrockModelId; region: string; endpoint: string | null }
  | { runtime: 'agent'; revision: number };

export interface RuntimeProgress {
  onTextDelta: (text: string) => void;
  onTool: (name: string) => void;
  onThinking: (label?: string) => void;
  /** A tool call or reasoning passage, new or updated by id (ADR 0027). */
  onStep: (step: AssistantStep) => void;
}

export interface RuntimeTurn {
  /** The ai_runs row of this turn — the built-in tool report_unanswered_question writes against it. */
  runId: string;
  user: User;
  conversation: AssistantConversationRow;
  message: string;
  currentPath: string | null;
  space: string | null;
  pageId: string | null;
  runMode: AssistantRunMode;
  /** Public sites: the published space an anonymous visitor's run is confined to. */
  publicSpace: string | null;
  signal: AbortSignal;
  /** The run's tool writes (server/db/runWrites.ts): the tool handle runs every call inside it. */
  writes: RunWrites;
  progress: RuntimeProgress;
  /** Real model or tool activity: resets the idle deadline. */
  onActivity: () => void;
}

/** Ask is a single Q&A turn (default 300 s); Agent can chain many tool calls (default 30 min). Idle: 10 min without model or tool activity. */
export function runtimeDeadlines(runMode: AssistantRunMode): { totalMs: number; idleMs: number } {
  const totalMs = runMode === 'agent' ? Number(process.env.ASSISTANT_AGENT_TIMEOUT_MS) || 1_800_000 : Number(process.env.ASSISTANT_ASK_TIMEOUT_MS) || 300_000;

  return { totalMs, idleMs: Number(process.env.ASSISTANT_IDLE_TIMEOUT_MS) || 600_000 };
}

export async function executeAssistantRuntime(turn: Omit<RuntimeTurn, 'onActivity'> & { selection: RuntimeSelection }): Promise<string> {
  const deadline = new AbortController();
  const { totalMs, idleMs } = runtimeDeadlines(turn.runMode);
  const totalTimer = setTimeout(() => deadline.abort(), totalMs);
  let idleTimer = setTimeout(() => deadline.abort(), idleMs);
  const signal = AbortSignal.any([turn.signal, deadline.signal]);
  let ended = false;
  const open = () => !ended && !signal.aborted;

  const onActivity = () => {
    if (!open()) return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => deadline.abort(), idleMs);
  };

  const progress: RuntimeProgress = {
    onTextDelta: (text) => { if (open()) turn.progress.onTextDelta(text); },
    onTool: (name) => { if (open()) turn.progress.onTool(name); },
    onThinking: (label) => { if (open()) turn.progress.onThinking(label); },
    onStep: (step) => { if (open()) turn.progress.onStep(step); },
  };

  const runtimeTurn: RuntimeTurn = { ...turn, signal, progress, onActivity };

  try {
    const { selection } = turn;

    if (selection.runtime === 'agent') return await runAgentAssistant(runtimeTurn);

    return selection.runtime === 'cursor'
      ? await runCursorAssistant({ ...runtimeTurn, apiKey: selection.apiKey })
      : await runBedrockAssistant(runtimeTurn, selection);
  } catch (error) {
    if (turn.signal.aborted) throw new AssistantRunCancelledError();

    if (deadline.signal.aborted) throw new AssistantProviderError('timeout');
    throw error;
  } finally {
    ended = true;
    clearTimeout(totalTimer);
    clearTimeout(idleTimer);
  }
}
