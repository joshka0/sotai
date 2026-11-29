# Content store layer 1: fourth review

Target: `f49fe3a`. Fix code: `b1e8fd4`. Verify binding: `b887ea5`.
Test-wait commits: `07fc419` and `2a3d2f8`.

**Six findings remain open: five P1 and one P2.** Of the eleven requested
findings, eight have the reported defect fixed and three remain partly
fixed. Three additional findings concern the new transaction bypass, failed
initial seeding, and a wait that accepts an unmet condition.

## Evidence and limits

All source locations refer to `f49fe3a`. The review compares the fixes with
`73c07bf` and the third review. Ground truth remains ADR 0007 and its
amendments, protocol rules 1–22, the failure list and its amendment, and the
layer 1 briefs and replies. The report's “Fix round 3” section supplies
claims to check, not proof.

`npm run typecheck` passed, exit 0, using `tsrs` for both projects. No tests,
gates, model checker, or containers were run. Named tests below mean that
their assertions were read. The failing interleavings are derived from
source; they are not runtime reproductions. The report's mutant runs and
gate results were not independently repeated.

Only this review file was written. Existing `e2e/` artifacts were preserved.
Deferred F9, F11, the file-membership part of F10, N3, and original findings
17–19 are excluded from the verdict and count.

## Requested verdicts

| Finding | Verdict | Check and conclusion |
|---|---|---|
| N1 | **Fixed for the reported deadlock** | `server/collab.ts:2455` uses `persistDoc` directly in the caller's authorization transaction. It does not join the independent save that waits for that transaction's row lock. `server/contentRoomSave.test.ts:235` holds A open, observes an independently blocked backend at line 251, then requires the form submission to finish at line 259. This addresses the reported A-waits-B/B-waits-A cycle. The bypass introduces a separate transaction-lifetime defect, N6 below. |
| F2 | **Partly fixed** | `server/content/roomSaveOwner.ts:134` delays the first reinsertion until after y-websocket deletes the entry. `settle` and `hasPending` at lines 98–103 now include an in-flight save; cleanup at lines 158–164 checks ownership. `server/contentRoomClose.test.ts:125` uses a real disconnect and checks the served room after a failed save. A second disconnect during that same close bypasses reinsertion. See F2 below. |
| F3 | **Fixed for the reported adoption race** | `server/collab.ts:2129` calls the locked initializer without an independent seed. `server/content/roomSnapshot.ts:78` applies the committed snapshot without deleting its text first. `server/firstOpenRace.test.ts:73` registers the opening room, then commits a live REST replacement before releasing initialization and compares room, body, and snapshot at lines 83–88. The previously reported tombstoning of B is removed. The new empty-start path has a separate outage defect, N7 below. |
| F5 | **Partly fixed** | The save owner is registered before binding (`server/collab.ts:2092`), and `flushDocExplicit` rejects a missing owner at line 2448. Structured persistence now propagates `refused`, `deleted`, and `missing` results through `structuredPersistOk` at line 268. The binding-window and deleted-content-row cases are in `server/contentRoomSave.test.ts:102` and line 144. The earlier `!current` success return still bypasses these checks when the index row is gone. See F5 below. |
| F8 | **Partly fixed** | Both transforms now merge the locked snapshot and room before deriving their input (`server/collab.ts:2221`, line 2332). `server/moveRebase.test.ts:75` orders the move after the PUT commit but before room publication and checks the paragraph and rewritten link in all three representations. This fixes the reported publication-gap loss. The new truthiness fallback resurrects a valid empty live body. See F8 below. |
| F15 | **Fixed** | `server/collab.ts:1452`–`:1454` copies target table `id`, `version`, and `rowIds`. `server/restoreWholeVersion.test.ts:120`, “a table restore keeps the historical rowIds mode in the snapshot and through a flush,” checks `none` in the room and stored snapshot, then checks it again after persistence at lines 147–155. The old `none`-to-`column` regression now has the required state update and assertions. |
| N4 | **Fixed** | `server/collab.ts:1115` checks duplicate ids separately for rows, columns, and views. `server/contentRoomSave.test.ts:179`, “a column and a view that share an id do not block table saves,” supplies the valid cross-collection collision and checks the inserted row in the committed body. |
| N5 | **Fixed** | The base branch updates title, timestamp, and search text only (`server/content/derivedWrites.ts:129`). It no longer passes absent base fields through the general metadata reset. `server/restoreWholeVersion.test.ts:103` sets icon and order, restores the current version, and checks that both remain at lines 113–114. |
| F21 | **Fixed** | `server/contentSafety.test.ts:180` waits for this page's real failed-persist report before removing the rejecting constraint at line 185. It then requires the text in both body and snapshot at lines 187–191. A delayed first save that has not failed can no longer satisfy the recovery precondition. |
| F22 | **Fixed** | Both subtree cases now require a grandchild version whose rev equals the moved row's rev (`server/moveRenameKeepsChildren.test.ts:77`, line 117). `server/deletePageKeepsChildren.test.ts:190` throws after the delete within its outer transaction, then checks parent/child presence, trash absence, deleted flags, revs, and version lists at lines 198–206. The previously repaired table/form tag reindex remains in production. |
| F23 | **Fixed** | `connectSpaceToRepo` is removed from `server/storage.ts`, together with `addRemote` and `removeRemote` in `server/git.ts`. The source now proceeds from `hasRemote` to `aheadBehind` at `server/git.ts:524`. A production-source search finds no retained definition or caller for those removed symbols. `server/spacesRepoUrl.test.ts:208` removes only the assertion for the deleted helper; the retained URL checks remain. The previously restored host-hook test remains. |

