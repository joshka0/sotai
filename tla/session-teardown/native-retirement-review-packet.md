# Native retirement model review packet

Status: cross-family review is CLEAN and the model is bound. The full guard at `ea327657` exits 0 in 324.163 seconds: nine positive configurations, all 23 witnesses and all 65 mutants pass. See [the final receipt](native-retirement-bound-receipt.md), [the refreshed sites](native-retirement-binding-sites.md) and [the captured-outcome mapping](captured-release-outcomes.md).
The first probe at `e59fa7f0` passes the five legacy instances. Its native instance is interrupted with TLC exit 130.
The correction below follows source order; that interrupted probe is not a pass or a caught mutant.
The `b2589017` native run is also interrupted with TLC exit 130 after review 1 requested F1-F6 changes.
Original model-review source head: `a653d32706c44b1891455b34b050d1c0f9906e54`.
Report-only head before this change: `223cae270ef67751990fe24f8d0f705a94d12f3b`.
Previous model check head: `b2589017768ff6270b3332b799763f01ab390807`; interrupted, not passed.
The parent assigns the formalization review to Claude. This lane does not approve its own model.

## Preserved contract

- All five original model modules remain. `RetirementProgress.tla` changes and imports the new `RetirementNativeActions.tla` helper. The helper has no `Init`, `Next` or `Spec` and is not a sixth model.
- All original 27 invariant definitions, four temporal properties, ten witnesses and 42 mutants remain.
- Legacy RetirementProgress configurations add `BoardPages = {}`, `NativeImport = FALSE` and `StoredPages = {}`; their Workers and WorkKinds constants keep the original four and three values.
- Those empty added domains and unchanged legacy sets preserve the original model's bounds and transition projection.
- The four native positive profiles are additional RetirementProgress instances, not replacement model roots.
- It checks the original eight progress invariants and three temporal properties plus 16 new safety invariants.
- Thirteen added witnesses and 23 added mutants exercise native retirement: 23 witnesses and 65 mutants in total.
- Source metadata now binds the reviewed source. Coverage and test exclusions remain unchanged.
- The native import registration replaces the deleted import anchor. The full guard must now exit 0.

## Source mapping

| Model action or obligation | Source step |
| --- | --- |
| `StartImport`, `ImportSend` | `web/src/app/sidebar/page/importCommand.ts:41`, `:54`, `:57`, `:58`; `web/src/app/offline/sessionWork.ts:19` registers the complete promise before the deferred callback. |
| `ImportFetchSettles`, `ImportBeginBody` | `web/src/app/sidebar/page/importCommand.ts:58-62` awaits fetch, checks the old stamp, then starts the body read. |
| `ImportBodySettles`, `ImportComplete` | `web/src/app/sidebar/page/importCommand.ts:62-64` awaits JSON and checks the stamp before returning. `web/src/app/offline/sessionWork.ts:25-33` joins settlement, not cancellation alone. |
| `ImportDeliver` | `web/src/app/fk/root/sidebarUpdate.ts:38-40` captures generation and lifetime on the queued result; `:107-114` checks them before `web/src/app/sidebar/page/updateImport.ts:78-81` consumes the result. |
| `BoardRegister`, `BoardStart`, `BoardFontSettles`, `BoardCommit` | `web/src/diagrams/native/canvas.ts:172-175` transfers accepted work at close. `web/src/diagrams/native/acceptedWrites.ts:159-189` registers work, awaits fonts, commits and removes pending work. |
| `BoardClose`, `BoardStorageSettles` | `web/src/diagrams/native/acceptedWrites.ts:191` closes editor and room before unregister. `web/src/app/collabOffline.ts:127-160` tracks closure success, failure and retries. Close request and registry removal share one synchronous model action. Physical storage settlement stays separate. |
| `BoardJoined`, `BoardFailed`, `CompleteRelease` | `web/src/app/fk/session/resources.ts:171-201` joins closures, distinguishes stored pages from retained board work, refuses remaining work or storage failure, and checks widgets last. |
| `DiscardStart` | `web/src/app/offline/retirementWork.ts:39-47` clears selected pending maps only. A text item already captured across the font await can still commit; discard does not cancel that await. |
| Three discard waits | `web/src/app/offline/retirementRecovery.ts:40-46` waits for offline closures, dirty writes and persistence in that order. The first wait retries all closures, including unselected work. |
| `DiscardFinish`, `RecoveryRetry` | `web/src/app/fk/root/ReactIsland.tsx:183-196` captures and rechecks recovery identity before deleting selected metadata and queuing retry/logout. `web/src/app/fk/session/update.ts:90-95` checks generation again when consuming retry. |
| `ReleaseSyncStart`, `ReleaseSyncSettles`, `NoUncertainAdmission` | `web/src/app/fk/session/resources.ts:188-199` keeps uncertain retention closed and forgets uncertainty only after successful retention. `web/src/app/fk/root/ReactIsland.tsx:183-185` requires volatile, current recovery before discard. |

