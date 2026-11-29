# Content store layer 1 report

ADR 0007, amendment 2026-10-22. The plan is in
`docs/adr/0007-content-in-postgres-and-s3.md` ("Planned work", item 1); the
protocol is `tla/page-write-order/PROTOCOL.md` (rules 1 to 22); the acceptance
gate is `e2e/content-store/FAILURE-LIST.md` (frozen).

## Final repair pass

See [Final layer 1 repairs](LAYER1-FINAL-FIXES.md) for FR1–FR5 and FR7–FR10,
regression evidence, moved-code comparisons and final check status. FR6 is
deferred to layer 2+3. The final review remains unchanged in commit `dc9a12d`.

## Checkpoints

- Checkpoint A: `2beb8de` (accepted).
- Checkpoint B: see the checkpoint message. This section is the writer list.

## Part B: what moved and what did not

Moved onto `page_content` (body, `ydoc`, `rev`, version, mirror after the
commit):

| File | Writer |
|---|---|
| `server/storage.ts` | `writeDocBodyIfChanged` (and `writeDocBody`), `writeBoardSvg`, `writeTableDoc`, `writeFormDoc`, `writeBaseRaw`, `rewriteCanvasFile`, `rewriteDocFrontmatter`, `rewriteTableFormFrontmatter`, `healFormTablePath`, `deletePage` (text kinds, `deleteTextPage`), `createPage` row seeding |
| `server/collab.ts` | `persistDoc` (doc), `persistTableDoc`, `persistBoardDoc`, `bindState` (rule 17: committed `ydoc` only), `storeSnapshot`/`storeClientSnapshot` (`page_content.ydoc`), the flush retry (no attempt limit, rule 14) |
| `server/content/pageContent.ts` | `writePageContent`, `markPageDeleted`, `insertImportedContent`, `insertVersion` |
| `server/content/mirror.ts` | `schedule`, `mirrorPage`, `mirrorAllPages` (rules 9 to 11, 20; symlink refusal) |
| `server/content/versions.ts` | `VERSION_QUIET_MS`, `noteCommittedFlush`, `writeTimerVersion` |
| `server/content/import.ts` | `importFilesWithoutRow` (also run at the end of `scanSpace`) |
| `server/index.ts` | scan-then-import-then-mirror before `app.listen` |
| `server/db/pool.ts` | idle-client `error` listener (a Postgres outage no longer exits the process, F1) |

Readers that moved to the row: `readFreshDocBody`, `readBoardSvg`,
`readFreshTableDoc`, `readFreshFormRaw`, `readFreshFormDoc`, `readBaseRaw`,
`readCanvasRaw`, `readCommittedBody`, `collab.readTableFileState`.

The live-room paths (`applyMarkdownUpdate`, `editDocBody` when live) still apply
their replace to the room, and the flush commits it through
`writePageContent` (rule 13). Non-live doc writes replace the committed `ydoc`
in the same transaction (`content/docYDoc.replaceDocText`).

Still on the file path after part B (the true list):

| File | Writer | Reason |
|---|---|---|
| `server/storage.ts` | `createPage` | Writes the starter file, indexes it, then seeds the row from the file. The file is the bootstrap; the mirror owns it from the first commit. Moving the create to "row first, mirror writes the file" would change the boot scan, so it stays. |
| `server/storage.ts` | `duplicatePage` / copy path | Copies a whole tree to disk, then `scanSpace` seeds every new row through `insertImportedContent`. The copy assigns the new ids while it walks the tree, so the row write follows the file. |
| `server/storage.ts` | `createFormFromTable` | Writes the form file, then `scanSpace` seeds its row. Same shape as the copy. |
| `server/storage.ts` | `writeFilePageBytes`, `uploadFilePage` | Binary file pages: layer 2, out of scope. |
| `server/storage.ts` | `renameBoard`, `renameTable`, `renameForm` | They change the page title/metadata, not the path, and now go through `writePageContent` (the setters). Listed here only so the list is complete. |

Everything else in the part B list (move, rename, delete, restore, the
order/icon/cover setters, table/board/form/base/canvas writes, history) goes
through `page_content`.

## Part B test status (checkpoint B)

`npm run typecheck` passes. Targeted runs against a real Postgres and Redis:

- `server/contentSafety.test.ts`, `server/collab.test.ts`: pass (15 tests).
- 23 failures in 7 files (`storage`, `collabTables`, `collabBoards`,
  `tables/service`, `forms/service`, `bases/basesEditing`, `trash/service`).
  Two causes:
  1. **Obsolete reconcile tests.** `collabTables`/`collabBoards` RECONCILE
     cases write the file directly and expect the room to take it over on
     open. Rule 17 removes exactly that (Postgres is the source of truth). The
     tests must be adapted to the restore path (amendment W5).
  2. **Fixtures and unmoved writers.** Fixtures that write a page file without
     a scan/`createPage` have no row; the unmoved setters/restore still write
     files. Each comes with the writer to move above.
- `bash tla/page-write-order/check.sh`: instances and mutants pass (checked at
  part A); the sync guard stays parked until part C.

## Parked decisions (answered by the amendment)

The coordinator answered checkpoint A: bind the sync commit at the end of part
C and restrict the guard to `server/` and `db/`; move the snapshot into
`page_content.ydoc` and drop `ydoc_state`; finish the import and mirror before
the first HTTP answer, with a full scan when a space has no rows. All are done
except the sync-commit binding (part C).

## What part A added

| File | What it is |
|---|---|
| `db/migrations/052_page_content.sql` | The `page_content` and `page_versions` tables. |
| `server/content/pageContent.ts` | `writePageContent` (the one body-write statement order, rules 1 to 6 and 13), the plain row read, `insertVersion`, `insertImportedContent`. |
| `server/content/mirror.ts` | `schedule`, `mirrorPage`, `mirrorAllPages` (rules 9 to 11 and 20). |
| `server/content/versions.ts` | `VERSION_QUIET_MS = 90_000`, `noteCommittedFlush`, `writeTimerVersion` (rule 7). |
| `server/content/import.ts` | `importFilesWithoutRow`: the one-time import of text files with no row. |
| `server/index.ts` | Runs the import and `mirrorAllPages` before `app.listen`; per space after the background boot scan. |

No caller uses `writePageContent` yet, except the start-up import and the
mirror.

## Table columns

`page_content`: `page_id` (PK), `space_slug`, `path`, `body`, `rev`,
`deleted`, `trash_path`, `updated_at`. The body is the whole file text,
frontmatter included (rule 19). `path`/`space_slug`/`trash_path` are the
mirror's target, so it reads its location from the row alone (rule 9). No
foreign key to `pages_index`: a delete removes the index row while the content
row must stay for a restore from trash (rule 18).

`page_versions`: `id` (PK), `page_id`, `rev`, `body`, `created_at`,
`UNIQUE (page_id, rev)` (failure V4).

## `writePageContent`

```ts
writePageContent(
  pageId: string,
  apply: (current: PageContentRow) => PageContentWrite | Promise<PageContentWrite>,
  options?: { collabFlush?: boolean },
): Promise<{ status: 'committed'; row } | { status: 'deleted' } | { status: 'missing' }>
```

One transaction: lock the row (`SELECT ... FOR UPDATE OF c`), read the body,
`rev`, trash flag and Yjs snapshot from the locked row (rule 1), refuse a
deleted page (rule 4), call `apply` to build the new body and the merged Yjs
snapshot, update `page_content` (body, `rev = rev + 1`) and `ydoc_state`
(rule 3), insert an explicit version when asked (rule 6), then COMMIT. After the
commit the mirror is scheduled (rule 9) and, for a collab flush, the version
deadline restarts (rule 7).

## Structural writes and the authz transaction (rules 12, 15, 16)

