/**
 * The in-memory state of assistant runs (runs.ts): the RunState shape, the
 * live-run registry, the event buffer and the snapshot a reconnecting client
 * sees. runs.ts owns every transition; this module holds no logic of its own
 * beyond appending events.
 */
import type { AssistantRunEvent, AssistantRunInfo, AssistantRunMode, AssistantRunStatus, AssistantRunStep, AssistantStep } from '../../shared/contracts.js';
import type { RuntimeSelection } from './runtime.js';
import type { DeltaBatcher } from './deltaBatcher.js';
import type { RunWrites } from '../db/runWrites.js';

/** After a distributive Omit — plain `Omit<Union, K>` collapses a discriminated union to its common-key intersection, silently dropping the per-variant fields (`message`, `text`, `code`, …). This distributes over each member first. */
type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;

export type BufferableEvent = DistributiveOmit<Exclude<AssistantRunEvent, { type: 'ping' }>, 'seq'>;

/** The subset of AssistantRunEvent that actually carries `seq` — i.e. everything but `ping` (never buffered, see PING_INTERVAL_MS's own comment). This is what `RunState.events` holds, so reading `.seq` back off it doesn't need a `ping` guard every time. */
export type BufferedEvent = Extract<AssistantRunEvent, { seq: number }>;

export interface RunState {
  id: string;
  conversationId: string;
  userId: string;
  runMode: AssistantRunMode;
  runtime: RuntimeSelection['runtime'];
  status: AssistantRunStatus;
  step: AssistantRunStep | null;
  /** The tool calls and reasoning so far (steps.ts, ADR 0027). */
  steps: AssistantStep[];
  /** A public visitor's run: it records tool names and inputs only. */
  publicRun: boolean;
  text: string;
  error: string | null;
  messageId: string | null;
  startedAt: string;
  finishedAt: string | null;
  events: BufferedEvent[];
  seq: number;
  subscribers: Set<(event: AssistantRunEvent) => void>;
  abort: AbortController;
  /** The database writes of the run's tool calls; the run ends only after they settle. */
  writes: RunWrites;
  pingTimer?: NodeJS.Timeout;
  lastPersist: number;
  /** True once the provider adapter has returned and the run signal is aborted: no provider or tool step of this run can start. Comes before `settled`. */
  quiesced: boolean;
  quiescedPromise: Promise<void>;
  resolveQuiesced: () => void;
  /** True once the terminal row is stored, or its bounded write failed, and the terminal event emitted; `status` turns terminal earlier, before the terminal save. */
  settled: boolean;
  /** The terminal write ran out of its bound: the row stays `running` until restart recovery closes it. */
  storageFailed: boolean;
  donePromise: Promise<void>;
  resolveDone: () => void;
  /** Coalesces onTextDelta's per-token calls into ~DELTA_BATCH_MS frames before they become `delta` events — see deltaBatcher.ts's doc comment for the "one letter at a time" report this fixes. */
  deltaBatcher: DeltaBatcher;
  removed: boolean;
  execution?: Promise<void>;
}

/** Live runs — kept 15 min after a terminal state (for late subscribers/replay), then only `ai_runs` in the DB has the history. */
export const runsById = new Map<string, RunState>();

/** conversationId -> runId, ONLY while that run is `running` — the "one run per conversation" gate and the `activeRun`/`activeRunId` lookups. Deleted the moment a run settles. */
export const activeByConversation = new Map<string, string>();

export const RETAIN_MS = 15 * 60_000;

// Overridable only for runs.test.ts (real time, no fake timers there) — a
// real subscriber never needs faster than 15s to stay alive through a proxy.
export const PING_INTERVAL_MS = Number(process.env.ASSISTANT_RUN_PING_INTERVAL_MS) || 15_000;

export const PERSIST_THROTTLE_MS = 5_000;

// Owner report (22.09.2026, "it writes one letter at a time"): the Cursor SDK's own
// onDelta fires per-token; without this, every token became its own NDJSON
// write AND its own client re-render. 75ms sits in the 50-100ms range that
// still reads as a smooth stream to the eye but cuts event/render count by
// roughly 4-8x for a typical token cadence — see deltaBatcher.test.ts.
export const DELTA_BATCH_MS = Number(process.env.ASSISTANT_DELTA_BATCH_MS) || 75;

export function emit(run: RunState, event: BufferableEvent): void {
  if (run.removed && event.type !== 'stopped') return;
  run.seq += 1;
  const full = { ...event, seq: run.seq } as BufferedEvent;
  run.events.push(full);

  for (const sub of run.subscribers) sub(full);
}

export function pingAll(run: RunState): void {
  if (run.removed) return;

  for (const sub of run.subscribers) sub({ type: 'ping' });
}

export function toRunInfo(run: RunState): AssistantRunInfo {
  return {
    runId: run.id,
    conversationId: run.conversationId,
    runMode: run.runMode,
    status: run.status,
    step: run.step,
    steps: [...run.steps],
    text: run.text,
    seq: run.seq,
    error: run.error,
    messageId: run.messageId,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
  };
}
