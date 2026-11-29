# MCP transfer protocol model

## Complete source rebind, 2026-11-16

Reviewed product and sync: `9c964432528c6d4c8f29e6c135337d405d5c7f1b`.
[The complete source review](review-rebind-9c96443252.md) classifies all 1,097
covered file changes since `6b410ecf`: 477 equal ASTs; 1,040 files with no
modeled effect and 57 covered by existing actions. No model change or product
fix is needed. Migration 081 now admits the Entra delegated credential kind.
All six modules, eleven instances, 62 model mutants, four source mutants,
28 frozen expected values and broad source coverage remain unchanged.
The full checker exits 0 and reports `in sync with 9c96443252`: all eleven
instances pass, all 62 TLC mutants and four source mutants are caught.

## Historical advisory binding update, 2026-11-16

[The advisory review](review-advisory-domains.md) records the current seven
PostgreSQL acquisition sites and eight key users at `c956f66d`. Reminders and
Entra use namespaces 590164 and 590165. Startup migration uses bigint
7407712345, in PostgreSQL's separate bigint key space. No new MCP lock step
or cycle was found. Every model, invariant, bound and TLC mutant is unchanged.

The source binding now reads all three other two-int namespaces from their
own declarations. It preserves all 28 frozen expected values. Four mandatory
source mutants change reminders or Entra to either MCP namespace in a private
copy. Both normal and `mutants` commands require rejection of these faults.

The complete 1091-file refinement audit remains unfinished. Entra delegated
MCP callers reach a staging schema that rejects their credential kind.
The unchanged migration reproduces SQLSTATE 23514; PAT and OAuth controls pass.
The old sync marker stays at `6b410ecf`. Exit 2 remains a stale-source result,
not acceptance evidence. The schema fix belongs to a separate product slice.

## Release merge review

The release source is `0386796cbe8addbe667996fd99f0d087bbbc29c9`.
[The release source review](../release-0386796-source-review.md) maps the
merged queue, comments and moved helpers to the existing actions. The
current ingest migration is `061_content_ingest.sql`. Its binding captures
and frozen expected values do not change. Earlier receipts below retain
the source and sync values they checked.


## Content ingest fix round 3, 2026-10-29

Reviewed source and sync: `628c348472424762efff4fe4ed85726a57d22285`.
[The source review](source-review-628c348.md) follows the new import wrapper
and the moved index writers. `withinDeadline` enters the same authorization
transaction after all object stores finish. Metadata and path allocation stay
inside admission. Completion, mode serialization and all 28 values are unchanged.
The binding follows the helper and rejects three deliberate order faults.
No model action, property, mutant or bound changes. All nine model modules
and 120 configurations across transfer, fence and runtime stay byte-identical.
The unchanged transfer baseline passes 11 instances and catches 62 mutants,
then exits 2 for source drift. The source binding passes separately after
its update. The full synchronized rerun exits 0 with `in sync with 628c348`.
All 11 instances pass and all 62 mutants are caught.
Receipts: `receipts/628c348-rebind-3/`. Import deadlines, parser cost,
URL identity and native cancellation remain outside the MCP state spaces.


| Instance | Distinct states | Depth | Temporal branches |
| --- | ---: | ---: | ---: |
| `Capacity.cfg` | 768 | 16 | 0 |
| `Chunks.cfg` | 5,254 | 18 | 3 |
| `Decode.cfg` | 50 | 11 | 0 |
| `Locks.cfg` | 20,328 | 17 | 1 |
| `NewBlob.cfg` | 4,124 | 17 | 3 |
| `OverlappingLoss.cfg` | 256,299 | 33 | 0 |
| `PermitLoss.cfg` | 78,820 | 23 | 3 |
| `Permits.cfg` | 175,800 | 11 | 3 |
| `StoreTimeout.cfg` | 66 | 11 | 1 |
| `Transfer.cfg` | 898,328 | 25 | 4 |
| `Zero.cfg` | 611 | 14 | 3 |

## Content ingest fix round 2, 2026-10-29

Reviewed source: `6a1d61a189e0a6d78502035b129530ef319a7201`.
[The source review](source-review-cf0b5c0.md) maps all four fixes and J05.
The original baseline passes 11 source instances and catches 60 mutants,
then exits 2 for covered source drift. The updated attempt is invalidated:
a gate-owned checker shared `.run` and caused three TLC file errors.
It provides no source or all-mutant acceptance. The clean pre-sync run passes
all 11 instances and catches all 62 mutants, then exits 2 for source drift.
The full synchronized rerun exits 0 and reports in sync with `6a1d61a`.

| Added property | Meaning | Required mutant |
| --- | --- | --- |
| `MetadataAfterStore` | Metadata commits only after this finalizer's store call succeeds, even with an existing equal object. | `metadata-before-store` |
| `MetadataReleasesSnapshot` | Metadata and fence work retain no active assembled snapshot. | `metadata-keeps-snapshot` |

`Transfer.Blob` records per-finalizer storage completion. `PermitLoss.Blob`
now releases the active snapshot before metadata SQL can wait. Residual
in-flight store bytes keep their original settlement model.
Every original property remains. All 60 old mutants remain byte-identical.
The 118 original configurations across the three groups differ only by new
invariant names. Every actor, byte, slot, loss, clock and timeout bound remains.
The transfer checker still requires 11 source instances and now 62 mutants.

The source binding pins store, snapshot release, abort check and metadata
order. It also checks the shared wrapper and import's stores before admission.
All 28 frozen values remain unchanged. Import parsing, retries, deadlines and
URL rendering are source review, outside these MCP state spaces.
The sync is `6a1d61a189e0a6d78502035b129530ef319a7201`.
Raw logs, exact inputs, input hashes and every mutant result remain in
`receipts/cf0b5c0-rebind-2/`. The owning checker releases its lock; its
scratch is removed after the JVM exits. State counts are separate projections.

