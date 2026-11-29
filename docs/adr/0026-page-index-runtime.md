# ADR 0026 runtime contract: deadlines, cancellation and the sweeper lease

This file belongs to ADR 0025 (`0025-page-index-consistency.md`). It gives
the exact rules for time limits, cancellation, the retry columns and the
sweeper claim. The operator accepted the retry columns `index_attempts`,
`index_retry_at` and `index_failed_rev` on `page_content` on 2026-10-29.

## Deadline and cancellation

1. Every index run has one absolute deadline `D`, set when the run starts:
   - a foreground run (after a REST or MCP save): `D` = the save's commit
     time + 2 seconds;
   - a sweeper run: `D` = the claim time + 20 seconds.
2. `D` covers everything: pool acquisition, the committed read, derivation
   and every SQL statement. Each step uses the remaining time `D - now`. If
   the remaining time is 0 or less, the run ends before the step.
3. Pool acquisition waits at most the remaining time. Derivation checks the
   deadline at each parse chunk (the existing `timeSlicer`).
4. The index transaction starts with
   `SET LOCAL lock_timeout = <remaining ms>` and
   `SET LOCAL statement_timeout = <remaining ms>`, set again before each
   statement with the time that remains. A lock wait or statement that passes
   `D` fails in Postgres with `lock_not_available` or `query_canceled`.
5. On any error or timeout the run issues `ROLLBACK`. If `ROLLBACK` fails or
   does not finish within 1 second, the run destroys the client
   (`client.release(error)`), which closes the connection; Postgres then ends
   the transaction and frees its locks. A client is never returned to the pool
   with an open transaction.
6. A run that ends before COMMIT leaves no index change (one transaction). The
   page stays dirty.
7. The attempt bound is the deadline: a run makes attempts until it commits,
   finds the page clean, or reaches `D`. A run also stops after 3 attempts.
8. A foreground run that ends without a commit answers the save with 200, the
   committed page, and `indexPending: true` (accepted 2026-10-29). The collab
   flush does not wait for its run.

## Shutdown

1. Stop claiming and stop starting foreground runs.
2. Set every running run's deadline to `min(D, now + 5 s)`. Its next statement
   then times out within 5 seconds.
3. After 10 seconds, destroy every client that a run still holds
   (`client.release(error)`). Do not wait for a drain.
4. Then call `pool.end()`. Every client is idle or destroyed, so it returns.
5. A claim held by a stopped run expires with its lease.

The pool gets `connectionTimeoutMillis` (5 seconds) for every caller, so no
pool acquisition waits forever.

## Retry columns and the claim

Columns on `page_content`: `index_attempts int NOT NULL DEFAULT 0`,
`index_retry_at timestamptz NOT NULL DEFAULT now()`,
`index_failed_rev bigint` (NULL when none).

Predicates for page `p`:

- `Dirty(p)`: `NOT deleted AND index_failed_rev IS DISTINCT FROM rev AND
  (indexed_rev < rev OR p has a link row with resolved_gen < COALESCE(gen, 0))`.
- `Due(p)`: `Dirty(p) AND index_retry_at <= now()`.

Transitions:

1. **Content commit** (every transaction that bumps `rev`, in the same
   UPDATE): `index_attempts = 0, index_retry_at = now()`. A new revision
   starts with a fresh count and is due at once; `index_failed_rev` no longer
   equals `rev`.
2. **Claim** (sweeper, one short transaction that commits before the run):
   `UPDATE page_content SET index_retry_at = now() + interval '45 s'
   WHERE page_id IN (SELECT page_id FROM page_content WHERE Due(page_id)
   ORDER BY index_retry_at, page_id LIMIT $n FOR UPDATE SKIP LOCKED)
   RETURNING page_id, rev, index_retry_at`. The returned `index_retry_at` is
   the claim token `T`; the returned `rev` is the claimed revision `R`.
3. **Success** (inside the index transaction, under the content row lock):
   `indexed_rev = rev, index_attempts = 0, index_retry_at = now()`. It needs
   no token: the compare-and-set already proved the work is current.
4. **Failure** (after `ROLLBACK`, in its own short transaction):
   `UPDATE page_content SET index_attempts = index_attempts + 1,
   index_retry_at = now() + least(2 s * 2^index_attempts, 30 s),
   index_failed_rev = CASE WHEN <parse failure> AND index_attempts + 1 >= 3
   THEN rev ELSE index_failed_rev END
   WHERE page_id = $p AND rev = $R AND index_retry_at = $T`.
   The guard makes a late failure of an old attempt a no-op when the page has
   a newer revision (`rev` moved, counters were reset) or a newer claim (`T`
   changed).
5. **Expiry**: a claim whose owner died leaves `index_retry_at = T`. When
   `T <= now()`, `Due` holds again and another sweeper claims the page. The
   lease does not hold any Postgres lock; the owner's session ended with its
   process.
6. A foreground run takes no claim. On failure it changes nothing; the page
   is due at its commit time.

## Timing and the 90-second convergence contract

Each replica's sweeper polls every 5 seconds and also wakes after a local
commit that left a page dirty. Worst cases after the last write, or after a
blocking lock is released:

- owner crashed holding a claim: lease 45 s + poll 5 s + run 20 s = 70 s;
- page in backoff: at most 30 s + poll 5 s + run 20 s = 55 s.

Both are inside 90 seconds.

## What the model checks

`IndexDesign.tla` models the committed claim as a durable lease per page,
a sweeper failure that keeps its lease (a crash) and expiry once the owner no
longer works on the page (`Design-lease.cfg`; mutant `lease-never-expires`).
Time is abstract: deadlines, `lock_timeout` and backoff are failures and
retries, not elapsed time. The token and revision guards of the failure
update are not modeled. Without the revision guard, a late parse failure of
an old attempt could set `index_failed_rev` to a newer, valid revision and
stop its indexing; `e2e/page-index/FAILURES.md` item 23 tests the guard.
