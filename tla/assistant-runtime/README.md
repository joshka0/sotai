# Assistant runtime order

## Agent runtime rebind, 2026-11-03

Read [the agent-runtime source review](source-review-agent-runtime.md).
The initial source `3a54715e` admits two retained-handle counterexamples:
a tool starts after disable, or after grant closure. TLC exits 12 at depth
6. Raw traces and original inputs are retained in
`receipts/agent-runtime-rebind/focused/` and `pre-fix-inputs/`.

The parent supplies the product fix. The model separates `DisableCommit`
from the after-COMMIT `Revoke` hook, as the parent requested. No tool starts
after `Revoke`, grant closure, Stop or terminal. The interval between the
DB commit and hook entry is outside the guarantee. Issued COMMITs may
complete after abort, but must complete before terminal.

The synchronized checker exits 0 at source `c19eac7b`: all 20 source
instances pass and all 39 mandatory mutants are caught. Read
[the receipt report](receipts/agent-runtime-rebind/REPORT.md) for exact commands,
exits, retained traces and input hashes.

The checker requires 20 source instances and 39 mandatory mutants. Six new
mutants cover the call wrapper, disable hook, 65th-call refusal, Stop's
invocation guards, COMMIT start and terminal drain. All 33 old mutants and
all original finite bounds remain. `ToolCallLimit = 64` is read from code.
The receipt report records source commits, commands, exits and final results.

Use `bash tla/assistant-runtime/check.sh` for acceptance. For a focused
diagnostic, use `bash tla/assistant-runtime/check.sh instance GrantDisabled.cfg`.
A focused pass does not check the complete source/mutant set or source sync.
Check `local-procs load` first. One checker owns `.run.lock`; the heap stays
3 GiB, and the worker default stays one (at most four within the CPU budget).
This model does not prove native runtime acceptance.

## Content ingest fix round 3, 2026-10-29

Reviewed product: `628c348472424762efff4fe4ed85726a57d22285`.
Covered source remains identical to sync `f387c0a`. All 37 executable model,
configuration, checker and binding inputs match the previous accepted run.
`receipts/628c348-rebind-3/source-audit.json` records that comparison.
No new runtime TLC run is needed. The prior synchronized result remains
10 source instances and 23 caught mutants, exit 0. All bounds remain.
The import wrapper, parser and path allocation are outside runtime coverage.


## Content ingest fix round 2, 2026-10-29

Reviewed product: `6a1d61a189e0a6d78502035b129530ef319a7201`.
[The source review](source-review-cf0b5c0.md) records no covered source drift.
The existing `f387c0a` sync stays valid. The full unchanged checker exits 0:
all ten instances pass and all 23 mutants are caught. Every model input,
property, mutant and finite bound remains unchanged. Both main instances
check 4,467,026 states at depth 26 and complete three temporal branches each.
The run uses one worker and the existing checker lock and private Java tmpdir.
Receipts: `receipts/cf0b5c0-rebind-2/`.


## Content ingest rebind, 2026-10-28

Reviewed source and sync: `f387c0ab25a2bbe345cb985807fc5066a1c3a114`.
The full synchronized rerun exits 0. All 10 instances pass and
all 23 mutants are caught. Bounds and properties remain unchanged.
[The source review](source-review-f387c0a.md) maps each changed dependency.
Raw logs, input hashes and per-mutant states are retained under
`receipts/f387c0a-rebind/`. State counts are separate projections; do not add them.

| Instance | Distinct states | Depth |
| --- | ---: | ---: |
| `Abort.cfg` | 322 | 14 |
| `AdmissionRace.cfg` | 129,880 | 21 |
| `Cache.cfg` | 3,446,982 | 24 |
| `Cursor.cfg` | 5,576 | 16 |
| `Lifecycle.cfg` | 4,467,026 | 26 |
| `MC.cfg` | 4,467,026 | 26 |
| `Off.cfg` | 11,000 | 16 |
| `PolicyStorage.cfg` | 891,898 | 20 |
| `Shutdown.cfg` | 5,576 | 16 |
| `Switch.cfg` | 17,014 | 16 |

