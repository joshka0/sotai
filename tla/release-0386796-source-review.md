# Release merge source review

Reviewed product: `0386796cbe8addbe667996fd99f0d087bbbc29c9`.
The merge keeps Bedrock layer 3, page comments, and content ingest.
The release owner confirmed that page comments ship.

This review classifies covered source changes for five existing checks.
No model, property, configuration, mutant, or finite bound changes.
Native gates remain separate evidence.

## Authorization and shared transactions

`server/authorization/store.ts:transaction` keeps the process queue.
It then takes the shared advisory queue on the transaction client.
The merged order is BEGIN, tool statement bounds, advisory queue, revision
refresh, work, revision increment, guarded COMMIT, and publication.
All callbacks and the cached state publish after a confirmed COMMIT.
A refused tool COMMIT reaches the existing rollback path.
The statement bounds now also cover waiting for the advisory queue.

`server/db/pool.ts` reuses the active authorization or personal client.
New `RunWrites` handling applies only inside an assistant tool scope.
External MCP transfer requests have no such scope.
An assistant autocommit write gets its own guarded transaction.
A read runs READ ONLY and cannot commit an application table write.
The queue and enabled-user fence retain their original order.

## MCP transfer

Prior sync: `628c348472424762efff4fe4ed85726a57d22285`.
The table classifies covered changes from that commit.
The earlier source review is `mcp-transfer/source-review-628c348.md`.

| Changed group | Refinement effect |
| --- | --- |
| Transfer service, shared ingest types, asset publisher | ADR references change from 0017 to 0019. Protocol steps and limits stay unchanged. |
| Authorization store and database pool | The queue and guarded COMMIT compose as described above. Transfer SQL retains its admission client. |
| Assistant admission, providers, tools, runtime, and run writes | The in-process assistant still excludes all five transfer tools. These paths add no transfer credential or session. |
| Shared reads, graph, and page reads | Read filtering changes no transfer state or advisory namespace. |
| Comments, notifications, and their contracts | Retained comment rows and fenced notifications add no transfer writer or advisory lock. |
| Startup, routes, and trash restore | Route registration and comment restoration do not reorder transfer publication or cleanup. |
| Import files and shared job contracts | ADR text changes. The reviewed deadline helper and object-before-metadata order remain. |
| Tests and package scripts | New and adapted tests, plus gate scripts, change no product transition. The lockfile is unchanged. |
| Migration 060 to 061 | The ingest migration moves because page comments already use 060. Only its ADR comment changes. |

`bindings.json` has two captures from the moved migration.
`bindings.py` also names that implementation dependency.
All three references must use `db/migrations/061_content_ingest.sql`.
Their captures and frozen expected values stay unchanged.
The current migration name in the action-map README follows the same move.

Completion still checks authority, expiry, mode, and abort under admission.
It reads the only snapshot reference after the last pre-store await.
It awaits object storage, drops the snapshot, writes metadata and receipt,
deletes chunks, and checks both permits before COMMIT.
The existing eleven instances and 62 mutants retain these obligations.

## User removal fence

Prior sync: `d1b508dfcb7e3061a0814835965afe362726c717`.
The content-ingest source was separately reviewed through `628c348`.
Its source review is `user-removal-fence/source-review-628c348.md`.
The comment writer review is `user-removal-fence/source-review-page-comments.md`.

The merge combines those reviewed writers without changing their locks.
Transfer writers enter the authorization queue before the enabled-user
FOR SHARE check, then use that client through metadata commit.
Removal takes the same queue before its target user FOR UPDATE lock.
It deletes reservations and sessions; chunk deletion cascades.
Comment notifications remain unqueued, inside the comment transaction.
They fence each recipient in sorted order and skip a disabled recipient.
Retained comments are content, not a new personal-data table.
The moved text-page and metadata helpers retain their caller's transaction.
The fence model's two instances and twelve mutants remain unchanged.

## Assistant runtime

