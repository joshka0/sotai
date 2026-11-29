/**
 * Expiry and receipt cleanup of MCP transfer staging, at startup, once per
 * TRANSFER_CLEANUP_MS and inside begin. System cleanup takes only session rows,
 * and skips a row that a running operation holds: that operation enforces the
 * deadline itself. Each statement is atomic, so terminal state, chunk deletion
 * and capacity release commit together.
 */
import { query } from '../db/pool.js';
import { TRANSFER_CLEANUP_MS, TRANSFER_RECEIPT_MS } from './limits.js';
import { withUnitSpan } from '../telemetry.js';

const ACTIVE = ['receiving', 'ready'];

/** Expires sessions at or after a deadline, and forgets receipts past their retention. Database time decides. */
export async function expireDue(): Promise<void> {
  await query(`WITH due AS (
      SELECT upload_id FROM asset_upload_sessions
      WHERE state = ANY($1) AND (clock_timestamp() >= expires_at OR clock_timestamp() >= absolute_expires_at)
      FOR UPDATE SKIP LOCKED),
    ended AS (
      UPDATE asset_upload_sessions s SET state = 'expired', reason = 'upload_expired',
        receipt_expires_at = clock_timestamp() + make_interval(secs => $2::double precision / 1000)
      FROM due WHERE s.upload_id = due.upload_id RETURNING s.upload_id)
    DELETE FROM asset_upload_chunks c USING ended WHERE c.upload_id = ended.upload_id`, [ACTIVE, TRANSFER_RECEIPT_MS]);
  await query(`DELETE FROM asset_upload_sessions WHERE upload_id IN (
      SELECT upload_id FROM asset_upload_sessions WHERE state <> ALL($1) AND receipt_expires_at <= clock_timestamp()
      FOR UPDATE SKIP LOCKED)`, [ACTIVE]);
}

/** Runs the cleanup now and then every TRANSFER_CLEANUP_MS. Returns the stop function. */
export async function startTransferCleanup(): Promise<() => void> {
  const run = () => withUnitSpan('sotai.asset_transfer.cleanup', expireDue).catch((error: unknown) => console.warn('[asset-transfer] cleanup failed:', error instanceof Error ? error.message : 'unknown'));
  await run();
  const timer = setInterval(() => void run(), TRANSFER_CLEANUP_MS);
  timer.unref();

  return () => clearInterval(timer);
}
