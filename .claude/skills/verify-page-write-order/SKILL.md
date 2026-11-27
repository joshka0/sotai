---
name: verify-page-write-order
description: Check the Postgres page-write protocol with TLA+, its mutants, and its source sync guard.
---

# Verify page write order

## Frozen-head credential admission repair

Reviewed product: `b4a33f9bf35227909138b06f45ac858f08f460e7`.
`tla/page-write-order/source-review-credential-admission.md` maps this head's explicit client and post-queue refusal.
CredentialRefuse ends a move, delete or untrash after the advisory lock and before its page-row lock.
BegunCompletes permits that refusal. A refused request releases only its own locks and writes no domain state.
The gate has eight instances and 22 mutants. Existing persistence and lock-order properties remain.
Source binding remains pending or stale; the parent owns rebinding after second review.

## Credential transaction admission

Reviewed product: `3d85ebc103d95196c560fb312fa2d2e37e8bcfe2`.
`tla/page-write-order/source-review-credential-admission.md` reviews each changed
covered site and the new common helpers. Coverage retains every previous path
and now checks 84 product paths with the same strict comparison.
No model, configuration, property, bound, fairness assumption or mutant changes.

The baseline passes 7 instances and catches all 19 mutants, then exits 2
for source drift. After binding commit `2ebabcb3`, the synchronized full gate
exits 0 with identical model inputs. Every instance passes and every mutant
is caught. The source guard confirms the product commit above.
Receipts: `tla/page-write-order/receipts/credential-admission/`.
Use one worker. The independent expected-principal model owns credential
revocation, request isolation, socket admission and OAuth registration order.
No Bend proof is claimed by this binding.

## Socket Origin admission

Reviewed product: `d27cb73e4912fb7ffc4eada52b73ace236c8ab23`.
`tla/page-write-order/source-review-socket-origin.md` reviews both changed
covered files. The new Origin refusal precedes identity resolution and room
loading. Accepted work keeps the same persistence order. All 75 product paths,
model inputs, properties, bounds and mutants stay unchanged.

Receipts are in `tla/page-write-order/receipts/expected-principal-origin/`.
The baseline passes seven instances and catches 19 mutants, then exits 2 for
drift. The synchronized full gate exits 0 with one worker and identical model
inputs. This model does not
prove offline ownership, Origin comparison or credential revocation. EP-43's
revoked-session create was RED at that earlier product commit. The credential
admission review above records the later fix and its separate proof scope.

## Expected-principal admission

Reviewed product: `9d1fbf03cc7756a01f9a6320b36ed88fba69a82b`.
`source-review-expected-principal.md` maps each changed boundary under
`tla/page-write-order/`. The precondition refuses work before the modeled write
begins. Accepted work keeps its existing queue, locks, transaction and
publication order. Coverage follows the extracted code and new admission
helpers. No model, property, bound or mutant changes.

The complete baseline passes all instances and catches every mutant, then
exits 2 for source drift. The final synchronized full run exits 0: all
instances pass and every mutant is caught. Its unchanged inputs and logs are in
`tla/page-write-order/receipts/expected-principal-rebind/`. Run the full checker
with one worker. This gate does not prove the expected-principal comparison
or client retirement; the independent expected-principal gate owns those.


## Release merge source review

Reviewed source: `0386796cbe8addbe667996fd99f0d087bbbc29c9`.
`tla/release-0386796-source-review.md` records a per-file transition-order
verdict for all 111 prior-covered files and traces fifteen new/moved writer
or lock dependencies. Twenty covered files changed. This is not a text-only
rebind: the review follows starter/import creation, assistant structured
writes, shared publication, comment locks and restore identities. Coverage
follows the new and moved paths. No modeled ordering violation was found.
Creation, comment state, import batch atomicity and multiple rooms remain
outside this bounded model. The unchanged baseline passes seven instances
and catches all nineteen mutants, then exits 2 for source drift. No model,
property, mutant or bound changes. Receipts record the synchronized rerun.

The checker claims `.run.lock` before it touches shared scratch. A second
invocation exits 1. Wait for the owning checker to finish; keep its lock.


Run from the repository root:

```sh
bash tla/page-write-order/check.sh
```

The script checks every instance and mutant. It then compares the covered
source with the sync commit. It uses TLC 1.7.4, verifies the jar digest, and
runs one worker. Logs go to `tla/page-write-order/.run/`.

