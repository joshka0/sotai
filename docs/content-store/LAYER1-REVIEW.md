# Content store layer 1 review

What this change does: Text page bodies and versions move into Postgres. Files become an asynchronous mirror. Git sync and Git history routes are removed.

**Verdict: Do not ship `bcfeeaf`. There are 24 findings.**

Reviewed `cb2f852..bcfeeaf` on `feat/content-store`. Line numbers refer to `bcfeeaf`, except where a deleted file explicitly names `cb2f852`. P1 means a correctness or data-loss defect that blocks this layer. P2 means a verification or contract gap that also needs correction before acceptance.

This is a source review. The interleavings below follow the code; I did not execute them. `npm run typecheck` passed with exit 0, using `tsrs` for both projects. No tests, gates, containers, or browser sessions were started. The existing dirty files under `e2e/` were left untouched. The implementation report's runtime claims were not adopted as evidence.

The contracts read first were ADR 0007 and its amendment, protocol rules 1–22, the committed failure list and its amendment, all matching layer 1 briefs/replies, and the implementation report. Rules 9–11 and 20 remain binding for this review. The latest replies require copy/create-form writers to move, restore-based RECONCILE tests, and row/version assertions in place of Git assertions. An implementation report cannot waive those requirements.

## Must fix: P1

### 1. An edit during a flush can lose its pending save

Location: `server/collab.ts:2240–2243`, `2255–2257`.

The writer clears `dirty` after `await persistDoc`. While that promise waits for the UPDATE or COMMIT, a client can type another character. The update handler sets `dirty = true` and schedules a second flush. The first flush then clears that flag. The second flush sees a clean room and writes nothing. If typing stops, the new character stays only in memory; even the close flush can skip it. This breaks rules 2 and 14.

Fix: Consume the dirty generation before the awaited save and preserve updates that arrive during it. Serialize overlapping saves and merge the state under the row lock.

### 2. Closing the last client discards a failed save

Location: `server/collab.ts:2279–2289`, `2247–2250`. Dependency: `node_modules/y-websocket/bin/utils.cjs:223–228`.

During a Postgres outage, let a client type and then close its last connection. `y-websocket` calls `writeState` and immediately removes the room from `docs`. The failed flush sees `isOpenRoom` as false, so it does not retry. `writeState` still resolves and deletes its writer; the dependency destroys the document. Postgres recovery cannot recover this text. Removing the attempt limit did not implement the required room lifetime.

Fix: Retain the document and its save owner until persistence succeeds or deletion is committed. Integrate that lifetime with the dependency's eviction path.

### 3. Initial snapshot writes can overwrite a newer committed snapshot

Location: `server/collab.ts:495–496`; callers at `1408`, `1993`, `2103`, and `2223`.

`storeClientSnapshot` performs an unconditional snapshot-only UPDATE. For a newly created doc with no snapshot, opening a room can read body A, then pause before this UPDATE. A non-live PUT commits body B and snapshot B. The opener then stores snapshot A without changing body B or its rev. A later room save can bring A back. The UPDATE also has no deleted-page check. Rules 1–4 require the body and snapshot transition to share one locked write.

Fix: Initialize or merge a snapshot from the locked content row. Keep offline creation's snapshot in its create transaction. Do not use an unconditional snapshot-only write for a room that can race another writer.

### 4. Structured writes do not keep the locked body and snapshot in step

Location: `server/storage.ts:3438–3439`, `3500–3503`; `server/collab.ts:1359–1366`, `2106–2116`, `1805–1814`.

Non-live board/table writes keep the old `ydoc`. Structured flushes capture the room's serialized body and snapshot before acquiring the lock, then overwrite the locked snapshot without merging it. For example, save a board element at version 3, close the room, and restore its version-1 scene. The row gets the old SVG but retains the version-3 snapshot. On reopen, `reconcileBoardYDoc` rejects the older element, so the room shows version 3 again. A later flush overwrites the restored body. Overlapping structured saves can also commit an earlier captured snapshot after a newer one.

Fix: Apply structured patches/replaces to the locked snapshot and serialize that result. A full replace must retain CRDT history while removing the items it replaces. Use the same transition for live and closed rooms.

### 5. Live structured API writes lack synchronous explicit versions

