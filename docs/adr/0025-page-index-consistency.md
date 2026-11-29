# ADR 0025: page index consistency

Status: draft, revision 2, 2026-10-29. Topic: `effect-folio-page-index`.
Model: `tla/page-index/` (`verify-page-index` skill). Writers:
`tla/page-index/writer-inventory.md`. Deadlines, cancellation and the sweeper
lease: `0026-page-index-runtime.md`.

## Context

The page index is derived from committed content: the `pages_index` stamps
(title, search text, order, status, icon, cover, `updated_at`, front matter),
the page's own rows (headings, blocks, tags, links) and the resolution of link
rows (kind, target page, target path, fragment check). Many paths write it
after the content commit.

ADR 0018 Amendment 5 withdrew two attempts: a revision guard that labelled a
body read before the lock with a later revision, and a single writer under a
per-space advisory lock that stalled the pool and inverted lock orders.

The model of the code at `5a56945` finds eight failures
(`tla/page-index/source-review-main.md`, traces in `counterexamples/`):

| Finding | Failure |
| --- | --- |
| F0 `torn-read` | One index row holds the title of one revision and the headings of another while a save indexes. |
| F1 `stale-overwrite` | The index of an older save overwrites the index of a newer save. |
| F2 `wrong-pairing` | At rest, one row holds text and front matter of different revisions. |
| F3 `abandoned` | A failed index after a committed save is logged and never retried. |
| F4 `fragment-race` | A resolution statement writes a fragment check from a stale headings snapshot. |
| F5 `pool-stall` | A property save takes a second pool connection while it holds the row lock. Ten waiters stall the pool for good. |
| F6 `move-deadlock` | A rename's in-transaction resolution and a flush's resolution statement wait for each other's link rows. Postgres aborts one. |
| F7 `move-lost-resolution` | A resolution statement writes the old path back after a rename resolved the link. |

Table and board room saves (`persistTableDoc`, `persistBoardDoc`) commit with
no index call at all (writer inventory).

Review of revision 1 (`7bc95bba`) found that foreign-key waits recreate rename
and delete deadlocks, that the metadata API reads in several statements, and
that the retry, generation, writer and transaction rules were incomplete.
Revision 2 models the foreign-key lock modes, a deletion, a reader, bounded
attempts, two sweepers, a page that never parses and an absent space.

Measured cost of deriving one document's index (parse, search text,
headings, links), median of 12 warm runs, synthetic Markdown, no SQL, on a
shared machine with a load average of 26 to 82: 4.8 ms at 5 KB, 34 ms at
50 KB, 312 ms at 500 KB. Treat them as upper bounds.

## Options

1. **Revision guard after the commit** (reverted `3b22e75`). Rejected: it
   checked the label, not the text it labelled.
2. **One writer under a per-space advisory lock** (reverted `a3f10ba`).
   Rejected: Postgres cannot see the lock in its deadlock graph.
3. **Derive the whole index inside the content transaction.** Rejected as the
   default: the row lock is held for the parse; resolution touches other pages
   inside every save; a rename still needs a durable retry for other pages.
4. **A compare-and-set index writer, a durable dirty condition, space
   generations, fragment checks and metadata reads at read time.** Chosen.
5. **A periodic rebuild only.** Rejected: whole-instance cost per period and
   long stale windows.

## Decision

Seven rules. The model checks each with at least one mutant.

### R1. One index writer per page, by compare-and-set

`indexPage(id)` is the only writer of the derived columns and rows
(writer inventory, "Columns"). One attempt:

1. Read `page_content` (body, properties, `rev`, `updated_at`, blob hash) with
   no lock. If the page is deleted or missing, stop. Derive with no
   transaction open.
2. In one transaction on one connection:
   1. `SELECT ... FROM page_content WHERE page_id = $1 FOR UPDATE`. If the page
      is deleted, stop. If `rev` changed, end the attempt (retry).
   2. If the page is not dirty (R4), stop: another writer did the work.
   3. Lock the own `pages_index` row `FOR NO KEY UPDATE`.
   4. Read the space generations (R3), then resolve the own links by reading
      `pages_index` and `space_files`.
   5. Lock the live link targets with `FOR KEY SHARE NOWAIT` (R5). If one is
      locked, roll back and end the attempt (retry).
   6. Replace the own rows, write every derived column, set
      `page_content.indexed_rev = rev`. Copy `updated_at` from the content
      row. For a PDF, read the OCR text here.
