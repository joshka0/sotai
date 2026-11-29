# Session teardown author packet

Topic: `effect-folio-tla-bindings`.
Status: author mapping and serial gate complete; independent review and binding freeze held.
Author baseline: `5718a4d287a780dd26f8597886303e7780eef98e`.
Tested source head: `1cbc787ebe7c236ad2cee22b6317dfce4dacc5b1`.
Merged main: `9ec7380a3c` (MR !157). Its product source equals `2b868f70e085d3778220103312fe884b9e7157ca` (MR !156).
Product files and package manifests match main exactly. No product edit is authored here.
The retained sync marker is `e4b087a84957f5bda50fdee53fa530562c16fdbd`.
The marker patch is prepared, not applied. Exit 2 is required while that marker is held.

## Decision and scope

The model extension follows `source-review-2026-11-09.md`: retained board work,
selected discard, ordered closure joins and guarded recovery/import completion.
No TLA module or configuration changes from the inherited author baseline.
The coordinator requires a clean cross-family review before freeze.
This lane launches no agent and does not merge its MR.

Governing records read: stage 3 design, stage 3A2 failure list, ADR 0025 native-board
boundaries, ADR 0034 viewer refusal and ADR 0049 malleable screens.
Relevant obligations include S3A2-46, 48, 51, 55, 108-112, 121-128 and 141-143.
No governing decision changes. The React release has no session-teardown model or Foldkit agent surface.

## Merge recovery and file fates

The initial resolved merge of `4bffd881` could not commit: the private-words hook
rejected inherited `web/src/app/sidebar/page/proof/runRoutes.mjs:23`.
This lane saves the complete staged and unstaged patches and nine-resolution delta first.
The nine-resolution delta is empty because all nine files select main.
The first abort refuses three unstaged verification files. Their full bytes are saved
before staging them for the successful abort. No work is discarded.

The merge of current main `4fd79301` commits as `50621d3408`.
All nine conflicts select current main; hooks pass.
MR !156 merges without conflict as `91dfdb55aa`.
The inherited non-session fates are reconciled in `f81c40decc`.
MR !157's ownership note merges as `1cbc787ebe`.
No hook is bypassed. Saved merge patches stay local and outside the MR.

The exact inherited inventory has 22 non-session paths. Their final fates are below.
The three superseded runner/binding bytes saved before abort remain available locally.
CHANGELOG and HANDOFF retain main, with a new author-status note for this verification change.

| Inherited path | Fate |
| --- | --- |
| `.claude/skills/verify-assistant-runtime/SKILL.md` | Keep unsuperseded coverage and historical blocked-run record; main sync marker wins. |
| `.claude/skills/verify-entra-sync/SKILL.md` | Main wins; today's rebind supersedes this branch. |
| `.claude/skills/verify-expected-principal-writes/SKILL.md` | Main wins; today's rebind supersedes this branch. |
| `.claude/skills/verify-mcp-transfer/SKILL.md` | Main wins; today's rebind supersedes this branch. |
| `.claude/skills/verify-page-index/SKILL.md` | Keep unsuperseded coverage and historical interrupted-run record; main sync marker wins. |
| `.claude/skills/verify-page-write-order/SKILL.md` | Keep unsuperseded historical target-review/pending record; no marker change. |
| `.claude/skills/verify-pdf-ocr/SKILL.md` | Main wins; today's rebind supersedes this branch. |
| `.claude/skills/verify-user-removal-fence/SKILL.md` | Main wins; today's rebind supersedes this branch. |
| `CHANGELOG.md` | Main wins. |
| `docs/HANDOFF.md` | Main wins. |
| `tla/assistant-runtime/check.sh` | Keep unsuperseded per-instance heap and serial GC changes. |
| `tla/entra-sync/check.sh` | Main wins. |
| `tla/mcp-transfer/README.md` | Main wins. |
| `tla/mcp-transfer/bindings.json` | Main wins. |
| `tla/mcp-transfer/bindings.py` | Main wins. |
| `tla/mcp-transfer/source-review-2026-11-09.md` | Remove branch-only obsolete audit; current main's source audit supersedes it. |
| `tla/page-index/check.sh` | Keep unsuperseded bounded heap, one active processor, Serial GC and final temporal checking. |
| `tla/pdf-ocr/check.sh` | Main wins. |
| `tla/source-sync-orb-2026-11-10.md` | Keep historical audit and receipts. |
| `tla/source-sync-target-merge-main-2026-11-10.md` | Keep historical session mapping and other target reviews. |
| `tla/target-merge-main-receipt.md` | Keep historical failed/interrupted verification record. |
| `tla/target-merge-main-results.json` | Keep historical machine-readable results. |


## Main fixes mapped to the model

