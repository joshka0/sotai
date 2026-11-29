# Second formal review: expected-principal writes rebind at `32386683`

Status: second formal review complete.
Reviewer role: independent reviewer (neither Claude nor Codex); read-only apart from this report.
Branch: `lfs/jos-53-rebind-main`
Workspace head: `32386683` (`32386683acee5b1367e92559c2ba6ea0e72b34be`)
Previous sync: `38965cba`
Primary audit reviewed: `tla/expected-principal-writes/review-rebind-32386683.md`

## Evidence reviewed

- `git diff 38965cba 32386683` across all three changed covered files (`web/src/app/fk/root/agentHost.ts`, `web/src/app/fk/root/agentHostState.ts`, `web/src/app/fk/root/program.tsx`), plus verification via `git diff 38965cba 32386683 --name-only` that no other file in the 75-file coverage block in `.claude/skills/verify-expected-principal-writes/SKILL.md` changed.
- Direct source inspection of the three covered files and supporting boundaries: `web/src/app/fk/root/tourHost.ts`, `web/src/app/fk/agentSurface/tours.pure.ts`, `web/src/app/fk/agentSurface/screensAgent.ts`, `web/src/app/fk/root/message.ts`, and `web/src/app/fk/root/update.ts`.
- TLA+ model `tla/expected-principal-writes/FoldkitGenerations.tla` and `.claude/skills/verify-expected-principal-writes/SKILL.md`.
- Dev-box TLC run at `32386683` (6 of 6 instances pass, 28 of 28 mutants caught, exit 2 only for the three stale files) and independent runtime tests (relay T1–T20, malleable cue P1–P5 and B1–B13, personal spaces S1–S10 and E1–E8).

## Per-function review

| File and function | Audit class | Second review | Rationale |
| --- | --- | --- | --- |
| `web/src/app/fk/root/agentHost.ts`, removed `closedTour` (sync line 122) | `no modeled effect` | **Agree** | `closedTour` only looped over `SCREENS` calling `endTour(host)` to update host-local tour presentation state. Tour dismissal now routes through `Message.TourEnded` (`message.ts:49`) and `endedTour` (`update.ts:353`, `tourHost.ts:130`) with a `root.session?.reporter === message.generation` check. Removing `closedTour` touches no write gate, principal capture, or session lifecycle transition. |
| `web/src/app/fk/root/agentHost.ts:124`, `agentPanelMessage` | `no modeled effect` | **Agree** | The `root.session?.reporter !== message.generation` guard remains first (`agentHost.ts:125`). `Message.AgentPanel` (`message.ts:45`) admits only `'undoAgent' | 'toggleDetails' | 'readMarks'`, so `'endTour'` cannot fall through to `agentUndo`. `agentUndo` (`agentHost.ts:51-54`) also re-checks `root.session?.reporter !== generation`. |
| `web/src/app/fk/root/agentHost.ts:166`, `proposedTour` | `no modeled effect` | **Agree** | Retains the `key && hostOf(root, key) && lease && lease.generation === generation && lease.lifetime === lifetime` guard (`agentHost.ts:171`) before delegating to `startedTour(root, plan)` (`tourHost.ts:63-67`). `startedTour` runs `checkRootTour` (`tours.pure.ts:39-65`, dry-run over a local `models` map) and updates only `root.tour` via `withTour` (`tourHost.ts:56-57`) stamped with `root.session.reporter`. It returns `Model` only (no commands, no `apply`, no `startedBuiltIn`/`dismissedWelcome` welcome-hint command). |
| `web/src/app/fk/root/agentHost.ts:196`, `readoutOf` | `no modeled effect` | **Agree** | Removes the screen-local `tour` field from the readout object. Pure presentation selector; dispatches no commands and mutates no session or principal state. |
| `web/src/app/fk/root/agentHost.ts:208`, `hostReadout` | `no modeled effect` | **Agree** | Retains `if (!root || !sidebar) return null` (`agentHost.ts:209-211`) where `sidebar = hostOf(root, 'sidebar')`. Adds `tour: tourReadout(root)` (`tourHost.ts:180-184`), which reads `slotOf(root)` (`tourHost.ts:40-45`, gated on `slot.reporter === root.session.reporter`) and returns `{ at, status, steps } | null`. Pure read; installs no principal and executes no tour step or write. |
| `web/src/app/fk/root/agentHost.ts:231`, `panelOf` | `no modeled effect` | **Agree** | Removes screen-local tour lookup and `tour` field from the returned panel summary. Pure presentation selector; no commands or session/write transitions. |
| `web/src/app/fk/root/agentHostState.ts:137`, `observeScreen` | `no modeled effect` | **Agree** | Calls `observeTour(screenRoot, { key, message, before, after, sender })` (`tourHost.ts:136-146`) before `hostOf(root, key)` and `leaseOf(root, key)`. `observeTour` checks `tourOf(root)` (`slot.reporter === root.session.reporter`), `leaseOf(root, key)`, and `currentScreen(tour) === key`, then runs pure `advanceTour` and updates only `root.tour` via `withTour`. It returns `Model` only (no commands, no message replay, no `apply`). `hostOf` and `leaseOf` then run on the same `session`, `agent`, and screen leases as before. |
| `web/src/app/fk/root/program.tsx:55`, `startApplication` (`307-308`) | `no modeled effect` | **Agree** | Passes `agentTour` as the fourth argument to `combineAgents` (`screensAgent.ts:14-42`), which only wires `checkTour` and `proposeTour`. Principal binding, retirement, `rootReleaseBarrier`, navigation departure, and disposal (`program.tsx:66-235, 338-392`) are untouched. |
| `web/src/app/fk/root/program.tsx:280`, `screenAgent` (`280-293`) | `no modeled effect` | **Agree** | Removes per-screen `tour` and `showTour` options from `pageAgentOf`. Domain calls (`BridgeEvent.Agent`) and secret notifications (`BridgeEvent.AgentSecretFilled`) keep their existing generation/lifetime capture and root guards (`update.ts:270-271`, `agentHost.ts:175-194`). |
| `web/src/app/fk/root/program.tsx:297`, `agentTour` (`297-305`) | `no modeled effect` | **Agree** | Synchronous callback (no `await`): calls `tourAnswer(current, plan)` (`tourHost.ts:169-177`) to dry-run the plan and build `dryRunView` from `current`, captures `lease.generation` and `lease.lifetime` of the first step's screen from `current`, and if `show && lease` dispatches `BridgeEvent.AgentTour({ generation: lease.generation, lifetime: lease.lifetime, plan })`. `update.ts:272` routes this to `proposedTour`, which re-checks `hostOf`, `lease.generation`, and `lease.lifetime` before installing only `root.tour`. |

## Property check

- `IntentMatchesActor`, `NoStaleSend`, `NoStaleRefusal`, `ReleaseBeforeReentry`, `NoReopenRetiredGeneration`, `SocketIdentityStable`, and credential admission (`OnlyCapturedCredential`, `CredentialValidAtAdmission`, `EachTransactionChecks`, `CheckUsesWriteClient`, `AllocationHasAdmission`, `RollbackNeverPublishes`, `CredentialWireContract`): all remain preserved under the existing model abstractions and boundaries. No covered change introduces an `await`, a new write or socket transport, or a session/generation lifecycle change.

## Verdict

**APPROVE the rebind** (moving the sync marker from `38965cba` to `32386683` is safe).