3. Commit.

A run has one absolute deadline (2 seconds after the save's commit in the
foreground, 20 seconds for a sweeper run) that covers pool acquisition,
derivation and every statement, and at most 3 attempts. A timeout rolls the
transaction back, or destroys the client when the rollback fails. A
foreground run that ends without a commit answers 200 with the committed page
and `indexPending: true` (accepted 2026-10-29); the page stays dirty for the
sweeper. Mutants: `cas-no-rev-check`, `stamp-outside-cas`. `Design-move.cfg`
runs with one attempt per foreground run and still converges.

OCR completion (`finishOcrJob`) keeps the sole-writer rule. Under the content
row lock it checks that the blob is still current, writes `page_ocr` and bumps
`rev` (no version row, no change to `updated_at`). The page is then dirty, and
`indexPage` runs after the commit and reads the OCR text inside its
transaction. The dirty condition does not change, so the model needs no new
step: an OCR completion is a content commit. OCR of a replaced blob fails the
blob check and changes nothing. `refreshBinaryIndex` is removed.

Every direct write of a derived column outside `indexPage` is removed. The
authoritative index-only fields (base, PDF and Office order and icon, binary
`file_mtime`) keep their setters, which take the content row lock first.
Copy, restore, create and upload write identity and authoritative fields and
a placeholder title in the transaction that creates the content row, and
leave `indexed_rev = 0`.

`page_content.updated_at` is the content modification time. Every write that
bumps `rev` for a content change stamps it under the row lock as
`GREATEST(updated_at, clock_timestamp())`, so it never decreases. Writes that
change only the Yjs snapshot (`storeClientSnapshot`, `initRoomSnapshot`) and
the OCR completion keep it. The index copies it, so once a page is clean the
index stamp equals the content stamp.

### R2. Fragment checks are read, not stored

`getPageLinks` computes `fragmentResolved` with `EXISTS` on `page_headings`
or `page_blocks` of the target, and keeps today's rule: a hidden target gives
`null`. Mutant: `stored-fragments`.

### R3. Space generations for link resolution

`space_index_gen (space_slug text PRIMARY KEY, gen bigint NOT NULL)` has no
foreign key to `spaces`, and no transaction deletes its rows. A space with no
row has generation 0.

- A link row records the space it resolved against (`resolved_space`) and
  that space's generation (`resolved_gen bigint NOT NULL`, 0 for an absent
  space). Wikilinks and Markdown links resolve against their own space; an app
  link by folder route against the space it names. External links and app
  links by page id record no space: a page id never returns (trash restore
  takes a fresh id), and the foreign key sets a deleted target to NULL.
- A row is stale when `resolved_gen < COALESCE(g.gen, 0)`.
- These writers bump the generation of every space they change, as the last
  statement before COMMIT, with `INSERT ... ON CONFLICT (space_slug) DO UPDATE
  SET gen = space_index_gen.gen + 1` (a new space starts at 1): page create,
  move, rename, delete and restore; binary replace with a new extension; every
  writer of `space_files`; space create, delete and restore (writer
  inventory). The row outlives a deleted space, so the generation of a slug
  only grows.
- Amended 2026-10-30: what this covers today is creation, deletion and
  restore. A deleted space's slug does not come back: a restore takes the
  slug `<slug>-restored`, which is a new space for its links. A link to the
  deleted slug resolves as unresolved after the delete. Future work: if a
  space can be re-created under its old slug, that creation bumps the same
  row, so its links resolve again without a schema change.
- The migration inserts a row with generation 1 for every existing space.

The index writer reads the generation before the targets. Mutants:
`targets-before-gen`, `move-keeps-gen`, `absent-unstamped`.

### R4. A durable dirty condition and sweepers

A page is dirty when it is not deleted, its last failed revision is not its
current one, and `indexed_rev < rev` or one of its link rows is stale.

- The owner of a commit runs `indexPage` after it (R6). REST and MCP saves
  await it; the collab flush schedules it and does not wait.
- The retry columns `index_attempts`, `index_retry_at` and
  `index_failed_rev` on `page_content` (accepted 2026-10-29) hold the
  per-page state. `0026-page-index-runtime.md` gives the exact predicates and
  transitions: due time, claim commit, success, failure with revision and
  claim-token guards, counter reset on a new revision, and expiry.
