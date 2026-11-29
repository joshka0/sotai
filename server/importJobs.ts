/**
 * The common import job (ADR 0015, ADR 0019): one `import_jobs` row per
 * Confluence or Markdown import. The `job` column holds what clients may read;
 * the API projects it into the D6 report (counts added, nothing else). The
 * `state` column holds operational data such as the source-path-to-page map
 * and is never returned.
 */
import { z } from 'zod';
import { importReasonCodeSchema, importReportSchema, type ImportJob, type ImportReasonCode, type ImportReport } from '../shared/contracts.js';
import { query, queryOne } from './db/pool.js';

const storedJobSchema = z.object({
  id: z.string(), status: z.enum(['queued', 'running', 'done', 'error']), sourceKind: z.enum(['markdown', 'confluence']),
  total: z.number(), done: z.number(), currentTitle: z.string().nullable(),
  error: z.string().nullable(), reasonCode: importReasonCodeSchema.nullable(), targetSpace: z.string().nullable(),
  warnings: z.array(z.string()), boards: z.number().optional(),
  errorCode: z.enum(['unauthorized', 'forbidden', 'notFound', 'rateLimited', 'unavailable']).optional(),
  report: importReportSchema,
  attachments: z.number().int().default(0), bytes: z.number().int().default(0),
});

/** The job as it is stored: the report without counts, plus the attachment totals. */
export type StoredImportJob = z.infer<typeof storedJobSchema>;

export const INTERRUPTED_MESSAGE = 'Import interrupted by a server restart.';

export function newJob(id: string, sourceKind: StoredImportJob['sourceKind'], targetSpace: string | null): StoredImportJob {
  return { id, status: 'queued', sourceKind, total: 0, done: 0, currentTitle: null, error: null, reasonCode: null, targetSpace, warnings: [], boards: 0, report: { imported: [], skipped: [], failed: [] }, attachments: 0, bytes: 0 };
}

/** The D6 projection: stored fields, the report and its counts. */
export function projectJob(stored: StoredImportJob): ImportJob {
  const { attachments, bytes, report, ...job } = stored;

  return { ...job, report: { ...report, counts: { imported: report.imported.length, skipped: report.skipped.length, failed: report.failed.length, attachments, bytes } } };
}

export async function getJob(id: string): Promise<ImportJob | undefined> {
  const row = await queryOne<{ job: unknown }>('SELECT job FROM import_jobs WHERE id=$1', [id]);

  return row ? projectJob(storedJobSchema.parse(row.job)) : undefined;
}

export async function getStoredJob(id: string): Promise<StoredImportJob | undefined> {
  const row = await queryOne<{ job: unknown }>('SELECT job FROM import_jobs WHERE id=$1', [id]);

  return row ? storedJobSchema.parse(row.job) : undefined;
}

export async function getJobOwner(id: string): Promise<string | undefined> {
  return (await queryOne<{ user_id: string }>('SELECT user_id FROM import_jobs WHERE id=$1', [id]))?.user_id;
}

export async function insertJob(job: StoredImportJob, userId: string, retry?: { actor: string; key: string }): Promise<void> {
  await query('INSERT INTO import_jobs(id,user_id,job,retry_actor,retry_key) VALUES ($1,$2,$3,$4,$5)', [job.id, userId, JSON.stringify(job), retry?.actor ?? null, retry?.key ?? null]);
}

export async function setJob(id: string, patch: Partial<StoredImportJob>): Promise<void> {
  await query('UPDATE import_jobs SET job = job || $2::jsonb WHERE id=$1', [id, JSON.stringify(patch)]);
}

export function sanitizeErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  return message.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').replace(/Basic\s+\S+/gi, 'Basic [redacted]');
}

export function failedOutcome(report: ImportReport, title: string, reason: string, reasonCode: ImportReasonCode): void {
  report.failed.push({ title, reason, reasonCode });
}

/** At startup: a job that was queued or running belongs to a process that no longer runs. Committed pages stay. */
export async function interruptImportJobs(): Promise<void> {
  await query(`UPDATE import_jobs SET job = job || jsonb_build_object(
    'status', 'error', 'currentTitle', NULL, 'error', $1::text, 'reasonCode', 'interrupted',
    'report', jsonb_set(job->'report', '{failed}', (job->'report'->'failed') ||
      jsonb_build_array(jsonb_build_object('title', COALESCE(job->>'currentTitle', 'Import'), 'reason', $1::text, 'reasonCode', 'interrupted')))
  ), state = '{}' WHERE job->>'status' IN ('queued', 'running')`, [INTERRUPTED_MESSAGE]);
}

export async function reportsForSpaces(spaces: string[], userId: string, isAdmin: boolean): Promise<Map<string, string>> {
  const rows = await query<{ space: string; id: string }>(`SELECT DISTINCT ON (job->>'targetSpace') job->>'targetSpace' AS space, id
    FROM import_jobs WHERE job->>'targetSpace'=ANY($1::text[]) AND (user_id=$2 OR $3)
    ORDER BY job->>'targetSpace', created_at DESC`, [spaces, userId, isAdmin]);

  return new Map(rows.map(row => [row.space, row.id]));
}
