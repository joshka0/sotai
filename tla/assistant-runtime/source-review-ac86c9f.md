# Bedrock layer 3 fix round 5 review

Reviewed product: `5e4d75332e38ee997addc4af10db506e140d68a8`.
Fix-round-5 checkpoint: `ac86c9f3f29c00fc96b1489ec056400151b56d14`.
Prior runtime and fence sync: `b5b144f71e6c8d395b883e53f7dab4c2710030b3`.
[The fix-round-4 review](source-review-c0cc24a.md) retains both failures.

## Guard the actual COMMIT

`pool.ts:74` now checks abort immediately before the one-statement tool
transaction sends COMMIT. The check and start share one synchronous step.
An aborted call throws into the helper's ROLLBACK. Its outer promise stays
tracked through the helper; a writable COMMIT is also tracked inside it.
Explicit pool and authorization transactions retain their existing guards.
READ ONLY SELECTs remain untracked and cannot write durable application rows.
NOTIFY delivery and remote side effects remain outside these projections.

The original autocommit projection uses `AutocommitChecksAbort = TRUE` again.
Its replay passes 684 states at depth 13, with two temporal branches.
The old false-guard trace remains unchanged in the receipt directory.

## A cap bounds the reply

`RunWrites.settled()` again waits without a cap until its tracked set is empty.
`executeRun` aborts before that await, then calls `endSteps` and its terminal
handler. `discardRun` emits, settles and removes the run only from the same
fulfilled wait. The false-return branch, drain helper and late-error branch
from fix round 4 are removed. The old cap-return action is therefore no
longer source-reachable; its saved failing trace is retained.

The original ToolWrites projection matches this order without any changed
action or property. Its replay passes 684 states at depth 13, with two
response branches. `NoWriteCommitsAfterTerminal` remains absolute for every
terminal outcome. Off keeps its six-second bound; removal keeps ten seconds.
A reply deadline returns failure and does not make a terminal event possible.

## Stop answers

`runs.ts:345-352` aborts a live owned run, then races its `donePromise` against
`RUNTIME_SHUTDOWN_MS`. A pending run answers 503 with
`ASSISTANT_SHUTDOWN_INCOMPLETE` at 6,000 ms. An unknown or foreign run answers
false immediately. The model starts with one known owned run.

`StopDrain.tla` has one run and one tracked write. A stop can arrive before,
during or after write settlement and normal termination. The source-bound
clock edge atomically expires the reply at 6,000 ms. It never clears pending
writes, emits a terminal event or removes a run. Terminal emission waits for
write confirmation. `StopAnswers` checks that the deadline leaves no pending
reply, every pending Stop eventually answers, and no unconfirmed write yields
a successful terminal event.

TLC names the safety conjuncts `StopWithinBound` and
`SuccessfulTerminalConfirmed`. Two required mutants exercise each independent
part: a missed deadline and a premature successful terminal. Their expected
invariant exits are 12. Liveness is checked in the same temporal property.
No existing property, mutant, configuration or actor bound changes.

The model reads the 30,000-ms tool statement default directly from
`runWrites.ts`, as it reads the old timer defaults. There is no drain-cap
constant. The clock has the two values zero and the source Stop deadline;
it does not enumerate milliseconds or prove native timer scheduling.

## Storage assumption

ADR 0016 records the coordinator's contract: each tracked promise eventually
settles with confirmed COMMIT, rollback or error. Statement and lock timeouts
and connection keepalive support that operational assumption. `WriteSettles`
has weak fairness in the Stop projection. The original ToolWrites safety
projection does not need this fairness and remains unchanged. Neither model
turns a reply timeout into storage confirmation. A blocked write may outlive
Stop, Off and removal's bounded failure responses.

The new Stop projection passes 38 states at depth 8. The deadline mutant
fails `StopWithinBound` at depth 3 (10 states). The terminal mutant fails
`SuccessfulTerminalConfirmed` at depth 4 (13 states). Exact inputs, logs and
actual exits remain in `receipts/c0cc24a-rebind-2/fix5-projections/`.

## Other source changes and scope

The fix-round-4 shared reads filter public metadata/tags, count readable pages
and classify hidden link targets as unresolved. They issue SELECTs and change
no queue, row fence, COMMIT or terminal step. Their security behavior is
source review, outside these concurrency state spaces. The personal-row
fence still requires its own complete sync check.

The new native regression tests, report and ADR are read as source context.
They are not executed here. This task changes no product code or native test
and starts no Docker gate. Source review, formal checks and live acceptance
remain separate evidence levels. Full source and mutant checks must pass
before either sync marker advances, then each complete checker must exit 0.

## Fix round 6 reply code

`5e4d753` changes only the removal deadline in covered source. It now sets
`ASSISTANT_SHUTDOWN_INCOMPLETE` explicitly. `HttpError` has no default code;
the central handler includes the code when set. Stop, Off and removal now
use the same refusal code. The added removal test is read but not executed.
This changes no concurrency action, timer value or model bound.

The Stop projection samples cancellation at execution return. A later Stop
during write drain keeps that captured outcome; its reply is still bounded,
and every terminal still waits for write confirmation. The initial focused
38-state result predates this refinement. Its current focused rerun and the
final full checker are required before sync acceptance.

The full pre-sync checker passes 16 instances and 33 mutants, then exits 2
for drift. Its copied Stop module predates the cancellation-capture
refinement. The refined module passes 48 states at depth 8; both mutants
fail the intended conjuncts again (11 states/depth 3 and 14 states/depth 4).
Every other model, configuration, checker and binding input remains
byte-identical. Those complete checks precede sync advancement to `5e4d753`.
The complete synchronized result is recorded below.

## Final synchronized result

The complete checker exits 0 and reports in sync with `5e4d753`: all
16 source instances pass and all 33 mutants are caught. StopAnswers explores
48 states at depth 8 and completes one temporal branch. Both main runtime
instances explore 4,467,026 states at depth 26 and finish three branches.
Every old module/configuration remains byte-identical. Exact final model,
configuration, checker and binding inputs match root. The checker releases
its lock; its scratch is removed after saving logs and confirming JVM exit.
No product, native, Docker or live acceptance is claimed.
