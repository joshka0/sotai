# User removal fence and terminal status

## Content ingest fix round 3, 2026-10-29

Reviewed source and sync: `628c348472424762efff4fe4ed85726a57d22285`.
[The source review](source-review-628c348.md) follows the moved text-page
writer and metadata path selection. Coverage follows both implementation
files. Their writes keep the active authorization client and original fences.
No model, property, configuration, mutant or bound changes.
The complete baseline passes two instances and catches all 12 mutants,
then exits 2 for source drift. The full synchronized rerun exits 0.
Both instances pass and all 12 mutants are caught, in sync with `628c348`.
MC checks 384,396 states at depth 36 with eight temporal branches.
Recovery checks 88 states at depth 12 with four temporal branches.
Raw logs and exact inputs remain in `receipts/628c348-rebind-3/`.
The checker keeps two workers, private Java tmpdirs and its whole-run lock.
Import deadlines and native cancellation are outside this fence model.


## Content ingest fix round 2, 2026-10-29

Reviewed source and sync: `6a1d61a189e0a6d78502035b129530ef319a7201`.
[The source review](source-review-cf0b5c0.md) maps the changed completion and
shared metadata helper. Queue and row-lock order remain unchanged.
The baseline passes both instances and catches all 12 mutants, then exits 2
for source drift. The first rerun exits 0 at the source-equivalent `cf0b5c0`.
The final locked rerun exits 0 and reports in sync with `6a1d61a`: both
instances pass and all 12 mutants are caught. `MC` checks 384,396 states at
depth 36; `Recovery` checks 88 states at depth 12. They complete eight and
four temporal branches respectively. The checker releases its
lock; its scratch is removed after saving raw logs and exact inputs.
All model inputs, properties and finite bounds remain unchanged.
Receipts: `receipts/cf0b5c0-rebind-2/`. The checker keeps two workers,
a 1.5 GiB heap and private Java temporary directories.


## Content ingest rebind, 2026-10-28

Reviewed source and sync: `f387c0ab25a2bbe345cb985807fc5066a1c3a114`.
The full synchronized rerun exits 0. All 2 instances pass and
all 12 mutants are caught. Bounds and properties remain unchanged.
[The source review](source-review-f387c0a.md) maps each changed dependency.
Raw logs, input hashes and per-mutant states are retained under
`receipts/f387c0a-rebind/`. State counts are separate projections; do not add them.

| Instance | Distinct states | Depth |
| --- | ---: | ---: |
| `MC.cfg` | 384,396 | 36 |
| `Recovery.cfg` | 88 | 12 |

## Whole-checker lock, 2026-10-29

The checker claims `.run.lock` before copying inputs or starting Java.
A concurrent invocation exits 1 and keeps the owner's inputs and lock.
Normal exit releases the lock. If a killed shell leaves a lock, check the
process owner before removing it. Private Java temporary directories remain.
All five active TLA checker scripts now use a whole-checker lock.

## Checker isolation, 2026-10-28

Each TLC invocation uses a fresh `java.io.tmpdir` below `.run/`.
TLC extracts standard modules there and deletes them when its JVM exits.
A shared temporary directory caused parser failures in concurrent baseline
runs, including missing `FiniteSets.tla` and a parser NullPointerException.
Those exit-150 runs do not count as caught mutants. Their logs remain in
`receipts/f387c0a-rebind/baseline/`. The isolation changes no property or bound.
The checker uses two workers, one GC thread and a 1.5 GiB heap. It checks
temporal properties on the complete graph with `-lncheck final`.

## Layer 3 fixes 5 and 6, 2026-10-29

Reviewed product: `5e4d75332e38ee997addc4af10db506e140d68a8`.
[The source review](source-review-ac86c9f.md) maps the actual COMMIT guard,
uncapped write settlement and the removal reply code. No personal-row fence
transition changes. The baseline passes both instances and all 12 mutants,
then exits 2 for source drift. The full final rerun exits 0 and reports in
sync with `5e4d753`. Both instances pass and all 12 mutants are caught.
Its owner lock releases, and scratch is removed after saving exact inputs.

