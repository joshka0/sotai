# Second formal review: page index rebind at `32386683` (JOS-53)

Independent review of [source-review-32386683.md](source-review-32386683.md) against the TLA+ model (`tla/page-index/*.tla`), ADR 0025 (`docs/adr/0025-page-index-consistency.md`), and the target source at `32386683` before advancing the sync marker in `.claude/skills/verify-page-index/SKILL.md` from `652dca221eba169f7690a9de7c0c9fef7b633a4b`.

Evidence basis: independent diff and source inspection of the 47 changed covered files (`git diff --name-only 652dca22 32386683 -- <coverage list>`) and the 6 newly added coverage files; plus the dev box TLC run at `32386683` (all 10 instances pass, all 13 mutants caught by their named properties, `STALE` only for the changed covered files).

## Per-group assessment

### 1. Blank-line and comment-only files (20 files) — **Agree**

Verified with `git diff -w -B 652dca22 32386683` and non-blank filtering across:
`server/assetPublish.ts`, `server/content/boardPersist.ts`, `server/content/derivedWrites.ts`, `server/content/fixture.ts`, `server/content/moveContent.ts`, `server/content/newTextPages.ts`, `server/content/relink.ts`, `server/content/rename.ts`, `server/content/restoreVersion.ts`, `server/content/roomSnapshot.ts`, `server/content/savedPage.ts`, `server/indexV2/derive.ts`, `server/indexV2/deriveKind.ts`, `server/indexV2/indexRun.ts`, `server/indexV2/pageMeta.ts`, `server/indexV2/read.ts`, `server/indexV2/store.ts`, `server/ocr/store.ts`, `server/propertiesNonDoc/tablesForms.ts`, `server/trash/storeRows.ts`.

All executable statements, SQL queries, lock modes, and transaction boundaries are unchanged; the only non-whitespace diffs are doc/comment product renames (`Folio` -> `Sotai`, MCP tool names).

### 2. Authorization and SQL transaction context (`server/authorization/store.ts`, `server/authorization/stateLoad.ts`, `server/db/pool.ts`, `server/db/transactionContext.ts`, `server/db/afterWriteCommit.ts`) — **Agree**

- `server/authorization/store.ts`: `tx.active` is cleared before `COMMIT` (`:142`) and in `finally` (`:155`), preventing stale async continuations from using a released client via `activeContext()`. Nesting with `personalTransactionClient()` or `sqlTransactionClient()` is refused before entering the queue (`:124`). `space_index_gen` is bumped last before guarded `COMMIT` (`:145-148`), `client.release()` runs in `finally`, and `indexCommittedPages` / `wakeSweeper` run only after `await run` (`:163, :165`). `withoutTransactionClient` exits SQL, run-write, and credential contexts (`:174-176`).
- `server/authorization/stateLoad.ts`: pure extraction of `read` and `load` from `authorization/store.ts`; connection lifetime and `REPEATABLE READ` snapshot are unchanged.
- `server/db/pool.ts`, `server/db/transactionContext.ts`, `server/db/afterWriteCommit.ts`: `inSqlTransaction` sets `current.active = false` before `commit()` and in `finally`; `runTransaction` refuses nesting when `activeTransactionClient()` is set; `query()` reuses `activeTransactionClient()` before touching the pool. While exposing `sqlTransactionClient()` through `AsyncLocalStorage` is an ambient client mechanism not described in the original ADR 0025 R6 wording, it preserves `TxClientOnly` (single connection per transaction, no second pool connection in `apply` callbacks, no post-release client use).

### 3. Collab and staged table/board writes (`server/collab.ts`, `server/content/tablePersist.ts`, `server/content/roomWriteMode.ts`) — **Agree**

- `replaceTableInRoom` and `editTableDoc` in `server/collab.ts` now both route through `writeTableInTransaction` (`server/content/tablePersist.ts`), which executes under `content.writePageContent(..., { collabFlush: true, index: 'wait' })`.
- `editBoardScene` broadens staging via `shouldStageRoomWrite()` (`server/content/roomWriteMode.ts`) to select `writeBoardSceneCommitted` (`writePageContent(..., { collabFlush: true, index: 'wait' })`); the alternate path still flushes explicitly after commit. Both paths preserve `WLockC`/`WCommit` before `IndexStep`.

### 4. Artifact kind and binary/content/restore paths (`server/content/binaryPages.ts`, `server/content/indexRow.ts`, `server/content/pageContent.ts`, `server/content/pageOrderIcon.ts`, `server/pagePutRoute.ts`, `server/propsSidecar.ts`, `server/trash/restoreRows.ts`) — **Agree**

- `server/content/binaryPages.ts`: `uploadFilePage` creates `pages_index` + `page_content` (`rev = 1`, `indexed_rev = 0`), calls `noteContentCommit` and `noteSpaceChange`. `replaceBinaryContent` locks `page_content FOR UPDATE` (`:76`), updates `page_content` with `CONTENT_COMMIT` (`:99`), updates `pages_index` (`:101`), calls `noteSpaceChange` on path change (`:103`), and calls `noteContentCommit` (`:105`).
- `server/content/indexRow.ts`, `server/propsSidecar.ts`, `server/pagePutRoute.ts`, `server/content/pageOrderIcon.ts`: adding `'artifact'` extends existing authoritative identity/presentation/sidecar handling. `setBinaryPageOrder` and `setBinaryPageIcon` use `setIndexOnlyField` (`page_content FOR UPDATE` then `pages_index FOR NO KEY UPDATE`, preserving R5).
- `server/content/pageContent.ts`: `insertVersion` adds `author_id` and `artifact_sha256` on the supplied client; `restoreContentRow` carries `artifact_sha256` and `ownsPresentation` for `'artifact'`, keeping `indexed_rev = 0` and `noteContentCommit`. `writePageContent` and `markPageDeleted` have blank-line changes only.
- `server/trash/restoreRows.ts`: selects `artifact_sha256` under `FOR UPDATE`, passes it to `restoreContentRow`, transfers `page_versions` to the new id on the transaction client, and calls `noteSpaceChange(space)`.

