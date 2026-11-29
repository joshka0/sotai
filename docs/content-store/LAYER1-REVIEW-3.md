# Content store layer 1: third review

Target: `73c07bf`. Fix code: `b45fbfd`. Verify binding: `7e67da1`.

**11 findings remain open: nine requested findings and two additional
defects.** Of the 14 requested findings, five are fixed, eight are partly
fixed, and one is not fixed. The open findings comprise seven P1 findings
and four P2 findings.

This review also answers the addendum. It compares the `74388dd` split with
`bcfeeaf`, function by function, and checks the `22fc8fa` repair included in
`8b32412`. It then checks the second fix round through `73c07bf`.

## Evidence and limits

All line numbers refer to `73c07bf`, except where another ref is named. The
ground truth remains ADR 0007 and its amendments, protocol rules 1–22, the
failure list and its amendment, and the layer 1 briefs and replies. The
implementer's fix-round reports were checked as claims. The two earlier
review files supply finding identities, not proof that a fix works.

`npm run typecheck` passed, exit 0, on **`73c07bf`**, using `tsrs` for both
projects. No gates, tests, model checker, or containers were run. Named tests
below mean that their assertions were inspected, not executed. Interleavings
below are source-derived counterexamples, not runtime reproductions.

The split audit used the installed `oxc-parser` to compare function ASTs from
`git show bcfeeaf:<path>` and `git show 74388dd:<path>`. Location, comment,
and raw-literal formatting fields were excluded from AST comparisons.
Moved function bodies were also compared as text. The four extracted index
function tails were compared separately with their old callers. No parser,
dependency, or test code was installed or written.

Only this review file was written. Existing `e2e/` artifacts were preserved.
The coordinator's deferred F9, F11, file-membership part of F10, N3, and
original findings 17–19 are excluded from the verdict and count.

## Requested verdicts

| Finding | Verdict | Check and conclusion |
|---|---|---|
| N1 | **Partly fixed** | The two flush waits in rename/move are removed (`server/collab.ts:2595`, `:2695`). `contentWriter.test.ts:282`, “a rename holding a row lock while a save waits still completes,” targets that cycle. Form submission still holds an outer transaction across multiple live table flushes and can form the same wait cycle. See N1 below. |
| N2 | **Fixed** | `server/collab.ts:2161` settles only dirty/explicit work, and `writeState` no longer unconditionally persists a clean registered room. `contentWriter.test.ts:193`, “closing an unedited doc leaves rev and versions unchanged,” compares both before and after. This closes the unedited-close revision regression. In-flight close safety is covered separately by F2. |
| F2 | **Not fixed** | The reinsertion at `server/collab.ts:2198` happens before y-websocket's subsequent `docs.delete`. The new test reverses the dependency's order. The actual last-disconnect path still removes the served room before its save finishes. See F2 below. |
| F3 | **Partly fixed** | `initDocSnapshot` locks and adopts a committed independent snapshot. `firstOpenRace.test.ts:54` covers the closed storage writer. If a live REST writer has already published into the opening room, the new initializer deletes that committed text. See F3 below. |
| F4 | **Fixed** | `server/collab.ts:1986` resets the existing snapshot to an empty scene for a payload-free SVG instead of retaining its old elements. `restoreWholeVersion.test.ts:29`, “a blank force write leaves no live element in the committed snapshot,” checks both the reopened room and stored snapshot. The previous resurrection case is closed. |
| F5 | **Partly fixed** | The explicit queue rejects a failed save and gives successful queued requests separate versioned passes (`server/collab.ts:2125`–`:2146`). `contentWriter.test.ts:246` checks rejection and later retry. A structured request can still return success during room binding before the save owner exists. Non-committed write statuses are also still collapsed into success. See F5 below. |
| F8 | **Partly fixed** | `movePage` now passes a transform into `editDocBodyWith` (`server/collab.ts:2698`). `moveRebase.test.ts:23` checks a closed-page PUT ordered before the rebase. The helper still derives from an unmerged live room when one exists. See F8 below. |
| F10, wrong batch only | **Fixed** | `server/content/pageContent.ts:371` selects deleted source rows by old slug **and this trash item's prefix**, with `FOR UPDATE` inside the transaction; `trash/service.ts:503` passes that item path. `spaceRestoreBatch.test.ts:25`, “a separately trashed page with the same path survives the space restore,” checks the separate source row/body and trash record. The old slug-only transfer is gone. File membership is deferred and is not reviewed again here. |
| F15 | **Partly fixed** | Base restore is unconditional and versioned; doc/board/form/table restores rebuild the index; table restore now commits the historical whole body. `restoreWholeVersion.test.ts:49`, `:66`, and `:103` check base rev/version, historical table properties/icon/order, and board title/icon. Table snapshot replacement still omits `meta.rowIds`, so a later live flush can change the restored format. See F15 below. |
| F20 | **Fixed** | `collabBoardsRestore.test.ts:60`–`:72` decodes the committed row before and after the later flush and checks the expected live element ids, as well as room ids and row/version agreement. A room-only restore with the extra element still in the row now fails. This closes the specific missing committed-scene check from review 2. |
| F21 | **Partly fixed** | `contentSafety.test.ts:178` waits 1200 ms instead of 200 ms. A first attempt will normally occur before the constraint is removed. The test still does not observe a failed attempt, so a delayed first attempt can make it pass without retry. See F21 below. |
| F22 | **Partly fixed** | The sidecar and canvas tests now compare pre/post revs and counts. The child/grandchild tests now check both content paths and revs. `22fc8fa` restores the table/form property reindex at `storage.ts:3167`. The grandchild explicit version and the removed rollback check remain unproved. See F22 below. |
| F23 | **Partly fixed** | `gitHostHooks.test.ts:36` restores the failing-global-hook input and checks a successful `commitAll`. `connectSpaceToRepo` still exists with no production caller and no replacement for its deleted test. That item was not in the coordinator's defer list. See F23 below. |
| F24 | **Fixed** | `.claude/skills/verify-page-write-order/SKILL.md:209` binds `b45fbfd`; lines 216–225 cover the extracted snapshot, restore, debounce, offline decode, normalization, storage helpers, conflict marker, retry, and Yjs engine. A read-only covered-path diff from `b45fbfd` to `73c07bf` was empty, exit 0. `check.sh:102` still limits the pending guard to `server/` and `db/`. This verifies the binding/coverage correction, not semantic equivalence between the model and code. |

