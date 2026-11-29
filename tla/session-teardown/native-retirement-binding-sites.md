# Native retirement source sites

Binding authorized after CLEAN cross-family review of `8cab3b65` / `e4b087a8`.
This first inventory records the binding at reviewed head `e4b087a8`. The target-merge refresh below records current locations.
This inventory keeps all 54 original source sites. It refreshes 36 anchors and adds 34 sites: 88 total.
The coverage list and exclusions stay unchanged. An anchor locates the reviewed step; it does not extract or execute TypeScript.
The model delta and every added bound are in `native-retirement-review-packet.md`.
Legacy call-graph reviews remain in `source-review.md`, `merge-review.md`, `stage3b-fix-review.md`, `board-room-review.md` and `board-portability-review.md`.

## Refreshed original anchors

These anchors locate the preserved legacy obligations and the reviewed native extension. Each current location identifies its source step. The earlier source locations remain in Git history; the packet records the order changes accepted by the completed cross-family reviews.

| Site | Previous location | Current location | Model step |
| --- | --- | --- | --- |
| `GENERATION_CAPTURE_SITE` | `web/src/app/api.ts:153` | `web/src/app/api-request.ts:8` | Capture stamp before request awaits |
| `ISLAND_WITHDRAW_AND_RELEASE_SITE` | `web/src/app/fk/root/bridge.ts:269` | `web/src/app/fk/root/bridge.ts:285` | Withdraw private frames and targets |
| `QUERY_CLIENT_DISPOSAL_SITE` | `web/src/app/fk/session/resources.ts:148` | `web/src/app/fk/session/resources.ts:149` | Join release and dispose the old client |
| `CALLBACK_GENERATION_GUARD_SITE` | `web/src/app/fk/session/unauthorized.ts:40` | `web/src/app/fk/session/unauthorized.ts:45` | Reject a stale session stamp |
| `OFFLINE_STOP_AND_JOIN_SITE` | `web/src/app/offline/syncEngine.ts:408` | `web/src/app/offline/syncEngine.ts:393` | Abort and join the old offline run |
| `OFFLINE_START_GUARD_SITE` | `web/src/app/offline/syncEngine.ts:347` | `web/src/app/offline/syncEngine.ts:348` | Reject retired or replaced engines |
| `DURABLE_PENDING_EDIT_SITE` | `web/src/app/offline/syncEngine.ts:112` | `web/src/app/offline/syncEngine.ts:113` | Keep unconfirmed edits pending on stop |
| `RETIREMENT_OBSERVER_SITE` | `web/src/app/fk/session/resources.ts:36` | `web/src/app/fk/session/resources.ts:37` | Timeout observes; it does not cancel physical release |
| `RETIREMENT_FAILURE_VIEW_SITE` | `web/src/app/fk/root/ReactIsland.tsx:94` | `web/src/app/fk/root/ReactIsland.tsx:96` | Expose the current recovery kind |
| `EDITOR_READINESS_SITE` | `web/src/app/collabOffline.ts:267` | `web/src/app/collabOffline.ts:285` | Wait for storage readiness before the editor opens |
| `PERSISTENCE_LOAD_BEFORE_CLOSE_SITE` | `web/src/app/offline/ydocPersistence.ts:256` | `web/src/app/offline/ydocPersistence.ts:244` | Join initial load before storage close |
| `PERSISTENCE_RECOVERY_SITE` | `web/src/app/offline/ydocPersistence.ts:199` | `web/src/app/offline/ydocPersistence.ts:371` | Retain a snapshot when close fails |
| `PERSISTENCE_JOIN_SITE` | `web/src/app/offline/ydocPersistence.ts:46` | `web/src/app/offline/ydocPersistence.ts:51` | Join physical persistence closure |
| `HEADLESS_DOC_FINALIZER_SITE` | `web/src/app/offline/syncEngine.ts:292` | `web/src/app/offline/syncEngine.ts:291` | Destroy the headless document in finally |
| `WIDGET_JOIN_SITE` | `web/src/app/fk/session/resources.ts:168` | `web/src/app/fk/session/resources.ts:169` | Join widget completion before admission |
| `WIDGET_RELOAD_RETENTION_SITE` | `web/src/app/fk/session/resources.ts:73` | `web/src/app/fk/session/resources.ts:74` | Confirm retention before widget reload |
| `OFFLINE_CREATE_SITE` | `web/src/app/offline/createPage.ts:60` | `web/src/app/offline/createPage.ts:62` | Register the complete create operation |
| `OFFLINE_DISCARD_SITE` | `web/src/app/offline/discardPage.ts:6` | `web/src/app/offline/discardPage.ts:8` | Register the complete discard operation |
| `OFFLINE_MANUAL_RETRY_SITE` | `web/src/app/offline/syncEngine.ts:380` | `web/src/app/offline/syncEngine.ts:381` | Register the complete manual retry |
| `ROOT_LOGOUT_LATCH_SITE` | `web/src/app/fk/root/ReactIsland.tsx:149` | `web/src/app/fk/root/ReactIsland.tsx:155` | Keep the logout request in the root barrier |
| `ROOT_REMOUNT_AUTH_WAIT_SITE` | `web/src/app/fk/api/session.ts:70` | `web/src/app/fk/api/session.ts:77` | Wait for the previous release before auth read |
| `INVITE_MATCH_SITE` | `web/src/app/fk/root/bridge.ts:18` | `web/src/app/fk/root/bridge.ts:22` | Match route, generation and accepted user |
| `INVITE_EFFECT_GUARD_SITE` | `web/src/app/fk/root/commands.ts:50` | `web/src/app/fk/root/commands.ts:61` | Reject stale invite effects before navigation |
| `REQUEST_TRANSPORT_SITE` | `web/src/app/api-transport.ts:17` | `web/src/app/api-transport.ts:18` | Keep transport settlement separate from caller stamp checks |
| `MARKDOWN_IMPORT_WORK_SITE` | `web/src/app/import/MarkdownImportDialog.tsx:76` | `web/src/app/sidebar/page/importCommand.ts:54` | Register the native import promise (reviewed model change) |
| `EDITOR_UPLOAD_WORK_SITE` | `web/src/editor/CodeMirrorHost.tsx:80` | `web/src/editor/CodeMirrorHost.tsx:87` | Register the complete editor upload |
| `ATTACHMENT_UPLOAD_ORIGIN_SITE` | `web/src/editor/attachments.ts:35` | `web/src/editor/attachments.ts:39` | Capture the attachment request owner |
| `ATTACHMENT_COMPLETION_GUARD_SITE` | `web/src/editor/attachments.ts:169` | `web/src/editor/attachments.ts:179` | Reject a stale upload completion |
| `RICH_PASTE_GUARD_SITE` | `web/src/editor/uploads.ts:125` | `web/src/editor/uploads.ts:138` | Reject a stale rich-paste completion |
| `NATIVE_SHELL_FRAME_SITE` | `web/src/app/fk/root/view.tsx:83` | `web/src/app/fk/root/view.tsx:94` | Mount the frame under a captured generation/lifetime |
| `NATIVE_SHELL_LEASE_SITE` | `web/src/app/fk/root/bridge.ts:186` | `web/src/app/fk/root/bridge.ts:209` | Guard frame disposal with its lease |
| `RETIREMENT_TITLE_SITE` | `web/src/app/fk/root/program.tsx:51` | `web/src/app/fk/root/program.tsx:58` | Clear the private title during withdrawal |
| `NATIVE_TITLE_GUARD_SITE` | `web/src/app/fk/root/view.tsx:177` | `web/src/app/fk/root/view.tsx:254` | Do not render the retired private title |
| `LAZY_PRIVATE_PROVIDER_SITE` | `web/src/app/fk/root/ReactIsland.tsx:28` | `web/src/app/fk/root/ReactIsland.tsx:29` | Keep deferred private providers in the owned island |
| `BOARD_ROOM_LIFETIME_SITE` | `web/src/diagrams/boardRoom.ts:35` | `web/src/diagrams/boardRoom.ts:36` | Wait for readiness and retain storage-owned disposal |
| `BOARD_ROOM_REACT_OWNER_SITE` | `web/src/diagrams/boardCollab.ts:122` | `web/src/diagrams/boardCollab.ts:125` | Close the room when its React owner unmounts |