Location: `server/tables/core.ts:48–49`, `150–180`; `server/collab.ts:1668–1688`, `1366`, `2116`, `2163–2175`; `server/content/restoreVersion.ts:26`, `39–41`.

A table REST/MCP patch changes the room and returns without awaiting persistence. A changed live-table restore does the same. Its fallback compares the still-old row with the target version and usually does nothing. The eventual structured flush omits `version: true`. Live board writes do await `flushDoc`, but that flush also omits the explicit version. Thus a successful API response can precede a table commit, and neither kind reliably gets the version in that commit. Killing the process immediately after a table response loses the acknowledged change. Rules 6 and 13 and V1 fail.

Fix: Give explicit structured operations a synchronous, locked content commit with an explicit version. Keep ordinary collab flushes on the quiet-timer policy.

### 6. A structured persistence error is reported as success

Location: `server/collab.ts:340–357`.

Both the table and board branches catch persistence errors and then return `true`. If the entry lookup succeeds but Postgres disconnects during the content transaction, the writer clears `dirty` and schedules no retry. A live-board API write can also return success after this failed flush. The room's update is lost on unload unless another edit happens. Rule 14 requires retries until commit.

Fix: Return failure or propagate the error to the save owner. An API caller must observe whether its required transaction committed.

### 7. A structural transaction can publish a room edit before COMMIT

Location: `server/collab.ts:2429–2445`; `server/content/pageContent.ts:139–142`; `server/authorization/resources.ts:266–273`.

`writePageContent` reuses an outer authorization transaction. Its `committed` result then means the UPDATE is staged, while its mirror correctly waits for `afterCommit`. `editDocBody` applies the snapshot to the live room immediately. Rename A while live page B links to A: B can broadcast the rewritten link before the outer transaction commits. If later work or COMMIT fails, the database and move roll back, but B's room retains the new link and its next flush can commit it. Rule 13 requires room publication after commit.

Fix: Register live-room publication with the actual transaction's after-commit work. Do not label an inner staged write as durable to its caller.

### 8. Derived writes still read their inputs before the row lock

Location: `server/tables/core.ts:51–53`; `server/collab.ts:2607–2614`; `server/storage.ts:1109–1115`; `server/tags/rename.ts:175–194`.

Moving reads to Postgres is insufficient when a patch reads before the transaction. Two closed-table cell patches can both read the same table, change different cells, and then serialize their writes under the row lock; the second whole-table write erases the first cell change. A relink can likewise read B, wait while a PUT commits new text to B, then replace B with its stale rewritten body. Canvas and tag transforms have the same read/compute/write shape. Rules 1 and 5 require deriving the change from the locked row, including current room state where applicable.

Fix: Pass the transformation into the locked writer. Apply each table patch to that locked state rather than a precomputed whole document.

### 9. Folder and cross-space moves bypass content rows

Location: `server/authorization/resources.ts:171–179`, `206–218`.

Only a same-space page move uses the content store. Moving a folder, or moving a page into another space, still renames files/directories and updates nodes and `pages_index` without moving the existing `page_content` rows, incrementing their revs, or inserting their versions. Move `notes/a.md` with its folder to `archive/notes`: its next body write mirrors to the old `notes/a.md` because that remains the content row's path. A cross-space move similarly retains the old space in the authoritative row. The scan imports missing rows only, so it cannot repair these existing rows. Rules 12, 15 and 16 fail.

Fix: Map and lock every text row in these operations inside the authorization transaction. Let the mirror relocate each text file.

### 10. Folder and space deletion do not fence their text rows

Location: `server/trash/folders.ts:16–22`; `server/storage.ts:4698–4708`; caller `server/authorization/resources.ts:121–134`.

Deleting a folder renames its directory and scans; deleting a space renames its repository and deletes the space row. Neither marks the contained content rows deleted, bumps their revs, or records their explicit versions. `page_content` deliberately has no cascading FK to the index. A queued mirror write can recreate a deleted folder or space at its live location; startup also mirrors these still-live rows. Typed state and trash restoration then disagree about which content was deleted. Rules 4, 9, 15, 16 and 18 fail.

Fix: Fence every contained text row within the structural transaction before post-commit cleanup. Restore those authoritative rows rather than old directory copies.

### 11. Copy and creation still depend on writable, current mirror files

Location: `server/storage.ts:2362–2499`, `3703–3727`, `3996–4016`, `4085–4123`, `4144`.

