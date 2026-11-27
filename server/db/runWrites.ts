/**
 * The database writes of an assistant run's tool calls.
 *
 * Each run owns one RunWrites (server/assistant/runs.ts), and its tool handle
 * (server/assistant/tools.ts) runs every tool call inside it. Inside a tool
 * call, every statement that can commit goes through `commitRunWrite`: the
 * COMMIT of a transaction, and every autocommit statement outside one. Once
 * the call's signal has aborted (Stop, Off, a runtime change, user removal, a
 * deadline or the run's own end), such a statement does not start; a
 * transaction then rolls back. The check and the start happen in one
 * synchronous step. A statement that can write and started before the abort
 * is tracked until it settles, and the run manager waits for `settled()` before the
 * run's terminal event, its settlement and its removal from the registry. So
 * no write of a tool call starts after its run is aborted, and none is still
 * in flight when the run ends.
 *
 * The scope covers all work that the call starts, including work that goes on
 * after the call has answered or was detached (an audit insert, the MCP
 * server's handler after the client stopped waiting). Deferred jobs that serve
 * other users too (room saves, version snapshots) leave the scope through
 * `outsideRunWrites`, so a run's end never refuses them.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

interface CallScope {
  signal: AbortSignal;
  writes: RunWrites;
}

const scope = new AsyncLocalStorage<CallScope>();

/** A refused statement of a tool call whose run was aborted; a transaction rolls back. */
export class RunEndedWriteError extends Error {
  constructor() {
    super('the assistant run has ended; its write was not made');
    this.name = 'RunEndedWriteError';
  }
}

export class RunWrites {
  private readonly inFlight = new Set<Promise<unknown>>();

  /** Runs one tool call; its statements start only while `signal` is open. */
  run<T>(signal: AbortSignal, call: () => Promise<T>): Promise<T> {
    return scope.run({ signal, writes: this }, call);
  }

  track(statement: Promise<unknown>): void {
    this.inFlight.add(statement);
    void statement.then(() => this.inFlight.delete(statement), () => this.inFlight.delete(statement));
  }

  /**
   * Resolves once no statement of the run's tool calls is in flight: each COMMIT confirmed, rolled back or failed.
   * Call it after the run's signal has aborted, so none can start. It has no cap of its own: the storage assumption
   * is that toolStatementBounds and the connection keepalive end every statement, as for terminal saves. Callers
   * bound their answer, never this wait.
   */
  async settled(): Promise<void> {
    while (this.inFlight.size) await Promise.allSettled([...this.inFlight]);
  }
}

/** ASSISTANT_TOOL_WRITE_TIMEOUT_MS: the longest any statement of a tool call may run or wait for a lock (default 30 s). */
export function toolWriteTimeoutMs(): number {
  return Number(process.env.ASSISTANT_TOOL_WRITE_TIMEOUT_MS) || 30_000;
}

/** SET LOCAL statements that bound one transaction of a tool call (the terminal-write pattern, runStore.ts); '' outside a tool call. */
export function toolStatementBounds(): string {
  if (!inRunWrites()) return '';
  const ms = Math.max(1, Math.trunc(toolWriteTimeoutMs()));

  return `SET LOCAL statement_timeout = ${ms}; SET LOCAL lock_timeout = ${ms}`;
}

/**
 * Starts `statement` unless it belongs to a tool call whose run was aborted
 * (then throws RunEndedWriteError). A statement that can write is tracked until
 * it settles; a read is not, so a read blocked by a lock never holds a run's end.
 */
export function commitRunWrite<T>(statement: () => Promise<T>, readOnly = false): Promise<T> {
  const current = scope.getStore();

  if (!current) return statement();

  if (current.signal.aborted) throw new RunEndedWriteError();
  const started = statement();

  if (!readOnly) current.writes.track(started);

  return started;
}

/** Runs `fn` outside any tool call's scope: for a deferred job that is not a write of the run that scheduled it. */
export function outsideRunWrites<T>(fn: () => T): T {
  return scope.exit(fn);
}

/** True inside an assistant tool call: a live-room write must then commit before it reaches the room (collab.ts). */
export function inRunWrites(): boolean {
  return scope.getStore() !== undefined;
}