The prefix for each root path is `web/src/app/fk/`.
The eleven product paths changed by MRs !153 and !154 are all mapped below.
Two rows share `agentHost.ts`.

| Product path | Source step and model relation |
| --- | --- |
| `root/sidebarUpdate.ts:139` | Checks originating generation, shell lifetime and current reporter before stage choice. `CallbackGuard` drops stale delivery. |
| `root/settingsUpdate.ts:63` | Checks settings child and route lifetime before stage choice. Restore retains that admitted lease. |
| `root/update.ts:343` and :349 | Routes child envelopes through those guards; removes the earlier stage-choice bypass. |
| `root/agentHost.ts:52` | Undo checks originating generation before reading or changing a successor host. |
| `root/agentHost.ts:134` | Panel actions check generation before tour cancellation or undo. |
| `root/agentPanel.ts:20` | Both panel controls capture the rendered generation. |
| `root/bridge.ts:59` | AgentUndo carries generation in the bridge schema. |
| `root/message.ts:44` | AgentPanel carries generation in the root message schema. |
| `root/program.tsx:312` | Keyboard controls capture the reporter before queued delivery. |
| `root/agentHostState.ts:107` | Host lookup checks generation, lifetime and settings tab. Replacement at :179 clears the old slot and chronology. |
| `root/agentAppliers.ts:17` | Moved synchronous dispatch retains screen guards and originates after admission or the control guard. |
| `root/headerUpdate.ts:2` | Imports the moved observer; the header envelope guard remains at :79. |

The neutral rename in `sidebar/page/proof/runRoutes.mjs` changes route prose only.
Changed regression files use the existing exclusion rule; coverage is not narrowed.

MR !156 adds the shared response helper in `agentSurface/pageAgent.ts:60`.
`PAGE_AGENT_RESPONSE_GUARD_SITE` names its captured generation/lifetime check at :63.
Both `call` and `fillSecret` invoke the helper after `await settled()`.
It refuses a missing or changed lease before `readView`.
This is `SessionTeardown.CallbackGuard`, with query delivery checked by `QueryCallbacksAreCurrent`.
CallbackGuard models session-generation admission. The screen-lifetime comparison is a stronger native condition.
The native matrix covers screen replacement within one session generation.
No separate screen token is added to TLA; TLC alone does not prove that same-generation case.
The model does not represent the agent's complete undo, staging or tour policy.
MR !157 records the coordinator decision: pageAgent belongs to session teardown, not expected-principal writes.

## Source audit

`receipts/resume-main/source-audit-ledger.json` classifies all 1,595 changed covered paths
since retained sync `e4b087a8`: 1,129 product paths and 466 existing-rule exclusions.
`drift-inventory.json` records 603 equal parsed programs, 139 equal after the exact repository
rename transform, 167 remaining changed programs, 138 additions, 39 deletions and 43 data paths.
There are no parser-error rows. Location/raw fields are ignored for structural comparison.
These comparisons are audit aids, not semantic proofs.

The remaining changed programs and added owners are reviewed for lifecycle correspondence.
The ledger records a group and its boundary for each path, including proof support that stays covered.
No coverage root or exclusion changes. New `*.test.*` files use the existing rule.
The complete call paths below determine the model relation; an anchor alone does not.
Feature correctness outside these lifetime boundaries is not certified.

| Changed family | Reviewed call path and preserved boundary |
| --- | --- |
| Request and auth projections | `api-request` captures stamp/revision before awaits and checks before publication. API and sharing callers use it. Auth reads and public errors retain their existing exceptions. Guest resource roles still use an authenticated session. |
| Root commands and subscriptions | Root bridge/program -> child envelopes -> sidebar/settings/header guards. Child result and query observers retain `whileCurrent`, `scopedStream`, captured client and child lifetime checks. Activity and guest queries use these paths. |
| Agent surface | Combined page/WebMCP -> pageAgent admission -> guarded root -> host slot -> synchronous applier. Completion returns through the shared captured-lease response guard. Relay socket callbacks recheck their socket before sending. |
| Native import | Command captures generation, registers its complete promise in sessionWork, checks before send and body read, then lifts the queued result through sidebar's generation/lifetime guard into updateImport. |
| Retained board work | Native canvas/acceptedWrites transfer accepted edits to retirement; registration survives font waits and commit, then closes room/editor before unregister. The nativeBoardCommands split retains generation/lifetime/attempt guards. |
| Offline physical close | `flushDirtyDoc` joins the flush actor before persistence/document destruction. `closingCopy` joins completion, stops the fiber and releases a reopened copy. `collabOffline.trackClosure` tracks the complete promise and preserves failed joins. |
| Engine and retained recovery | `stopEngine` joins readiness, in-flight runs and dirty writes. Recovery preserves refusal through the tracked writer. Selected discard joins offline closure, dirty writes and persistence before guarded retry. |
| Frames and React children | FilePageContent and assistant answer effects own frame disposal and listener cleanup under the existing private React island. Sandbox execution policy stays outside this model. |
| Module caches and local preferences | Renamed markdown index keeps its module disposer. Layout keys capture the subject. Legacy key migration and theme/width choices add no asynchronous private cache owner. |
| Remaining UI/contracts/data | Payload, role, schema, layout, translation and helper changes stay below those owners. Shared contracts add no lifetime owner. Deleted paths are locale tables, unused helpers or the renamed markdown modules. |