Prior sync: `5e4d75332e38ee997addc4af10db506e140d68a8`.
Five covered files differ: tools, authorization store, removal, storage,
and the new MCP transfer adapter.
The tools change only adds the five transfer names to the exclusion set.
The adapter cannot run without an external request's bearer credential.
Removal adds staging deletion before its existing cancellation callback.
`storage.ts:indexNewTextPages` moves to `content/newTextPages.ts`.
Its row creation and initial-version order do not change.
Coverage follows that moved helper.
The transaction composition adds a queue wait and a possible rollback.
It retains the modeled abort guard and confirmed-COMMIT publication.
The existing sixteen instances and 33 mutants remain unchanged.

## Page write order

Prior sync: `3a74f20` (2026-10-25). Reviewed source: `0386796`.
This is a transition-order review, not a text-only rebind.
The baseline checks seven instances and catches all nineteen mutants, then
exits 2 for drift. The old coverage contains **20 changed files**, including
four new migrations. The inventory below also records every unchanged file.

### Model claims used for this review

- `PageRequests.BodyLock/BodyCommit` read the locked row and commit body,
  snapshot, revision and explicit version together.
- `PageRoom.RoomApply` represents publication after that COMMIT.
- `TakeFirst/TakeSecond` and `StructCommit` keep structural writes in the
  authorization queue before row locks. Content and the authorization event
  share their commit.
- `FlushFail` preserves retry ownership. `TimerAfterCommit` starts the
  version timer after a committed flush.
- `AssetPublication` requires complete bytes before a serving reference.

These are successful-publication ordering claims. Assistant abort/drain
semantics are checked by `assistant-runtime`; transfer staging and permit
races are checked by `mcp-transfer`. The page model does not enumerate new-page
creation, import-job reports, comment state or multiple server rooms.
The following source traces check their composition with its existing-page
and blob-publication boundaries; they do not promote those paths to new TLC
state spaces.

### Changed covered files

