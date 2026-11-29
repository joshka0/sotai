# Native retirement counterexample after bound reduction

Historical result at `39511ec1`: blocked. The captured-outcome correction at `8cab3b65` now passes all formal checks; see [the correction and receipt](captured-release-outcomes.md). Binding still waits for fresh cross-family review.

## Result

The unchanged guard fails at model head `39511ec1c93348ba8925a8b0ff0c20ac34f97842`.
The run takes 93.144 seconds, including the first five successful positive configurations.
NativeRetirement exits 12 on `ReloadHasNoUncertainRetention` after 108,833 distinct states.
This is not evidence that the complete suite meets the runtime target: the guard stops at its sixth positive configuration.

The reduced instance exposes an existing model error, not an established product bug.
No source code, binding file, source-site metadata or sync marker changes for this finding.
The approved smaller bounds remain documented in `tla/session-teardown/native-retirement-bounds.md`.

## Trace

| TLC states | Model steps and result |
| --- | --- |
| 15–19 | Dirty write fails; widget fails; physical release fails; observation offers volatile recovery. |
| 20–21 | Selected discard starts, then the user starts an ordinary release retry while discard waits. |
| 23–34 | A board snapshot needs sync; sync becomes uncertain; dirty writes still fail; board and document closures finish. |
| 35 | `CompleteRelease` records `release = failed`, with `dirty = failed`, `uncertain = TRUE`. |
| 36–37 | The old discard joins offline closure and restarts dirty work: `dirty = pending`. |
| 38 | `ObserveResult` recomputes classification from current dirty state, offers reload and violates the invariant. |

The trace does not need two boards, import, an independent stored page or four background owners.
Removing this interleaving would hide the failure and reduce the accepted contract.

## Source and model mismatch

- `web/src/app/fk/session/resources.ts:171–172` captures settled storage and persistence results.
- `resources.ts:181–182` replaces those captured results after the second closure pass.
- `resources.ts:184–197` uses settled result arrays to choose a thrown storage error.
- `resources.ts:199–201` clears uncertainty before throwing a widget-only error.
- `web/src/app/fk/session/command.ts:48` classifies the caught error using `recoveryFor`.
- `web/src/app/fk/session/releaseError.ts:22–26` uses error classes, not later dirty-store state.
- `web/src/app/offline/retirementRecovery.ts:43–45` allows discard to restart dirty writes during the concurrent operation.
- `RetirementNativeActions.tla:79–83`, `:102–112` do not retain the settled storage/persistence outcome.
- `RetirementProgress.tla:89–107` records only success/failure, then recomputes recovery from live state.

Source keeps the error. A later dirty retry cannot turn that error into a widget error.
The model loses that distinction. The model error must be fixed before binding.

## Proposed spec diff for fresh cross-family review

1. Capture the offline/dirty and persistence settled outcomes when each modeled await returns.
2. Replace those snapshots only when the source replaces its arrays after stored-page sync.
3. Keep native retain outcome separate from live dirty-write state.
4. Compute and store the classified release error when the physical release completes.
5. Make `ObserveResult` consume that stored outcome; do not reread live storage state.
6. Keep the source's live volatile-page checks at error construction, and preserve timeout and single-flight rules.
7. Keep all existing invariants, fairness, witnesses and mutant expectations unchanged.

The report is a failure list, not an authored model correction or a self-review.
An independent control should delay observation, start discard dirty retry, and verify the original error classification remains stable.
The same check must cover both initial and second-pass settled arrays.

## Receipts and reproduction

Preserved receipt archive: `39511ec1-native-counterexample.tar.gz` in the task evidence store, outside the worktree.
SHA256: `ee5a82e3044b6ac90a9475eab07516634da5e5f87b57c73f08a62dde2ab0bc09`.
The archive contains the guard, exact configurations, input hashes, environment, trace and monotonic timer receipt.

Run only in the Linux workspace that holds the checkout:

```sh
cd <workspace> &&
  PATH=<jdk-bin>:$PATH bash tla/session-teardown/check.sh
```

The diagnostic runner continues after positive failures to check all witness and mutant contracts.
It preserves every exact comparison and records failures. Its result cannot certify the guard.

## Complete diagnostic inventory

All 96 configured cases ran serially with one worker.
Seven positive configurations passed; NativeRetirement alone failed.
Every one of the 23 witnesses reached its exact goal.
Every one of the 65 mutants failed its exact configured safety invariant or sole temporal property.
The corrected `discard-persistence-early` mutant exits 12 on `DiscardPersistenceOrdered`.

The diagnostic started at 10:02:41 UTC and its final receipt was written at 10:05:45.356 UTC on 2026-11-10.
That is 184.356 seconds through receipt creation, not a monotonic successful-guard measurement.
The unmodified guard measurement remains 93.144 seconds with exit 1.
The diagnostic also reports source-sync exit 1 for the unchanged deleted import anchor.
No Java process remained in workspace 8 after completion.

Diagnostic receipt archive: `39511ec1-diagnostic-all-cases.tar.gz`.
SHA256: `4f71cf49a9750b68a790273ec2365f567accbd584ee3c1b3fb0e158da31cce57`.
Its preserved runner continues after positive failures; it cannot convert this result to a pass.
Both archives pass verification of every hashed input.