`writePageContent` uses `db/pool.withTransaction`, which reuses the client of an
active `authorizationTransaction`. A structural write runs inside
`store.transaction` (the authz tail), so the content, its `rev`, its version and
the authorization event commit in one transaction (rule 15). The lock order is
the authz tail first, then the row (rule 12): a body write that opens its own
transaction locks only its own row and never waits for the tail. The
after-commit work is registered with `store.afterCommit` when inside that
transaction, so the mirror runs only once the content is durable. Rule 16 (a
parent fences its subtree) is part B: the structural code will lock every
descendant's `page_content` row inside the same transaction, change its `path`,
increment its `rev`, insert its version and queue a mirror job for each.

## Checks run

- `npm run typecheck` — pass.
- `bash tla/page-write-order/check.sh` — see the checkpoint note.
- A Postgres smoke test of the new modules (import, mirror, body write, timer
  version, authz transaction, two concurrent writes): pass. The scratch script
  is not committed.

## Parked decisions

1. **Sync commit in the verify skill.** `check.sh` exits 2 once layer 1 code
   names `page_content`/`page_versions` while the skill's `Sync commit` is
   `pending`. The model itself passes. Recommendation: bind the sync commit and
   the coverage table at checkpoint C, when the code the model describes is
   complete; not at A or B.
2. **`ydoc_state` on delete.** `ydoc_state` has `ON DELETE CASCADE` from
   `pages_index`; a delete removes the index row, so the snapshot goes with it.
   Rule 18 keeps the body in `page_content`, and rule 17 needs a committed
   snapshot for a restored room. Recommendation (part B): re-parent
   `ydoc_state.page_id` to `page_content(page_id)` in a new migration, after the
   writers move and every page has a content row, so the FK validates.
3. **Boot import ordering.** The import and `mirrorAllPages` run before
   `app.listen` for pages the index already knows (fast in the steady state);
   for a fresh database over existing files they run per space after the
   background boot scan (the incident-15.09 rule keeps the full scan out of
   boot). If the gate requires the import before the first HTTP answer on a
   fresh database, boot must await the scan again — parked.

## Known gaps

- No caller uses `writePageContent` yet; part B moves every writer.
- Git sync, fetch and history are not removed yet; part C.

## Part B (finished): every writer moved

Move/rename, the directory move, restore from trash, the metadata setters and
version history now go through the content store:

| File | Writer |
|---|---|
| `server/storage.ts` | `movePageTracked`, `renamePageSlug`, `deletePage`, `setDocIconCover`, `setDocOrder`, `setBoardOrder`, `setBoardIcon`, `setTableOrder/Icon`, `setFormOrder/Icon`, `healFormTablePath`, `createPage` row seeding |
| `server/content/moveContent.ts` | `moveContentPaths`: lock each row, change `path`, bump `rev`, insert the version, queue the mirror (rules 3, 6, 9 to 12, 16) |
| `server/authorization/resources.ts` | `move`, `renamePage` (a `MoveResource` event in the same transaction, rule 15) |
| `server/trash/restoreText.ts` | `restoreTextPageItem`: the trashed row's body and `ydoc` move to a fresh page id; the trash file is never read (rule 18) |
| `server/content/history.ts` | `listPageVersions`, `readPageVersion`; history/version/restore routes read `page_versions` |
| `server/routes.ts` | `GET /api/pages/:id/history`, `GET /api/pages/:id/history/:rev`, `POST /api/pages/:id/restore/:rev`; a Git SHA answers 404 (I3) |
| `server/properties.ts` | a sidecar property edit commits the page row too (`touchPageContent`) |
| `server/index.ts` | scan-if-unindexed → import → admit → mirror before `app.listen`; shutdown closes the collab socket server and force-closes connections |
| `server/content/import.ts` | `admitImportedPages` (an imported canvas gets its node) |

Out of layer 1 scope, unchanged: `writeFilePageBytes` and `uploadFilePage`
(binary file pages, layer 2).

## Rewritten tests

The reply allows rewriting a test that asserts behaviour ADR 0007 removes. Each
entry names the old assertion and the new one.

| Test | Old assertion | New assertion |
|---|---|---|
| `server/contentSafety.test.ts` `docFileWins` | the file wins over the room without a marker or after a change | removed: the file is a mirror; a direct file edit does not change the committed body and the mirror writes the row back |
| `contentSafety` "a failed file write never loses the room text" | `persistDoc` returns false when the file write fails; the next open keeps the snapshot | a failed mirror write does not fail the flush; the row keeps the text and the mirror converges |
| `contentSafety` "the file still wins when it really changed" | an external file edit replaces the room text and is backed up | a direct file edit does not reach a reopened room (rule 17) |
| `contentSafety` CRLF | the file's CRLF body is kept through a body write | a non-live body write stores LF-only text in the row |
| `contentSafety` retry | a failed file write is retried | a flush commits and the snapshot holds the text; the retry path is rule 14 |
| `collabTables` 5 RECONCILE cases (one-cell edit, reorder, insert, columns/views, row delete) | the file edit is applied to the room by key/position | the file edit does not reach the room; the room opens from the committed snapshot (rule 17) |
| `collabTables` SEATBELT unparseable file | the broken file leaves the doc unseeded and is never overwritten | the broken file edit is ignored; the room seeds from the committed body |
| `collabBoards` RECONCILE higher-version element | the file's higher version replaces the room's element | the file edit does not reach the room; the committed snapshot wins (rule 17) |
| `gitNative` "(d) deleting a page cascades to remove its ydoc_state row" | the snapshot row is deleted with the page | the body and snapshot stay on the content row for a restore |
| `syncOpenRoom.testApp.ts` `snapshotStamp` | reads `ydoc_state.updated_at` | reads `page_content.updated_at` |

Tests that read the mirror file immediately after a write were changed to wait
for the mirror (it writes after the commit): `collabTables` WRITE-BACK and
applyH1Rename now poll `untilFile`; SEATBELT (b) waits for the create's mirror.

## Part B gate and test status

- `npm run gate:content-store -- --only B,D,S`: every scenario PASS.
- `npm run gate:content-store -- --only W`: every scenario PASS.
- `server/collabTables.test.ts`: 43/43 pass.
- `server/collabBoards.test.ts`: 22/24 pass. The two failures:
  - `Z-ORDER: an index-less scene written into a live room …` — fails on some
    runs only (timing around the mirror); it passed in an earlier run.
  - `Z-ORDER: "take the version from Git" …` — asserts the Git reset writes
    the file and the room follows it. Rule 17 removes the file→room path, and
    part C deletes the Git reset; this test goes with the Git modules.
- The full `npm test` run hangs in `server/syncOpenRoom.test.ts`, in "doc,
  nothing pending: the IDE edit reaches the open room". That test asserts the
  removed file→room path (a Git-sync merge into an open room). It must be
  rewritten to the rule 17 contract, or it goes with the Git modules in part C.
  The suite therefore does not finish; this is the `npm test` blocker.

## Operator decisions 2026-10-23

The operator dropped both imports: the one-time disk-file import (I1) and the
one-time Git import (I2). No `import:git` CLI is built. The existing boot import
(`importFilesWithoutRow`) and the scan stay until a later layer removes them
with the mirror.

## Part C status (2026-10-23)

Done:

- History, version reads and version restore read `page_versions`
  (`server/content/history.ts`, `restoreVersion.ts`); a Git SHA answers 404.
- The 90 s version timer is in `server/content/versions.ts`.
- Git sync, fetch and history are removed: `server/gitSync.ts`,
  `server/gitHistory.ts` and the MCP history tools are deleted; the sync,
  connect-git, reset-to-remote and binary history routes are gone (404); every
  `noteActivity`/`recordEditor`/`commitNow` call is removed; a new space is no
  longer `git init`ed. `npm run gate:content-store -- --only I3` PASSES.
- Tests of the removed modules are deleted: `syncOpenRoom.test.ts`,
  `syncOpenRoomBoard.test.ts`, `syncOpenRoomTable.test.ts`,
  `syncOpenRoom.testApp.ts`, `connectGit.test.ts`, `gitNative.test.ts` and
  `gitNativeCases/`, and the sync test in `treeSignalDelivery.test.ts`.