| Instance | Distinct states | Depth | Temporal branches |
| --- | ---: | ---: | ---: |
| `Capacity.cfg` | 768 | 16 | 0 |
| `Chunks.cfg` | 5,254 | 18 | 3 |
| `Decode.cfg` | 50 | 11 | 0 |
| `Locks.cfg` | 20,328 | 17 | 1 |
| `NewBlob.cfg` | 4,124 | 17 | 3 |
| `OverlappingLoss.cfg` | 256,299 | 33 | 0 |
| `PermitLoss.cfg` | 78,820 | 23 | 3 |
| `Permits.cfg` | 175,800 | 11 | 3 |
| `StoreTimeout.cfg` | 66 | 11 | 1 |
| `Transfer.cfg` | 898,328 | 25 | 4 |
| `Zero.cfg` | 611 | 14 | 3 |

Both new mutants fail their named invariant at depth 5. The existing-equal-blob
mutant reaches 113 distinct states; the retained-snapshot mutant reaches 705.
The full final run catches all 60 original mutants as well.


## Historical content ingest rebind, 2026-10-28

Reviewed source and sync: `f387c0ab25a2bbe345cb985807fc5066a1c3a114`.
The full synchronized rerun exits 0. All 11 instances pass and
all 60 mutants are caught. Bounds and properties remain unchanged.
[The source review](source-review-f387c0a.md) maps each changed dependency.
Raw logs, input hashes and per-mutant states are retained under
`receipts/f387c0a-rebind/`. State counts are separate projections; do not add them.

| Instance | Distinct states | Depth |
| --- | ---: | ---: |
| `Capacity.cfg` | 768 | 16 |
| `Chunks.cfg` | 5,006 | 18 |
| `Decode.cfg` | 50 | 11 |
| `Locks.cfg` | 20,328 | 17 |
| `NewBlob.cfg` | 4,124 | 17 |
| `OverlappingLoss.cfg` | 256,299 | 33 |
| `PermitLoss.cfg` | 78,820 | 23 |
| `Permits.cfg` | 175,800 | 11 |
| `StoreTimeout.cfg` | 66 | 11 |
| `Transfer.cfg` | 700,280 | 24 |
| `Zero.cfg` | 581 | 14 |

All 59 former mutants remain unchanged. `mode-change-outside-queue`
adds the 60th check and fails `CurrentAuthority` at depth 6.
The positive transition relation is unchanged: only the new fault permits
a mode loss while final admission holds the lock. All 28 product bindings pass.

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

This is a bounded protocol check and source refinement review for MCP
transfers. The implementation exists. Acceptance requires exit 0 and
`in sync with <commit>`. A pending source review cannot satisfy a formal row.

Run from the repository root:

```sh
bash tla/mcp-transfer/check.sh
```

TLC 1.7.4 is pinned by SHA-256
`936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88`.
The script uses one worker and a 1.5 GiB Java heap. Check `local-procs load`
before you run it on the shared machine. The script downloads only that jar
if it is absent. It keeps the jar in the shared cache. `.run/` is disposable.

Exit 0 means that every model passed and every mutant failed its named
property. Exit 1 means a property, mutant, tool or binding failure. Exit 2
means that code exists with a pending binding, or covered code changed. In
design mode, exit 0 has no `in sync` line. The `mutants` argument skips the
positive instances and binding check; it is not acceptance evidence.

## Contract and scope

Ground truth is the formal evidence contract in
[`CONTRACT.md`](../../e2e/content-ingest-mcp/CONTRACT.md), the accepted decisions
in [the transfer design](../../docs/design/content-ingest-mcp-transfer.md),
and [the base ingest design](../../docs/design/content-ingest.md).

| Row | Model properties |
| --- | --- |
| MT11 | `CurrentAuthority`, `RemovalFence`. Each operation has a current-authority guard. Final admission checks again after hashing. The six independent losses are credential, scope, ceiling, page target, stable space and asset mode. User removal is separate. |
| MT37 | `NoEarlyReceipt`, `ReceiptHasBlob`, `MetadataAfterStore`, `CommittedReceipt`, `ReadyRetryable`, `SharedBlobSurvives`, `SuccessAfterCommit`. Crash choices occur before blob write, after blob write, and after commit before response. An existing shared hash reference survives every recovery. |
| MT39 | `OneTerminalOutcome`, `ExactDeadline`, `TerminalCleanup`, `ReservationAccounting`, `ExpiryProgress`, `ReceiptCleanup`. The deadline comparison is inclusive. Idle extension never changes the absolute deadline. |
| MT41 | `OneTerminalOutcome`, `TerminalPreventsPublication`, `ReadyRetryable`. A local immutable snapshot can remain after cancellation deletes the staged chunks. Final admission reads current state before publishing or recording an integrity failure. |
| MT42 | Live permits retain their strict two-slot and per-upload exclusion checks. `PermitLoss` checks the amended per-undetected-loss assembly bounds, `LossWindowBound`, `OnePublication`, `FencedPublication`, `ResidualCannotStartIO`, `ResidualCannotPublish` and `MetadataReleasesSnapshot`. The source-bound window applies to active work; aborted-store residuals cannot publish or start new protocol IO. |
| MT43 | `SecondFailureReleases`, `ExitReleases`, `PoolSafe`, `RequestsFinish`, `NoStrandedState`, `FinalizersFinish`. Failure of the second acquisition releases the first. Success, exception, crash, connection loss and pool return release owned permits. |
| MT44 | `NoWorkUnderAdmission`, `NoPermitWaitUnderAdmission`, `NoAdmissionDuringBody`, `StoreBounded`. A separate stalled-store instance requires timeout progress without assuming successful storage. |
| MT46 | `CommonOrder`, `NoLockCycle`, `OperationsFinish`, all capacity properties, `UniqueBegin`, `CommittedReceipt`, `RemovalFence`. Begin, chunk, cancel, complete, expiry, cleanup and removal share one lock order. |
| MT58 | `DecodeBound`, `ValidateBeforeAllocation`, `NoQueuedBuffer`, `DecodeRelease`. Encoded and whole-request lengths are checked before decoded allocation. Failure includes request cancellation. |