Creation and create-form-from-table write files before seeding rows. Copy/duplicate read source files, copy a subtree on disk, rewrite its ids there, then scan it into Postgres. Commit a child update while the mirror is blocked, then copy its parent: the copied child contains the old file body. Poison a table/board mirror and duplicate it: the poisoned body becomes a new authoritative row. Make the destination mirror directory read-only: these writes fail before the content commit, contrary to F2. These paths were explicitly required to move in checkpoint B1; their listing in the report is not an accepted exception.

Fix: Build new text rows from authoritative source rows in the create/copy transaction. Queue files after commit, including every copied descendant.

### 12. Confluence re-import reports success while leaving old content authoritative

Location: `server/confluenceImport.ts:2835–2844`, `2986–3004`; `server/storage.ts:1720–1728`.

Both importers reuse an indexed page id and write the new body directly to its file. The following scan seeds only pages without a content row. Re-import an already imported page with changed text: the job reports `done`, but GET and history still read the old content row. A later mirror write removes the imported change. This production writer is absent from the report's retained file-path list.

Fix: Commit each imported text body through the content store, with its required version and live-room update. Keep the authorization admission in the same structural transaction for new pages.

### 13. Trash subtree restore loses child kinds and misses nested subtrees

Location: `server/trash/restoreText.ts:81–99`.

The child query does not retrieve a kind, and each child is inserted using the parent's `row.kind`. Delete and restore a root-level form with its paired table: the table body returns as kind `form`, so the table API can no longer open it. The query also builds its prefix from the basename stem alone. For `notes/plan.md`, it searches `<batch>/plan/%` instead of `<batch>/notes/plan/%`; those descendants stay trashed. Reconstructed paths have the same missing-parent-directory problem. The old rows are read without the subtree row locks required by item 2 of this brief.

Fix: Preserve each descendant's kind and map its full original path. Lock the root and complete descendant set in the restore transaction before moving their rows.

### 14. Text trash restore drops saved property sidecars

Location: `server/trash/restoreText.ts:73–110`; comparison `server/trash/service.ts:368–369`; deletion `server/storage.ts:4646–4651`.

Delete a board with `owner` and `tags` properties. Delete removes its sidecar and saves it in the trash payload. The new text restore path never calls `restoreSidecars` or restores those payload properties before deleting the trash record. The board returns without its properties and their index. The old non-text restore path still performs this work. Text restore also creates minimal index rows, so presentation fields kept in the body are not restored to the immediate index response.

Fix: Restore the saved sidecars at the mapped paths and rebuild the restored pages' metadata before reporting success.

### 15. Version restore does not restore the whole version, and can make no commit

Location: `server/content/restoreVersion.ts:27–41`; `server/storage.ts:3434–3439`, `3636–3640`.

A document restore strips the version's frontmatter and deliberately keeps current frontmatter. A form restore keeps current metadata and own properties; a board write keeps its current header. Store a version with `status: draft`, change status to `published` without changing the prose, then restore that version on a closed doc. The ordinary doc writer sees unchanged content and skips. Since `after.body !== whole`, the fallback also skips. The route returns success with neither a new rev nor an explicit version, and the full stored body was not restored. Other metadata changes can trigger the same fallback failure. Rules 6, 8 and 19 define the version as the whole body.

Fix: Make restore one unconditional locked transition to the requested full version, with an explicit version even for an unchanged result. Preserve tombstones and apply the committed result to the room.

### 16. A valid empty board version cannot be restored

Location: `server/content/restoreVersion.ts:25`; `server/routesLive.ts:13–15`; `server/collab.ts:2168–2172`; `server/storage.ts:3426–3431`.

Create a blank board, save a non-empty scene, then restore the initial blank version. Restore passes `force = false`. A closed board rejects the empty replacement. An open board either rejects the initial SVG for having no scene payload or rejects a scene with no live elements. Restore therefore fails for a real historical version instead of committing it.

Fix: Implement restore's explicit replace semantics for empty scenes as well. Apply the removal through the locked snapshot and live room.

### 17. Move and restore do not reject symlinked target parents

Location: `server/storage.ts:3740–3810`; `server/trash/restoreText.ts:53–73`; `server/content/mirror.ts:96–99`.

