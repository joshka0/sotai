import type { PdfOcr } from '../../shared/contracts.js';
import { query, queryOne } from '../db/pool.js';
import { BOOKKEEPING_MS, withIndexRun } from '../indexV2/indexRun.js';
import { afterCommit, noteContentCommit, transaction, withoutTransactionClient } from '../authorization/store.js';
import { OCR_MAX_ATTEMPTS, OCR_TIMEOUT_MS } from './limits.js';
import type { OcrFailure } from './errors.js';

type OcrStatus = PdfOcr['ocrStatus'];

export interface OcrJob { page_id: string; blob_sha256: string }

export async function readOcr(pageId: string): Promise<PdfOcr> {
  const row = await queryOne<{ status: OcrStatus; text: string | null; error: string | null }>(`
    SELECT o.status, o.text, o.error FROM page_content c
    JOIN pages_index p ON p.id=c.page_id AND p.kind='pdf'
    JOIN page_ocr o ON o.page_id=c.page_id AND o.blob_sha256=c.blob_sha256
    WHERE c.page_id=$1 AND NOT c.deleted`, [pageId]);

  return { ocrStatus: row?.status ?? 'pending', ocrText: row?.text ?? '', ocrError: row?.error ?? null };
}

export function queueOcrAfterCommit(pageId: string): void {
  afterCommit(() => withoutTransactionClient(() => {
    void enqueueMissing(pageId).catch(() => { /* The worker sweep retries a failed enqueue. */ });
  }));
}

async function enqueueMissing(pageId?: string): Promise<void> {
  await query(`INSERT INTO page_ocr(page_id,blob_sha256)
    SELECT c.page_id,c.blob_sha256 FROM page_content c JOIN pages_index p ON p.id=c.page_id
    WHERE NOT c.deleted AND p.kind='pdf' AND c.blob_sha256 IS NOT NULL
      AND ($1::text IS NULL OR c.page_id=$1)
    ON CONFLICT DO NOTHING`, [pageId ?? null]);
}

/** Startup and periodic recovery run only between jobs in the single worker. */
export async function recoverOcrJobs(): Promise<void> {
  await enqueueMissing();
  await query(`UPDATE page_ocr SET
    status=CASE WHEN attempts >= $1 OR deadline_at <= now() THEN 'failed' ELSE 'pending' END,
    error=CASE WHEN attempts >= $1 OR deadline_at <= now() THEN 'PDF processing could not finish within its retry limit' ELSE NULL END,
    finished_at=CASE WHEN attempts >= $1 OR deadline_at <= now() THEN now() ELSE NULL END,
    started_at=NULL, updated_at=now()
    WHERE status='running' OR (status='pending' AND (attempts >= $1 OR deadline_at <= now()))`, [OCR_MAX_ATTEMPTS]);
}

/**
 * Claims the next pending job. The claim runs on the index executor (indexRun.ts) with its own 5 s deadline, so a
 * lock wait cannot hold the worker, and shutdown cuts and destroys it like any index run.
 */
export async function claimOcrJob(): Promise<(OcrJob & { deadline_at: Date }) | undefined> {
  return withIndexRun(Date.now() + BOOKKEEPING_MS, (run) => run.transaction('', async (db) => (await db.query<OcrJob & { deadline_at: Date }>(`UPDATE page_ocr o SET status='running',
    attempts=attempts+1, started_at=now(), updated_at=now(),
    deadline_at=COALESCE(deadline_at,now()+$2*interval '1 millisecond')
    WHERE (o.page_id,o.blob_sha256) = (
      SELECT j.page_id,j.blob_sha256 FROM page_ocr j
      JOIN page_content c ON c.page_id=j.page_id AND c.blob_sha256=j.blob_sha256 AND NOT c.deleted
      JOIN pages_index p ON p.id=c.page_id AND p.kind='pdf'
      WHERE j.status='pending' AND j.attempts < $1 ORDER BY j.updated_at,j.page_id LIMIT 1)
    RETURNING o.page_id,o.blob_sha256,o.deadline_at`, [OCR_MAX_ATTEMPTS, OCR_TIMEOUT_MS])).rows[0]));
}

/** A running job has no text; deferring it cannot change the derived index. */
export async function retryOcrJob(job: OcrJob, failure: OcrFailure): Promise<void> {
  await query(`UPDATE page_ocr SET
    status=CASE WHEN $3 AND attempts < $4 AND deadline_at > now() THEN 'pending' ELSE 'failed' END,
    error=CASE WHEN $3 AND attempts < $4 AND deadline_at > now() THEN NULL ELSE $5 END,
    finished_at=CASE WHEN $3 AND attempts < $4 AND deadline_at > now() THEN NULL ELSE now() END,
    started_at=NULL,updated_at=now()
    WHERE page_id=$1 AND blob_sha256=$2 AND status='running'`,
  [job.page_id, job.blob_sha256, failure.retryable, OCR_MAX_ATTEMPTS, failure.message]);
}

/**
 * An OCR result for the page's CURRENT blob (ADR 0025 R1): under the content
 * row lock it writes `page_ocr` and bumps `rev` (no version row, `updated_at`
 * kept), so the page is dirty and the index writer reads the OCR text after
 * the commit. A result for a replaced blob changes nothing.
 */
export async function finishOcrJob(job: OcrJob, result: { text: string } | { error: string }): Promise<void> {
  await transaction(async () => {
    const current = await queryOne<{ blob_sha256: string | null; deleted: boolean }>(
      'SELECT blob_sha256,deleted FROM page_content WHERE page_id=$1 FOR UPDATE', [job.page_id]);

    if (!current || current.deleted || current.blob_sha256 !== job.blob_sha256) return;
    const page = await queryOne<{ kind: string }>('SELECT kind FROM pages_index WHERE id=$1', [job.page_id]);

    if (page?.kind !== 'pdf') return;
    await query(`UPDATE page_ocr SET status=$3,text=$4,error=$5,finished_at=now(),updated_at=now()
      WHERE page_id=$1 AND blob_sha256=$2`, [job.page_id, job.blob_sha256,
      'text' in result ? 'done' : 'failed', 'text' in result ? result.text : null, 'error' in result ? result.error : null]);
    await query('UPDATE page_content SET rev=rev+1, index_attempts=0, index_retry_at=now() WHERE page_id=$1', [job.page_id]);
    noteContentCommit(job.page_id);
  });
}