`ImmutableChunks` rejects conflicting writes to an accepted offset.
`RetryDoesNotRenew` checks duplicate chunk expiry. The positive chunk instance
starts with an empty prefix and advances it to ready. Zero-byte files start
ready and still reserve a session slot. Record bounds include terminal rows.
Capacity remains reserved until the terminal transaction commits; a failed
transaction is a stutter in the committed-state model.

## Model boundaries

The six modules factor the protocol at these explicit boundaries. They are
not a single exhaustive product of every actor and resource. Every behavioral
property has a mutant that is checked on its own. `TypeOK` is the additional
structural invariant.

- `Transfer.tla` models committed staging, finalizer-local snapshots, current
  authority, terminal outcomes and receipt retention. Snapshots retain a length;
  `hashOK` abstracts the digest result. The model does not compute SHA-256.
  The final admission
  lock abstracts the transaction that the lock model expands. `End` is the
  atomic state, chunk and reservation change that `Capacity.End` also models.
- `Permits.tla` models dedicated connections as request owners. `First` takes
  the per-upload permit. `Second` takes an instance slot. Only `Assemble` may
  read chunks. A failed nonblocking acquisition ends the attempt. `Exit`
  represents unlock or connection disposal, including database disconnect.
- `PermitLoss.tla` composes with the live-permit model. It separates live
  assemblies, active snapshots from undetected lost connections, and residual
  buffers held by aborted store writes. It checks the source-bound detection
  clock, single committed publication, the final permit fence and residual
  isolation. One instance checks progress after one loss. A second checks
  safety with two overlapping losses.
- `Decode.tla` counts interchangeable handlers per process. This quotient
  checks the actual four-handler bound with one excess handler. It retains
  no identity-dependent state. The `held` count detects a leaked permit even
  after the decoder stops running.
- `Capacity.tla` models serial capacity admission and release in committed
  transactions. `Check` exists only in the stale-check mutant: it moves the
  check outside the reservation transaction so two admissions can overspend.
  Accepted bytes are bounded separately by the transfer prefix.
- `Locks.tla` expands acquisition into individual blocking steps. It checks
  every pair of operation kinds and both same-process and cross-process
  queues, followed by the shared database authorization lock. Enabled-user
  locks are shared, except the removal's exclusive lock. Begin takes both
  reservation rows; removal takes the user reservation; other requests take
  their one session row. Cleanup and expiry take only session locks. Batch
  session locks use the normalization described below. Every actor releases
  its locks at transaction end.

The common order is authorization queue, enabled-user row, global reservation,
user reservation, then session. A transaction never enters a different
process's queue. Both process queues enter the same database advisory lock.
Each transaction operates on one owner. The two session locks model this suffix.
With this order, a wait edge must increase the lock rank. The bounded cycle
check exercises inversion mutants; it is not an unbounded theorem. A future
multi-user operation needs a reviewed extension for user-row ordering.

## Bounds and fairness

| Instance | Bound |
| --- | --- |
| `Transfer.cfg` | One ready upload, two finalizers, one crash, one user removal, one authority loss, cancel and expiry. File length is two chunk units. Clock ticks 0 through 4; idle 2, absolute 3, receipt retention 1. |
| `Chunks.cfg` | Empty prefix, two chunks, one finalizer, cancel and expiry. No crash, authority loss or removal. |
| `NewBlob.cfg` | One ready upload, no existing object, one finalizer, one crash, cancel and expiry. |
| `Zero.cfg` | Zero-byte ready upload, one finalizer, cancel and expiry. |
| `StoreTimeout.cfg` | One finalizer and a stalled store with two timeout ticks. No successful blob or commit transition is available. |
| `Permits.cfg` | Three requests, two processes, three upload ids, two global slots. All process/upload assignments are initial states. |
| `PermitLoss.cfg` | Three requests, two upload ids, two global slots, at most one loss, five detection ticks. No symmetry reduction; safety and request progress are checked. |
| `OverlappingLoss.cfg` | Four requests, two upload ids, two global slots, at most two losses, five detection ticks. Request/upload permutation symmetry reduces the safety state space. It makes no separate liveness claim. |
| `Decode.cfg` | Two processes, four decodes per process, one excess arrival. Exact encoded limit 699,052 and request limit 1,048,576; each input can also exceed its limit by one. |
| `Capacity.cfg` | Five candidate sessions, two users, sizes 0, 1 and 2. Caps: two active sessions per user, three globally; three byte units per user, four globally; two retained records per user, three globally. |
| `Locks.cfg` | Two actors, seven operation kinds, two process queues, one database authorization lock, one owner and two session rows. All operation, queue and single-session target assignments are initial states. |

The capacity mutants isolate their target cap so a second cap cannot hide its
failure. Positive capacity checks apply every cap together. Production byte,
record and clock limits are not enumerated. `bindings.json` checks their exact
values when source bindings exist. The reduced counts preserve the relevant
comparison and transaction ordering, but do not prove all larger bounds.

