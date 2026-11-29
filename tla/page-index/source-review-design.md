# Page index source review at `4d850cc`

Reviewed source: `4d850ccb6473c76f1b145aa7c5aa8167bd666a2a` (branch
`index-consistency`, ADR 0025 phase 2). Previous sync commit:
`5a569451118ce0c79c87d5f45c8eb1f247478286`, which bound
`Protocol = "main"` (`source-review-main.md`). This review binds
`Protocol = "design"` (`IndexDesign.tla`, `IndexRename.tla`,
`IndexDelete.tla`, `IndexRead.tla`) to the phase 2 code. Every `Design*.cfg`
sets all design rules `TRUE`.

## Index writer and model steps

| Code boundary | Model step |
| --- | --- |
| Content commit: `writePageContent` (`server/content/pageContent.ts`) locks the row `FOR UPDATE`, gives `apply` the transaction client, bumps `rev` with `CONTENT_COMMIT` (`updated_at`, `index_attempts = 0`, `index_retry_at = now()`), COMMIT | `WStart`, `WLockC`, `WCommit`. `apply` reads only through its `Db`, so no second pool connection (`TxClientOnly`; `pooled-apply` breaks it) |
| After its own COMMIT: a REST or MCP write awaits `indexAfterCommit`; a room flush calls `scheduleIndex`. Inside an authorization transaction the write calls `noteContentCommit`; `authorization/store.ts:transaction` runs `indexCommittedPages` after COMMIT and after the client is released (`:176`) | The writer goes on to `iRead` after `WCommit`. The run holds no content transaction's connection |
| `indexPage.ts:attempt`: `readCommitted` in a `READ ONLY` transaction with no row lock (`:60`), then `derive` with no transaction open (`:62`) | `DRead` |
| `run.connect`, `run.begin` | `DBegin` |
| `SELECT ... FROM page_content c ... FOR UPDATE OF c` (`:76`) | `DLockC` |
| Revision and dirty check on the locked row (`:84`-`:86`): `rev` moved: retry; failed at this `rev` or clean: stop | `DCheck`. See "Check before the index row lock" below |
| `SELECT ... FROM pages_index WHERE id = $1 FOR NO KEY UPDATE` (`:88`); a changed key retries | `DLockI` (`ContentBeforeIndexRow`; `index-row-first` breaks it) |
| `readGenerations` (`store.ts:178`), then `resolveOwnLinks` (`store.ts:200`) | `DGen`, then `DTargets` (`GenBeforeTargets`). An absent space reads as generation 0 (`AbsentStamped`) |
| `SELECT id FROM pages_index WHERE id = ANY($1) ORDER BY id FOR KEY SHARE NOWAIT` (`:95`); `55P03` retries while attempts and time remain | `DKeyShare` (`TargetNoWait`) |
| `writePageRows` (`pageMeta.ts:36`): DELETE and INSERT of own headings, blocks, tags and link rows | `DLockL` |
| One `UPDATE pages_index` of every derived column, `updated_at` from the content row; `UPDATE page_content SET indexed_rev = rev`; `run.commit` | `DCommit` (`StampsInCas`, `CasChecksRev`). Fragment checks are not stored (`ReadTimeFragments`) |
| `MAX_ATTEMPTS = 3` (`indexPage.ts:29`); a run that ends without a commit leaves the page dirty and wakes the sweeper | `Retry`, `Stop`; `MaxAttempts = 2` in the instances is a smaller bound |
| Parse failure: `IndexParseError` ends the run. `indexForeground` records nothing; the sweeper's `recordFailure` counts it and sets `index_failed_rev` at `PARSE_CAP = 3` (`sweeper.ts:29`) | `DRead` with `Broken`: only a sweeper counts (model change in this review). `ParseCap = 2` is a smaller bound |
| Any other error or the run deadline (`indexRun.ts`): rollback within 1 s or the client is destroyed | `Fail` |

## Sweeper, structural writers and reader