The shared `assertNoSymlinkedParent` is called only by `createPage`. Place a symlink at `linked/` and move a text page to `linked/child.md`. The structural transaction accepts the path, but the mirror refuses to write it. The result is a successful move to a path with no mirror file. Restore can accept the same target. Copy/create-form writers can write through such parents directly. Checkpoint A explicitly requires rejecting these writes before commit.

Fix: Validate every structural/create target with the shared check before any mutation. Retain the mirror's independent refusal.

### 18. Restart after a move cannot remove the old mirror path

Location: `server/content/mirror.ts:106–116`, `125–134`; `server/content/moveContent.ts:35–58`.

Commit `a.md -> b.md` and crash before its mirror job runs. The old path exists only in the in-memory job. On restart the content row has `b.md`, and `mirrorPage` builds a job with no old path, writes B, and never removes A. If B already matches, it returns even earlier. The later disk scan can index the stale file again. Re-mirroring current targets alone does not implement rules 11 and 20.

Fix: Make stale-location cleanup recoverable across a crash. Startup must establish both the correct target and absence of obsolete files before serving.

### 19. A delayed mirror can delete another page's reused path

Location: `server/content/mirror.ts:106–114`; `server/content/pagePath.ts:67–75`.

Rename page A from `a.md` to `b.md` while its mirror job is delayed. The index now considers `a.md` free, so create page C there; creation writes C's file. A's mirror then writes B and unconditionally removes `a.md` from its old-path set. It has deleted C's file. Creation does not schedule a repair mirror job, so the missing file can persist. Deletion cleanup has the same path-ownership problem. Per-page serialization does not serialize ownership of a reused path.

Fix: Coordinate cleanup with current path ownership and the writer of the new owner. Never remove a path solely because it once belonged to another page.

## Must fix: P2 verification gaps

### 20. RECONCILE replacements do not prove the requested restore guarantee

Location: `server/collabBoards.test.ts:367–389`; `server/collabTables.test.ts:534–603`.

The board case checks only that an external element is ignored. It never restores a version into an open room. Four table restore cases replace five old cases: insertion is gone, column reorder and added-view checks are gone, and row identity/no-unrelated-value-change checks are gone. Every table case calls `persistDoc` after `restoreVersion` before reading the row. The asynchronous restore defect in finding 5 therefore passes these tests. A restore that corrupts an unasserted third cell or view can pass too. Checkpoint B2 explicitly required the same per-cell, per-row, per-column and per-element checks through restore.

Fix: Restore the omitted cases and assertions at the restore boundary. Check the committed row/version immediately on return, then check reopen and later-flush behavior without supplying the missing commit from the test.

### 21. The retry test no longer creates a failure, and CRLF coverage was reduced

Location: `server/contentSafety.test.ts:154–174`, `185–199`.

The test named for a Postgres outage neither stops Postgres, locks a row, nor makes persistence fail. It calls `persistDoc` successfully once and checks that snapshot. It passes with all retry code removed, including the room-loss defect in finding 2. The old stale-room retry protection is also gone. The CRLF rewrite keeps a non-live write check but removes the independent old-CR-snapshot normalization checks; dropping that normalization would now pass this test.

Fix: Restore checks that exercise a real failed save and room lifetime. Preserve the still-supported CRLF snapshot invariant. List the actual changed guarantees rather than claiming these tests cover retries they never invoke.

### 22. Unlisted test weakening removes the replacement checks

Location examples: `server/slugRename.test.ts:36–47`; `server/freeNameRename.test.ts:114–120`; `server/deletePageKeepsChildren.test.ts:140–156`; `server/obsidianVault.test.ts:181`; `server/propertiesNonDoc/sidecars.ts:133–135`.

The report's “Rewritten tests” table omits the files in the audit below. Several remove version/atomicity checks without replacements. For example, slug rename replaces the new-history assertion with `expect(beforeHistory).toBeDefined()`, a fact read before the operation. Free-name rename and sidecar tag rename merely check that some version exists; the create version is enough. Removing the move/version writes would still pass those checks. The renamed “one transaction” delete test checks final index/trash state, with no failure injection, content rows, or transaction identity. A partially committing implementation would pass. `obsidianVault` raises one timeout to 20 seconds without listing it.

Fix: Restore the relevant guarantees as row/rev/version and failure-boundary assertions. List every permitted rewrite. Do not use an already-existing create version as proof that the operation wrote a version.

### 23. Deleted tests cover modules that still exist