Authority only narrows. The first denied dimension makes the conjunction false;
further narrowing adds no allowed operation. One loss of each possible kind is
therefore explored. This does not model re-grants, a new consent, token parsing,
OAuth refresh or kernel internals. Current identity resolution remains a
runtime and source-binding obligation.

Weak fairness requires started finalizers, acquired locks, expiry and due
receipt cleanup to progress. Request starts, authority changes and faults are
not forced. Each lock actor runs once; the model does not prove starvation
freedom under unbounded request arrivals. The clock stops at its finite bound.
Receipt cleanup is required only when the retained deadline is reached. The
stalled-store clock measures progress to the abstract timeout; it does not
measure wall-clock milliseconds. The implementation must enforce the bound
of 30 seconds and call cleanup at startup, on calls and at least once per
minute. Fair cleanup models eventual successful cleanup, not permanent database
failure or guaranteed scheduling under total process failure.

`NoStrandedState` and `ReadyRetryable` describe retryable durable state. They
do not promise that a client retries or that a failed store later recovers.
A crash ends the current request; a fresh request can use the saved prefix.

## Composition with existing guarantees

[`AssetPublication.tla`](../page-write-order/AssetPublication.tla) establishes
the immutable-blob publication boundary. `Transfer.Blob` assumes that operation
publishes a whole object or reuses a complete equal object. A rollback never
deletes a final object. The terminal transaction commits metadata, one logical
path, the receipt and staging cleanup together. The model abstracts metadata
and the logical path as one receipt and one allocation counter. It does not
prove byte equality, content type, serving headers or private temporary paths.
Those remain runtime obligations.

The [page-write protocol](../page-write-order/PROTOCOL.md) still owns page
content, revisions, collaborative snapshots and page-write ordering. Transfer
completion changes no page text or version. A later `update_page` is a separate
page-write operation with the existing guarantees. There is no atomic upload
and page-edit promise here.

[`UserRemovalFence.tla`](../user-removal-fence/UserRemovalFence.tla) establishes
the queue-before-user-lock fence. Transfer adds reservation and session locks
after that fence. Cleanup never re-enters the queue or user lock from the
suffix. The main model makes removal and final admission mutually exclusive;
the lock model expands the shared/exclusive user-row conflict. Removal clears
staging and reservation, while completed capability attachments remain.
Personal attribution columns are outside this abstract state; the source
review and runtime gate must check their erasure.

The transfer design needs fresh authority under final admission on both
replicas. The model assumes revocation and final publication serialize against
that current authority. A per-process queue alone cannot establish this.
Source binding must identify the database or equivalent serialization and
fresh-read mechanism. This is an explicit implementation obligation, not a
claim that the existing single-process authorization store already provides it.
If the implementation cannot satisfy it, report the design mismatch before
changing a public interface or module boundary.

## Source binding

See [the verification skill](../../.claude/skills/verify-mcp-transfer/SKILL.md).
`bindings.json` names tracked production declarations and migration limits.
`bindings.py` reads their exact values, rejects changed frozen constants,
checks the advisory call inventory and checks every loss configuration against
the probe window. The per-upload bound and other-namespace list use reviewed
source derivations because no product literal states those values. The
namespace mutant represents an alias to another lock domain; runtime SQL
encoding and serving remain separate obligations.

The final sync review must map each model action to its product transaction,
lock, error and cleanup boundary. Moving the sync commit alone is insufficient.
The broad coverage list also detects untracked production files. The pending
check detects upload tool names and transfer session, chunk or reservation
code. Design mode can never print the acceptance line.

## Results

Full binding run on 2026-10-27:

`bash tla/mcp-transfer/check.sh` exited **2**. All **11 instances passed**
and all **59 mutants were caught**. The checker read all **28 product
bindings**, including a 25000-ms detection window represented by five
5000-ms steps. The skill still records `Sync commit: pending`, so this run
has no `in sync` line and is not final formal acceptance.

Covered product source matches `c623f2a`. All 23 original expected values
remain unchanged. The original 52 mutant configurations are unchanged;
seven configurations cover the amended loss and residual contract.

Full stdout SHA-256:
`722edf4165bdea8e5387c9e9770ea9e8f3c4c79478ef4359a42f825f479b0c80`.

| Instance | Distinct states |
| --- | ---: |
| `Capacity.cfg` | 768 |
| `Chunks.cfg` | 5,006 |
| `Decode.cfg` | 50 |
| `Locks.cfg` | 20,328 |
| `NewBlob.cfg` | 4,124 |
| `OverlappingLoss.cfg` | 256,299 |
| `PermitLoss.cfg` | 78,820 |
| `Permits.cfg` | 175,800 |
| `StoreTimeout.cfg` | 66 |
| `Transfer.cfg` | 700,280 |
| `Zero.cfg` | 581 |