| File and reviewed lines | Adds or reorders a step? | Actual order and boundary | Verdict |
| --- | --- | --- | --- |
| `db/migrations/058_onboarding.sql:1-11` | No page-write step | Adds hints and import job storage. No trigger or statement writes content, snapshots or versions. | Outside page state |
| `db/migrations/059_assistant_runtime.sql:5-28` | No page-write step | Adds runtime settings and conversation/run provenance. No content writer or trigger. | Outside page state |
| `db/migrations/060_page_comments.sql:19-64` | Adds related rows and FK locks | Comments reference page_content; deletion cascades to comments, never back to content. Restore must move threads before deleting the old content row. See the traced comment/restore paths below. | Conforms; comments are separate state |
| `db/migrations/061_content_ingest.sql:6-10,14-55` | Adds serialization and staging | Adds the authorization revision and upload staging. No page_content, page_versions or snapshot trigger. The queue revision commits with the existing content transaction. | Conforms; staging has its own model |
| `server/assets.ts:29-43,114-139` | Adds cancellable store path | storeBlob awaits atomic local temporary-file rename or S3 PutObject before a publisher writes references. Timeout may leave an unreferenced complete blob; it does not publish metadata. Existing putAsset order remains. | AssetPublication: ReferenceHasCompleteBlob |
| `server/authorization/resources.ts:22-30` | Adds starter creation path | createSpace enters store.transaction before createSpace/seedStarterSpace. Seed content, versions and CreatePage events use that same client and outer COMMIT. Move/rename keeps its existing queue and row locks; only an unused author argument changes. | Conforms; creation is source-reviewed |
| `server/authorization/store.ts:113-139` | Adds queue and commit guards | Process tail -> BEGIN -> bounds -> shared advisory queue -> revision refresh -> work/row locks -> revision/log update -> guarded COMMIT -> cache and afterCommit callbacks. No queue acquisition occurs after a content lock. Rejected COMMIT rolls back before publication. | TakeFirst/TakeSecond and StructCommit; runtime owns cancellation |
| `server/collab.ts:1235-1238,1638-1642` | Changes assistant structured writer | Table writes now also use writeTableInTransaction in RunWrites. Board writes use the new committed writer in that scope. Both stage a private snapshot, lock/read the content row, commit body/snapshot/version, then publish. Ordinary room save and explicit paths stay. | BodyLock/BodyCommit -> RoomApply; see new helpers |
| `server/content/assetFiles.ts:10-17` | Moves publisher; adds queued mode update | The old queue -> blob -> tree-reference writer moved to assetPublish.ts. setSpaceAssetMode now takes the same queue as publication. No content body or snapshot is written here. | Conforms; moved publisher followed below |
| `server/content/derivedWrites.ts:46-49,79-94` | Adds an index-parse await | The changed method reads committed content, awaits a supplied/default Markdown parser, then stamps only pages_index and derived rows. It does not write body, rev, snapshot or versions. Existing updateTableDoc/restoreFormWhole writer steps are byte-identical. | No body-write reorder; index freshness is outside this model |
| `server/content/pagePath.ts:39-48` | Changes path selection reads | Replaces repeated occupancy reads with one query and local selection. Callers still allocate paths inside their publication transaction. readCommittedBody is unchanged. | No page-write reorder; name allocation is source-reviewed |
| `server/content/roomSaveOwner.ts:224-246` | Adds assistant refusal before queueing | An assistant call cannot enqueue a shared explicit save. Its committed table/board writer is used instead. Existing structural saves persist on the current client and consume the dirty generation only in afterCommit. Retry and close loops are unchanged. | Preserves Flush/RoomApply order; no save starts outside the run scope |
| `server/db/pool.ts:15-17,66-101,126-142` | Adds active-client and guarded COMMIT paths | Queries reuse authorization/personal clients. withTransaction reuses that client, otherwise BEGIN -> bounds -> callback -> guarded COMMIT -> return. Tool autocommit writes use an explicit guarded transaction. No body, snapshot or version statement moves to another transaction. | Conforms for the traced writers; runtime owns abort/drain semantics |
| `server/index.ts:154-165,236-244,320-325` | Adds startup/route wiring | Migrations precede import-job interruption and transfer cleanup. Added routes lead to the comment and import paths below. Cleanup writes staging/job state, not page bodies or snapshots. OCR worker and collab shutdown order remain. | No independent page writer |
| `server/indexV2/store.ts:44-47,364-371` | Moves metadata writer; accepts a parse tree | indexPageMeta moved to pageMeta.ts. reindexSavedPage awaits that writer then link resolution as before. Both use the active caller client. It writes no page_content body or snapshot. | Conforms; extracted transaction followed below |
| `server/properties.ts:487-494,547-568,579-585` | No write-step change | Theme text and removed author arguments only. Embedded writes still call their existing content helpers; sidecar writes still use updateSidecarText. No lock, snapshot, version or COMMIT moves. | Unchanged modeled order |
| `server/routes.ts:126-160,169-175,545-575` | Adds seed option; moves import entry routes | Space listing/report changes are reads. createSpace forwards the starter option to the queued resource writer. Rename drops only author data. Confluence entry routes move to confluenceImportRoutes.ts; PUT/move/delete/history writer calls are unchanged. | Conforms; new/moved entry points followed below |
| `server/spaceAppearance.ts:509` | No write-step change | Only an unused actor parameter is removed. Existing space lock, blob publication and settings transaction remain byte-identical. | Unchanged modeled order |
| `server/storage.ts:22,1012,1687` | Moves new-page writer | indexNewTextPages moved to content/newTextPages.ts. The moved implementation retains index -> content/first version -> derived index, on the caller transaction. Existing update/move/rename/delete/copy writer bodies are unchanged. | Conforms; moved creator followed below |
| `server/trash/restoreRows.ts:15-36` | Adds thread move inside restore | Outer authorization transaction precedes SELECT old content FOR UPDATE. Restore creates the new content/snapshot/version and index, moves comment threads to the new ID, then deletes the old content row. All use the same client and COMMIT; FK cascade cannot delete the moved threads. | Undel/StructCommit order preserved; thread identity is source-reviewed |

### New and moved writers followed beyond old coverage