## Open findings, ranked by severity

### N6. P1: the transaction bypass leaves a timer with a released transaction client

Locations: `server/collab.ts:2455`–`:2459`;
`server/content/roomSaveOwner.ts:105`–`:107`;
`server/content/debouncedWriter.ts:31`–`:39`;
`server/authorization/store.ts:73`, `:83`–`:96`;
`server/db/pool.ts:54`–`:55`, `:83`–`:85`.

Introduced by the direct persistence branch in `b1e8fd4`. A live table edit
emits its update in the caller's authorization context. The listener marks
the room dirty and creates an 800 ms timer. Node timers retain that
AsyncLocalStorage context. The new branch persists directly, but neither
flushes that timer nor consumes its dirty generation.

The outer transaction can then commit or roll back and release its client.
When the timer runs, `transactionClient()` still returns that client.
`withTransaction` consequently skips `BEGIN`/`COMMIT`. Its `afterCommit`
work is added to an already finished transaction's callback array.

Concrete failing input:

1. Open a table with 79 columns and neither form system column. Submit a
   valid paired form. The hard column limit is 80
   (`shared/tables/limits.ts:9`).
2. `ensureSystemColumns` adds the first system column. The room now has 80
   columns. The direct save stages it in transaction A and leaves the dirty
   timer armed.
3. The second `addColumn` rejects column 81 before a SQL error occurs
   (`server/tables/columns.ts:30`). A rolls back and releases its healthy
   client. The failed form must leave the committed table at 79 columns.
4. Let the timer run without another room update. It merges the still-live
   first system column into the rolled-back row and persists 80 columns
   through A's released client, without a new transaction or explicit
   version. The queued mirror work is never called by A again.

The failed form thus changes durable content after rollback. There is also
a lost-write window: with that client idle, its `FOR UPDATE` statement
releases the lock at statement end. A version restore on another client
does not join the room save queue and can commit between that SELECT and
the timer's UPDATE; the timer can overwrite its body and reuse its rev.
If the released connection fails instead, retries retain the
same dead client rather than acquiring a healthy one after recovery.

The new N1 regression waits for successful foreground writes. It does not
check timer context or a failed outer transaction. Transaction ownership
must end with the transaction, including scheduled work.

