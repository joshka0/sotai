/**
 * AssetStore (round 3b): content-addressed binary storage, separate from
 * git. Metadata always lives in PG's `assets` table regardless of backend;
 * only the bytes move between backends. Local is the default; s3 is
 * env-switched (ASSET_BACKEND=s3) and used the same way. MVP reads/writes
 * whole buffers (not streamed) — fine at wiki-attachment sizes, matches how
 * the round-1 upload route already worked (multipart's own toBuffer()).
 */
import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { query, queryOne } from './db/pool.js';
import { HttpError } from './errors.js';
import { classifyForServing, type ServePolicy } from './safeServe.js';

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const LOCAL_ASSETS_DIR = path.join(APP_ROOT, 'data', 'assets');

function backendName(): 'local' | 's3' {
  return process.env.ASSET_BACKEND === 's3' ? 's3' : 'local';
}

// --- local backend -----------------------------------------------------

function localPathFor(sha256: string): string {
  return path.join(LOCAL_ASSETS_DIR, sha256.slice(0, 2), sha256);
}

async function localPut(sha256: string, data: Buffer, signal?: AbortSignal): Promise<void> {
  const file = localPathFor(sha256);
  await fs.mkdir(path.dirname(file), { recursive: true });

  try {
    await fs.access(file);
  } catch {
    const temporary = `${file}.${randomUUID()}.pending`;

    try {
      await fs.writeFile(temporary, data, { flag: 'wx', signal });
      await fs.rename(temporary, file);
    } finally {
      await fs.rm(temporary, { force: true });
    }
  }
}

async function localRead(sha256: string): Promise<Buffer | null> {
  try {
    return await fs.readFile(localPathFor(sha256));
  } catch {
    return null;
  }
}

// --- s3 backend ----------------------------------------------------------

let s3ClientPromise: Promise<import('@aws-sdk/client-s3').S3Client> | null = null;

async function getS3Client(): Promise<import('@aws-sdk/client-s3').S3Client> {
  if (!s3ClientPromise) {
    s3ClientPromise = import('@aws-sdk/client-s3').then(
      ({ S3Client }) =>
        new S3Client({
          endpoint: process.env.S3_ENDPOINT,
          region: process.env.S3_REGION || 'us-east-1',
          forcePathStyle: Boolean(process.env.S3_ENDPOINT),
          credentials:
            process.env.S3_ACCESS_KEY && process.env.S3_SECRET_KEY
              ? { accessKeyId: process.env.S3_ACCESS_KEY, secretAccessKey: process.env.S3_SECRET_KEY }
              : undefined,
        }),
    );
  }

  return s3ClientPromise;
}

function s3Bucket(): string {
  const bucket = process.env.S3_BUCKET;

  if (!bucket) throw new Error('S3_BUCKET is not set (required when ASSET_BACKEND=s3)');

  return bucket;
}

async function s3Put(sha256: string, data: Buffer, policy: ServePolicy, abortSignal?: AbortSignal): Promise<void> {
  const { PutObjectCommand } = await import('@aws-sdk/client-s3');
  const client = await getS3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: s3Bucket(),
      Key: sha256,
      Body: data,
      ContentType: policy.contentType,
      // Sotai always proxies the bytes (s3Read below) and sets the sandbox CSP itself. A bucket someone makes
      // public by mistake cannot add that header, so anything needing it is stored as a download instead.
      ...(policy.sandbox ? { ContentDisposition: 'attachment' } : {}),
    }),
    { abortSignal },
  );
}

async function s3Read(sha256: string): Promise<Buffer | null> {
  try {
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await getS3Client();
    const res = await client.send(new GetObjectCommand({ Bucket: s3Bucket(), Key: sha256 }));

    if (!res.Body) return null;
    const bytes = await res.Body.transformToByteArray();

    return Buffer.from(bytes);
  } catch {
    return null;
  }
}

// --- public API ------------------------------------------------------------

export interface StoredAsset {
  sha256: string;
  size: number;
  url: string;
}

/** The final object write of an attachment publication may hold the authorization queue this long at most. */
export const ASSET_STORE_TIMEOUT_MS = 30000;

/** The object store refused or timed out a write: 503 `storage_unavailable`, with no store detail. */
export class StorageUnavailableError extends HttpError {
  constructor() { super(503, 'storage unavailable', 'storage_unavailable'); }
}

/**
 * Writes the bytes of `sha256` to the configured backend within
 * ASSET_STORE_TIMEOUT_MS; `cancel` stops the write early (a lost finalization
 * permit). An existing object is never replaced (equal hash, equal bytes).
 * Rejects with the backend's error, or with the abort reason.
 */
export async function storeBlob(sha256: string, data: Buffer, policy: ServePolicy, cancel?: AbortSignal): Promise<void> {
  const signal = cancel ? AbortSignal.any([AbortSignal.timeout(ASSET_STORE_TIMEOUT_MS), cancel]) : AbortSignal.timeout(ASSET_STORE_TIMEOUT_MS);
  // A write cancelled before it starts begins no backend IO.
  signal.throwIfAborted();

  if (backendName() === 's3') await s3Put(sha256, data, policy, signal);
  else await Promise.race([localPut(sha256, data, signal), new Promise<never>((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  })]);
}

export function sanitizeUrlFilename(name: string): string {
  const base = name.replace(/[\\/:*?"<>|]/g, '').trim();

  return encodeURIComponent(base || 'asset');
}

/**
 * `meta.mime` is what the uploader CLAIMED (the multipart part's Content-Type).
 * It is accepted for the caller's convenience and ignored: the type stored
 * and served is derived from the bytes and the file name (safeServe.ts), so a
 * label like `image/png` on SVG or HTML bytes cannot decide how they are shown.
 */
export async function putAsset(data: Buffer, meta: { mime: string; filename: string }, createdBy: string | null): Promise<StoredAsset> {
  const sha256 = createHash('sha256').update(data).digest('hex');
  const policy = classifyForServing(meta.filename, data);

  if (backendName() === 's3') await s3Put(sha256, data, policy);
  else await localPut(sha256, data);

  await query(
    `INSERT INTO assets (sha256, mime, size, filename, created_by) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (sha256) DO NOTHING`,
    [sha256, policy.contentType, data.length, meta.filename, createdBy],
  );

  return { sha256, size: data.length, url: `/a/${sha256}/${sanitizeUrlFilename(meta.filename)}` };
}

export interface LoadedAsset {
  data: Buffer;
  /** As stored. Rows written before F-04 hold the uploader's claim — never serve with it; use safeServe.ts. */
  mime: string;
  filename: string;
}

export async function getAsset(sha256: string): Promise<LoadedAsset | null> {
  if (!/^[0-9a-f]{64}$/.test(sha256)) return null;
  const row = await queryOne<{ mime: string; filename: string }>('SELECT mime, filename FROM assets WHERE sha256 = $1', [sha256]);

  if (!row) return null;
  const data = backendName() === 's3' ? await s3Read(sha256) : await localRead(sha256);

  if (!data) return null;

  return { data, mime: row.mime, filename: row.filename };
}
