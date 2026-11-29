---
name: verify-assistant-runtime
description: Model-check assistant admission, provider quiescence, terminal storage, shutdown order, tool COMMITs, and run-grant revocation.
---

# Verify assistant runtime

## Agent runtime rebind, 2026-11-03

Initial reviewed source: `3a54715e50594aed57495c10c3a4b989df181251`.
First product fix: `e0865016d3da19885531c9f4ba65db895aa5edc5`.
Final reviewed source and sync: `c19eac7b80ae60e75fa91cd647c15106d2a362a9`.
`source-review-agent-runtime.md` reviews every covered change since
`6b410ecf`, the feature server diff from `ece3e8e7`, and the parent's grant
revocation fix. Receipts: `tla/assistant-runtime/receipts/agent-runtime-rebind/`.

The unchanged baseline passes 16 instances and catches all 33 mutants,
then exits 2 for covered-source drift only. The first grant projection finds
two retained-handle counterexamples at depth 6, TLC exit 12: tool invocation
after user disable (101 states) and after grant closure (103 states).
The original model/configuration and traces remain in the receipts. The
modeler makes no product or E2E edits. The parent supplies the product fix.
A caller audit then finds inactive conversion bypassing the revoking cleanup.
The existing missing-hook mutant trace instantiates that source path (depth
7, TLC exit 12). The parent fixes it in `c19eac7b`; sync does not accept the
intermediate `e0865016`. Source coverage includes `authorization/syncUsers.ts`.

The parent confirms the existing Layer 3 rule: COMMIT completion may follow
abort, but must precede terminal. Disable commit and the after-COMMIT
revocation hook are separate steps. No new tool call starts after that hook,
grant closure, Stop, or terminal. Calls in the interval between disable's
database commit and hook entry are outside this guarantee. The hook observer
is independent of the product's revoked flag, so removing the revocation
call still violates the property.

`RunGrant.tla` adds one grant/run/user, two retained request slots and the
source-bound 64-call budget. All four fixed grant instances pass. Six new
mandatory mutants check retained handles, user revocation, the 65th call,
Stop's two invocation guards, COMMIT-start guards and terminal drain.
The fixed mutation-only gate catches all 39 mutants with the exact named
violation and TLC exit 12 or 13. All 53 original model/configuration inputs
and every old bound, property and mutant expectation stay unchanged.

The four new source configurations are `GrantRevocation.cfg`,
`GrantDisabled.cfg`, `GrantEnded.cfg`, and `GrantSafety.cfg`. For diagnostics,
run `bash tla/assistant-runtime/check.sh instance GrantDisabled.cfg`.
This uses the same lock, heap and source constants. A single-instance pass
does not check source sync or the complete gate. The default gate still
requires all 20 source instances, all 39 mandatory mutants, and source sync.

`ToolCallLimit` is read from `agentConfig.ts:13`, not copied from prose.
Source-reviewed fixed bindings are `CallChecksRevocation = TRUE`
(`grantedRuns.ts:89-99`), `HookRevokesUser = TRUE` (`accounts.ts:23-25`,
`grantedRuns.ts:59-64`), and `EnforceToolLimit = TRUE`. The existing handle
abort guard, COMMIT guard and terminal drain remain TRUE. The new outer
invocation guard masks the old single-guard Stop mutant; its revised form
removes both guards. A separate mutant removes only the new guard and must
fail on a retained handle after grant closure.

The parent commits the product fix before sync advances. The complete
synchronized rerun, `ASSISTANT_TLC_WORKERS=4 bash tla/assistant-runtime/check.sh`,
exits 0: all 20 instances pass, all 39 mandatory mutants are caught, and source
sync matches `c19eac7b`. All 66 executable inputs and bound copies match root.
All 16 original source state counts, depths and temporal branch counts match
the baseline. `receipts/agent-runtime-rebind/REPORT.md` records every command
and exit. Source-order model
checking is not native runtime acceptance or capability-budget certification.

## Page index consistency source review