Location at `cb2f852`: `server/gitNativeCases/cases3_0.ts:13`, `server/gitNativeCases/cases4_0.ts:19`, `server/gitNativeCases/cases5_0.ts:13`, `server/gitNativeCases/cases6_0.ts:21`; `server/gitHostHooks.test.ts:32–38`; `server/connectGit.test.ts:1`.

Deleting the entire `gitNative` suite also deletes icon/cover set-clear-preserve tests, doc order tests, the client-across-restart no-duplication test, tree/template tests, metadata tests, and remote URL validation tests. Their owning `storage.ts`, `collab.ts`, `git.ts` and credential modules remain. The report claims the snapshot-cascade test was rewritten, but it was deleted with this directory. The host-hooks test's `commitAll` and the connect suite's `connectSpaceToRepo` also remain. A regression that duplicates a returning client's text or clears an omitted icon has lost these checks even though neither behavior was removed.

Fix: Retain or move tests of retained behavior. Delete only the cases for removed behavior. If a retained function has become dead, remove that function with its test under the approved scope.

### 24. The sync guard omits code that implements modeled transitions

Location: `.claude/skills/verify-page-write-order/SKILL.md:211–225`; `tla/page-write-order/check.sh:115–116`.

The sync commit is `cb8c36a`; the listed production files have not changed through `bcfeeaf`. The pending guard is correctly limited to `server/` and `db/`. However, the coverage list excludes `server/content/docYDoc.ts`, `server/tables/core.ts`, `server/routesLive.ts`, `server/trash/folders.ts`, and `server/content/pagePath.ts`. Replace `replaceDocText` with fresh-document seeding, or change table restore ordering in `core.ts`: the covered diff stays empty, and `check.sh` can still report “in sync.” These files control tombstones, restore, subtree deletion and mirror paths that the model claims to bind.

Fix: Include every production file that implements a modeled transition. Confirm semantic correspondence before accepting the sync commit; the current implementation defects above show that the recorded correspondence is incomplete.

## Audit of the report's rewritten tests

These are source assessments, not passing test results.

| Report entry | What the target actually proves |
|---|---|
| `contentSafety` / `docFileWins` | Positive row read and mirror repair after another commit. This is a useful replacement for the removed file-wins rule. |
| Failed mirror write | Checks successful row persistence and eventual file content. Permission restoration can occur before the asynchronous mirror attempts a write, so it does not establish that a mirror failure occurred. |
| File changed while closed | Checks that the reopened room keeps a room-only line and excludes file poison. Useful replacement; does not exercise restore. |
| CRLF | Checks LF-only non-live write and open. Old-CR-snapshot coverage was removed; finding 21. |
| Retry | Successful write only; finding 21. |
| Five table RECONCILE cases | Four restore cases remain. They manually supply a flush and omit several old checks; finding 20. |
| Unparseable table mirror | Positively checks a seeded room with three committed rows. Useful replacement for broken-file refusal. |
| Board higher-version RECONCILE | Negative file-ignore check only; finding 20. |
| `gitNative` snapshot cascade | No rewritten case remains. The entire owning test directory was deleted; finding 23. |
| `syncOpenRoom.testApp.ts` snapshot stamp | File deleted with the sync suite. This report entry does not describe a retained test. |
| Table WRITE-BACK / H1 rename | Uses `untilFile` at the mirror boundary; assertions are retained. The H1 case still reads the mirror despite the later request to assert the row. |

## Other test changes that need to be listed or corrected