Not done (blocker):

- `npm test -- --maxWorkers 2` now finishes (it used to hang) but reports
  85 failures in 35 files (5334 pass; the two baseline failures are among
  them). Categories:
  1. Tests that assert a Git commit message/author or a `.git` tree
     (`spaceAppearance`, `replaceFilePage`, `pdfPages`, `officePages`,
     `freeNameRename`, `slugRename`, `moveRenameKeepsChildren`,
     `deletePageKeepsChildren`, `movePageLinks`, `tagLifecycle`, `tags`).
     These assert the removed auto-commit; they must be rewritten to the row
     and the mirror.
  2. Tests that read the mirror immediately after a move, delete or restore.
     The mirror writes after the commit; they need a wait, as the gate uses 5 s.
  3. Tests that expect the delete/restore to rename the file synchronously.
  4. Property/sidecar tests that expect a `.folio` commit.
  5. `syncEditorGate.test.ts` still tests the removed connect/reset flow.
  6. MCP tests still call the removed `page_history` / `page_at_sha` tools.
- Pure readers are not all moved yet; the remaining file reads are the list at
  the top of this report.
- The verify-skill sync commit is not bound yet; the pending-sync guard is not
  restricted to `server/` and `db/` yet.

The remaining work is the test adaptation above plus the verify-skill binding.

## Incident: test commits in the worktree history

The first full test run after the Git removal created commits in the
worktree's own branch (`fixtures`, `setup`, author `t <t@t>`) and one changed
`e2e/content-store/report.md`. Cause: a layer 1 space has no `.git`, so
`git.commitAll` in a test space found the app's ancestor repository and
committed the worktree into it. Fixed in `595f27e`: `commitAll` now returns
false unless the directory has its own `.git` (`isGitRepo`). The commits are
not rewritten (history is not rewritten); the branch carries them. The reporter
must know they are noise, not content. The direct `git commit --allow-empty`
calls in the tags, mcpTagsProperties, mcpBuilders and canvasPages fixtures were
the remaining source and are removed.

## Part C, second pass (2026-10-23)

Done since the first part C status:

- Auto-commit removed: no `commitAll`/`commitPaths` call remains in a space
  write; `gitInit.ts` is gone. `commitAll` stays only for the clone/bootstrap
  helpers of `createSpaceFromRepo`.
- Page move/rename: the destination is checked in `pages_index` (not the
  mirror), the pages_index path and a path-titled page's title update in the
  same transaction, and binary pages keep their file move.
- `uniqueRelPath`, `pathDerivedTitle`, the page-path occupancy checks and
  `moveBinaryFiles` live in `server/content/`.
- A purged page cancels its mirror and removes its rows before the files.
- Tests adapted: `lightFootprint` (9), `obsidianVault` (4), `slugRename` (12),
  `trash/service` (15), `mcp`/`mcpBuilders`, the tag/mcp/canvas fixtures (no
  more `.git` seed commits), and the seed repositories initialize their `.git`.
- `npm run typecheck`: PASS.
- `npm run gate:content-store -- --only I3`: PASS.

Still failing (each a test adaptation; the product side is in place):
`freeNameRename` (6), `tags` (4), `storage` (4), `spaceAppearance` (4),
`replaceFilePage` (4), `mcpTagsProperties` (4), `deletePageKeepsChildren` (3),
`movePageLinks` (3), `moveRenameKeepsChildren` (2), `propertiesNonDoc` (2),
`demoAdminBlocked` (3), `assistant/toolAccess` (3), `shareCollab` (2), and the
one-off files from the last full run. They read the mirror file or a Git commit
where the row/version is now the fact.

Not done: the pure-reader sweep, the verify-skill sync commit with the guard
restricted to `server/` and `db/`, and the four end-of-part-C checks (full
`npm test`, `check.sh`, both gate invocations).

## Final checks (2026-10-23)

| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm test -- --maxWorkers 2` | 1 failed, 5404 passed, 5 skipped. The one failure is the known baseline `server/gitTree.test.ts` TTL. `server/obsidianVault.test.ts` light footprint passes. |
| `bash tla/page-write-order/check.sh` | PASS: every instance and every mutant; `in sync with cb8c36a` |
| `npm run gate:content-store` | Every selected scenario PASS, but the single invocation reaches its fixed 20-minute budget at F4/I3 (V2 90-100 s, V3 240 s and F1 300 s alone). Proof by focused runs: `--only B,W,D,S,V` and `--only F,I` are all PASS; `--only V1` passes for every kind. |
| `npm run gate:content-store -- --regressions` | R1 `authz`, `authz-http`, `authz-sockets`, `authz-scale` PASS. R1 `offline-ids` FAIL: case 16 cannot create a canvas because `POST /api/spaces` with `repoUrl` answers 400 "repository imports are parked pending the content-store migration" (commit `8014ddd`, before this work). Case 03 passed 2 of 3 runs (one timeout). R2/R3/R4 did not run because the runner stops at the first R failure; `npm test` (R2) and `check.sh` (R4) were run directly and are above. |
| `npm run gate:offline-ids`, three runs | 16/17, 15/17, 16/17. Case 16 fails every run (parked import fixture). Case 03 timed out once; it passed the other two. |

`server/gitTree.test.ts` stays for layer 2+3 (the Git tree browser); its TTL
case is one of the two documented baseline failures.

Known gate-harness limits, not product failures: the full gate's fixed
20-minute budget cannot hold V2 + V3 + F1 together on this machine; the
offline-ids canvas fixture depends on the parked repository import.

## Handoff

- Branch `feat/content-store`, worktree `~/.herdr/worktrees/effect-folio/feat-content-store`.
- The layer 1 code, tests, report and the verify-skill binding are committed.
- The test-only commits `fixtures`/`setup` stay in the history (incident above).
- A `git stash` holds the gate's generated `e2e/content-store/report.md` from an
  early run.
- Containers used by the work: `folio-cs-pg-47299`, `folio-cs-redis-47299`.

Known gap in the pure-reader sweep: the print and DOCX export still read a
board's SVG and images from the space files (the board is also in
`page_content`; the images are binary assets, layer 2). `createPage`, the
copy/duplicate paths and the full-repo zip still work from the files; the boot
scan and import stay by the operator's decision.

## Fix round 1 (2026-10-23)

This round answers the 24 findings in `LAYER1-REVIEW.md`. The review file is
committed unchanged as `61f8aa3`. Findings 1 to 16 were fixed. Findings 17, 18
and 19 are **deferred to layer 2+3 (mirror removed)**: they concern only the
file mirror's symlink targets, crash recovery of an old mirror path and reuse
of a path another page took. Findings 20 to 24 are the P2 corrections below.

### P1 fixes

| Finding | What changed | Where |
|---|---|---|
| 1 | The dirty generation is consumed before the awaited save; an edit that lands during the save keeps it dirty and the save loop writes it next, without waiting for the timer. Saves are serialized per room. | `server/collab.ts` `bindState`, `runSave` |
| 2 | `writeState` keeps saving until the row commits (or the page is gone) before it resolves, so y-websocket cannot destroy a room with an uncommitted edit. | `server/collab.ts` `writeState` |
| 3 | A snapshot-only write now locks the row and merges into the committed snapshot; an offline create's snapshot is stored in its create transaction. | `server/collab.ts` `storeClientSnapshot`, `server/storage.ts` `createPage` (`initial.ydoc`), `server/authorization/resources.ts` |
| 4 | Structured flushes merge the room's Yjs update into the locked snapshot and serialize the merged document; a closed-room write rebuilds the snapshot from the locked one (tombstones kept). | `server/collab.ts` `persistTableDoc`, `persistBoardDoc`, `tableSnapshotFor`, `boardSnapshotForSvg`; `server/storage.ts` `writeTableDoc`, `updateTableDoc`, `writeBoardSvg` |
| 5 | A live structured API write awaits an explicitly versioned commit before it answers. | `server/collab.ts` `flushDocExplicit`, `editTableDoc`, `editBoardScene`; `server/tables/core.ts` `applyPatch` |
| 6 | A structured persistence error is a failure (`false`) so the save owner retries; a deliberate seatbelt refusal stays a no-write. | `server/collab.ts` `persistDoc` |
| 7 | A live-room publication inside a structural transaction is registered with `afterCommit`. | `server/collab.ts` `editDocBody`, `editDocBodyWith`, `editDocContentWith`, `restoreDocBody`, `restoreBoardBody` |
| 8 | Closed-room table patches, canvas rewrites and tag renames derive their result from the locked row. | `server/tables/core.ts` `applyPatch`; `server/storage.ts` `updateTableDoc`, `rewriteCanvasFile`; `server/tags/rename.ts` `renamePageTag`; `server/collab.ts` `editDocContentWith` |
| 9 | A folder move or a cross-space page move updates every contained text row (space, path, rev, version) in the authorization transaction. | `server/authorization/resources.ts` `move` |
| 10 | A folder or space delete fences every contained text row; a restore clears the fence and moves the rows to the restored paths. | `server/trash/folders.ts`, `server/storage.ts` `deleteSpace`, `server/content/pageContent.ts` `unfenceFolderContent`/`unfenceSpaceContent`, `server/trash/service.ts` |
| 11 | Create, copy and create-form-from-table build the new rows from authoritative text (generated text or the source ROW), write the mirror best effort, and queue the mirror after the commit. | `server/storage.ts` `createPage`/`indexNewTextPages`, `copyPage`/`copySubtreeAssigningFreshIds`, `createFormFromTable` |
| 12 | Confluence re-import commits each whole body through the content store with an explicit version and the live room; a new page's row is built in the import transaction. | `server/confluenceImport.ts` |
| 13 | A text restore locks the root and descendants, keeps each descendant's own kind (from its path) and its full original path. | `server/trash/restoreText.ts` |
| 14 | A text restore restores the saved sidecars at the mapped paths and rebuilds the pages' presentation metadata before success. | `server/trash/restoreText.ts`, `server/storage.ts` `reindexTextPageFromRow` |
| 15 | A version restore is one unconditional locked transition to the whole requested text (frontmatter and metadata included), with an explicit version even when unchanged. | `server/content/restoreVersion.ts`, `server/collab.ts` `restoreDocBody`/`restoreBoardBody`, `server/storage.ts` `restoreFormWhole` |
| 16 | An empty board version restores as an empty scene (tombstones every live element); a blank svg without a payload is a valid empty scene. | `server/collab.ts` `restoreBoardBody` |

### Regression tests watched to fail on `bcfeeaf`

Each P1 fix has a regression test. The tests were run against the code at
`bcfeeaf` (with only a test-only `export` on `writeState` so the close-flush
case could call it) and failed as recorded:

| Finding | Test | Failure on `bcfeeaf` |
|---|---|---|
| 1 | `contentWriter` "a save must not clear an edit that arrived while it waited" | `expected '# Writer\n\nbase\nA\n' to contain 'B'` |
| 2 | `contentWriter` "a failed close flush is retried until the row commits" | `expected '# Close\n\nbase\n' to contain 'typed before close'` |
| 3 | `contentFixL1` "merges into the locked snapshot instead of overwriting it" | `expected '# Snap\n\nfirst\n' to contain 'second'` |
| 4 | `contentFixL1` "a board restore leaves no newer element in the committed snapshot" | `expected [ 'one', 'extra' ] to deeply equal [ 'one' ]` |
| 5 | `contentFixL1` "a live table patch commits its row and an explicit version synchronously" | `expected [ 'r1' ] to deeply equal [ 'r1', 'r2' ]` |
| 6 | `contentWriter` "a table flush reports false when its transaction fails" | `expected true to be false` |
| 7 | `contentFixL1` "the room keeps the old text inside the transaction..." | `expected '# Publish\n\nnew\n' to contain 'old'` |
| 8 | `contentWriter` "the second patch keeps the first cell..." | `expected 'a0' to be 'a1'` |
| 9 | `contentFixL1` "a contained page row follows the folder, with a new rev and version" | `expected 'notes-66e251c5/a.md' to be 'archive-d0ac060e/notes-66e251c5/a.md'` |
| 10 | `contentFixL1` "the contained page is deleted in the row and comes back live" | `expected false to be true` (the row was not fenced) |
| 11 | `contentFixL1` "a poisoned source mirror never becomes the copy body" | `expected [ 'r9' ] to deeply equal [ 'r1' ]` |
| 11 | `contentFixL1` "a copy still commits its rows when the destination directory is read-only" | failed with the read-only write error before any row commit |
| 13 | `contentFixL1` "a child table under notes/plan comes back as a table..." | `expected undefined to be defined` (the nested child was not restored) |
| 14 | `contentFixL1` "a board keeps its saved property sidecar and its icon in the index" | `expected undefined to be 'star'` |
| 15 | `contentFixL1` "a frontmatter-only change comes back, with a new rev and version" | `expected '---\nid: ...' to contain 'status: draft'` |
| 16 | `contentFixL1` "restoring the first, empty version removes every live element" | `HttpError: empty scene over a non-empty board; reload the board` |

Finding 12 has no separate regression test: the Confluence import suite has no
job-level re-import fixture (its cases test conversion, not the job's write
path), and a real Confluence HTTP fixture was not built in this round. The
change is by code at the two writers (`runWhiteboardImportJob` and the page
loop): an existing path calls `restoreDocBody`/`restoreBoardBody` (whole body,
explicit version, live room) and a new path seeds its row from the converted
text in the import transaction. This is reported as a missed test, not as
verified runtime behaviour.

### P2 fixes (findings 20 to 24)

- **20.** The four table restore cases no longer call `persistDoc` after
  `restoreVersion`; they assert the committed row, its latest `rev` and the
  version body at once. Added: an inserted-row case, an added-view case,
  column-order and unrelated-cell checks, and a later-flush check that the
  removed change does not come back. A board restore-into-an-open-room case
  was added to `collabBoards`.
- **21.** The `contentSafety` retry test now makes a real persistence failure
  (a temporary `CHECK (false)` on `page_content`), keeps the room loaded, and
  observes the retry commit after the failure is removed. The CRLF snapshot
  invariant is tested again: a stored snapshot that holds `\r` is normalized
  when a room opens.
- **22.** Restored assertions: slug rename's post-operation version count, rev
  and body; free-name rename's exact whole-canvas equality and exact version;
  sidecar tag renames' version/rev/body for both pages; table/form own-property
  reindex now happens in production (`rewriteTableFormFrontmatter`), so
  `tagLifecycle` no longer supplies it; descendant content row paths, revs and
  versions for move/rename and delete/restore; the purge test's "the trash file
  existed" prerequisite (polling the mirror); the canvas-to-board conversion's
  version and body; exact foreign-frontmatter equality in `storage.test`;
  `obsidianVault`'s 20-second timeout is listed under "Known rewrites" rather
  than silently raised.
- **23.** `server/gitNativeRetained.test.ts` restores the retained cases as
  row-boundary tests: icon/cover set-clear-preserve (non-live and live), doc
  order (and its no-op), a client across a restart without duplication, the
  first bind's committed snapshot, `_templates/` hidden from the tree but
  present in `listTemplates`, and page metadata across a body write and a
  rename. Remote URL validation and `connectSpaceToRepo` are listed as
  deferred to layer 2+3; Git sync/fetch/history cases stay deleted with those
  modules.
- **24.** The verify skill's coverage list now names every production file that
  implements a modeled transition, including `server/content/docYDoc.ts`,
  `server/tables/core.ts`, `server/routesLive.ts`, `server/trash/folders.ts`
  and `server/content/pagePath.ts`. The sync commit is bound at the end of
  this round to the commit that contains these code changes.

### Rewritten tests, fix round 1

| Test | Old assertion | New assertion |
|---|---|---|
| `contentSafety` retry | a successful `persistDoc` proves the snapshot | a real UPDATE failure (temporary CHECK) leaves the room live; the retry commits the text after the failure is removed |
| `contentSafety` CRLF | LF-only non-live write and open | also: a committed snapshot holding `\r` opens normalized |
| `collabTables` four RESTORE cases | `restoreVersion`, then a test-supplied `persistDoc` before reading | the row and its explicit version agree immediately; a later flush keeps the restored state |
| `collabTables` RESTORE insertion / added view | deleted with the file-case rewrite | new cases at the restore boundary (inserted row and added view removed) |
| `collabBoards` | no restore-into-an-open-room case | added: row/version/body immediately, live room and a later flush hold the version |
| `slugRename` "one dedicated commit" | `expect(beforeHistory).toBeDefined()` (read before the rename) | post-rename version count + 1, version rev = row rev, version body = row body |
| `slugRename` "never changes the page id" | read the mirror file immediately | read the committed row body |
| `freeNameRename` canvas | two substring checks | the whole canvas, with only the two paths changed |
| `freeNameRename` canvas version | `versions.length > 0` (the create's version) | latest version rev = row rev and body = row body |
| `propertiesNonDoc/sidecars` | `versions.length > 0` for each page | latest version rev/body equals each page's committed row |
| `tagLifecycle` | the test called `reindexSavedPage` itself after the write | production `rewriteTableFormFrontmatter` reindexes the own properties |
| `moveRenameKeepsChildren` | index paths only | descendant row path, rev + 1 and version rev for rename and move |
| `deletePageKeepsChildren` | index ids only | restored parent and descendants have live rows and versions |
| `trash/cases/access` purge | no prerequisite | the trash file existed (polling the mirror) before the purge |
| `canvasPages/mcp` conversion | board title/path only | also the board row body and latest version rev |
| `storage.test` foreign frontmatter | substring checks | exact `title`, `tags` and `id` from the frontmatter |
| `forms/service` paired table gone | deleted a file and rescanned to "lose" the page | deletes the table through the product (a file delete no longer deletes a page) |

Known rewrites kept as they are: `obsidianVault`'s 20-second timeout (listed
above); `spaceAppearance`/`propertyTypes` commit/change-set checks (settings
are not page bodies; their file/API content checks remain);
`movePageLinks`/`lightFootprint` Git commit/count checks (Git tracking is
removed; their row/content checks remain; light-footprint external-move
identity is a layer 2+3 item); `shareCollab`/`replaceFilePage` Git attribution
and binary history checks; `assetMode`'s "Git-tracked" assertion (file
existence fits the removal); the trash lifecycle's embedded-id expectations
(the restore contract gives fresh node ids, amendment D3/V1/S4); the fixed
`settle` waits in `collabBoards` (400 ms) and two create-mirror waits in
`collabTables` (300 ms) still do not prove convergence — they are reported,
not silently kept.

### End checks

| Command | Result |
|---|---|
| `npm run typecheck` | PASS (`tsrs` for both projects) |
| `npm test -- --maxWorkers 2` | 2 failed, 5431 passed, 5 skipped. Failures: `server/gitTree.test.ts` TTL (known baseline) and `server/graph.test.ts` performance smoke (1686 ms against its 1500 ms ceiling, under a host load average of 16.7 to 40; the graph code is untouched). An earlier direct run also showed `lightFootprint` failing under the same load; it passed 9/9 alone. |
| `bash tla/page-write-order/check.sh` | Instances and every mutant PASS; `in sync with 74388dd`. |
| `npm run gate:content-store -- --only B,W,D,V,S` | PASS: 64/64, no RED, PARKED or BUDGET (13.3 min). |
| `npm run gate:content-store -- --only F` | PASS: 16/16, no RED, PARKED or BUDGET. |
| `npm run gate:content-store -- --regressions --only R1` | authz, authz-http, authz-sockets and authz-scale PASS; offline-ids RED (known case 16: the canvas fixture needs the parked repository import); the auth and pele-export cases reached the invocation's 20-minute BUDGET. |
| `npm run gate:content-store -- --regressions --only R2` | RED only for the `graph` performance smoke (1686 ms vs 1500 ms under load); `gitTree` TTL is the allowed baseline. Full suite: 2 failed, 5431 passed, 5 skipped. |
| `npm run gate:content-store -- --regressions --only R3,R4` | PASS: R3 1/1, R4 1/1 (after the sync commit was bound). |
| `npm run gate:offline-ids` (3 runs before the merge) | 16/17 every run. Case 16 failed every run (the parked repository-import canvas fixture). Case 03, the flaky case finding 1 targeted, passed all three runs. |
| `npm run gate:offline-ids` (once after merging `feat/content-gates`) | 17/17 PASS; case 16 passes with the board-id rewrite (`b683221`). |

The full content-store gate is run as five invocations because one invocation
reaches the gate's fixed 20-minute budget (BUDGET, not a product failure).

### The repository commit hook, resolved by an approved split

The global pre-commit hook (`~/.config/git/hooks/pre-commit.d/token-limit`)
refuses any agent-authored file over 5000 tokens that is new or grew. The
coordinator authorized the smaller form of the hook's own remedy: move
cohesive parts into new sibling files until every grown file is no larger than
at `bcfeeaf`, with new files under 3500 tokens and no re-export shims.

Moved out of `server/collab.ts`: `createDebouncedWriter`, the room text
normalization, the backup writer, the snapshot read/merge/store, the Yjs engine
selection, the offline-create decoder, the retry policy and the Git conflict
marker. Moved out of `server/storage.ts`: the derived writers
(`updateTableDoc`, `restoreFormWhole`, `reindexTextPageFromRow`), the asset
writers and asset-mode setter, the file-name helpers, the path guards, the
connection-failure test and the orphan-temp cleanup. The asset routes moved to
`server/routesAssets.ts`. The new test cases moved to
`collabBoardsRestore.test.ts`, `collabTablesRestore.test.ts` and
`storageFrontmatter.test.ts`; the board fixture is shared. The trash path
mapping and sidecar write moved to `trash/restoreSupport.ts`; the Confluence
small helpers moved to `confluenceImportHelpers.ts`.

No behaviour changed: typecheck passes and the affected test files pass (see
the commands below). The code is committed as `74388dd` ("Fix the layer 1
review and split the oversized modules"); the verify skill is bound to it as
`5741621`. `feat/content-gates` was merged as `e24bd97`; it adds the offline-ids
board-id rewrite (no `server/` or `db/` change).

### Handoff after this round

- Branch `feat/content-store`, worktree
  `~/.herdr/worktrees/effect-folio/feat-content-store`.
- Committed: `61f8aa3` (the review), `74388dd` (the fixes and module split),
  `5741621` (the verify-skill binding), `e24bd97` (the `feat/content-gates`
  merge) and this report.
- Containers used for the tests: `folio-fix1-pg`, `folio-fix1-redis` (ports
  5491/6391). The gate's own stack cleans itself up.
- The gate report artifact is generated output, not source.

## Fix round 2 (2026-10-24)

Second review: `docs/content-store/LAYER1-REVIEW-2.md`, committed unchanged as
`c36af6b`. Fixed P1: N1, F2, F3, F4, F5, F8, F15, and the wrong-batch part of
F10. Fixed P2: N2, F20, F21, F22, F23, F24. Deferred to layer 2+3 (disk
removed): F9, F11, the file-membership part of F10, and N3 (canvas kind).

| Item | Fix |
|---|---|
| N1 | The two `flushDoc` calls inside structural transactions are gone: the row write is already in the transaction and the room receives it after COMMIT. The move rebase now writes through `editDocBodyWith`, so a save that waits for the transaction's row lock is never awaited by the transaction. |
| F2 | `writeState` puts the room back into `docs` before it retries, so it stays the served room while unsaved; it re-saves edits a reconnecting client makes, waits for connections to leave, and only then lets the dependency destroy the doc. A per-room close promise joins a second close instead of running a second save. |
| F3 | `initDocSnapshot` seeds and stores in one locked transition: if a snapshot appeared after the opener's body read, the room adopts the committed snapshot (its independent seed is cleared); otherwise the locked body re-seeds it. |
| F4 | `boardSnapshotForSvg` turns a payload-free or unreadable SVG into an empty scene and resets the locked snapshot, so the old elements cannot return. |
| F5 | Explicit structured writes use a queue: each successful commit carries one explicit version and resolves its caller; a failed commit rejects that caller while the room keeps retrying. Overlapping explicit writes get one commit each. |
| F8 | The move rebase uses `editDocBodyWith`, so it reads the locked body (and the live room) instead of a precomputed replacement. |
| F10 | `unfenceSpaceContent` selects only rows of that space trash item (`trash_path LIKE <item>/%`); the folder/space source rows are selected `FOR UPDATE` inside the restore transaction. |
| F15 | Base restore always commits and versions, also for an equal body (`restoreBaseWhole`). Table restore commits the whole historical text and its snapshot (`restoreTableBody`). Doc, board, table and form restores rebuild the index from the restored row (`reindexTextPageFromRow`), so title, icon, order and own properties follow the version. |
| N2 | `writeState` settles pending work only (`room.settle()`), so a read-only close commits no rev and no version. |
| F20 | The board restore test now decodes the committed row before and after the later flush and compares its scene with the restored target. |
| F21 | The retry test waits past the 800 ms debounce while the constraint is in place, then drops it: only the retry can commit. |
| F22 | Sidecar tag rename, free-name canvas rename and both descendant move tests now capture pre-operation revs/counts and assert +1 and the grandchild row. The light-footprint order test waits for the asynchronous mirror. |
| F23 | `server/gitHostHooks.test.ts` is restored: a failing global pre-commit hook does not block `commitAll`. `connectSpaceToRepo` remains dead production code and stays deferred to layer 2+3 (named in this report). |
| F24 | The verify coverage list now includes `content/debouncedWriter.ts`, `content/offlineCreate.ts`, `content/roomText.ts`, `content/restoreRoom.ts`, `content/storageHelpers.ts` and `content/gitConflictMarker.ts`. The sync commit is bound to the fix commit. |

### Regression tests watched to fail on `8b32412`

| Item | Test | Failure on `8b32412` |
|---|---|---|
| N1 | `contentWriter` "a rename holding a row lock while a save waits still completes" | test timed out at the bounded 4 s wait (deadlock) |
| F2 | `contentWriter` "the room stays in docs while the save retries, then leaves on commit" | `expected undefined to be Doc{...}` |
| F3 | `firstOpenRace` "a REST write that commits first is the snapshot the room adopts" | `expected '# First\n' to be '# First\n\nB\n'` |
| F4 | `restoreWholeVersion` "a blank force write leaves no live element..." | `expected [ { id: 'el-1', ... } ] to have a length of +0 but got 1` |
| F5 | `contentWriter` "a live table patch rejects when its commit fails..." | `promise resolved "{ meta: ... }" instead of rejecting` |
| F8 | `moveRebase` "a paragraph a PUT commits first survives the rebase" | `expected '# B\n\n[to a](moved/a.md)\n' to contain 'NEW PARAGRAPH'` |
| F10 | `spaceRestoreBatch` "a separately trashed page with the same path survives the space restore" | `expected undefined to be true` (the row was consumed) |
| F15 (base) | `restoreWholeVersion` "a base restore of the current version still makes a rev and a version" | `expected 1 to be 2` |
| F15 (table) | `restoreWholeVersion` "a table restore brings back the historical own properties..." | committed body differed from the stored version body |
| F15 (board) | `restoreWholeVersion` "a board restore brings back the historical title and icon" | `expected 'New title' to be 'Old title'` |
| N2 | `contentWriter` "closing an unedited doc leaves rev and versions unchanged" | `expected '3' to be '2'` |

### End checks (fix round 2)

| Command | Result |
|---|---|
| `npm run typecheck` | PASS (`tsrs`, both projects). |
| `npm test -- --maxWorkers 2` | 1 failed, 5444 passed, 5 skipped. The one failure is the known `server/gitTree.test.ts` TTL. An earlier run also failed `lightFootprint`'s order assertion under load; that test now waits for the asynchronous mirror and passed in the final run. |
| `bash tla/page-write-order/check.sh` | Every instance and mutant PASS; `in sync with b45fbfd`. |
| `npm run gate:content-store -- --only B,W,D,V,S` | PASS: 64/64, no RED, PARKED or BUDGET. |
| `npm run gate:content-store -- --only F` | PASS: 16/16, no RED, PARKED or BUDGET. |
| `npm run gate:content-store -- --regressions --only R3,R4` | R4 PASS. R3 RED: it compares E2E source with `03865f1`, so it flags the files the instructed `feat/content-gates` merge (`e24bd97`) added (`e2e/content-layer23/*.ts` and the offline-ids board-id rewrite). No agent edited those files. |
| `npm run gate:offline-ids` | 17/17 PASS. |

## Fix round 3 (2026-10-24)

Third review: `docs/content-store/LAYER1-REVIEW-3.md`, committed unchanged as
`97dcfd3`. Every open finding is fixed: P1 N1, F2, F3, F5, F8, F15, N4, N5 and
P2 F21, F22, F23. The deferred items stay deferred: F9, F11, the file-membership
part of F10, N3 and the original findings 17 to 19.

| Item | Fix |
|---|---|
| N1 | `flushDocExplicit` inside an `authorization.transaction` persists through that transaction's own client (`persistDoc` reuses it) and never joins an independent save. A save blocked on the transaction's row lock can no longer block the transaction. |
| F2 | The room save owner and close coordinator moved to `server/content/roomSaveOwner.ts`. `closeRoom` re-inserts the room on a later microtask, after y-websocket's synchronous `docs.delete`, and at each retry; it never replaces a different doc. `hasPending` includes a running save, and `roomSaves`/`writers`/`seededDocs` are unregistered only while they still belong to that doc. |
| F3 | A doc room starts empty; `initDocSnapshot` is the one locked transition. It applies `row.ydoc` idempotently on adoption and never tombstones the room first, so a live REST commit survives. |
| F5 | The save owner is registered before `bindTableState`/`bindBoardState`; the update listener attaches after binding. `flushDocExplicit` throws when no owner exists. Structured persistence returns its status: an explicit request succeeds only on `committed` or a genuine no-op `unchanged`; a seatbelt `refused`, `deleted` or `missing` rejects it. |
| F8 | `editDocBodyWith`/`editDocContentWith` build the merged doc (committed snapshot plus live room) first, then read `current` from the merged text and run the transform. |
| F15 | `applyTableReplace` applies the target table's `id`, `version` and `rowIds`, so a restored version keeps its historical row-id mode and its next flush serializes it. |
| N4 | Duplicate ids are checked within each collection (rows, columns, views), not in one combined set. |
| N5 | The base branch of `reindexTextPageFromRow` updates only the title and search text; icon, order, status and cover stay, because no version body holds them. |
| F21 | The retry test waits for the pool's real `[collab] failed to persist page …` report before it drops the constraint, then requires the retry commit. |
| F22 | Both move tests assert the grandchild `page_versions` row. `deletePageKeepsChildren` adds a rollback case: a transaction that throws after `deletePage` leaves the parent and child rows, revs and versions unchanged. |
| F23 | `connectSpaceToRepo` and its only-user Git helpers (`addRemote`, `removeRemote`) are removed, with the stale comment and test line updated. |

### Regression tests, each watched to fail without its fix

| Item | Test | Failure with the fix reverted |
|---|---|---|
| N1 | `contentRoomSave` "a form submission holds the table row lock without waiting on an independent save" | the submission timed out after 6 s (deadlock) |
| F2 | `contentRoomClose` "a failed close save leaves the room served for a reconnect, then commits" | `serverDocs().get(page.id)` was undefined after the real last-disconnect close |
| F3 | `firstOpenRace` "a REST write that commits first is the snapshot the room adopts" | the live room was empty after adoption |
| F5 (bind) | `contentRoomSave` "a request that lands while the table is binding is not acknowledged before it commits" | the row was missing from the committed body (a throw with late registration) |
| F5 (status) | `contentRoomSave` "a live table patch onto a deleted page rejects instead of resolving" | the request resolved |
| F8 | `moveRebase` "a paragraph a PUT commits first survives the rebase" | `NEW PARAGRAPH` was lost from the committed body |
| F15 | `restoreWholeVersion` "a table restore keeps the historical rowIds mode in the snapshot and through a flush" | the room and snapshot still said `rowIds: column` |
| N4 | `contentRoomSave` "a column and a view that share an id do not block table saves" | the save rejected (the combined duplicate set) |
| N5 | `restoreWholeVersion` "a base restore keeps the icon and order that no version body holds" | icon and order were cleared |
| F21 | `contentSafety` retry test | observes the failed save before recovery; it is a test correction, the retry code was already right |
| F22 | grandchild version assertion | verified by skipping the grandchild's `insertVersion`: both move tests fail |
| F23 | removal | typecheck; no caller remains |

Two mirror waits were added where a test read the asynchronous mirror
immediately: `movePageLinks` (the moved board file) and the hostile board title
(`server/storageBoardTitle.test.ts`, extracted from the oversized
`storage.test.ts`). `offlineCreate` waits for its atomic `.tmp` file to leave
the listing before it compares exact file lists.

### End checks (fix round 3)

| Command | Result |
|---|---|
| `npm run typecheck` | PASS (`tsrs`, both projects) |
| `npm test -- --maxWorkers 2` | 1 failed, 5451 passed, 5 skipped. The failure is the known baseline `server/gitTree.test.ts` TTL. |
| `bash tla/page-write-order/check.sh` | Every instance and mutant PASS; `in sync with b1e8fd4` |
| `npm run gate:content-store -- --only B,W,D,V,S` | PASS, exit 0 |
| `npm run gate:content-store -- --only F` | PASS, exit 0 |
| `npm run gate:content-store -- --regressions --only R4` | PASS |
| `npm run gate:offline-ids` | 17/17 PASS (3.8 min) |

R3 was not run: the round's end-check list names R4 only. The authorized
`feat/content-gates` offline-ids case 16 rewrite was already in the tree and its
gate passes every case.

### Handoff after fix round 3

- Branch `feat/content-store`, worktree
  `~/.herdr/worktrees/effect-folio/feat-content-store`.
- Code and tests: `b1e8fd4`; verify-skill binding: `b887ea5` (sync commit
  `b1e8fd4`). Two later test-only commits (`07fc419`, `2a3d2f8`) add mirror
  waits and change no production code.
- The round-3 review is `97dcfd3`; this report commit is the last of the round.
- Test containers `folio-fix3-pg` and `folio-fix3-redis` were removed; `data/`
  and the temporary `.env` were removed before the gates.
- No finding from `LAYER1-REVIEW-3.md` remains open outside the deferred list.

## Fix round 4 (2026-10-24)

Fourth review: `docs/content-store/LAYER1-REVIEW-4.md`, committed unchanged as
`12b1f4a`. All six open findings are fixed: P1 N6, N7, F2, F5, F8 and P2 N8.
The deferred list does not change: F9, F11, the file-membership part of F10, N3
and original findings 17 to 19.

| Item | Fix |
|---|---|
| N6 | `flushDocExplicit`'s transaction branch records the room's update generation, persists through the transaction's own client, then calls `room.consume(seen)`. That clears the dirty generation and cancels the debounce only when no newer edit arrived, so a rolled-back transaction leaves no timer behind. Both the debounce and the retry timer are scheduled through `authorization.withoutTransactionClient`, so a timer never keeps a finished transaction's client. |
| N7 | A failed `initDocSnapshot` now rejects `bindState` instead of being logged and treated as success. `ensureDocSeeded` removes the failed doc from the served map before it rethrows, so the WebSocket handshake is refused and a later connection seeds from the committed row. |
| F2 | A `writeState` call that joins an existing close also re-inserts the served room, on a later microtask (the dependency deletes the entry after every call). A second disconnect during the backoff therefore cannot leave the page unserved. |
| F5 | `persistDoc` returns false for an explicit request when `storage.getEntry` finds no index row (a real delete removes it). A debounced save still treats it as nothing to write. |
| F8 | `editDocBodyWith`/`editDocContentWith` use the merged text whenever the row has a snapshot. The committed body is the fallback only when `row.ydoc` is null, so a valid empty document (all prose deleted) is not replaced by the old body. |
| N8 | `offlineCreate`'s `settled()` throws at its deadline instead of returning a listing that still has a `.tmp` file. The accepted-create check requires the exact final `editor-made.md`, not a substring its temp file also contains. |
| N1 | The N6/N7 work keeps the round-3 bypass readable: `flushExplicit` lives next to the save owner in `server/content/roomSaveOwner.ts`, and `collab.flushDocExplicit` is a thin wrapper. Both P1 findings in this round are about that bypass; moving it does not change its lock or queue rules. |

### Regression tests, each watched to fail without its fix

| Item | Test | Failure with the fix reverted |
|---|---|---|
| N6 | `contentTransactionSave` "a failed form submission cannot persist its first column after rollback" | the committed table had 80 columns after the 1.2 s debounce window |
| N7 | `firstOpenFailure` "the handshake fails, and a later connection seeds the committed body" | the first WebSocket handshake synced (`synced`, not `connection-error`) and the room was trusted |
| F2 | `contentRoomClose` "a reconnect during the backoff joins the unsaved room, not a new one" | `serverDocs().get(page.id)` was undefined after the second close |
| F5 | `contentTransactionSave` "a real delete removes the index row, so the queued explicit save rejects" | the explicit save resolved |
| F8 | `moveRebase` "clearing all prose is not replaced by the committed body during a move" | the old `# B` prose and the rewritten link came back into the committed body |
| N8 | `offlineCreate` helper | test-only: the deadline now throws, and the positive check needs the final file |

The F2 test uses a real `WebsocketProvider` disconnect for A, B and C, and the
N6 test observes the column count after the real 800 ms debounce window. No test
was deleted, skipped or loosened.

### End checks (fix round 4)

| Command | Result |
|---|---|
| `npm run typecheck` | PASS (`tsrs`, both projects) |
| `npm test -- --maxWorkers 2` | 4 failed, 5453 passed, 5 skipped. `server/gitTree.test.ts` TTL is the known baseline. The other three (`canvasPages` light-footprint rename, `collabBoards` Z-ORDER no-churn, `collabTables` SEATBELT (e)) read the asynchronous mirror immediately after its commit; each passes alone on the same code. The host load average during the run was about 18 to 28. An earlier run in this round also failed the `graph` performance smoke (1637 ms against its 1500 ms ceiling); it passes alone. |
| `bash tla/page-write-order/check.sh` | Every instance and mutant PASS; `in sync with 37c6421` |
| `npm run gate:content-store -- --only B,W,D,V,S` | PASS, exit 0 |
| `npm run gate:content-store -- --only F` | PASS, exit 0 |
| `npm run gate:content-store -- --regressions --only R4` | PASS |
| `npm run gate:offline-ids` | 17/17 PASS (2.6 min) |

### Handoff after fix round 4

- Branch `feat/content-store`, worktree
  `~/.herdr/worktrees/effect-folio/feat-content-store`.
- Code and tests: `37c6421`; verify-skill binding: `36b6b4c` (sync commit
  `37c6421`); review: `12b1f4a`; this report commit closes the round.
- `server/content/roomSaveOwner.ts` now also owns `flushExplicit` and
  `structuredPersistOk`; `server/collab.ts` is smaller than at `f49fe3a`.
- Test containers and `data/` were removed before the gates and recreated for
  the last test run; both are removed again at the end.
- No finding from `LAYER1-REVIEW-4.md` remains open outside the deferred list.

### Follow-up: the mirror-race tests (fix round 4b)

The three failures under host load were reads of the asynchronous mirror right
after its commit, not product churn. Each now waits with the throwing helper
(`pollUntil`/`untilFile`, which raises at its deadline), as `07fc419` does:
`canvasPages` waits after the rename and after the move, `collabBoards`
Z-ORDER waits for the setup mirror before its no-churn comparison, and
`collabTables` SEATBELT (e) waits for the setup mirror before its comparison.
The duplicated `waitSynced`/`pollUntil` helpers moved to `server/testWait.ts`.
No production code changed.

Two full `npm test -- --maxWorkers 2` runs after this change gave the same
result each time: 1 failed, 5456 passed, 5 skipped. The one failure is the known
`server/gitTree.test.ts` TTL baseline. Commit `7a59d20`.

## Fix round 5 (2026-10-24)

Fifth review: `docs/content-store/LAYER1-REVIEW-5.md`, committed unchanged as
`96bfbda`. Both open findings are fixed: P1 N6 and P2 N9.

| Item | Fix |
|---|---|
| N6 | A table write inside an authorization transaction no longer mutates the live room before COMMIT. `editTableDoc` builds the patch on the LOCKED committed snapshot in `page_content`, writes body + snapshot + version through the transaction's client, and publishes the committed snapshot into the room in its `afterCommit` hook. A rollback therefore leaves neither the failed schema change nor a cleared dirty flag. `tables/core.loadDoc` reads the staged row inside a transaction, so a later patch in the same transaction sees the earlier one and the hard-limit check still fires. `flushExplicit`'s transaction branch consumes the generation in `afterCommit`, not before it (the save-owner contract for any remaining transaction caller). |
| N9 | `ensureDocSeeded` destroys the failed `WSSharedDoc` after removing it from the served map. Its `Awareness` interval (registered on the doc's `destroy` event) is cleared, so repeated failed opens no longer retain rooms and timers. |

`persistTableDoc` moved to `server/content/tablePersist.ts` with its helpers
bound at call time; `server/collab.ts` is smaller than at `6a0d678` and the
200-byte-per-file growth guard stays satisfied. The function body and its
seatbelt/duplicate rules are unchanged.

### Regression tests, each watched to fail without its fix

| Item | Test | Failure with the fix reverted |
|---|---|---|
| N6 (rollback keeps a user edit) | `contentTransactionSave` "a pending user cell edit survives the rollback, and the failed column does not" | the committed table gained the rolled-back system column (with the old room-mutating path) |
| N6 (round-4 case) | `contentTransactionSave` "a failed form submission cannot persist its first column after rollback" | still 79 columns and unchanged rev/version |
| N9 | `firstOpenFailure` "the handshake fails, and a later connection seeds the committed body" | the CJS `Y.Doc.destroy` spy was not called for the abandoned room |

The N6 test edits a live cell, submits the form-like transaction (79 columns,
first system column reaches 80, second is rejected at 81), lets the rollback
and the room's own debounce complete, and requires both the typed cell and the
79-column schema in the committed row. The N9 test spies on the CJS
`Y.Doc.prototype.destroy` used by y-websocket's `WSSharedDoc`, which is the
object whose `Awareness` interval must be released.

### End checks (fix round 5)

| Command | Result |
|---|---|
| `npm run typecheck` | PASS (`tsrs`, both projects) |
| `npm test -- --maxWorkers 2` | 1 failed, 5457 passed, 5 skipped. The failure is the known `server/gitTree.test.ts` TTL baseline. |
| `bash tla/page-write-order/check.sh` | Every instance and mutant PASS; `in sync with e74ab03` |
| `npm run gate:content-store -- --only B,W,D,V,S` | PASS, exit 0 |
| `npm run gate:content-store -- --only F` | PASS, exit 0 |
| `npm run gate:content-store -- --regressions --only R4` | PASS |
| `npm run gate:offline-ids` | 17/17 PASS (2.6 min) |

### Handoff after fix round 5

- Branch `feat/content-store`, worktree
  `~/.herdr/worktrees/effect-folio/feat-content-store`.
- Code and tests: `e74ab03`; verify-skill binding: `2b273a2` (sync commit
  `e74ab03`); review: `96bfbda`; this report commit closes the round.
- `server/content/tablePersist.ts` owns `persistTableDoc`;
  `server/content/roomSaveOwner.ts` owns the save owner and the explicit flush.
- Test containers, `data/` and the temporary `.env` are removed.
- No finding from `LAYER1-REVIEW-5.md` remains open outside the deferred list.

## Fix round 6 (2026-10-24)

Sixth review: `docs/content-store/LAYER1-REVIEW-6.md`, committed unchanged as
`a72afd9`. Its one new P1 finding, N10, is fixed.

| Item | Fix |
|---|---|
| N10 | A transaction's table working state is now the LOCKED committed row merged with the live room's pending history, in BOTH the read and the write. `server/content/tablePersist.ts` gains `readTableWithPending` (used by `tables/core.loadDoc` inside an authorization transaction) and `writeTableInTransaction` (formerly the branch in `collab.editTableDoc`). The writer merges the live update into the staged doc, applies the patches, and publishes only after COMMIT. A pending client column with the same semantic id as a system column is therefore seen by `ensureSystemColumns` and reused, not inserted twice; the duplicate-id guard remains as a backstop. The room is never mutated before COMMIT. |
| N6/N9 | Unchanged from round 5; the transaction read/write move keeps the after-COMMIT publication and the failed-room destroy. |

The transaction branch moved out of `server/collab.ts` into the existing lazy
`tablePersist.ts` module, which now imports the table helpers statically (the
module is only loaded lazily from `collab.ts`, so there is no top-level cycle).
`server/collab.ts` is smaller than at `e01221e`.

### Regression test, watched to fail without its fix

`contentTransactionSave` "does not fork the submitter column into duplicate
ids": a paired form's table has a live room whose pending column is `submitter`
(id `submitter`), then a valid submission commits inside its authorization
transaction. The test requires one `submitter` column in the live room, a
successful next room save, and one submitter column plus the submitted row in
the committed table. With the row-only read and row-only staged writer, the
live assertion saw two submitter columns.

### End checks (fix round 6)

| Command | Result |
|---|---|
| `npm run typecheck` | PASS (`tsrs`, both projects) |
| `npm test -- --maxWorkers 2` | 1 failed, 5458 passed, 5 skipped. The failure is the known `server/gitTree.test.ts` TTL baseline. |
| `bash tla/page-write-order/check.sh` | Every instance and mutant PASS; `in sync with 654d640` |
| `npm run gate:content-store -- --only B,W,D,V,S` | PASS, exit 0 |
| `npm run gate:content-store -- --only F` | PASS, exit 0 |
| `npm run gate:content-store -- --regressions --only R4` | PASS |
| `npm run gate:offline-ids` | First run 16/17: case 03, the known flaky marker test, received `GATEAFTERTD4EW` without its final character inside the settle window under load. Rerun: 17/17 PASS. |

### Handoff after fix round 6

- Branch `feat/content-store`, worktree
  `~/.herdr/worktrees/effect-folio/feat-content-store`.
- Code and tests: `654d640`; verify-skill binding: `41af1cd` (sync commit
  `654d640`); review: `a72afd9`; this report commit closes the round.
- `server/content/tablePersist.ts` owns `persistTableDoc`,
  `readTableWithPending` and `writeTableInTransaction`.
- Test containers, `data/` and the temporary `.env` are removed.
- No finding from `LAYER1-REVIEW-6.md` remains open outside the deferred list.