Reviewed source: `4d850ccb6473c76f1b145aa7c5aa8167bd666a2a` (branch
`index-consistency`, ADR 0025 phase 2).
`tla/assistant-runtime/source-review-index-consistency.md` reviews the 13
covered files that change from `21c2431`. No `server/assistant/` file
changes. The page index after a tool save commits through `commitRunWrite`
(`indexV2/indexRun.ts`), so it is one more guarded, tracked COMMIT of the same
call. The pool now times out a checkout after 5 s. No model, property,
mutant, bound or binding constant changes. Coverage drops the deleted
`content/indexStamps.ts` and adds `indexV2/indexRun.ts` and
`content/docBodySave.ts`. Baseline: 16 instances pass, 33 mutants are
caught, exit 2 for drift only. Receipts:
`tla/assistant-runtime/receipts/index-consistency-rebind/`.

## Release merge source review

Reviewed source: `0386796cbe8addbe667996fd99f0d087bbbc29c9`.
`tla/release-0386796-source-review.md` maps the MCP-only exclusion,
shared queue and guarded COMMIT, staging cleanup, and moved text writer
to the existing actions. Coverage follows `content/newTextPages.ts`.
The unchanged baseline passes all 16 instances and catches all 33 mutants,
then exits 2 for covered source drift. No model, property, mutant or bound
changes. The final run uses the supported two-worker override,
`ASSISTANT_TLC_WORKERS=2 bash tla/assistant-runtime/check.sh`. The release
receipts record the full synchronized rerun.

Run `bash tla/assistant-runtime/check.sh` from the repository root.
Mutation-only checking uses `bash tla/assistant-runtime/check.sh mutants`.
Check `local-procs load` first. The digest-pinned tools release is 1.7.4,
containing TLC 2.19. The checker defaults to one worker and uses a 3 GiB heap.
`ASSISTANT_TLC_WORKERS` selects 1–4 workers only within the CPU load budget.
Do not exceed four TLC workers. `.run.lock` permits one invocation at a time.

Exit 0 requires 20 source instances, all 39 mandatory mutants, and source sync.
The gate stops at the first source failure. Mutation mode runs every mutant.
Exit 1 means a property, missing input, concurrent checker, or tool failure.
Exit 2 means a stale or pending binding. Only the exact expected violation
with TLC exit 12 or 13 counts as caught. Crashes and parser errors cannot count.

## Merge with main at `21c2431`

`tla/assistant-runtime/source-review-tasks.md`, section "Merge with main at `21c2431`",
reviews the drift from `0386796` to `21c2431`: the tasks branch and the merge
resolutions (migration `062_task_assigned_notifications.sql`, main's
tree-aware `indexPageMeta`, imports, `runAsSaver` in `mcpRoutes.ts`). No
model, property, bound or mutant changes. Baseline at `21c2431`: every
instance passes and every mutant is caught; exit 2 for drift only.
Receipts: `tla/assistant-runtime/receipts/tasks-rebind/`.

## Tasks branch source review

Reviewed source and sync: `aec7102863651d8d292df3c3301fbbbded052738`.
`source-review-tasks.md` maps the covered changes from `5e4d753`: task
notices inside the existing guarded page transaction, extractions, and the
flush reindex outside tool scope. No action, constant, property, bound or
mutant changes. Receipts: `tla/assistant-runtime/receipts/tasks-rebind/`.

## Fix round 2 source review

Reviewed product: `6a1d61a189e0a6d78502035b129530ef319a7201`.
`source-review-cf0b5c0.md` records no covered source changes in the four fixes or J05.
The existing `f387c0a` sync stays valid. Every model input remains unchanged.
The full unchanged checker exits 0: all ten instances pass and all 23 mutants
are caught. The old source binding remains valid; no second run is needed. Receipts: `tla/assistant-runtime/receipts/cf0b5c0-rebind-2/`.

## Layer 3 fix round 5

Reviewed product: `5e4d75332e38ee997addc4af10db506e140d68a8`.
`source-review-c0cc24a.md` retains the abort and drain-cap counterexamples.
`source-review-ac86c9f.md` maps their fixes and the new Stop projection.
`StopAnswers` checks a reply by the six-second expiry and rejects a successful
terminal with an unconfirmed write. Two required mutants break its independent
safety conjuncts. TLC reports their named invariant failures with exit 12.
Every old configuration, module, property, mutant and bound stays unchanged.
The new statement default is read from source; no terminal drain cap exists.
Eventual write settlement is an explicit storage assumption in ADR 0016.
A reply deadline never emits terminal, settles or evicts a pending run.
The unchanged baseline passes 15/31 and exits 2 for drift. The full pre-sync
check passes 16/33 and exits 2. A later cancellation-capture refinement changes
only StopDrain; its source and both mutants pass again (48 states, depth 8).
All other inputs remain byte-identical. Sync now advances after those complete
checks and source review. The full synchronized rerun exits 0 at `5e4d753`: all
16 instances pass and all 33 mutants are caught. Final model/configuration,
checker and binding inputs match root. The owner lock and scratch are absent.
Receipts: `tla/assistant-runtime/receipts/c0cc24a-rebind-2/`.