OAuth SDK account-link operations remain auth-domain behavior; their results still enter guarded child envelopes.
The agent live-region command announces fixed status keys and counts; its animation-frame delay is not modeled as private data delivery.
DOM secret clearing is a synchronous command produced by an admitted host action.
The ledger does not prove browser scheduling of those commands.
Checkpoint/byte-copy correctness inside the opaque offline close is separate from teardown ordering.
OpenUI/artifact sandbox policy, grant semantics and telemetry are also outside this formal claim.
Source files outside the declared coverage and named governing records are unread by this audit.

The additions include 66 locale dictionaries; deletions include 29 locale dictionaries.
Three markdown modules move to their renamed owners. Two removed language tables and five unused helpers add no retained owner.
The 43 data paths include 22 locale dictionaries, 15 styles, four JSON files and two design records.
The design diffs change renamed identifiers only.
Foldkit 0.170.0 and Effect 4.1.2 move dependency groups without changing versions.
No new decided tag changes the modeled contract.

## Refreshed sites and held marker

All 54 original identifiers and 30 inherited native identifiers remain required.
The new page-agent response site makes 85 source sites, plus SOURCE_REVIEW.
The current JSON and strict source-sync inventory contain every required identifier.
The renamed index points to `web/src/markdown/sotaiLinkIndex.ts:137`.
Import registration, send and body read point to `importCommand.ts:57`, :62 and :69.
The import delivery site names the admitted branch at `root/sidebarUpdate.ts:140`; the shared envelope check is immediately before it at :139.
The response guard points to `agentSurface/pageAgent.ts:63`.
Other moved locations retain the reviewed original/native steps.
`native-retirement-binding-sites.md` preserves the historical mapping.
This packet and `source-bindings.json` record the current proposed mapping.

The sync-marker patch names the tested source head and remains unapplied.
Site edits in this MR are proposed author metadata, not an accepted source freeze.
Only the parent can complete the independent review and binding acceptance.

## Product reproductions and fixes

The original stale Keep reproduction fails on unchanged old main: a retired envelope accepts the successor's stage.
MRs !153 and !154 fix stage choices and agent controls through the root guards above.
The saved reproduction imports the moved host function from agentHostState; expectations remain unchanged.
The original import failure is harness drift, not a remaining product failure.

This lane then reproduces a second defect on unchanged `4fd79301`:
a call captures generation 1, awaits settlement, rereads the generation-2 lease and returns its private form.
One current-call control passes; the stale-call assertion fails.
The initial fixture probe had a wrong form projection and no enabled host. Its failures are not bug evidence.
The corrected reproduction uses the real page agent, sidebar policy and root/session updates.
No product file changes. The main-equivalence receipt records diff exit 0.
The original `55ed4217299` implementation already rereads the lease after settlement.

The parent assigns the fix to wren. MR !156 supplies the shared response guard.
The unchanged reproduction now passes. Five regression files pass 43 tests, including the 16-case main response matrix.
The matrix covers page/WebMCP, ordinary/secret, current/session/screen/withdrawn.
These calls execute real functions with injected retirement/auth completion messages.
They do not establish browser exploit reachability or a production-container replay.

## Native source mutant

`check-source-mutant.py` uses the existing regression authored on main by the product-fix lane.
This author writes no new test expectations against its own product code.
The Vite pre-transform changes the real pageAgent source in memory before compilation.
It removes captured generation and lifetime comparisons from the shared response guard.
It keeps the missing-lease refusal so withdrawn controls still pass.
The product source file remains byte-identical.
The compiled mutant emits a receipt on module execution. The harness parses this run's stdout
and requires exactly one replacement with matching original/mutated hashes.
The transform itself has no receipt side effect; cached compiled code emits the same execution receipt.