## Added native sites

| Site | Source location | Model step |
| --- | --- | --- |
| `NATIVE_IMPORT_CAPTURE_SITE` | `web/src/app/sidebar/page/importCommand.ts:41` | StartImport captures the old generation |
| `NATIVE_IMPORT_SEND_SITE` | `web/src/app/sidebar/page/importCommand.ts:58` | ImportSend checks current ownership before fetch |
| `NATIVE_IMPORT_BODY_SITE` | `web/src/app/sidebar/page/importCommand.ts:62` | ImportBeginBody checks ownership before the body await |
| `NATIVE_IMPORT_DELIVERY_GUARD_SITE` | `web/src/app/fk/root/sidebarUpdate.ts:140` | ImportDeliver checks the queued result owner |
| `NATIVE_BOARD_TRANSFER_SITE` | `web/src/diagrams/native/canvas.ts:172` | Transfer accepted writes into retirement |
| `BOARD_RETAINED_WORK_SITE` | `web/src/diagrams/native/acceptedWrites.ts:216` | BoardRegister retains the accepted work owner |
| `BOARD_FONT_AWAIT_SITE` | `web/src/diagrams/native/acceptedWrites.ts:240` | BoardFontSettles keeps captured work across its await |
| `BOARD_ACCEPTED_COMMIT_SITE` | `web/src/diagrams/native/acceptedWrites.ts:260` | BoardCommit hands accepted work to the document |
| `BOARD_RETAINED_CLOSE_SITE` | `web/src/diagrams/native/acceptedWrites.ts:274` | BoardClose closes room before unregister |
| `BOARD_CLOSURE_RETRY_SITE` | `web/src/app/collabOffline.ts:158` | Retry failed closure tasks without overlapping pending work |
| `BOARD_SNAPSHOT_SOURCE_SITE` | `web/src/app/offline/ydocPersistence.ts:79` | Expose unacknowledged board snapshots to stored-page sync |
| `RETIRING_WORK_DISCARD_SITE` | `web/src/app/offline/retirementWork.ts:39` | DiscardStart clears selected callbacks only |
| `RECOVERY_DISCARD_JOINS_SITE` | `web/src/app/offline/retirementRecovery.ts:40` | Join offline, dirty and persistence waits in order |
| `RECOVERY_COMPLETION_GUARD_SITE` | `web/src/app/fk/root/ReactIsland.tsx:185` | DiscardFinish rechecks recovery identity |
| `RECOVERY_KIND_GUARD_SITE` | `web/src/app/fk/root/bridge.ts:149` | RecoveryCurrent requires volatile recovery kind |
| `RECOVERY_EVENT_GUARD_SITE` | `web/src/app/fk/session/update.ts:94` | RecoveryRetry rechecks the queued event owner/kind |
| `STORED_PAGE_SELECTION_SITE` | `web/src/app/fk/session/resources.ts:177` | Separate stored pages from registered board work |
| `STORED_PAGE_SYNC_SITE` | `web/src/app/fk/session/resources.ts:180` | Sync stored pages inside the release attempt |
| `RETENTION_SECOND_PASS_SITE` | `web/src/app/fk/session/resources.ts:181` | Retry closures inside the same physical release |
| `RETENTION_VOLATILE_SITE` | `web/src/app/fk/session/resources.ts:184` | Retain volatile data before checking widget failure |
| `RETENTION_UNCERTAINTY_SITE` | `web/src/app/offline/retirementRecovery.ts:139` | Set uncertainty during sync before volatile retention |
| `STORED_ONLY_DISCARD_SITE` | `web/src/app/fk/root/ReactIsland.tsx:197` | Skip closure waits when no board callback matched |
| `DIRTY_WRITE_JOIN_SITE` | `web/src/app/offline/dirtyDocs.ts:54` | Join the real pending dirty-write batch |