| Files | Audit result |
|---|---|
| `server/slugRename.test.ts` | Removes post-operation history/version count; replaces one with a pre-operation `toBeDefined`. |
| `server/freeNameRename.test.ts` | Exact whole-canvas equality becomes two substring checks. No exact new-version check; an existing version suffices. |
| `server/movePageLinks.test.ts`, `server/lightFootprint.test.ts` | Removes dedicated commit/count/change-set checks without asserting the corresponding content versions. Light-footprint also removes external-move identity coverage. |
| `server/deletePageKeepsChildren.test.ts` | Removes file checks; replaces rollback fault injection with final-state checks that do not prove one transaction. |
| `server/moveRenameKeepsChildren.test.ts` | Removes file checks; remaining checks use index paths, without checking content paths/revs/versions for the subtree. |
| `server/storage.test.ts` | Exact foreign-frontmatter equality becomes substrings. Removes `rebuildIndexFromDisk` before “reindexed” title/icon assertions; the assertions now read the state that was just written. |
| `server/propertiesNonDoc/sidecars.ts` | Removes commit count/change-set checks. Replacement `length > 0` accepts the initial version. |
| `server/tagsCases/cases1_0.ts`, `cases1_1.ts`; `server/mcpTagsProperties/renames.ts` | Some replacements compare latest version body with committed body, which is useful. They do not prove one new version per write. Other commit/no-op checks disappear; one live-text assertion is duplicated instead. |
| `server/tagLifecycle.test.ts:208–209` | The test itself calls `pageIndex.reindexSavedPage` after table/form property writes. A missing production reindex can pass because the test repairs the index it later inspects. No new mock, but a new test-supplied production step. |
| `server/spaceAppearance.test.ts`, `server/propertyTypes.test.ts` | Removes commit/change-set/attribution checks without listing replacements. File/API content checks remain. Settings are not page bodies, so the appropriate retained guarantee must be stated rather than inventing page-version checks. |
| `server/assetMode.test.ts` | Git-tracked asset assertion becomes file existence. This fits removed Git tracking, but is unlisted. |
| `server/mcpBuilders/canvas.ts`, `create.ts`; `server/mcpTagsProperties/bases.ts` | New version/content checks replace Git checks. Canvas creation checks one version; form creation compares version/body. These useful rewrites are unlisted. |
| `server/canvasPages/mcp.ts` | Removes conversion commit/author/change-set checks with no version assertion. |
| `server/trash/cases/lifecycle.ts` | Checks trash flags and restored body, but restore history becomes `versions.length > 0`. Changes board/table embedded-id expectations to the deleted source id. Those are changed contracts, not fixture-only edits. |
| `server/trash/cases/access.ts:119` | Removes the prerequisite that a trash file exists before purge; file absence afterward can pass without purge removing anything. |
| `server/shareCollab.test.ts` | Removes Git attribution checks and a no-snapshot prerequisite. Access/content checks remain. This changed proof of identity is unlisted. |
| `server/replaceFilePage.test.ts` | Removes binary history/undo cases and changes malformed restore 400 to 404. This corresponds to removed Git history, but is not listed under rewritten tests. |
| `server/obsidianVault.test.ts:181` | Adds a 20-second timeout. Unlisted. |
| `server/collabBoards.test.ts:23`; `server/collabTables.test.ts:611,633` | Adds fixed 400 ms and 300 ms waits. The board helper still reads mirror files. These waits do not prove convergence and the report does not list the fixed sleeps. |

No added `.skip`/`.todo` or new test mock was found in the changed non-`e2e` test code. Fixture changes in `assetMode`, `foreignIdCollision`, `propertiesVaultStatus`, `openRoundTrip`, `publicSeo`, table/form property tests and base editing were inspected. Row-read substitutions generally retain their content assertions. Removed sync cleanup and seed commits do not themselves weaken content assertions. `copyAccess.testApp.ts` now excludes atomic temporary files from file snapshots; that exclusion is appropriate for transient mirror output.

## Deleted-test inventory

| Deleted files | Owning behavior at the target |
|---|---|
| `server/connectGit.test.ts` | HTTP route removed, but `storage.connectSpaceToRepo` remains at `server/storage.ts:2958`. Route cases may go; the retained implementation is dead production code. |
| `server/syncEditorGate.test.ts` | Sync route and `gitSync.ts` removed. Deletion matches removed behavior. |
| `server/syncOpenRoom.test.ts`, `syncOpenRoomBoard.test.ts`, `syncOpenRoomTable.test.ts`, `syncOpenRoom.testApp.ts` | Tests/support for removed Git sync and reset behavior. `gitSync.ts` is deleted. Dead sync-room helpers nevertheless remain in `collab.ts`; see below. |
| `server/gitHostHooks.test.ts` | `git.ts`, `execGit`, `commitAll` and clone/bootstrap commit callers remain. Retained behavior lost its test. |
| `server/gitNative.test.ts` | Test runner deleted; both removed Git behavior and retained storage/collab behavior were under it. |
| `server/gitNativeCases/cases1_0.ts`, `cases1_1.ts`, `cases1_2.ts`, `cases1_3.ts`, `cases1_4.ts`, `cases2_0.ts`, `cases3_0.ts`, `cases4_0.ts`, `cases5_0.ts`, `cases6_0.ts`, `cases7_0.ts` | All deleted. Cases 3–5 cover retained icon/cover/order paths; case 6 includes retained restart identity; cases 1, 2 and 7 also contain retained tree, metadata and Git helper behavior. No moves appear in the diff. Finding 23. |
| `server/gitNativeCases/common0.ts`, `fixture1.ts` through `fixture7.ts`, `suite1.ts` through `suite7.ts` | Deleted test support. These are not deleted product modules and do not justify deletion of their retained-behavior cases. |