## Checker isolation, 2026-10-28

Each TLC invocation uses a fresh `java.io.tmpdir` below `.run/`.
TLC extracts standard modules there and deletes them when its JVM exits.
A shared temporary directory caused parser failures in concurrent baseline
runs, including missing `FiniteSets.tla` and a parser NullPointerException.
The transfer and removal-fence baselines retain those exit-150 parser errors
in their own `receipts/f387c0a-rebind/baseline/` directories. Those errors do
not count as caught mutants. The isolation changes no property or bound.

The protocol binding at `c3cc007` remains in place. The content ingest
rebind above adds the tool-catalog review and its imported dependency.

## Layer 3 fix round 5, 2026-10-29

Reviewed product: `5e4d75332e38ee997addc4af10db506e140d68a8`.
[Fix round 4](source-review-c0cc24a.md) retains two source counterexamples.
[Fix round 5](source-review-ac86c9f.md) guards the actual autocommit COMMIT
and restores confirmed write settlement before every terminal event.
Both failing projections now pass. The unchanged baseline passes 15/31 and
exits 2 for drift. The complete pre-sync check passes 16/33 and exits 2. A
later cancellation-capture refinement changes only StopDrain; its source and
both mutants pass again. Every other checked input stays byte-identical.
The full synchronized rerun exits 0 at `5e4d753`: all 16 source instances
pass and all 33 mutants are caught. Exact final model, configuration, checker
and binding inputs match root. The owning lock and scratch are removed.

`StopAnswers` checks the source-bound six-second reply and rejects an
unconfirmed successful terminal. Its two mutants break the deadline and
terminal-safety conjuncts separately. The refined source checks 48 states,
depth 8; the mutants fail at depths 3 and 4, with 11 and 14 states.
The full checker now requires 16 source instances and 33 mutants.
The new Stop projection has one known owned run, one tracked write and one
Stop request.
All 60 original runtime/fence configurations and four modules remain
byte-identical. Every old property, mutant and bound remains.

A cap bounds a reply, never terminal emission, settlement or registry removal.
Eventual tracked-write settlement is the storage assumption of ADR 0016.
The Stop projection records that assumption with weak fairness; reply expiry
does not depend on write settlement. Its clock has only zero and the bound
6,000 ms. Native timer delivery and storage behavior are not proved here.
The tool statement default stays 30,000 ms, read directly from source.
No terminal drain-cap constant remains. Full receipts and exact inputs:
`receipts/c0cc24a-rebind-2/`.

### Final source results

| Instance | Distinct states | Depth | Temporal branches |
| --- | ---: | ---: | ---: |
| `Abort.cfg` | 322 | 14 | 0 |
| `AdmissionRace.cfg` | 129,880 | 21 | 0 |
| `AutocommitTerminal.cfg` | 684 | 13 | 2 |
| `AutocommitWrites.cfg` | 684 | 13 | 2 |
| `Cache.cfg` | 3,446,982 | 24 | 0 |
| `Cursor.cfg` | 5,576 | 16 | 0 |
| `Lifecycle.cfg` | 4,467,026 | 26 | 3 |
| `MC.cfg` | 4,467,026 | 26 | 3 |
| `Off.cfg` | 11,000 | 16 | 0 |
| `PolicyStorage.cfg` | 891,898 | 20 | 0 |
| `RoomToolWrites.cfg` | 845 | 14 | 2 |
| `Shutdown.cfg` | 5,576 | 16 | 0 |
| `StopAnswers.cfg` | 48 | 8 | 1 |
| `Switch.cfg` | 17,014 | 16 | 0 |
| `ToolWriteResponses.cfg` | 684 | 13 | 2 |
| `ToolWrites.cfg` | 684 | 13 | 2 |