## Open P1 findings

### N1. A form submission can still wait for a flush that needs its row lock

Locations: `server/forms/routes.ts:49`–`:71`;
`server/forms/submission.ts:119`–`:125`, `:199`–`:207`;
`server/tables/columns.ts:37`; `server/collab.ts:2150`–`:2152`,
`:2502`–`:2508`; `server/db/pool.ts:83`–`:90`.

Removing the two structural flush calls fixes the reported rename/move
cycle. It does not remove the same cycle from the other outer transaction
that performs multiple live table writes.

Failing interleaving:

1. Open a table whose paired form has not yet installed its two system
   columns. Submit the form. The submit route starts an authorization
   transaction A.
2. The first `ensureSystemColumns` write runs the live table save in A's
   context. It stages a content update and holds the table row lock until
   the outer form transaction commits.
3. An independent table request B now starts a save in its own context.
   Its `inFlight` save waits for A's table row lock.
4. The form adds its next system column, or appends its submission row.
   Its `flushDocExplicit` joins B's `inFlight` promise.

A awaits B; B awaits A's COMMIT. The form request, B, and the authorization
tail can remain blocked. The new rename regression has no form submission
and does not cover this path. The save owner must account for transaction
ownership; removing waits from two callers does not establish that property.

### F2. Room reinsertion uses the reverse of the dependency's close order

Locations: `server/collab.ts:2190`–`:2223`;
`node_modules/y-websocket/bin/utils.cjs:223`–`:228`;
`server/contentWriter.test.ts:227`–`:230`.

The dependency performs these steps:

1. Call `persistence.writeState(doc.name, doc)`.
2. Attach a completion handler that destroys the doc.
3. Delete `docs[doc.name]` immediately.

The new `docs.set` executes synchronously inside step 1, before the first
await. Step 3 therefore deletes it again. The test instead deletes the map
entry **before** calling `writeState`, so it tests a different lifecycle.

