# Artifact lifecycle source audit at `70ab92b1`

Eight of the eleven bound sources changed. Seven changed only by blank-line insertion. The executable change is the page-before-blob order in the two byte replacement entry points from MR !175 (`f7efb08d`, merge `b6343354`). Draft `2aaa4f09` represents that order and the reproduced cycle, but the proof packet still lacks a native replay of the race and has two integration issues.

## Governing records

- ADR 0007 assigns content and version ownership to Postgres. ADR 0045 and its interface define private artifact storage and reachability. The 2026-11-14 amendment preserves history on trash restore. The 2026-11-17 amendment requires the page lock before the blob lock for existing-page writers and keeps the collector on unchanged-reference updates. [ADR 0007](../../docs/adr/0007-content-in-postgres-and-s3.md) · [ADR 0045](../../docs/adr/0045-html-artifacts.md#lock-order-page-then-blob-2026-11-17) · [Interface](../../docs/adr/0045-html-artifacts-interface.md)
- ADR 0025 defines row-locked content commits, explicit versions, and the authorization transaction boundary (R6). The packet cites ADR 0019 and the authorization store for structural writes. The executable boundary is the store's transaction and advisory queue. ADR 0017 and ADR 0018 govern the comment and notification moves during restore. The proof excludes those moves. [ADR 0025](../../docs/adr/0025-page-index-consistency.md) · [Authorization store](../../server/authorization/store.ts#L122) · [Restore](../../server/trash/restoreRows.ts#L32)
- Migration 078 installs artifact FKs and deferred collection. Migration 079 installs the version owner FK and cascade. The packet documents the modeled storage boundary, installed SQL and emitted code, and recorded failure cases. [078](../../db/migrations/078_html_artifacts.sql#L18) · [079](../../db/migrations/079_page_version_ownership.sql) · [README](README.md) · [RUN](RUN.md) · [FAILURES](FAILURES.md)

## Inventory

Compared each `capture-evidence.py` path with `git diff 87291ffc4 HEAD -- <path>`. SHA-256 of all eleven base files matches the retained receipt. All eleven files have identical bytes at `70ab92b1`, draft HEAD and in the working tree. Comparing nonblank lines byte for byte verified the seven formatting-only files. Their exact source hashes still drift. The receipt's model hashes match both replay specs and differ for `Lifecycle.qnt`. [Capture](capture-evidence.py) · [Receipt](evidence/binding.json)

| Bound path | Change |
| --- | --- |
| `db/migrations/078_html_artifacts.sql` | Identical. `ChooseGc`, `LockGc`, `CheckGc`, `DeleteBlob`, and the FK and deferred trigger behavior remain in this file. |
| `db/migrations/079_page_version_ownership.sql` | Identical. Owner cascade remains part of remover `Link`. |
| `server/authorization/store.ts` | Identical. Transaction admission, `Begin`, `Commit`, and rollback boundary. |
| `server/content/binaryPages.ts` | Two executable function changes and blank lines. |
| `server/content/copiedContent.ts` | Blank lines only. |
| `server/content/pageContent.ts` | Blank lines only. |
| `server/db/pool.ts` | Blank lines only. |
| `server/htmlArtifactStore.ts` | Blank lines only. |
| `server/trash/restoreRows.ts` | Blank lines only. |
| `server/trash/service.ts` | Blank lines only. |
| `server/trash/storeRows.ts` | Blank lines only. |

Blank lines between declarations in `pageContent.ts`, `pool.ts`, and `service.ts` have no executable effect. The table includes the adjacent functions whose diff hunks show these boundaries.

## Changed functions

Source links point to the audited tree. **No executable change** means the diff adds blank lines only. The last column identifies the affected lifecycle step or replay action and records coverage gaps where applicable.

| Function | Classification | Lifecycle and replay |
| --- | --- | --- |
| [`storeFilePageBlob`](../../server/content/binaryPages.ts#L26) | No executable change | `Upsert` dispatches HTML to the private blob store. `Upload` and `Rewrite` call it. |
| [`uploadFilePage`](../../server/content/binaryPages.ts#L38) | No executable change | `Begin → Upsert → Link → Commit` for a new page. `Upload` and `SpaceUpload` exercise it. |
| [`readFilePageBytes`](../../server/content/binaryPages.ts#L61) | No executable change | Public-store read. No lifecycle transition. |
| [`replaceBinaryContent`](../../server/content/binaryPages.ts#L78) | Model and replay gap | `Row` locks the existing page and checks missing/deleted before calling the producer at line 84. For a byte producer, `Upsert` precedes the unchanged `Link` at lines 104–110. The draft accounts for the new order. `Rewrite` observes a sequential change of hash, so the replay cannot detect reversed lock order. |
| [`writeFilePageBytes`](../../server/content/binaryPages.ts#L119) | Model and replay gap | The outer transaction and eager upsert become a producer inside the replacement transaction. `Begin → Row → Upsert → Link` now applies. `Rewrite` calls this path without a competing writer or wait assertion. |
| [`readCopyContent`](../../server/content/copiedContent.ts#L16) | No executable change | Source `Row` and missing-source outcome. `StorageCopy` checks the wait and refusal after purge. `Copy` checks successful linking in the full lifecycle. |
| [`readPageContentRow`](../../server/content/pageContent.ts#L90) | No executable change | Read only. The locked `Row` operations use their own queries. |
| [`writePageContent`](../../server/content/pageContent.ts#L152) | No executable change | Existing `Row` at line 161, hash-preserving `UPDATE` at line 188, optional version `Link` at line 192, and deferred GC. Draft `touch` models the update with no version insertion. No native touch action. |
| [`markPageDeleted`](../../server/content/pageContent.ts#L238) | No executable change | `Row`, version `Link`, then deferred GC that retains the referenced blob. `Trash` and `SpaceTrash` cover committed results. |
| [`closeHandedOutClients`](../../server/db/pool.ts#L44) | No executable change | Shutdown policy lies outside the modeled `Abort`. |
| [`connectionOptions`](../../server/db/pool.ts#L50) | No executable change | Selects the schema for the SQL session. No lifecycle transition. |
| [`getPool`](../../server/db/pool.ts#L56) | No executable change | Connection provider for transactions and replay observers. Pool setup lies outside the model. |
| [`newListenClient`](../../server/db/pool.ts#L97) | No executable change | Listener setup lies outside the model. |
| [`readOnlyStatement`](../../server/db/pool.ts#L109) | No executable change | Tool admission and read-only routing lie outside the model. |
| [`commitSqlWrite`](../../server/db/pool.ts#L116) | No executable change | `Commit` checks the returned SQL command. Credential admission lies outside the storage checks. |
| [`toolQuery`](../../server/db/pool.ts#L127) | No executable change | Tool transaction wrapper has `Begin`, `Commit`, and rollback. The replay schedules do not target tool admission. |
| [`query`](../../server/db/pool.ts#L156) | No executable change | Routes SQL to the active client. The real upsert and reference writes in `StorageWriter` share their transaction. |
| [`withSavepoint`](../../server/db/pool.ts#L175) | No executable change | Savepoint rollback for an optional operation. `Abort` models transaction rollback. |
| [`queryOne`](../../server/db/pool.ts#L194) | No executable change | Reads the result of a SQL query, including the `Row` query in replacement and copy. |
| [`runTransaction`](../../server/db/pool.ts#L220) | No executable change | Real `Begin`, `Commit`, and rollback. Raw storage replay also uses its own SQL sessions. |
| [`redact`](../../server/db/pool.ts#L245) | No executable change | Connection diagnostic. No lifecycle transition. |
| [`storeArtifactBlob`](../../server/htmlArtifactStore.ts#L11) | No executable change | The conflict update acquires the blob lock at `Upsert`. `StorageWriter` checks the collector wait before `Link`. |
| [`readArtifactBytes`](../../server/htmlArtifactStore.ts#L22) | No executable change | Reads current or historical bytes. Replay compares committed references and blobs through database reads. |
| [`restoreRows`](../../server/trash/restoreRows.ts#L12) | No executable change | `Row → Link` locks old content, writes new content, moves history, then deletes old content. `Restore` compares version identity and metadata as well as reachability. |
| [`trashScopeFor`](../../server/trash/service.ts#L58) | No executable change | Admission outside the lifecycle model. |
| [`rowVisible`](../../server/trash/service.ts#L69) | No executable change | Admission outside the lifecycle model. |
| [`requireVisibleRow`](../../server/trash/service.ts#L83) | No executable change | Admission before replay's restore and purge handlers reach storage. |
| [`getTrashSettings`](../../server/trash/service.ts#L116) | No executable change | Retention policy read. No lifecycle transition. |
| [`setTrashRetention`](../../server/trash/service.ts#L122) | No executable change | Retention policy write. No artifact reference change. |
| [`purgeExpiredLazily`](../../server/trash/service.ts#L132) | No executable change | Selects work for the same remover path. Replay invokes purge explicitly. |
| [`clampLimit`](../../server/trash/service.ts#L185) | No executable change | Blank line between functions. No lifecycle transition. |
| [`listTrash`](../../server/trash/service.ts#L193) | No executable change | Listing delegates expiry purge. Replay invokes purge explicitly. |
| [`validVisibility`](../../server/trash/service.ts#L263) | No executable change | Blank line between declarations. No lifecycle transition. |
| [`restorePublicSettings`](../../server/trash/service.ts#L274) | No executable change | Public settings and savepoints lie outside artifact reachability. |
| [`restoreSpaceItem`](../../server/trash/service.ts#L295) | No executable change | Runs restore `Row` and `Link` inside its transaction. The replay tests page restore and space trash/purge. It has no space restore action. |
| [`restoreTrashItem`](../../server/trash/service.ts#L319) | No executable change | Dispatches the real page restore entry point used by `Restore`. |
| [`purgeTrashItem`](../../server/trash/service.ts#L333) | No executable change | Dispatches remover `Link` and deferred GC. `PurgeCopy`, `PurgeRestored`, and `SpacePurge` use it. |
| [`emptyTrash`](../../server/trash/service.ts#L341) | No executable change | Dispatches the same remover for each selected item. Replay exercises individual purges. |
| [`trashRows`](../../server/trash/storeRows.ts#L8) | No executable change | Delegates `Row` and version `Link` to `markPageDeleted`, then sets `trash_id`. `Trash` and `SpaceTrash` cover the committed effects. |

## Draft against the code

- `TouchReplace` uses one hash and one page for both actors. `touch` takes `Row`, leaves references intact at `Link`, and queues the old current hash. That matches an ordinary update with no explicit version insertion. Migration 078 fires on every content update and selects `OLD.artifact_sha256`. The collector locks before testing reachability, even when the hash stays owned. The model preserves that order and holds the page row through `Commit`. An ordinary write with `version: true` also inserts a historical reference and is outside this `touch` abstraction. [Model](Lifecycle.qnt#L86) · [Ordinary write](../../server/content/pageContent.ts#L160) · [Trigger](../../db/migrations/078_html_artifacts.sql#L25)
- With `pageFirst=true`, replacement waits for the page with no blob lock. The touch can reach `LockGc`, retain the blob at `CheckGc`, and commit. With `pageFirst=false`, replacement can hold the blob and wait for the page while touch holds the page and waits for that same blob. `waitsFor` contains both edges, so the old-order schedule can reach a cycle before `Abort`. This is a source-level reachability argument for the selected schedule. The draft treats a row as found when a current reference exists and abstracts away the deleted flag and file-kind admission. A historical version restore can link an existing hash without an upsert and is outside the byte replacement scenario. [Transitions](Lifecycle.qnt#L60) · [Wait edges](Lifecycle.qnt#L169) · [Replacement guard](../../server/content/binaryPages.ts#L78) · [Version restore](../../server/filePages.ts#L76)
- The direct storage replay still instantiates `Lifecycle` without the new required `pageFirst` constant. Its three plans exercise removers, upload-versus-GC, and copy-versus-purge. `Replay.qnt` collapses replacement into one committed-state action, using different bytes. Neither driver binds the touch-versus-same-byte-replace wait, checks that the waiting replacement leaves the blob available, or detects an inverted writer order. The independent D1–D3 test source supplies those assertions for both entry points, outside this packet. [Storage import and plans](StorageReplay.qnt#L2) · [Storage driver](storage-replay.mjs#L48) · [Sequential rewrite](Replay.qnt#L15) · [Native rewrite](replay.mjs#L87) · [Independent cases](../../server/content/artifactLockOrder.test.ts#L122)
- The full check matrix grows from 41 to 44 cases. The capture script still requires exactly 41 results. The full draft matrix and capture requirement disagree by three cases. [Matrix](check-model.py#L11) · [Capture guard](capture-evidence.py#L15)

## Code outside the binding list

No covered implementation moved from a bound source into an unbound file in this range. The reverse happened for the public byte replacement path. `server/filePages.ts:67` hands its blob producer to the bound `replaceBinaryContent`, which now controls when the callback runs. The public caller remains outside the list and outside the existing replay. In the same file, line 89 wraps an already resolved historical reference in a producer. That change introduces no upsert and leaves the historical version lookup before the replacement transaction. [Public replace](../../server/filePages.ts#L60) · [Version restore](../../server/filePages.ts#L76)

The replay already reaches unbound callers through the fixture and storage layer for copy and page or space trash. Page restore already delegates through `restoreText.ts`. These pre-existing dependencies are distinct from source relocation. The finite replay emits hashes for nine sources, while capture records eleven, including `storeRows.ts` and `pool.ts`. [Replay hash list](replay.mjs#L22) · [Fixture](../../server/fixture.ts) · [Storage copy](../../server/storage.ts#L1483) · [Page and space trash](../../server/storage.ts#L1710) · [Restore delegation](../../server/trash/restoreText.ts#L49) · [Capture hash list](capture-evidence.py)

## Result

The retained receipt applies to `87291ffc4` and frozen model `22a9da622`. The audit supports the draft's abstraction of the reproduced lock cycle and the fixed order for byte replacement. Rebinding still has to account for the missing model argument in the storage replay, the capture count, and native coverage of the lock-order guard. Those findings come from source inspection. This audit ran no Quint, TLC, replay, or tests.
