/**
 * The executor of all index SQL (docs/adr/0026-page-index-runtime.md). A run
 * has one absolute deadline over pool acquisition, derivation and every
 * statement, BEGIN and COMMIT included. At the deadline its signal aborts: a
 * statement still in flight loses its client, which is destroyed, and a parse
 * in the worker stops (derive.ts). Postgres bounds each statement too (SET
 * LOCAL lock_timeout and statement_timeout, set again before each statement).
 * A transaction that ends without COMMIT rolls back within 1 second or
 * destroys its client, so no client goes back to the pool with an open
 * transaction.
 *
 * The foreground index, the sweeper's claim, its runs and its failure records
 * are all runs. Shutdown cuts every deadline, destroys the clients still held
 * and only then lets the pool end.
 */
import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
import { getPool, type Db } from '../db/pool.js';
import { commitRunWrite } from '../db/runWrites.js';

/** A run passed its deadline: it ends before its next step. */
export class DeadlineError extends Error {
  constructor() {
    super('the index run passed its deadline');
    this.name = 'DeadlineError';
  }
}

/** The milliseconds a foreground run has after the save's commit, a sweeper run after its claim, and a claim or a failure record. */
export const FOREGROUND_RUN_MS = 2_000;

export const SWEEPER_RUN_MS = 20_000;

export const BOOKKEEPING_MS = 5_000;

const SHUTDOWN_CUT_MS = 5_000;

const SHUTDOWN_DESTROY_MS = 10_000;

const ROLLBACK_MS = 1_000;

function timeout(ms: number): Promise<'timeout'> {
  return new Promise((resolve) => setTimeout(() => resolve('timeout'), Math.max(0, ms)).unref());
}

/** One index run: its deadline, its abort signal and the client it holds. */
export class IndexRun {
  private readonly controller = new AbortController();
  private timer: NodeJS.Timeout | undefined;
  private client: PoolClient | undefined;
  private inTransaction = false;
  private inFlight = 0;

  constructor(private deadline: number) {
    // Registered before any race below, so it runs first: a statement in flight cannot be rolled back behind.
    this.controller.signal.addEventListener('abort', () => {
      if (this.inFlight > 0) this.destroy(this.controller.signal.reason as Error);
    });
    this.arm();
  }

  /** Aborts at the deadline, with DeadlineError as its reason. */
  get signal(): AbortSignal {
    return this.controller.signal;
  }

  remaining(): number {
    return this.deadline - Date.now();
  }

  /** Throws DeadlineError when no time remains: called before every statement and between derivation steps. */
  check(): void {
    if (this.remaining() <= 0) throw new DeadlineError();
  }

  /** Moves the deadline earlier (shutdown). */
  cut(deadline: number): void {
    if (deadline >= this.deadline) return;
    this.deadline = deadline;
    this.arm();
  }

  private arm(): void {
    clearTimeout(this.timer);

    if (this.controller.signal.aborted) return;
    this.timer = setTimeout(() => this.controller.abort(new DeadlineError()), Math.max(0, this.remaining()));
    this.timer.unref();
  }

  /** Waits for `work` no longer than the deadline. */
  private race<T>(work: Promise<T>): Promise<T> {
    const signal = this.controller.signal;

    return new Promise<T>((resolve, reject) => {
      const onAbort = () => reject(signal.reason);

      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
      work.then(
        (value) => { signal.removeEventListener('abort', onAbort); resolve(value); },
        (error: unknown) => { signal.removeEventListener('abort', onAbort); reject(error); },
      );
    });
  }

  /** Takes a pooled client, waiting no longer than the deadline. A client that arrives late goes back to the pool. */
  async connect(): Promise<void> {
    if (this.client) throw new Error('an index run holds one client at a time');
    this.check();
    const pending = getPool().connect();

    try {
      this.client = await this.race(pending);
    } catch (error) {
      void pending.then((late) => late.release(), () => undefined);
      throw error;
    }
  }

  private held(): PoolClient {
    if (this.client) return this.client;
    throw this.controller.signal.aborted ? (this.controller.signal.reason as Error) : new Error('the index run holds no client');
  }

  private async send<R extends QueryResultRow>(work: Promise<QueryResult<R>>): Promise<QueryResult<R>> {
    this.inFlight++;

    try {
      return await this.race(work);
    } finally {
      this.inFlight--;
    }
  }