Type X, fail the final save, and close the last client through the real
dependency. The served map still loses the old room. A reconnect can open
a different document; a REST replace can miss X and the old retry can later
merge it back. The close coordinator also deletes `roomSaves` and `writers`
by page id without checking document identity (`:2218`–`:2219`). If a new
room registered while the old close was pending, the old close can remove
the new room's save registrations.

There is a second pending-save gap. `runSave` clears `dirty` before it awaits
persistence (`:2127`), but `room.settle`/`hasPending` ignore `inFlight`
(`:2161`–`:2165`). Close while a debounce save is in flight. The close can
see no pending work, unregister the owner, and resolve. If that save then
fails, `scheduleRetry` sees no served room and schedules nothing. The
unchanged-rev test for N2 does not cover this dirty-close case.

### F3. Snapshot adoption can tombstone a live REST commit

Locations: `server/content/roomSnapshot.ts:77`–`:80`;
`server/collab.ts:228`–`:236`, `:2081`–`:2091`, `:2321`–`:2357`.

The initializer assumes that the opening room contains only its independent
seed. Websocket clients do wait for binding, but REST does not: the room is
already in `docs` while `bindState` runs.

Create a doc with no snapshot. Start its first open, seed A, and pause
before `initDocSnapshot` takes the row lock. Send a live REST PUT of B.
`editDocBody` finds the opening room, merges it, commits B, and publishes
the committed B update into that same room. Resume the initializer. It sees
`row.ydoc`, deletes **all current room text, including B**, and reapplies the
same stored update. Yjs does not revive text whose operations were just
tombstoned. The room is empty while the row still says B. After binding is
marked complete, a later edit/flush can persist the deletion of B.

`firstOpenRace.test.ts:69` never installs the opening doc in the dependency's
map and calls `storage.writeDocBody` directly at line 74. It checks the
independent-history branch but cannot exercise a live PUT that has already
updated the opening doc. Adopting a snapshot must distinguish independent
seed operations from operations already shared with that snapshot.

### F5. An opening structured room can acknowledge a write with no save owner

Locations: `server/collab.ts:1168`–`:1178`, `:1504`–`:1513`,
`:2159`–`:2171`, `:2502`–`:2508`;
`server/tables/routes.ts:175`–`:182`.

The new failure queue works after the room has finished binding. During
binding, `isLiveTable` can become true before `roomSaves` and the update
listener have been installed.

Failing interleaving:

1. Start opening a new table. `bindTableState` sets its seeded marker, then
   captures the initial snapshot and awaits its storage.
2. Before `bindState` registers the save owner, POST a row to that table.
   The route sees a live seeded table and patches it.
3. `flushDocExplicit` finds no `roomSaves` entry and returns successfully.
   The route returns 201 and a row id.
4. The earlier snapshot finishes storing. The update listener is then
   registered with `dirty = false`. It did not observe the API patch.

Neither the body nor the captured snapshot includes the new row. Closing
and reopening can lose the acknowledged row. The failure test binds a room
fully before it makes the request, so it cannot detect this case.

There is also no commit-result check in `persistTableDoc`/`persistBoardDoc`.
They discard the result of `writePageContent`; `persistDoc` returns true
after they return (`:292`–`:305`). A delete that wins the row lock can produce
`status: deleted`, yet the explicit queue resolves the request. A table row
insert can still return 201 with no content commit or version. A successful
explicit request must mean a committed write, not merely absence of an
exception or save owner.

### F8. The locked transform still reads stale live text before merging

Locations: `server/collab.ts:2280`–`:2296`, `:2698`–`:2700`;
`server/moveRebase.test.ts:34`–`:44`.

The helper now gets the row lock, but chooses `current` from the live room
and calls the transform **before** it merges that room with `row.ydoc`.

Let PUT P commit a new paragraph in live page B. Before P's post-COMMIT room
publication runs, let a waiting move acquire B's released row lock. The
move's callback has the new committed row but still reads the old live
text. It rebases that old text, merges the new snapshot, deletes the merged
text, and replaces it with its stale rebase. The new paragraph is lost.
Different connections can deliver the waiting lock result before the PUT's
COMMIT continuation publishes to the room; the row lock does not order
those application callbacks.

