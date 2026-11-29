# Source review at f654d68

Reviewed source: `f654d6861bc166899c7a30ae72b85cfe0ccefbe9`.
Outcome: updated verification, product bug. Source sync remains `34d9499`.
This task changes no product code or E2E tests.

## Admission can reuse an obsolete drain result

`Switch.cfg` checks the requested held-cancellation case. Run 1 is already
registered when run 2 requests admission. Both initial providers are checked.
The instance passes 5,928 states at depth 16.

`AdmissionRace.cfg` also permits both admissions to start before registration.
Two policy changes expose a source-valid counterexample. TLC exits 12 for
`NoOverlappingProviders` at state 13. Both runs have started provider calls.
The stopped Bedrock execution has not settled when Cursor starts its call.

| State | Model action | Source step |
| --- | --- | --- |
| 1 | Initial | Cursor is selected. Neither request is registered. |
| 2 | `ReadAdmission(1)` | Request A retains Cursor at `admission.ts:28`. |
| 3 | `Publish(bedrock)` | A PUT adopts Bedrock at `runtimePolicy.ts:40-44,98`. |
| 4 | `DrainSnapshot(1)` | A captures an empty registry at `runs.ts:420`. |
| 5 | `DrainSuccess(1)` | A's empty wait succeeds at `runs.ts:424`. Later IO remains pending. |
| 6 | `ReadAdmission(2)` | Request B retains Bedrock at `admission.ts:28`. |
| 7 | `DrainSnapshot(2)` | B also captures an empty registry at `runs.ts:420`. |
| 8 | `DrainSuccess(2)` | B's empty wait succeeds at `runs.ts:424`. |
| 9 | `Register(2)` | B registers under Bedrock at `runs.ts:174-176`. |
| 10 | `ProviderStep(2)` | B starts ConverseStream at `bedrock/turn.ts:79`. |
| 11 | `Publish(cursor)` | Another PUT adopts Cursor. `runs.ts:412` aborts B. |
| 12 | `Register(1)` | A resumes. Its runtime equals the cache, so `runs.ts:176` accepts it. |
| 13 | `ProviderStep(1)` | A starts `agent.send` at `cursorRuntime.ts:178-188`. B's done promise remains unresolved. |

The source permits every step. `admission.ts:39`, `routes.ts:101`, and
`runs.ts:109,119-133` can delay A after its drain wait. Neither request needs
to share a conversation or user with the other request. Request A retains
its original selection through those awaits. Its stored revision reaches
`dbInsertRun` at `runs.ts:132`, but registration checks only the runtime name.
The second PUT publishes before it awaits shutdown (`runtimeRoutes.ts:37-39`).
It does not block A's continuation. A monotone aborted bit on B prevents new
B calls; that bit does not resolve B's cancellation, terminal IO, or done promise.
For a concrete Bedrock replay, let B reach `finishCancelled` and hold its
`dbFinishRun` at `runs.ts:302` before releasing A. This adds `Return(2)` to
the saved abstract schedule. B remains in `Outside(cursor)` and the same
provider overlap fails. The proof does not require Bedrock's abort delivery
to take seconds. The symmetric initial-provider case permits held Cursor
cancellation at `cursorRuntime.ts:215-224`.

This is a product failure, not an incorrect comparator or an impossible
atomic interleaving. No state bound, invariant, or mutant is weakened.
The guard added in `4208f74` misses this schedule. The runtime-only registration
comparison dates to `a5bca27`. No product fix is attempted here.

The recommended product fix must connect admission, policy revision, drain,
and registration. A drain snapshot cannot remain valid across arbitrary
awaits and a runtime change away and back. The coordinator must choose the
product design and obtain a separate implementation review.

## Cursor operations outside a run

`cursorRuntime.ts:87-97` checks `assertCursorRuntime` after the SDK-load await,
immediately before `Cursor.me` and `Cursor.models.list`. The assertion reads
the cache synchronously at `runtimePolicy.ts:74-76`. Policy publication cannot
interleave between that check and the app-level outbound call.

`ReadOperation` models the earlier policy check and arbitrary SDK/key IO.
`CursorCall` models the final assertion and call as one atomic step. Both
catalog and key check are represented. `CursorOperationsCheckPolicy = TRUE`
binds this order. The mutant disables only that final guard and must violate
`NoCursorOperationOutsidePolicy`. Off and Bedrock both fence Cursor starts.
Work that started before publication is not claimed to stop remotely.

`settingsRoutes.ts:88,129,148` and `sharedKeys.ts:206` preserve policy errors
instead of changing them into catalog or credential failures. These error
shapes are reviewed by source; they are not separate model properties.

## Callbacks after abort or adapter return

`runtime.ts:65-77` computes the combined signal and checks `open` before
text, tool, thinking, or activity callbacks. `runtime.ts:89-91` sets `ended`
before clearing both timers. Terminal entry also aborts the run signal at
`runs.ts:276,294,310`, before terminal storage. The prior main model retains
that terminal-abort binding and its callback mutant.

`Callback` permits delivery after abort, adapter return, or settlement.
`ProgressChecksOpen = TRUE` blocks effects while the execution is closed.
The four callback kinds represent text, progress writes/events, and idle
resets. The mutant removes that guard and violates `NoProgressAfterClose`.
Existing buffered text flushed before the terminal event is not a new
provider callback. Already-issued database writes are outside this callback
projection. The new `status = 'running'` predicate in `runStore.ts:50` is
reviewed by source, not proved by this model.

## Source diff and constants

Every covered product diff from `34d9499` to `f654d68` is read. Revision
adoption, terminal signal abort, Stop, and unsettled shutdown snapshots retain
the prior bindings. The endpoint configuration and turn-wide tool-use ID
changes do not change these concurrency actions. Their endpoint and protocol
correctness are outside this model. Focused product tests are not run here.

`ShutdownMs` now comes from `RUNTIME_SHUTDOWN_MS` at `runs.ts:416`.
The old binder exits 1 with `Cannot bind ShutdownMs: expected one source value`.
That failure is verification drift. The binder now reads the actual value,
6,000 ms. Ask, Agent, and idle remain 300,000, 1,800,000, and 600,000 ms.
Expiry actions prove ordering, not elapsed time.

The full updated gate exits 1 at the source failure, before main source
instances, mutants, or sync. A separate mutation run exits 0 and catches all
13 required mutants. Receipts distinguish this from the interrupted earlier
exploration. No current full-gate pass or live-service result is claimed.
