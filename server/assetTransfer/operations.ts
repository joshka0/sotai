/** Begin, chunk, status and cancel of an MCP attachment transfer (ADR 0019). */
import { randomBytes } from 'node:crypto';
import { ATTACHMENT_MAX_BYTES, INGEST_ID_RE } from '../../shared/contracts.js';
import { safeAttachmentName } from '../assetPublish.js';
import * as authorization from '../authorization/store.js';
import { query, queryOne } from '../db/pool.js';
import { HttpError } from '../errors.js';
import * as storage from '../storage.js';
import { expireDue } from './cleanup.js';
import { decodeChunk, validChunkOffset, withDecodeSlot } from './decode.js';
import {
  TRANSFER_ABSOLUTE_MS, TRANSFER_CHUNK_BYTES, TRANSFER_GLOBAL_RECORDS, TRANSFER_GLOBAL_RESERVED_BYTES, TRANSFER_GLOBAL_SESSIONS,
  TRANSFER_IDLE_MS, TRANSFER_MAX_CHUNKS, TRANSFER_MAX_FILE_BYTES, TRANSFER_USER_RECORDS, TRANSFER_USER_RESERVED_BYTES, TRANSFER_USER_SESSIONS,
} from './limits.js';
import {
  ACTIVE, SESSION_COLUMNS, TransferError, asEnabledUser, checkTarget, confirmIdentity, currentIdentity, endSession, enforceExpiry, lockInOrder, ownSession, statusOf,
  type SessionRow, type TransferCaller,
} from './session.js';

export interface BeginInput { space: string; pageId: string; filename: string; size: number; sha256: string; retryKey: string }

const UPLOAD_ID_RE = /^[A-Za-z0-9_-]{22,128}$/;

const RETRY_KEY_RE = /^[\x21-\x7e]{22,128}$/;

const invalidChunk = (message: string) => new TransferError('invalid_chunk', message);

const status = (row: SessionRow) => statusOf(row, TRANSFER_CHUNK_BYTES);

function checkUploadId(uploadId: string): void {
  if (!UPLOAD_ID_RE.test(uploadId)) throw new TransferError('upload_not_found', 'no such upload for this credential');
}

/** Every begin argument is checked before any row is read or reserved. */
function checkManifest(input: BeginInput): string {
  if (!INGEST_ID_RE.test(input.space) || !INGEST_ID_RE.test(input.pageId)) throw new TransferError('invalid_manifest', 'space or pageId is malformed');

  if (!Number.isSafeInteger(input.size) || input.size < 0 || input.size > TRANSFER_MAX_FILE_BYTES || input.size > ATTACHMENT_MAX_BYTES) {
    throw new TransferError('invalid_manifest', `size must be an integer from 0 to ${TRANSFER_MAX_FILE_BYTES}`);
  }

  if (Math.ceil(input.size / TRANSFER_CHUNK_BYTES) > TRANSFER_MAX_CHUNKS) throw new TransferError('invalid_manifest', 'too many chunks');

  if (!/^[0-9a-f]{64}$/.test(input.sha256)) throw new TransferError('invalid_manifest', 'sha256 must be 64 lowercase hexadecimal characters');

  if (!RETRY_KEY_RE.test(input.retryKey)) throw new TransferError('invalid_manifest', 'retryKey must be 22 to 128 printable ASCII characters with at least 128 random bits');

  try {
    return safeAttachmentName(input.filename);
  } catch (error) {
    throw new TransferError('invalid_manifest', error instanceof HttpError ? error.message : 'filename is invalid');
  }
}

/** Starts a session, or returns the one this credential began with the same retry key and manifest. */
export async function beginUpload(caller: TransferCaller, input: BeginInput): Promise<Record<string, unknown>> {
  const filename = checkManifest(input);
  const identity = await currentIdentity(caller);

  return authorization.transaction(async () => {
    await confirmIdentity(caller, identity);
    await checkTarget(identity, input.space, input.pageId);
    const mode = (await storage.getSpaceInfo(input.space))?.assetMode ?? 'store';

    return asEnabledUser(identity, async () => {
      await lockInOrder(['authorizationQueue', 'enabledUser', 'globalReservation', 'userReservation'], { userId: identity.user.id });
      await expireDue();

      const existing = await queryOne<SessionRow>(`SELECT ${SESSION_COLUMNS} FROM asset_upload_sessions
        WHERE user_id = $1 AND credential_kind = $2 AND credential_id = $3 AND retry_key = $4 FOR UPDATE`, [identity.user.id, identity.kind, identity.credentialId, input.retryKey]);

      if (existing) {
        const same = existing.space_slug === input.space && existing.page_id === input.pageId && existing.filename === filename
          && Number(existing.size) === input.size && existing.sha256 === input.sha256;

        if (!same) throw new TransferError('retry_conflict', 'this retryKey belongs to another manifest');

        return status(await enforceExpiry(existing));
      }

      const used = (await queryOne<Record<string, string>>(`SELECT
        count(*) FILTER (WHERE user_id = $1) AS user_records, count(*) AS records,
        count(*) FILTER (WHERE user_id = $1 AND state = ANY($2)) AS user_sessions, count(*) FILTER (WHERE state = ANY($2)) AS sessions,
        coalesce(sum(size) FILTER (WHERE user_id = $1 AND state = ANY($2)), 0) AS user_bytes, coalesce(sum(size) FILTER (WHERE state = ANY($2)), 0) AS bytes
        FROM asset_upload_sessions`, [identity.user.id, ACTIVE]))!;

      const full = Number(used.user_records) >= TRANSFER_USER_RECORDS || Number(used.records) >= TRANSFER_GLOBAL_RECORDS
        || Number(used.user_sessions) >= TRANSFER_USER_SESSIONS || Number(used.sessions) >= TRANSFER_GLOBAL_SESSIONS
        || Number(used.user_bytes) + input.size > TRANSFER_USER_RESERVED_BYTES || Number(used.bytes) + input.size > TRANSFER_GLOBAL_RESERVED_BYTES;

      if (full) throw new TransferError('capacity_exceeded', 'transfer capacity is full; cancel or finish another upload, or retry later');

      const row = await queryOne<SessionRow>(`INSERT INTO asset_upload_sessions (upload_id, user_id, credential_kind, credential_id, retry_key,
          space_slug, page_id, asset_mode, filename, size, sha256, state, expires_at, absolute_expires_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,
          clock_timestamp() + make_interval(secs => $13::double precision / 1000), clock_timestamp() + make_interval(secs => $14::double precision / 1000))
        RETURNING ${SESSION_COLUMNS}`, [randomBytes(24).toString('base64url'), identity.user.id, identity.kind, identity.credentialId, input.retryKey,
        input.space, input.pageId, mode, filename, input.size, input.sha256, input.size === 0 ? 'ready' : 'receiving', TRANSFER_IDLE_MS, TRANSFER_ABSOLUTE_MS]);

      return status(row!);
    });
  });
}