## Historical Layer 3 final source review, 2026-10-29

Reviewed source: `b5b144f71e6c8d395b883e53f7dab4c2710030b3`.
The head includes staged room writes, read-only query classification and U11.
`source-review-5773fa5.md` maps those source changes. The complete pre-sync
gate passes all 15 source instances and catches all 31 mandatory mutants.
It exits 2 for the old marker. After that pass and review, sync advances
for the required complete rerun. That rerun exits 0, including source sync.
All 15 source instances pass and all 31 mandatory mutants are caught.
Every source count, depth and temporal branch count matches pre-sync.
Exact model/checker hashes match. Owned scratch and the runtime lock are absent.
Receipts: `tla/assistant-runtime/receipts/5773fa5-rebind/`.

The write projection keeps one run and one write. All source bindings are
TRUE: explicit/autocommit abort guards, autocommit tracking, room scope,
publication after COMMIT, both terminal drains and Off settlement waiting.
READ ONLY SELECTs add no durable application-row write. Every other direct
query retains tracking. NOTIFY delivery is outside this projection.
The three write properties keep their wording; expiry bounds remain 6,000 ms
for Off and 10,000 ms for removal. No fairness forces a held COMMIT to finish.
The new `room-publish-before-commit` mutant joins every earlier mutant.
Across runtime and fence, all 47 original configurations and three original
modules remain byte-identical.

## Historical fix round 1 status, 2026-10-29

Source `506e38f` fixes the earlier explicit and autocommit failures.
Docs commit `2408f57` is reviewed. Runtime sync remains `c3cc007` because
`RoomToolWrites.cfg` finds another source failure. An explicit live-room tool
flush can join a room owner already running outside `RunWrites`. Its next
save consumes that request without the requesting run's scope.
`NoWriteStartsAfterAbort` fails at depth 4, with 25 states and TLC exit 12.
The full checker exits 1 and stops before the other instances or mutants.

`source-review-506e38f.md` maps the fixed paths and the remaining queue path.
`receipts/506e38f-rebind/` retains the baseline drift and new source trace.
The projection now separates abort from drain and removal from terminal.
Two new mutants check the removal await and room ownership. Every earlier
mutant, property and bound remains; 30 mutants are mandatory after this update.
No new all-mutant pass or source acceptance is claimed while the source fails.

## Historical Layer 3 status at a74d65d

Outcome: updated model, source bug. `source-review-bedrock-l3.md` maps the
Layer 3 source at `a74d65d8f099c943e90403bd5d3de75a6f1600c0`.
The runtime sync marker stays at `c3cc007`; no Layer 3 acceptance is claimed.

`ToolWrites.tla` adds COMMIT start, asynchronous completion, rollback,
normal terminal, removal terminal, Off snapshots, and bounded responses.
It checks the three operator-confirmed write properties in the README.
The source fails the terminal property at depth 6 and the response property
at depth 8. Direct autocommit queries also fail the start property at depth 4. `runs.ts:280-290` emits, settles and evicts before awaiting execution.
All 28 mutants are caught. Every old property, mutant and bound remains.

The source gate checks the new projection first and stops on its failure.
The response instance isolates the second failure; it does not replace
any property in the first instance. Expiry events preserve the six-second
Off and ten-second removal bounds without assuming database completion.
A passing personal-row fence does not prove content-write shutdown order.

## Content ingest status at f387c0a

Reviewed source and sync: `f387c0ab25a2bbe345cb985807fc5066a1c3a114`.
All ten source instances pass and all 23 mandatory mutants are caught.
The baseline exits 2 for source drift only. The synchronized full rerun
exits 0. Every source state count and depth matches between runs.
The baseline uses one worker; the rerun uses two within the recorded budget.
The main and lifecycle checks each complete all three temporal branches.

`tla/assistant-runtime/source-review-f387c0a.md` reviews the tool-catalog
change. `source-review-c3cc007.md` retains the unchanged runtime protocol
binding, including product fix `e169d87` for confirmed terminal saves.
Current receipts are under `tla/assistant-runtime/receipts/f387c0a-rebind/`.
The final input hashes match, and `.run/` and `.run.lock` are removed.