Every old module, configuration, property, mutant and bound stays unchanged.
`MC.cfg` checks 384,396 states, depth 36 and eight temporal branches.
`Recovery.cfg` checks 88 states, depth 12 and four temporal branches.
The statement bound remains 30,000 ms. Stop and Off answer bounded failure
at 6,000 ms; removal at 10,000 ms. Terminal emission and removal of a run
wait for tracked writes, with eventual storage settlement assumed in ADR 0016.
The personal-row model does not prove tool content-write terminal order.

The checker uses one worker and a 1.5 GiB heap. Each Java invocation keeps
its private temporary directory. The new `.run.lock` rejects another checker
before any input copy; the failed claimant keeps the owner's lock and inputs.
Receipts: `receipts/c0cc24a-rebind-2/`.

## Historical Layer 3 final review, 2026-10-29

Reviewed source and sync target: `b5b144f71e6c8d395b883e53f7dab4c2710030b3`.
[The final source review](source-review-5773fa5.md) includes the read-drain
and U11 fixes. No personal-row fence transition changes.
Pre-sync: both instances pass and all 12 mutants are caught; checker exit 2.
`MC.cfg` has 384,396 distinct states, depth 36 and eight temporal branches.
`Recovery.cfg` has 88 distinct states and depth 12.
The synchronized rerun exits 0, including source sync. Both instances pass
and all 12 mutants are caught. States, depths and input hashes match.
Receipts: `receipts/5773fa5-rebind/`. The checker uses one worker,
a 1.5 GiB heap and private Java temporary directories.

## Historical Layer 3 fix round 1 review, 2026-10-29

[The source review](source-review-506e38f.md) maps seven covered changes at
`506e38f`. The reviewed docs and sync target are
`2408f574f3b2a986b40f3483b184fbfe44e11e92`.
The unchanged-model pre-sync run passes both instances and all 12 mutants,
then exits 2 only for the old marker. The final rerun is retained under
`receipts/506e38f-rebind/`. This checker uses one worker to fit the CPU budget;
the heap, temporal checks, properties and finite bounds remain unchanged.
Every TLC invocation retains its private Java temporary directory.
The separate runtime model finds an explicit live-room flush outside the run
scope; no runtime acceptance follows from this personal-row fence.

## Bedrock layer 3 review, 2026-10-28

The [independent source review](source-review-bedrock-l3.md) verifies the
five covered changes since `e169d87`. The sync marker remains the reviewed
product source `a74d65d8f099c943e90403bd5d3de75a6f1600c0`.
Both baseline and final rerun exit 0. Both instances pass; all 12 mutants are caught.
The new COMMIT guard adds possible rollbacks; it changes no modeled lock order.
The public runtime field stays inside the same fenced conversation insert.
Every original configuration, property and bound remains unchanged.

Each TLC invocation now uses a fresh `java.io.tmpdir` below `.run/`.
TLC extracts standard modules there and deletes them when its JVM exits.
Private directories prevent another JVM from deleting those modules.
The final checker uses a 1.5 GiB heap, two workers and one GC thread.
It checks all temporal branches on the complete graph with `-lncheck final`.
Receipts are under `receipts/bedrock-l3-rebind/`.

This personal-row fence does not prove tool writes end before run terminal.
The separate runtime projection records that Layer 3 source failure.

This model checks ADR 0014 and amendment 1. The amendment admits one
content-free terminal update for a run whose owner is disabled or removed.
Restart recovery can make that update. Every other personal write keeps the
original fence.

Run `bash tla/user-removal-fence/check.sh` from the repository root.
The script checks the model, then all mutants, then the source binding.
Exit **2** is required while the amendment binding is `pending`. A passing
model is a design result, not evidence that the product implements it.

## Verified result, 2026-10-27

TLC 1.7.4, two workers. `bash tla/user-removal-fence/check.sh` exits **2**
after both instances pass and all **12 mutants** are caught. The final
failure is the required pending source binding. No product pass is claimed.

| Instance | Generated states | Distinct states | Depth | Result |
| --- | ---: | ---: | ---: | --- |
| `MC.cfg` | 1,809,505 | 384,396 | 36 | Pass |
| `Recovery.cfg` | 166 | 88 | 12 | Pass |

