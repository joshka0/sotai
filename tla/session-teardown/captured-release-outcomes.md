# Captured release outcomes

Status: all formal checks pass at `8cab3b65`. The cross-family review of `8cab3b65` / `e4b087a8` is CLEAN; source binding is authorized.
The parent approved this correction after the positive counterexample at `39511ec1`.
The reviewed source sites and sync marker are now updated in the authorized binding commit.

## Source mapping

| Model change | Source step |
| --- | --- |
| `ReleaseInitialObserved` captures `storageResult`, then enters `initial-persistence`. | `web/src/app/fk/session/resources.ts:171` awaits and retains the storage result array. |
| `ReleaseInitialPersistenceObserved` captures `persistenceResult`. | `resources.ts:172` separately awaits and retains the persistence result array. |
| `ReleaseOfflineObserved` replaces `storageResult`. | `resources.ts:181` replaces the storage array after stored-page sync. |
| `ReleasePersistenceObserved` replaces `persistenceResult`. | `resources.ts:182` replaces the persistence array after that second closure pass. |
| `ReleaseRetain` keeps its existing independent retention result. | `resources.ts:184` captures the volatile retention result. |
| `CompleteRelease` classifies the error from captured results and the live volatile registry. | `resources.ts:187-197` reads settled arrays, then checks live volatile page sets. |
| Successful storage clears uncertainty before a widget error is classified. | `resources.ts:199-201` clears uncertainty before throwing `WidgetReleaseFailed`. |
| `ObserveResult` consumes `releaseError` for native recovery. | `web/src/app/fk/session/command.ts:48` and `releaseError.ts:22-26` classify the caught error. |
| `Retry` and `RecoveryRetry` reset captures only for a new physical attempt. | `resources.ts:149-152` returns the existing release unless it has failed; `:167-208` creates the next attempt. |

The native completion action uses completed await stages, not a fresh wait on mutable closure state.
A concurrent discard can retry dirty work while the release promise keeps an earlier rejected result.
That retry cannot change the caught error into a widget error.
Live volatile-page checks remain at error construction, as in source.
The legacy configuration keeps its original transition projection and error handling.

## Added finite state

| Field or stage | Domain | Why |
| --- | --- | --- |
| `storageResult` | unseen, ok, failed | One captured storage result array per physical attempt. The second pass replaces it. |
| `persistenceResult` | unseen, ok, failed | One captured persistence result array per attempt. The second pass replaces it. |
| `releaseError` | none, retry, volatile, uncertain, reload | One classified result of the physical release. Observation does not reclassify it. |
| `initial-persistence` | One extra native stage | Keep the first storage and persistence awaits separate. |

No page, worker, work-kind, import or generation constant changes from `39511ec1`.
No new scheduling or successful-IO fairness is added.
Every original invariant, temporal property and directed case remains.
`NativeTypeOK` grows only to type the new captures and stage.

## Counterexample and controls

The predecessor trace is preserved in [the counterexample report](native-retirement-counterexample.md).
It runs discard, starts ordinary retry, records an uncertain release failure, then restarts dirty work before observation.
The correction keeps the settled failure and its error class across that last interleaving.
The full positive configuration must pass, all 23 witnesses must remain reachable, and all 65 mutants must retain exact catches.
This lane does not author a new independent control or approve its own formalization.

## Reproduction

Use the full guard command from [the review packet](native-retirement-review-packet.md).
Run in lfs orb workspace 8 with one TLC worker and the cached portable JDK.
The external timer stops the whole owned run at 19 minutes and records a timeout as failure.
The historical receipt below precedes binding. The fresh bound guard exits 0 at `ea327657`; [the final receipt](native-retirement-bound-receipt.md) records the full 324.163-second run.

## Full run receipt

The unchanged full guard runs once at `8cab3b656f5aeb3be1c4026b92b480aa2907aec2` in lfs orb workspace 8. It takes 190.064 monotonic seconds, with one TLC worker, a 1536 MiB heap and no timeout.

| Obligation | Result |
| --- | --- |
| Positive configurations | 8 pass |
| Witnesses | 23 reach their exact configured goal |
| Mutants | 65 violate their exact configured invariant or sole temporal property |
| Total formal rows | 96 pass/caught; 0 failures |
| Source sync | Exit 1: unchanged missing `MARKDOWN_IMPORT_WORK_SITE` path |
| Full guard | Exit 1 from source sync only |

The archive is `8cab3b65-formal-pass-source-unbound.tar.gz` in the task evidence store outside the worktree.
SHA256: `41afb1d389a4834bd36acc6de93ec7214c0704e953551d4c566dd773e45e120a`.
All 106 input hashes verify. The archived TLA files match the tested commit exactly.
No Java process remains in workspace 8.
That historical run kept the source marker and site metadata unchanged for the parent's cross-family review. The CLEAN verdict now authorizes binding.
This is one complete bounded run, not an unbounded proof or a runtime replay through the app.