### 5. Indexer and sweeper (`server/indexV2/indexPage.ts`, `server/indexV2/sweeper.ts`) — **Agree**

- `server/indexV2/indexPage.ts`: `writeIndex` reads `c.artifact_sha256` under `FOR UPDATE OF c` (`:83-85`) and reads `html_artifact_blobs.size` on the same `db` (`:133-136`) before `writePageRows` and the single `UPDATE pages_index` + `indexed_rev = rev` (`DCommit`). Lock order (`DLockC`, `DCheck`, `DLockI`, `DGen`, `DTargets`, `DKeyShare`, `DLockL`, `DCommit`) is unchanged.
- `server/indexV2/sweeper.ts`: `sweepOne` wraps `sweepClaim` in `withUnitSpan`; claim SQL (`FOR UPDATE SKIP LOCKED`, 45s lease), `recordFailure`, and `PARSE_CAP = 3` are unchanged.

### 6. Storage and space creation (`server/storage.ts`) — **Agree**

- `insertSpaceRow` (used by `createSpace` and `createPersonalSpace` inside `authorizationTransaction`) calls `noteSpaceChange(slug)` before inserting into `spaces`.
- `copyPage` delegates source lock (`readCopyContent`) and row insert (`insertCopyContent`) to `server/content/copiedContent.ts` using `transactionDb()`, keeping `insertIdentityRow`, `insertVersion`, `noteContentCommit`, and `noteSpaceChange(toSpace)`.
- Removal of unused `withDocFileLock` leaves `page_content` row locks as the write serializer.

### 7. Other `No modeled effect` files (`server/content/restoreRoom.ts`, `server/markdownImport/commit.ts`, `server/properties.ts`, `server/propertyTypes.ts`, `server/routes.ts`, `server/shutdown.ts`, `server/spaceAppearance.ts`, `server/trash/restoreText.ts`, `server/trash/service.ts`) — **Agree**

- Changes are product/helper renames, telemetry/audit-retention/reminder shutdown hooks (`stopSweeper` still precedes `closePool`), credential admission exports in `markdownImport/commit.ts`, `.html` suffix handling in `restoreText.ts`, blank lines in `trash/service.ts`, and route extraction out of `server/routes.ts`. None introduce a new index writer or reorder modeled steps.

### 8. Newly added coverage files (`server/pageIndexRoutes.ts`, `server/pageRoutes.ts`, `server/pageStructureRoutes.ts`, `server/pageHistoryRoutes.ts`, `server/spaceRoutes.ts`, `server/content/copiedContent.ts`) — **Agree**

- `server/pageIndexRoutes.ts`: `GET /api/pages/:id/meta` (`:42-49`) performs `requirePageRole(request, id, 'viewer')` and then calls `indexRead.getPageMetadata` (`ROne` single `READ ONLY REPEATABLE READ` snapshot), preserving `ReadCoherent`.
- `server/pageRoutes.ts`: `POST /api/pages` calls `createPageRecorded`; `POST /api/pages/:id/file` calls `replaceFilePage` -> `replaceBinaryContent`. Both commit content before `IndexStep`.
- `server/pageStructureRoutes.ts`: `move`, `copy`, `duplicate`, `rename`, `slug`, and `DELETE` delegate to the existing `authzResources`, `storage`, and `collab` domain writers (`MvLockCa`/`MvLockIa`/`MvLockCs`/`MvCommit`, `DlLockC`/`DlLockI`/`DlSetNull`/`DlCommit`, and `createWrittenPage` -> `copyPage`).
- `server/pageHistoryRoutes.ts`: `POST /api/pages/:id/restore/:sha` delegates to `restoreFilePageVersion` or `restoreVersion`, committing content before indexing.
- `server/spaceRoutes.ts`: `POST /api/spaces` delegates to `authzResources.createSpace`; `POST /api/spaces/:space/file` delegates to `authzResources.createWrittenPage(..., () => binaryPages.uploadFilePage(...))`.
- `server/content/copiedContent.ts`: `readCopyContent` (`:16-25`) locks the source `page_content` row `FOR UPDATE` via `queryOne` (on the active `authorizationTransaction` client); `insertCopyContent` (`:27-29`) writes the new `page_content` row (`rev = 1`, `indexed_rev` default `0`) on the caller-supplied `db`.

## Verdict

**APPROVE** the rebind of `.claude/skills/verify-page-index/SKILL.md` to `32386683` (with the six added coverage files). None of the 47 changed covered files or the 6 newly covered files introduce an execution order missing from `tla/page-index/*.tla` or put `IndexCoherent`, `IndexCoherentAtRest`, `IndexMonotonic`, `ReadCoherent`, `NoDeadlockAbort`, `TxClientOnly`, or `EventuallyConsistent` at risk.