| Code boundary | Model step |
| --- | --- |
| `claimDuePages` (`sweeper.ts`): one committed `UPDATE ... FOR UPDATE SKIP LOCKED` sets `index_retry_at` to a 45-s lease over `DUE_SQL` (`dirty.ts`: not deleted, not failed at `rev`, due, `indexed_rev < rev` or a stale link) | `SPick` (`Dirty`, `ext.lease`) |
| A lease outlives a dead holder and ends at `index_retry_at`; a failure record moves it to the backoff time | `Expire` (`LeaseExpires`; `lease-never-expires` breaks it). Time is abstract |
| Rename and move: `moveContentPaths` (`content/moveContent.ts`) locks each content row `FOR UPDATE`, bumps `rev`, updates the `pages_index` key, notes both spaces; `rewriteLinksAfterMove` writes link sources through `writePageContent` on the transaction client; the generations move before COMMIT (`authorization/store.ts:158`) | `MvLockCa`, `MvLockIa`, `MvLockCs`, `MvCommit` (design branch: no index work inside, `StructBumpsGen`) |
| Deletion: `trashRows` (`trash/storeRows.ts`) locks content rows through `markPageDeleted`, then `DELETE FROM pages_index` (`ON DELETE SET NULL` on link rows); `noteSpaceChange` | `DlLockC`, `DlLockI`, `DlSetNull`, `DlCommit` |
| `getPageMetadata` (`indexV2/read.ts:217`): one `BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ` snapshot, the page row included | `ROne` (`ReadOneSnapshot`) |
| Pool: `connectionTimeoutMillis: 5000` (`db/pool.ts:56`), pg-pool `max` 10 | `PoolSize`; see "Pool" below |

## Abstractions

- **Moved page revision.** As in the main review, the rename does not bump
  the moved page's revision in the model. The code bumps it and indexes the
  page after COMMIT. That index run is the same `IndexStep` sequence as a
  writer's, and the instances already run a writer's index of the same page
  beside the rename.
- **Check before the index row lock.** The code checks `rev` and the dirty
  condition before `FOR NO KEY UPDATE` on its own index row; the model checks
  after it. While the run holds the content row lock, no other transaction
  changes `rev`, `indexed_rev` or the deleted flag: each takes that lock
  first. Only a generation can move between the two points, and only
  forward. A code run that stops as clean before a generation bump matches
  a model run that takes the index row lock, checks, stops, and then sees the
  bump; the lock and the bump commute, because the bump's transaction never
  waits for this page's index row while it holds the content row. The page
  then reads as dirty, and the sweeper picks it up.
- **Failure accounting.** The code's `index_attempts` counts every failed
  sweeper run at a revision, and `index_failed_rev` is set only when the
  failure that reaches the cap is a parse failure. The model counts parse
  failures only. Other failures (`Fail`) do not change which revision is
  recorded as failed; they can only reach the cap sooner.
- **Several pages per transaction.** Deletion and moves of a subtree lock
  several content rows in one transaction. The model has one deleted or moved
  page; the authorization queue lets one structural writer run at a time.

## Pool

`source-review-main.md` read that the pool sets no `connectionTimeoutMillis`.
Phase 2 sets 5000 ms. A waiter that waits longer gets an error, which
`Fail` covers. The model keeps the wait without a timeout, so TLC's deadlock
check still reports a pool stall; the design has none (`TxClientOnly`).

## Writers outside the compare-and-set

The writer inventory (`writer-inventory.md`) lists every index-column writer
of main. At `4d850cc` the derived columns are written only by `DCommit`
(`indexPage.ts:writeIndex`). The other `pages_index` writers set identity
and authoritative columns under the content row lock, in the order of R5:

- `insertIdentityRow` (`content/indexRow.ts`), `restoreContentRow`,
  `uploadFilePage`, `newTextPages.ts`: a new row with a placeholder title
  in the creating transaction.
- `replaceBinaryContent`: path, kind and file time after
  `page_content ... FOR UPDATE`.
- `pageOrderIcon.ts` setters for base, PDF and Office pages:
  `page_content ... FOR UPDATE`, then `pages_index ... FOR NO KEY UPDATE`.

`finishOcrJob` bumps `rev` under the content lock and lets the writer derive
the search text. Snapshot-only writes (`storeClientSnapshot`,
`storeUnsavedRoom`, `initRoomSnapshot`) change neither `rev` nor
`updated_at`.

## Findings at main

Phase 2 removed the code that the eight findings describe. Their
configurations move to `counterexamples/configs/`, next to their traces, as
history. `check.sh` no longer runs them. The `Main-*.cfg` instances keep
checking the main protocol as recorded at `5a56945`.

## Model change

`DRead` counts a parse failure only when a sweeper runs it. A foreground run
stops on a parse failure and leaves the page dirty
(`indexPage.ts:indexForeground`). No property, mutant, bound or rule
changes.