The new test orders a closed storage writer against a closed rebase. It
does not have a live room or a commit/publication gap. The transformation
must use the merged locked state, including current live edits, instead of
letting the live room stand in for that state.

### F15. Table restore omits the historical row-id mode from the snapshot

Locations: `server/content/restoreRoom.ts:126`–`:139`;
`server/collab.ts:1412`–`:1435`, `:650`–`:655`, `:1129`;
`shared/tables/codec.ts:206`–`:216`, `:320`–`:324`.

Whole body, properties, and presentation fields now restore in the tested
sequential cases. `applyTableReplace` still replaces columns, views, rows,
head, and tail without applying the target's `meta.rowIds`.

Save a table version with `options.rowIds: none`. Later use
`options.rowIds: column`, and open that version in a live room. Restore the
earlier version. The row initially contains the exact historical text, but
the snapshot and live room still have `rowIds = column`. The restore's room
publication marks it dirty. Its next flush serializes `column` mode and adds
the id column back. The restored whole version does not hold, and the
snapshot did not describe the body written in the restore transaction.

The codec explicitly accepts both modes. The new whole-table regression
uses `rowIds: column` for both versions, so it misses this metadata change.

### N4. Additional: valid ids in different table collections suppress all saves

Locations: `server/collab.ts:1107`–`:1124`;
`server/storage.ts:2388`–`:2392`; `shared/contracts.ts:1973`.
Introduced in `74388dd`.

The duplicate detector puts row ids, column ids, and view ids into **one**
set. Those are separate id namespaces. A column named **All** can have
`id: all`, while the default view also has `id: all`.

Create that valid table, open it, and edit a cell or insert a row. The merged
table has no duplicate within any collection, but the combined set has two
`all` values. The code sets `doc = undefined`, returns `skip`, and the save
owner treats the pass as successful. The committed body stays old, the
dirty flag is cleared, and ordinary typing is not retried. The explicit API
can also acknowledge the unsaved change through the status issue in F5.

This is a new guard, not a moved helper. It is intended to detect independent
duplicate CRDT array items, but also rejects normal schema/view names.
Check duplicates within each collection. F5 and N4 are distinct: F5 is a
false commit acknowledgement; N4 prevents ordinary collab saves even when
there is no explicit request or deletion.

## Open P2 findings

### N5. Additional: base restore erases metadata that is not in the base body

Locations: `server/content/derivedWrites.ts:193`–`:198`, `:54`–`:68`,
`:123`–`:124`; `server/routes.ts:675`–`:678`;
`server/storage.ts:3374`–`:3387`. Introduced by `b45fbfd`.

Base icon and order live only in `pages_index`, as the metadata route and
the setters specify. They are not fields that a `.base` version can restore.
The new base restore calls the general reindex helper. Its base branch
supplies neither field to `stamp`, which writes both as NULL.

Give a base an icon and an explicit order. Restore its current, unchanged
content version. The new rev and version are correctly inserted, but the
base loses its icon and returns to default ordering. The body has no data
from which those fields could be reconstructed. The new base regression
checks only body/rev/version, so this visible regression passes it.

### F21. A longer wait still does not prove that the failure happened

Locations: `server/contentSafety.test.ts:168`–`:184`;
`server/collab.ts:147`, `:2128`.

The normal 800 ms debounce now fits inside the test's 1200 ms wait. There
is still no assertion or barrier that observes a failed UPDATE before
dropping the constraint.

Counterexample to the test's claimed guarantee: delay the initial save's
asynchronous entry lookup until after the test removes the constraint,
while the test's read queries use another connection and finish normally.
At 1200 ms the row is still old and the room is still loaded, so both
assertions pass. After the lookup resumes, the first UPDATE succeeds and
the final body/snapshot checks pass. This execution also passes if retry
scheduling is disabled. The test therefore still cannot distinguish a
retry from a delayed first save.

The fix improves ordinary timing, but does not meet review 2's requested
check: observe a failed attempt before removing the failure condition.
The CRLF snapshot check remains restored and is not reopened.

### F22. Grandchild versions and rollback are still absent from the replacement assertions

