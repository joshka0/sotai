# Page index source review at `32386683`

Reviewed product: `32386683`. Previous binding: `652dca221eba169f7690a9de7c0c9fef7b633a4b`.
This is step 1 of **Keep the model in step**, independently authored for JOS-53.
The workspace HEAD was `dbd9b30f`; its six later changes concern other verification records only. `git diff 32386683 HEAD` shows no product or page-index model difference. Source locations below name the target product.

## Governing records

- `.claude/skills/verify-page-index/SKILL.md`, read in full: coverage list, step-to-source binding, all properties, bounds, abstractions and rebind sequence.
- ADR 0025, `docs/adr/0025-page-index-consistency.md`, R1–R7: sole CAS writer, read-time fragments, generation invalidation, durable dirty state, lock order, transaction ownership and one metadata snapshot.
- ADR 0026, `docs/adr/0026-page-index-runtime.md`: deadlines, cancellation, claim expiry and retry state.
- `tla/page-index/source-review-design.md`: named steps and the existing moved-revision, pre-index-lock dirty check, failure-accounting and subtree abstractions. `source-review-merge-652dca22.md` records the starting binding.
- All eight model modules: `PageIndex`, `IndexState`, `IndexMain`, `IndexDesign`, `IndexRename`, `IndexDelete`, `IndexRead`, `MC`. `check.sh` supplies the guard and execution contract; it was read, not run.
- Local comments on `writePageContent`, `writeTableInTransaction`, `writeBoardSceneCommitted`, `indexPage`, `authorization.transaction` and `restoreRows` preserve the content-first/publication-after-commit rules. Artifact changes cite ADR 0045; personal space creation cites ADR 0047. These add values and writer entry paths, not another derived-index writer.

## Inventory and method

The literal skill coverage list has 54 paths. Comparing the two named commits changes 47 of them. No covered migration changes. The unchanged covered paths are listed below. Full hunks were compared with their design boundaries; whitespace-insensitive hunks were also read to separate formatting from executable changes. Supporting reads followed extracted route, copy, credential-admission and telemetry calls. No claim is made about unrelated files outside this audit.

Reproduction of the inventory (read-only):

