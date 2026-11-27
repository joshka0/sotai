---
name: verify-page-index
description: Check the page index protocol (ADR 0025) with TLA+: the design instances and mutants, the findings at the sync commit, and the source sync guard.
---

# Verify page index

Run from the repository root:

```sh
bash tla/page-index/check.sh
```

The script runs every instance, then every mutant, then compares the covered
source with the sync commit. It uses TLC 1.7.4, verifies the jar digest and
runs one worker. Logs and formatted traces go to `tla/page-index/.run/`.

The checker claims `.run.lock` before it touches shared scratch. A second
invocation exits 1. Wait for the owning checker to finish; keep its lock.

Exit 0 means every instance passes, every mutant fails with its expected
error, and the source is in sync. Exit 1 means a model or tool failure, or a
mutant that no longer fails. Exit 2 means stale source.

## What each file checks

`PageIndex.tla` and the modules it extends have two protocols.
`Protocol = "main"` (`IndexMain.tla`) is the code at `5a56945`, before
phase 2. `Protocol = "design"` (`IndexDesign.tla`) is the protocol of ADR
0025, which the code at the sync commit implements.
`IndexState.tla` holds the state and the abstractions; `IndexRename.tla`
holds the rename, `IndexDelete.tla` the deletion (design only) and
`IndexRead.tla` the metadata reader. `writer-inventory.md` lists every
content and index-column writer that phase 2 must change.

- `Design*.cfg`: the design passes every property.
- `Main-*.cfg`: properties that hold at `5a56945`. Each one records a
  review finding that does not reproduce.
- `counterexamples/`: the eight failures at `5a56945` (traces) and their
  configurations (`counterexamples/configs/`). History: phase 2 removed that
  code, and `check.sh` does not run them.
- `mutants/*.cfg`: the design with one rule broken. Each one must fail.

Properties:

- `IndexCoherent`: a `pages_index` row and the page's derived rows hold one
  revision, and `indexed_rev` names it.
- `IndexCoherentAtRest`: the same, when no index work for the page runs.
- `IndexMonotonic`: the index of a page never goes back to an older revision.
- `ReadCoherent`: one metadata response holds one revision.
- `NoDeadlockAbort`: Postgres never aborts a transaction for a lock cycle.
  TLC's deadlock check covers a stall on the connection pool.
- `EventuallyConsistent`: once writes stop, every page's index matches its
  latest committed content, link resolution and stored fragments included.

## Bind the steps to source

`tla/page-index/source-review-design.md` maps each code boundary at the sync
commit to a design step and states the abstractions.
`tla/page-index/source-review-main.md` does the same for the main protocol at
`5a56945` and checks each reviewer finding against it.

Values read from the source: pg-pool 3.14.0 defaults `max` to 10; the pool in
`server/db/pool.ts` sets `connectionTimeoutMillis: 5000` and no `max`. The
model uses `PoolSize = 2` or `3`: a stall needs as many waiters as
connections, and the order of steps is the same for any size. The model keeps
waiting without a timeout, so TLC still reports a stall. `MaxAttempts = 2`
and `ParseCap = 2` are smaller bounds than `MAX_ATTEMPTS = 3`
(`indexV2/indexPage.ts`) and `PARSE_CAP = 3` (`indexV2/sweeper.ts`).

## Bounds and assumptions

Two pages, `a` and `b`. `b` links to `a` with a fragment; some instances add
a link from `a` to `b`. Two or three writers, each commits once. At most one
rename or one deletion, one reader, one or two sweepers with durable claim
leases, at most two failed index steps, and one page whose body stops parsing. `pages_index` locks have the
modes `FOR KEY SHARE`, `FOR NO KEY UPDATE` and `FOR UPDATE`. `PhysOrder`
gives every multi-row statement one lock order; SQL does not enforce it. The model assumes a database that
recovers, Postgres row locks with deadlock detection, and READ COMMITTED
statement snapshots. It does not prove Markdown parsing, link classification,
search ranking, authorization, OCR or blob storage.

## Keep the model in step

Phase 2 is bound: `source-review-design.md` at `4d850cc`. When covered code
changes:

1. Read every covered change from the sync commit against the design steps.
2. Change a step only to match a possible order in the code. Do not weaken a
   property or remove a mutant.
3. Run the script. Every instance must pass and every mutant must fail.
4. Set the sync commit to the checked product commit in a separate
   verification commit, and run the script again for `in sync`.

If a trace step can happen in the code, report a product bug. If it cannot,
correct the model and explain the mismatch. Do not move the binding only to
silence the stale-source exit.

Sync commit: `991c6908` (rebind 2026-11-18 for the decision not to rewrite stored markers: independent source audit
`tla/page-index/source-review-991c6908.md`, no model change. Previous sync `b6343354`: Codex delta audit
`tla/page-index/source-review-b6343354.md`, agy second review `tla/page-index/source-review-b6343354-second.md`
(APPROVE). Before it `32386683`, from the 2026-11-17 rebind of `652dca22`: audit
`tla/page-index/source-review-32386683.md`, second review `source-review-32386683-second.md`, six moved files added to
coverage.)