Exit 0 means all instances pass, all mutants are caught, and the source is
in sync. Exit 1 means a model or tool failure. Exit 2 means stale source.
When the sync commit is `pending`, the guard searches only `server/` and
`db/` for `page_content` or `page_versions`. Content-store code requires a binding.

## Current scope

The production store has no mirror or disk scan. `PageWriteOrder` and its
modules check one page. `PageTree` checks a parent and one child. Binary
payloads and property text are opaque content values for lock/revision/version
ordering. The model does not prove blob transport, byte headers, YAML parsing,
search indexing, or authorization decisions. The acceptance gates check those
concrete interfaces.

The one-page properties are:

- `NoLostUpdate`, `ReplaceHolds`, `NoDuplicateText`: committed history is kept,
  replaced items stay removed, and independent seeds do not duplicate text.
- `EditCommits`: a room edit commits unless the page is deleted first, or
  a shutdown holds it in a snapshot flagged `ydoc_ahead`.
- `NoResurrection`: deleted content refuses writes.
- `SnapshotMatchesBody`: unless the row is flagged `ydoc_ahead`, the body and
  snapshot share a commit. `SnapshotExtendsBody`: the snapshot always
  extends the body. `AheadSaved`: a flagged page with an open room is saved
  unless the room ends first (rule 3a, restated 2026-10-30 by lead ruling).
- `ExplicitVersions`, `VersionOfBody`, `TimerWaitsQuiet`: explicit writes have
  versions; quiet content gets a version; a new flush restarts the deadline.
- `RestoreHolds`: restore keeps tombstones and commits the selected body.
- `AuthzWithContent`, `BegunCompletes`: structural changes share their
  authorization transaction and begun operations complete.

The tree properties are `TreeRevFollowsPath` and `TreeBegunCompletes`.
They check descendant revision changes and completion under the authz tail.
No mirror, snapshot, version or authz-event property is checked by the tree
instance; the one-page instances check the latter three.

## Bind the steps to source

| Code boundary | Model step and limit |
| --- | --- |
| `writePageContent`: lock, trash check, callback, body/snapshot/rev update, explicit version, commit | `BodyLock`, `BodyCommit`, `Commit`; `FlushLock`, `FlushCommit` |
| `mergeLiveSnapshot` looks up the room under the lock; `publishSnapshot` looks it up after commit | `Base`, `BodyNew`, `RoomApply`. A room opened after the request began participates. Publication keeps edits made after the replacement. |
| `renameDocDirect` / `applyH1Rename` use `editDocBodyWith`; table rename and conversion use `updateTableDoc`; form rename reads the locked body | Ordinary explicit body transformations. The model uses labeled items, not concrete Markdown, table schemas, or metadata. Regression tests check those representations. |
| `initRoomSnapshot` locks the row before it adopts a snapshot or seeds the body; all room kinds use it | `RoomOpenLoad`. First initialization has no independent seed before the lock. Initial snapshot storage does not create a body revision. |
| `createRoomSave` consumes the dirty generation before awaiting; `closeRoom` retains unsaved rooms | `FlushStart`, `FlushFail`, `FlushCommit`, `RoomIdleClose`. Strong fairness assumes eventual database recovery. |
| `noteCommittedFlush` replaces the version job after commit, with its committed rev | `TimerAfterCommit`; `QuietTicks = 1` abstracts one full quiet interval. |
| `writeTimerVersion` locks the row, then checks job identity and revision; failures retain and retry the job | `TimerFires` is the successful insert. Lock waits, discarded stale jobs and failed attempts are stuttering steps. Weak fairness assumes eventual recovery. The deterministic SQL tests check the concrete callback interleavings. |
| `restoreDocBody`, `restoreTableBody`, `restoreBoardBody`, `restoreFormWhole`, `restoreBaseWhole` | `BodyCommit(restore)`, including unchanged bodies. Room restores retain Yjs history. |
| `recordAssignments` inside `writePageContent` after the version insert; `createPage` calls it inside the tail | Part of `BodyCommit` / `FlushCommit` / `StructCommit`. It locks recipient `users` rows `FOR SHARE` and inserts notices; it takes no `page_content` lock and no tail entry. `announceAssigned` runs after commit. |
| Comment transactions lock `page_content` `FOR SHARE`, then a thread | Outside the model's writers: a row lock holder that never enters the tail. A body write waits for it. |
| `writeBoardSceneCommitted` (tool call on a live board) | `BodyCommit` with the room state captured before the lock. Committed state is read under the lock; a later room edit stays in the room. Publication follows COMMIT. |
| Authorization tail precedes subtree row locks; body, path, version and event share one transaction | `TakeFirst`, `TakeSecond`, `StructCommit`; `PageTree` lock/commit steps. The production subtree is selected from rows; the model bounds it to a parent and child. |