All source paths in the table are repo-relative.

## Every added bound and abstraction

Read [the bounds record](native-retirement-bounds.md) for each changed constant, every retained bound, all 13 added witness domains and the smaller claim.
The operator approved the reduction on 2026-11-10. The large combined run is stopped, not passed.
The board, import and stored-only positive profiles each check all 24 progress/native invariants and three progress temporal properties.
Two board keys remain in the selected/unselected witness and mutant. Every witness and mutant remains mandatory.

## Model file split

The commit hook rejected the expanded progress file at about 6,855 tokens.
`RetirementNativeActions.tla` now holds shared state vocabulary and native actions.
`RetirementProgress.tla` keeps initialization, legacy actions, composition and properties.
The five model roots remain. The operator-approved bounds now use nine positive TLC instances. The runner already copies and hashes all local TLA modules.

## Review 1 revision: F1-F6

The Claude opus review of `b2589017` requested these changes. The revision is an authored response, not its own approval.

| Finding | Revision and source mapping |
| --- | --- |
| F1 | `offlineAtJoin` captures the actual outstanding board keys; `dirtyAtJoin`, `persistenceAtJoin` and `docAtJoin` capture real completion state. `RecoveryRetryJoinsClosures` checks these snapshots as well as records. A separate pending/failed/done dirty-write slot follows `web/src/app/offline/dirtyDocs.ts:54-60`. Guard-only mutants keep their join records while bypassing each real completion guard. |
| F2 | `recoveryKind` distinguishes retry, volatile, uncertain and reload. `RecoveryCurrent` requires volatile at completion and event consumption. Source: `web/src/app/fk/root/bridge.ts:149-153`, `web/src/app/fk/root/ReactIsland.tsx:183-185`, `web/src/app/fk/session/update.ts:94-95`. Two kind-only mutants retain phase and generation checks. A witness drops a callback after a same-generation change to reload. |
| F3 | `ReleaseInitialObserved`, sync, second offline/dirty pass, second persistence pass and `ReleaseRetain` represent `web/src/app/fk/session/resources.ts:171-184`. `RetryBoards` runs at the second offline pass without a user retry. A witness reaches successful release after a board failure in that same attempt. A second witness needs no independent stored key: the board's own failed close supplies the snapshot exposed by `web/src/app/offline/ydocPersistence.ts:78-93`, `:345-350`. |
| F4 | Stored-page sync can become uncertain before volatile retention, without a board failure or successful close. Source: `web/src/app/offline/retirementRecovery.ts:139-150`, `:170-178`; `web/src/app/fk/session/resources.ts:180-184`. Confirmed sync clears uncertainty; definite refusal preserves only prior uncertainty. A witness combines uncertain recovery with a failed physical close. |
| F5 | Discard retries persistence only in `DiscardPersistenceStart`, after successful offline and dirty joins. Source: `web/src/app/offline/retirementRecovery.ts:43-45`. The initial early-start mutant also planted its own failure record; review 2 rejected that evidence. The F7 correction below derives the record from the real close effect. |
| F6 | Selection covers the union of board registry and stored-page keys. A selection with no registered board callback goes directly to guarded finish; a mixed selection takes all waits. Source: `web/src/app/offline/retirementRecovery.ts:40-46`, `web/src/app/fk/root/ReactIsland.tsx:195-197`. Separate witnesses cover both paths; a mutant forces waits on the null-return path. |