Locations: `server/moveRenameKeepsChildren.test.ts:71`–`:76`,
`:110`–`:115`; `server/deletePageKeepsChildren.test.ts:150`–`:166`;
`server/storage.ts:3167`–`:3173`.

The added before/after checks fix the sidecar and canvas version gaps. The
grandchild path/rev checks also improve both subtree cases. They do not
assert a grandchild `page_versions` row.

Change a subtree implementation so the grandchild path and rev advance,
but its explicit version insert is omitted. The child version checks still
pass, and both new grandchild checks pass. The lost guarantee was an
explicit version for **every** subtree row. The old rollback fault
injection in `deletePageKeepsChildren` also still has no replacement: a
failure after the parent change that leaves a partial subtree is not
exercised by the success-only assertions.

The reindex claim is now true at this target. `22fc8fa` parses
`result.row.body`, extracts the table/form's own properties, and calls
`reindexSavedPage` before returning. `tagLifecycle` no longer supplies its
own repair step. That part of F22 is fixed. The new light-footprint polling
retains the exact expected body matcher; it waits for the asynchronous
mirror rather than weakening content equality. No new skip or todo was
found in this round.

### F23. A deleted test still has its dead production owner

Locations: deleted `server/connectGit.test.ts`;
retained `server/storage.ts:2941` (`connectSpaceToRepo`).

Host-hook isolation has a real replacement again. A target-ref search for
`connectSpaceToRepo` finds its production definition and a comment in
`gitNativeRetained.test.ts`, but no production caller or moved test. Thus
the explicit deletion check still fails: the test file is gone and its
owner remains. Its empty-remote connection input still reaches the retained
Git connection implementation if it is called; no replacement test covers
that retained contract.

This is a retained-module/test-ownership finding, not a newly demonstrated
live HTTP endpoint failure. The implementer's report defers the function,
but the coordinator's defer list for this review does not include F23.

## Function-by-function audit of the split

The split was not a behavior-neutral commit. The tables below separate
unchanged moved bodies from semantic changes and removals. “Same” means
comparison with `bcfeeaf`, not a passing runtime test. Helper imports and
call sites were checked as well as the bodies. No further missing statement
was found in the mechanically moved bodies listed below.

### Moved functions and constants