Values read from the source for this binding: `WRITE_DEBOUNCE_MS = 800`
(`server/collab.ts`), `VERSION_QUIET_MS = 90_000`
(`server/content/versions.ts`), and retry base `2_000` with cap `60_000`
(`server/content/retryPolicy.ts`). The model abstracts elapsed time. It
checks step order for any positive debounce and quiet interval, not elapsed
milliseconds. The source sync guard covers each file that owns these values.

## Immutable blob publication

`AssetPublication` checks two local writers of the same content hash. An upload
writes a private temporary path, completes the bytes, then renames that path
atomically before publishing its database reference. A concurrent upload can
reuse only a complete public path. `ReferenceHasCompleteBlob` checks this
order. The `blob-partial-publication` mutant exposes the destination while
bytes are incomplete and fails that invariant.

The model assumes atomic same-filesystem rename and identical bytes for the
same content hash. It does not prove filesystem durability after power loss,
SHA-256 collision resistance, or the S3 service. Failed private writes publish
no reference. The deterministic local-write regression checks the concrete
interleaving. S3 failure behavior is checked by the binary gate.

## Bounds and assumptions

Each request starts at most once. `MC.cfg` has two PUTs and a restore;
`MC-mcp.cfg` has MCP and link rewriting; `MC-reopen.cfg` permits one close
and reopen; `MC-structure.cfg` has structural operations; `MC-timer.cfg`
has two edits and flushes. `MC-ahead.cfg` has a REST PUT, one reopen and two
snapshot-only stores (a failed page lookup and a shutdown). `Tree.cfg` has a
parent and child. `Asset.cfg` has two writers. Keep these bounds.

The model assumes one server process, PostgreSQL row locks, a database that
recovers, and progress for begun operations. User edits are not forced. It
models text as sets of labeled items, so it does not prove string order or
structured serialization. It does not prove frontend selection, transport,
authorization decisions, multi-process rooms, disk behavior, or process-crash
recovery of in-memory version jobs.

## OCR source review (2026-10-25)

Compared covered source from `15b243b` through `05d94b2`. Binary upload and
replace retain their content/version transaction. New calls enqueue OCR only
after commit or rebuild a derived index under the same content lock. Restore
keeps its version and revision steps. The extracted download route and index
writer keep the original behavior apart from OCR text and download names.
Startup starts OCR after listen; shutdown stops it before the database pool.
The pre-existing S3 path-style change affects addressing only. Migration 056
adds derived records and does not change content or version rows.

No retained protocol step changes. OCR publication has its own bounded model
in `tla/pdf-ocr/`; this model does not prove OCR or search behavior.

## Keep the model in step

1. Read all changes to the covered files from the sync commit.
2. Compare transaction, lock, retry, room-open and publication boundaries with
   the model. Update steps when the order changes. Do not weaken a property.
3. Run the script. Each mutant must still fail its named property.
4. Commit product changes. Set the sync commit to that checked product commit.
5. Commit the verification update separately and run the script again. The
   final run must say `in sync`.

If a trace step can happen in the code, report a product bug. If it cannot,
correct the model and explain the mismatch. Do not move the binding only to
silence the stale-source exit.

The review cleanup removes comments and unused declarations. The covered
transaction, lock, retry and publication steps are unchanged. The binary-kind
validation message changes outside those steps. No model property is weakened.

Sync commit: `991c6908` (rebind 2026-11-18 for the decision not to rewrite stored markers: independent source audit
`tla/page-write-order/source-review-991c6908.md`, no model change. Start-up no longer runs the B6 rewrite. Previous
sync `b6343354`: Codex source audit `tla/page-write-order/source-review-32386683.md` (90 covered files; A1 reproduced
and fixed by MR !175), addendum `tla/page-write-order/source-review-32386683-addendum.md`, agy second review
`tla/page-write-order/source-review-b6343354-second.md` (APPROVE); coverage gains B1-B6; blob lock order recorded as
a source obligation below.)

