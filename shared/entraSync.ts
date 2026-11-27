/** The Entra directory sync, as GET and POST /api/admin/entra-sync report it (ADR 0028). */
import { z } from 'zod';

export const syncKinds = ['provision', 'convert', 'enable', 'disable', 'update', 'delete', 'createGroup', 'renameGroup', 'setMembers', 'deleteGroup'] as const;

export type SyncKind = (typeof syncKinds)[number];

export type SyncCounts = Partial<Record<SyncKind, number>>;

/** `target` is a Sotai user id, an Entra object id or a group key; never a name or an email. */
export interface SyncItem { kind: SyncKind; target: string }

export interface SyncRefusal extends SyncItem { reason: string }

export type SyncOutcome = 'ok' | 'held' | 'failed' | 'skipped';

export interface SyncRun {
  trigger: 'schedule' | 'manual';
  startedAt: string;
  finishedAt: string;
  outcome: SyncOutcome;
  /** Commands the run applied. */
  counts: SyncCounts;
  /** Commands a held run would apply. */
  planned: SyncCounts;
  refused: SyncRefusal[];
  /** The disables and deletes that a held run waits to apply. */
  held: SyncItem[];
  holdReason: 'cap' | 'empty_scope' | null;
  /** SHA-256 of the complete plan: kinds, targets and values. A held run's digest is what "Apply held changes" sends back. */
  planDigest: string | null;
  appliedHeld: boolean;
  error: string | null;
}

export interface EntraSyncStatus {
  /** The last stored run, or null before the first run. */
  last: SyncRun | null;
  /** When the last run with outcome `ok` finished. */
  lastOkAt: string | null;
}

/** POST /api/admin/entra-sync: the run that just ended (`skipped` when another run holds the lock), and when the last good run finished. */
export interface EntraSyncResult extends SyncRun { lastOkAt: string | null }

/** `applyHeld` is the `planDigest` of the held run the admin saw: the run applies only a fresh plan with exactly that digest. */
export const runSyncBodySchema = z.object({ applyHeld: z.string().regex(/^[0-9a-f]{64}$/).optional() }).default({});
