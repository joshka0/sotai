/**
 * Page versions (ADR 0007, layer 1). A `page_versions` row appears two ways:
 *
 *  - explicitly: the write transaction of a REST PUT, an MCP update, a rename,
 *    a move, a restore of a version or a restore from trash inserts it (rule 6),
 *    through `pageContent.writePageContent` or `pageContent.insertVersion`;
 *  - the quiet timer: 90 s after the last committed collab flush of a page, one
 *    transaction reads the committed body and `rev` and inserts a version
 *    unless one exists for that `rev` or the page is in the trash (rule 7).
 *
 * The deadline restarts at each committed flush, not at a keystroke: a flush
 * that retries for up to 242 s must not let the timer fire against a body that
 * is not yet committed.
 */
import { insertVersion } from './pageContent.js';
import { withTransaction } from '../db/pool.js';
import { withoutTransactionClient } from '../authorization/store.js';
import { persistRetryDelay } from './retryPolicy.js';

export const VERSION_QUIET_MS = 90_000;

interface VersionJob {
  rev: number;
  timer?: ReturnType<typeof setTimeout>;
  failures: number;
}

const deadlines = new Map<string, VersionJob>();

function schedule(pageId: string, job: VersionJob, delay: number): void {
  job.timer = withoutTransactionClient(() => setTimeout(() => {
    job.timer = undefined;
    void writeTimerVersion(pageId, (rev) => deadlines.get(pageId) === job && rev === job.rev).then(() => {
      if (deadlines.get(pageId) === job) deadlines.delete(pageId);
    }).catch(() => {
      if (deadlines.get(pageId) !== job) return;
      job.failures += 1;
      schedule(pageId, job, persistRetryDelay(job.failures));
    });
  }, delay));
  job.timer.unref?.();
}

/** Each flush replaces the job, including a timer already waiting for a lock. */
export function noteCommittedFlush(pageId: string, rev: number): void {
  cancelVersionTimer(pageId);
  const job: VersionJob = { rev, failures: 0 };
  deadlines.set(pageId, job);
  schedule(pageId, job, VERSION_QUIET_MS);
}

/** Drops a page's pending timer and invalidates any work already in flight. */
export function cancelVersionTimer(pageId: string): void {
  const job = deadlines.get(pageId);

  if (job?.timer) clearTimeout(job.timer);
  deadlines.delete(pageId);
}

/**
 * The timer's one transaction: read the committed body and rev under the row
 * lock, insert a version unless one exists for that rev or the page is in the
 * trash (rule 7). A deleted page gets no timer version (failure D4).
 */
export async function writeTimerVersion(pageId: string, isCurrent: (rev: number) => boolean = () => true): Promise<void> {
  await withTransaction(async (client) => {
    const result = await client.query<{ rev: string | number; body: string; deleted: boolean }>(
      'SELECT rev, body, deleted FROM page_content WHERE page_id = $1 FOR UPDATE',
      [pageId],
    );

    const row = result.rows[0];

    if (!row || row.deleted || !isCurrent(Number(row.rev))) return;
    await insertVersion(client,pageId,Number(row.rev),row.body);
  });
}