The 18 unchanged original anchors remain present. All original site identifiers remain required by source-sync.py; the 34 additions extend that strict inventory.

## Added captured-outcome sites

| Site | Source location | Model step |
| --- | --- | --- |
| `RETENTION_STORAGE_RESULT_SITE` | `web/src/app/fk/session/resources.ts:171` | Capture the first storage result array |
| `RETENTION_PERSISTENCE_RESULT_SITE` | `web/src/app/fk/session/resources.ts:172` | Capture the first persistence result array |
| `RETENTION_SECOND_PERSISTENCE_SITE` | `web/src/app/fk/session/resources.ts:182` | Replace persistence results after stored-page sync |
| `RETENTION_ERROR_CLASSIFICATION_SITE` | `web/src/app/fk/session/resources.ts:187` | Classify captured failures with live volatile-page checks |
| `RETENTION_UNCERTAINTY_CLEAR_SITE` | `web/src/app/fk/session/resources.ts:199` | Clear uncertainty before a widget-only error |
| `RELEASE_ERROR_OBSERVATION_SITE` | `web/src/app/fk/session/command.ts:48` | Observe the physical attempt’s caught error |
| `RELEASE_ERROR_KIND_SITE` | `web/src/app/fk/session/releaseError.ts:22` | Map the caught error class to the recovery kind |

The captured-outcome source mapping is in [the correction record](captured-release-outcomes.md). These seven sites join the 23 native sites above. No covered path or exclusion changes.

## Target-merge refresh