The positive run must pass all 16 cases.
The mutant must fail exactly eight session/screen cases with the refusal AssertionError; the other eight must pass.
Skipped cases, missing/duplicate cases, suite errors, changed failure text or another failure set fail the gate.
The first standalone probe passes. The first full gate passes all 97 TLC cases, then exits 1:
Vitest reuses cached transformed code, so a transform-time file receipt is absent.
The gate correctly refuses to count that run as a source-mutant pass.
`native-cache-diagnosis.json` records cached original and mutant guards and their hashes.
The installed Vitest FileSystemModuleCache loads compiled cache entries before plugin transforms.
The harness fix moves evidence to module execution output, with no cache bypass or retry.
Fresh and measured warm-cache probes both pass before the final full rerun.
The JSON reporter hides intercepted console messages, so the instrumented module writes its receipt directly to stdout.
This is one native source mutant in addition to 65 model mutants.
It binds the compiled test module's shell response guard; it is not a trace replay or shipped-container test.
The existing TLA model is retained until a separately reviewed port.

## Formal contract and checks

No TLA module, configuration, bound, fairness clause, invariant, witness or model mutant changes from 5718a4d.
The five roots and helper keep 43 safety definitions, four temporal properties, nine positive configurations,
23 witnesses and 65 model mutants. The historical 97 successful rows remain diagnostic only.
The final strict serial run replaces that diagnostic receipt for this source head.
Every JVM uses one worker, one active processor, Serial GC, 1536 MiB heap and `-lncheck final`.
No depth limit, state constraint or fair-user-retry assumption is added.

| Check | Current result |
| --- | --- |
| Licensed HeroUI postinstall through gondr | Exit 0. |
| Lint | Exit 0; unchanged 9,859 baseline findings. |
| Typecheck through repository tsrs scripts | Exit 0. |
| Saved reproductions plus main regressions | Exit 0; 43 tests in five files. |
| Native source-mutant probe | Exit 0; 16 positive cases and eight exact mutant assertion failures. |
| Source guard after refreshed sites | Exit 2; retained marker is stale, no missing site. |
| Full serial gate | Exit 2; all 97 TLC rows and the native source mutant pass. Only the held source marker is stale. |

Model mutant catches require exactly their named invariant and exit 12, or their sole named temporal property and exit 13.
The 23 witnesses require exact negated reachability violations.
Tool errors, timeouts, deadlocks and other properties do not count.
The full gate includes the native source check after all 97 TLC cases and before source-sync.
Its snapshots, input hashes, logs and exact exits must be preserved.

## Acceptance requirements

| Requirement from review-needs | State |
| --- | --- |
| Cross-family review against current source | Pending; parent owns it. |
| Read five review inputs and verify skill | Met; current source and governing records also read. |
| Preserve models and original obligations | Met; baseline comparison unchanged. |
| Preserve bounds and fairness | Met; no configuration change. |
| Separate observer timeout and physical release; single flight | Met at model/source mapping level; opaque physical joins stay distinct. |
| Board/discard/closure/stale-recovery witnesses | Met; all 23 exact witnesses pass in the final serial run. |
| Early-admission/lost-board/join/generation mutants | Met; all 65 exact model mutants are caught in the final serial run. |
| Reject tool errors and unrelated mutant failures | Met; 60 exact invariant exits 12 and five sole temporal-property exits 13. |
| Separate selected discard, recovery bytes and admission | Met in retained model and source mapping. |
| Native import delivery through outer guards | Met in current call-graph audit. |
| Audit every changed covered product path | Met for lifecycle correspondence; ledger records each path and limits. |
| Metadata after review/full pass | Held; proposed sites refreshed, marker unapplied. |

Ten of twelve requirements have their stated bounded evidence. Independent review and accepted metadata remain open.
Do not claim a completed source binding, runtime acceptance or model freeze from the author packet.
The parent receives the MR for cross-family review. No user decision is requested directly by this child lane.

## Final serial receipt

`receipts/resume-main/serial-final.summary.json` records full gate exit 2 and the archive digest.
`serial-final.results.tsv` contains all 97 successful obligations: nine positive exits 0,
23 exact witness exits 12, 60 exact invariant mutant exits 12 and five temporal mutant exits 13.
`serial-final.native.json` records 16 positive passes and exactly eight stale-response assertion failures.
`serial-final.tar.gz` preserves exact formal inputs, hashes, every case log, source-sync output and native reports.
All hashed verification inputs match the final tree; verification changes were not yet committed when the run began.
The product source head is committed at 1cbc787e. No full repository committed-head claim is made.
The first full run's harness failure remains separately in `serial-first-harness-fail.tar.gz` and its exit file.
The held marker remains unchanged. No model freeze, source-bound exit 0 or production acceptance is claimed.

## Generated receipt classification

The commit hook first rejects three generated JSON inventories at its 5,000-token limit.
It reports each whole file, without a line number: drift-inventory, source-audit-ledger and source-sites-reviewed.
The hook explicitly permits exact-path linguist-generated for tool outputs.
`.gitattributes` classifies only these three generated receipt paths. No hook or check is disabled.
This is the only newly authored non-session metadata path beyond the status notes and recorded file fates.
