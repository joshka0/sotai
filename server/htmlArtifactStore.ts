/**
 * ADR 0045, 2026-11-14: private HTML blobs live in Postgres, never in assets
 * or its local/S3 namespace. Only the authenticated /a/:id route reads bytes.
 */
import { createHash } from 'node:crypto';
import { HTML_ARTIFACT_MAX_BYTES } from '../shared/htmlArtifacts.js';
import { query, queryOne } from './db/pool.js';
import { transactionClient } from './authorization/store.js';
import { HttpError, notFound } from './errors.js';

export async function storeArtifactBlob(bytes: Buffer): Promise<{ sha256: string; size: number }> {
  if (!transactionClient()) throw new Error('storeArtifactBlob requires an authorization transaction');

  if (bytes.length > HTML_ARTIFACT_MAX_BYTES) throw new HttpError(413, 'HTML artifact exceeds 1 MiB');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  await query('INSERT INTO html_artifact_blobs (sha256, bytes) VALUES ($1,$2) ON CONFLICT (sha256) DO UPDATE SET sha256=EXCLUDED.sha256', [sha256, bytes]);

  return { sha256, size: bytes.length };
}

/** The route has checked current page authority, including for a historical download. */
export async function readArtifactBytes(id: string, revision?: number): Promise<Buffer> {
  const row = revision === undefined
    ? await queryOne<{ bytes: Buffer }>(`SELECT b.bytes FROM html_artifact_blobs b
        JOIN page_content c ON c.artifact_sha256=b.sha256 WHERE c.page_id=$1 AND NOT c.deleted`, [id])
    : await queryOne<{ bytes: Buffer }>(`SELECT b.bytes FROM html_artifact_blobs b
        JOIN page_versions v ON v.artifact_sha256=b.sha256 WHERE v.page_id=$1 AND v.rev=$2`, [id, revision]);

  if (!row) throw notFound('artifact');

  return row.bytes;
}
