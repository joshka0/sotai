# Source review at 51d1b17

Reviewed source: `51d1b1768eaf7d4ecc8d0569fd6cc09a18301365`.
Product change: `9e8e0f9`. Result: source counterexample, not a synchronized pass.
No product code or E2E test changes here.

## Provider quiescence and settlement

`executeRun` awaits the adapter at `runs.ts:224-260`. It reads cancellation
before calling `endSteps` at `runs.ts:262-263`. That function aborts the run
signal and resolves `quiescedPromise` synchronously (`runTerminal.ts:21-25`).
Terminal storage starts later. All three outcomes share this boundary.

Admission captures unquiesced runs and awaits their quiesced promises
(`admission.ts:34`, `runDrain.ts:38-39`). Registration inserts the new run
and checks the exact admitted revision and fresh unquiesced registry without
yielding (`runs.ts:183-186`, `runDrain.ts:15-17`). A held terminal save alone
cannot reject admission or registration under the current revision.

`RuntimeSwitch.Outside` now means other-runtime provider work that has not
quiesced. `Return` sets quiescence before either `Settle` or
`TerminalWriteTimeout`. Existing predicates retain their names and monitors.
Their drain boundary now matches the source's quiesced promise.
Provider overlap remains forbidden while either adapter is unquiesced.
`QuiescentAdmissionEnabled` checks the successful continuation with `ENABLED`.
No fairness or storage completion is needed for this availability check.

`Publish` still aborts every unsettled other-runtime run, including runs in
terminal storage (`runDrain.ts:10-12`). The two-run model preserves this
separate done condition. Progress callbacks still require the runtime's
open predicate (`runtime.ts:65-77,89-91`). Queued tool callbacks still use
the shared abort guard (`cursorTools.ts:22-23`, `tools.ts:232`,
`runtimeErrors.ts:36-38`). The model permits their delivery after settlement.

Bedrock Agent and public Ask are rejected before the first wait
(`admission.ts:31-33`). This error shape is checked by source inspection.
Request modes are not added to either bounded state space.

## Terminal timeout

`runStore.ts:62-67` binds a 5,000 ms default and recognizes PostgreSQL 57014.
Message writes pass this option at `runTerminal.ts:49,72` and `store.ts:233-241`.
Fenced terminal updates pass it at `runStore.ts:90`. Content-free updates
set it at `runStore.ts:106-112`. The personal-data fence installs it before
the user lock (`server/auth/personalData.ts:13-21`).

A timeout reaches `abandonTerminalSave` at `runTerminal.ts:33-41`. It sets
`storageFailed`, selects error, emits one terminal event, resolves done,
and deletes the registry entry. These operations do not yield.
Each caller returns after abandonment; `finishError` also rejects an already
settled run. The main model retains the run object after registry removal
because queued callbacks and captured shutdown references can retain it.

The timeout action can occur during either message or terminal persistence.
It records the outbound step count. `TimeoutSettlesOnce`, `TimeoutEvictsRun`,
and `NoStepAfterTerminalTimeout` check settlement, eviction, and later starts.
The two-run callback monitor checks `NoPublishAfterTerminalTimeout` for all
four callback kinds. Terminal error emission is required and is not progress.

Shutdown still captures unresolved done promises, not quiesced promises
(`runDrain.ts:47-49`). Its captured references survive registry removal.
`ShutdownSuccess` checks the source's `storageFailed` flag. Its monitor checks
the independent stored outcome. This distinction exposes the failure below.

## Source counterexample

The brief requires a successful runtime PUT only after its terminal saves
land. A non-timeout terminal write rejection violates that requirement.

| State | Model action | Source order |
| --- | --- | --- |
| 1 | Initial | Cursor selected; no registered run. |
| 2 | `ReadAdmission` | Admission retains Cursor and its revision. |
| 3 | `Register` | Registration accepts the current revision. |
| 4 | `BeginError` | Adapter setup throws; `executeRun` quiesces and enters `finishError`. |
| 5 | `StorePolicy(off)` | PUT stores Off. |
| 6 | `PublishPolicy` | Policy adoption aborts runs synchronously. |
| 7 | `ShutdownSnapshot` | PUT captures this run's unresolved done promise. |
| 8 | `TerminalSaveRejected` | `dbFinishRun` rejects with a code other than 57014; `finishError` logs, emits, and settles. |
| 9 | `ShutdownSuccess` | Done resolves; `storageFailed` remains false, so PUT returns success. |

`runTerminal.ts:99-108` handles the rejection without recording storage
failure. The flag starts false at `runs.ts:177`. `runDrain.ts:49` therefore
accepts the captured run. `runtimeRoutes.ts:39-42` returns the saved policy.
The terminal row was not stored. For example, a failed terminal transaction
can roll back after a connection error while another database connection
successfully stores the policy change. No permanent hang or shared user is
required. Event callbacks do not need to throw.

`Cursor.cfg` fails `ShutdownRejectsFailedStorage` with TLC exit 12 at depth 9:
5,281 generated states, 2,413 distinct states, and 959 queued states.
The full checker exits 1 before later instances, mutants, or sync.
This is a product result against the brief, not a parser or fixture failure.
No property, expected mutant error, or existing bound is reduced.

The timeout-only exploration initially omitted this rejection branch.
Its partial results are not certification. The corrected model retains
`persisted` independently from `storageFailed` and models the caught rejection.
Sync stays at `7f4e0e8`. The coordinator must resolve the product behavior.

## Storage assumptions

The former temporal model required successful or rejected database completion.
The revised fairness assumption permits storage success or the statement
expiry continuation. A lock-blocked statement no longer needs to succeed.
Cancellation, rollback, and delivery of the rejection must still complete.

This is a per-statement timeout, not a five-second bound for a whole finish.
`withConversationWrite` reads its owner before installing the timeout
(`server/auth/personalData.ts:30`). Pool checkout and BEGIN also precede it
(`server/db/pool.ts:91-94`). No application checkout timeout is set at
`server/db/pool.ts:30`. Outer transactions own their own bounds.
These steps, network failure detection, and rollback retain eventual-completion
assumptions. No permanent-IO-hang or elapsed-time guarantee is added.

The main model now uses weak fairness for each storage phase's success or
timeout alternative. The same terminal-event and shutdown temporal properties
remain configured. The two-run projection still uses no fairness.

## Bounds and scope

All earlier source bounds remain unchanged: one run, two policy writes,
two cold reads, and three outbound starts in the main instances; two runs,
two adoptions, and one provider start per run in the two-run instances.
Both initial provider directions remain permitted. Ask, Agent, idle, shutdown,
and terminal-statement defaults bind from source on each run.

Source review includes the full covered product diff since `7f4e0e8`, the
moved modules, the personal-write helper, and its transaction binding.
The verify skill now covers those moved files and helpers.
SDK internals, remote cancellation, billing, user removal, process exit,
restart recovery, replay, and live-service behavior remain outside this proof.
The separate removal fence model is not changed.
