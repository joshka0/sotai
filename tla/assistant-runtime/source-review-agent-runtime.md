# Source review: agent runtime and grant revocation

Reviewed fixed source: `c19eac7b80ae60e75fa91cd647c15106d2a362a9`.
Initial baseline source: `3a54715e50594aed57495c10c3a4b989df181251`.
Previous sync: `6b410ecfbd85e1f9cacecb729775f2c77f6330a6`.
Feature base: `ece3e8e7`. Read the full server diff from that base, ADR 0030,
the agent runtime design, and its failure list, especially G03, G07 and R03.

## Covered changes

The previous coverage list has 13 changed files. Every other previously
covered file is unchanged. The table maps every changed file.

| File | Source change | Model effect |
| --- | --- | --- |
| `server/assistant/admission.ts` | Agent selection checks its service URL after the same quiescence wait; conversation runtime fields move into one helper | Same admission snapshot, drain and revision protocol. Agent is another provider identity, not a new admission protocol. |
| `server/assistant/{routes,publicRoutes}.ts` | Use that helper for new conversations | No change to run registration or cancellation. |
| `server/assistant/runtime.ts` | Adds the agent selection and adapter branch | Same total/idle deadlines and callback guard. The old two-provider projection represents pairwise provider exclusion; it does not enumerate all three provider identities together. |
| `server/assistant/runtimePolicy.ts` | Comment names agent | No action changes. |
| `server/assistant/runtimeRoutes.ts` | Reject agent selection without its URL | Refusal before publication. The publication and bounded drain order stay unchanged. |
| `server/assistant/{settingsRoutes,store}.ts` | Agent settings, model label, conversation discriminator | No concurrency change. |
| `server/assistant/runStore.ts` | Records reported token counts in a personal-data write with the terminal statement bound | Adapter awaits it before return. Counts are not a tool write. Personal erasure has its own fence model. |
| `server/authorization/removeUser.ts` | Extracts transactional writes; returns wrapped cleanup, starts cancellation after COMMIT, awaits cleanup outside the transaction | Removal abort and tracked-write drain stay ordered as before. This does not make ordinary disable synchronous with tool invocation. |
| `server/authorization/store.ts` | Retires group bindings and includes retired ids in allocation | The guarded COMMIT and after-COMMIT callbacks are unchanged. Group allocation correctness is outside this model. |
| `server/storage.ts` | Extracts base seed text into `bases/starterBase.ts` | No change to write ownership, COMMIT guard or drain. |
| `shared/assistantRuntime.ts` | Adds agent types/settings and the public run-body schema | No new runtime synchronization. |

## New dependencies at `3a54715e`

| File | Action or binding |
| --- | --- |
| `server/assistant/agentConfig.ts:12-20` | Reads the exact `toolCalls: 64` into `ToolCallLimit`; model/token/request-size limits are outside this projection. |
| `server/assistant/agentRuntime.ts:143-169` | Signs the run grant, opens the registry entry, awaits the service and events, then deletes the entry and closes tools. `AdapterReturns` closes admission through the registry; `ManagerAbort` is the subsequent manager continuation. |
| `server/assistant/agentEvents.ts` | Parses NDJSON and tool-step order; awaits usage persistence before adapter return. Protocol parsing is source-reviewed, not a new concurrent action. |
| `server/auth/runGrant.ts` | Verifies signature, issuer, MCP audience and expiry, then parses claims. Cryptography and expiry clock delivery are assumptions here. |
| `server/auth/identity.ts`, `server/mcpRoutes.ts:55-63,103-133` | Route shaped grants only through the grant resolver. A resolved OpenRun is captured by `buildServer` for that HTTP request. Normal identity verification cannot recover a rejected grant. |
| `server/assistant/grantedRuns.ts:57-70` | `Lookup`, `ReadStatus`, `ReadUser`: capture an active entry, await the database row and user, then check abort again. Claims, scope, space and row identity must match; the model assumes those checks passed. |
| `server/assistant/grantedRuns.ts:73-81` | `ToolCall`: increment the shared counter, refuse call 65, otherwise invoke the handle without an intervening await. Two HTTP request slots share one counter. |
| `server/assistant/tools.ts:234-240`, `runtimeErrors.ts:36-38` | Tool invocation checks abort and starts synchronously. It does not reread the user's disabled state. `ToolChecksAbort = TRUE`. |
| `server/db/runWrites.ts:86-92` | `WriteStart` checks abort before issuing COMMIT; issued COMMITs remain asynchronous. `CommitChecksAbort = TRUE`. |
| `server/assistant/runs.ts:278-290,355-368` | Stop aborts synchronously, then awaits settlement. Adapter return aborts, drains tracked writes, then emits terminal. `TerminalWaitsForWrites = TRUE`. |

