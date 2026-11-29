# Page write order source review at 32386683

## Result

Source audit only. The sync commit remains `2845896c9fa7934c5462b6d8732aa4556d0b47b5`.
The requested product head is `32386683`. All 90 changed covered files are inventoried below.
No model, configuration, property, mutant, checker or product source was changed.
No TLC, test, database experiment, commit, push or delegation ran.

A simple rebind is not supported by this review. A1 records a possible product lock cycle introduced by private HTML blob collection. The present model cannot represent that order. B1 to B6 record missing source bindings. No executed counterexample or current-head model pass is claimed.

## Governing records

- `.claude/skills/verify-page-write-order/SKILL.md`, read in full: source-change procedure, coverage, current limits, steps and sync marker.
- `docs/adr/0007-content-in-postgres-and-s3.md`, including both amendments: one content/version transaction, row-lock reads, tombstones, authorization tail, room publication and persistent retry.
- `tla/page-write-order/PROTOCOL.md`: retained rules 1 to 8 and 12 to 19; rule 3a permits flagged snapshot-only writes. Removed mirror rules stay removed.
- `docs/adr/0021-expected-principal-writes.md`, including amendments: initiating credential, refusal after tail admission and before domain work, explicit transaction client and confirmed COMMIT before publication.
- `docs/adr/0021-commenter-role-for-page-comments.md`: comment transactions are not body writers and do not enter the authorization tail after taking a page lock.
- `docs/adr/0025-page-index-consistency.md`: R1/R5 content-row-first indexing; R6 transaction client and post-commit ownership; flagged snapshot rule 3a. The other ADR numbered 0025, `0025-native-board-transition-boundaries.md`, concerns frontend lifetime and adds no server page-write step.
- `docs/adr/0045-html-artifacts.md`: private Postgres blob namespace, reference retention/collection and restored history. Read because migrations 078/079 and the new binary path depend on these decisions.
- Latest target review named by the skill: `tla/source-sync-target-merge-main-2026-11-10.md`. Its held binding is not a current-head receipt. Also read `tla/page-write-order/source-review-credential-admission.md` for the explicit-client and CredentialRefuse mapping.
- All nine `tla/page-write-order/*.tla` modules: `AssetPublication`, `MC`, `PageDocs`, `PageRequests`, `PageRoom`, `PageState`, `PageTree`, `PageWriteOrder`, `TreeMC`. Read `check.sh` without executing it.

The step names below are the model's names. `BodyLock`, `Base`, `BodyNew`, `BodyCommit` and `Commit` cover explicit body transformations. `FlushStart`, `FlushLock`, `FlushCommit`, `FlushFail`, `RoomIdleClose` and `RoomOpenLoad` cover room persistence. `RoomApply` follows committed replacement. `TimerAfterCommit` and `TimerFires` own quiet versions. `TakeFirst`, `CredentialAdmit`, `CredentialRefuse`, `TakeSecond` and `StructCommit` own structural writes. `LookupFail`, `ShutdownStore` and `AheadSaved` cover flagged snapshots. `PageTree` checks subtree path/revision order. `AssetPublication` checks private temporary bytes before atomic public publication, not the new private Postgres collector.

## Method and inventory

The range is `git diff 2845896c 32386683 -- <coverage paths>`, with paths extracted from the skill's coverage block. `db/migrations` is a directory entry, so all nine new migrations are included. The range contains 90 files, 1,738 insertions and 1,119 deletions. The whitespace-insensitive comparison used `git diff -w --ignore-blank-lines` only to identify formatting; the ordinary diff supplied function/trivia locations. No AST parser or type checker was run. “No executable change” below is a textual finding, not a claim of machine-checked AST equality.

Classes:

- F: same executable source; blank lines or comments only.
- N: executable or representation change with no modeled effect, within the stated abstraction limits.
- C: changed path already covered by named model steps, subject to the existing scope limits.
- P: possible order absent from the model; A1 needs product reproduction before model repair or rebinding.

