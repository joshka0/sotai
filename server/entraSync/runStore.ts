/** The last 20 sync runs (migration 066), the time of the last good run (067), the lock that lets one run at a time, and the generation fence behind it (068). */
import type { PoolClient } from 'pg';
import { getPool, query, queryOne } from '../db/pool.js';
import * as S from '../authorization/store.js';
import type { EntraSyncStatus, SyncRun } from '../../shared/entraSync.js';
import type { SyncOutcome } from '../../shared/entraSync.js';

const KEEP_RUNS = 20;

/** Two-int advisory lock key; the second int is the schema, so test schemas in one database do not block each other. */
const SYNC_LOCK_NAMESPACE = 590165;

interface RunRow {
  started_at: Date; finished_at: Date; trigger: SyncRun['trigger']; outcome: Exclude<SyncOutcome, 'skipped'>;
  counts: SyncRun['counts']; planned: SyncRun['planned']; refused: SyncRun['refused']; held: SyncRun['held'];
  hold_reason: SyncRun['holdReason']; plan_hash: string | null; applied_held: boolean; error: string | null;
}

/** A newer run has started: this run stops before it applies anything else. */
export class Superseded extends Error {
  constructor() { super('superseded: a newer sync run started, so this run stopped.'); }
}

const toRun = (r: RunRow): SyncRun => ({
  trigger: r.trigger, startedAt: r.started_at.toISOString(), finishedAt: r.finished_at.toISOString(), outcome: r.outcome,
  counts: r.counts, planned: r.planned, refused: r.refused, held: r.held, holdReason: r.hold_reason, planDigest: r.plan_hash, appliedHeld: r.applied_held, error: r.error,
});

export async function saveRun(run: SyncRun): Promise<void> {
  await query(
    `INSERT INTO entra_sync_runs (started_at, finished_at, trigger, outcome, counts, planned, refused, held, hold_reason, plan_hash, applied_held, error)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [run.startedAt, run.finishedAt, run.trigger, run.outcome, JSON.stringify(run.counts), JSON.stringify(run.planned), JSON.stringify(run.refused),
      JSON.stringify(run.held), run.holdReason, run.planDigest, run.appliedHeld, run.error]);

  if (run.outcome === 'ok') {
    await query(`INSERT INTO entra_sync_last_ok (finished_at) VALUES ($1) ON CONFLICT (only_row) DO UPDATE SET finished_at = excluded.finished_at`, [run.finishedAt]);
  }

  await query('DELETE FROM entra_sync_runs WHERE id NOT IN (SELECT id FROM entra_sync_runs ORDER BY id DESC LIMIT $1)', [KEEP_RUNS]);
}

export async function lastRun(): Promise<SyncRun | null> {
  const row = await queryOne<RunRow>('SELECT * FROM entra_sync_runs ORDER BY id DESC LIMIT 1');

  return row ? toRun(row) : null;
}

export async function lastOkAt(): Promise<string | null> {
  const row = await queryOne<{ finished_at: Date }>('SELECT finished_at FROM entra_sync_last_ok');

  return row ? row.finished_at.toISOString() : null;
}

export async function status(): Promise<EntraSyncStatus> {
  return { last: await lastRun(), lastOkAt: await lastOkAt() };
}

/** Starts a new generation and returns it. The authorization lock orders it against the items of an older run. */
export async function startGeneration(): Promise<number> {
  const row = await S.transaction(() => queryOne<{ generation: string }>('UPDATE entra_sync_generation SET generation = generation + 1 RETURNING generation'));

  return Number(row!.generation);
}

/** The newest generation, read outside any transaction: the fence of the sign-in membership step (ADR 0043, signinGroups.ts). */
export async function readGeneration(): Promise<number> {
  const row = await queryOne<{ generation: string }>('SELECT generation FROM entra_sync_generation');

  return Number(row!.generation);
}

/** Runs inside an authorization transaction: stops a run whose generation is no longer the newest. */
export async function assertGeneration(generation: number): Promise<void> {
  const row = await queryOne<{ generation: string }>('SELECT generation FROM entra_sync_generation');

  if (Number(row!.generation) !== generation) throw new Superseded();
}

/**
 * Runs `fn` while holding the sync lock, or returns undefined when another run
 * (in this process or another pod) holds it. The lock belongs to a dedicated
 * connection: PostgreSQL frees it if that connection dies, so the lock alone
 * does not keep two runs apart. The generation fence does (see `startGeneration`).
 */
export async function withSyncLock<A>(fn: () => Promise<A>): Promise<A | undefined> {
  const client: PoolClient = await getPool().connect();
  let broken: Error | undefined;

  try {
    const got = await client.query<{ locked: boolean }>('SELECT pg_try_advisory_lock($1, hashtext(current_schema())) AS locked', [SYNC_LOCK_NAMESPACE]);

    if (!got.rows[0].locked) return undefined;

    try { return await fn(); }
    finally {
      try { await client.query('SELECT pg_advisory_unlock($1, hashtext(current_schema()))', [SYNC_LOCK_NAMESPACE]); }
      catch (error) { broken = error instanceof Error ? error : new Error(String(error)); }
    }
  } finally { client.release(broken); }
}
