# Source review at 34d9499

Reviewed source: `34d94995490d422b04f1d871f2705e9c8a8193d9`.
The covered source diff from `be9c765` changes only `runs.ts` and its focused
test. This task changes no product code or E2E tests.

## Terminal signal boundary

Commit `b9c764e` adds `endSteps` at `runs.ts:270-272`. It calls
`run.abort.abort()` without yielding. Each terminal entry calls it after the
removed-run guard and before flushing or terminal I/O:

| Entry | Abort | First storage await |
| --- | --- | --- |
| `finishDone` | `runs.ts:276` | `runs.ts:281` |
| `finishCancelled` | `runs.ts:294` | `runs.ts:297` or `302` |
| `finishError` | `runs.ts:310` | `runs.ts:317` |

A message-save failure reaches `finishError` with the same aborted signal.
The removal path has its own abort at `runs.ts:337`; removal remains outside
this runtime model and has a separate fence model.

`executeRun` tests the outer signal before selecting completion or
cancellation at `runs.ts:253-258`. The completion outcome therefore reads the
signal before `endSteps` aborts it. The model preserves that order.

`EndStepsBeforeTerminal = TRUE` sets the abort bit in `BeginComplete`,
`BeginCancel`, `BeginError`, and `SaveFailed`. It does not postpone the abort
to `TerminalSaved`. The other positive binding constants remain unchanged.

## Saved counterexample

The round 2 receipt `receipts/be9c765/Cursor.txt:241` starts a callback after
terminal storage, settlement, and Off. The old run signal is still live.
The unchanged model reproduces that failure at the new source before this
verification update: `check.sh` exits 1 with TLC exit 12.

The revised model retains the queued callback after adapter return and full
settlement. A terminal entry now sets the abort bit before storage begins.
`CursorCallbackStart` uses the same signal guard as the shared tool handle,
so the late callback cannot start its tool. The SDK delivery schedule remains
conservative; no SDK quiescence assumption is added.

Source guard chain:

- `runtime.ts:65` combines the run and deadline signals.
- `cursorTools.ts:22-23` delegates callbacks to the shared tool handle.
- `tools.ts:232` uses `raceAbort` before local tool dispatch.
- `runtimeErrors.ts:36-38` checks the signal and calls the work in one tick.

## Other source bindings

Revision adoption, cold-read listeners, effective PUT shutdown targets,
unsettled-run policy aborts, and unsettled-run shutdown snapshots match the
round 2 review. The relevant locations are unchanged except for added lines
in `runs.ts`: policy abort is now line 412, shutdown snapshot line 417,
settlement lines 329-330, and Stop lines 388-392.

No property or declared bound changes. `missing-terminal-abort.cfg` reverses
only the new binding and must reproduce `NoStepAfterOffOrAbort`. It joins the
nine existing mandatory mutants. Timer defaults remain read from source for
every run configuration.

The full bound gate exits 0. All eight source instances pass and all ten
mutants are caught. Results are recorded under `receipts/34d9499/`.
The sync commit is the reviewed source `34d9499`.