| Destination in `74388dd` | Function or value | Comparison with `bcfeeaf` |
|---|---|---|
| `content/backups.ts` | `backupRoomText` | Same body from `collab.ts`; same DB query and error policy. |
| `content/backups.ts` | `pruneTextBackups` | Same body and retention interval. |
| `content/connectionFailure.ts` | `isConnectionFailure` | Same body from `storage.ts`; same SQLSTATE/network codes. |
| `content/debouncedWriter.ts` | `createDebouncedWriter` | Same body; `schedule`, `flush`, `settle`, and `cancel` retain their old semantics. The new save-owner wrapper, not this move, changes serialization. |
| `content/naming.ts` | `sanitizeFilenameStem` | Same body. |
| `content/naming.ts` | `sanitizeAssetFilename` | Same body. |
| `content/naming.ts` | `normalizeFileStem` | Same body; moved imports retain the same forbidden-pattern and byte-limit values. |
| `content/naming.ts` | `baseFileStem` | Same body. |
| `content/naming.ts` | `copyStemFor` | Same body; `relPathStem` still comes from storage. |
| `content/offlineCreate.ts` | `decodeClientState` | Same body and base64/incomplete-update rejection. It still returns the client's original snapshot. Its resource caller now places that snapshot in the create transaction. |
| `content/orphanTemp.ts` | `removeOrphanTempFile`, `ORPHAN_TEMP_AGE_MS` | Same body and 60,000 ms value. |
| `content/pathGuards.ts` | `isSameFile` | Same storage body and inode/device comparison. |
| `content/pathGuards.ts` | `isDirectory` | Same **storage** body. A separate same-named helper remains in trash service; it was not used as the comparison source. |
| `content/pathGuards.ts` | `guardNoSelfNesting` | Same body. |
| `content/roomText.ts` | `normalizeEol` | Same body. |
| `content/roomText.ts` | `stripCarriageReturns` | Same body, including reverse character deletion and lone-CR replacement. |
| `content/yjsEngine.ts` | `yEngineFor`, `YCjs` | Same function body and CJS constructor selection; `createRequire` now resolves from a sibling directory to the same installed Yjs package. |
| `content/gitConflictMarker.ts` | `GIT_CONFLICT_MARKER_RE` | Same marker pattern. |
| `content/retryPolicy.ts` | `setPersistRetryBaseMsForTests` | Same assignment; moved module state is shared by its updated imports. |
| `content/retryPolicy.ts` | `persistRetryDelay`, retry constants | Extracts the old inline `min(base * 2 ** (failures - 1), 60000)` calculation; base remains 2000 ms. |
| `content/roomSnapshot.ts` | `loadSnapshot` | Same body. |
| `content/roomSnapshot.ts` | `storeSnapshot` | Same body; the changed callee is listed separately below. |
| `content/assetFiles.ts` | `pathExists` | Same access/catch behavior as storage's helper. |
| `content/assetFiles.ts` | `saveAssetIntoRepo` | Same body after `storage.spaceExists`/`storage.getSpaceDir` qualification. Same name allocation, file recording, and URL. |
| `content/assetFiles.ts` | `setSpaceAssetMode` | Same SQL, missing-space check, and return behavior. |
| `confluenceImportHelpers.ts` | `relLink` | Same body. |
| `confluenceImportHelpers.ts` | `sanitizeFilenameTail` | Same body. |
| `confluenceImportHelpers.ts` | `guessImageMime` | Same body and MIME map. |
| `trash/restoreSupport.ts` | `restoredPathMapper` | Same body and child-prefix mapping. |
| `trash/restoreSupport.ts` | `restoreSidecars` | Same body; retains the old best-effort write and existing-sidecar check. |
| `routesAssets.ts` | Asset-mode route handler | Same handler after direct helper import. Same demo restriction, admin role, write scope, validation, audit, and response. |
| `routesAssets.ts` | Asset-upload route handler | Same handler after direct helper import. Same editor role, write scope, multipart checks, mode dispatch, and 201 response. It stays in the same Fastify scope. |

### Index extraction and changed storage functions

| Function in `74388dd` | Audit result |
|---|---|
| `indexDocFile` / `indexDocText` | The file wrapper retains the old read/error prefix. The extracted text function is AST-identical to the old remaining statement sequence. |
| `indexBoardFile` / `indexBoardText` | Same read wrapper and identical extracted tail, including the old missing-header id write. |
| `indexTableFile` / `indexTableText` | Same read wrapper and identical extracted tail, including frontmatter/property extraction. |
| `indexFormFile` / `indexFormText` | Same read wrapper and identical extracted tail. |
| `indexWrittenPages` → `indexNewTextPages` | Semantic replacement: input text seeds replace file reads, metadata queuing is rebuilt, and content/version insertion is added. This is not a pure extraction. The coordinator deferred its canvas and file-membership findings. No additional finding is counted here. |
| `rewriteCanvasFile` | Moves the transform into the locked callback. Same subsequent parse/index path. The kind's remaining work is deferred. |
| `createPage` | Builds seeds for each text kind; generated body no longer has to be read back from a successfully written file. Offline doc/board snapshot is supplied with the seed. File writes become best effort. This is a semantic fix. |
| `writeBoardSvg` | Adds a locked replacement snapshot. F4's undefined-snapshot behavior is changed again and fixed in `b45fbfd`. |
| `writeTableDoc` | Adds `tableSnapshotFor` under the content lock. Whole-body comparison/version policy is retained. Snapshot meta replacement is incomplete as described under F15. |
| `createFormFromTable` | Replaces file-write/scan with generated text indexing; mirror writes become best effort. The paired table reference and derived fields are retained. |
| `rewritePageFileId` / `rewritePageText` | Separates raw read/write from text transformation. The new read catches failure and returns instead of propagating it. Doc/table/form/board id/order transforms were compared; copied body construction now uses source-row text. This is a behavior change, not a pure move. Remaining copy/file-membership scope is deferred. |
| `copySubtreeAssigningFreshIds` | Builds source-row seeds after walking copied files; retains file enumeration/copy. This is the deferred subtree-copy path. |
| `copyPage` | Uses source-row text and direct seeds for text copies; mirror root writes become best effort. Directory discovery and the final scan remain. Deferred items are not counted again. |
| `deleteSpace` | Adds per-row delete fencing and explicit versions before directory cleanup. The current wrong-batch restore selector is fixed. |
| `rewriteTableFormFrontmatter` | Its body in `74388dd` is the same as `bcfeeaf`; the promised production reindex was absent. `22fc8fa` adds it back at the current target. This is why matching the baseline alone does not prove the promised fix survived the split. |

