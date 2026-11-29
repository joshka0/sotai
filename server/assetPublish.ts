/**
 * The one attachment publication (ADR 0019). REST uploads, MCP transfers and
 * Markdown imports call prepareAsset outside the authorization queue: it does
 * all full-buffer work (MT44). Publication is two steps: storeAsset writes the
 * object, then publishAssetMetadata writes the rows, inside an authorization
 * transaction after current authority was checked again. The object write
 * finishes before the metadata row. REST and MCP run both steps in the queue
 * (publishAsset); an import writes its objects before the queue. The metadata
 * step holds no file bytes. Nothing here deletes an object, because equal
 * bytes are shared (ADR 0007): an object without a metadata row stays
 * unreachable by /a.
 */
import { createHash } from 'node:crypto';
import * as path from 'node:path';
import { ATTACHMENT_NAME_MAX_BYTES, type SpaceAssetMode, type UploadAssetResponse } from '../shared/contracts.js';
import { sanitizeUrlFilename, storeBlob, StorageUnavailableError } from './assets.js';
import { noteSpaceChange, transactionClient } from './authorization/store.js';
import { uniqueRelPath } from './content/pagePath.js';
import { sanitizeAssetFilename } from './content/naming.js';
import { query, queryOne } from './db/pool.js';
import { badRequest } from './errors.js';
import { servePolicy, sniffContent, type ContentSniff } from './safeServe.js';

/**
 * A received name as a label: the last path segment, without control
 * characters, NFC. `asset` when nothing usable is left; an error when the
 * result is longer than ATTACHMENT_NAME_MAX_BYTES.
 */
export function safeAttachmentName(raw: string): string {
  const last = raw.normalize('NFC').split(/[/\\]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const name = last.replace(/[\u0000-\u001f\u007f]/g, '').trim();

  if (Buffer.byteLength(name, 'utf8') > ATTACHMENT_NAME_MAX_BYTES) throw badRequest(`file name is longer than ${ATTACHMENT_NAME_MAX_BYTES} bytes`);

  return name === '' || name === '.' || name === '..' ? 'asset' : name;
}

export function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Attachment bytes with their hash and byte sniff, computed before admission. */
export interface PreparedAsset {
  bytes: Buffer;
  sha256: string;
  sniff: ContentSniff;
  /** Already passed through safeAttachmentName. */
  filename: string;
}

/** The full-buffer work of a publication. Call it before the authorization transaction. */
export function prepareAsset(bytes: Buffer, filename: string): PreparedAsset {
  return { bytes, sha256: sha256Hex(bytes), sniff: sniffContent(bytes), filename };
}

/** What the metadata step needs of an attachment: everything but its bytes. */
export interface AssetMetadata {
  sha256: string;
  size: number;
  sniff: ContentSniff;
  filename: string;
}

export function assetMetadata(asset: PreparedAsset): AssetMetadata {
  return { sha256: asset.sha256, size: asset.bytes.length, sniff: asset.sniff, filename: asset.filename };
}

/**
 * Writes the object of `asset` (bounded by the store timeout and `cancel`).
 * Store failures become StorageUnavailableError; a cancellation keeps its reason.
 */
export async function storeAsset(asset: PreparedAsset, cancel?: AbortSignal): Promise<void> {
  try {
    await storeBlob(asset.sha256, asset.bytes, servePolicy(asset.filename, asset.sniff), cancel);
  } catch (error) {
    if (cancel?.aborted) throw cancel.reason;
    console.warn('[assets] store write failed:', error instanceof Error ? error.name : 'unknown');
    throw new StorageUnavailableError();
  }
}

export interface MetadataInput {
  space: string;
  asset: AssetMetadata;
  mode: SpaceAssetMode;
  createdBy: string | null;
}

export interface PublishInput extends Omit<MetadataInput, 'asset'> {
  asset: PreparedAsset;
  /** Stops the store write early: a lost finalization permit. */
  cancel?: AbortSignal;
}

/** The shared success result for these bytes, as the serving route for `url` will answer. */
function describe(asset: AssetMetadata, stored: string, servedName: string, url: string, logicalPath?: string): UploadAssetResponse {
  const policy = servePolicy(servedName, asset.sniff);

  return {
    sha256: asset.sha256, size: asset.size, filename: stored, contentType: policy.contentType,
    insertion: policy.inline && policy.contentType.startsWith('image/') ? 'image' : 'link', url,
    ...(logicalPath ? { path: logicalPath } : {}),
  };
}

/**
 * Publishes `input` in the current authorization transaction: the bounded
 * store write, then the metadata rows.
 */
export async function publishAsset(input: PublishInput): Promise<UploadAssetResponse> {
  if (!transactionClient()) throw new Error('publishAsset runs inside an authorization transaction');
  await storeAsset(input.asset, input.cancel);

  return publishAssetMetadata({ space: input.space, asset: assetMetadata(input.asset), mode: input.mode, createdBy: input.createdBy });
}

/**
 * The metadata rows of an attachment whose object is already written, in the
 * current authorization transaction. Tree mode also allocates one new logical file.
 */
export async function publishAssetMetadata(input: MetadataInput): Promise<UploadAssetResponse> {
  if (!transactionClient()) throw new Error('publishAssetMetadata runs inside an authorization transaction');
  const { asset } = input;
  const policy = servePolicy(asset.filename, asset.sniff);
  await query('INSERT INTO assets (sha256, mime, size, filename, created_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (sha256) DO NOTHING',
    [asset.sha256, policy.contentType, asset.size, asset.filename, input.createdBy]);
  const stored = (await queryOne<{ filename: string }>('SELECT filename FROM assets WHERE sha256 = $1', [asset.sha256]))!.filename;

  if (input.mode !== 'repo') return describe(asset, stored, stored, `/a/${asset.sha256}/${sanitizeUrlFilename(stored)}`);

  const safe = sanitizeAssetFilename(asset.filename);
  const ext = path.posix.extname(safe);
  const rel = await uniqueRelPath(input.space, 'assets', safe.slice(0, safe.length - ext.length) || 'asset', ext);
  const name = rel.slice('assets/'.length);
  await query('INSERT INTO space_files (space_slug,path,size,mtime,sha256) VALUES ($1,$2,$3,now(),$4)', [input.space, rel, asset.size, asset.sha256]);
  noteSpaceChange(input.space); // links that name the new file resolve again (ADR 0025 R3)

  return describe(asset, stored, name, `/files/${encodeURIComponent(input.space)}/${rel.split('/').map(encodeURIComponent).join('/')}`, rel);
}
