# Source review at 7f4e0e8

Reviewed source: `7f4e0e80ac6f4b6fdefbd9ed34b1bbde1b3bba51`.
Product fix: `4db2f6c`. This task changes no product code or E2E tests.
The prior review at `f654d68` found the two-run admission counterexample.

## Registration boundary

`runs.ts:174-177` inserts the run and checks two conditions without yielding:

- The cached policy revision equals the admitted selection's revision.
- No registered run of another runtime remains unsettled.

`hasUnsettledRunOutside` reads `settled`, not terminal status, at
`runs.ts:416-419`. The inserted run cannot reject itself because its runtime
matches the scan's argument. A failed check aborts before `prepareRun`
returns. `startRun` starts execution later at `runs.ts:100`.

All provider starts still use the same abort guard. `runtimeErrors.ts:36-37`
checks the signal and calls the work without yielding. Cursor uses it at
`cursorRuntime.ts:178-188`; Bedrock uses it at `bedrock/turn.ts:79`.
No registration failure can reach one of those starts with an open signal.
A later runtime change still aborts the registered run synchronously at
`runs.ts:413`. Changing policy after registration cannot revive that signal.

The saved ABA trace fails at its state 12. Cursor is selected again, but
request A carries the revision from before both policy changes. Registration
aborts it. Independently, the fresh registry scan sees B's unresolved done
promise and also requires rejection. Holding B's cancellation or terminal
save does not change either result.

## Model changes

The two-run model now retains each admission's revision. Its `changes`
counter is the relative adopted policy revision. Every `Publish` advances
that revision, including same-runtime saves. `Register` uses the admitted
revision and the fresh `Outside` set in the same action as insertion.
`RegistrationChecksRevision` and `RegistrationChecksDrain` are both `TRUE`.
The old runtime-name comparison exists only as the revision mutant's fault.

`AssistantRuntime.tla` also retains the selected revision. `ReadAdmission`
captures `cache.revision`; `Register` compares it with the current cached
revision. Its one-run bound has no other run to scan. The two-run projection
checks that scan separately. Stored revisions and delayed cache adoption
remain distinct in the main model.

`NoStaleRegistration` rejects accepted registrations under an older revision.
`NoUndrainedRegistration` rejects accepted registrations while another runtime
is unsettled. Both observe the result at registration, before provider IO.
The original `NoOverlappingProviders` and `NoNewProviderBeforeDrain` predicates
remain unchanged. No existing state bound is reduced.

## Mutation update approved by the coordinator

The registration guard can prevent provider overlap even when the admission
wait is removed. The old `admission-before-drain` mutant therefore no longer
necessarily violates its former provider-step predicate. Keeping that former
expectation would classify a masked mutation as a source or tool failure.

The coordinator explicitly approves the following change in this turn:
keep the mutant and add the wait-boundary property it must fail.
The mutant still changes only `AdmissionWaitsForDrain` from `TRUE` to `FALSE`.
Its expected error moves from `NoNewProviderBeforeDrain` to
`NoAdmissionBeforeDrain`. That invariant observes an unresolved promise in
the admission's captured drain set when the wait succeeds. It does not
require a fresh snapshot after an await. The provider-overlap invariant and
all bounds are unchanged.

Two additional mandatory mutants check the new source guards:

| Mutant | Single fault | Expected invariant |
| --- | --- | --- |
| `registration-stale-revision` | Replace exact revision matching with the former runtime-name comparison. | `NoStaleRegistration` |
| `registration-without-drain` | Omit the fresh registry scan. | `NoUndrainedRegistration` |

The second mutant can accept a current-revision run while a stale, aborted
run of another runtime still has pending terminal IO. No prior provider call
is needed for this registration contract. `NoOverlappingProviders` retains
its separate requirement that the other run has actually started a call.

The failure list precedes these model changes. All former mutants remain
mandatory. Only the explicitly approved expected error changes.

## Other bindings and scope

All covered product changes from `f654d68` to `7f4e0e8` are read. Only
`runs.ts` changes the modeled product order. Its focused test changes are
read as context, not used as proof. The remaining commits bind the separate
user-removal model and report the implementation's checks. No product test
is run in this task.

Earlier terminal-abort, Cursor-operation, progress, policy-cache, and shutdown
bindings remain as reviewed. Their line numbers after registration move by
one; the shutdown helper moves by six. The timer binder still reads
`RUNTIME_SHUTDOWN_MS`, now at `runs.ts:422`. Its value remains 6,000 ms.
Ask, Agent, and idle defaults remain 300,000, 1,800,000, and 600,000 ms.

The main bound remains one run, two policy writes, two cold reads, and three
outbound starts. The new projection keeps two runs, two adopted policy
changes, one start per run, and one operation each for catalog and key check.
Both initial providers remain permitted. The main model checks temporal
completion; the two-run projection checks safety with held cancellation and
terminal IO. Neither supplies live SDK or cloud acceptance evidence.

## Results

All ten source instances pass and all 15 mandatory mutants are caught.
`MC.cfg` and `Lifecycle.cfg` each complete 4,053,938 distinct states at depth
26, including all three temporal branches. The two-run admission instance
passes 81,960 distinct states at depth 21. No property or bound is weakened.

That first full gate exits 2 because the sync marker still points to `34d9499`.
After that complete pass and source review, sync advances to `7f4e0e8`.
Synchronized rerun: PASS. The full gate exits 0, including source sync.
The receipts retain both gate outputs and raw TLC logs.