### N7. P1: a failed first-open read becomes an empty, trusted room

Locations: `server/collab.ts:2125`–`:2132`, `:226`–`:230`,
`:319`–`:330`, `:342`–`:350`;
`server/content/roomSnapshot.ts:69`–`:85`.

The new empty-start path correctly avoids an independent seed. However,
`bindState` catches a failure from the only operation that can populate
that empty room and returns success. `ensureDocSeeded` then marks it seeded
and allows the WebSocket handshake.

Open a new or imported doc whose committed body is nonempty and whose
`ydoc` is NULL. Let the snapshot lookup return NULL. Let Postgres fail
before the initializer's locked SELECT returns a row. The catch logs the
error, but the room stays empty and initialization resolves successfully.
Authorization state can still be served from its loaded cache.

When the client inserts `X` and Postgres recovers, `persistDoc` trusts the
seeded flag. It merges `X` with a NULL committed snapshot and writes a body
containing only `X`. The original committed prose is lost. No seed retry
restores it before that write. Before this fix, a failure at this late
initialization point could leave the earlier body seed in the room; the
new path has removed that seed without making initialization failure fatal
to the opening handshake.

The F3 regression covers successful adoption, not failure before the locked
body read. An opening room must not become trusted after that read fails.

### F2. P1: a repeated disconnect removes the room throughout the existing close's wait

Locations: `server/content/roomSaveOwner.ts:129`–`:139`, `:153`–`:154`;
`node_modules/y-websocket/bin/utils.cjs:223`–`:228`;
`server/contentRoomClose.test.ts:148`–`:153`.

The first close is corrected. A repeated close of the same doc returns the
existing promise at line 131, before scheduling any reinsertion. The
dependency still calls `docs.delete(doc.name)` after every `writeState`
call, including this one.

Failing interleaving:

1. Client A types and disconnects. Its save fails. The first close puts the
   room back and waits two seconds before retrying.
2. Client B reconnects to that same unsaved room, then disconnects before
   the retry. `closeRoom` returns the existing promise. y-websocket deletes
   the map entry again.
3. Client C reconnects during the remaining backoff. The served entry is
   absent, so initialization creates a different room from the old committed
   row. C cannot see A's unsaved text.
4. The original close eventually persists A's room. Ordinary persistence
   does not publish that snapshot into C's different room. C still shows
   the old content even after the commit.

The new test does disconnect B, but it then checks eventual persistence
and map absence. It does not check service continuity after B's disconnect
or reconnect C during the wait. Every dependency deletion needs the same
reinsertion protection, including calls that join an existing close.

### F5. P1: removal of the index row still turns a rejected table write into success

Locations: `server/collab.ts:293`, `:1518`–`:1533`;
`server/storage.ts:1817`–`:1820`, `:4559`–`:4563`;
`server/tables/rows.ts:68`–`:69`.

`persistDoc` still returns true immediately when `storage.getEntry` returns
undefined. This return occurs before structured status handling.

Start an insert-row request on an open table. Let `editTableDoc` read its
valid entry, then let a concurrent delete commit the trash flag and remove
the `pages_index` row. Resume the table request. It mutates the room and
requests its explicit save. The save's second entry lookup now finds no
row, so it returns true without writing any content or version. The queue
resolves and `editTableDoc` returns its in-memory table. `insertRows` can
therefore return the new row to its caller although that row exists only
in a deleted room.

The new deleted-page test calls `markPageDeleted` alone. It leaves the index
row present, so it reaches the corrected `deleted` status. A real delete
also removes that index row. Explicit persistence must reject the early
missing-entry path as well.

### F8. P1: the merged-input fix replaces a valid empty document with the old body

Locations: `server/collab.ts:2226`–`:2237`, `:2336`–`:2347`.

Both new input expressions use `mergedText || committedBody`. An empty
merged Y.Text is a valid state, including a client's deletion of all prose.
It does not mean that the room has no history.

