/**
 * Completion of an MCP attachment transfer (ADR 0019). Order: check the
 * credential and target, take both finalization permits without waiting, read
 * the immutable chunks on the permit connection and hash them outside the
 * authorization queue, then enter the queue and the enabled-user and session
 * locks, check everything again, publish, and fence the permit last. The asset row, tree path, receipt, chunk deletion and capacity
 * release commit in one transaction; success is answered only after it.
 */
import { assetMetadata, prepareAsset, publishAssetMetadata, storeAsset, type PreparedAsset } from '../assetPublish.js';
import { StorageUnavailableError } from '../assets.js';
import type { Identity } from '../auth/identity.js';
import * as authorization from '../authorization/store.js';
import { queryOne } from '../db/pool.js';
import * as storage from '../storage.js';
import { TRANSFER_CHUNK_BYTES, TRANSFER_RECEIPT_MS } from './limits.js';
import { PermitLost, withFinalizationPermits, type Permit } from './permits.js';
import {
  SESSION_COLUMNS, TransferError, asEnabledUser, checkTarget, confirmIdentity, currentIdentity, endSession, enforceExpiry, notFound, ownSession, statusOf,
  type SessionRow, type TransferCaller,
} from './session.js';

const status = (row: SessionRow) => statusOf(row, TRANSFER_CHUNK_BYTES);

/** The saved outcome of a session that is not ready: a receipt, or the refusal for its state. */
function settled(row: SessionRow): Record<string, unknown> | TransferError {
  if (row.state === 'complete') return status(row);

  if (row.state === 'ready') return new TransferError('upload_busy', 'the upload changed meanwhile; retry sotai_complete_asset_upload');

  if (row.state === 'receiving') return new TransferError('upload_incomplete', 'bytes are missing; call sotai_get_asset_upload for the next offset');

  if (row.state === 'expired') return new TransferError('upload_expired', 'the upload expired; start a new one');

  if (row.state === 'failed') return new TransferError(row.reason ?? 'upload_failed', 'the upload failed; start a new one with a new retryKey');

  return new TransferError('upload_cancelled', 'the upload was cancelled');
}

/** The session under the enabled-user and session locks, in the authorization queue. */
function inQueue<A>(caller: TransferCaller, identity: Identity, uploadId: string, work: (row: SessionRow) => Promise<A>): Promise<A> {
  return authorization.transaction(async () => {
    await confirmIdentity(caller, identity);

    return asEnabledUser(identity, async () => work(await ownSession(identity, uploadId, ['authorizationQueue', 'enabledUser', 'session'])));
  });
}

/**
 * Reads the staged chunks in offset order on the permit connection, one chunk
 * per read so that no read outlasts a probe interval, then hashes and sniffs
 * them, outside the queue. Null when the prefix is not whole.
 */
async function assemble(row: SessionRow, permit: Permit): Promise<PreparedAsset | null> {
  const index = await permit.read<{ offset: string; length: number }>('SELECT "offset", length(bytes) AS length FROM asset_upload_chunks WHERE upload_id = $1 ORDER BY "offset"', [row.upload_id]);
  let at = 0;

  for (const chunk of index.rows) {
    if (Number(chunk.offset) !== at) return null;
    at += chunk.length;
  }

  if (at !== Number(row.size)) return null;
  const parts: Buffer[] = [];

  for (const chunk of index.rows) {
    const read = await permit.read<{ bytes: Buffer }>('SELECT bytes FROM asset_upload_chunks WHERE upload_id = $1 AND "offset" = $2', [row.upload_id, chunk.offset]);

    // Chunks are immutable once accepted; a missing one means the session ended meanwhile.
    if (read.rows.length !== 1 || read.rows[0].bytes.length !== chunk.length) return null;
    parts.push(read.rows[0].bytes);
  }

  permit.signal.throwIfAborted();

  return prepareAsset(Buffer.concat(parts), row.filename);
}

/**
 * Checks the credential, binding and target against the state this request
 * refreshed, without the queue or a row lock: a completion that must wait for a
 * permit never waits inside the queue. The queue checks everything again later.
 */