The index helper bodies were checked separately from their callers. This
distinguishes a missing statement during extraction from a changed caller
that no longer performs the old step.

### Changed collaboration functions

| Function in `74388dd` | Audit result and current disposition |
|---|---|
| `storeClientSnapshot` | Adds row lock/deleted check and snapshot merge. It is a semantic change. `b45fbfd` adds `initDocSnapshot`; F3 identifies its remaining adoption defect. |
| `persistDoc` | Structured exceptions now return false. Doc persistence still merges the locked snapshot. Its boolean does not distinguish a committed structured write from `skip`/`deleted`; F5. |
| `tableWriteRefusal` | Explicit saves bypass the two shrink/blank refusal branches; structural/id checks remain. This is intentional policy change, not movement. |
| `persistTableDoc` | Moves materialization into the locked snapshot merge and adds explicit versions. It also adds the cross-collection duplicate detector in N4. |
| `tableSnapshotFor` | New snapshot builder. It applies the full-table replacement to existing history; target metadata is not all applied. See F15. |
| `applyTableReplace` | New deletion/replacement wrapper around keyed patches. Row/column/view/prose replacement is explicit. `meta.rowIds` is omitted; F15. |
| `replaceTableInRoom` | New synchronous explicit-flush call after replacing the live room. Its helper has the F5 startup/status gaps. The generic version route now uses `restoreTableBody` instead. |
| `editTableDoc` | Adds the explicit flush await. It mutates the room before the save. The complete bound-room failure test is useful; startup remains F5. |
| `withSceneIds` | New fallback ids for externally authored elements without ids. This is a normalization behavior change, not a moved function. |
| `jsonSafe` | New JSON normalization strips object properties with undefined values and converts array holes/undefined values to JSON nulls. This is a behavior change. |
| `seedBoardYDoc` | Adds `jsonSafe` for elements, app state, and files. Root selection and iteration order stay the same. |
| `reconcileBoardYDoc` | Adds `jsonSafe`; existing per-element version/nonce decisions remain. |
| `applyAgentBoardScene` | Adds app-state JSON normalization; element replacement/tombstoning logic otherwise remains. |
| `resetBoardYDoc` | Adds JSON normalization; the existing higher-version replacement and missing-element tombstones remain. |
| `bindBoardState` | Adds `withSceneIds` to decoded payloads. It still reads board bodies through the Postgres-backed storage reader. |
| `persistBoardDoc` | Materializes after merging into the locked snapshot; adds explicit-version handling. It discards non-committed statuses; F5. |
| `boardSnapshotForSvg` | New closed-writer snapshot builder. `b45fbfd` fixes its payload-free branch; F4 is closed. |
| `editBoardScene` | Replaces ordinary flush with an explicit flush. Its pre-commit room mutation remains; save-owner startup/status concerns are F5. |
| `bindState` | Replaces save-owner dirty/retry behavior and adds serialization/explicit requests. `b45fbfd` adds a request queue and room-save registry. N1, F2, F3, F5 remain. |
| `writeState` | Changes close persistence and registration lifetime. It is not a pure extraction. `b45fbfd` fixes clean-close extra writes but still has F2. |
| `editDocBodyWith` | New locked-transform helper with post-commit publication. It transforms live text before merging the locked snapshot; F8. |
| `editDocBody` | Defers live publication to the outer transaction's `afterCommit`. The original structural publication fix is retained. It still exposes the opening-room path used in F3. |
| `restoreDocBody` | New whole-body version helper. Moved again to `restoreRoom.ts` in round 2, with index rebuild added. The public version route rereads metadata after it. |
| `editDocContentWith` | New combined frontmatter/body transform used by tag rename. It also prefers live text before merging; same class as F8. |
| `restoreBoardBody` | New whole-body/reset helper. Moved again to `restoreRoom.ts`, with index rebuild added. Blank-version handling remains. |
| `flushDocExplicit` | New explicit-save API. Round 2 queues callers and rejects failed passes. It still returns successfully when no owner exists; F5. |
| `rewriteLinksAfterMove` | Moves from a precomputed body to `editDocBodyWith`. Round 2 removes its nested flush, fixing the original rename cycle. F8's merged-input issue remains. |