| Caught mutant | Required property | Distinct states before stop |
| --- | --- | ---: |
| `advisory-collision` | `Permits.NamespaceDisjoint` | 220 |
| `allocate-before-limits` | `Decode.ValidateBeforeAllocation` | 3 |
| `assemble-before-permits` | `Permits.PermitsBeforeAssembly` | 218 |
| `body-under-admission` | `Decode.NoAdmissionDuringBody` | 2 |
| `busy-assembles` | `Permits.BusyDoesNotAssemble` | 867 |
| `cleanup-reverses-order` | `Locks.NoLockCycle` | 13,298 |
| `cleanup-violates-common-order` | `Locks.CommonOrder` | 2,515 |
| `commit-before-blob` | `Transfer.ReceiptHasBlob` | 113 |
| `connection-loss-leak` | `Permits.ExitReleases` | 869 |
| `crash-drops-prefix` | `Transfer.ReadyRetryable` | 875 |
| `crash-leak` | `Permits.ExitReleases` | 869 |
| `deadline-exclusive` | `Transfer.ExactDeadline` | 1,241 |
| `decode-failure-leak` | `Decode.DecodeRelease` | 5 |
| `decode-overflow` | `Decode.DecodeBound` | 22 |
| `duplicate-begin-reserves` | `Capacity.UniqueBegin` | 7 |
| `duplicate-renews` | `Transfer.RetryDoesNotRenew` | 22 |
| `durable-finalizing` | `Transfer.NoStrandedState` | 875 |
| `exception-leak` | `Permits.ExitReleases` | 868 |
| `finalizer-never-finishes` | `Transfer.FinalizersFinish` | 56 |
| `global-loss-unaccounted` | `PermitLoss.GlobalAssemblyBound` | 784 |
| `hash-under-admission` | `Transfer.NoWorkUnderAdmission` | 13 |
| `lock-order-prevents-progress` | `Locks.OperationsFinish` | 24,104 |
| `locked-pool-return` | `Permits.PoolSafe` | 869 |
| `loss-retry-new-path` | `PermitLoss.OnePublication` | 51,701 |
| `lost-commit-receipt` | `Transfer.CommittedReceipt` | 5,679 |
| `no-expiry-progress` | `Transfer.ExpiryProgress` | 50,452 |
| `no-permit-fence` | `PermitLoss.FencedPublication` | 8,475 |
| `no-permit-loss-detection` | `PermitLoss.LossWindowBound` | 8,570 |
| `no-receipt-cleanup` | `Transfer.ReceiptCleanup` | 31,356 |
| `no-upload-exclusion` | `Permits.OneAssemblyPerUpload` | 63,946 |
| `old-final-grant` | `Transfer.CurrentAuthority` | 2,246 |
| `old-operation-grant` | `Transfer.CurrentAuthority` | 28 |
| `overwrite-chunk` | `Transfer.ImmutableChunks` | 10 |
| `permit-under-admission` | `Permits.NoPermitWaitUnderAdmission` | 217 |
| `queue-decoded-buffer` | `Decode.NoQueuedBuffer` | 3 |
| `receipt-before-commit` | `Transfer.NoEarlyReceipt` | 888 |
| `release-not-atomic` | `Capacity.ReservationAccounting` | 12 |
| `removal-keeps-staging` | `Transfer.RemovalFence` | 12 |
| `replica-local-slots` | `Permits.GlobalAssemblyBound` | 185,128 |
| `residual-publishes` | `PermitLoss.ResidualCannotPublish` | 32,031 |
| `residual-starts-io` | `PermitLoss.ResidualCannotStartIO` | 32,031 |
| `respond-before-commit` | `Transfer.SuccessAfterCommit` | 888 |
| `retry-new-path` | `Transfer.CommittedReceipt` | 5,677 |
| `rollback-deletes-shared-blob` | `Transfer.SharedBlobSurvives` | 875 |
| `second-permit-leak` | `Permits.SecondFailureReleases` | 867 |
| `share-before-queue` | `Locks.NoLockCycle` | 5,018 |
| `skip-global-bytes` | `Capacity.InstanceBytes` | 13 |
| `skip-global-records` | `Capacity.InstanceRecords` | 28 |
| `skip-global-slots` | `Capacity.InstanceSessions` | 28 |
| `skip-user-bytes` | `Capacity.PerUserBytes` | 13 |
| `skip-user-records` | `Capacity.PerUserRecords` | 28 |
| `skip-user-slots` | `Capacity.PerUserSessions` | 28 |
| `snapshot-authorizes` | `Transfer.OneTerminalOutcome` | 2,317 |
| `snapshot-publishes-after-cancel` | `Transfer.TerminalPreventsPublication` | 2,320 |
| `split-terminal-cleanup` | `Transfer.TerminalCleanup` | 11 |
| `stale-capacity-check` | `Capacity.InstanceSessions` | 282 |
| `store-never-times-out` | `Transfer.StoreBounded` | 56 |
| `stranded-permits` | `Permits.RequestsFinish` | 68,520 |
| `upload-loss-unaccounted` | `PermitLoss.OneAssemblyPerUpload` | 208 |

`bash -n tla/mcp-transfer/check.sh`, Python compilation without bytecode,
and `git diff --check` passed. The serial run used one TLC worker and the
pinned jar after a shared CPU check. `-lncheck final` performs each temporal
check on the complete state graph. The overlapping-loss instance checks
safety only; it uses symmetry and makes no liveness claim.

The focused loss run also passed both instances and caught the seven new
mutants. It was repeated after residual settlement was separated from
request completion. Earlier exploratory results are not used as evidence
for this final model. The source captures were checked with a pending sync;
that check correctly returned 2.

No product, E2E, browser, container or deployment run was performed by this
model author. Exact bytes, transport behavior, archive privacy, serving and
real backend cancellation still require the independent runtime gate.
The implementer owns the skill sync update and the exit-0 acceptance rerun.

The run directories are disposable and are removed after these receipts
are recorded. The shared jar and existing worktree remain for their owners.

## Source refinement, 2026-10-27

The review covers the implementation through `c623f2a`, including the store
error mapping in `d227dd7` and pre-aborted store refusal in `1a0c437`.
The sync remains pending. Product commits, model passes,
source capture passes and runtime acceptance are separate evidence.

### Operator decisions

The operator amended MT42 in `67cb016`, clarified overlapping losses in
`e2e3585` and separated residual buffers in `36d96cc`. The design and the
independent gate contract contain those decisions.