The historical source `51d1b17` fails `ShutdownRejectsFailedStorage` at depth 9.
Its non-timeout rejection resolves done without marking storage failure.
Read `source-review-51d1b17.md` and its retained trace. The rejection action
remains modeled with the revised source outcome. `TerminalUpdateMissed`
separately covers a resolved UPDATE that matched no row.
All 15 former expectations and the eight later mutants remain unchanged.

Read `tla/assistant-runtime/source-review-c3cc007.md` for round 6 bindings.
All 15 former mutant expectations remain unchanged. Eight new mutants cover
quiescence, terminal timeout, failed-save shutdown, and confirmed row updates.
Round 6 full-gate receipts are under `tla/assistant-runtime/receipts/c3cc007/`.
The complete pre-sync gate exits 2 only for the old marker.
Synchronized rerun: PASS. The full gate exits 0, including source sync.
Both passes match all source counts, depths, and temporal branch counts.
The first uses one worker; the rerun uses three after the recorded CPU check.
Final receipts and input hashes match; `.run/` and `.run.lock` are absent.

## Content ingest review

`tla/assistant-runtime/source-review-f387c0a.md` reviews the only covered
source delta, the transfer-tool exclusion in `tools.ts`. The call wrapper
still checks abort before invocation. No model, property, mutant or bound
changes. Coverage also retains the imported transfer tool-name declaration.

## Binding constants

| Constant | Value | Source |
| --- | --- | --- |
| `CursorChecksBeforeSend` | `TRUE` | `cursorRuntime.ts:178-188`, `runtimeErrors.ts:36-38`. |
| `ToolChecksBeforeCall` | `TRUE` | `tools.ts:234`, `runtimeErrors.ts:36-38`. |
| `FreezeProvider` | `TRUE` | `runtime.ts:80-83`, `bedrock/turn.ts:141`. |
| `SingleTerminalEvent`, `EmitTerminalEvent` | `TRUE` | `runTerminal.ts:37-124`, with non-throwing subscribers. |
| `AnswerShutdown` | `TRUE` | `runDrain.ts:23-30,47-49`. |
| `CacheChecksRevision` | `TRUE` | `runtimePolicy.ts:40-44`. |
| `ColdReadsNotify` | `TRUE` | `runtimePolicy.ts:43,57`. |
| `AbortUnsettled` | `TRUE` | `runDrain.ts:10-12`. |
| `ShutdownTracksUnsettled` | `TRUE` | `runDrain.ts:48`. |
| `EndStepsBeforeTerminal` | `TRUE` | `runs.ts:262-270`, `runTerminal.ts:21-25`. |
| `AdmissionWaitsForDrain` | `TRUE` | `admission.ts:34`, `runDrain.ts:38-39`, quiesced promises. |
| `AdmissionNeedsSettlement` | `FALSE` | That admission wait excludes terminal saves. |
| `CursorOperationsCheckPolicy` | `TRUE` | `cursorRuntime.ts:88-97`, `runtimePolicy.ts:74-76`. |
| `ProgressChecksOpen` | `TRUE` | `runtime.ts:65-77,89-91`. |
| `RegistrationChecksRevision` | `TRUE` | `runs.ts:183-186`, exact admitted revision without yielding. |
| `RegistrationChecksDrain` | `TRUE` | `runs.ts:186`, `runDrain.ts:15-17`, fresh unquiesced registry. |
| `TimeoutSettles` | `TRUE` | `runTerminal.ts:43,127-132`. |
| `TimeoutEvicts` | `TRUE` | `runTerminal.ts:44`. |
| `TimeoutKeepsAbort` | `TRUE` | `runTerminal.ts:21-25,37-44`, no signal revival. |
| `ShutdownChecksStorage` | `TRUE` | `runDrain.ts:49` checks the source failure flag. |
| `RejectionMarksStorageFailure` | `TRUE` | `runTerminal.ts:114-116` abandons every rejected error save. |
| `RequireTerminalRowMatch` | `TRUE` | `runStore.ts:86-92,107-114`, `runTerminal.ts:68-70,94-96,118-120`. |