| Changed covered file | Class | Source-change verdict |
| --- | --- | --- |
| `db/migrations/073_admin_activity_indexes.sql` | N | Audit indexes only; no page-write step. |
| `db/migrations/074_account_email_proofs.sql` | N | Account proof schema and invalidation triggers; no page-content lock or publication. |
| `db/migrations/077_sotai_notify_names.sql` | N | Rename notification functions and channels; transaction delivery stays at COMMIT. |
| `db/migrations/078_html_artifacts.sql` | P | Private blobs, references and deferred collection add an unmodeled lock dependency; finding A1. |
| `db/migrations/079_page_version_ownership.sql` | C | Approved-orphan cleanup precedes a version-owner FK; restore transfers history before deleting its old owner. Purge is outside the live-page model. |
| `db/migrations/080_remove_ukrainian.sql` | N | UI language data and constraints only. |
| `db/migrations/081_entra_delegated_upload.sql` | N | Transfer credential-kind constraint only. |
| `db/migrations/082_personal_spaces.sql` | N | Space kind, owner FK and uniqueness; no page-write order. |
| `db/migrations/083_welcome_tour_hint.sql` | N | Dismissed-hint constraint only. |
| `server/assetPublish.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/assetTransfer/complete.ts` | N | Tool names in error strings; upload assembly and publication order unchanged. |
| `server/assets.ts` | F | Blank lines and a product-name comment; private temporary write, atomic rename, then reference remain. |
| `server/auth/betterAuth.ts` | N | Product names, explicit Microsoft linking and extracted entraPlugin; admission still precedes domain writes. Binding gap B4. |
| `server/auth/expectedPrincipal.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/auth/identity.ts` | C | Delegated recheck uses the captured verified grant and key; acceptance/refusal remains before domain writes. Binding gap B5. |
| `server/auth/oauthRegistration.ts` | N | Internal OAuth endpoint rename; client, consent and token locks still precede recheck and registration. |
| `server/auth/socketAdmission.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/auth/socketPrincipal.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/auth/writeAdmission.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/auth/writeCredential.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/authorization/paths.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/authorization/resources.ts` | C | Optional Restrict follows CreateFolder inside the same authorization transaction; no content row precedes tail entry. |
| `server/authorization/store.ts` | C | Token audit metadata before log append; notification channel rename. TakeFirst, CredentialAdmit/Refuse and StructCommit order unchanged. |
| `server/collab.ts` | C | All explicit table patches and live restores stage on a copy before COMMIT and room publication. Origin/source labels and frontmatter helper rename have no order effect. |
| `server/comments/service.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/comments/store.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/confluenceImportRoutes.ts` | N | Captures initiating credential for background import; refusal precedes each accepted publication. |
| `server/confluenceImportRunner.ts` | C | Reauthenticates the initiating importer before each publication; existing restore/new-page transactions remain. Authorization decisions and batch atomicity are outside scope. |
| `server/content/assetFiles.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/binaryPages.ts` | P | Adds private artifact storage before locked replace; ordinary binary version order remains. Finding A1; binding gap B3. |
| `server/content/boardPersist.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/collabUpgrade.ts` | C | New dispatch gates RoomEdit, checkpoint replies and late unseeded-room refusal; accepted edits retain existing persistence owner. No checkpoint durability claim. |
| `server/content/debouncedWriter.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/derivedWrites.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/docBodySave.ts` | F | Comments and blank lines only; editDocBody still uses the common explicit body path. |
| `server/content/docYDoc.ts` | F | Comments and blank lines only; replacement keeps existing Yjs history. |
| `server/content/history.ts` | N | Reads private artifact version references beside asset references; no write or lock-order change. |
| `server/content/liveSnapshot.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/moveContent.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/newTextPages.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/offlineCreate.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/pageContent.ts` | C | Version rows add author and private blob reference; restore inserts new content and version on the caller client. Main write order unchanged. |
| `server/content/pageOrderIcon.ts` | C | Frontmatter helper rename; artifact uses the existing content-row-first index setter. Trigger-induced blob locking is A1. |
| `server/content/pagePath.ts` | N | Artifact title derivation only; path occupancy and locked body reads retain their order. |
| `server/content/relink.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/rename.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/restoreRoom.ts` | N | Empty board source label changes; locked restore and tombstones unchanged. |
| `server/content/restoreVersion.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/retryPolicy.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/roomMerge.ts` | N | Frontmatter helper rename; row/room merge still uses the locked snapshot. |
| `server/content/roomRegistry.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/roomSaveOwner.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/roomSnapshot.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/roomText.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/savedPage.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/snapshotBody.ts` | N | Frontmatter helper rename; flagged-copy serialization remains a read of the retained snapshot. |
| `server/content/storageHelpers.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/tablePersist.ts` | C | writeTableInTransaction accepts a replace callback as well as patches; applies it to a detached merge under BodyLock, with explicit version and post-commit publication. |
| `server/content/versions.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/content/yjsEngine.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/db/pool.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/db/runWrites.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/db/transactionContext.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/filePages.ts` | P | Upload/replace wrap blob storage and locked replace in one authorization transaction; private blob/page order adds A1. Restore selects immutable references before locked replacement. |
| `server/index.ts` | N | Startup marker migration before room/listener startup; new service registration and telemetry. New content writer is binding gap B6. |
| `server/indexV2/indexPage.ts` | P | Artifact size read retains content-row-first index order; existing indexed_rev UPDATE now invokes blob collection. A1. |
| `server/indexV2/pageMeta.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/indexV2/store.ts` | F | Blank lines and product-name comment only; derived-row SQL unchanged. |
| `server/initialProperties.ts` | F | Product-name comment and blank lines only. |
| `server/markdownImport/commit.ts` | N | Exports existing importer/asImporter helpers for Confluence; checks and transaction boundaries unchanged. |
| `server/mcp/pageWrites.ts` | N | Tool names, descriptions and audit metadata renamed; accepted calls still await editDocBody/createAuthorizedPage. |
| `server/notifications/store.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/pagePutRoute.ts` | C | Artifact order/icon select existing row-locked setters; other body writes keep their path. A1 applies to artifact content UPDATE. |
| `server/properties.ts` | N | Product-name symbols/options/response fields renamed consistently; sidecar edits retain row lock and explicit version. |
| `server/propsSidecar.ts` | P | Adds artifact to sidecar kinds, enabling content-row-first property writes against blob-first replace. A1. |
| `server/routes.ts` | C | Route handlers moved to separate modules; old call order retained, artifact branches added. Binding gaps B1 and B2. |
| `server/routesAssets.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/routesLive.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/shutdown.ts` | N | Joins audit retention and telemetry; unsaved flagged snapshot, stopRoomSaves and database shutdown order unchanged. |
| `server/spaceAppearance.ts` | N | Product-name helper/source labels renamed; settings lock and blob publication unchanged. |
| `server/storage.ts` | C | Copy-row SQL extracted, artifact references added, personal-space metadata added, unused file queue removed. B2; locked content/version order retained. |
| `server/tables/columns.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/tables/core.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/tasks/assignments.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/trash/restoreRows.ts` | C | Carries artifact references and moves all historic versions to fresh id before deleting old content. StructCommit retains history atomically. |
| `server/trash/restoreSupport.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `server/trash/restoreText.ts` | N | Recognizes .html when allocating a restored path; authorization-before-row order unchanged. |
| `server/trash/service.ts` | N | Artifact joins existing trash-kind sets; purge/restore transactions retain their order. |
| `server/trash/storeRows.ts` | F | Blank-line changes only; no executable change and no modeled transition changes. |
| `shared/expectedPrincipal.ts` | N | Expected-principal header product-name change; refusal still precedes modeled work. |

## Function inventory

Each row names one changed function or its textual owner. Blank lines and comments immediately beside a declaration are assigned to that owner; those rows can include an unchanged function body. This keeps formatting visible without calling it a behavior change. Nested apply callbacks use their named enclosing function unless a route or protocol callback needs a separate row below. Module constants, types, imports and SQL statements have separate rows after the functions.

| Source at product head | Function | Class | Mapping and verdict |
| --- | --- | --- | --- |
| `server/assetPublish.ts:29` | `safeAttachmentName` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assetPublish.ts:97` | `describe` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assetPublish.ts:111` | `publishAsset` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assetPublish.ts:122` | `publishAssetMetadata` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assetTransfer/complete.ts:25` | `settled` | N | Tool names in error messages only; assemble/private publication/reference commit order unchanged. |
| `server/assetTransfer/complete.ts:40` | `inQueue` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assetTransfer/complete.ts:53` | `assemble` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assetTransfer/complete.ts:83` | `precheck` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assetTransfer/complete.ts:99` | `completeUpload` | N | Tool names in error messages only; assemble/private publication/reference commit order unchanged. |
| `server/assets.ts:27` | `localPathFor` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assets.ts:31` | `localPut` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assets.ts:49` | `localRead` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assets.ts:61` | `getS3Client` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assets.ts:80` | `s3Bucket` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assets.ts:88` | `s3Put` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assets.ts:105` | `s3Read` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assets.ts:142` | `storeBlob` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assets.ts:154` | `sanitizeUrlFilename` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assets.ts:166` | `putAsset` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/assets.ts:188` | `getAsset` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/betterAuth.ts:61` | `mcpOptions` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/betterAuth.ts:137` | `sotaiMcpPlugin` | N | Internal endpoint and plugin names change; token resolution/revocation order retained. |
| `server/auth/betterAuth.ts:243` | `buildAuth` | N | Explicit account-link policy and extracted provider; domain admission order retained. |
| `server/auth/betterAuth.ts:386` | `getAuth` | N | Auth type renamed; instance lifetime unchanged. |
| `server/auth/expectedPrincipal.ts:17` | `assertExpectedPrincipal` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/expectedPrincipal.ts:24` | `httpWritePrecondition` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/expectedPrincipal.ts:30` | `socketWritePrecondition` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/identity.ts:81` | `header` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/identity.ts:88` | `bearerToken` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/identity.ts:99` | `runGrantBearer` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/identity.ts:109` | `sessionIdentity` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/identity.ts:127` | `mcpOAuthIdentity` | N | Calls renamed internal verifier; registration locks and recheck retained. |
| `server/auth/identity.ts:165` | `entraDelegatedIdentity` | C | Retains the verified grant on the resolved identity before later admission. |
| `server/auth/identity.ts:187` | `personalTokenIdentity` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/identity.ts:198` | `credentialIdentity` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/identity.ts:218` | `resolveIdentity` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/identity.ts:236` | `credentialStillValid` | C | Rechecks the original delegated token locally; modeled CredentialAdmit/Refuse boundary unchanged. |
| `server/auth/identity.ts:278` | `stillActive` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/identity.ts:314` | `isCrossOriginCookieWrite` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/identity.ts:336` | `requireIdentity` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/identity.ts:361` | `optionalIdentity` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/oauthRegistration.ts:5` | `lockRegistrationGrant` | C | Same parent-to-child locks, then renamed verifier, then original grant comparison. |
| `server/auth/socketAdmission.ts:10` | `prepareSocketAdmission` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/socketPrincipal.ts:10` | `admitSocketOrigin` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/socketPrincipal.ts:25` | `admitSocketPrincipal` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/writeAdmission.ts:6` | `admitCredentialWrite` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/writeCredential.ts:14` | `bindWriteCredential` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/auth/writeCredential.ts:25` | `runWithWriteCredential` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/paths.ts:4` | `recordRenamedPaths` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/resources.ts:27` | `createSpace` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/resources.ts:43` | `childPath` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/resources.ts:50` | `parentFor` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/resources.ts:92` | `createFolder` | C | CreateFolder then optional Restrict inside the existing tail transaction. |
| `server/authorization/resources.ts:109` | `createPage` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/resources.ts:166` | `descendants` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/resources.ts:175` | `remove` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/resources.ts:204` | `move` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/resources.ts:257` | `createFormFromTable` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/resources.ts:275` | `movePageToPath` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/resources.ts:283` | `moveToParentPath` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/resources.ts:298` | `createWrittenPage` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/resources.ts:321` | `renamePage` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/authorization/store.ts:238` | `apply` | C | Adds audit metadata before authorization_log append; same tail/client and StructCommit. Channel rename does not move delivery. |
| `server/collab.ts:217` | `persistDoc` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/collab.ts:780` | `seedTableYDoc` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/collab.ts:1049` | `applyTableReplace` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/collab.ts:1086` | `replaceTableInRoom` | C | Replaces on a detached copy via writeTableInTransaction, then common after-COMMIT publication; BodyCommit(restore), RoomApply. |
| `server/collab.ts:1101` | `getLiveTable` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/collab.ts:1143` | `editTableDoc` | C | Removes direct room mutation/flush branch; every caller uses BodyLock, BodyCommit, RoomApply. |
| `server/collab.ts:1162` | `isBoardEntry` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/collab.ts:1271` | `elementContent` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/collab.ts:1383` | `boardSceneFromYDoc` | N | Scene source label only. |
| `server/collab.ts:1479` | `isLiveBoard` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/collab.ts:1500` | `boardSnapshotForSvg` | N | Empty-scene source label only; old tombstones retained. |
| `server/collab.ts:1678` | `editDocBodyWith` | N | Frontmatter helper/local name only; Base and BodyNew remain under lock. |
| `server/collab.ts:1836` | `attachToServer` | C | Supplies the seeded-state guard to the upgrade handler; refused connections cannot start RoomEdit. |
| `server/comments/service.ts:49` | `listThreads` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/service.ts:56` | `lockThread` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/service.ts:73` | `reread` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/service.ts:81` | `createThread` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/service.ts:101` | `reply` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/service.ts:120` | `setResolved` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/service.ts:134` | `editComment` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/service.ts:156` | `deleteComment` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/service.ts:187` | `lockComment` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/service.ts:218` | `notify` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/store.ts:59` | `toComment` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/store.ts:74` | `toThread` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/store.ts:95` | `listThreads` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/store.ts:108` | `getThread` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/store.ts:122` | `insertThread` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/store.ts:143` | `insertComment` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/store.ts:152` | `lockLiveComment` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/store.ts:205` | `participantIds` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/comments/store.ts:214` | `usersByIdsOrHandles` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/confluenceImportRoutes.ts:13` | `registerImportRoutes` | N | Captures copied headers and original credential for the background importer. |
| `server/confluenceImportRunner.ts:35` | `publisher` | N | New reauthentication and edit-role gate before publication. |
| `server/confluenceImportRunner.ts:43` | `runWhiteboardImportJob` | C | Uses initiating caller before existing restore/tail creation; writes still use common commit owners. |
| `server/confluenceImportRunner.ts:107` | `runImportJob` | C | Same credential gate per page; AuthorityLost ends the job. Accepted writes keep prior transactions. |
| `server/content/assetFiles.ts:12` | `setSpaceAssetMode` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/binaryPages.ts:26` | `storeFilePageBlob` | P | New private-blob upsert path; blob lock can precede page lock. A1. |
| `server/content/binaryPages.ts:38` | `uploadFilePage` | C | Blob/reference/initial version inside authorization transaction; creation outside one-page bounds. |
| `server/content/binaryPages.ts:61` | `readFilePageBytes` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/binaryPages.ts:73` | `replaceBinaryContent` | P | Locked content and version share transaction, but caller now holds private blob lock. A1. |
| `server/content/binaryPages.ts:113` | `writeFilePageBytes` | P | Encloses storeFilePageBlob then replaceBinaryContent in tail transaction. A1. |
| `server/content/boardPersist.ts:18` | `writeBoardSceneCommitted` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/collabUpgrade.ts:102` | `frameTopType` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/collabUpgrade.ts:112` | `installCollabDispatch` | C | Replaces makeSilentViewer/makeReadOnly; admits data before reference listeners, refuses unauthorized updates, checkpoints state vectors. RoomEdit remains optional. |
| `server/content/collabUpgrade.ts:177` | `collabUpgradeHandler` | C | Origin and identity gates retained; rejects artifacts and rooms closed during admission before setupWSConnection. |
| `server/content/debouncedWriter.ts:13` | `createDebouncedWriter` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/derivedWrites.ts:23` | `updateTableDoc` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/derivedWrites.ts:78` | `restoreFormWhole` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/derivedWrites.ts:89` | `restoreBaseWhole` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/docBodySave.ts:18` | `editDocBody` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/docYDoc.ts:26` | `replaceDocText` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/docYDoc.ts:45` | `docYDocHasText` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/history.ts:14` | `listPageVersions` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/history.ts:23` | `readPageVersion` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/history.ts:29` | `readFileVersion` | N | Reads either immutable asset or artifact reference; no write. |
| `server/content/liveSnapshot.ts:6` | `mergeLiveSnapshot` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/liveSnapshot.ts:25` | `publishSnapshot` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/moveContent.ts:17` | `moveContentPaths` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/moveContent.ts:40` | `moveTreeFiles` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/newTextPages.ts:26` | `indexNewTextPages` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/offlineCreate.ts:33` | `decodeClientState` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/pageContent.ts:90` | `readPageContentRow` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/pageContent.ts:152` | `writePageContent` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/pageContent.ts:238` | `markPageDeleted` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/pageContent.ts:255` | `insertVersion` | C | Copies author and artifact reference with body/rev inside the same transaction; ExplicitVersions. |
| `server/content/pageContent.ts:283` | `restoreContentRow` | C | New content row, explicit version and index identity on caller client; artifact reference included. |
| `server/content/pageOrderIcon.ts:20` | `readableKeys` | N | Renamed frontmatter type/helper only. |
| `server/content/pageOrderIcon.ts:29` | `setDocIconCover` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/pageOrderIcon.ts:43` | `setDocOrder` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/pageOrderIcon.ts:61` | `setBoardOrder` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/pageOrderIcon.ts:79` | `setBoardIcon` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/pageOrderIcon.ts:91` | `setSchemaFields` | N | Renamed frontmatter helper inside existing BodyLock callback. |
| `server/content/pageOrderIcon.ts:139` | `setIndexOnlyField` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/pageOrderIcon.ts:149` | `setBinaryPageOrder` | C | Artifact uses existing content-row-first setter; A1 trigger caveat. |
| `server/content/pageOrderIcon.ts:154` | `setBinaryPageIcon` | C | Artifact uses existing content-row-first setter; A1 trigger caveat. |
| `server/content/pagePath.ts:12` | `readCommittedBody` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/pagePath.ts:40` | `uniqueRelPath` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/pagePath.ts:55` | `pathDerivedTitle` | N | Adds artifact to filename-derived titles. |
| `server/content/relink.ts:19` | `rewriteLinksAfterMove` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/relink.ts:66` | `rebaseMovedLinks` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/rename.ts:9` | `renameDocDirect` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/rename.ts:16` | `renameTableFile` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/rename.ts:23` | `renameFormDirect` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/restoreRoom.ts:24` | `restoreDocBody` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/restoreRoom.ts:52` | `restoreBoardBody` | N | Empty scene source label; BodyCommit(restore) and tombstones unchanged. |
| `server/content/restoreRoom.ts:83` | `restoreTableBody` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/restoreVersion.ts:19` | `restoreVersion` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/roomMerge.ts:13` | `mergeRoomIntoRow` | N | Renamed metadata reader; FlushCommit still merges locked row and room. |
| `server/content/roomSaveOwner.ts:62` | `createRoomSave` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/roomSaveOwner.ts:183` | `structuredPersistOk` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/roomSaveOwner.ts:223` | `closeRoom` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/roomSaveOwner.ts:294` | `flushExplicit` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/roomSnapshot.ts:17` | `loadSnapshot` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/roomSnapshot.ts:54` | `mergeSnapshot` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/roomSnapshot.ts:102` | `initRoomSnapshot` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/roomText.ts:24` | `stripCarriageReturns` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/roomText.ts:45` | `replaceYText` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/savedPage.ts:30` | `unanswered` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/savedPage.ts:38` | `readRow` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/savedPage.ts:45` | `savedMeta` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/savedPage.ts:72` | `indexBehind` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/snapshotBody.ts:14` | `snapshotBody` | N | Renamed metadata reader; no commit or room mutation. |
| `server/content/storageHelpers.ts:4` | `posixParent` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/storageHelpers.ts:10` | `isUniqueViolation` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/storageHelpers.ts:14` | `countTrashChildren` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/tablePersist.ts:61` | `tableWriteRefusal` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/tablePersist.ts:94` | `persistTableDoc` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/tablePersist.ts:189` | `readTableWithPending` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/tablePersist.ts:226` | `writeTableInTransaction` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/versions.ts:53` | `cancelVersionTimer` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/content/versions.ts:65` | `writeTimerVersion` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:18` | `activeTransactionClient` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:44` | `closeHandedOutClients` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:50` | `connectionOptions` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:56` | `getPool` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:97` | `newListenClient` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:109` | `readOnlyStatement` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:116` | `commitSqlWrite` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:127` | `toolQuery` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:156` | `query` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:175` | `withSavepoint` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:194` | `queryOne` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:220` | `runTransaction` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/pool.ts:245` | `redact` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/runWrites.ts:70` | `toolStatementBounds` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/runWrites.ts:82` | `commitRunWrite` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/transactionContext.ts:8` | `sqlTransactionClient` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/transactionContext.ts:14` | `inSqlTransaction` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/db/transactionContext.ts:28` | `afterSqlCommit` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/filePages.ts:21` | `inspectFilePageUpload` | N | Recognizes bounded HTML input before storage. |
| `server/filePages.ts:61` | `replaceFilePage` | P | Tail transaction stores blob before page lock. A1. |
| `server/filePages.ts:82` | `restoreFilePageVersion` | C | Selects immutable asset/artifact reference; replace locks current row and versions in one transaction. Private store lifecycle is outside AssetPublication. |
| `server/index.ts:196` | `main` | N | Migration before live server; audit/email startup and route registration do not change live write steps. B6. |
| `server/indexV2/indexPage.ts:48` | `readCommitted` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/indexPage.ts:62` | `attempt` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/indexPage.ts:82` | `writeIndex` | P | Reads artifact size under current content lock; indexed_rev UPDATE invokes new deferred blob lock. A1. |
| `server/indexV2/indexPage.ts:162` | `indexPage` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/indexPage.ts:184` | `logPending` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/indexPage.ts:197` | `indexForeground` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/pageMeta.ts:13` | `posixParent` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/pageMeta.ts:27` | `frontmatterJson` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/pageMeta.ts:38` | `writePageRows` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/store.ts:43` | `foldersOf` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/store.ts:65` | `loadPages` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/store.ts:84` | `loadFiles` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/store.ts:123` | `loadAppPages` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/store.ts:184` | `linkSpace` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/store.ts:199` | `readGenerations` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/store.ts:209` | `linkSpaces` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/indexV2/store.ts:226` | `resolveOwnLinks` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/initialProperties.ts:14` | `withInitialProperties` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/markdownImport/commit.ts:46` | `asImporter` | N | Export only; rejection handling unchanged. |
| `server/markdownImport/commit.ts:56` | `importer` | N | Export only; original caller and scope/space checks unchanged. |
| `server/markdownImport/commit.ts:78` | `withinDeadline` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/markdownImport/commit.ts:98` | `createImportRoot` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/markdownImport/commit.ts:111` | `liveRoot` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/markdownImport/commit.ts:135` | `commitPage` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/mcp/pageWrites.ts:20` | `registerPageWrites` | N | MCP names/descriptions/audit strings only; create/update still await committed storage. |
| `server/notifications/store.ts:90` | `getAccessRequestSummary` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:108` | `createAccessRequest` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:127` | `decideAccessRequest` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:149` | `revertAccessRequestToPending` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:171` | `listAccessRequestRecipients` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:185` | `listNotifiedRecipients` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:199` | `insertNotifications` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:220` | `insertCommentNotifications` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:251` | `insertTaskNotifications` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:346` | `toCommentItem` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:394` | `toTaskItem` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:426` | `listFeedKeys` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:448` | `listNotificationsByIds` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:463` | `unreadParts` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/notifications/store.ts:489` | `markNotificationsRead` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/pagePutRoute.ts:17` | `registerPagePutRoute` | C | Artifact presentation edits route to existing row-locked setters; no new body-save path. |
| `server/properties.ts:178` | `normalizeTags` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/properties.ts:192` | `sotaiValue` | N | Product-name helper/type/option/response rename; property transform and locked write order unchanged. |
| `server/properties.ts:212` | `dateLines` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/properties.ts:230` | `foreignSotaiKeys` | N | Product-name helper/type/option/response rename; property transform and locked write order unchanged. |
| `server/properties.ts:238` | `sotaiValueKeys` | N | Product-name helper/type/option/response rename; property transform and locked write order unchanged. |
| `server/properties.ts:244` | `sotaiKeysOf` | N | Product-name helper/type/option/response rename; property transform and locked write order unchanged. |
| `server/properties.ts:250` | `effectiveTypes` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/properties.ts:288` | `indexedResponse` | N | Product-name helper/type/option/response rename; property transform and locked write order unchanged. |
| `server/properties.ts:310` | `responseFor` | N | Product-name helper/type/option/response rename; property transform and locked write order unchanged. |
| `server/properties.ts:364` | `planPropertyEdits` | N | Product-name helper/type/option/response rename; property transform and locked write order unchanged. |
| `server/properties.ts:504` | `updateEmbeddedProperties` | N | Product-name helper/type/option/response rename; property transform and locked write order unchanged. |
| `server/properties.ts:529` | `updateSidecarProperties` | N | Product-name helper/type/option/response rename; property transform and locked write order unchanged. |
| `server/propsSidecar.ts:16` | `usesSidecar` | P | Artifact added to SIDECAR_KINDS; updateSidecarText now reaches A1 for artifact pages. |
| `server/propsSidecar.ts:20` | `readSidecarText` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/propsSidecar.ts:27` | `updateSidecarText` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/propsSidecar.ts:37` | `putSidecarText` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/propsSidecar.ts:55` | `editSidecarText` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/routes.ts:39` | `registerRoutes` | C | Registers extracted modules; moved handlers need coverage B1. |
| `server/routesAssets.ts:19` | `requireUploadPage` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/routesAssets.ts:25` | `requireUploadAuthority` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/routesAssets.ts:31` | `registerAssetRoutes` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/routesLive.ts:12` | `writeBoardSvgLiveAware` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/shutdown.ts:49` | `trackAdmittedRequests` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/shutdown.ts:60` | `requestsDone` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/shutdown.ts:79` | `shutdown` | N | Audit/telemetry joins added; LookupFail/ShutdownStore, stopRoomSaves and pool close retain order. |
| `server/spaceAppearance.ts:68` | `readSotaiText` | N | Product-name rename only; settings and reference transaction unchanged. |
| `server/spaceAppearance.ts:190` | `readSiteSettings` | N | Product-name rename only; settings and reference transaction unchanged. |
| `server/spaceAppearance.ts:206` | `readSiteCss` | N | Product-name rename only; settings and reference transaction unchanged. |
| `server/spaceAppearance.ts:236` | `readPdfChromeSource` | N | Product-name rename only; settings and reference transaction unchanged. |
| `server/spaceAppearance.ts:341` | `inspect` | N | Product-name rename only; settings and reference transaction unchanged. |
| `server/spaceAppearance.ts:586` | `readSotaiSettingsFile` | N | Product-name rename only; settings and reference transaction unchanged. |
| `server/spaceAppearance.ts:599` | `writeSotaiSettingsFile` | N | Product-name rename only; settings and reference transaction unchanged. |
| `server/spaceAppearance.ts:620` | `writeSotaiFile` | N | Product-name rename only; settings and reference transaction unchanged. |
| `server/storage.ts:129` | `isUnderTemplates` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/storage.ts:142` | `readSotaiKeys` | N | Product-name symbol/marker rename only; common locked body-write boundary retained. |
| `server/storage.ts:154` | `currentSotaiKeys` | N | Product-name symbol/marker rename only; common locked body-write boundary retained. |
| `server/storage.ts:215` | `withTablePageFields` | N | Product-name symbol/marker rename only; common locked body-write boundary retained. |
| `server/storage.ts:423` | `spaceExists` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/storage.ts:440` | `rowToSpaceInfo` | N | Adds space kind to metadata. |
| `server/storage.ts:631` | `relPathStem` | N | Adds .html filename handling. |
| `server/storage.ts:797` | `createPage` | N | Refuses artifact kind; file creation stays on upload path. |
| `server/storage.ts:949` | `insertSpaceRow` | N | Adds personal-space kind/owner and conflict message; no page transaction reorder. |
| `server/storage.ts:998` | `noteSpaceNameChange` | N | Product-name symbol/marker rename only; common locked body-write boundary retained. |
| `server/storage.ts:1020` | `createSpace` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/storage.ts:1036` | `createPersonalSpace` | N | New space identity helper; existing caller owns authorization transaction. |
| `server/storage.ts:1048` | `personalSpaceOwners` | N | Space metadata read only. |
| `server/storage.ts:1054` | `spaceKinds` | N | Space metadata read only. |
| `server/storage.ts:1060` | `isPersonalSpace` | N | Space metadata read only. |
| `server/storage.ts:1079` | `writeDocBody` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/storage.ts:1109` | `rewriteTableFormFrontmatter` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/storage.ts:1134` | `writeDocBodyIfChanged` | N | Product-name symbol/marker rename only; common locked body-write boundary retained. |
| `server/storage.ts:1206` | `composeTableFile` | N | Product-name symbol/marker rename only; common locked body-write boundary retained. |
| `server/storage.ts:1220` | `writeTableDoc` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/storage.ts:1288` | `writeFormDoc` | N | Product-name symbol/marker rename only; common locked body-write boundary retained. |
| `server/storage.ts:1325` | `healFormTablePath` | N | Product-name symbol/marker rename only; common locked body-write boundary retained. |
| `server/storage.ts:1415` | `rewritePageText` | N | Product-name metadata and artifact branch; no persistence boundary. |
| `server/storage.ts:1464` | `copyPage` | C | Extracted locked read/new-row insert preserve caller client; copies artifact reference, then explicit version. B2. |
| `server/storage.ts:1598` | `renamePageSlug` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tables/columns.ts:14` | `columnIdFromName` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tables/columns.ts:33` | `addColumn` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tables/columns.ts:65` | `updateColumn` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tables/core.ts:50` | `applyPatch` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tables/core.ts:75` | `loadDoc` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tables/core.ts:84` | `findColumn` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tables/core.ts:93` | `findView` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tables/core.ts:114` | `checkCellLengths` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tables/core.ts:137` | `getTableSnapshot` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tables/core.ts:145` | `getComputedSnapshot` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tables/core.ts:163` | `readTableMarkdown` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tables/core.ts:172` | `restoreTableFromMarkdown` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tasks/assignments.ts:44` | `assignees` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tasks/assignments.ts:53` | `personKeysOf` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tasks/assignments.ts:65` | `activeReaders` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/tasks/assignments.ts:84` | `recordAssignments` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/restoreRows.ts:12` | `restoreRows` | C | Locks trashed rows under tail; creates fresh id/version, transfers old history, then deletes old content atomically. RestoreHolds/ExplicitVersions intent retained. |
| `server/trash/restoreSupport.ts:9` | `restoredPathMapper` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/restoreText.ts:18` | `suffixedRel` | N | Module extension list adds .html; destination naming changes, not lock/commit order. |
| `server/trash/restoreText.ts:25` | `restoreTextPageItem` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:58` | `trashScopeFor` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:69` | `rowVisible` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:83` | `requireVisibleRow` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:116` | `getTrashSettings` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:122` | `setTrashRetention` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:132` | `purgeExpiredLazily` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:185` | `clampLimit` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:193` | `listTrash` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:263` | `validVisibility` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:274` | `restorePublicSettings` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:295` | `restoreSpaceItem` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:319` | `restoreTrashItem` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:333` | `purgeTrashItem` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/service.ts:341` | `emptyTrash` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `server/trash/storeRows.ts:8` | `trashRows` | F | Blank lines or adjacent comments only; executable function order unchanged. |
| `shared/expectedPrincipal.ts:28` | `principalRefusal` | F | Blank lines or adjacent comments only; executable function order unchanged. |

### Removed functions and moved callbacks

These rows cover functions no longer present at their old location and the route callbacks extracted from the large `registerRoutes` function.

| Old owner / current source | Function or callback | Class | Mapping and verdict |
| --- | --- | --- | --- |
| `server/storage.ts` (removed) | `withDocFileLock` | N | Unused process-local file queue removed. No remaining server/shared reference found. PostgreSQL `BodyLock` remains the serialization boundary. |
| `server/auth/betterAuth.ts` → `server/auth/microsoftSignIn.ts:8` | `entraPlugin` | N | Provider extraction plus captured tenant metadata/link guard; no page writer. B4. |
| `server/content/collabUpgrade.ts` (removed) | `makeReadOnly` | C | `installCollabDispatch` now refuses writes before Yjs listeners; admitted RoomEdit persists as before. |
| `server/content/collabUpgrade.ts` (removed) | `makeSilentViewer` | C | Same dispatcher drops visitor awareness and inbound non-sync data; no new write. |
| `server/routes.ts` → `server/spaceRoutes.ts` | `buildAgentRulesInfo` | N | Read-only projection moved; no write-order effect. |
| `server/routes.ts` → `server/spaceRoutes.ts` | `GET /api/spaces` | N | Read projection adds guest/count handling; no content writer. |
| `server/routes.ts` → `server/spaceRoutes.ts` | `POST /api/spaces` | C | Same createSpace authorization owner. |
| `server/routes.ts` → `server/spaceRoutes.ts` | `GET /api/spaces/:space/tags` | N | Read-only; readable-space policy changes outside model. |
| `server/routes.ts` → `server/spaceRoutes.ts` | `GET /api/spaces/:space/unresolved-links` | N | Read-only policy gate; no write. |
| `server/routes.ts` → `server/spaceRoutes.ts` | `GET /api/spaces/:space/orphans` | N | Read-only policy gate; no write. |
| `server/routes.ts` → `server/spaceRoutes.ts` | `GET /api/spaces/:space/graph` | N | Read-only policy gate; no write. |
| `server/routes.ts` → `server/spaceRoutes.ts` | `GET /api/spaces/:space/tree` | N | Read-only policy gate; no write. |
| `server/routes.ts` → `server/spaceRoutes.ts` | `GET /api/spaces/:space/templates` | N | Read-only; no write. |
| `server/routes.ts` → `server/spaceRoutes.ts` | `POST /api/spaces/:space/file` | C | Same createWrittenPage tail; adds HTML upload to common binary path. A1 applies to later replacement. |
| `server/routes.ts` → `server/pageRoutes.ts` | `POST /api/pages/validate-recents` | N | Read-only validation. |
| `server/routes.ts` → `server/pageRoutes.ts` | `POST /api/pages` | C | Same createPageRecorded owner and initial snapshot validation. |
| `server/routes.ts` → `server/pageRoutes.ts` | `GET /api/pages/:id` | N | Read-only with audit. |
| `server/routes.ts` → `server/pageRoutes.ts` | `POST /api/pages/:id/file` | P | Same replaceFilePage owner, now permits artifact; A1. |
| `server/routes.ts` → `server/pageRoutes.ts` | `GET /api/pages/:id/my-role` | N | Read-only. |
| `server/routes.ts` → `server/pageStructureRoutes.ts` | `POST /api/pages/:id/move` | C | Same authzResources.movePageToPath; TakeFirst before subtree locks. |
| `server/routes.ts` → `server/pageStructureRoutes.ts` | `POST /api/pages/:id/copy` | C | Same createWrittenPage/copyPage; locked source and new content/version transaction. |
| `server/routes.ts` → `server/pageStructureRoutes.ts` | `POST /api/pages/:id/duplicate` | C | Same createWrittenPage/duplicatePage owner. |
| `server/routes.ts` → `server/pageStructureRoutes.ts` | `POST /api/pages/:id/rename` | C | Same live/body transformation or structural slug rename; artifact now refuses separate title. |
| `server/routes.ts` → `server/pageStructureRoutes.ts` | `POST /api/pages/:id/slug` | C | Same authzResources.renamePage; StructCommit before post-commit relink. |
| `server/routes.ts` → `server/pageStructureRoutes.ts` | `DELETE /api/pages/:id` | C | Same authzResources.remove; tail, row locks, delete, then room close. |
| `server/routes.ts` → `server/pageHistoryRoutes.ts` | `GET /api/pages/:id/history` | N | Same version list read. |
| `server/routes.ts` → `server/pageHistoryRoutes.ts` | `GET /api/pages/:id/history/:rev` | N | Same version/body read; private reference included. |
| `server/routes.ts` → `server/pageHistoryRoutes.ts` | `GET /api/pages/:id/history/:rev/file` | N | Artifact redirect added; asset transport headers grouped, no write. |
| `server/routes.ts` → `server/pageHistoryRoutes.ts` | `POST /api/pages/:id/restore/:sha` | C | Same restoreVersion or restoreFilePageVersion; artifact joins binary branch, explicit locked version. |
| `server/routes.ts` → `server/pageIndexRoutes.ts` | `GET /api/pages/:id/backlinks` | N | Moved read-only index/graph/embed callback; no content transaction. |
| `server/routes.ts` → `server/pageIndexRoutes.ts` | `GET /api/pages/:id/graph` | N | Moved read-only index/graph/embed callback; no content transaction. |
| `server/routes.ts` → `server/pageIndexRoutes.ts` | `GET /api/pages/:id/meta` | N | Moved read-only index/graph/embed callback; no content transaction. |
| `server/routes.ts` → `server/pageIndexRoutes.ts` | `GET /api/pages/:id/embed` | N | Moved read-only index/graph/embed callback; no content transaction. |
| `server/routes.ts` → `server/pageIndexRoutes.ts` | `GET /api/pages/:id/subtree` | N | Moved read-only index/graph/embed callback; no content transaction. |
| `server/routes.ts` → `server/shareRoutes.ts` | `GET /api/pages/:id/shares` | N | Moved share-policy read; no body writer. |
| `server/routes.ts` → `server/shareRoutes.ts` | `GET /api/share/:token` | N | Moved share-policy read; no body writer. |
| `server/routes.ts` → `server/shareRoutes.ts` | `GET /api/share/:token/links` | N | Moved share-policy read; no body writer. |
| `server/routes.ts` → `server/searchRoutes.ts` | `GET /api/search` | N | Moved search/resolve read; no body writer. |
| `server/routes.ts` → `server/searchRoutes.ts` | `GET /api/resolve` | N | Moved search/resolve read; no body writer. |

### Nested function details

These named callbacks share the enclosing function's verdict. Each has a separate row because its order is part of the protocol or its executable body changed.

| Source owner | Function or callback | Class | Verdict |
| --- | --- | --- | --- |
| `server/content/debouncedWriter.ts` | `createDebouncedWriter.run` | F | Blank lines only; in-flight promise identity retained. |
| `server/content/debouncedWriter.ts` | `createDebouncedWriter.flush` | F | Blank lines only; clears pending timer before running. |
| `server/content/roomSaveOwner.ts` | `createRoomSave.scheduleRetry` | F | Blank lines only; retry remains outside old transaction context. |
| `server/content/roomSaveOwner.ts` | `createRoomSave.runSave` | F | Blank lines only; FlushStart consumes dirty state, failed persistence retains it, successful generations complete. |
| `server/content/roomSaveOwner.ts` | `createRoomSave` debounced writer callback | F | Blank lines only; joins the existing in-flight save. |
| `server/content/pageContent.ts` | `writePageContent.write` | F | Blank lines only in callback; BodyLock, deleted fence, apply, content UPDATE, explicit version, assignments unchanged. The called version insert changes separately. |
| `server/content/roomText.ts` | `replaceYText.apply` | F | Adjacent blank lines only; delete/insert span unchanged. |
| `server/content/collabUpgrade.ts` | `installCollabDispatch.refuse` | C | New read-only control reply; writes no content. |
| `server/content/collabUpgrade.ts` | `installCollabDispatch` send wrapper | C | Drops visitor awareness before send; no content commit. |
| `server/content/collabUpgrade.ts` | `installCollabDispatch` emit wrapper | C | Validates sync frames before Yjs dispatch; refuses unauthorized updates. Checkpoint response is a room vector, not a Postgres version receipt. |
| `server/content/collabUpgrade.ts` | `collabUpgradeHandler` handleUpgrade callback | C | Seeded-state check precedes session binding, dispatcher and setupWSConnection. |
| `server/content/collabUpgrade.ts` | `collabUpgradeHandler` watchAccess callback | C | Updates rank before refusal/close; no change to accepted room persistence. |
| `server/auth/betterAuth.ts` | `sotaiVerifyMcpAccessToken` endpoint callback | N | Comment/name changes only; token checks retained. |
| `server/auth/betterAuth.ts` | `sotaiListMcpConnections` endpoint callback | N | Endpoint name only; read behavior retained. |
| `server/auth/betterAuth.ts` | `sotaiRevokeMcpConnection` endpoint callback | N | Endpoint name only; revocation order retained. |
| `server/auth/betterAuth.ts` | `buildAuth.user.validateUserInfo` | N | New explicit link branch; accepted identity still passes common transaction admission. |
| `server/index.ts` | `uncaughtException` callback | N | Joins telemetry and Sentry before exit; no new content write. |

### Non-function changes

| Source | Changed declaration or SQL unit | Class | Verdict |
| --- | --- | --- | --- |
| `db/migrations/073_admin_activity_indexes.sql` | Four `CREATE INDEX` statements | N | Audit lookup only. |
| `db/migrations/074_account_email_proofs.sql` | Schema and both invalidation trigger functions | N | Account/email proof writes only; no page lock or authz-tail entry. |
| `db/migrations/077_sotai_notify_names.sql` | Both renamed notification trigger functions | N | Payload/channel names change; notifications retain transaction delivery. |
| `db/migrations/078_html_artifacts.sql:25` | `collect_html_artifact_blob` | P | Deferred page-row-to-blob lock can oppose blob-to-page replace. A1. |
| `db/migrations/078_html_artifacts.sql` | Private blob table, references, constraints, indexes and three triggers | P | Whole blob bytes exist before reference; new collector locking is not AssetPublication. A1. |
| `db/migrations/079_page_version_ownership.sql` | Orphan cleanup `DO` block and owner FK | C | Startup refuses unapproved nonempty cleanup; retained history is moved before old-owner deletion. Live purge is outside one-page model. |
| `db/migrations/080_remove_ukrainian.sql` | UI-language updates/constraints | N | No page-body update. |
| `db/migrations/081_entra_delegated_upload.sql` | Credential-kind constraint | N | No assembly/publication step. |
| `db/migrations/082_personal_spaces.sql` | Kind/owner columns and unique index | N | Space metadata only. |
| `db/migrations/083_welcome_tour_hint.sql` | Hint constraint | N | User hint only. |
| `server/collab.ts` | Table/board origins and scene source labels | N | Representation changes, no transaction step. Seed marker remains `seeded`. |
| `server/content/pageContent.ts` | `saveActorId` import | N | Version attribution only; function row covers insert. |
| `server/content/retryPolicy.ts` | Declaration spacing | F | Retry base/cap unchanged. |
| `server/content/roomRegistry.ts` | Shared registry declaration spacing | F | Room owner and hooks unchanged. |
| `server/content/yjsEngine.ts` | CommonJS import spacing | F | Engine dispatch unchanged. |
| `server/content/tablePersist.ts` | `change` parameter union | C | Callback and patches both run on the detached merged document under lock. |
| `server/content/roomSaveOwner.ts` | Class and owner-map spacing | F | Dirty generations, retained room, backoff and explicit flush unchanged. |
| `server/db/pool.ts`, `server/db/runWrites.ts`, `server/db/transactionContext.ts` | Types, arrow helpers and transaction-local declarations | F | Blank lines only; no nesting/admission/commit/publication change. |
| `server/index.ts` | Logger mixin, route imports, uncaught-exception callback | N | Trace/telemetry and registration; no body-write reorder. |
| `server/shutdown.ts` | `BackgroundWork.stopAuditRetention` | N | New non-content cleanup join; shutdown snapshot owner retained. |
| `server/storage.ts` | Page/space row types, `SPACE_SELECT_BASE`, removed `docFileLocks` | N | Metadata grows; unused queue removed. No SQL content lock removed. |
| `server/propsSidecar.ts` | `SIDECAR_KINDS` | P | Artifact property write reaches new deferred lock. A1. |
| `server/trash/service.ts` | `TRASH_KINDS`, `LEAF_TRASH_KINDS` | N | Same restore/purge transactions accept artifact metadata. |
| `server/trash/restoreText.ts` | `PAGE_EXTS` | N | Adds .html naming only. |
| `shared/expectedPrincipal.ts` | Header constant | N | `x-sotai-expected-principal`; admission position retained. |
| Other covered imports, types and comments | Formatting and product names | F/N | No additional transaction, lock, retry, room-open or publication boundary. |

## A1: Private blob collection adds a possible lock cycle

Classification: possible product bug, with an unmodeled lock dependency. Source evidence supports the schedule below; runtime reachability is not reproduced in this audit. This is not a reason to weaken `BegunCompletes`, `TreeBegunCompletes` or any invariant, or to remove a mutant.

The old scope treats blob payloads as opaque and `AssetPublication` has only `phase`, `blob` and `reference`. Neither that module nor `PageState` contains a blob row lock or a deferred collector. Rule 12's argument that a non-structural writer locks only its page no longer describes artifact content updates.

Concrete source schedule for an artifact P that already references hash H:

1. An ordinary property write enters `updateSidecarText` at `server/propsSidecar.ts:28`, then `writePageContent` locks P at `server/content/pageContent.ts:161`. It updates P and inserts its explicit version. It does not enter the authorization tail.
2. A concurrent same-byte file replace enters the tail at `server/filePages.ts:68`. `storeFilePageBlob` calls `storeArtifactBlob`, whose upsert at `server/htmlArtifactStore.ts:16` locks existing blob H until transaction end.
3. Replace calls `replaceBinaryContent`, which waits for P at `server/content/binaryPages.ts:76` while retaining H and the tail.
4. The property transaction reaches COMMIT. Migration 078's trigger fires on every content UPDATE, including one that did not change the blob reference (`db/migrations/078_html_artifacts.sql:46`). The collector requests H `FOR UPDATE` at line 36 while retaining P. H is still referenced, but that fact is checked only after acquiring its lock.

The waits are property(P) → replace(H) → property(P). PostgreSQL can abort a participant to resolve the deadlock. The authorization tail does not serialize the property transaction. The same class can arise from a foreground/sweeper index transaction: `writeIndex` locks P at `server/indexV2/indexPage.ts:85` and updates `indexed_rev` at line 152, which also fires the collector. This is not caused by the size SELECT at line 134 alone.

Property risk: the progress premise behind `BegunCompletes`/`TreeBegunCompletes` and the protocol's lock-order argument does not account for this dependency. Those exact properties do not currently quantify binary replace or collector actors, so this review does not claim that the unchanged model would produce a failing trace. Failed ordinary explicit saves are also outside its flush-only rollback/retry steps. The integrity properties `ExplicitVersions` and `ReferenceHasCompleteBlob` are not shown violated by the schedule: an aborted transaction can roll back atomically while the user still receives an avoidable failure.

Required next evidence belongs to the parent: a controlled two-client reproduction on the product head, then a product-level lock-order decision and a model/scope correction if needed. A larger timeout, retry or a model assumption that suppresses this schedule would hide the cause. No such change was made here.

## Source binding gaps

A binding gap is a path the source guard does not compare. The following list distinguishes moved covered code from new dependencies. The files were read for this audit; none was edited.

| Id | Path outside coverage | Covered origin or new dependency | Verdict |
| --- | --- | --- | --- |
| B1 | `server/pageStructureRoutes.ts` | Move, copy, duplicate, rename, slug and delete callbacks from `server/routes.ts` | Direct binding gap for TakeFirst/TakeSecond/StructCommit and BodyCommit callers. |
| B1 | `server/pageHistoryRoutes.ts` | History and restore callbacks from `server/routes.ts` | Direct binding gap for version selection and BodyCommit(restore). |
| B1 | `server/pageRoutes.ts` | Page create/read/file replace callbacks from `server/routes.ts` | Direct binding gap for create and binary replace orchestration. |
| B1 | `server/spaceRoutes.ts` | Space creation and binary upload callbacks, plus read routes, from `server/routes.ts` | Direct binding gap for creation/blob publication callers. |
| B1 | `server/pageIndexRoutes.ts` | Backlinks, graph, metadata, embed and subtree reads from `server/routes.ts` | Moved covered implementation; read-only for this model. |
| B1 | `server/shareRoutes.ts` | Protected and public share reads from `server/routes.ts` | Moved covered implementation; no body writer. |
| B1 | `server/searchRoutes.ts` | Search and resolve from `server/routes.ts` | Moved covered implementation; read-only. |
| B2 | `server/content/copiedContent.ts:16` | `readCopyContent`, extracted from `storage.copyPage` | Direct binding gap: locked source read now lives here. |
| B2 | `server/content/copiedContent.ts:27` | `insertCopyContent`, extracted from `storage.copyPage` | Direct binding gap: new content/reference insert now lives here; explicit version remains in storage. |
| B3 | `server/htmlArtifactStore.ts:11` | New `storeArtifactBlob`, reached by covered binary/file writers | New write/lock dependency. Full bytes enter Postgres before references in the same transaction; A1 lock order needs resolution. |
| B3 | `server/htmlArtifactSettings.ts`, `server/htmlArtifacts.pure.ts` | New artifact setting/kind decisions used by covered writers | Admission/type dependencies; no own content lock. Their policy is not proved by this model. |
| B4 | `server/auth/microsoftSignIn.ts:8` | `entraPlugin` extracted from covered `betterAuth.ts` | Moved covered implementation; provider policy lies outside page-order properties. |
| B5 | `server/auth/entraDelegated.ts:63` | New local `recheckDelegatedToken` called by covered identity admission | New admission dependency; the model treats its outcome as admit/refuse, not JWT correctness. |
| B6 | `server/sotaiDataMigration.ts:75` | New startup content/version writer reached by covered `index.main` | Direct body/snapshot/version mutation outside coverage. Startup-before-listen avoids live rooms under the one-process assumption; no runtime step was added to this audit. |
| B6 | `shared/legacyMarkers.pure.ts` | Rewrite transform used by startup writer | Representation dependency; conversion correctness is not checked by labeled-item sets. |

B6 is not an ordinary `BodyCommit`: `migrateContent` reads before UPDATE without `FOR UPDATE`, rewrites body/properties/snapshot without changing rev, and `migrateVersions` rewrites historical representations. `migrateStoredMarkers` holds its own advisory lock and commits the whole migration plus its marker before this process serves requests (`server/index.ts:208`). Within the stated one-process startup scope this introduces no live-writer interleaving, but it must not be silently described as a row-locked runtime write. Its transformation, preserved initial-state invariant and deployment exclusion of another server need separate evidence if the binding claims them.

Other new service helpers reached from covered startup (audit retention, email proofs, telemetry) do not own page bodies, snapshots, versions or the retained protocol locks. They are not moved page-writer implementations. The removed `withDocFileLock` has no destination and no remaining references. The existing `adminSpaces.ts` registration was already imported at the old head; its unchanged registration is not a new move from this diff.

## Final classification

The table-copy change is already represented by `BodyLock` → `BodyCommit` → `RoomApply`; it repairs the old live-before-commit path without needing a weaker model. Restored history is transferred before old content deletion in the same authorization transaction. Timers, backoff, dirty generations, snapshot-only flags and subtree revision writes retain their existing executable order.

A1 prevents an unconditional “no modeled order changed” verdict. B1/B2 are direct extractions that a new binding must follow; B3 to B6 are new or moved dependencies that also need an explicit coverage/scope decision. The current source marker is intentionally unchanged. Full instances, all retained mutants and the strict source guard remain work for the parent's authorized verification run after these findings are resolved.
