# Expected-principal source audit at `32386683`

Status: source audit complete; source rebinding remains with the parent.
Author role: independent Codex author; no delegation.
Product head: `32386683acee5b1367e92559c2ba6ea0e72b34be`.
Previous sync: `38965cba`.
Branch: `lfs/jos-53-rebind-main`.

## Governing records

- ADR 0021 requires the accepted actor to equal the captured principal. Its credential amendment requires admission of the original credential on each write transaction's client before allocation. Its Foldkit amendment requires captured generations, retirement before release and release before replacement installation.
- ADR 0021 does not cancel admitted writes. The verify skill records the operator's 2026-11-16 confirmation that an in-flight matching send can pass admission after retirement. This audit uses that interpretation.
- ADR 0025 R6 requires an explicit transaction client, no nested `withTransaction`, confirmed COMMIT and post-commit work owned by the outermost transaction. No changed function adds SQL or changes that boundary.
- The whole `.claude/skills/verify-expected-principal-writes/SKILL.md`, including “When source changes”, governs this audit. Its selected gate has six instances and 28 mutants. The parent advances source binding only after the required runtime evidence and second formal review.
- The skill's MR !156 decision keeps agent-surface files outside coverage. That leak was a successor-session read after `await settled()`, covered by session-teardown `CallbackGuard`. Writes still pass the covered host's generation and lifetime guard, then the principal transport. A tour dry-run view does not expand this model into read confidentiality.
- ADR 0050 governs the changed tour ownership: one root tour across screens, available without the agent flag; plans use screen-local dry-run policies; only a person's message advances a step. The `observeScreen` comment names this record. No changed `decided:` tag changes the expected-principal contract.
- `review-rebind-358ecbc5.md` supplies the report format. Its formal and runtime results are not results for this head.

## Inventory and classification

The coverage block has 75 paths. Exactly three differ between `38965cba` and `32386683`; the other 72 match. All covered working files match the product head. The full current contents of the three files and their commit-to-commit diff were read.

| Covered path | Added lines | Removed lines |
| --- | --- | --- |
| `web/src/app/fk/root/agentHost.ts` | 15 | 31 |
| `web/src/app/fk/root/agentHostState.ts` | 4 | 1 |
| `web/src/app/fk/root/program.tsx` | 16 | 4 |

The diff adds 35 lines and removes 36. Each file has executable changes; none is same AST. Each changed function, including the removed helper, has a row below. Named callbacks have separate rows; imports, comments and small inline callbacks belong to their enclosing function. All ten rows have no modeled effect. This means stuttering under this model's safety properties, not proof of all tour behavior.