  /** One statement. Inside a transaction, Postgres first gets the time that remains as its lock and statement limit. */
  async query<R extends QueryResultRow = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<R>> {
    if (this.inTransaction) {
      this.check();
      const ms = Math.max(1, Math.trunc(this.remaining()));
      await this.send(this.held().query(`SET LOCAL statement_timeout = ${ms}; SET LOCAL lock_timeout = ${ms}`));
    }

    this.check();

    return this.send(this.held().query<R>(text, params));
  }

  /** The run as a `Db` for the helpers that take one: every statement goes through `query`. */
  get db(): Db {
    return { query: ((text: string, params?: unknown[]) => this.query(text, params)) as Db['query'] };
  }

  async begin(mode = ''): Promise<void> {
    this.check();
    await this.send(this.held().query(mode ? `BEGIN ${mode}` : 'BEGIN'));
    this.inTransaction = true;
  }

  /**
   * Commits and returns the client. Started by an assistant tool's save, the COMMIT is one of that call's writes:
   * refused once its run was aborted, and awaited before the run ends (db/runWrites.ts).
   */
  async commit(readOnly = false): Promise<void> {
    const client = this.held();
    this.check();
    const { command } = await this.send(commitRunWrite(() => client.query('COMMIT'), readOnly));

    if (command !== 'COMMIT') throw new Error(`index transaction did not commit (Postgres answered ${command})`);
    this.inTransaction = false;
    this.client = undefined;
    client.release();
  }

  /**
   * Ends the open transaction without a commit and returns the client. A rollback that fails or takes over 1 second
   * destroys the client instead: Postgres then ends the transaction and frees its locks. A no-op when the run holds
   * no client, so it is safe in a `finally`.
   */
  async rollback(): Promise<void> {
    const client = this.client;

    if (!client) return;

    if (!this.inTransaction) {
      this.client = undefined;
      client.release();

      return;
    }

    if (this.inFlight > 0) {
      this.destroy(new Error('index run ended with a statement in flight'));

      return;
    }

    const rolledBack = await Promise.race([client.query('ROLLBACK').then(() => 'done' as const, () => 'failed' as const), timeout(ROLLBACK_MS)]);

    if (this.client !== client) return; // destroyed meanwhile (shutdown)
    this.client = undefined;
    this.inTransaction = false;

    if (rolledBack === 'done') client.release();
    else client.release(new Error(`index run rollback ${rolledBack === 'failed' ? 'failed' : 'timed out'}`));
  }

  /** Closes the client's connection: Postgres ends its transaction. */
  destroy(reason: Error): void {
    const client = this.client;
    this.client = undefined;
    this.inTransaction = false;
    client?.release(reason);
  }

  /** One short transaction on its own client: BEGIN, `fn`, COMMIT. A failure rolls back. */
  async transaction<T>(mode: string, fn: (db: Db) => Promise<T>, readOnly = false): Promise<T> {
    await this.connect();

    try {
      await this.begin(mode);
      const value = await fn(this.db);
      await this.commit(readOnly);

      return value;
    } finally {
      await this.rollback();
    }
  }

  end(): void {
    clearTimeout(this.timer);
  }
}

const running = new Set<IndexRun>();

let stopping = false;

/** True once shutdown began: no new run starts and the sweeper claims nothing. */
export function indexStopping(): boolean {
  return stopping;
}

/** Runs `fn` as a registered run with deadline `deadline` (ms since the epoch). The run's client never outlives it. */
export async function withIndexRun<T>(deadline: number, fn: (run: IndexRun) => Promise<T>): Promise<T> {
  if (stopping) throw new DeadlineError();
  const run = new IndexRun(deadline);
  running.add(run);

  try {
    return await fn(run);
  } finally {
    await run.rollback();
    run.end();
    running.delete(run);
  }
}

/**
 * Shutdown: stop starting runs, cut every deadline to 5 seconds, and after 10 seconds destroy every client a run
 * still holds. The caller then ends the pool.
 */
export async function stopIndexRuns(): Promise<void> {
  stopping = true;
  const cut = Date.now() + SHUTDOWN_CUT_MS;

  for (const run of running) run.cut(cut);
  const end = Date.now() + SHUTDOWN_DESTROY_MS;

  while (running.size > 0 && Date.now() < end) await timeout(Math.min(100, end - Date.now()));

  for (const run of running) run.destroy(new Error('server shutdown: index run destroyed'));
}