Open a doc containing a link to `a.md`. Clear all of its prose in the live
editor. Before its debounce flush, move `a.md` to another folder. The index
still identifies the cleared doc as a backlink source. The move merges the
locked snapshot with the live deletion, correctly obtaining empty text.
The `||` fallback then selects the old nonempty committed body. The link
transform rewrites that old link and commits the restored prose into both
the row and the room. The user's deletion is undone.

The same fallback exists in the whole-content transform used by tag edits.
The publication-gap paragraph regression is useful, but a nonempty test
cannot distinguish an absent seed from a valid empty merged document.

### N8. P2: the offline-create wait accepts its failed condition

Locations: `server/offlineCreate.test.ts:274`–`:280`, `:293`–`:299`.
Introduced by `2a3d2f8`.

At its deadline, `settled()` returns the current listing even when a `.tmp`
file remains. Its caller receives the same successful result shape as it
receives when the condition holds. This violates the required wait contract.

For a concrete input, leave the accepted editor create's atomic temp file
in the directory and never rename it. The name contains `editor-made`
(`server/storage.ts:383`), so the accepted-create file matcher at line 297
also accepts that temp file. At the deadline the helper returns that list;
the refused replay returns the same list. With a per-test budget long enough
for these waits, the assertions can pass with the atomic write still
unfinished. A shorter outer test timeout can fail the test, but does not
make this helper reject its unmet condition.

The helper must throw at its deadline. The positive create assertion should
also require the final file rather than a substring shared by its temp file.

## Test-wait and changed-test audit

`07fc419` retains the moved board's exact path check and replaces immediate
file access with `pollUntil`. Its deadline throws
(`server/movePageLinks.test.ts:34`–`:40`). If the file never appears, the wait
fails. This change accounts for mirror completion after the content commit.

The hostile-title case moved from `storage.test.ts` to
`storageBoardTitle.test.ts`. Its exact title, header encoding, and unchanged
scene assertions remain at lines 50 and 57–59. Its new disk-title wait reads
the real file at lines 64–66 and throws at line 33 if the title never matches.
The post-scan title assertion remains. The temp-file wait in the same commit
is defective as N8 describes.

The old F2 test, which imitated the dependency in the wrong order, is removed
from `contentWriter.test.ts`; the real WebSocket replacement is in
`contentRoomClose.test.ts`. The removed `addRemote` assertion belongs to the
deleted helper. The other changed assertions add the requested committed
state, metadata, retry-failure, grandchild-version, and rollback checks.
The new pause wrappers in `contentRoomSave` and `moveRebase` retain real row
operations and expose named interleavings; they do not replace persistence
with a successful mock. No new skip, todo, or loosened content-equality
matcher was found in this round's other changed tests. The new WebSocket
and blocked-save cases have explicit 20-second test budgets and rejecting
inner deadline checks.

## Save-owner extraction and binding

The extracted `createRoomSave` retains the dirty-before-await rule, explicit
queue order, and capped retry formula. Its intentional changes add room
identity, include in-flight work when closing, and move close ownership to
the doc. These changes were checked against the old closures in `73c07bf`.
The unresolved lifetime cases are described above; the extraction is not
accepted as behavior-neutral merely because it compiles.

The verify skill names sync commit `b1e8fd4` and now covers
`server/content/roomSaveOwner.ts`. A read-only diff of all 31 covered paths
from that commit to `f49fe3a` was empty, exit 0. The pending-sync guard at
`tla/page-write-order/check.sh:102` still scans only `server/` and `db/`.
This confirms the file binding, not that the model covers the failing
interleavings in this review. The model checker was not run.

No further dropped statement was found in this round's moved save-owner
code. No new wrong-row transfer was identified. This round changes no trash
batch selector or transfer SQL. The earlier split audit remains in
`LAYER1-REVIEW-3.md`; deferred file-membership and mirror findings are not
reopened here.