The new coverage also includes older Entra identity drift from `6b410ecf`:
`identity.ts` adds an Entra verifier, scoped credential kind, agent-principal
creation and token revalidation. Those branches do not serve shaped run
grants; `/mcp` resolves a shaped grant before ordinary identity handling,
and a rejected grant cannot fall through. Other credential authorization
is outside the grant projection. `auth/store.ts` and
`authorization/routes.ts` have no drift from the previous sync; coverage
retains their fresh user lookup and disable cleanup dependencies.
`syncUsers.ts` is new since that sync. Its provisioning, profile, identity
binding and removal helpers add no grant action beyond the disable paths
reviewed below.

The feature server diff also orders two aggregate graph queries. It changes
no grant, provider or write lifecycle action. The prior sync-to-HEAD source
review includes the older authorization and base-text changes above.

## Counterexamples at `3a54715e`

The initial `RunGrant.tla` kept one grant, one run, two request slots, and
the exact 64-call limit. Three source configurations failed with TLC exit 12:

| Configuration | Expected source property | Distinct states | Depth |
| --- | --- | ---: | ---: |
| `GrantRevocation.cfg` | `NoGrantCallStartsAfterRevocation` | 101 | 6 |
| `GrantDisabled.cfg` | `NoToolStartsAfterDisable` | 101 | 6 |
| `GrantEnded.cfg` | `NoToolStartsAfterGrantClose` | 103 | 6 |

The disabled-user trace resolves a grant, commits user disable, then starts
a tool through the retained handle while `aborted = FALSE`. The grant-close
trace resolves a grant, closes the registry entry, then starts a tool before
the manager's abort continuation. The source mappings are
`grantedRuns.ts:57-81`, `agentRuntime.ts:165-169`, `tools.ts:237-240`, and
`runs.ts:283` at that commit. `authorization/routes.ts:55-66` schedules session
cleanup after disable; `auth/accounts.ts:21-26` did not abort assistant runs.

The initial safety projection passed 134,079 states at depth 396. Its checks
for Stop guards, terminal COMMIT drain and the 65th-call refusal stayed
separate from the failing revocation property. All 37 then-required mutants
were caught. The expanded full checker stopped at `GrantRevocation.cfg`,
exit 1. Original inputs and raw traces are retained under `pre-fix-inputs/`
and `focused/` in the receipt directory. These are source-order model
counterexamples, not native runtime reproductions.

## Parent's fix and clarified boundary

The parent supplied the first product fix in `server/assistant/grantedRuns.ts`
and `server/auth/accounts.ts`, commit `e0865016`. A later caller audit found
one remaining path: conversion of an existing account with a resulting
disabled state used `endBrowserSessions`, which did not revoke grants.
The existing mandatory `grant-disable-without-revoke` trace instantiated
that source path with `HookRevokesUser = FALSE`. It failed the named
invariant at depth 7, with 223 distinct states and TLC exit 12. This was a
source-equivalent mutant trace, not a separately run source configuration.
The raw trace and binding explanation are retained as
`conversion-disable-counterexample.log` and `.json`.

The parent fixed conversion in commit `c19eac7b`. `syncUsers.ts:62-63`
captures the resulting disabled state, then uses `endAllSessions` for a
disabled conversion and `endBrowserSessions` for an active conversion in
the after-COMMIT callback. Capturing the resulting state also preserves a
locally disabled account. The modeler did not edit or stage any product file.

The disabled-writer audit covers ordinary updates, SCIM `setActive`, account
updates, conversion, new provisioning, and removal. New provisioning has no
pre-existing run. Removal synchronously aborts runs through `discardRun`
after COMMIT. Test-only fixture mutation is outside production writes.
See `disable-writer-review.json` and `conversion-fix-audit.json`.
No source-sync acceptance is claimed for the intermediate `e0865016`.
The final reviewed source and sync is `c19eac7b80ae60e75fa91cd647c15106d2a362a9`.

The parent clarified two boundaries on 2026-11-03:

- A COMMIT issued before Stop may complete after abort, but must complete
  before terminal. The first brief overstated the existing Layer 3 rule.
- Disable revocation is the after-COMMIT session-cleanup hook, when Folio
  observes disable. `DisableCommit` and `Revoke` are separate actions.
  The property starts at `Revoke`. A retained request can start between the
  database commit and that hook; this interval is outside the guarantee.