Mutant searches stop at their named violation. Counts can vary with worker
scheduling. Every result below comes from the final run's TLC log.

| Mutant | Distinct states | Result |
| --- | ---: | --- |
| `check-then-lock` | 15097 | Caught |
| `delete-before-lock` | 10345 | Caught |
| `queued-lock-before-queue` | 381 | Caught |
| `recovery-writes-message` | 168 | Caught |
| `removal-locks-all-users` | 1195 | Caught |
| `run-store-unfenced` | 10902 | Caught |
| `terminal-update-refused` | 44 | Caught |
| `terminal-updates-twice` | 84 | Caught |
| `terminal-writes-text` | 26 | Caught |
| `unqueued-enters-queue` | 599 | Caught |
| `write-before-fence` | 3426 | Caught |
| `write-without-share-lock` | 10419 | Caught |

## Protocol and properties

The original user lock and authorization queue actions are unchanged.
`coreVars` holds their state. Each original action leaves the added terminal
state unchanged. The original invariants and liveness properties remain in
`MC.cfg`.

The run row starts nonterminal. A normal finisher and restart recovery can
both observe that state. `CommitTerminal` atomically checks that the row is
still nonterminal, then updates status fields once. A losing caller writes
nothing. This is an atomic conditional update, not a read followed by an
unconditional update.

| Property | Meaning |
| --- | --- |
| `TerminalStatusOnly` | The terminal update contains only status, timestamps and a failure category. |
| `AtMostOneTerminalUpdate` | At most one caller changes the row to terminal. |
| `RemovedRunEventuallyTerminal` | After removal, the row eventually becomes terminal. |
| `NoRunStoresAfterRemoval` | Normal execution and recovery never store a message after removal. |

`StatusFields` names abstract permitted fields. It does not add a database
column or prescribe its name. The implementer must bind the actual SQL
columns, conditional update and recovery path in the verification skill.

## Bounds and assumptions

The main instance has one target user, one other user, four personal writes,
one run, one removal, and at most one removal rollback. One write of each
user uses the authorization queue. Two terminal callers can race. Each
caller attempts the terminal update at most once. The new mutants use no
extra personal writers and no removal rollback to isolate the new steps.
`Recovery.cfg` has only the recovery caller, one run and one removal, with no
extra writers or rollback. Its liveness cannot depend on normal completion.
The refused-terminal mutant uses that recovery-only bound.

Weak fairness assumes that queued database work progresses and that storage
eventually becomes available. The model cannot promise terminal persistence
during permanent database failure. The recovery caller represents an orphan
after its old execution stops. It does not resume inference or replay a
message. OS crash timing and database recovery internals are outside this
model. The lock model still assumes PostgreSQL READ COMMITTED semantics.

One run is a bounded representative. This is not an unbounded proof over all
users and runs. A source implementation must make the terminal condition
local to each run ID.

## Mutants

| Mutant | Required failure |
| --- | --- |
| `check-then-lock` | `NoPersonalRowAfterRemoval` |
| `delete-before-lock` | `NoPersonalRowAfterRemoval` |
| `queued-lock-before-queue` | `NoDeadlock` |
| `removal-locks-all-users` | `UnqueuedOtherNotBlocked` |
| `run-store-unfenced` | `NoRunStoresAfterRemoval` |
| `unqueued-enters-queue` | `NoDeadlock` |
| `write-before-fence` | `RefusedWritesWriteNothing` |
| `write-without-share-lock` | `NoPersonalRowAfterRemoval` |
| `terminal-writes-text` | `TerminalStatusOnly` |
| `terminal-updates-twice` | `AtMostOneTerminalUpdate` |
| `recovery-writes-message` | `NoRunStoresAfterRemoval` |
| `terminal-update-refused` | `RemovedRunEventuallyTerminal` |

The source binding is
[verify-user-removal-fence](../../.claude/skills/verify-user-removal-fence/SKILL.md).
The runtime ordering check is separate in `tla/assistant-runtime/`.

Final synchronized rerun: exit 0. Both instances pass and all 12 mutants
are caught. State counts and depths match the pre-sync run.