| File and function at product head | Change | Model step | Class | Reason |
| --- | --- | --- | --- | --- |
| `agentHost.ts`, removed `closedTour` (sync line 122) | Removes the loop that ended each screen host's tour | Stutter | no modeled effect | The old helper changed host presentation state only. Its removal neither removes a write gate nor changes captured authority. Tour close now has a separate root message; it is not a domain write. |
| `agentHost.ts:124`, `agentPanelMessage` | Removes the `endTour` action branch | Stutter; existing guarded action path remains | no modeled effect | The reporter equality check still precedes all actions. Current `Message.AgentPanel` admits only `undoAgent`, `toggleDetails` and `readMarks`; there is no valid end-tour message that now falls through to undo. The remaining undo call and its guard are unchanged. |
| `agentHost.ts:166`, `proposedTour` | Delegates plan validation and installation to `startedTour` | Stutter; no `Capture`, `Send` or `Admit` | no modeled effect | The first tool still selects the screen. A current host and lease with matching generation and lifetime remain required before delegation. `startedTour` checks the cross-screen plan and updates only `root.tour`, stamped with the current reporter. It does not apply the plan's messages to real screens or return commands. |
| `agentHost.ts:196`, `readoutOf` | Removes screen-local tour summary | Stutter | no modeled effect | Returns log, undo, stage and notice data. It does not dispatch a command or change session state. |
| `agentHost.ts:208`, `hostReadout` | Adds the root tour summary via `tourReadout` | Stutter | no modeled effect | The root/sidebar host gate remains. `tourReadout` reads a slot only when its reporter matches the current session, and returns position, status and count. This read installs no principal and executes no tour step. |
| `agentHost.ts:231`, `panelOf` | Removes screen-tour selection and tour data from the agent panel | Stutter | no modeled effect | Returns notice and undo counts only. Removing presentation data creates no write path or session transition. |
| `agentHostState.ts:137`, `observeScreen` | Calls `observeTour` before observing the optional agent host | Stutter | no modeled effect | `observeTour` reads the reporter-matching tour and current screen lease, computes advancement from the observed message and writes only tour state. It returns a Model, not commands. It neither replays that message nor invokes an applier. Agent-host observation and lease checks then run as before. Tour tracking without the flag adds no authority. |
| `program.tsx:55`, `startApplication` | Supplies a cross-screen tour callback to `combineAgents` | Stutter; `Retire`, `Release`, `Reenter` unchanged | no modeled effect | Wiring changes only the optional page-agent tour service. Principal binding, retirement, release barrier, navigation departure and disposal retain their previous bodies. This adds no provider, reconnect or application write transport. |
| `program.tsx:280`, `screenAgent` | Removes per-screen tour policy and `showTour` callback | Stutter; existing domain `Capture`/`Send` path unchanged | no modeled effect | The normal agent call still sends its captured call through `BridgeEvent.Agent`; secret notification still carries the captured generation and lifetime. Removing local tour options does not change those paths or the host guards at `agentHost.ts:175-194`. |
| `program.tsx:297`, new `agentTour` | Checks a cross-screen plan and optionally queues `AgentTour` with its first screen lease | Stutter | no modeled effect | The synchronous callback reads current state, validates the plan and captures that screen's generation/lifetime before dispatch. Root `update.ts:272` routes the event to `proposedTour`, which checks both values again. The event only installs tour presentation state. The returned dry-run answer is read data; it does not send a domain write. |

Paths in the function table are relative to `web/src/app/fk/root/`.

## Await, admission, side-effect and retirement map

No changed function adds an await. `agentTour` checks, captures the lease and queues its event synchronously. Event handling checks the captured generation and lifetime again. A queued event cannot use a replacement screen lease to install its tour.

The new plan check uses `tours.pure.ts:checkTour`: its per-screen `policy.step` updates a map of dry-run models, not the application's models. `observeTour` observes a message already taken by a screen; it does not execute a future step. `startedTour` returns a Model only. These paths have no HTTP send, socket admission, SQL allocation, credential exchange or retained-work recovery. Tour announcements concern the live region, not write authority.

Unchanged domain agent calls still enter `agentCall` or `secretFilled` with generation/lifetime checks before screen application. Any resulting domain request retains the existing principal capture, active-lifetime send check, server admission and captured refusal reporting. Root retirement, release and replacement installation are unchanged. The existing model therefore needs no new transition for the changed tour callbacks.

Supporting inspection traced `tourHost.ts`, `agentSurface/tours.pure.ts`, root message definitions and the relevant update routing, plus ADR 0050 and `FoldkitGenerations.tla`. This does not add those source paths to coverage or claim a transitive whole-program audit. In particular, `tourHost.ts` also contains a welcome-hint persistence command reached by built-in tour actions; the changed `proposedTour` calls `startedTour` directly, not `startedBuiltIn` or `dismissedWelcome`. That separate command is not an effect of the covered changes audited here. Files outside this declared inspection scope were not audited.

## Result and limits

No new model behavior or expected-principal product bug is established by this diff. The existing `IntentMatchesActor`, `NoStaleSend`, `NoStaleRefusal`, `ReleaseBeforeReentry`, `NoReopenRetiredGeneration` and `SocketIdentityStable` retain their source interpretation. Credential, socket preparation, Origin and owned-recovery boundaries have no changed covered source.

This report is source-review evidence only. No TLC, mutant run, test suite, browser, build or runtime check was run. The parent owns the dev-box formal run, required runtime evidence, second formal review and final source-bound check. The sync marker and hashes remain unchanged.

Only this report was written. No commit, push, delegation or worktree operation was performed. Fleet memory was unavailable because the bridge connection failed.
