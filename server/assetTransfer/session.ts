/**
 * MCP attachment transfer sessions (ADR 0019): staging rows, their status,
 * authority checks and the lock order. Every operation runs in one
 * authorization transaction, rechecks the credential, scope, kernel ceiling and
 * target there, and then takes only the row locks it needs, in TRANSFER_LOCK_ORDER.
 */
import type { PoolClient } from 'pg';
import { credentialStillValid, resolveIdentity, stillActive, type HeaderSource, type Identity } from '../auth/identity.js';
import * as session from '../auth/session.js';
import { withPersonalDataWrite } from '../auth/personalData.js';
import { transactionClient } from '../authorization/store.js';
import { isAgentPath } from '../agentPath.js';
import * as storage from '../storage.js';
import { TRANSFER_LOCK_ORDER, TRANSFER_RECEIPT_MS, type TransferLock } from './limits.js';

/** A refusal with a stable code; its text never holds bytes, tokens or store addresses. */
export class TransferError extends Error {
  constructor(readonly code: string, message: string) { super(`${code}: ${message}`); }
}

export const notFound = () => new TransferError('upload_not_found', 'no such upload for this credential');

/**
 * The credential of the current MCP request. `reauthenticate` resolves it again
 * from the request headers and records its use; `revalidate` checks the raw
 * credential again read-only, for use under the authorization queue.
 */
export interface TransferCaller {
  kind: Identity['kind'];
  id: string;
  reauthenticate: () => Promise<Identity | null>;
  revalidate: (identity: Identity) => Promise<boolean>;
}

/** The caller of an MCP request that `kind` credential `id` authenticated. */
export function transferCaller(headers: HeaderSource, kind: Identity['kind'], id: string): TransferCaller {
  return { kind, id, reauthenticate: () => resolveIdentity(headers, 'mcp'), revalidate: (identity) => credentialStillValid(headers, identity, 'write') };
}

export interface SessionRow {
  upload_id: string; user_id: string; credential_kind: string; credential_id: string; retry_key: string;
  space_slug: string; page_id: string; asset_mode: 'store' | 'repo'; filename: string; size: string; sha256: string;
  state: 'receiving' | 'ready' | 'complete' | 'cancelled' | 'expired' | 'failed'; next_offset: string;
  reason: string | null; result: Record<string, unknown> | null;
  expires_at: Date; absolute_expires_at: Date; receipt_expires_at: Date | null; due: boolean;
}

export const ACTIVE = ['receiving', 'ready'];

export const SESSION_COLUMNS = `*, (clock_timestamp() >= expires_at OR clock_timestamp() >= absolute_expires_at) AS due`;

/** The tool result for a session, by state. */
export function statusOf(row: SessionRow, chunkSize: number): Record<string, unknown> {
  if (ACTIVE.includes(row.state)) {
    return { uploadId: row.upload_id, state: row.state, size: Number(row.size), chunkSize, nextOffset: Number(row.next_offset), expiresAt: row.expires_at.toISOString(), absoluteExpiresAt: row.absolute_expires_at.toISOString() };
  }

  const receiptExpiresAt = row.receipt_expires_at!.toISOString();

  return row.state === 'complete'
    ? { uploadId: row.upload_id, state: row.state, asset: row.result, receiptExpiresAt }
    : { uploadId: row.upload_id, state: row.state, reason: row.reason, receiptExpiresAt };
}

function client(): PoolClient {
  const active = transactionClient();

  if (!active) throw new Error('transfer operations run inside an authorization transaction');

  return active;
}

/**
 * Takes the row locks of `wanted`, which must follow TRANSFER_LOCK_ORDER. The
 * authorization queue and the enabled-user lock are the callers' own
 * transaction and withPersonalDataWrite; they are asserted, not taken here.
 */
export async function lockInOrder(wanted: readonly TransferLock[], keys: { userId?: string; uploadId?: string }): Promise<SessionRow | undefined> {
  let rank = -1;
  let row: SessionRow | undefined;

  for (const lock of wanted) {
    const next = TRANSFER_LOCK_ORDER.indexOf(lock);

    if (next <= rank) throw new Error(`transfer lock ${lock} taken out of order`);
    rank = next;

    if (lock === 'authorizationQueue') client();
    else if (lock === 'enabledUser') { /* held by withPersonalDataWrite around the caller */ }
    else if (lock === 'globalReservation') await client().query("SELECT 1 FROM asset_upload_reservations WHERE scope = 'global' FOR UPDATE");
    else if (lock === 'userReservation') {
      const scope = `user:${keys.userId}`;
      await client().query('INSERT INTO asset_upload_reservations (scope) VALUES ($1) ON CONFLICT DO NOTHING', [scope]);
      await client().query('SELECT 1 FROM asset_upload_reservations WHERE scope = $1 FOR UPDATE', [scope]);
    } else {
      row = (await client().query<SessionRow>(`SELECT ${SESSION_COLUMNS} FROM asset_upload_sessions WHERE upload_id = $1 FOR UPDATE`, [keys.uploadId])).rows[0];
    }
  }

  return row;
}

