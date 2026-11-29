# Source review at 564040f

The reviewed tree is `564040f5ce60d6d355fe41740b23ce33f15597c6`.
This review changes no product code.

## Abort checks

| Boundary | Source | Binding |
| --- | --- | --- |
| Cursor send | `cursorRuntime.ts:170-181` calls `raceAbort` with a start function. | `CursorChecksBeforeSend = TRUE` |
| Bedrock send | `bedrock/turn.ts:80` passes its send as a start function. | The model checks the signal before Bedrock sends. |
| Bedrock tool | `bedrock/turn.ts:111-114` yields after checkpoint; `tools.ts:232` rechecks before dispatch. | `ToolChecksBeforeCall = TRUE` |
| Cursor callback | `cursorTools.ts:22-23` delegates to that same guarded tool handle. | `ToolChecksBeforeCall = TRUE` |
| Atomic start | `runtimeErrors.ts:36-38` checks `signal.aborted`, then calls `start()` without yielding. | The guard and outbound step are one action. |
| Fixed selection | `runtime.ts:67-70`, `bedrock/turn.ts:142` use the admission selection. | `FreezeProvider = TRUE` |

The original missing-start-check counterexample is fixed at these boundaries.
A setup helper or an already-started MCP operation may continue internal work.
The model checks the app's outbound call starts, not internal SDK or MCP work.

## Model changes required by source

| Source | Required order in the model |
| --- | --- |
| `runtimePolicy.ts:38-46` | A cold SELECT snapshots a row and later assigns cache without a revision check or listener. |
| `runtimePolicy.ts:72-82`, `server/db/pool.ts:59-61,82-84` | Row updates serialize; pooled replies can arrive later and replace cache in another order. |
| `runs.ts:173-175` | Registration and the cached-runtime comparison are synchronous. |
| `runs.ts:252-257` | The outer abort is checked before the asynchronous message save. |
| `runs.ts:269-277` | Message save, status assignment, terminal save, and event emission are separate phases. |
| `runs.ts:280-308` | Cancellation and error saves also yield before emission; error persistence failure is caught. |
| `runs.ts:311-317` | The done promise resolves after emission. |
| `runs.ts:396-398` | Policy listeners abort only rows whose in-memory status is still running. |
| `runs.ts:401-408` | Shutdown snapshots only running rows, then awaits their captured done promises or a timer. |
| `cursorRuntime.ts:187-208` | Abort can settle the adapter while queued SDK callbacks remain; the shared tool handle still checks the signal. |

## Evidence for the previous model

Commit `555e3f83600fcf06ea2c08eb11552dfbc9997069` introduces the model and its
historical receipt. Its README explicitly leaves cold reads, concurrent
updates, callbacks, and asynchronous terminal saves unfinished. ADR 0016
requires Off to close admission, checks before outbound steps, fixed model
selection, and a bounded shutdown answer. The fix commit
`b67c1c8ebc9f5e1de77755342c34b378ed513e84` changes `raceAbort` to a start function.
The implementation report is a claim; the table above binds directly to code.

The brief forbids delegation. Source history, ADR 0016, the design, and fleet
memo `72389+1` supply the local reasons. Issue and error trackers are not
needed to decide the explicit runtime-order contract in this brief.

## Abstraction

The monitor keeps the newest observed policy revision. A fresh cold read of a
newly committed On setting can establish that policy before its PUT reply. An
older read cannot roll the monitor back. The cache still follows actual source
assignments. This distinction prevents a false Off counterexample for a fresh
On read and detects stale admission after Off.

Cursor has one app-level send and separate queued tool callbacks. Bedrock has
the explicit model/tool loop. The main bound permits three outbound starts,
including a Bedrock model/tool/model sequence. Completed request-local values
are discarded after their last use; pending read and UPDATE values stay intact.
Model status names `complete` and `stopped` stand for source `done` and
`cancelled`. IO error details and content are not model state.