The later operator-approved profiles supersede the large product of the original revision. The bounds record keeps the exact current domains and explains the remaining source abstractions.

Added cases after review 1:

- Witnesses: `board-same-attempt-recovery`, `board-own-snapshot-retry`, `uncertain-failed-persistence`, `stored-page-only-discard`, `mixed-retirement-discard`, `recovery-kind-changed`, `discard-persistence-ordered`.
- Guard-only mutants: `discard-offline-unguarded`, `discard-dirty-unguarded`, `discard-persistence-unguarded` expect `RecoveryRetryJoinsClosures`.
- `discard-kind-finish` and `discard-kind-retry` expect `RecoveryCallbacksAreCurrent`.
- `discard-persistence-early` expects `DiscardPersistenceOrdered`.
- `discard-page-only-joins` expects `PageOnlyDiscardHasNoJoins`.

## Review 2 correction: F7

Claude review 2 resolves F1-F6 and identifies one remaining mutant weakness.
The old `discard-persistence-early` action selected both the close effect and its error record from the fault name.
That did not show that changing the close effect alone would be caught.

`DiscardStart` now binds its next close value as `c`, assigns `close = c`, and derives both `persistenceRetryStarted` and `badPersistenceOrder` from the actual transition `r.close = "failed" /\ c = "pending"`.
The only fault-selected expression is the next close value.
This is an action observation, not a blanket state restriction: an ordinary `Retry` can legally make close pending during discard.
Source: `web/src/app/offline/retirementRecovery.ts:43-45` for discard ordering and `web/src/app/fk/session/resources.ts:171-172` for ordinary retry.

With `Fault = "none"`, `c = r.close`, so the derived early-transition predicate is false.
The normal transition relation, initial states, bounds and fairness are unchanged from `eb5f644d`.
The normal check at `eb5f644d` continued until the resource issue below.
The fresh full suite includes `discard-persistence-early` against the corrected observer. Do not count its predecessor probe as F7 evidence.
No property, witness, mutant inventory or binding changes for F7.

## Resource correction

The `eb5f644d` NativeRetirement attempt is interrupted after JVM spot checks show old-generation memory nearly full and most sample time in garbage collection.
The container has a 12 GiB memory limit and room for the larger single JVM.
The large attempt used a 4096 MiB heap for NativeRetirement. After the operator reduced the bounds, every case returned to 1536 MiB.
Every JVM still has one worker, one active processor, Serial GC and full temporal checking.
The old environment receipt records that historical native heap override; current receipts record the uniform heap.
No TLA source, initial state, action, property, bound, witness or mutant changes for this resource correction.

## Fairness

All original weak-fairness clauses remain.
New fairness schedules synchronous board registration and the close callback when continuously enabled.
Close can succeed or fail. There is no fairness for fonts, storage success, import network IO or a user retry/discard.
No state constraint, symmetry, depth bound or simulation replaces temporal checking.

## Checks and review questions

- Check the source action atomicity and the mapping above, including callback delivery and selected discard scope.
- Check that a captured text item can finish after its pending map is cleared.
- Check that native closure failure cannot become successful retention or admission.
- Check both generation gates for recovery: promise completion and queued retry consumption.
- Check all added bounds before approving a binding change.
- Compare the original invariant/property definitions and legacy configuration contracts against `223cae27`.
- Confirm every new witness is reachable and every mutant violates exactly its named invariant with TLC exit 12.
- Keep the reviewed source binding in sync when covered product steps change.