The final two-worker mutant searches catch `stop-misses-deadline` at 16
states and `unconfirmed-run-completes` at 19 states; both report search depth
4. Their one-worker focused traces above remain. Search counts can vary
with worker order. Every raw expected violation is retained in the receipts.

## Historical Layer 3 final source review, 2026-10-29

Reviewed source and sync: `b5b144f71e6c8d395b883e53f7dab4c2710030b3`.
[The source review](source-review-5773fa5.md) covers staged room edits,
read-only query classification and the U11 prompt change.
The complete pre-sync gate passes 15 instances and catches all 31 mutants.
It exits 2 for the old marker. After source review and that pass, the marker
advances for the full synchronized rerun. That rerun exits 0: all 15 source
instances pass, all 31 mutants are caught, and the source is in sync.

The three write properties keep their wording. A COMMIT starts before abort;
a started COMMIT settles before terminal. Off and removal answer success
only after affected COMMITs settle. Deadlines answer failure within the
existing expiry model. One run and one write remain the new projection bound.

Room tools now commit a private snapshot before publishing it. An aborted
edit cannot remain in the live room for a later shared save. The new
`room-publish-before-commit` mutant joins the seven earlier write mutants.
The original 23 mutants remain mandatory. Every original property and bound
remains. Across runtime and fence, all 47 original configurations and three modules
are byte-identical.

Excluded SELECTs run READ ONLY; they add no durable application-row write.
Every other direct query stays tracked. NOTIFY delivery is outside this
projection. This is source and finite-model evidence, not runtime acceptance.


## Historical Layer 3 fix round 1 review, 2026-10-29

Source `506e38f` fixes the explicit and autocommit paths. The projection
now separates abort from drain and removal from terminal emission.
A new removal-terminal mutant checks `discardRun`'s separate await.
All 23 earlier mutants remain, for 30 mandatory mutants after the room-owner fault is retained. No earlier bound
or property changes. The new [source review](source-review-506e38f.md)
checks the shared live-room save owner as another explicit tool-write path.
`RoomToolWrites.cfg` fails `NoWriteStartsAfterAbort`: 25 states, depth 4,
TLC exit 12. The full checker exits 1. The explicit tool request can be
consumed outside `RunWrites` by the room owner's existing save loop.
`room-save-outside-run` retains that fault as a mandatory mutant.
The coordinator routed this source failure to fix round 2.
No new runtime sync is recorded before every source instance passes.

## Historical Bedrock layer 3 write lifecycle, 2026-10-28

**Source failure at `a74d65d`: runtime sync remains `c3cc007`.**
The new `ToolWrites.tla` projection checks one Agent run and one content
transaction. It retains the two earlier modules and every original bound,
property, source instance and mutant. The checker requires all four new source
instances and all 28 mutants. Five new mutants cover both transaction kinds and shutdown success.

| Property | Contract | New mutant |
| --- | --- | --- |
| `NoWriteStartsAfterAbort` | No COMMIT starts after abort, Off, runtime switch, removal or terminal. | `write-start-after-abort` |
| `NoWriteCommitsAfterTerminal` | A started COMMIT finishes before the terminal event. | `terminal-before-write-commit` |
| `ShutdownSuccessWaitsForWrites` | Off and removal answer success only after affected COMMITs settle. | `off-success-before-write-drain` |

`autocommit-start-after-abort` checks the same start property for direct
queries. `autocommit-without-drain` checks their terminal property. Direct
index updates and fire-and-forget audit inserts use implicit transactions.
They need a start guard and tracking through both normal return and abort.

The operator confirms that COMMIT completion may follow abort. Its start
must precede abort, and completion must precede terminal. Existing response
bounds remain six seconds for Off and ten seconds for removal. Expiry events
return failure; weak fairness applies to expiry, not database completion.

The retained initial projection fails terminal ordering at depth 6 and
response ordering at depth 8. The expanded projection includes autocommit:

| Source instance | Failed invariant | Distinct states | Depth |
| --- | --- | ---: | ---: |
| `ToolWrites.cfg` | `NoWriteCommitsAfterTerminal` | 98 | 6 |
| `AutocommitWrites.cfg` | `NoWriteStartsAfterAbort` | 24 | 4 |
| `AutocommitTerminal.cfg` | `NoWriteCommitsAfterTerminal` | 109 | 6 |
| `ToolWriteResponses.cfg` | `ShutdownSuccessWaitsForWrites` | 238 | 8 |

Every source projection exits 12. Separate instances isolate later failures
without removing any invariant from the two primary instances.
The full checker exits 1 on the first source failure and stops. It does not
run the ten original source instances or advance source sync. The first
mutation-only run catches 26 mutants; the expanded run catches all 28. The
five new mutants pass focused rechecks against the final projection.
Raw logs and reproduction commands are in `receipts/bedrock-l3-rebind/`.

Each TLC invocation uses a fresh `java.io.tmpdir` below `.run/`.
TLC deletes extracted standard modules when its JVM exits. Private directories
keep concurrent JVMs from deleting one another's modules.

Reviewed source: `c3cc007c5326f0440bb793a602a37da8eb369098`.
All ten source instances pass. All 23 mandatory mutants are caught.
The complete pre-sync gate exits 2 only for the old source marker.
Sync then advances to `c3cc007`. The synchronized full rerun passes.
The full gate exits 0, including source sync.
No product code or E2E tests change in this verification task.

Run `bash tla/assistant-runtime/check.sh` from the repository root.
Exit 0 requires all 15 source instances, all 31 mutants, and source sync.
The checker stops at the first source failure. Mutation-only checking uses
`bash tla/assistant-runtime/check.sh mutants`.

## Provider quiescence and terminal settlement

The [round 6 source review](source-review-c3cc007.md) maps round 6 and fix
`e169d87` to both models. The [previous review](source-review-51d1b17.md)
retains the historical terminal-storage counterexample.

A run becomes quiescent at `endSteps`, after its adapter returns and its
tracked tool COMMITs settle. The new write projection checks that drain.
The original runtime projections start terminal storage after that boundary.
Admission captures quiesced promises. Registration compares the exact admitted
revision and scans the fresh unquiesced registry without yielding.
A held terminal save alone cannot close admission or registration.

The two-run `Outside` set and admission promises now use provider quiescence.
`NoAdmissionBeforeDrain`, `NoStaleRegistration`, `NoUndrainedRegistration`,
`NoNewProviderBeforeDrain`, and `NoOverlappingProviders` remain configured.
Their drain boundary matches the source's quiesced promise. No new provider
can start before the other adapter returns. Policy publication still aborts
every unsettled other-runtime run, including one in terminal storage.

`QuiescentAdmissionEnabled` checks that the successful drain continuation stays
enabled after the captured adapters return. It needs neither fairness nor a
successful terminal save. Unsupported Bedrock modes are refused before waiting
by source inspection at `admission.ts:31-34`; request modes are not modeled.

## Confirmed terminal storage

The main model retains separate status, quiescence, done, terminal events,
registry membership, and confirmed persistence. A timed-out save emits one
error event, settles once, and removes the registry entry. Captured shutdown
references and queued callbacks can outlive that removal.

At `51d1b17`, a non-timeout terminal rejection settles without marking storage
failure. A captured shutdown waiter can then return success without a stored
terminal row. The model retains the actual persistence outcome separately
from the source flag and catches this schedule at depth 9.

Product fix `e169d87` marks every failed terminal error save and checks that
its UPDATE confirms one affected row. `TerminalSaveRejected` remains enabled
with that revised outcome. `TerminalUpdateMissed` separately models a resolved
UPDATE that matched no row. Both abandon storage and prevent success for a
captured shutdown waiter. No counterexample action is removed.