`bind-constants.py` reads Ask, Agent, and idle from `runtime.ts`, shutdown
from `runDrain.ts:21`, and terminal statement timeout from `runStore.ts:62-63`.
Defaults are 300000, 1800000, 600000, 6000, and 5000 ms. Overrides are outside
this default binding. Expiry actions establish order, not elapsed time.

## Source actions

| Model action | Source order |
| --- | --- |
| `ReadAdmission` | `admission.ts:30` retains the policy and revision. Unsupported Bedrock modes are rejected at `:31-33` before waiting. |
| `DrainSnapshot(i)` | `runDrain.ts:39` captures unquiesced other-runtime runs. |
| `DrainSuccess(i)`, `DrainTimeout(i)` | `runDrain.ts:23-30,39` awaits their quiesced promises or expiry. |
| `Register` | `runs.ts:183-186` inserts and checks revision and fresh provider work synchronously. |
| `ProviderStep(i)`, model/tool steps | `cursorRuntime.ts:178-188`, `bedrock/turn.ts:79`, and the shared abort guard. |
| `Publish` | `runtimePolicy.ts:40-44`, `runDrain.ts:10-12` adopt and abort unsettled other-runtime runs synchronously. |
| `Return(i)`, main terminal entries | `runs.ts:262-270`, `runTerminal.ts:21-25` abort and resolve quiescence before storage. |
| `TerminalSaved`, `Settle(i)` | `runTerminal.ts:47-124,127-132` emits and resolves done after storage. |
| `TerminalSaveRejected` | `runTerminal.ts:114-116` abandons every rejected terminal error save. |
| `TerminalUpdateMissed` | `runTerminal.ts:68-70,94-96,118-120` abandons every unmatched terminal UPDATE. |
| `TerminalWriteTimeout` | `runTerminal.ts:37-44` emits error, settles, and removes the registry entry. |
| `ShutdownSnapshot`, `ShutdownSuccess` | `runDrain.ts:47-49` retains run references and checks done and the failure flag. |
| `ReadOperation`, `CursorCall` | Earlier SDK/key IO precedes the synchronous policy assertion and call. |
| `Callback` | `runtime.ts:67-77` guards text, tool, thinking, and activity effects. |

`persisted` is an independent monitor, not an extra product field. It keeps
the confirmed write outcome separate from the source failure flag.
Queued callbacks and captured shutdown references can outlive registry removal.

## Mutation contract

All 15 former mutants remain mandatory, with their expected errors unchanged.
The coordinator-approved round-5 admission expectation stays
`NoAdmissionBeforeDrain`. Provider-overlap predicates remain configured.
Eight new mutants check admission waiting on settlement, unresolved timeout
settlement, retained registry entries, revived signals, late progress, and
shutdown accepting failed storage, rejected terminal saves, and unmatched
updates. Each reverses one binding.
The README lists every mutant and expected property.

## Bounds and assumptions

The main bounds remain one run, two policy writes, two cold reads, and three
outbound starts. The second abstract Bedrock model is not a product option.
All earlier terminal-event and shutdown temporal properties remain configured.
Weak fairness now covers storage success or statement-timeout continuation
at each terminal phase. A blocked statement need not succeed.

Pool checkout, BEGIN, the earlier owner lookup, outer transactions, rejection
delivery, and rollback retain eventual-completion assumptions. Source sets a
per-statement timeout, not a five-second deadline for an entire finish.
`pool.ts` sets a 5-s checkout timeout (`connectionTimeoutMillis`); a checkout that times out rejects the save. Permanent pre-timeout IO hangs
remain outside the temporal model. Subscriber callbacks must not throw.

The two-run safety projection keeps two runs, two adopted changes, one start
per run, and one catalog and key-check operation. Both initial providers
remain permitted. No fairness forces cancellation or terminal IO completion.
`QuiescentAdmissionEnabled` checks admission without successful terminal IO.
The projections do not combine every cache/storage/two-run schedule.

Already-issued progress writes, buffered terminal flushes, SDK internals,
remote cancellation, billing, authorization, replay, process exit, and restart
recovery remain outside this proof. The write projection covers removal
terminal and response order. Personal-row fence semantics have their own model.
Unsupported-mode refusal is source review, not a modeled mode.

## Update procedure

Read every covered source diff. Change actions only to match possible source
order. Never repair a source counterexample by removing a valid action.
Keep saved counterexamples, all bounds, every property, and required mutants.
After a complete source/mutant pass and review, record sync. Rerun for exit 0.
Retain historical receipts. Remove `.run/` after no checker remains active.
No product or E2E edits belong to this skill.