<!-- coverage:start -->
- `server/indexV2/indexPage.ts`: the compare-and-set writer, `indexAfterCommit`, `scheduleIndex`, `indexCommittedPages`
- `server/indexV2/indexRun.ts`: run deadline, one client per run, guarded COMMIT
- `server/indexV2/sweeper.ts`: claim lease, failure record, parse cap
- `server/indexV2/dirty.ts`: dirty and due conditions
- `server/indexV2/derive.ts`: derivation with no transaction open
- `server/indexV2/deriveKind.ts`: derivation per kind
- `server/indexV2/deriveWorker.ts`: derivation worker
- `server/indexV2/store.ts`: `readGenerations`, `resolveOwnLinks`
- `server/indexV2/pageMeta.ts`: `writePageRows`
- `server/indexV2/read.ts`: `getPageMetadata` (one snapshot), fragment checks at read time
- `server/content/pageContent.ts`: `writePageContent`, `CONTENT_COMMIT`, `markPageDeleted`, `createContentRow`, `restoreContentRow`
- `server/content/savedPage.ts`: the answer read after the index
- `server/content/moveContent.ts`: `moveContentPaths`, `moveTreeFiles`
- `server/content/relink.ts`: `rewriteLinksAfterMove`, `rebaseMovedLinks`
- `server/content/indexRow.ts`: `insertIdentityRow`
- `server/content/newTextPages.ts`: identity rows of created pages
- `server/content/binaryPages.ts`: `uploadFilePage`, `replaceBinaryContent`
- `server/content/pageOrderIcon.ts`: order and icon setters
- `server/content/derivedWrites.ts`: table and form writes
- `server/content/restoreRoom.ts`: room restore
- `server/content/restoreVersion.ts`: version restore
- `server/content/rename.ts`: rename
- `server/content/tablePersist.ts`: table room save
- `server/content/boardPersist.ts`: board scene save
- `server/content/roomSnapshot.ts`: snapshot-only writes
- `server/content/fixture.ts`: test fixture index writes
- `server/collab.ts`: `persistDoc`, `editDocBodyWith`, `editDocContentWith`
- `server/storage.ts`: body writers, copy, page and space delete, space creation
- `server/properties.ts`: property save callbacks inside `writePageContent`
- `server/propsSidecar.ts`: `updateSidecarText`
- `server/propertyTypes.ts`: `readDeclaredTypes`
- `server/spaceAppearance.ts`: `readSotaiText`, `space_files` writes
- `server/propertiesNonDoc/tablesForms.ts`: table and form property saves
- `server/tags/rename.ts`: tag rename
- `server/trash/storeRows.ts`: `trashRows`
- `server/trash/folders.ts`: `trashFolder`
- `server/trash/restoreRows.ts`: restore from trash
- `server/trash/restoreText.ts`: text restore
- `server/trash/service.ts`: space restore
- `server/assetPublish.ts`: generation bump after an asset publication
- `server/ocr/store.ts`: `finishOcrJob`
- `server/markdownImport/commit.ts`: import batches
- `server/routes.ts`: metadata route, binary order and icon
- `server/pagePutRoute.ts`: `PUT /api/pages/:id`
- `server/shutdown.ts`: index runs stop before the pool ends
- `server/db/pool.ts`: `query`, `withTransaction`, the pool
- `server/authorization/store.ts`: `transaction`, generation bump, post-commit index
- `db/migrations/001_init.sql`: `pages_index` unique `(space_slug, path)`
- `db/migrations/042_index_v2.sql`: index tables
- `db/migrations/064_page_index_consistency.sql`: dirty state, generations, link columns
- `server/db/transactionContext.ts`
- `server/db/afterWriteCommit.ts`
- `server/content/roomWriteMode.ts`
- `server/authorization/stateLoad.ts`
- `server/pageIndexRoutes.ts` (moved handler or copy path, added 2026-11-17, JOS-53)
- `server/pageRoutes.ts` (moved handler or copy path, added 2026-11-17, JOS-53)
- `server/pageStructureRoutes.ts` (moved handler or copy path, added 2026-11-17, JOS-53)
- `server/pageHistoryRoutes.ts` (moved handler or copy path, added 2026-11-17, JOS-53)
- `server/spaceRoutes.ts` (moved handler or copy path, added 2026-11-17, JOS-53)
- `server/content/copiedContent.ts` (moved handler or copy path, added 2026-11-17, JOS-53)
<!-- coverage:end -->

## Target merge source review

See `tla/source-sync-target-merge-main-2026-11-10.md` for the reviewed covered changes. The modeled steps, bounds and obligations remain unchanged. Fresh guard receipts are required at this source head.

## Target verification pending

The current-head full attempt was interrupted when the shared Orb container was recreated. The Docker runner exited 137 before its 19-minute limit; no complete guard result was captured. The target source review is complete, but the sync marker retains the previous source. No current-head pass or completed rebind is claimed. All models, bounds, properties and mutants remain unchanged.