- Each replica's sweeper polls every 5 seconds and wakes after a local commit.
  It claims due pages in a short committed transaction (`FOR UPDATE SKIP
  LOCKED`, ordered by retry time, then page id) with a 45-second lease. Two
  workers per replica, one page and one connection each.
- A failed run backs off 2 s doubling to 30 s. After 3 parse failures at one
  revision the page records it as failed until its next write. Mutant:
  `no-parse-cap`.
- A lease whose owner died expires; another sweeper claims the page again.
  `Design-lease.cfg` crashes a sweeper that holds a lease. Mutant:
  `lease-never-expires`.
- Shutdown stops claiming, cuts every deadline to 5 seconds, destroys any
  client still held after 10 seconds and only then calls `pool.end()`.
- Mutant: `no-sweeper`. `Design-replicas.cfg` runs two sweepers.

### R5. Lock order

1. The authorization queue lock (structural transactions only).
2. `page_content` rows.
3. `pages_index` rows: `FOR NO KEY UPDATE` for non-key columns; `FOR UPDATE`
   only for a key change (path, space) or a delete, by a structural
   transaction.
4. Link targets `FOR KEY SHARE NOWAIT` (index writer only), before the own
   link rows. On `lock_not_available`, roll back the whole transaction.
5. The own derived rows.
6. `space_index_gen` rows, last.

A writer that is not structural locks the content row of one page. Two cycles
exist without NOWAIT, and the model finds both: a rename holds `FOR UPDATE`
on A's index row and waits for B's content row while B's index writer holds
it and waits for `KEY SHARE` on A; a delete holds A's index row and waits to
`SET NULL` B's link rows while B's writer holds them and waits for A.
Mutants: `target-wait-rename`, `target-wait-delete`, `index-row-first`.
`Design-rewrite.cfg` and `Design-delete.cfg` pass with NOWAIT and the
existing rename order. Taking every content row before index key changes is
not needed for these cycles; trash already does it.

### R6. One connection per transaction, and post-commit ownership

Operator choice, 2026-10-29: an explicit `Db`, not an ambient client.
`withTransaction(fn(db))` keeps its shape. Every helper that runs inside a
transaction takes a required `db: Db` argument and has no pool fallback:
`writePageContent`, its apply callbacks, `readDeclaredTypes`, `requireEntry`
and the index writes. A helper given a `db` never opens a transaction.
`withTransaction` never nests and checks that `COMMIT` returned `COMMIT`.
Inside the authorization transaction, callers pass its client. Mutant:
`pooled-apply` (F5).

I found no reason against the explicit argument. It costs signature changes
at about thirty call sites. It avoids async-lifetime rules for an ambient
client (timers, detached promises, nesting, scope promotion).

The code that opens the outermost transaction owns its post-commit work.
Room publication and the version deadline stay as today (after COMMIT, or
`afterCommit` inside the authorization transaction). Indexing never runs in
`afterCommit`: a structural route collects the page ids from the
transaction's result and runs `indexPage` after `transaction()` returns, with
the queue and the client released.

Amended 2026-11-18: the code also has a limited ambient client, which the
choice above excluded. `server/db/transactionContext.ts` holds the client of
the open transaction in `AsyncLocalStorage` and clears it before `COMMIT`.
`query`, `queryOne` and `withSavepoint` in `server/db/pool.ts` use that client
through `activeTransactionClient()`, which also returns the authorization and
personal transaction clients. A caller with no `db` argument therefore stays
on the connection of its transaction. `requireEntry(id)` is such a
caller, and `readEntry(db, id)` is its explicit form for code that holds a row
lock.

The explicit argument still applies to `writePageContent` and its apply
callbacks, `readDeclaredTypes` and the index writes. `withTransaction` still
never nests: it refuses to start while any transaction client is active. A
source review found that this reuse does not reproduce the `pooled-apply`
mutant, so `TxClientOnly` stays as it is.

### R7. One snapshot per metadata read

`getPageMetadata` reads the page row (title, identity), front matter,
headings, blocks, tags, links and the backlink count in one fresh, short
`BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ` transaction per request,
opened after the access check and closed before the response is built. It
reads the page row inside it and answers 404 if the row is gone. The
response is one revision; it can be older than a commit that lands while it
is sent. Mutant:
`reader-statements`.

## Results

| Check | Count | Result |
| --- | --- | --- |
| Design instances | 8 | pass |
| Main instances (non-reproductions) | 2 | pass |
| Findings at main | 8 | fail as expected |
| Design mutants | 14 | caught |

`bash tla/page-index/check.sh` reproduces these results and exits 0.

