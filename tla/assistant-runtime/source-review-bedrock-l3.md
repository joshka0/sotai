# Bedrock layer 3 tool-write review

Reviewed product: `a74d65d8f099c943e90403bd5d3de75a6f1600c0`.
Runtime sync remains `c3cc007c5326f0440bb793a602a37da8eb369098`.
Source commits: `531f376` (full Ask tools), `73314ae` (Agent and COMMIT
guard), and `a74d65d` (public Ask). The named product report has no Layer 3
section at review time. Source commits are the ground truth. The implementer
owns dirty handoff and ADR changes; this task does not edit them.

## Confirmed write contract

The operator confirms these three safety properties:

1. No COMMIT starts after the run's signal aborts, including Off, runtime
   switch, removal, Stop and deadline. The signal check and COMMIT start are
   one synchronous step. An earlier COMMIT may finish after abort.
2. Every earlier COMMIT finishes before the run emits its terminal event.
3. Off and removal report success only after affected COMMITs finish or roll
   back. The existing six-second and ten-second response bounds remain.

Each property has a mandatory mutant. The new projection adds one run and
one tool transaction without changing the bounds of either earlier module.
It does not multiply the cache, storage and two-run projections together.

## Covered drift

| Source | Change | Model effect |
| --- | --- | --- |
| `assistant/admission.ts`, `shared/assistantRuntime.ts` | Remove the Bedrock Agent/public refusal. | Write-capable turns now need the new COMMIT lifecycle projection. Existing admission and revision order remain. |
| `assistant/bedrock/turn.ts` | Offer the shared filtered tool set, Agent mode and public Ask. | The abort guard, ordered calls, frozen provider and no-retry loop remain. Tool writes may outlive cancellation. |
| `assistant/tools.ts` | Run each tool in `runWrites`; drain started COMMITs after cancellation. | `CommitStart`, `CommitComplete`, `Rollback` and `ExecutionReturn`. |
| `db/runWrites.ts` | Check abort and start COMMIT synchronously; retain its promise. | A pending COMMIT can finish after abort, but normal terminal waits for it. |
| `db/pool.ts`, `authorization/store.ts` | Wrap existing COMMITs with the run-write guard. | Rollback remains possible. The guard does not add a user lock or a queue. |
| `assistant/publicRoutes.ts`, `assistant/store.ts` | Keep public conversations in their selected runtime; add runtime to the fenced insert. | No new terminal or lock order. Public runs remain Ask-only. |
| `assistant/routes.ts`, `assistant/cursorRuntime.ts` | Adjust admission and prompt signatures. | No change to modeled admission, send or cancellation order. |
| `docs/adr/0016-assistant-runtime.md` | The dirty Layer 3 amendment describes shared tools and guarded commits. | Read as context only; it is not committed source acceptance. |

New covered paths include `runWrites.ts`, the authorization transaction and
removal code, and the page-content write path. These dependencies determine
whether a content COMMIT can overlap user removal.

## Source counterexample 1: terminal precedes COMMIT completion

`ToolWrites.cfg` fails `NoWriteCommitsAfterTerminal` at depth 6.
TLC exits 12 after 89 distinct states. The full checker exits 1.

| Step | Source binding |
| --- | --- |
| `ToolStart` | `server/assistant/tools.ts:235` starts the MCP tool inside `raceAbort`. |
| `CommitStart` | `server/db/runWrites.ts:60-62` starts COMMIT and retains its promise while the signal is open. |
| `RemovalCommit` | `server/authorization/removeUser.ts:39-45` commits removal, then calls `cancelRemovedUserRuns`. |
| `RemovalDiscard` | `server/assistant/runs.ts:275-285` aborts, emits `stopped`, settles and removes the registry entry. |
| `CommitComplete` | The earlier asynchronous content COMMIT finishes. `runs.ts:290` has not yet finished awaiting execution. |

This interleaving does not require an impossible lock order. MCP `update_page`
calls `collab.editDocBody` (`server/mcp/pageWrites.ts:101`), then
`storage.writeDocBodyIfChanged` (`server/storage.ts:1300`). That calls
`writePageContent`, which opens an unqueued transaction at
`server/content/pageContent.ts:129`. It holds the page row, not an enabled-user
share lock or the authorization queue. Removal does not delete the page.
It can therefore commit while that page COMMIT is pending.

The new Agent write path in `73314ae` makes the earlier removal-terminal
order unsafe for the new contract. A terminal event can precede the final
write, despite `tools.ts` correctly waiting on that COMMIT in its own path.

## Source counterexample 2: Off reports success before write drain

`ToolWriteResponses.cfg` checks the same source and bound. It isolates
`ShutdownSuccessWaitsForWrites` from the earlier terminal failure.
TLC exits 12 at depth 8, with 205 distinct states.

The trace starts a tool COMMIT. Off aborts the run and captures its reference.
Removal then calls `discardRun`. Its early `settle` resolves `donePromise`
while the COMMIT remains pending. `server/assistant/runDrain.ts:47-49`
returns true, so `server/assistant/runtimeRoutes.ts:46-49` answers success.
A snapshot taken after registry eviction also misses that pending write.

The bound does not repair this trace. Success occurs before either timeout.
Removal itself awaits execution or returns its ten-second failure; the shown
response failure is the concurrent Off request.

## Evidence and status

Raw traces and commands are retained in `receipts/bedrock-l3-rebind/`.
The first mutation-only pass catches 26 mutants. The expanded pass catches
all 28. The five new mutants also pass focused rechecks after the final action update.
The source checker stops on its first failure. The ten original positive
instances have not been rerun in this blocked Layer 3 pass.
Every original configuration and expected mutant failure remains unchanged.
No product fix, E2E edit or Docker run occurs in this verification task.
Do not advance runtime sync before the implementer's checkpoint and full rerun.

## Direct autocommit writes

The same MCP update calls `patchEntryContent` after its guarded body
transaction (`server/storage.ts:1314`). That function awaits a committed-body
read, then starts an autocommit `UPDATE pages_index` at line 1160.
`server/db/pool.ts:58-60` sends the query without the run-write guard.
Abort can happen during the read. The detached tool then starts that write
after abort or terminal. The expanded projection fails
`NoWriteStartsAfterAbort` at depth 4, with 24 states.

`server/audit.ts:13` starts an INSERT without awaiting it. Even normal tool
success can leave that implicit transaction pending. `tools.ts:238` drains
only the cancellation catch path, and no direct query is tracked there.
The autocommit terminal instance fails `NoWriteCommitsAfterTerminal` at depth
6, with 109 states. Both missing start checks and missing drain tracking need
coverage. Two more mutants isolate them, for 28 total mandatory mutants.

The expanded explicit terminal and response projections still fail at depths
6 and 8, with 98 and 238 states. Initial inputs and traces remain in
`before-fix/`; expanded inputs and traces remain in `extended-source/`.
No property, original mutant or old bound is removed.
