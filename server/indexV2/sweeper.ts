/**
 * The sweeper of each replica (ADR 0025 R4, docs/adr/0026-page-index-runtime.md):
 * it indexes every page that is dirty and due, so a page whose owner did not
 * index it (a failure, a timeout, a crash, a structural change of a space its
 * links resolved against) converges with no further write.
 *
 * It polls every 5 seconds and wakes after a local commit that left a page
 * dirty. A claim is a short committed transaction (FOR UPDATE SKIP LOCKED,
 * ordered by retry time, then page id) that sets `index_retry_at` to the end of
 * a 45-second lease; the returned `index_retry_at` and `rev` are the claim
 * token. Two workers, one page and one connection each. A run that ends without
 * a commit records the failure under the token and revision guards and backs
 * off 2 s doubling to 30 s; after 3 parse failures at one revision the page
 * records that revision as failed until its next write. A lease whose owner
 * died expires, and any sweeper claims the page again.
 *
 * The claim and the failure record are index runs too (indexRun.ts), each with
 * its own 5-second deadline, so a lock wait never stops a worker for longer and
 * shutdown destroys their clients like any other. A failure record that does
 * not commit leaves the claim: the page is due again when its lease ends.
 */
import { DUE_SQL } from './dirty.js';
import { indexPage, type IndexOutcome } from './indexPage.js';
import { BOOKKEEPING_MS, indexStopping, stopIndexRuns, SWEEPER_RUN_MS, withIndexRun } from './indexRun.js';
import { withUnitSpan } from '../telemetry.js';

const POLL_MS = 5_000;

const WORKERS = 2;

const LEASE = "interval '45 seconds'";

const PARSE_CAP = 3;

interface Claim {
  pageId: string;
  rev: number;
  /** `index_retry_at` as Postgres printed it: microseconds kept, so the guard can compare it exactly. */
  token: string;
}

/** Claims at most `n` due pages in one committed transaction, so the lease outlives the connection. */
export async function claimDuePages(n: number): Promise<Claim[]> {
  const rows = await withIndexRun(Date.now() + BOOKKEEPING_MS, (run) => run.transaction('', async (db) => (await db.query<{ page_id: string; rev: string; token: string }>(
    `UPDATE page_content SET index_retry_at = now() + ${LEASE}
      WHERE page_id IN (SELECT c.page_id FROM page_content c WHERE ${DUE_SQL}
                         ORDER BY c.index_retry_at, c.page_id LIMIT $1 FOR UPDATE SKIP LOCKED)
      RETURNING page_id, rev, index_retry_at::text AS token`,
    [n],
  )).rows));

  return rows.map((r) => ({ pageId: r.page_id, rev: Number(r.rev), token: r.token }));
}

/**
 * A claimed run ended without a commit: count it and back off. The guard makes a late failure of an old attempt a
 * no-op once the page has a newer revision (`rev` moved) or a newer claim (`index_retry_at` moved).
 */
export async function recordFailure(claim: Claim, parseFailure: boolean): Promise<void> {
  await withIndexRun(Date.now() + BOOKKEEPING_MS, (run) => run.transaction('', (db) => db.query(
    `UPDATE page_content SET
       index_attempts = index_attempts + 1,
       index_retry_at = now() + least(interval '2 seconds' * power(2, index_attempts), interval '30 seconds'),
       index_failed_rev = CASE WHEN $4 AND index_attempts + 1 >= ${PARSE_CAP} THEN rev ELSE index_failed_rev END
     WHERE page_id = $1 AND rev = $2 AND index_retry_at = $3::timestamptz`,
    [claim.pageId, claim.rev, claim.token, parseFailure],
  )));
}

function sweepOne(claim: Claim, claimedAt: number): Promise<void> {
  return withUnitSpan('sotai.index.page', () => sweepClaim(claim, claimedAt));
}

async function sweepClaim(claim: Claim, claimedAt: number): Promise<void> {
  const outcome = await withIndexRun(claimedAt + SWEEPER_RUN_MS, (run) => indexPage(claim.pageId, run))
    .catch((err: unknown): IndexOutcome => ({ status: 'pending', parseFailure: false, error: err }));

  if (outcome.status !== 'pending') return;

  if (outcome.error !== undefined && !outcome.parseFailure) {
    // eslint-disable-next-line no-console
    console.warn(`[index] sweeper run for page ${claim.pageId} did not commit:`, outcome.error instanceof Error ? outcome.error.message : outcome.error);
  }

  if (indexStopping()) return; // the lease expires
  await recordFailure(claim, outcome.parseFailure);
}

let started = false;

const napping = new Set<() => void>();

let loops: Promise<void>[] = [];

/** A local commit left a page dirty: the sweeper looks now instead of at its next poll. */
export function wakeSweeper(): void {
  for (const wake of [...napping]) wake();
}

function nap(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);

    function done(): void {
      clearTimeout(timer);
      napping.delete(done);
      resolve();
    }

    napping.add(done);
  });
}

/** One worker step: claim one due page and index it. False when no page was due (or the claim failed). */
export async function sweepOnce(): Promise<boolean> {
  let claims: Claim[];
  // The run's deadline counts from the claim; the lease (45 s) outlasts it.
  const claimedAt = Date.now();

  try {
    claims = await claimDuePages(1);
  } catch (err) {
    if (indexStopping()) return false;
    // eslint-disable-next-line no-console
    console.error('[index] sweeper claim failed:', err instanceof Error ? err.message : err);

    return false;
  }

  for (const claim of claims) {
    await sweepOne(claim, claimedAt).catch((err: unknown) => {
      // eslint-disable-next-line no-console
      console.error(`[index] sweeper failed to record the run of page ${claim.pageId}:`, err);
    });
  }

  return claims.length > 0;
}

async function worker(): Promise<void> {
  while (!indexStopping()) {
    if (!(await sweepOnce())) await nap(POLL_MS);
  }
}

/** Starts the sweeper of this replica (after `listen`). */
export function startSweeper(): void {
  if (started) return;
  started = true;
  loops = Array.from({ length: WORKERS }, () => worker());
}

/** Shutdown: stop claiming, cut and then destroy the running index runs; the caller ends the pool after this. */
export async function stopSweeper(): Promise<void> {
  const runs = stopIndexRuns();
  wakeSweeper();
  await runs;
  await Promise.allSettled(loops);
}
