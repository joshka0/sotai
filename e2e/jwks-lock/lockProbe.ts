/**
 * Probes of the authorization queue for the Entra delegated admission acceptance
 * tests (issue #17): who holds advisory lock 590161, how long another replica waits
 * for it, and how long a second request waits in this replica's queue.
 */
import { performance } from 'node:perf_hooks';
import { Client, DatabaseError } from 'pg';
import { expect } from 'vitest';
import * as store from '../../server/authorization/store.js';

const LOCK_TIMEOUT = '55P03';

/** How long a probe waits for the lock or the queue before it reports "blocked". */
const BLOCKED_AFTER_MS = 1500;

/** A wait below this did not wait for a stalled fetch. */
const PROMPT_MS = 1000;

export const timer = (milliseconds: number) => new Promise<void>((resolve) => { setTimeout(resolve, milliseconds); });

export async function reached(promise: Promise<void>, name: string): Promise<void> {
  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    await Promise.race([promise, new Promise<never>((_resolve, reject) => { timeout = setTimeout(() => reject(new Error(`The fixture did not reach ${name}`)), 8000); })]);
  } finally {
    clearTimeout(timeout);
  }
}

/** A promise with a flag that tells whether it settled: a stalled request must still be open when it is measured. */
export function pending<A>(promise: Promise<A>) {
  let done = false;
  const watched = promise.finally(() => { done = true; });

  return { promise: watched, settled: () => done };
}

export function evidence(item: string, measured: Record<string, string | number | boolean | number[]>): void {
  console.info(`[evidence] ${item} ${JSON.stringify(measured)}`);
}

export class AuthorizationLock {
  private readonly observer: Client;
  private readonly replica: Client;

  constructor(connectionString: string) {
    this.observer = new Client({ connectionString });
    this.replica = new Client({ connectionString });
  }

  async connect(): Promise<void> {
    await this.observer.connect();
    await this.replica.connect();
  }

  async close(): Promise<void> {
    await this.observer.end();
    await this.replica.end();
  }

  /** The backends that hold the authorization queue lock now. */
  async holders(): Promise<number[]> {
    const held = await this.observer.query<{ pid: number }>(`SELECT pid FROM pg_locks
      WHERE locktype = 'advisory' AND classid::bigint = $1 AND objid::bigint = 0 AND granted
        AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`, [store.AUTHORIZATION_QUEUE_NAMESPACE]);

    return held.rows.map((row) => row.pid);
  }

  /** Another replica: it takes the queue lock on its own connection as `store.transaction` does, and gives up after `capMs`. */
  async replicaWait(capMs: number): Promise<{ obtained: boolean; waitMs: number }> {
    await this.replica.query('BEGIN');
    await this.replica.query(`SET LOCAL lock_timeout = '${Math.round(capMs)}ms'`);
    const started = performance.now();
    let obtained = true;

    try {
      await this.replica.query('SELECT pg_advisory_xact_lock($1, 0)', [store.AUTHORIZATION_QUEUE_NAMESPACE]);
    } catch (cause) {
      if (!(cause instanceof DatabaseError) || cause.code !== LOCK_TIMEOUT) throw cause;
      obtained = false;
    }

    const waitMs = performance.now() - started;
    await this.replica.query('ROLLBACK');

    return { obtained, waitMs };
  }
}

export interface QueueProbes {
  lock: AuthorizationLock;
  /** How long a second request of this replica waits for the local authorization queue, up to `capMs`. */
  localQueueWait: (capMs: number) => Promise<{ finished: boolean; waitMs: number }>;
}

/** What the rest of the system can do now: who holds lock 590161, and how long another replica and a second local request wait. */
export async function measured(probes: QueueProbes, item: string) {
  const holdersBefore = await probes.lock.holders();
  const [replica, local] = await Promise.all([probes.lock.replicaWait(BLOCKED_AFTER_MS), probes.localQueueWait(BLOCKED_AFTER_MS)]);
  const holdersAfter = await probes.lock.holders();
  evidence(item, {
    lockHoldersBefore: holdersBefore, lockHoldersAfter: holdersAfter, replicaObtainedLock: replica.obtained, replicaWaitMs: Math.round(replica.waitMs),
    localQueueFinished: local.finished, localQueueWaitMs: Math.round(local.waitMs),
  });

  return { holdersBefore, holdersAfter, replica, local };
}

export function expectUnblocked(during: Awaited<ReturnType<typeof measured>>): void {
  expect(during.holdersBefore, 'backends that held lock 590161 during the stalled fetch').toEqual([]);
  expect(during.holdersAfter, 'backends that still held lock 590161 after the probes').toEqual([]);
  expect(during.replica.obtained, 'another replica obtained lock 590161').toBe(true);
  expect(during.replica.waitMs).toBeLessThan(PROMPT_MS);
  expect(during.local.finished, 'a second request passed the local authorization queue').toBe(true);
  expect(during.local.waitMs).toBeLessThan(PROMPT_MS);
}