Reviewed source: `da74e3bf9ebd32a4090aff17fd41c041cbb26610`. Model steps remain unchanged; see [the target review](../source-sync-target-merge-main-2026-11-10.md).

| Site | Earlier location | Current location | Preserved model step |
| --- | --- | --- | --- |
| `OFFLINE_STOP_AND_JOIN_SITE` | `web/src/app/offline/syncEngine.ts:393` | `web/src/app/offline/syncEngine.ts:319` | Abort and join the old offline run |
| `OFFLINE_START_GUARD_SITE` | `web/src/app/offline/syncEngine.ts:348` | `web/src/app/offline/syncEngine.ts:274` | Reject retired or replaced engines |
| `DURABLE_PENDING_EDIT_SITE` | `web/src/app/offline/syncEngine.ts:113` | `web/src/app/offline/syncEngine.ts:109` | Keep unconfirmed edits pending on stop |
| `EDITOR_READINESS_SITE` | `web/src/app/collabOffline.ts:285` | `web/src/app/collabOffline.ts:350` | Wait for storage readiness before the editor opens |
| `PERSISTENCE_LOAD_BEFORE_CLOSE_SITE` | `web/src/app/offline/ydocPersistence.ts:244` | `web/src/app/offline/ydocPersistence.ts:247` | Join initial load before storage close |
| `PERSISTENCE_RECOVERY_SITE` | `web/src/app/offline/ydocPersistence.ts:371` | `web/src/app/offline/ydocPersistence.ts:376` | Retain a snapshot when close fails |
| `PERSISTENCE_JOIN_SITE` | `web/src/app/offline/ydocPersistence.ts:51` | `web/src/app/offline/ydocPersistence.ts:52` | Join physical persistence closure |
| `HEADLESS_DOC_FINALIZER_SITE` | `web/src/app/offline/syncEngine.ts:291` | `web/src/app/offline/flushDirtyDoc.ts:137` | Destroy the headless document in finally |
| `OFFLINE_MANUAL_RETRY_SITE` | `web/src/app/offline/syncEngine.ts:381` | `web/src/app/offline/syncEngine.ts:307` | Register the complete manual retry |
| `BOARD_CLOSURE_RETRY_SITE` | `web/src/app/collabOffline.ts:156` | `web/src/app/collabOffline.ts:158` | Retry failed closure tasks without overlapping pending work |
| `BOARD_SNAPSHOT_SOURCE_SITE` | `web/src/app/offline/ydocPersistence.ts:78` | `web/src/app/offline/ydocPersistence.ts:79` | Expose unacknowledged board snapshots to stored-page sync |
| `RECOVERY_DISCARD_JOINS_SITE` | `web/src/app/offline/retirementRecovery.ts:40` | `web/src/app/offline/retirementRecovery.ts:41` | Join offline, dirty and persistence waits in order |
| `RETENTION_UNCERTAINTY_SITE` | `web/src/app/offline/retirementRecovery.ts:139` | `web/src/app/offline/retirementRecovery.ts:140` | Set uncertainty during sync before volatile retention |
| `DIRTY_WRITE_JOIN_SITE` | `web/src/app/offline/dirtyDocs.ts:54` | `web/src/app/offline/dirtyDocs.ts:56` | Join the real pending dirty-write batch |

## Freeze review additions (2026-11-16)

Reviewed source: `a41e2c6ba3fdc571015f2b0cf2d819a75b3f6d89`. Main `6749ac5f3a` is merged.
The source tree matches reviewed author head `1800ffcc22` throughout coverage.
The main merge changes only the expected-principal verification skill.
The second cross-family review requires these three anchors for two source behaviors.

| Site | Source location | Model step |
| --- | --- | --- |
| `BOARD_PREPARE_CONFLICT_SITE` | `web/src/diagrams/native/acceptedWrites.ts:252` | BoardCommit conflicted reports unsupported preparation, then removes pending work at line 253 |
| `BOARD_COMMIT_CONFLICT_SITE` | `web/src/diagrams/native/acceptedWrites.ts:266` | BoardCommit conflicted reports a skipped commit, then removes pending work at line 269 |
| `RECOVERY_DISCARD_BUSY_SITE` | `web/src/app/fk/root/ReactIsland.tsx:117` | DiscardStart starts selected work; lines 119-120 clear busy on success or rejection, permitting another discard |

Both conflict branches have no await between report and removal.
The busy latch does not assume a fair user retry.
`PAGE_AGENT_RESPONSE_GUARD_SITE` remains bound to `pageAgent.ts:63`.
The model, domains, obligations, fairness and coverage exclusions remain unchanged.
The source guard requires every new anchor as well as every earlier identifier.