SCIM review: `tla/page-write-order/source-review-scim.md`. Access matrix and notice review: `tla/source-review-access-matrix.md`.

Commenter role review (ADR 0021): `tla/source-review-commenter-role.md`.

## Index consistency at `4d850cc`

`tla/page-write-order/source-review-index-consistency.md` reviews the drift
from `21c2431` (ADR 0025 phase 2). Snapshot-only stores of an unsaved room
broke the old `SnapshotMatchesBody`; the lead ruled to restate it (rule 3a).
The model adds `ahead`, `LookupFail`, `ShutdownStore`, the flagged open,
`SnapshotExtendsBody`, `AheadSaved`, `MC-ahead.cfg` and three mutants.
Receipts: `tla/page-write-order/receipts/index-consistency-rebind/`.

## Merge with main at `21c2431`

`tla/page-write-order/source-review-tasks.md`, section "Merge with main at `21c2431`",
reviews the drift from `0386796` to `21c2431`: the tasks branch and the merge
resolutions (migration `062_task_assigned_notifications.sql`, main's
tree-aware `indexPageMeta`, imports, `runAsSaver` in `mcpRoutes.ts`). No
model, property, bound or mutant changes. Baseline at `21c2431`: every
instance passes and every mutant is caught; exit 2 for drift only.
Receipts: `tla/page-write-order/receipts/tasks-rebind/`.

`tla/page-write-order/source-review-tasks.md` reviews every covered change
from `3a74f20`, including main's migrations 058 to 060, the task migration 062, the run-write guards
in `db/pool.ts` and `authorization/store.ts`, task notices in the body
transaction, `replaceYText`, the flush reindex and the extractions. No step
changes order. Receipts: `tla/page-write-order/receipts/tasks-rebind/`.

Historical binding at `3a74f20` (OCR retry migration, 2026-10-25): the only
covered-source change since `05d94b2` is migration 057. It adds OCR
attempts, a deadline and a pending-job index. It does not change page content,
revision, versions, snapshots, authorization events or lock order. The separate
PDF OCR model owns retry state. All seven instances and 19 mutants passed
before this binding update; the stale-source guard correctly rejected 057.