The removed test within `treeSignalDelivery.test.ts`, the board Git-reset case, and removed MCP `page_history`/`page_at_sha` checks target removed sync/history behavior. Their removal is distinguishable from deleting retained storage tests.

## Coverage of the nine requested checks

| Check | Result |
|---|---|
| 1. Text writers and locked order | Traced doc REST/MCP, collab persistence, structured table/board services, forms, base/canvas transforms, metadata and tag writers, create/copy and Confluence import. Shared writer has the expected lock/update/version order. Callers violate it as findings 1, 3–8 and 11–12 describe. |
| 2. Structural writes | Traced authorization transactions, same-space moves/renames, folder/cross-space moves, page/folder/space trash, restore, copy/duplicate and form creation. Same-space text move uses `moveContentPaths`; remaining failures are findings 7, 9–14 and 17–19. |
| 3. Version restore | Traced every kind branch. Base directly writes the row; doc/form/board restore and live table restore have findings 4–5 and 15–16. Canvas restore is explicitly refused, consistent with its read-only contract; binary versions remain layer 2. |
| 4. Live rooms | Doc direct replace merges the live state with the locked snapshot. File reads in the normal bind paths now read committed content. Synchronous structured replacement, snapshot ordering and outer-transaction publication remain incorrect. Dead file-to-room helper remains but has no caller. |
| 5. Postgres outage | Pool idle-client `error` listener is installed. Retry constants are base 2,000 ms and cap 60,000 ms, without an attempt limit. Process unhandled-rejection handler logs; uncaught-exception handler still exits. No runtime survival claim: findings 1–2 and 6 show save-lifetime gaps despite these handlers. |
| 6. Rewritten and other changed tests | Audited the report entries and changed test assertions, timeout additions, waits, test-supplied steps and mocks. Findings 20–22 and the audit tables state the gaps. |
| 7. Deleted tests | Audited each deleted test group and support file against retained modules. Finding 23. |
| 8. Leftovers | Checked Git write calls and production file reads. Retained paths and dead code are listed below. |
| 9. Verify sync | Read model transitions, skill coverage and guard script. Listed production paths match `cb8c36a`; pending guard searches only `server/` and `db/`. Runtime values match the stated 90 s / 2 s / 60 s contract. Coverage omissions and semantic mismatch remain; finding 24. TLC was not run. |

## Leftovers and report accuracy

- No normal page writer still calls `noteActivity`, `recordEditor`, `commitNow`, `commitAll` or `commitPaths`. `commitAll` remains in `git.ts` for clone/bootstrap, with `commitAndPushIfRemote` calls at `storage.ts:2857,2912`, as the report notes. `commitPaths` itself remains unused.
- `storage.connectSpaceToRepo` remains exported with no production caller. `collab.settleRoomsForSync` and `collab.reconcileLiveRoomAfterMerge` remain exported with no caller. The latter still contains the old raw-file-to-room transformation. It is dead, so I do not claim a reachable file edit currently enters a room through it.
- Known retained readers match the report for print/DOCX board SVGs and binary images, full-repository zip, disk scan and boot import. The brief's later reply explicitly retains the existing boot scan/import; this review does not treat that retention alone as a defect.
- The report also names file-first create/copy/create-form paths. They conflict with the earlier explicit writer requirement and have concrete failures in finding 11. Confluence file writers are an additional unlisted path, finding 12.
- The final report leaves contradictory checkpoint text: no callers yet, sync binding pending, and old RECONCILE descriptions appear beside later completion claims. In particular, its snapshot-cascade and sync stamp “rewrites” are deleted files at the target. The review above uses source at `bcfeeaf` rather than those claims.

No product or test file was changed by this review. Only this review file was added. No commit was made.