/**
 * Stores the chunk at `offset`. Only the next offset advances the prefix; a
 * repeated chunk with identical bytes answers the unchanged status.
 */
export async function writeChunk(caller: TransferCaller, uploadId: string, offset: number, dataBase64: string): Promise<Record<string, unknown>> {
  checkUploadId(uploadId);

  if (!validChunkOffset(offset)) throw invalidChunk('offset must be a nonnegative multiple of the chunk size');

  const answer = await withDecodeSlot(async () => {
    const bytes = decodeChunk(dataBase64);

    if (!bytes) throw invalidChunk('dataBase64 must be canonical padded base64 of 1 to 524288 bytes');
    const identity = await currentIdentity(caller);

    const outcome = await authorization.transaction(async (): Promise<Record<string, unknown> | TransferError> => {
      await confirmIdentity(caller, identity);

      return asEnabledUser(identity, async () => {
        const row = await enforceExpiry(await ownSession(identity, uploadId, ['authorizationQueue', 'enabledUser', 'session']));

        // A refusal after an expiry is returned, not thrown, so the expiry itself commits.
        if (!ACTIVE.includes(row.state)) return new TransferError(row.state === 'expired' ? 'upload_expired' : 'upload_closed', `the upload is ${row.state}`);
        const next = Number(row.next_offset);

        if (offset < next) {
          const stored = await queryOne<{ bytes: Buffer }>('SELECT bytes FROM asset_upload_chunks WHERE upload_id = $1 AND "offset" = $2', [uploadId, offset]);

          if (!stored || !stored.bytes.equals(bytes)) throw new TransferError('offset_conflict', 'different bytes were accepted at this offset; call sotai_get_asset_upload');

          return status(row);
        }

        if (offset > next) throw new TransferError('offset_conflict', 'the offset is ahead of the accepted prefix; call sotai_get_asset_upload');
        const remaining = Number(row.size) - next;

        if (remaining === 0 || bytes.length !== Math.min(TRANSFER_CHUNK_BYTES, remaining)) throw invalidChunk('a chunk has the full chunk size, and the last one exactly the remaining bytes');
        await query('INSERT INTO asset_upload_chunks (upload_id, "offset", bytes) VALUES ($1, $2, $3)', [uploadId, offset, bytes]);

        const updated = await queryOne<SessionRow>(`UPDATE asset_upload_sessions SET next_offset = $2, state = CASE WHEN $2 = size THEN 'ready' ELSE 'receiving' END,
            expires_at = LEAST(clock_timestamp() + make_interval(secs => $3::double precision / 1000), absolute_expires_at)
          WHERE upload_id = $1 RETURNING ${SESSION_COLUMNS}`, [uploadId, next + bytes.length, TRANSFER_IDLE_MS]);

        return status(updated!);
      });
    });

    if (outcome instanceof TransferError) throw outcome;

    return outcome;
  });

  if (answer === null) throw new TransferError('upload_busy', 'too many chunks are being received; retry this chunk');

  return answer;
}

/** The current status. A session at its deadline is expired first. Reading never extends a deadline. */
export async function getUpload(caller: TransferCaller, uploadId: string): Promise<Record<string, unknown>> {
  checkUploadId(uploadId);
  const identity = await currentIdentity(caller);

  return authorization.transaction(async () => {
    await confirmIdentity(caller, identity);

    return status(await enforceExpiry(await ownSession(identity, uploadId, ['authorizationQueue', 'session'])));
  });
}

/** Cancels an active session; a session that already ended keeps its saved outcome. */
export async function cancelUpload(caller: TransferCaller, uploadId: string): Promise<Record<string, unknown>> {
  checkUploadId(uploadId);
  const identity = await currentIdentity(caller);

  return authorization.transaction(async () => {
    await confirmIdentity(caller, identity);

    return asEnabledUser(identity, async () => {
      const row = await enforceExpiry(await ownSession(identity, uploadId, ['authorizationQueue', 'enabledUser', 'session']));

      return status(ACTIVE.includes(row.state) ? await endSession(row, 'cancelled', 'cancelled') : row);
    });
  });
}