```sh
python3 - <<'INVENTORY'
import re, subprocess
text = subprocess.check_output(['git', 'show', '32386683:.claude/skills/verify-page-index/SKILL.md'], text=True)
section = text.split('<!-- coverage:start -->')[1].split('<!-- coverage:end -->')[0]
paths = re.findall(r'^- `([^`]+)`', section, re.M)
subprocess.run(['git', 'diff', '--name-only', '652dca22', '32386683', '--', *paths], check=True)
INVENTORY
```

Classes use the brief's four choices: **Same AST or no executable change** (blank lines, comments or unchanged moved code), **No modeled effect** (executable values or non-index work change), **Already covered** (a changed entry path still follows existing steps), or **Possible missing order**. “Same AST” here does not claim a parser was run; each such row states the textual evidence. Function rows include formatting-only changes. Module constants, types and imports are covered by the file inventory and notes.

| Changed covered file | Change |
| --- | --- |
| `server/assetPublish.ts` | Blank lines only; asset publication and generation changes keep their order. |
| `server/authorization/stateLoad.ts` | Extracts read and load from authorization/store.ts; the SQL and connection lifetime stay the same. |
| `server/authorization/store.ts` | Adds active transaction lifetime and credential admission; extracts state loading. Generation bump and post-release indexing stay in place. |
| `server/collab.ts` | Stages every explicit table edit and restore; broadens board staging. Renames origins and board source strings; extracts socket upgrade helpers. |
| `server/content/binaryPages.ts` | Adds artifact blobs and artifact page kind to existing binary create and replace transactions. |
| `server/content/boardPersist.ts` | Blank lines only; no executable change. |
| `server/content/derivedWrites.ts` | Blank lines only; no executable change. |
| `server/content/fixture.ts` | Blank lines only; no executable change. |
| `server/content/indexRow.ts` | Adds artifacts to authoritative order and icon fields at identity creation. |
| `server/content/moveContent.ts` | Blank lines only; no executable change. |
| `server/content/newTextPages.ts` | Blank lines only; no executable change. |
| `server/content/pageContent.ts` | Adds version author and artifact hash; restores artifact identity and authoritative fields. Main content writer changes are blank lines. |
| `server/content/pageOrderIcon.ts` | Renames frontmatter helpers and permits artifact setters; the content-before-index lock order stays the same. |
| `server/content/relink.ts` | Blank lines only; no executable change. |
| `server/content/rename.ts` | Blank lines only; no executable change. |
| `server/content/restoreRoom.ts` | Renames the empty board scene source string; otherwise blank lines. |
| `server/content/restoreVersion.ts` | Blank lines only; no executable change. |
| `server/content/roomSnapshot.ts` | Blank lines only; no executable change. |
| `server/content/roomWriteMode.ts` | Adds a staging predicate for active transactions, assistant runs and write credentials. |
| `server/content/savedPage.ts` | Blank lines only; no executable change. |
| `server/content/tablePersist.ts` | Accepts a whole-table transformation as well as patches in the existing locked content write. |
| `server/db/afterWriteCommit.ts` | Adds dispatch to the outer authorization or SQL transaction post-commit queue. |
| `server/db/pool.ts` | Adds SQL transaction context, read transactions and admission. Reuses the active client and retains guarded COMMIT and release. |
| `server/db/transactionContext.ts` | Adds an active client lifetime and a post-commit action queue for ordinary SQL transactions. |
| `server/indexV2/derive.ts` | Blank lines only; no executable change. |
| `server/indexV2/deriveKind.ts` | Blank lines only; no executable change. |
| `server/indexV2/indexPage.ts` | Reads artifact hash under the content lock and blob size before the atomic index write; otherwise blank lines. |
| `server/indexV2/indexRun.ts` | Blank lines only; no executable change. |
| `server/indexV2/pageMeta.ts` | Blank lines only; no executable change. |
| `server/indexV2/read.ts` | Blank lines and documentation tool-name changes; metadata snapshot and read-time fragments are unchanged. |
| `server/indexV2/store.ts` | Blank lines and a product-name comment; generation and target reads are unchanged. |
| `server/indexV2/sweeper.ts` | Wraps sweepClaim in a telemetry span; claim SQL, failure guard and lease rules are unchanged. |
| `server/markdownImport/commit.ts` | Exports asImporter and importer; documents admission; other changes are blank lines. |
| `server/ocr/store.ts` | Blank lines only; no executable change. |
| `server/pagePutRoute.ts` | Permits artifact order and icon through existing binary setters; otherwise blank lines. |
| `server/properties.ts` | Renames product keys and helper names consistently; callback Db arguments and content writes are unchanged. |
| `server/propertiesNonDoc/tablesForms.ts` | Updates a tool name in a test comment only. |
| `server/propertyTypes.ts` | Renames settings helper and source label; readDeclaredTypes still requires the caller Db. |
| `server/propsSidecar.ts` | Adds artifact to sidecar kinds; other changes are blank lines. |
| `server/routes.ts` | Extracts routes into registrars. Metadata delegates to pageIndexRoutes.ts; write routes keep their domain writers. |
| `server/shutdown.ts` | Stops audit retention and task reminders and flushes telemetry; index stop still precedes pool shutdown. |
| `server/spaceAppearance.ts` | Renames helpers and response source labels; settings and space_files write protocols are unchanged. |
| `server/storage.ts` | Adds personal space creation and artifact copy support; renames frontmatter helpers and removes unused withDocFileLock. |
| `server/trash/restoreRows.ts` | Copies artifact hash and transfers version history to the new id within the restore transaction. |
| `server/trash/restoreText.ts` | Adds .html suffix handling; restore order is unchanged. |
| `server/trash/service.ts` | Adds artifact trash kinds; all function-body changes are blank lines. |
| `server/trash/storeRows.ts` | Blank lines only; no executable change. |

Unchanged covered paths: `server/indexV2/dirty.ts`, `server/indexV2/deriveWorker.ts`, `server/tags/rename.ts`, `server/trash/folders.ts`, `db/migrations/001_init.sql`, `db/migrations/042_index_v2.sql`, `db/migrations/064_page_index_consistency.sql`.

## Function review

Each row names one changed function. Removed functions retain the old name. Added functions use the target name. Lambdas inside a function belong to that function, except the extracted HTTP handlers listed separately below.

### `server/assetPublish.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `safeAttachmentName` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `describe` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `publishAsset` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `publishAssetMetadata` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/authorization/stateLoad.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `read` | Same AST or no executable change | `R6; state outside index model`. Moved from authorization/store.ts, with blank lines added. read uses its supplied client; load keeps its short repeatable-read connection lifetime. |
| `load` | Same AST or no executable change | `R6; state outside index model`. Moved from authorization/store.ts, with blank lines added. read uses its supplied client; load keeps its short repeatable-read connection lifetime. |

### `server/authorization/store.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `activeContext` | Already covered | `TxClientOnly; WCommit/MvCommit/DlCommit`. Checks the new active bit. The transaction still owns changed spaces, committed pages and publication; stale async context cannot supply a released client. |
| `missing` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `read` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `load` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `refresh` | No modeled effect | `Authorization state outside model`. Uses activeContext instead of any inherited store; no page/index SQL or lock change. |
| `current` | No modeled effect | `Authorization state outside model`. Uses activeContext instead of any inherited store; no page/index SQL or lock change. |
| `transactionClient` | Already covered | `TxClientOnly; WCommit/MvCommit/DlCommit`. Checks the new active bit. The transaction still owns changed spaces, committed pages and publication; stale async context cannot supply a released client. |
| `currentForAdmission` | Already covered | `TxClientOnly`. Reads authorization state on the supplied client, or reuses committed cache. It takes no second database connection and no page/index row lock. |
| `transactionDb` | Already covered | `TxClientOnly; WCommit/MvCommit/DlCommit`. Checks the new active bit. The transaction still owns changed spaces, committed pages and publication; stale async context cannot supply a released client. |
| `noteContentCommit` | Already covered | `TxClientOnly; WCommit/MvCommit/DlCommit`. Checks the new active bit. The transaction still owns changed spaces, committed pages and publication; stale async context cannot supply a released client. |
| `noteSpaceChange` | Already covered | `TxClientOnly; WCommit/MvCommit/DlCommit`. Checks the new active bit. The transaction still owns changed spaces, committed pages and publication; stale async context cannot supply a released client. |
| `transaction` | Already covered | `MvStart/MvCommit, DlStart/DlCommit, WCommit then IndexStep`. SQL/personal transaction nesting is refused before entering the queue. Admission uses the same client after queue entry. Generations remain last before guarded COMMIT. committedPages indexing still follows finally release and queue completion. |
| `withoutTransactionClient` | Already covered | `R6; WCommit then IndexStep`. Clears SQL and credential context as well as authorization/run context for deferred work; does not start indexing in a transaction. |
| `afterCommit` | Already covered | `TxClientOnly; WCommit/MvCommit/DlCommit`. Checks the new active bit. The transaction still owns changed spaces, committed pages and publication; stale async context cannot supply a released client. |
| `bind` | No modeled effect | `Authorization state outside model`. Uses activeContext. SQL and metadata mutation do not change page content or derived index rows. |
| `setMetadata` | No modeled effect | `Authorization state outside model`. Uses activeContext. SQL and metadata mutation do not change page content or derived index rows. |
| `retireBinding` | No modeled effect | `Authorization state outside model`. Uses activeContext. SQL and metadata mutation do not change page content or derived index rows. |
| `apply` | No modeled effect | `Authorization state outside model`. Adds token grant/revoke audit metadata on the same client. The page/index protocol and changed-space note remain unchanged. |
| `saveNode` | No modeled effect | `Authorization state outside model`. Uses activeContext. SQL and metadata mutation do not change page content or derived index rows. |

### `server/collab.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `persistDoc` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `buildColumnMap` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `seedTableYDoc` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `applyTableReplace` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `replaceTableInRoom` | Already covered | `WLockC/WCommit then IndexStep`. Every explicit table edit now uses writeTableInTransaction. Replaces live mutation then flush with a locked staged content commit; publication follows commit and index runs through existing ownership. |
| `getLiveTable` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `editTableDoc` | Already covered | `WLockC/WCommit then IndexStep`. Every explicit table edit now uses writeTableInTransaction. Replaces live mutation then flush with a locked staged content commit; publication follows commit and index runs through existing ownership. |
| `isBoardEntry` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `boardSceneFromYDoc` | No modeled effect | `WLockC/WCommit`. Product helper/source names change; body serialization and lock/commit boundaries stay the same. |
| `isLiveBoard` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `boardSnapshotForSvg` | No modeled effect | `WLockC/WCommit`. Product helper/source names change; body serialization and lock/commit boundaries stay the same. |
| `editBoardScene` | Already covered | `WLockC/WCommit then IndexStep`. Broader predicate selects existing writeBoardSceneCommitted. The alternate explicit flush still commits content before scheduling its index. |
| `editDocBodyWith` | No modeled effect | `WLockC/WCommit`. Product helper/source names change; body serialization and lock/commit boundaries stay the same. |
| `movePage` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `replyWithOwnStateVector` | No modeled effect | `Outside index transitions`. Socket upgrade and frame helpers move to content/collabUpgrade.ts and its helpers. No content commit or derived-index writer is introduced in this extraction. |
| `makeSilentViewer` | No modeled effect | `Outside index transitions`. Socket upgrade and frame helpers move to content/collabUpgrade.ts and its helpers. No content commit or derived-index writer is introduced in this extraction. |
| `makeReadOnly` | No modeled effect | `Outside index transitions`. Socket upgrade and frame helpers move to content/collabUpgrade.ts and its helpers. No content commit or derived-index writer is introduced in this extraction. |
| `rejectUpgrade` | No modeled effect | `Outside index transitions`. Socket upgrade and frame helpers move to content/collabUpgrade.ts and its helpers. No content commit or derived-index writer is introduced in this extraction. |
| `attachToServer` | No modeled effect | `Outside index transitions`. Socket upgrade and frame helpers move to content/collabUpgrade.ts and its helpers. No content commit or derived-index writer is introduced in this extraction. |
| `applyColumnFields` | Same AST or no executable change | `Outside index transitions`. COLUMN_SCALAR_FIELDS is imported from shared/tableColumns.ts instead of the identical local list. |

### `server/content/binaryPages.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `storeFilePageBlob` | Already covered | `WCommit abstraction`. Stores immutable bytes before identity/content commit. No derived index write; a failed transaction creates no live page. |
| `uploadFilePage` | Already covered | `WLockC/WCommit, MvLockCa/MvLockIa/MvCommit, IndexStep`. Artifact is another binary reference. Replace locks content before updating identity, increments rev with CONTENT_COMMIT, records changed path generation, and notes the page for indexing after the authorization transaction. Create starts dirty; nested authorization calls join the same transaction. |
| `readFilePageBytes` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `replaceBinaryContent` | Already covered | `WLockC/WCommit, MvLockCa/MvLockIa/MvCommit, IndexStep`. Artifact is another binary reference. Replace locks content before updating identity, increments rev with CONTENT_COMMIT, records changed path generation, and notes the page for indexing after the authorization transaction. Create starts dirty; nested authorization calls join the same transaction. |
| `writeFilePageBytes` | Already covered | `WLockC/WCommit, MvLockCa/MvLockIa/MvCommit, IndexStep`. Artifact is another binary reference. Replace locks content before updating identity, increments rev with CONTENT_COMMIT, records changed path generation, and notes the page for indexing after the authorization transaction. Create starts dirty; nested authorization calls join the same transaction. |

### `server/content/boardPersist.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `writeBoardSceneCommitted` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/content/derivedWrites.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `updateTableDoc` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `restoreFormWhole` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `restoreBaseWhole` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/content/fixture.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `textPage` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `converged` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `binaryPage` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `readSetting` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/content/indexRow.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `insertIdentityRow` | Already covered | `Identity creation; DCommit`. Artifact order and icon are authoritative, as for PDF and Office. Derived columns remain the CAS writer responsibility. |

### `server/content/moveContent.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `moveContentPaths` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `moveTreeFiles` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/content/newTextPages.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `indexNewTextPages` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/content/pageContent.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `readPageContentRow` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `writePageContent` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `markPageDeleted` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `insertVersion` | No modeled effect | `WCommit`. Adds author and artifact hash to the version row on the supplied client. No index state or extra connection. |
| `restoreContentRow` | Already covered | `Creation abstraction; WCommit then IndexStep`. Fresh id receives artifact hash, authoritative presentation and file time. indexed_rev stays at its default 0, noteContentCommit queues post-commit indexing. |

### `server/content/pageOrderIcon.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `readableKeys` | No modeled effect | `WLockC/WCommit`. Only frontmatter helper/type names change, plus blank lines; body edits retain their locked apply callback. |
| `setDocIconCover` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `setDocOrder` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `setBoardOrder` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `setBoardIcon` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `setSchemaFields` | No modeled effect | `WLockC/WCommit`. Only frontmatter helper/type names change, plus blank lines; body edits retain their locked apply callback. |
| `setIndexOnlyField` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `setBinaryPageOrder` | Already covered | `R1 authoritative fields; R5`. Artifact uses setIndexOnlyField unchanged: content FOR UPDATE precedes own index FOR NO KEY UPDATE. No derived write is introduced. |
| `setBinaryPageIcon` | Already covered | `R1 authoritative fields; R5`. Artifact uses setIndexOnlyField unchanged: content FOR UPDATE precedes own index FOR NO KEY UPDATE. No derived write is introduced. |

### `server/content/relink.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `rewriteLinksAfterMove` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `rebaseMovedLinks` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/content/rename.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `renameDocDirect` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `renameTableFile` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `renameFormDirect` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/content/restoreRoom.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `restoreDocBody` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `restoreBoardBody` | No modeled effect | `WLockC/WCommit`. Changes the empty scene source label. Snapshot and body still commit together through writePageContent. |
| `restoreTableBody` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/content/restoreVersion.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `restoreVersion` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/content/roomSnapshot.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `loadSnapshot` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `mergeSnapshot` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `initRoomSnapshot` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/content/roomWriteMode.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `shouldStageRoomWrite` | No modeled effect | `WLockC/WCommit`. Selects the existing staged writer. It adds no persistence, lock or index operation. |

### `server/content/savedPage.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `unanswered` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `readRow` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `savedMeta` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `indexBehind` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/content/tablePersist.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `tableWriteRefusal` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `persistTableDoc` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `readTableWithPending` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `writeTableInTransaction` | Already covered | `WLockC/WCommit then IndexStep`. Whole-table replace callback and patch list both execute against the merged locked snapshot. writePageContent owns commit, publication and index wait; no live-room-first index path. |

### `server/db/afterWriteCommit.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `afterWriteCommit` | Already covered | `WCommit; R6 post-commit ownership`. Registers an action with the active outer transaction. It does not index or commit. No caller here adds an index action before commit. |

### `server/db/pool.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `activeTransactionClient` | Already covered | `TxClientOnly, WStart/WCommit`. Ordinary SQL transactions now expose their active client; query uses it before considering a pool acquisition. Standalone credential statements use one transaction. No second connection in the locked apply callbacks. |
| `closeHandedOutClients` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `connectionOptions` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `getPool` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `newListenClient` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `readOnlyStatement` | No modeled effect | `WStart`. Classifies standalone statements for read-only enforcement. It changes admission, not index transition order. |
| `commitSqlWrite` | Already covered | `WCommit`. Requires PostgreSQL command COMMIT before the caller can report success. |
| `toolQuery` | Already covered | `WStart/WCommit; TxClientOnly; Fail`. One acquired client, admission before domain work, guarded COMMIT, rollback on failure and finally release. Nesting is still refused. Read transactions add no page write. |
| `query` | Already covered | `TxClientOnly, WStart/WCommit`. Ordinary SQL transactions now expose their active client; query uses it before considering a pool acquisition. Standalone credential statements use one transaction. No second connection in the locked apply callbacks. |
| `withSavepoint` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `queryOne` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `withTransaction` | Already covered | `WStart/WCommit; TxClientOnly; Fail`. One acquired client, admission before domain work, guarded COMMIT, rollback on failure and finally release. Nesting is still refused. Read transactions add no page write. |
| `withReadTransaction` | Already covered | `WStart/WCommit; TxClientOnly; Fail`. One acquired client, admission before domain work, guarded COMMIT, rollback on failure and finally release. Nesting is still refused. Read transactions add no page write. |
| `runTransaction` | Already covered | `WStart/WCommit; TxClientOnly; Fail`. One acquired client, admission before domain work, guarded COMMIT, rollback on failure and finally release. Nesting is still refused. Read transactions add no page write. |
| `redact` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/db/transactionContext.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `sqlTransactionClient` | Already covered | `TxClientOnly`. Returns a client only during active work, never after commit or release. |
| `inSqlTransaction` | Already covered | `WCommit; TxClientOnly`. Runs work on one client, marks context inactive before guarded commit, and invokes actions after commit. The outer pool helper releases in finally. This helper does not index. |
| `afterSqlCommit` | No modeled effect | `R6 ownership`. Queues an action or removes inherited context. No SQL, row lock or index mutation. |
| `outsideSqlTransaction` | No modeled effect | `R6 ownership`. Queues an action or removes inherited context. No SQL, row lock or index mutation. |

### `server/indexV2/derive.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `derive` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/indexV2/deriveKind.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `splitFrontmatter` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `deriveIndex` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/indexV2/indexPage.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `readCommitted` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `attempt` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `writeIndex` | Already covered | `DLockC, DCheck, DLockI, DGen, DTargets, DKeyShare, DLockL, DCommit`. Artifact hash is read under the locked revision. The immutable blob size read uses the same Db before writePageRows and the single index UPDATE. No new lock or commit boundary. |
| `indexPage` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `logPending` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `indexForeground` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/indexV2/indexRun.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `arm` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `race` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `connect` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `send` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `query` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `begin` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `commit` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `rollback` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `transaction` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `withIndexRun` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `stopIndexRuns` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/indexV2/pageMeta.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `posixParent` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `frontmatterJson` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `writePageRows` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/indexV2/read.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `viewerUnresolvedSql` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `clampUnresolvedLimit` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `clampOffset` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `getVisibleBacklinks` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `pageLinksStatement` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `toLinkRef` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `readLinks` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `getPageLinks` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `getPageMetadata` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `listSpaceTags` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `listSpaceTagCounts` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `listUnresolvedLinks` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `listOrphans` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/indexV2/store.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `foldersOf` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `loadPages` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `loadFiles` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `loadAppPages` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `linkSpace` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `readGenerations` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `linkSpaces` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `resolveOwnLinks` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/indexV2/sweeper.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `claimDuePages` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `recordFailure` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `sweepOne` | No modeled effect | `SPick, IndexStep, Fail, Expire`. Telemetry surrounds the existing run and failure recording. It neither takes a database connection nor changes the claim deadline. sweepClaim contains the prior sweepOne work. |
| `sweepClaim` | No modeled effect | `SPick, IndexStep, Fail, Expire`. Telemetry surrounds the existing run and failure recording. It neither takes a database connection nor changes the claim deadline. sweepClaim contains the prior sweepOne work. |
| `nap` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `sweepOnce` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/markdownImport/commit.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `asImporter` | No modeled effect | `WStart`. Exports existing functions and clarifies credential admission; executable import commit sequence is unchanged. |
| `importer` | No modeled effect | `WStart`. Exports existing functions and clarifies credential admission; executable import commit sequence is unchanged. |
| `withinDeadline` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `createImportRoot` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `liveRoot` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `commitPage` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/ocr/store.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `readOcr` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `finishOcrJob` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/pagePutRoute.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `registerPagePutRoute` | Already covered | `R1 authoritative setters; R5`. Artifact order/icon dispatch uses existing binary setter with content-before-index lock order. Text and board save/index routes stay the same. |

### `server/properties.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `normalizeTags` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `folioValue` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `sotaiValue` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `dateLines` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `foreignFolioKeys` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `foreignSotaiKeys` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `folioValueKeys` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `sotaiValueKeys` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `folioKeysOf` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `sotaiKeysOf` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `effectiveTypes` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `indexedResponse` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `responseFor` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `planPropertyEdits` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `updateEmbeddedProperties` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `updateSidecarProperties` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |

### `server/propertiesNonDoc/tablesForms.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `registerTablesForms` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/propertyTypes.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `normalizePropertyType` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `parseTypesFile` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `readDeclaredTypes` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `inferPropertyType` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `listKnownProperties` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `sampleOf` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `listPropertySamples` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `readSpacePropertyTypes` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `renderTypesFile` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `writeSpacePropertyTypes` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |

### `server/propsSidecar.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `usesSidecar` | Already covered | `WLockC/WCommit then IndexStep`. Artifact joins binary sidecar kinds; updateSidecarText still writes locked page properties, bumps rev and indexes after commit. |
| `readSidecarText` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `updateSidecarText` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `putSidecarText` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `editSidecarText` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/routes.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `buildAgentRulesInfo` | No modeled effect | `Outside index transitions`. Helpers and share registration move to spaceRoutes.ts and shareRoutes.ts. No metadata snapshot or index-writing boundary changes. |
| `registerRoutes` | No modeled effect | `ROne; WCommit then IndexStep`. Delegates to extracted registrars. Metadata handler still calls getPageMetadata after access check. File/order/icon handlers delegate to the existing writers. |
| `registerPublicShareRoutes` | No modeled effect | `Outside index transitions`. Helpers and share registration move to spaceRoutes.ts and shareRoutes.ts. No metadata snapshot or index-writing boundary changes. |

### `server/shutdown.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `trackAdmittedRequests` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `requestsDone` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `shutdown` | No modeled effect | `Fail/Expire; ADR 0026 shutdown`. Additional background stops and telemetry flush do not reorder stopSweeper before closePool. Index deadlines/client destruction still belong to stopIndexRuns. |

### `server/spaceAppearance.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `readFolioText` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `readSotaiText` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `readSiteSettings` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `readSiteCss` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `readPdfChromeSource` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `inspect` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `isSettingsFileName` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `readFolioSettingsFile` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `readSotaiSettingsFile` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `writeFolioSettingsFile` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `writeSotaiSettingsFile` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `writeFolioFile` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |
| `writeSotaiFile` | No modeled effect | `WLockC/WCommit, TxClientOnly where called by apply`. Product/helper/source names change consistently. Existing supplied Db reads, content commit and generation ownership stay the same. |

### `server/storage.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `readFolioKeys` | No modeled effect | `WLockC/WCommit; DRead`. Helper names and structured-file marker change; artifact follows binary copy branch. Text still reaches the same locked content writer; serialization details are abstracted. |
| `readSotaiKeys` | No modeled effect | `WLockC/WCommit; DRead`. Helper names and structured-file marker change; artifact follows binary copy branch. Text still reaches the same locked content writer; serialization details are abstracted. |
| `currentFolioKeys` | No modeled effect | `WLockC/WCommit; DRead`. Helper names and structured-file marker change; artifact follows binary copy branch. Text still reaches the same locked content writer; serialization details are abstracted. |
| `currentSotaiKeys` | No modeled effect | `WLockC/WCommit; DRead`. Helper names and structured-file marker change; artifact follows binary copy branch. Text still reaches the same locked content writer; serialization details are abstracted. |
| `withTablePageFields` | No modeled effect | `WLockC/WCommit; DRead`. Helper names and structured-file marker change; artifact follows binary copy branch. Text still reaches the same locked content writer; serialization details are abstracted. |
| `rowToSpaceInfo` | No modeled effect | `Outside index transitions`. Space kind/owner reads, artifact stem handling or log label. No derived index mutation or new index lock. |
| `relPathStem` | No modeled effect | `Outside index transitions`. Space kind/owner reads, artifact stem handling or log label. No derived index mutation or new index lock. |
| `createPage` | No modeled effect | `Creation abstraction`. Rejects artifact creation through text create, like other uploaded binary kinds. Existing create writer is unchanged. |
| `insertSpaceRow` | Already covered | `R3 generation; creation abstraction`. Personal space uses insertSpaceRow inside caller authorization transaction. noteSpaceChange still precedes insertion; transaction bumps generation last before commit. Random slug selection changes no index order. |
| `noteSpaceNameChange` | No modeled effect | `Outside index transitions`. Space kind/owner reads, artifact stem handling or log label. No derived index mutation or new index lock. |
| `createSpace` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `createPersonalSpace` | Already covered | `R3 generation; creation abstraction`. Personal space uses insertSpaceRow inside caller authorization transaction. noteSpaceChange still precedes insertion; transaction bumps generation last before commit. Random slug selection changes no index order. |
| `personalSpaceOwners` | No modeled effect | `Outside index transitions`. Space kind/owner reads, artifact stem handling or log label. No derived index mutation or new index lock. |
| `spaceKinds` | No modeled effect | `Outside index transitions`. Space kind/owner reads, artifact stem handling or log label. No derived index mutation or new index lock. |
| `isPersonalSpace` | No modeled effect | `Outside index transitions`. Space kind/owner reads, artifact stem handling or log label. No derived index mutation or new index lock. |
| `writeDocBody` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `withDocFileLock` | No modeled effect | `WLockC unchanged`. Removes unused in-process promise queue. No callers remain at target; page_content row lock remains the write serializer. |
| `rewriteTableFormFrontmatter` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `writeDocBodyIfChanged` | No modeled effect | `WLockC/WCommit; DRead`. Helper names and structured-file marker change; artifact follows binary copy branch. Text still reaches the same locked content writer; serialization details are abstracted. |
| `composeTableFile` | No modeled effect | `WLockC/WCommit; DRead`. Helper names and structured-file marker change; artifact follows binary copy branch. Text still reaches the same locked content writer; serialization details are abstracted. |
| `writeTableDoc` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `writeFormDoc` | No modeled effect | `WLockC/WCommit; DRead`. Helper names and structured-file marker change; artifact follows binary copy branch. Text still reaches the same locked content writer; serialization details are abstracted. |
| `healFormTablePath` | No modeled effect | `WLockC/WCommit; DRead`. Helper names and structured-file marker change; artifact follows binary copy branch. Text still reaches the same locked content writer; serialization details are abstracted. |
| `rewritePageText` | No modeled effect | `WLockC/WCommit; DRead`. Helper names and structured-file marker change; artifact follows binary copy branch. Text still reaches the same locked content writer; serialization details are abstracted. |
| `copyPage` | Already covered | `Creation abstraction; WCommit then IndexStep`. readCopyContent keeps source FOR UPDATE; insertCopyContent uses transaction Db. New artifact hash is copied; identity and initial content stay together. noteContentCommit and noteSpaceChange retain indexing and generation ownership. |

### `server/trash/restoreRows.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `restoreRows` | Already covered | `Creation abstraction; WCommit then IndexStep`. Artifact reference reaches fresh content row and version history moves to the new id on the same client. Restore still notes the new page and space. No direct derived index write. |

### `server/trash/restoreText.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `suffixedRel` | No modeled effect | `Creation abstraction`. Recognizes .html when choosing an available restored path; generation and dirty-page protocol are unchanged. |
| `restoreTextPageItem` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/trash/service.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `trashScopeFor` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `rowVisible` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `requireVisibleRow` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `getTrashSettings` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `setTrashRetention` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `purgeExpiredLazily` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `clampLimit` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `listTrash` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `validVisibility` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `restorePublicSettings` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `restoreSpaceItem` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `restoreTrashItem` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `purgeTrashItem` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |
| `emptyTrash` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

### `server/trash/storeRows.ts`

| Function | Class | Design step and reason |
| --- | --- | --- |
| `trashRows` | Same AST or no executable change | `Existing boundary unchanged`. Blank lines or documentation only; no executable statement changes. |

## Extracted HTTP handlers

These anonymous functions moved out of covered `server/routes.ts`. Each row is one handler, named by method and route. Authorization, content serialization and binary-serving details are outside this model. Their index-relevant delegation is recorded here.

| Handler | Target file | Class | Design boundary |
| --- | --- | --- | --- |
| `GET /api/spaces` | `server/spaceRoutes.ts` | No modeled effect | Space summaries and counts only. |
| `POST /api/spaces` | `server/spaceRoutes.ts` | Already covered | createSpace through authorization transaction; generation at commit. |
| `GET /api/spaces/:space/tags` | `server/spaceRoutes.ts` | No modeled effect | Index read; access gate changes to requireReadableSpace, outside the model. |
| `GET /api/spaces/:space/unresolved-links` | `server/spaceRoutes.ts` | No modeled effect | Index read; access gate changes to requireReadableSpace, outside the model. |
| `GET /api/spaces/:space/orphans` | `server/spaceRoutes.ts` | No modeled effect | Index read; access gate changes to requireReadableSpace, outside the model. |
| `GET /api/spaces/:space/graph` | `server/spaceRoutes.ts` | No modeled effect | Graph read; no metadata snapshot or writer. |
| `GET /api/spaces/:space/tree` | `server/spaceRoutes.ts` | No modeled effect | Tree read; no writer. |
| `GET /api/spaces/:space/templates` | `server/spaceRoutes.ts` | No modeled effect | Template read; no writer. |
| `POST /api/spaces/:space/file` | `server/spaceRoutes.ts` | Already covered | Artifact upload joins existing binary creation; initial dirty row and post-commit IndexStep. |
| `POST /api/pages/validate-recents` | `server/pageRoutes.ts` | Same AST or no executable change | Moved reader with blank lines. |
| `POST /api/pages` | `server/pageRoutes.ts` | Already covered | createPageRecorded retains transaction ownership and dirty creation. |
| `GET /api/pages/:id` | `server/pageRoutes.ts` | Same AST or no executable change | Moved page read; no derived writer. |
| `POST /api/pages/:id/file` | `server/pageRoutes.ts` | Already covered | Artifact accepted; replaceFilePage retains content lock, revision, generation and post-commit indexing. |
| `GET /api/pages/:id/my-role` | `server/pageRoutes.ts` | Same AST or no executable change | Moved role read. |
| `POST /api/pages/:id/move` | `server/pageStructureRoutes.ts` | Already covered | MvLockCa, MvLockIa, MvLockCs, MvCommit through movePageToPath. |
| `POST /api/pages/:id/copy` | `server/pageStructureRoutes.ts` | Already covered | createWrittenPage and copyPage retain fresh dirty identity and transaction ownership. |
| `POST /api/pages/:id/duplicate` | `server/pageStructureRoutes.ts` | Already covered | Same copy writer and initial dirty row. |
| `POST /api/pages/:id/rename` | `server/pageStructureRoutes.ts` | Already covered | Existing content writers and slug move path; artifact has filename-only title, like PDF. |
| `POST /api/pages/:id/slug` | `server/pageStructureRoutes.ts` | Already covered | Existing structural rename; generation moves at MvCommit. |
| `DELETE /api/pages/:id` | `server/pageStructureRoutes.ts` | Already covered | remove retains DlLockC, DlLockI, DlSetNull, DlCommit. |
| `GET /api/pages/:id/backlinks` | `server/pageIndexRoutes.ts` | Same AST or no executable change | Moved visible backlinks read. |
| `GET /api/pages/:id/graph` | `server/pageIndexRoutes.ts` | Same AST or no executable change | Moved graph read. |
| `GET /api/pages/:id/meta` | `server/pageIndexRoutes.ts` | Same AST or no executable change | ROne remains getPageMetadata after access check, before audit/response. |
| `GET /api/pages/:id/embed` | `server/pageIndexRoutes.ts` | Same AST or no executable change | Moved embed read. |
| `GET /api/pages/:id/subtree` | `server/pageIndexRoutes.ts` | Same AST or no executable change | Moved subtree read. |
| `GET /api/pages/:id/history` | `server/pageHistoryRoutes.ts` | Same AST or no executable change | Moved version read. |
| `GET /api/pages/:id/history/:rev` | `server/pageHistoryRoutes.ts` | Same AST or no executable change | Moved version read. |
| `GET /api/pages/:id/history/:rev/file` | `server/pageHistoryRoutes.ts` | No modeled effect | Artifact download redirect and serveHeaders shape; no index write. |
| `POST /api/pages/:id/restore/:sha` | `server/pageHistoryRoutes.ts` | Already covered | Artifact uses existing binary restore/replace; text retains restoreVersion content writer. |
| `GET /api/pages/:id/shares` | `server/shareRoutes.ts` | Same AST or no executable change | Moved share read. |
| `GET /api/search` | `server/searchRoutes.ts` | Same AST or no executable change | Moved index read; ranking is outside model. |
| `GET /api/resolve` | `server/searchRoutes.ts` | Same AST or no executable change | Moved path resolution read. |
| `GET /api/share/:token` | `server/shareRoutes.ts` | No modeled effect | Moved shared-page response; no index writer. |
| `GET /api/share/:token/links` | `server/shareRoutes.ts` | No modeled effect | Moved filtered links response; read-time fragments remain in getPageLinks. |

## Boundary checks

| Obligation | Source evidence at target | Classification |
| --- | --- | --- |
| R1, CAS revision and sole derived writer | `server/indexV2/indexPage.ts:83` locks content and reads artifact hash. Revision check is at line 94. The artifact-size read at line 133 uses the locked hash before `writePageRows` and the single index UPDATE. | Already covered by DLockC, DCheck and DCommit. |
| R2, fragments | `server/indexV2/read.ts` has only blank lines and comments changed. Fragment EXISTS remains a read-time check. | No executable change. |
| R3, generations before targets | `server/indexV2/indexPage.ts:106` reads generations before resolution at line 107. `server/authorization/store.ts:145` bumps changed-space generations immediately before guarded COMMIT. | Already covered by DGen, DTargets and MvCommit/DlCommit. |
| R4, dirty state and retry | `dirty.ts` is unchanged. Claim, recordFailure, lease, parse cap and run deadlines retain their SQL and constants. The sweeper span invokes the former work as sweepClaim. | Already covered by SPick, Fail, Expire and DRead. |
| R5, lock order | `server/indexV2/indexPage.ts:112` retains FOR KEY SHARE NOWAIT. Artifact setters use `setIndexOnlyField`; binary replace locks content before identity. No new blob read locks a page or link row. | Already covered by DLockC, DLockI, DKeyShare and DLockL. |
| R6, release before indexing | `server/authorization/store.ts:155` releases in finally; `indexCommittedPages` runs after awaiting that transaction. `writePageContent` keeps its own COMMIT before indexAfterCommit/scheduleIndex. | Already covered by WCommit then IndexStep. |
| R7, snapshot | `server/indexV2/read.ts:getPageMetadata` retains explicit READ ONLY REPEATABLE READ. `server/pageIndexRoutes.ts:42` still invokes this helper after checking access. | Already covered by ROne. |

The new SQL AsyncLocalStorage is a source-design change worth stating explicitly. ADR 0025 R6 chose explicit Db arguments instead of ambient transaction ownership. The target now exposes ordinary SQL transaction clients through `activeTransactionClient` for legacy query callers. This does not reproduce the pooled-apply mutant: the changed callbacks retain their explicit Db, query reuses the active client, withTransaction still refuses nesting, and context becomes inactive before COMMIT. No new index step is implied. Updating the R6 design record to describe this limited ambient query reuse is a documentation follow-up, not a reason to weaken TxClientOnly.

## Source guard gaps

No possible missing execution order was found in the reviewed covered changes. There is a separate binding-coverage gap. It is observable directly from the literal coverage list and the moved implementations:

| Location | Gap | Obligation at risk in a later unreviewed edit |
| --- | --- | --- |
| `server/routes.ts:70` and `server/pageIndexRoutes.ts:42` | Covered registrar delegates metadata to a file absent from coverage. Changing the handler later need not make the source guard stale. | ReadCoherent / ROne binding. The target handler itself remains coherent. |
| `server/routes.ts:66`, `server/routes.ts:69`, `server/routes.ts:71` | Page, structural and history handler implementations moved to pageRoutes.ts, pageStructureRoutes.ts and pageHistoryRoutes.ts, absent from coverage. The upload handler also moved to spaceRoutes.ts. | WCommit-to-IndexStep ownership and structural generation binding. Target delegates to the existing domain writers. |
| `server/storage.ts:1483`, `server/storage.ts:1492` and `server/content/copiedContent.ts:16`, line 27 | Source FOR UPDATE and initial content insertion moved to copiedContent.ts, absent from coverage. | TxClientOnly, content-row serialization and creation/dirty-row binding. Target keeps the same lock and supplied Db. |

These are source-guard gaps to correct in a later verification change, not demonstrated product bugs or missing TLA transitions. At minimum the rebind should include the moved metadata, write-route and copy implementations in its covered source. The present audit changes none of those files. The supporting modules already outside coverage are not claimed to have had a complete independent source audit.

## Result

All 47 changed covered files are inventoried, including formatting-only files. The changed function rows and extracted handler rows classify the changes against the design. No change requires a new model order on the evidence above. No product bug is demonstrated by this source-only audit. The existing properties, mutants, bounds and documented abstractions remain applicable.

The moved source leaves the guard incomplete unless coverage follows those implementations. That gap and the R6 wording follow-up remain for the coordinating agent. This file completes step 1 only. No TLC, tests, checker, commit, push, delegation or worktree creation ran. The model and sync marker remain unchanged. A fresh complete checker result is still required before a completed rebind can be claimed.