`boardLiveElementCountOnDisk` was removed because the board guard now reads
the locked body. `settleRoomsForSync`, `liveRoomIds`, and
`reconcileLiveRoomAfterMerge` were removed with the obsolete sync callers;
they were removals, not lost moved functions. The moved constants and
exported root helpers were checked with their new imports. No new eager
call across the storage/collab module cycle was found in the moved helpers.

### Other changed callers, tests, and later extractions

| Function or group | Audit result |
|---|---|
| `registerRoutes` | The two asset handlers move intact to `registerAssetRoutes`; unrelated route registration is retained. |
| `runWhiteboardImportJob` | Re-import calls the whole-board writer; new bodies use direct seeds in the admission transaction. Round 2 only changes the import to `restoreRoom.ts`. |
| `runImportJob` | Same shift for existing/new doc bodies; attachment/link conversion is retained. Round 2 moves `safeDecodeUriComponent` without changing its body. |
| `restorePageItem` | Adds folder unfencing after scan. Sidecar/path helpers move intact. File membership is deferred. |
| `restoreSpaceItem` | Adds unfencing after scan; round 2 now supplies the exact trash-item prefix. Wrong-batch F10 is closed. |
| `reindexTextPageFromRow` | New derived-index implementation, not an extracted baseline function. Round 2 uses it for every version-restore kind. Its base defaults cause N5. |
| `updateTableDoc` | New callback-based locked patch writer. It retains title/plain-text index updates; its snapshot builder is reviewed above. |
| `restoreFormWhole` / `patchFormIndex` | New whole-form writer in round 1, with a copied title/text index patch. Round 2 deletes the partial patch and calls the general row reindexer. |
| `storageHelpers.ts` in `22fc8fa` | `posixParent`, `isUniqueViolation`, and `countTrashChildren` retain their old function bodies. The query helper import is unchanged in meaning. |
| `restoreRoom.ts` in `b45fbfd` | Doc and board restore bodies retain merge/reset and after-commit publication while adding index rebuild. `restoreTableBody` and `restoreBaseWhole` are new behavior, reviewed under F15/N5. |
| `cleanupEmptyTrashDirs` in `b45fbfd` | Same function body after moving from trash service to `restoreSupport.ts`; same root boundary and rmdir stop rule. |
| Board fixture extraction | `makeElement`, `makeScene`, and `fixtureScene` move to `collabBoardsFixture.ts` with identical bodies. |
| Table restore test extraction | `row`, `fixtureDoc`, and `rowById` have identical bodies in `collabTablesRestore.test.ts`. `makeRestoreTable` and `cleanup` are new helpers. The old four restore cases move and gain assertions; inserted-row and added-view cases are new. |
| Board restore test | The case in `collabBoardsRestore.test.ts` is new in `74388dd`, not a moved old board restore case. Round 2 adds the missing committed-row scene checks. |
| Foreign-frontmatter test extraction | Moves to `storageFrontmatter.test.ts`, with exact parsed title/tags/id checks retained. |

In the four large production files, the AST comparison also found unchanged
bodies for 79 collaboration functions, 151 storage functions, 95 Confluence
functions, and 25 trash-service functions. Changed and removed functions are
listed above rather than hidden in those totals. These counts describe
source comparison, not test coverage.

## Result

The batch selector, blank-board snapshot, clean close, committed-board
assertions, and sync-file coverage have the requested corrections. The
remaining failures involve real save ownership and CRDT state, not the
coordinator's deferred file work. Typecheck passes, but the source still
permits deadlock, loss of acknowledged content, and mismatched restored
state. No additional wrong-batch transfer was identified after the selector
was restricted to the current space trash item.