/**
 * The request's credential, resolved again before admission, with write scope.
 * Resolution records the token's use with a row write; under the queue that row
 * lock would stall every request with the same token (MT44).
 */
export async function currentIdentity(caller: TransferCaller): Promise<Identity> {
  if (transactionClient()) throw new Error('resolve the transfer credential before the authorization transaction');
  const identity = await caller.reauthenticate();

  if (!identity || identity.kind !== caller.kind || identity.credentialId !== caller.id) throw new TransferError('permission_denied', 'the credential is no longer valid');

  if (!identity.scopes?.includes('write')) throw new TransferError('permission_denied', 'this action requires a token with write scope');

  return identity;
}

/**
 * Inside the transaction: the user is active, the credential's agent was not
 * revoked (a kernel event, ordered by the queue), and the raw token still
 * exists, has not expired and still grants write.
 */
export async function confirmIdentity(caller: TransferCaller, identity: Identity): Promise<void> {
  if (!(await stillActive(identity)) || !(await caller.revalidate(identity))) throw new TransferError('permission_denied', 'the credential is no longer valid');
}

/** A live document of `space` that `identity` may edit. Hidden and absent pages give the same answer. */
export async function checkTarget(identity: Identity, space: string, pageId: string): Promise<storage.PageIndexEntry> {
  const entry = await storage.getEntry(pageId);
  const missing = new TransferError('page_not_found', 'page not found');

  if (!entry || entry.space !== space) throw missing;

  if (isAgentPath(entry.relPath) && !(await session.canAdministerSpace(identity.user, space))) throw missing;
  const role = await session.effectivePageRole(identity.user, entry);

  if (!role) throw missing;

  if (!session.roleAtLeast(role, 'editor')) throw new TransferError('permission_denied', "requires editor+ role on this page");

  if (entry.kind !== 'doc') throw new TransferError('not_a_document', 'attachments upload to a document page');

  return entry;
}

/**
 * Locks the caller's own session and checks its target, or answers
 * upload_not_found for a missing, foreign or hidden one. Runs in the caller's
 * transaction; `locks` is the caller's order, ending with `session`.
 */
export async function ownSession(identity: Identity, uploadId: string, locks: readonly TransferLock[]): Promise<SessionRow> {
  const row = await lockInOrder(locks, { userId: identity.user.id, uploadId });

  if (!row || row.user_id !== identity.user.id || row.credential_kind !== identity.kind || row.credential_id !== identity.credentialId) throw notFound();

  try {
    await checkTarget(identity, row.space_slug, row.page_id);
  } catch (error) {
    if (error instanceof TransferError && error.code === 'page_not_found') throw notFound();
    throw error;
  }

  return row;
}

/** Ends a locked session with one terminal state: the receipt, chunk deletion and capacity release commit together. */
export async function endSession(row: SessionRow, state: 'cancelled' | 'expired' | 'failed', reason: string): Promise<SessionRow> {
  const ended = (await client().query<SessionRow>(`UPDATE asset_upload_sessions SET state = $2, reason = $3,
    receipt_expires_at = clock_timestamp() + make_interval(secs => $4::double precision / 1000)
    WHERE upload_id = $1 RETURNING ${SESSION_COLUMNS}`, [row.upload_id, state, reason, TRANSFER_RECEIPT_MS])).rows[0];

  await client().query('DELETE FROM asset_upload_chunks WHERE upload_id = $1', [row.upload_id]);

  return ended;
}

/** The locked session after the deadline check: an active session at or after its deadline becomes expired. */
export async function enforceExpiry(row: SessionRow): Promise<SessionRow> {
  return ACTIVE.includes(row.state) && row.due ? endSession(row, 'expired', 'upload_expired') : row;
}

/** Runs `write` under the enabled-user lock of `identity` (ADR 0014: queue first, then the user). */
export function asEnabledUser<A>(identity: Identity, write: () => Promise<A>): Promise<A> {
  return withPersonalDataWrite(identity.user.id, () => write());
}