<!-- coverage:start -->
- `server/auth/oauthRegistration.ts`
- `server/auth/betterAuth.ts`
- `server/auth/writeAdmission.ts`
- `server/auth/writeCredential.ts`
- `server/auth/socketAdmission.ts`
- `server/db/transactionContext.ts`
- `server/db/afterWriteCommit.ts`
- `server/content/roomWriteMode.ts`
- `server/auth/identity.ts`
- `server/content/collabUpgrade.ts`
- `server/auth/socketPrincipal.ts`
- `server/auth/expectedPrincipal.ts`
- `shared/expectedPrincipal.ts`
- `shared/ports.ts`
- `server/collab.ts`: `WRITE_DEBOUNCE_MS`, `createDebouncedWriter`, `persistDoc`, the retry block (`bindState`, `writeState`), `flushDoc`, `flushDocExplicit`, `editDocBody`, `editDocBodyWith`, `editDocContentWith`, `applyMarkdownUpdate`, `restoreDocBody`, `restoreBoardBody`, `storeClientSnapshot`, `tableSnapshotFor`, `boardSnapshotForSvg`, `flushAll`, `bindState`, `bindTableState`, `bindBoardState`
- `server/storage.ts`: `writeDocBodyIfChanged`, `writeTableDoc`, `updateTableDoc`, `writeFormDoc`, `writeBoardSvg`, `writeBaseRaw`, `setDocIconCover`, `setDocOrder`, `movePageTracked`, `renamePageSlug`, `deletePage`/`deleteTextPage`, `deleteSpace`, `createPage`/`indexNewTextPages`, `copyPage`, `reindexTextPageFromRow`
- `server/content/pageContent.ts`: `writePageContent`, `lockPageContentRow`, `markPageDeleted`, `createContentRow`, `restoreContentRow`
- `server/content/roomRegistry.ts`: shared y-websocket room map and persistence hooks
- `server/content/liveSnapshot.ts`: `mergeLiveSnapshot`, `publishSnapshot`
- `server/tables/columns.ts`: `updateColumn`
- `server/content/rename.ts`: `renameDocDirect`, `renameTableFile`, `renameFormDirect`
- `server/properties.ts`: `updateSidecarProperties`
- `server/tags/rename.ts`: sidecar property writes
- `server/content/docYDoc.ts`: `replaceDocText`, `docYDocHasText`
- `server/content/roomSnapshot.ts`: `loadSnapshot`, `storeSnapshot`, `storeClientSnapshot`, `initDocSnapshot`, `initRoomSnapshot`
- `server/content/roomSaveOwner.ts`: `createRoomSave`, `closeRoom`, `flushExplicit`, `structuredPersistOk`
- `server/content/tablePersist.ts`: `persistTableDoc`, `readTableWithPending`, `writeTableInTransaction`
- `server/content/restoreRoom.ts`: `restoreDocBody`, `restoreBoardBody`, `restoreTableBody`
- `server/content/debouncedWriter.ts`: `createDebouncedWriter`
- `server/content/offlineCreate.ts`: `decodeClientState`
- `server/content/roomText.ts`: `normalizeEol`, `stripCarriageReturns`
- `server/content/storageHelpers.ts`: `posixParent`, `isUniqueViolation`, `countTrashChildren`
- `server/content/retryPolicy.ts`: `persistRetryDelay`
- `server/content/yjsEngine.ts`: `yEngineFor`
- `server/content/derivedWrites.ts`: `updateTableDoc`, `restoreFormWhole`, `reindexTextPageFromRow`
- `server/content/moveContent.ts`: `moveContentPaths`, `moveTreeFiles`
- `server/content/pagePath.ts`: `readCommittedBody`, `pagePathOccupied`, `uniqueRelPath`
- `server/content/versions.ts`: `VERSION_QUIET_MS`, `noteCommittedFlush`, `cancelVersionTimer`, `schedule`, `writeTimerVersion`
- `server/content/restoreVersion.ts`: `restoreVersion`
- `server/tables/core.ts`: `applyPatch`, `loadDoc`, `restoreTableFromMarkdown`
- `server/routesLive.ts`: `writeBoardSvgLiveAware`
- `server/routes.ts`: move, rename, delete, `POST /api/pages/:id/restore/:rev`, history
- `server/pagePutRoute.ts`: `PUT /api/pages/:id`
- `server/content/docBodySave.ts`: `editDocBody` (REST PUT and MCP body save)
- `server/content/savedPage.ts`: the answer read after the commit
- `server/content/snapshotBody.ts`: the body of a flagged snapshot for a copy
- `server/shutdown.ts`: rooms stop saving; unsaved rooms store a flagged snapshot
- `server/indexV2/indexPage.ts`: the index after the commit (`page_content` lock, no body write)
- `server/mcp/pageWrites.ts`: the update tool
- `server/authorization/resources.ts`: `move`, `renamePage`, `remove`
- `server/authorization/store.ts`: `transaction`
- `server/trash/folders.ts`: `trashFolder`
- `server/trash/restoreText.ts`: `restoreTextPageItem`
- `server/trash/service.ts`: `restorePageItem`, `restoreSpaceItem`
- `server/index.ts`: start-up before `app.listen`
- `db/migrations`: `052_page_content.sql`, `053_page_content_ydoc.sql`, `054_blob_content.sql`, `055_remove_canvas_kind.sql`, `064_page_index_consistency.sql` (`ydoc_ahead`)
- `server/content/binaryPages.ts`: upload, row-locked binary replace, explicit binary versions
- `server/filePages.ts`: binary replace and version restore orchestration
- `server/propsSidecar.ts`: property text writes under the content lock
- `server/content/assetFiles.ts`: tree attachment row publication in the authorization transaction
- `server/assets.ts`: immutable blob write before reference publication
- `server/content/history.ts`: version selection and immutable binary references
- `server/trash/storeRows.ts`: subtree deletion, locked content rows and attachment snapshot
- `server/trash/restoreRows.ts`: row-locked restoration, fresh node ids, versions and blob references
- `server/trash/restoreSupport.ts`: restored path mapping
- `server/authorization/paths.ts`: structural node path updates
- `server/authorization/registration.ts`: new node registration in the caller transaction
- `server/db/pool.ts`: transaction client reuse and rollback
- `server/indexV2/store.ts`: derived rows in the caller transaction
- `server/spaceAppearance.ts`: settings and blob reference transaction
- `server/content/relink.ts`: locked source rewrites, deletion fence, relative link rebasing
- `server/content/roomMerge.ts`: `mergeRoomIntoRow`, the flush merge under the lock
- `server/content/pageOrderIcon.ts`: order and icon body writes
- `server/content/boardPersist.ts`: `writeBoardSceneCommitted`; release source review records the write or lock boundary
- `server/tasks/assignments.ts`: `recordAssignments` in the body transaction
- `server/initialProperties.ts`: initial properties in the first body
- `server/indexV2/pageMeta.ts`: derived rows in the caller transaction; release source review records the write or lock boundary
- `server/starterSpace.ts`: starter pages inside the create-space tail; release source review records the write or lock boundary
- `server/comments/service.ts`: comment transactions; release source review records the write or lock boundary
- `server/comments/store.ts`: `lockLivePage` (`page_content` `FOR SHARE`); release source review records the write or lock boundary
- `server/content/newTextPages.ts`: release source review records the write or lock boundary
- `server/assetPublish.ts`: release source review records the write or lock boundary
- `server/db/runWrites.ts`: release source review records the write or lock boundary
- `server/markdownImport/commit.ts`: release source review records the write or lock boundary
- `server/routesAssets.ts`: release source review records the write or lock boundary
- `server/assetTransfer/complete.ts`: release source review records the write or lock boundary
- `server/notifications/store.ts`: release source review records the write or lock boundary
- `server/confluenceImportRoutes.ts`: release source review records the write or lock boundary
- `server/confluenceImportRunner.ts`: release source review records the write or lock boundary
- `server/pageStructureRoutes.ts` (B1 moved structure routes, added 2026-11-17, JOS-53)
- `server/pageHistoryRoutes.ts` (B1 moved history and restore routes, added 2026-11-17, JOS-53)
- `server/pageRoutes.ts` (B1 moved page create and replace routes, added 2026-11-17, JOS-53)
- `server/spaceRoutes.ts` (B1 moved space create and upload routes, added 2026-11-17, JOS-53)
- `server/pageIndexRoutes.ts` (B1 moved read handlers, added 2026-11-17, JOS-53)
- `server/shareRoutes.ts` (B1 moved share reads, added 2026-11-17, JOS-53)
- `server/searchRoutes.ts` (B1 moved search reads, added 2026-11-17, JOS-53)
- `server/content/copiedContent.ts` (B2 copy read and insert, added 2026-11-17, JOS-53)
- `server/htmlArtifactStore.ts` (B3 artifact blob upsert lock, added 2026-11-17, JOS-53)
- `server/htmlArtifactSettings.ts` (B3 artifact setting, added 2026-11-17, JOS-53)
- `server/htmlArtifacts.pure.ts` (B3 artifact kind decision, added 2026-11-17, JOS-53)
- `server/auth/microsoftSignIn.ts` (B4 provider extraction, added 2026-11-17, JOS-53)
- `server/auth/entraDelegated.ts` (B5 delegated admission recheck, added 2026-11-17, JOS-53)
- `server/sotaiDataMigration.ts` (B6 stored-marker rewrite, not run since `991c6908`; only tests call it)
- `shared/legacyMarkers.pure.ts` (read and save transform for old markers)
<!-- coverage:end -->

## Target merge source review

See `tla/source-sync-target-merge-main-2026-11-10.md` for the reviewed covered changes. The modeled steps, bounds and obligations remain unchanged. Fresh guard receipts are required at this source head.

## Target verification pending

The current-head full guard was not run because the shared Orb container was recreated and its existing workspace 8 mount is unavailable. The target source review is complete, but the sync marker retains the previous source. No current-head pass or completed rebind is claimed. All models, bounds, properties and mutants remain unchanged.

## Artifact blob lock order (source obligation), 2026-11-17

ADR 0045 (amended 2026-11-17) requires every writer to lock the page's `page_content` row before it stores or locks an
artifact blob; the deferred collector of migration 078 locks the blob at COMMIT while holding the page. This model
treats binary content as opaque and has no blob-row lock or collector actor, so it does not prove that order. The
obligation is checked at runtime by `server/content/artifactLockOrder.test.ts` (D1-D6; the replace and import cases
deadlock on the code before the fix). A proof of blob waits would need the writer, the collector and shared blob rows
together (candidate: `quint/artifact-gc`). Source review: `tla/page-write-order/source-review-32386683.md` (A1) and
`tla/page-write-order/source-review-32386683-addendum.md`.