## Limits of the model

The model checks two pages, at most three writers that commit once, one
rename or one deletion, one reader, one or two sweepers and at most two
failed steps. Index commits are atomic steps; a failure releases one actor's
locks (Postgres rolls back the transaction), and a sweeper's failure keeps
its committed lease, as a crash does. Time is abstract: deadlines,
`lock_timeout` and backoff appear as failures and retries, not elapsed time,
so the 90-second contract is argued in the runtime contract, not checked.
The model does not check OCR as its own step (an OCR completion is a content
commit), continuing writes (so the attempt bound is not checked for
starvation), or the token and revision guards of the failure update. `PhysOrder` gives every multi-row statement
one lock order; SQL does not guarantee that order.

## Consequences

- The index never goes back to an older revision and never mixes revisions,
  in the database or in one metadata response. It converges after writes
  stop, also after a failure or a crash.
- The index still lags the commit by one run. REST and MCP saves wait up to
  the attempt bound.
- A save holds its row lock no longer than today.
- A structural change makes dirty every page whose links resolved against
  the changed space. The sweeper re-resolves them one page per transaction.
  Its cost per page is not measured.
- A NOWAIT failure costs one attempt; structural writes are rare.
- A PDF page's search text lags its blob and OCR result like any derived
  column. `tla/pdf-ocr/` checks `CurrentTextOnly` for clean pages only
  (`indexed_rev = rev`) and the new `IndexedTextWasCurrent` always: the
  index holds the text of the revision it records (restated 2026-10-30).
- A room that shutdown or a failed page lookup cannot save is stored as a
  snapshot flagged `ydoc_ahead`; the next open saves it.
  `tla/page-write-order/` checks `SnapshotMatchesBody` only for unflagged
  rows, plus `SnapshotExtendsBody` and `AheadSaved` (rule 3a, restated
  2026-10-30).

## Phase 2 code changes

1. Migration (next free number): `page_content.indexed_rev bigint NOT NULL
   DEFAULT 0` with a partial index `WHERE indexed_rev < rev`;
   `space_index_gen` seeded for every space; `page_links.resolved_space text`,
   `page_links.resolved_gen bigint NOT NULL DEFAULT 0` and an index on
   `(resolved_space, resolved_gen)`; drop `page_links.fragment_resolved`; the
   retry columns of parked decision 1.
2. `server/db/pool.ts` and every transaction helper: R6.
3. `server/content/pageContent.ts`: `updated_at` stamp of R1.
4. New `server/indexV2/indexPage.ts` (R1, R3, R5).
5. `server/indexV2/store.ts`, `pageMeta.ts`: own-link resolution and row
   writes on the writer's client; remove `resolveLinks`, `resolveSpaceLinks`,
   `reindexSavedPage` and the fragment `UPDATE`.
6. `server/indexV2/read.ts`: R2 and R7; target route by id from the join.
7. Every writer in `tla/page-index/writer-inventory.md`, as its "Phase 2"
   column says.
8. New `server/indexV2/sweeper.ts` (R4 and the runtime contract), started
   after `listen` in `server/index.ts`; shutdown as the runtime contract says.
   `server/db/pool.ts` gets `connectionTimeoutMillis`.
9. `server/ocr/store.ts`: `finishOcrJob` bumps `rev` and calls `indexPage`
   after commit; remove `refreshBinaryIndex`.
10. `server/content/roomSnapshot.ts`: `storeClientSnapshot` and
    `initRoomSnapshot` stop writing `updated_at` and take a `Db`.
11. Bind `Protocol = "design"` to the new code and move the sync commit of
   `verify-page-index`.

`e2e/page-index/FAILURES.md` lists the failures an independent author turns
into end-to-end tests.

## Decisions

Accepted by the operator, 2026-10-29:

1. The schema of revision 1 (`indexed_rev`, `space_index_gen`,
   `resolved_space` and `resolved_gen`, dropping `fragment_resolved`).
2. REST and MCP saves wait for the index; the collab flush does not.
3. The retry columns `index_attempts`, `index_retry_at` and
   `index_failed_rev` on `page_content`.
4. A save whose index does not finish within its deadline answers 200 with
   `indexPending: true`.
5. An explicit `Db` argument for transaction helpers (R6).

No decision is parked. OCR completion bumps `rev` without a version row; this
changes no schema or interface, but phase 2 must check it against the
page-write-order model, whose binding names `rev`.
