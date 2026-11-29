# Source review at c3cc007

Reviewed source: `c3cc007c5326f0440bb793a602a37da8eb369098`.
Product change: `e169d87`. The round-6 bindings from the
[previous review](source-review-51d1b17.md) remain in place.
No product code or E2E tests change in this verification task.

## Confirmed terminal storage

The previous review finds a nine-state counterexample at `51d1b17`.
A non-timeout terminal rejection resolves done without marking storage failure.
A captured shutdown waiter then reports success despite the missing row.
The raw trace remains under `receipts/51d1b17/Cursor.txt`.

`e169d87` changes the source before synchronization advances:

| Source | Current behavior | Model binding |
| --- | --- | --- |
| `runStore.ts:86-92` | Fenced UPDATE returns true only after `RETURNING id` confirms one row. | `TerminalSaved` records confirmed storage. |
| `runStore.ts:107-114` | Content-free UPDATE also requires `rowCount === 1`. | The same confirmed-storage boundary. |
| `runTerminal.ts:114-116` | Every rejected error save abandons storage, not only PostgreSQL 57014. | `RejectionMarksStorageFailure = TRUE`. |
| `runTerminal.ts:68-70,94-96,118-120` | Every zero-row result abandons storage. | `RequireTerminalRowMatch = TRUE`. |
| `runTerminal.ts:37-44` | Abandonment marks failure, emits error, settles, and removes the registry entry without yielding. | Failed-save actions preserve that order. |
| `runDrain.ts:47-49` | Captured run references survive registry removal; failure prevents shutdown success. | `ShutdownChecksStorage = TRUE`. |

A non-timeout failure during completion or cancellation still reaches
`finishError` through `runs.ts:269-270`. That save may succeed. It then has
a confirmed terminal error row, so shutdown can succeed. If it rejects or
matches no row, abandonment marks the failure. The model preserves both cases.

`TerminalSaveRejected` remains enabled under the same source-valid condition.
It now sets the failure flag and removes the registry entry. The independent
`persisted` monitor stays false. `TerminalUpdateMissed` models a resolved
UPDATE that matched no row. It also leaves persistence false and abandons.
Neither action can yield successful shutdown for a captured run.

No counterexample action is removed. No property, existing mutant expectation,
or existing bound is reduced. Two new single-binding mutants restore the
former non-timeout and unmatched-row behaviors. Both must fail
`ShutdownRejectsFailedStorage`. The earlier shutdown-flag mutant remains.

## Other round-6 bindings

Provider quiescence still precedes storage (`runs.ts:262-270`,
`runTerminal.ts:21-25`). Admission awaits quiesced promises, registration checks
the current unquiesced registry, and policy adoption aborts unsettled runs.
`NoAdmissionBeforeDrain` uses the captured quiesced promises.
`NoOverlappingProviders` forbids a new provider before the old adapter returns.
The two-run safety checks retain held cancellation and terminal storage.

A held terminal save cannot disable the successful admission continuation.
`QuiescentAdmissionEnabled` checks that fact with `ENABLED`, without fairness.
The new timeout, eviction, step-count, and callback properties remain configured.
All existing terminal-event and Off/shutdown temporal properties remain.

Unsupported Bedrock modes are rejected at `admission.ts:31-33` before the
quiescence wait. The error shape is source inspection, not modeled request modes.

## Assumptions and scope

The timeout binds per statement, not per complete terminal function.
Defaults remain Ask 300000 ms, Agent 1800000 ms, idle 600000 ms, shutdown
6000 ms, and terminal statement 5000 ms. The binder reads the moved modules.
Pool checkout, BEGIN, the preceding owner lookup, outer transactions, rejection
delivery, and rollback retain eventual-completion assumptions. Storage success
or statement-timeout continuation is weakly fair in the main temporal model.
The two-run safety projection has no fairness.

The main bounds stay one run, two policy writes, two cold reads, and three
outbound starts. The two-run bounds stay two runs, two policy adoptions,
one provider start per run, and one catalog and key-check operation.
Both initial providers remain permitted. No SDK, cloud, remote-cancellation,
restart-recovery, authorization, or user-removal acceptance is claimed.
The separate personal-write fence proof is outside this task.

## Results

All ten source instances pass and all 23 mandatory mutants are caught.
The pre-sync gate exits 2 only for the old marker. After that complete pass
and source review, sync advances to `c3cc007`. The required full rerun exits 0.

Both main and lifecycle instances pass 4,467,026 distinct states at depth 26,
including all three temporal branches. `AdmissionRace` passes 129,880 states
at depth 21. Every source count and depth matches between passes. No original
bound, property, or expected mutant error changes.

The first pass uses one worker. The synchronized rerun uses three within the
recorded CPU budget. `ASSISTANT_TLC_WORKERS` defaults to one and refuses counts
outside 1–4. The heap remains 3 GiB. The checker also prevents scratch overlap
with an atomic lock. These controls do not change the modeled state space.

Current receipts and input snapshots are under `receipts/c3cc007/`. Historical
failures and invalidated exploration remain separate under `receipts/51d1b17/`.
After evidence retention, all checkers have exited and `.run/` is removed.
Execution: Codex, `gpt-6.1-sol`, high effort, confirmed from this pane
process's model-related launch arguments.