| File and lines | Added/moved work and actual order | Verdict |
| --- | --- | --- |
| `server/content/newTextPages.ts:22-35` | Moved creator. INSERT index -> createContentRow -> first version -> derived index -> resolve links. Its nested withTransaction reuses the outer authorization client. | Same creation transaction; creation itself is source-reviewed, outside the bounded existing-page model. |
| `server/starterSpace.ts:6-14` | New starter caller inside resources.createSpace. Seed content and versions precede admitIndexedTree, all before the same outer COMMIT. | New caller, no split content/event commit. |
| `server/markdownImport/commit.ts:125-195` | New import writer. Store objects before admission; then authorization queue -> fresh target/credential check -> CreatePage event -> asset metadata -> Redis space lock/path -> index/content/version/derived rows -> node/report/map -> COMMIT. In-memory publication follows its resolved transaction. | New creator; atomic publication order conforms. Parser/deadline, Redis waiting and job/report semantics remain outside this page state space. |
| `server/assetPublish.ts:109-134` | Moved/shared attachment writer. Full publisher awaits store before metadata. Metadata-only publisher requires the authorization client; tree-file rows follow the assets row and complete object. | AssetPublication order conforms. |
| `server/routesAssets.ts:74-84` | REST caller enters authorization transaction, rechecks authority and mode, then awaits full publisher before response. | No early reference or page body writer. |
| `server/assetTransfer/complete.ts:93-125` | New caller acquires permits outside admission, then enters queue, stores object, drops bytes, writes metadata/receipt/chunk deletion and checks permits before outer COMMIT. | AssetPublication order conforms; its detailed races stay in the transfer model. |
| `server/content/boardPersist.ts:18-38` | New assistant board writer. Captures its request's live room update, then writePageContent locks/reads the committed row, builds a private merged Y.Doc and returns body/snapshot/explicit version. The shared content writer commits and publishes afterward. | BodyLock/BodyCommit -> RoomApply order conforms. Capture timing and structured-scene semantics are not proved by this abstraction. |
| `server/content/tablePersist.ts:141-192` | Existing helper gains assistant callers. Under the content lock, it merges the locked snapshot with live history, patches a private Y.Doc and requests an explicit version. | Helper is byte-identical to prior sync; successful publication uses the same commit boundary. |
| `server/indexV2/pageMeta.ts:47-115` | Extracted derived writer. Parse before its index-row lock; delete/insert derived rows and frontmatter on the same caller transaction. | No content/snapshot/version write is added or split. Index freshness is outside this model. |
| `server/db/runWrites.ts:73-96` | New synchronous abort check guards each COMMIT start; a refusal returns through the transaction rollback path. Deferred shared saves leave the assistant scope. | No publication moves before COMMIT; abort/drain correctness belongs to the runtime model. |
| `server/comments/service.ts:53-63,73-149` | New side-content writer. Lock live page FOR SHARE, then existing thread/comment FOR UPDATE; write comment/notifications; COMMIT before socket refresh. It never updates page body, revision, versions or ydoc. | No page-write reorder. It takes no authorization queue after the page lock. |
| `server/comments/store.ts:98-107,152-153` | New lock participant. Uses the explicit comment transaction client for page SHARE and thread UPDATE locks; no body update or room publication. | Preserves structural exclusion; separate comment state is not modeled. |
| `server/notifications/store.ts:209-224` | New comment recipient fence on the comment client, then notification INSERT. No authorization queue or content-row lock follows its user locks. | No new cycle with structural page writers; separate notification state is not modeled. |
| `server/confluenceImportRoutes.ts:13-54` | Moved entry routes start jobs and return reports; they do not execute page-body SQL or publish a room. | Route extraction is not an additional body commit. Existing Confluence creation is traced in the runner row below. |
| `server/confluenceImportRunner.ts:68-77,214-225` | Moved worker changes new-page publication from one batch transaction to per-page transactions. An existing page still uses restoreDocBody/restoreBoardBody before metadata admission. Each new page uses authorization.transaction -> index/content/first version -> admitIndexedTree -> map -> COMMIT. | Existing-page replacement keeps BodyCommit/RoomApply; new-page content and admission share each page commit. Batch atomicity, creation and Confluence reports are outside this existing-page model. |

The shared content boundary is `server/content/pageContent.ts:123-160`:
row lock and deleted check, build the working state, write body/snapshot/rev,
insert explicit version, COMMIT, then publish. It is byte-identical to the
old sync. When an authorization transaction is active, publication is queued
through its afterCommit callback. The ordinary room retry, close and timer
loops are unchanged.

No source trace above moves a modeled publication before its commit, splits
a body/snapshot/version commit, or takes the authorization queue after a
content-row lock. No page-write-order RED was found in this review.
This conclusion does not claim proof of the separately named state spaces.
The one-process room assumption remains; the cross-replica authorization queue
does not prove room merging across replicas.