The live limits stay two assemblies across replicas and one per upload.
Each lost connection can leave one extra active assembly until detection.
Two overlapping losses can therefore leave two extras. The detection window
is `10000 + 5000 * 3 = 25000` milliseconds. Each model tick is the source probe
interval of 5000 milliseconds, so every loss configuration uses five ticks.
The checker reads all three probe literals and verifies this equation for
each positive and mutant configuration. It also checks their use in query
timeouts, probe scheduling and the PostgreSQL session keepalive settings.

Active work can read chunks, start a store write or publish. Detection drops
its queued snapshot and aborts a store write already in flight. A backend can
retain the latter buffer until the aborted write settles. Such a buffer is
a residual: it cannot start new protocol IO or publish. The probe window
does not bound backend settlement. The store timeout is 30000 milliseconds;
eventual backend settlement is a separate progress assumption, not another
numeric deadline or a claim about garbage collection.

`PermitLoss` models that residual as a separate state. Detection need not
release the authorization queue at once; rollback can follow later. Loss
after a passing final fence can still be followed by commit. The queue and
locked session prevent a later finalizer from allocating a second receipt or
logical path. `OnePublication` stays strict. A no-fence mutant fails the
separate `FencedPublication` obligation; the queue alone already prevents
duplicate committed publications, so that mutant is not described as an
exactly-once counterexample. Residual publication and new IO have their own
mutants.

Residual settlement is independent of request completion and queue release.
For example, the local store's abort race can reject and roll back admission
while its cancelled filesystem write still retains bytes. `Settle` models
the later backend completion. Weak fairness assumes eventual settlement; it
does not supply a numeric settlement bound. Completed request-local clocks,
slot numbers and fence flags are discarded in the model because those
requests cannot restart or acquire another permit.

The one-loss instance checks all safety properties and `RequestsFinish`
without symmetry. The four-request, two-loss instance checks safety with
request/upload permutation symmetry. It can reach two live assemblies plus
two lost assemblies, including repeated losses for one upload. It makes no
additional liveness claim. Symmetry is not used for a temporal check.

### Action-to-code map

Paths below are under `server/` unless stated otherwise. The map identifies
the transaction and connection boundaries.

| Model actions | Product function and database boundary |
| --- | --- |
| `Transfer.Init`; `Capacity.Begin`, `Room`, `Retry` | `assetTransfer/operations.ts:beginUpload` checks the manifest, resolves the credential, then enters `authorization.transaction`. Under the enabled-user, global and user reservation locks, it reads the retry key, all six usage totals and inserts one session. Zero bytes start ready. Migration 061 makes the credential/user/retry key unique; migration 081 adds Entra delegated credential kinds. Fault-only `Capacity.Check` moves the check out of that transaction. |
| `Tick`, `Expired` | `assetTransfer/session.ts:SESSION_COLUMNS` reads database time with inclusive `>=` comparisons. `cleanup.ts:expireDue` uses the same comparisons. |
| `Revoke`, `Valid`, `Status` | `session.ts:currentIdentity` resolves the request credential before admission. `confirmIdentity` checks active kernel user/agent facts and calls `caller.revalidate(identity)` inside each operation's admission transaction. `transferCaller` binds that callback to read-only raw credential validation through the request headers. `checkTarget` checks the current page and stable space through the current kernel, including scope and ceiling. `completeUpload` checks saved asset mode before publication. The model's mutant-only `Status` represents serving from stale authority. |
| `Chunk`, `Duplicate`, `Conflict` | `operations.ts:writeChunk` takes a decode slot and decodes before admission. Inside the transaction it confirms identity, takes the enabled-user/session locks and checks expiry. Only the next offset inserts bytes and advances the prefix/deadline. A duplicate compares saved bytes and returns unchanged status; a conflict never overwrites a chunk. |
| `End`, `Cancel`; `Capacity.End` | `session.ts:endSession` updates state and receipt deadline, then deletes chunks on the same transaction client. `operations.ts:cancelUpload` calls it after the locked state/expiry check. Capacity is derived from active session state, so release is the committed state change, not a separate decrement. |
| `Expire`, `Forget`; `Capacity.Forget` | `cleanup.ts:expireDue` uses an atomic expiry/update/chunk-delete CTE and a separate receipt-delete statement. Both use `FOR UPDATE SKIP LOCKED`. When begin calls cleanup, it reuses begin's transaction. `startTransferCleanup` runs at startup and every `TRANSFER_CLEANUP_MS`; `index.ts` starts it. |
| `Remove` | `authorization/removeUser.ts:removeUser` enters the authorization transaction, takes `users ... FOR UPDATE`, applies `DeleteUser` and calls `deletePersonalData`. User-reservation/session deletion and chunk cascade commit with removal. Migration 061 defines the cascade. Completed attachments remain. |
| `Start`, `Hash` | `complete.ts:precheck` resolves the credential and current target. `withFinalizationPermits` takes both permits before `assemble`. Assembly reads immutable chunks on the permit connection, one chunk per timed read, then calls `assetPublish.ts:prepareAsset` outside the queue. |
| `Admit`, `Integrity` | `complete.ts:inQueue` confirms kernel facts and takes enabled-user/session locks. Its callback checks abort, expiry and ready state before mode/hash checks. `endSession(..., 'failed', 'hash_mismatch')` commits before its error reaches the caller. A cancelled/expired session is not replaced by an integrity failure. |
| `Blob`, `Commit`, `Respond`, `RetryReceipt` | `complete.ts` awaits `storeAsset`, drops `held.snapshot`, checks abort, then calls `publishAssetMetadata`. `completeUpload` updates the receipt, deletes chunks and calls `permit.fence()` last. All SQL uses the admission client. `authorization/store.ts:transaction` commits before returning. `settled` returns the saved receipt on retry. |
| `Crash`, `StoreWait`, `StoreTimeout` | No durable finalizing state exists. A precommit failure rolls back receipt, path and metadata but never deletes a final shared hash object. `assets.ts:storeBlob` combines the 30000-ms timeout and permit cancellation. S3 receives `abortSignal`; local `writeFile` receives the signal. Residual backend settlement is modeled separately. |
| `Permits.First`, `Second`, `SecondFails` | `permits.ts:withFinalizationPermits` uses one checked-out client. It tries the exclusive upload lock, then slots 1 through `TRANSFER_ASSEMBLY_SLOTS`. A failed acquisition returns busy before work and runs the finalizer. |
| `Permits.Assemble`, `Hash`, `Exit`, `Collide` | Work starts only after both acquisitions. The normal finalizer unlocks before reuse, or destroys the client on unlock failure. A lost client is destroyed. The live-permit projection ends at connection loss; `PermitLoss` retains the extra active snapshot. `Collide` is the fault-only advisory namespace alias. |
| `PermitLoss.Start`, `Hash`, `Enter`, `Blob` | This model abstracts successful acquisition/assembly as one start; `Permits` expands its acquisition failures. `assemble`, the admission callback and fulfilled `storeAsset` supply the boundaries. The last drops the active snapshot before metadata SQL. Admission reads current ready/complete state under the queue and session lock. |
| `PermitLoss.Lose`, `Tick`, `Abort` | Client `error`/`end`, a timed-read failure or the probe loop aborts `permit.signal`. `completeUpload` clears `held.snapshot` on abort, including while queued, and checks the signal when the queue callback starts. A pending store receives the same abort signal. Its residual can settle later; it grants no further work. |
| `PermitLoss.Settle` | `assets.ts` passes cancellation to local `writeFile` or the S3 request. Their later settlement releases residual bytes independently of the request's rollback and return. No new read, store start or publication follows from this state. |
| `PermitLoss.Fence`, `Commit` | `permit.fence` checks the actual backend PID and both granted two-int advisory locks in `pg_locks` through the admission client. An absent lock throws and rolls back. The global authorization advisory lock and session lock stay held until commit. A loss after the check does not allow another finalizer to bypass that serialization. |
| `Decode.Receive`, `Finish` | `mcpRoutes.ts` applies the whole-body limit before the tool. `decode.ts:withDecodeSlot` refuses excess work before its handler; `decodeChunk` checks encoded length before `Buffer.from`. `writeChunk` decodes before admission. `finally` releases its process-local decode slot. |
| `Locks.Take`, `Finish` | `authorization/store.ts:transaction` takes the database authorization advisory lock after the process queue. `auth/personalData.ts:withPersonalDataWrite` reuses that client for the enabled-user `FOR SHARE`. `session.ts:lockInOrder` takes the requested reservation/session rows. Commit or rollback releases the locks. |