The product keeps a `revoked` flag on the retained OpenRun object. Closing
an entry sets it before map deletion. `endAllSessions` calls `revokeUserRuns`
before its first await. That function marks each affected open run revoked
and fails it, which aborts its combined signal. The final resolver check
and synchronous call wrapper both reject a revoked or aborted run.

| Model action or constant | Fixed source |
| --- | --- |
| `AdapterReturns` sets `revoked` | `grantedRuns.ts:46-52`, called by `agentRuntime.ts:166` |
| `DisableCommit` | The committed disabled flag; `authorization/routes.ts:55-66` registers the after-COMMIT cleanup |
| `Revoke`, `HookRevokesUser = TRUE` | `accounts.ts:23-25`, `grantedRuns.ts:59-64`, `syncUsers.ts:62-63`; the hook entry is observed independently even if the mutant omits the revocation call |
| `Lookup`, `ReadUser` | `grantedRuns.ts:73-86`, including both revocation/abort checks |
| `ToolCall`, `CallChecksRevocation = TRUE` | `grantedRuns.ts:89-99`; check, increment, limit test and handle invocation have no intervening await |
| `ToolCallLimit = 64`, `EnforceToolLimit = TRUE` | `agentConfig.ts:13`, `grantedRuns.ts:92-95`; numeric limit is read from code before TLC |
| `ToolChecksAbort = TRUE` | `tools.ts:237-240`, `runtimeErrors.ts:36-38` |
| `CommitChecksAbort = TRUE`, `TerminalWaitsForWrites = TRUE` | `runWrites.ts:86-92`, `runs.ts:283-285` |

`NoGrantCallStartsAfterRevocation` covers Stop, grant closure, terminal, and
the observed disable hook. `NoToolStartsAfterDisableRevocation` and
`NoToolStartsAfterGrantClose` isolate the two retained-handle cases.
`NoWriteCommitsAfterTerminal` keeps the existing COMMIT boundary.
`GrantToolBudget` requires the 65th attempt to be refused, not just a cap on
the count of accepted starts. All four fixed grant configurations pass.

## Mutants and preserved inputs

All 33 original mandatory mutants, their expected violations, original
modules, configurations and finite bounds are unchanged. The receipt
`unchanged-original-inputs.json` verifies all 53 original model/configuration
hashes against the completed baseline.

| New mandatory mutant | Changed binding | Expected invariant violation |
| --- | --- | --- |
| `grant-call-without-revocation-check` | Drops the call wrapper's revocation check | `NoGrantCallStartsAfterRevocation` |
| `grant-disable-without-revoke` | Omits `revokeUserRuns` from the disable hook | `NoToolStartsAfterDisableRevocation` |
| `grant-65th-call-allowed` | Does not refuse an exhausted tool budget | `GrantToolBudget` |
| `grant-terminal-before-commit` | Does not wait for pending COMMITs | `NoWriteCommitsAfterTerminal` |
| `grant-tool-after-stop` | Drops both the new outer check and the existing handle abort check | `NoToolStartsAfterStop` |
| `grant-write-after-stop` | Drops the COMMIT-start abort check | `NoWriteStartsAfterStop` |

The new outer call guard masks the former single-guard Stop mutant. Its
updated form removes both guards; the separate retained-handle mutant drops
only the new check and is caught on grant closure. The pre-fix mutant form
is retained in `pre-fix-inputs/`. The fixed mutation-only gate catches all
39 mandatory mutants with exact expected failures and TLC exit 12 or 13.

## Bounds and limits

The grant projection has one run, one user, two retained request slots,
one pending COMMIT per slot, and 65 counted attempts. Slots can be reused
after completion. No fairness assumption forces an IO step or the disable
hook. Hook delivery and process scheduling are source/runtime assumptions.
The guarantee after disable starts at the observed hook, not at the earlier
database commit. The model checks orders, not elapsed time.

Claims, scope, space and row identity are assumed valid. JWT cryptography,
expiry delivery, NDJSON parsing, network behavior, private text, native
acceptance and cross-process registries remain outside this projection.
The existing two-provider projections check pairwise exclusion; they do not
enumerate all three provider identities together.

This projection does not model every tool's authorization transaction.
`auth/personalData.ts` separately locks an enabled user row. A tool invocation
counterexample is not proof of a private-data COMMIT. No post-abort COMMIT
completion ban is added. All prior properties and bounds remain.

The updated global rules required reading `file-contracts` during this run.
No native capability-budget gate or refactor is added in this model-only
scope. This report claims source-reviewed protocol evidence, not compiled
capability-budget certification. No product or E2E file is authored by the
modeler. The parent owns product fixes and product commits.