Reviewed source commit: `c19eac7b80ae60e75fa91cd647c15106d2a362a9`
Sync commit: `32386683` (rebind 2026-11-17, JOS-53: Codex source audit
`tla/assistant-runtime/source-review-32386683.md`, agy second formal review
`tla/assistant-runtime/source-review-32386683-second.md` (APPROVE); coverage gains five moved or new files; dev box
TLC at `32386683`: 20 passes, 39 mutants caught. Previous sync `c19eac7b`.)

<!-- coverage:start -->
- `server/assistant/admission.ts`
- `server/assistant/routes.ts`
- `server/assistant/publicRoutes.ts`
- `server/assistant/runtimePolicy.ts`
- `server/assistant/runtimeRoutes.ts`
- `server/assistant/runtime.ts`
- `server/assistant/runtimeErrors.ts`
- `server/assistant/runs.ts`
- `server/assistant/runTerminal.ts`
- `server/assistant/runDrain.ts`
- `server/assistant/runState.ts`
- `server/assistant/runStore.ts`
- `server/assistant/store.ts`
- `server/assistant/cursorRuntime.ts`
- `server/assistant/cursorTools.ts`
- `server/assistant/tools.ts`
- `server/mcp/assetTransfer.ts`
- `server/assistant/bedrock`
- `server/db/pool.ts`
- `server/db/runWrites.ts`
- `server/authorization/store.ts`
- `server/authorization/removeUser.ts`
- `server/content/pageContent.ts`
- `server/collab.ts`
- `server/storage.ts`
- `server/content/newTextPages.ts`
- `server/audit.ts`
- `server/content/roomSaveOwner.ts`
- `server/content/debouncedWriter.ts`
- `server/content/tablePersist.ts`
- `server/content/boardPersist.ts`
- `server/content/pageOrderIcon.ts`
- `server/indexV2/indexRun.ts`
- `server/content/docBodySave.ts`
- `server/content/derivedWrites.ts`
- `server/content/roomMerge.ts`
- `server/auth/personalData.ts`
- `server/db/personalTransaction.ts`
- `shared/assistantRuntime.ts`
- `docs/adr/0016-assistant-runtime.md`
- `docs/design/assistant-bedrock.md`
- `server/assistant/settingsRoutes.ts`
- `server/assistant/sharedKeys.ts`
- `server/assistant/agentConfig.ts`
- `server/assistant/agentEvents.ts`
- `server/assistant/agentRuntime.ts`
- `server/assistant/grantedRuns.ts`
- `server/auth/runGrant.ts`
- `server/auth/identity.ts`
- `server/auth/store.ts`
- `server/auth/accounts.ts`
- `server/authorization/routes.ts`
- `server/mcpRoutes.ts`
- `docs/adr/0030-agent-runtime.md`
- `docs/design/agent-runtime.md`
- `docs/design/agent-runtime-FAILURE-LIST.md`
- `server/authorization/syncUsers.ts`
- `server/db/transactionContext.ts`
- `server/db/afterWriteCommit.ts`
- `server/content/roomWriteMode.ts`
- `server/authorization/stateLoad.ts`
- `server/content/collabUpgrade.ts` (collab socket helpers moved from collab.ts, added 2026-11-17, JOS-53)
- `server/content/copiedContent.ts` (copy writer moved from storage.ts, added 2026-11-17, JOS-53)
- `shared/tableColumns.ts` (scalar field declaration moved from collab.ts, added 2026-11-17, JOS-53)
- `server/auth/writeAdmission.ts` (credential admission before COMMIT, added 2026-11-17, JOS-53)
- `server/auth/writeCredential.ts` (credential context of a write, added 2026-11-17, JOS-53)
<!-- coverage:end -->

## Target merge source review

See `tla/source-sync-target-merge-main-2026-11-10.md` for the reviewed covered changes. The modeled steps, bounds and obligations remain unchanged. Fresh guard receipts are required at this source head.

## Full guard runtime block

The complete guard at `da4cfc66` timed out after 1140.012 seconds with one worker. Eighteen positive instances passed. MC was incomplete; Lifecycle and all 39 mutants were not reached. The sync marker retains the previous verified source. The reviewed target merge is not bound. No model, property, mutant or bound changed.