New checks cover timeout settlement, registry eviction, later steps, later
progress callbacks, and shutdown success after failed storage. The callback
monitor covers text, tool, thinking, and activity. Required terminal error
emission is not a progress callback.

## Historical source results at b5b144f

The complete pre-sync run passes all 15 instances below and catches 31 mutants.
It exits 2 only for the stale source marker. The final rerun exits 0,
including source sync. Both runs match every source count, depth and temporal
branch count. Exact model and checker input hashes also match.

| Source instance | Distinct states | Depth | Temporal branches |
| --- | ---: | ---: | ---: |
| `RoomToolWrites.cfg` | 845 | 14 | 2 |
| `ToolWrites.cfg` | 684 | 13 | 2 |
| `AutocommitWrites.cfg` | 684 | 13 | 2 |
| `AutocommitTerminal.cfg` | 684 | 13 | 2 |
| `ToolWriteResponses.cfg` | 684 | 13 | 2 |
| `Switch.cfg` | 17,014 | 16 | 0 |
| `AdmissionRace.cfg` | 129,880 | 21 | 0 |
| `Cursor.cfg` | 5,576 | 16 | 0 |
| `PolicyStorage.cfg` | 891,898 | 20 | 0 |
| `Abort.cfg` | 322 | 14 | 0 |
| `Off.cfg` | 11,000 | 16 | 0 |
| `Shutdown.cfg` | 5,576 | 16 | 0 |
| `Cache.cfg` | 3,446,982 | 24 | 0 |
| `MC.cfg` | 4,467,026 | 26 | 3 |
| `Lifecycle.cfg` | 4,467,026 | 26 | 3 |

Every source instance exits 0 with its pass line and an empty queue.
Counts overlap across projections; do not add them. MC and Lifecycle each
complete all three temporal branches. The five write instances each complete
two response branches. Raw logs retain fingerprint collision estimates.

[The receipt index](receipts/5773fa5-rebind/README.md) records commands, hashes,
bounds, results and cleanup. Both full runs use three workers.

## Historical mutants at b5b144f

| Mutant | Expected failure |
| --- | --- |
| `cursor-send-before-check` | `NoStepAfterOffOrAbort` |
| `tool-call-before-check` | `NoStepAfterOffOrAbort` |
| `old-abort-order` | `NoStepAfterOffOrAbort` |
| `provider-switch` | `NoProviderOrModelSwitch` |
| `duplicate-terminal` | `AtMostOneTerminalEvent` |
| `missing-terminal` | `EveryAdmittedRunTerminates` |
| `unanswered-shutdown` | `ShutdownAnswers` |
| `cache-revision-regression` | `PolicyCacheDoesNotRegress` |
| `shutdown-before-terminal` | `ShutdownWaitsForTerminal` |
| `missing-terminal-abort` | `NoStepAfterOffOrAbort` |
| `admission-before-drain` | `NoAdmissionBeforeDrain` |
| `cursor-operation-without-check` | `NoCursorOperationOutsidePolicy` |
| `progress-after-close` | `NoProgressAfterClose` |
| `registration-stale-revision` | `NoStaleRegistration` |
| `registration-without-drain` | `NoUndrainedRegistration` |
| `admission-waits-for-settlement` | `QuiescentAdmissionEnabled` |
| `timeout-does-not-settle` | `TimeoutSettlesOnce` |
| `timeout-keeps-registry` | `TimeoutEvictsRun` |
| `timeout-revives-signal` | `NoStepAfterTerminalTimeout` |
| `timeout-publishes-progress` | `NoPublishAfterTerminalTimeout` |
| `shutdown-accepts-storage-failure` | `ShutdownRejectsFailedStorage` |
| `terminal-rejection-without-failure` | `ShutdownRejectsFailedStorage` |
| `terminal-update-without-match` | `ShutdownRejectsFailedStorage` |
| `write-start-after-abort` | `NoWriteStartsAfterAbort` |
| `autocommit-start-after-abort` | `NoWriteStartsAfterAbort` |
| `autocommit-without-drain` | `NoWriteCommitsAfterTerminal` |
| `terminal-before-write-commit` | `NoWriteCommitsAfterTerminal` |
| `removal-terminal-before-write-commit` | `NoWriteCommitsAfterTerminal` |
| `off-success-before-write-drain` | `ShutdownSuccessWaitsForWrites` |
| `room-save-outside-run` | `NoWriteStartsAfterAbort` |
| `room-publish-before-commit` | `NoWriteStartsAfterAbort` |