## Author correction before final checks

`web/src/app/fk/session/resources.ts:199-201` clears uncertainty after retention succeeds, then reports a widget failure.
The first draft cleared uncertainty only when the whole release succeeded.
That retained an impossible uncertainty marker on the widget-only reload path.
The corrected action clears it after storage and board barriers succeed, including a later widget failure.
`ReloadHasNoUncertainRetention` and `reload-keeps-uncertainty` check that boundary.
The interrupted first probe is preserved separately; no successful run is claimed for it.

## Added case inventory

| Witness | Reachable state |
| --- | --- |
| `board-retained-after-storage` | Document retention succeeds while failed board work remains registered. |
| `board-selected-discard` | One selected page is discarded while an unselected page keeps pending work. |
| `recovery-discard-joined` | Recovery sends retry after all three closure observations. |
| `recovery-stale-completion` | A recovery completion is dropped after generation replacement. |
| `import-stale-completion` | A queued import result is dropped after generation replacement. |
| `uncertain-recovery-closed` | Uncertain retention keeps the failed recovery closed. |

| Mutant group | Exact expected invariant |
| --- | --- |
| `board-drop-pending` | `BoardWorkAccounted` |
| `board-unregister-early` | `BoardUnregisterAfterRoomClose` |
| `board-admit-pending` | `BoardJoinedBeforeAdmission` |
| `discard-unselected` | `DiscardIsSelected` |
| `discard-skip-offline`, `discard-skip-dirty`, `discard-skip-persistence`, `discard-early-retry` | `RecoveryRetryJoinsClosures` |
| `discard-stale-finish`, `discard-retarget-retry`, `discard-uncertain` | `RecoveryCallbacksAreCurrent` |
| `import-send-retired` | `ImportSendsAreCurrent` |
| `import-body-after-retire` | `ImportBodyReadsAreCurrent` |
| `import-stale-result` | `ImportCallbacksAreCurrent` |
| `import-early-join` | `ImportJoinedBeforeAdmission` |
| `reload-keeps-uncertainty` | `ReloadHasNoUncertainRetention` |

Witnesses use `Fault = "none"`. Each checks the negation of its reachability goal.
Every added case must exit 12 with the exact configured invariant name.
A timeout, deadlock, parser failure or different violation does not count.
The selected/unselected witness and mutant keep two board keys. Other added cases use at most one board, and omit boards where their goal does not need one. Only import cases enable native import. The bounds record lists every current profile.

## Reproduction

The Mac authors commits. A Git bundle transfers them to a Linux workspace.
The check command there is `bash tla/session-teardown/check.sh` with one TLC worker.
The runner executes all original cases, the three native positive profiles and all added witnesses and mutants.
It verifies the pinned TLC jar digest and writes `.run/results.tsv`, input hashes, environment and full logs.

Put a portable JDK 21 (`<jdk-bin>`) on the command-local PATH.
`<workspace>` is the Linux checkout that runs the suite.
Do not run Java on the Mac. Do not remove an obligation to meet the wall-time target. Apply the authorized source binding only after the complete formal suite passes.


From this Mac worktree, create and transfer a bundle:

```sh
git bundle create <review-bundle> fix/formal-guards-main ^223cae27
# copy <review-bundle> into the Linux workspace host
```

In the Linux workspace, fast-forward its task branch and run the full suite:

```sh
cd <workspace> &&
  git fetch <review-bundle> fix/formal-guards-main &&
  git switch session-model-main &&
  git merge --ff-only FETCH_HEAD &&
  PATH=<jdk-bin>:$PATH bash tla/session-teardown/check.sh
```

Save `.run` before repeating: the runner overwrites its logs.
The expected final source-sync rejection does not certify this model against current source.

## Operator-approved runtime budget