Current credential paths also refine this map. `auth/identity.ts` resolves
PAT, OAuth and Entra delegated identities. OAuth first-use registration uses
`auth/oauthRegistration.ts:lockRegistrationGrant` in a separate authorization
transaction before transfer admission or permits. `transferCaller` revalidates
raw credentials read-only inside each operation. `auth/writeAdmission.ts` adds
captured-credential checks before domain work under the same authorization
client. `auth/expectedPrincipal.ts` can refuse a mismatched request before a
transfer action; a declaration never grants authority. Run-grant MCP servers
use `assistant/tools.ts` handles that exclude all transfer tools.

`authorization/syncUsers.ts`, `syncGroups.ts`, `sharing.ts` and the existing
SCIM/resource writers change current facts through the common queue. Disable,
revoke, restriction and removal therefore use the existing authority-loss and
`Remove` actions. Sync cleanup is awaited after the removal commit. Entra and
reminder locks remain disjoint from MCP permits. `db/transactionContext.ts`
expires SQL scope ownership; `authorization/store.ts:transaction` and
`db/pool.ts` require a confirmed `COMMIT` before receipt/callback publication.
See [the current refinement audit](review-rebind-9c96443252.md) for these
boundaries and the unchanged model limits.

`db/pool.ts:activeTransactionClient`, `query`, `queryOne` and `withTransaction`
route nested writes through the authorization client. The process promise
tail is not the cross-replica authority fence. `authorization/store.ts` takes
`pg_advisory_xact_lock(590161, 0)`, then reads the committed revision and
replays changed kernel state before the callback. Kernel writes advance that
revision in their own commit. The final kernel role check therefore sees a
committed restriction, ceiling change or user removal from another replica.

### Reservation locks: OK for MT46

Only begin increases active sessions, declared byte charges or retained
records. It holds the global reservation row across the single-snapshot
aggregate query and insert. Concurrent begins serialize across users and
replicas. Chunk keeps the same charge. Complete, cancel and expiry reduce
active charges. Receipt cleanup and removal reduce record charges.
A concurrent release can make begin count an old charge and refuse; it cannot
make begin undercount the committed charge. Terminal state and chunk cleanup
commit together. No independent counter needs a reservation lock on release.

The actual sequences are ordered subsets: begin takes both reservation
rows; removal deletes the user reservation before sessions; chunk, cancel
and complete take one session after queue/user; status omits the user lock;
system cleanup takes the final session suffix. No path takes a reservation
row after a session. Extra product locks are not required for these properties.

`Locks.tla` represents those subsets and the shared database authorization
lock. Each single-session operation can target either row. Blocking batch
operations hold the shared database queue, so two such batches cannot
overlap. Independent system batches use `SKIP LOCKED` and do not wait for
conflicting sessions. The model normalizes batch sessions to `s1`, then `s2`
and conservatively lets system batches wait rather than skip. This can add
contention; the source conditions above rule out a discarded blocking cycle.
Both conditions remain covered dependencies. The three lock properties and
four existing lock mutants are unchanged.