Each new mutant changes one binding. Missing inputs, crashes, parser errors,
and timeouts cannot count as caught. Invariant violations require TLC exit 12;
temporal violations require exit 13. The original admission mutant keeps the
coordinator-approved `NoAdmissionBeforeDrain` expectation from round 5.


All 15 former expected errors remain unchanged. The six round-6 mutants and
two confirmed-storage mutants are mandatory. Their source predicates now pass
before mutation; the earlier storage-mutant baseline limitation is historical.

## Bounds and assumptions

Existing bounds remain unchanged. The main model permits one run, two policy
writes, two cold reads, and three outbound starts. Cursor has one app-level
send and separate queued tool callbacks. Policies include Off, Cursor, and
two abstract Bedrock models. The second abstract model is not a product option.

The two-run projection permits two runs, two policy adoptions, one provider
start per run, and one operation each for catalog and key verification.
`Switch.cfg` starts with run 1 executing. `AdmissionRace.cfg` starts before
either registration. Both initial providers remain permitted. Cancellation
and terminal IO may stay held. This safety projection has no fairness.
It does not combine every main-model cache/storage schedule with two runs.

Statement storage may complete or expire. The main model's weak fairness now
covers that alternative at each storage phase. A lock-blocked statement need
not succeed. Timeout rejection delivery and rollback must still complete.
Pool checkout, BEGIN, the owner lookup before the timeout, and outer
transactions retain eventual-completion assumptions. The source installs no
application checkout deadline. This is not a proof against every storage hang.

The terminal timeout is 5,000 ms per statement, not per complete terminal
function. Ask, Agent, idle, and shutdown defaults remain 300,000, 1,800,000,
600,000, and 6,000 ms. `bind-constants.py` reads all five source defaults.
Environment overrides are outside this default binding. Expiry actions prove
order, not elapsed time. Subscriber callbacks are assumed not to throw.

Multiple processes, user removal, restart recovery, process shutdown,
authorization, replay, SDK internals, remote cancellation, and billing remain
outside these models. Removal has its own fence model. These results do not
establish live-service or SDK acceptance.

## Resources and cleanup

The pinned tools release remains 1.7.4, containing TLC 2.19. The heap is 3 GiB.
The default is one worker. After checking `local-procs load`, set
`ASSISTANT_TLC_WORKERS` to an allowed count of 1–4. Higher counts are rejected
before TLC starts. `.run.lock` prevents overlapping checker invocations.

The synchronized rerun command is:

```sh
ASSISTANT_TLC_WORKERS=3 bash tla/assistant-runtime/check.sh
```

All checkers exit before cleanup. Final input hashes match their receipts,
and `.run/` and `.run.lock` are absent. The existing task worktree and branch
`feat/assistant-bedrock-tools` remain;
this agent creates no worktree or agent pane.

## Historical evidence

The [source failure at 51d1b17](receipts/51d1b17/README.md) retains the complete
nine-state trace, its exit 1, and 21 expected mutation failures. It also records
an incomplete initial abstraction and overlapping checker invocations that
produce tool errors. Those exploratory receipts provide no certification.
The checker now claims an atomic lock before any input copy.

The prior synchronized pass remains under [7f4e0e8](receipts/7f4e0e8/README.md).
The saved ABA counterexample remains under [f654d68](receipts/f654d68/README.md).
The [original counterexample](counterexample.txt) remains unchanged.