### Unchanged covered files

Each row has the same Git blob at `3a74f20` and `0386796`. Its verdict is
**unchanged: no added or reordered page-write step**. The machine-readable
inventory records both blob IDs and all changed-file verdicts in
`receipts/release-0386796/page-write-file-audit.json` and
`receipts/release-0386796/page-write-unchanged.json`.

| Covered file | Shared Git blob |
| --- | --- |
| `db/migrations/001_init.sql` | `dce458a4fd8e378902c90ae38d06acc82ca121ca` |
| `db/migrations/002_git_native.sql` | `6cd0d4a5c232188b09a0c22854da7f42a51e0fd4` |
| `db/migrations/003_icon_cover.sql` | `3cd876de5c77c91aeb30513f509150bbc0c89e89` |
| `db/migrations/004_is_index.sql` | `96195ba0e4385e4acd9473dfda93772c1a28c2f5` |
| `db/migrations/005_normalize_local_status.sql` | `51bd961b3cf657382d21c3bcba85baaee3a68725` |
| `db/migrations/006_ydoc_state.sql` | `d5f228aeeaef198bcedf61f705cfcba3a78c2c08` |
| `db/migrations/007_emoji_favorites.sql` | `bf94dbcc27c51f63fabf452d0175a23a8f0b2caf` |
| `db/migrations/008_api_tokens.sql` | `8796cd8f2deb8e1441c39ffc02896393f557bd2c` |
| `db/migrations/009_share_links.sql` | `fa0ca008516d7870ad5c7961311aba409f79065b` |
| `db/migrations/010_invites.sql` | `6f605da251ba04c7f5dc54f88541fcdd41aac29d` |
| `db/migrations/011_user_lang.sql` | `b08a1848574ef2b479b89b376dbb6c890acdf517` |
| `db/migrations/012_git_credentials.sql` | `ef2e3c07dcc029494f1d8752ed468bc90e3510aa` |
| `db/migrations/013_username.sql` | `01f3b51cbbcbb429c90b7877df4bf805282d23da` |
| `db/migrations/014_confluence_credentials.sql` | `6fab426cf47e55ec8080aef1da743c7f437b505d` |
| `db/migrations/015_page_kind_table.sql` | `830395eaeb5900b5793c0acd65998b72fd8d18d8` |
| `db/migrations/016_space_visibility.sql` | `8a172fd04b7c96214320d91078f473617559ea33` |
| `db/migrations/017_share_include_children.sql` | `d736be8c6e1ff672e5c31456aa072b33372eed18` |
| `db/migrations/018_trash_items.sql` | `dc273aa7bc48e31917485730da2dc5908b06f1f2` |
| `db/migrations/019_space_sync_actor.sql` | `5647faa2d9f64805fc9698f4d9d07553f4385a6d` |
| `db/migrations/020_page_access.sql` | `564c2bdc51cabebecd5b192fc658ecb8b03c6986` |
| `db/migrations/021_page_change_history.sql` | `3e0c56641315697a3b028ab4a0f0235755f20160` |
| `db/migrations/022_ai_assistant.sql` | `78cf6714bd0a47ae1aa7c30f9893520952c44158` |
| `db/migrations/023_page_change_delete.sql` | `de14d11b1eea00bc0b1e10bfe3fd936846b8f7e5` |
| `db/migrations/024_ai_runs.sql` | `78392790112ac42df3e662ad367e6b5bc6d86659` |
| `db/migrations/025_notifications.sql` | `336b10599f682467c133632f22768f7354a9ed61` |
| `db/migrations/026_page_kind_pdf.sql` | `0513340afd8a171419b92a52dd2f9eb284e1e80e` |
| `db/migrations/027_google_oauth.sql` | `f53991cd7778ba7f332fc225e904fdfa04c10cf0` |
| `db/migrations/028_page_kind_office.sql` | `1b7a530ca02f01df1f3978d4a4ea622e39f8d437` |
| `db/migrations/029_file_page_titles_with_extension.sql` | `26a9068b77752753979d89de6a5654dfb5c90fe6` |
| `db/migrations/030_page_kind_form.sql` | `2b18bb4cb4e6922817448c17e589b8d683feba1f` |
| `db/migrations/031_tree_change_notify.sql` | `634a458f6a5d3d13ee2af5c2ab82306b7ce97e2a` |
| `db/migrations/032_assistant_feedback.sql` | `53c70c9319e4320d82006f9e4841785e25387f55` |
| `db/migrations/033_audit_conversation_views_index.sql` | `8d752dfbff86618cdada24a8d5d05b693a83d3b8` |
| `db/migrations/034_oauth.sql` | `8479cec9fe63bb0a14133808b77893447b2be560` |
| `db/migrations/035_content_safety.sql` | `43a8af4eb9c99c1c363eac1f767d29b7cc820a08` |
| `db/migrations/036_git_credential_source.sql` | `d991f23c2ecc4a7a3c253ba154883e580e4d69fc` |
| `db/migrations/037_assistant_shared_keys.sql` | `089c2d076eba15e120789dcdd4de976593e8e9c4` |
| `db/migrations/038_public_spaces.sql` | `30b65c3bcd3739992ee2d22c604c5df7cbe2fcdb` |
| `db/migrations/039_public_assistant.sql` | `643f1a65292fe23c167b08e978a02c9cd6ab0f76` |
| `db/migrations/040_public_site_seo.sql` | `b131b6e8622df464ad6deb1bfba4011387036f4b` |
| `db/migrations/041_space_scan_ignore.sql` | `efe564d76aac8818371ef612b82eacff3b4a53a9` |
| `db/migrations/042_index_v2.sql` | `bec353e02029bd0255cb8318b8bce603915d5585` |
| `db/migrations/043_space_files.sql` | `bf54f8d90619a4e68c2b87022b31b6227d176848` |
| `db/migrations/044_saved_searches.sql` | `02d063087311b010d9bc6f95e1e355cf511f587e` |
| `db/migrations/045_chat_links.sql` | `2ee5c250cb49426da038a913ae9a03f6971b89f7` |
| `db/migrations/046_page_kind_canvas.sql` | `bd8290beeda99a8009b00dae18d1eeff6f528f67` |
| `db/migrations/047_page_kind_base.sql` | `f890c4e476fd3f897f92e8f68d2fc3f25b0bdf64` |
| `db/migrations/048_drop_ru_lang.sql` | `3b6d0a13dda7920a44d8d5374a422a58b4179951` |
| `db/migrations/049_page_properties_notify.sql` | `8c5d44da82302c9a082903044f4b901c92af56bd` |
| `db/migrations/050_better_auth.sql` | `7655f7060bf548d055908a091ee046d44d7804b3` |
| `db/migrations/051_authorization.sql` | `fda60fa801bdcc7629d967949b4c3542d977abed` |
| `db/migrations/052_page_content.sql` | `9c51b9a87f38f76b79941619d955a1bdbd8f7bb0` |
| `db/migrations/053_page_content_ydoc.sql` | `1de252c2b6966289806811361bf3041ffab84207` |
| `db/migrations/054_blob_content.sql` | `438805b64de1c764a70d23ffc416ab256ff49685` |
| `db/migrations/055_remove_canvas_kind.sql` | `a48d27b9b2aa9c2464e052f110b3608e24349e0c` |
| `db/migrations/056_page_ocr.sql` | `007fd02dcbdd8271e34e66eeff9a80cf3ad8990b` |
| `db/migrations/057_ocr_attempts.sql` | `e5ffd8bc3ea157886e7eb205f0c6c66f973baed4` |
| `server/authorization/paths.ts` | `5e4efa31156f0d783cc8b6e7e7aba402fc0b9e64` |
| `server/authorization/registration.ts` | `1f5e5d53066291095ebbf2e46738339999532c53` |
| `server/content/binaryPages.ts` | `9f5b2099a59bd56c73e6fc3a71c5445036f1c093` |
| `server/content/debouncedWriter.ts` | `6f3c962aa2625671b6f4941cad9aa67fb7078e4a` |
| `server/content/docYDoc.ts` | `3ee3f8a469ed9acc49e6a8047dc3c17bd5125bfa` |
| `server/content/history.ts` | `e4488422c8ed481a050df21b50b7b699f68de1e5` |
| `server/content/liveSnapshot.ts` | `54652fa9c242552cd3a92cf1c3cc7f13cc72594c` |
| `server/content/moveContent.ts` | `9f755ba45ae566faf14b352fc1c30c96f5bd7fe4` |
| `server/content/offlineCreate.ts` | `72d14ec971ded8fb0a1967670d23b1839ceca88a` |
| `server/content/pageContent.ts` | `eb876e0f55bd67666948439e54402529d9877dd8` |
| `server/content/relink.ts` | `403adf269e9c4c7651839ca5b4850131c65d3047` |
| `server/content/rename.ts` | `15b563809d065dfc9d4855397eb92289ab6d1869` |
| `server/content/restoreRoom.ts` | `c9605fb06a8812f498e9789704152d1e5727dbb4` |
| `server/content/restoreVersion.ts` | `5174d553cedaa2c2a2c75d92a2a66aa4d65e7196` |
| `server/content/retryPolicy.ts` | `7623476d7406cb9a9fc8deb3c34d673bb22b7cb9` |
| `server/content/roomRegistry.ts` | `184a2d0b56434f0de9d1f6793fed89dee8e34ee8` |
| `server/content/roomSnapshot.ts` | `652fd503ed2216e3b82afbd4590739cfda0de631` |
| `server/content/roomText.ts` | `c8c6b3191ea347c7274eb5ccb98df4593760be9c` |
| `server/content/storageHelpers.ts` | `a5205ad89c2fdda92c2238c6d1225f4e3f16441f` |
| `server/content/tablePersist.ts` | `90507daf58b408fde57cd7811e910f7f2e68c29e` |
| `server/content/versions.ts` | `527892186d92bffd7d68c7a16401b5aabd42848f` |
| `server/content/yjsEngine.ts` | `1a1f2a90bb0bf159cc8842a510d3308a877726eb` |
| `server/filePages.ts` | `b84110a7d049ee28e1628538f615f96a878ddadf` |
| `server/mcp/pageWrites.ts` | `78dccbd3b3114fcd0aec6119c44c5c61b6df6851` |
| `server/propsSidecar.ts` | `d875991cf8a875921ec298c61e015cad12d50c5f` |
| `server/routesLive.ts` | `6776e509ffd63bd244578a43443435d23ff667ef` |
| `server/tables/columns.ts` | `82580486aaed4c9ca6cdc451c7a8292c8508e5b2` |
| `server/tables/core.ts` | `fc074f502d44b4729a95d3c66b4957ea60b6ae7d` |
| `server/tags/rename.ts` | `512e2ef3f318501496a32afa3c5cfef70202931a` |
| `server/trash/folders.ts` | `adb1b1c0c145b939e5761b03a635f95f0c4f098e` |
| `server/trash/restoreSupport.ts` | `047be6bc829080e5a2bff6146e27a1c9983a7cc2` |
| `server/trash/restoreText.ts` | `6839f91e30ca9b42c48207f241b8c2fda39e4f8c` |
| `server/trash/service.ts` | `a39ceb1ce2ca33847a47d637981c7b506121f3aa` |
| `server/trash/storeRows.ts` | `dc994252b7bcb5a3f1809196a7b57e26542bd5ea` |

## PDF OCR

Prior sync: `1f1c6e1`.
Five covered files differ: authorization store, derived writes, startup,
storage, and trash restore.
The OCR worker, limits, claim, retry, recovery, and publication code match
the previous sync exactly.
The derived text parser change excludes PDF and Office pages at entry.
Moving the text-page helper changes no OCR state.
The restore adds a comment-thread update, inside the existing transaction.
The OCR publish path still locks current content, checks live identity,
blob and PDF kind, then commits its result and derived text together.
Deferred OCR enqueue leaves both transaction and assistant write scope.
The queue composition preserves those steps and their existing rollback.
The single instance and seven mutants remain unchanged.
The model assumes one OCR worker and one process, as before.

## Evidence and limits

`tla/receipts/release-0386796/` retains compressed exact inputs, raw logs,
input hashes and exit codes. The release artifact folder also retains
covered-source diffs and the decision log.
The existing MCP baseline at this product commit passes eleven instances
and catches all 62 mutants, then exits 2 for source drift.
Its copied model inputs match the current root inputs byte for byte.
All sync changes follow source review and a complete unchanged-model pass.
The final release report records the synchronized reruns.