The focused lock check passed with 20,328 states. It caught all four mutants:
`cleanup-reverses-order` (13,298 states),
`cleanup-violates-common-order` (2,515), `share-before-queue` (5,018) and
`lock-order-prevents-progress` (24,104). The lock-order capture matched the
frozen array. The check was repeated after an unrelated agent moved/restored
its scratch path; the result was identical. Only this author's scratch was
removed. The shared gate's `.run/` was not changed by that focused check.

### Advisory-key decisions and coverage

`assembliesPerUpload` has no product literal. The binding derives one from
the actual exclusive `pg_try_advisory_lock` query, the single upload-first
call, the slot loop and the work call. It rejects a shared lock, another
upload acquisition or work before both permits. No unused product constant
was added. This is the live-connection bound; `PermitLoss` owns the amended
per-loss allowance.

A `hashtext` collision between distinct upload IDs can refuse an extra
acquisition, but it cannot add a live assembly or permit. It returns busy
before assembly. The model does not add a collision state because that
refusal adds no unsafe publication trace. Request completion does not promise
eventual success or collision-free availability.

The historical advisory inventory at `6b410ecf` was:

| Domain | Source and encoding |
| --- | --- |
| Two-int authorization | `authorization/store.ts`: namespace 590161, key 0. |
| Two-int upload | `assetTransfer/permits.ts`: namespace 590162, `hashtext(uploadId)`. |
| Two-int slots | `assetTransfer/permits.ts`: namespace 590163, slot 1 or 2. |
| Bigint saved searches | `savedSearches.ts`: `hashtextextended($1, 44)` on `saved_searches:<userId>`. |
| Bigint analytics | `assistant/analytics.ts`: `hashtextextended($1::text, 0)` on `ai_unanswered:<runId>`. |

At that sync, `otherAdvisoryNamespaces` derived `[590161]` from the authorization
declaration. The current binding derives `[590161, 590164, 590165]` from three
reviewed sources. The checker rejects a changed call inventory or key encoding.
The current inventory and lock-order argument are in the advisory review above.
PostgreSQL keeps bigint and two-int key domains separate
([advisory lock functions](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-ADVISORY-LOCKS)).
The fence uses the two-int `pg_locks` encoding: first key in `classid`,
second in `objid`, `objsubid = 2`, and the actual backend PID
([pg_locks](https://www.postgresql.org/docs/18/view-pg-locks.html)).
Redis space locks use a separate service. New PostgreSQL advisory users need
another namespace review.

The skill's broad coverage includes every file under `server`, `shared` and
`db`, plus both package files, the transfer design and the gate contract.
This includes `db/migrations/061_content_ingest.sql`, identity/token/provider
code, the kernel, target storage, pool/personal transaction helpers, MCP
transport, asset publication and every advisory user. The migration's file
and chunk limits also have direct source captures. The checker requires the
advisory users and migration to remain covered. A source or migration change
cannot pass by moving only the sync commit; it needs another refinement review.

### Resolved source findings

The full-buffer hash under admission was fixed by `a737b75`.
`4af3bc9` also moved usage-recording credential resolution before admission.
This avoids holding the credential row while hashing or storing. The first
version's kernel recheck did not establish raw token validity after hashing.

`complete.ts:precheck` resolves the token before assembly. `inQueue` later
calls `confirmIdentity`, which delegates to `identity.ts:stillActive`.
That function checks only active user and kernel agent facts. OAuth token
existence, expiry, revocation and client validity are checked separately by
`betterAuth.ts:folioVerifyMcpAccessToken` before assembly.

Counterexample: resolve a valid OAuth access token, then hash or wait for
admission. `/api/auth/oauth2/revoke` can commit deletion of that token while
the connection's kernel agent remains active. The provider's opaque-token
revocation deletes the access-token row; it does not issue `RevokeAgent`.
`auth/http.ts:forward` runs that endpoint in `authTransaction`, so the queue
orders the deletion, but the final `stillActive` check does not read it.
Natural token expiry between precheck and final admission has the same gap.
The old finalizer could publish from a credential that would fail a fresh
resolution. That did not satisfy MT11's `CurrentAuthority` refinement.

`c623f2a` resolves the counterexample. All five operations now call
`confirmIdentity(caller, identity)` under the database authorization queue.
For a PAT, `tokens.ts:personalTokenScopes` uses the library's `defaultKeyHasher`
and a read-only query on the admission client. It checks the token/user IDs,
enabled state, database expiry and current parsed scope. For OAuth,
`identity.ts:credentialStillValid` calls the existing read-only verifier,
which reads token existence, revocation, expiry, audience, client and consent.
It also checks the same user, connection ID and current write scope. These
checks record no credential use and acquire no credential row write lock.
The identity's kernel subject remains the attached token actor; the final
page-role check reads current scope and ceiling from the refreshed transaction.

OAuth revocation endpoints enter `authTransaction` through `auth/http.ts`,
so they serialize with that raw check even if they do not revoke the kernel
agent. Kernel revocation/removal uses the same database advisory queue.
Both forms of authority loss are therefore visible on either replica before
final publication admission. The same binding and checks apply when serving
status or a saved receipt.

`580070d` adds probes, timed reads and snapshot cancellation.
`1a0c437` rechecks cancellation before publication and makes `storeBlob`
refuse an already-aborted signal before backend IO. A lost permit cannot
start another store while waiting for a later check. An in-flight aborted
write is the residual explicitly permitted by `36d96cc`.

No product code or gate tests were changed by this model author.
