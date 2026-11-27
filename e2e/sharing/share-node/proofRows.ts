// Rows of account_email_proofs for one user: read, wait for, age, delete and time them (ADR 0036 D5).
import { expect, SOFT } from './entraWorld.ts';
import type { World } from './world.ts';

/** Whether the email-proof table that ADR 0036 names exists. */
export async function proofTableExists(w: World): Promise<boolean> {
  return (await w.pool.query("SELECT to_regclass('account_email_proofs') IS NOT NULL AS present")).rows[0].present as boolean;
}

export async function requireProofTable(w: World): Promise<void> { expect(await proofTableExists(w), 'migration: table account_email_proofs exists').toBe(true); }

/**
 * SQL that selects the proof rows owned by the user in $1. ADR 0036 keys proofs to the account row, so ownership
 * is the key column (`user_id`, or `account_id` of one of the user's accounts), never an id found elsewhere in
 * the row: a pinned-invite proof names its inviter, who does not own it.
 */
async function ownedBy(w: World): Promise<string> {
  const cols = new Set((await w.pool.query("SELECT column_name FROM information_schema.columns WHERE table_name='account_email_proofs'")).rows.map((r) => r.column_name as string));

  if (cols.has('user_id')) return 't.user_id::text = $1';

  if (cols.has('account_id')) return 't.account_id::text IN (SELECT a.id::text FROM accounts a WHERE a.user_id::text = $1)';
  throw new Error('account_email_proofs has neither user_id nor account_id: ADR 0036 keys each proof to the account row');
}

/** The rows of `account_email_proofs` that hold this user id. Fails the case when the table does not exist. */
export async function proofsOf(w: World, userId: string): Promise<string[]> {
  await requireProofTable(w);

  if (SOFT && !(await proofTableExists(w))) return [];

  return (await w.pool.query(`SELECT row_to_json(t)::text AS r FROM account_email_proofs t WHERE ${await ownedBy(w)}`, [userId])).rows.map((r) => r.r as string);
}

/** Polls for a proof row of the user that names `source`; undefined when none appears in time. */
export async function waitProof(w: World, userId: string, source: 'entra_graph' | 'pinned_invite', ms = 10_000): Promise<string | undefined> {
  const until = Date.now() + ms;

  for (;;) {
    const row = (await proofsOf(w, userId)).find((r) => r.includes(source));

    if (row || Date.now() > until) return row;
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** Asserts a proof row of that source exists for the user (the positive controls). */
export async function expectProof(w: World, userId: string, source: 'entra_graph' | 'pinned_invite', label: string): Promise<string> {
  const row = await waitProof(w, userId, source, SOFT && !(await proofTableExists(w)) ? 0 : 10_000);
  expect(row, `${label}: account_email_proofs holds a ${source} proof for the user`).toBeTruthy();

  return row ?? '{}';
}

/** Moves every timestamp column of the user's proof rows by `shift` (a PostgreSQL interval; negative = older). Simulates elapsed time. */
export async function shiftProofs(w: World, userId: string, shift: string, source?: 'entra_graph' | 'pinned_invite'): Promise<number> {
  await requireProofTable(w);

  if (SOFT && !(await proofTableExists(w))) return 1;
  const cols = (await w.pool.query("SELECT column_name FROM information_schema.columns WHERE table_name='account_email_proofs' AND data_type LIKE 'timestamp%'")).rows.map((r) => r.column_name as string);
  expect(cols.length, 'account_email_proofs has a timestamp column (the Graph observation time)').toBeGreaterThan(0);
  const set = cols.map((c) => `"${c}" = "${c}" + $2::interval`).join(', ');
  const res = await w.pool.query(`UPDATE account_email_proofs t SET ${set} WHERE ${await ownedBy(w)} AND ($3::text IS NULL OR row_to_json(t)::text LIKE '%' || $3 || '%')`, [userId, shift, source ?? null]);

  return res.rowCount ?? 0;
}

/** Deletes the user's proof rows: an account admitted before the fix (the backfill cases). Never adds trust. */
export async function forgetProofs(w: World, userId: string): Promise<void> {
  await requireProofTable(w);

  if (SOFT && !(await proofTableExists(w))) return;
  await w.pool.query(`DELETE FROM account_email_proofs t WHERE ${await ownedBy(w)}`, [userId]);
}

/**
 * The Graph observation time of the user's proof (epoch ms), or null without a proof. Reads the timestamp columns whose
 * name says check/observ; without one, the latest timestamp column.
 */
export async function proofClock(w: World, userId: string, source: 'entra_graph' | 'pinned_invite' = 'entra_graph'): Promise<number | null> {
  if (!(await proofTableExists(w))) return null;
  const all = (await w.pool.query("SELECT column_name FROM information_schema.columns WHERE table_name='account_email_proofs' AND data_type LIKE 'timestamp%'")).rows.map((r) => r.column_name as string);
  const named = all.filter((c) => /check|observ/i.test(c));
  const cols = named.length ? named : all;

  if (!cols.length) return null;
  const row = (await w.pool.query(`SELECT max(GREATEST(${cols.map((c) => `"${c}"`).join(', ')})) AS t FROM account_email_proofs t WHERE ${await ownedBy(w)} AND row_to_json(t)::text LIKE '%' || $2 || '%'`, [userId, source])).rows[0];

  return row?.t ? new Date(row.t).getTime() : null;
}