async function precheck(caller: TransferCaller, uploadId: string): Promise<{ identity: Identity; row: SessionRow }> {
  const identity = await currentIdentity(caller);
  const row = await queryOne<SessionRow>(`SELECT ${SESSION_COLUMNS} FROM asset_upload_sessions WHERE upload_id = $1`, [uploadId]);

  if (!row || row.user_id !== identity.user.id || row.credential_kind !== identity.kind || row.credential_id !== identity.credentialId) throw notFound();

  try {
    await checkTarget(identity, row.space_slug, row.page_id);
  } catch (error) {
    if (error instanceof TransferError && error.code === 'page_not_found') throw notFound();
    throw error;
  }

  return { identity, row };
}

export async function completeUpload(caller: TransferCaller, uploadId: string): Promise<Record<string, unknown>> {
  const { identity, row: first } = await precheck(caller, uploadId);

  if (first.state !== 'ready' || first.due) {
    // Finished, incomplete or due: the queue gives the authoritative saved outcome, and enforces the deadline.
    const answer = await inQueue(caller, identity, uploadId, async (row) => settled(await enforceExpiry(row)));

    if (answer instanceof TransferError) throw answer;

    return answer;
  }

  const outcome = await withFinalizationPermits(uploadId, async (permit) => {
    // The only reference to the assembled bytes. Detection of a lost permit drops it,
    // also while this completion still waits for the queue (MT42 amendment).
    const held: { snapshot: PreparedAsset | null } = { snapshot: await assemble(first, permit) };
    permit.signal.addEventListener('abort', () => { held.snapshot = null; }, { once: true });

    if (permit.signal.aborted) held.snapshot = null;

    return inQueue(caller, identity, uploadId, async (row): Promise<Record<string, unknown> | TransferError> => {
      permit.signal.throwIfAborted();
      // The snapshot authorizes nothing: cancel or expiry may have won meanwhile.
      const current = await enforceExpiry(row);

      if (current.state !== 'ready') return settled(current);

      // Mode changes take the queue too (setSpaceAssetMode), so this mode holds until the commit.
      if (current.asset_mode !== ((await storage.getSpaceInfo(current.space_slug))?.assetMode ?? 'store')) {
        throw new TransferError('target_changed', 'the space changed where attachments are stored; start a new upload');
      }

      // Detection while the checks above ran: start no store. The bytes are read from `held`
      // only after the last await before the store write, so a detection drops the only reference.
      permit.signal.throwIfAborted();

      if (held.snapshot?.sha256 !== current.sha256) return settled(await endSession(current, 'failed', 'hash_mismatch'));
      const metadata = assetMetadata(held.snapshot);
      await storeAsset(held.snapshot, permit.signal);
      // The object is written: the metadata SQL below needs no bytes, so none stay referenced while it runs.
      held.snapshot = null;
      permit.signal.throwIfAborted();
      const asset = await publishAssetMetadata({ space: current.space_slug, asset: metadata, mode: current.asset_mode, createdBy: current.user_id });

      const done = await queryOne<SessionRow>(`UPDATE asset_upload_sessions SET state = 'complete', result = $2,
          receipt_expires_at = clock_timestamp() + make_interval(secs => $3::double precision / 1000)
        WHERE upload_id = $1 RETURNING ${SESSION_COLUMNS}`, [uploadId, JSON.stringify(asset), TRANSFER_RECEIPT_MS]);

      await queryOne('DELETE FROM asset_upload_chunks WHERE upload_id = $1', [uploadId]);
      // Last before commit: a finalizer that lost its permit publishes nothing.
      await permit.fence();

      return status(done!);
    });
  }).catch((error: unknown) => {
    if (error instanceof StorageUnavailableError) throw new TransferError('storage_unavailable', 'the attachment store is unavailable; retry later');

    if (error instanceof PermitLost) throw new TransferError('upload_busy', 'the completion was interrupted; retry sotai_complete_asset_upload');
    throw error;
  });

  if (outcome === 'busy') throw new TransferError('upload_busy', 'another completion is running; retry later or call sotai_get_asset_upload');

  if (outcome instanceof TransferError) {
    // A hash mismatch is committed as the failed state before it is reported.
    if (outcome.code === 'hash_mismatch') throw new TransferError('hash_mismatch', 'the received bytes do not match sha256; start a new upload with a new retryKey');
    throw outcome;
  }

  return outcome;
}