The operator stopped the large 54cd1d9f run on 2026-11-10 and approved smaller constant/page-set bounds.
The native positive profiles now separate board retention, import and stored-only recovery. Workers and WorkKinds are configuration constants; all legacy configurations retain their old sets, and no action or property definition changes.
All 23 witnesses and 65 mutants still require their original exact outcomes. The timed guard result, not a partial exploration count, determines whether the about-20-minute target is met.

## Bound-reduction counterexample

The unchanged guard at `39511ec1` exits 1 in 93.144 seconds. NativeRetirement violates `ReloadHasNoUncertainRetention` with TLC exit 12. This wall time stops at the sixth positive configuration; it is not the time of a complete successful suite.

The source captures settled storage results and a thrown error. The model instead rereads live dirty state during `ObserveResult`. Concurrent discard can change that state after physical release completes. The model then offers reload with uncertainty still present. This is a model mismatch, not a demonstrated product bug.

The proposed correction captures settled arrays and the classified release outcome. It needs fresh cross-family review. No action, invariant, witness, mutant expectation, source binding or sync marker changes for this report.

All 96 diagnostic case rows completed after the failed positive was allowed to continue. Seven positives passed, all 23 witnesses were reached, and all 65 mutants were caught with their exact expectations. The corrected F7 mutant is included. The diagnostic receipt was written 184.356 seconds after its recorded start. This is not a successful full guard: NativeRetirement and the unchanged source binding still fail. See the counterexample report for hashes and reproduction.

## Captured release outcome correction

The parent authorizes capturing settled closure results and the classified release error at the small `39511ec1` bounds. The first storage and persistence awaits are separate model steps. The second pass replaces their captures. Native observation consumes the physical attempt’s error; it does not reread live dirty state. The linked correction record lists each source step and finite domain. All configurations and exact case expectations remain unchanged. The full one-worker run at `8cab3b65` completes eight positive configurations, all 23 witnesses and all 65 mutants in 190.064 seconds. Every formal check has its exact required outcome. The unchanged source binding alone exits 1. The correction record contains the receipt hash.

## Clean review and authorized binding

The parent reports the cross-family review of `8cab3b65` / `e4b087a8` CLEAN and authorizes this binding. The source marker is `e4b087a84957f5bda50fdee53fa530562c16fdbd`. All covered product source remains identical to that reviewed head.

The new `NativeBoardStored` profile uses one board key, one independent stored key, import disabled, Workers={} and WorkKinds={}. Under Fault=none it checks every one of the 24 progress/native safety invariants and all three existing progress temporal properties. The previous eight positive configurations, all 23 witnesses and all 65 mutants remain unchanged. The full suite now has 97 formal rows.

The binding retains all 54 original source-site identifiers, refreshes 36 original locations and adds 30 sites. The deleted MarkdownImportDialog anchor now locates native import registration at `web/src/app/sidebar/page/importCommand.ts:54`. The source-site inventory records every change. Coverage, test exclusions, null-delimited Git comparisons, staged checks and rename handling are unchanged. The strict key inventory grows to require all 84 sites plus SOURCE_REVIEW.

The overview keeps the original model contract. Its former companion section moves to `companion-models.md`, with its historical binding identified as historical. The native packet and bounds record carry the current extension. The fresh full guard exits 0 at `ea327657` in 324.163 seconds. The final receipt records every case total, the fourth-profile runtime and the archive hash.

## Settled target source review

The later target merge changes source locations and opaque storage implementation details. The model, all configuration bounds and all obligations remain unchanged. See [the target source review](../source-sync-target-merge-main-2026-11-10.md) and the fourteen per-site refreshes in [the binding inventory](native-retirement-binding-sites.md). The fourth native positive profile remains NativeBoardStored, with one board, one stored page, import off and empty worker/work-kind sets.

Current target binding remains pending: the shared Orb workspace mount disappeared before the new session guard ran. The historical bound receipt above remains a result for ea327657. The target sync marker stays at its earlier source.
