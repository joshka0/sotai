# Native retirement bounds

The operator approved these smaller bounds on 2026-11-10 after stopping the large run.
The target is a complete guard, including all witnesses and mutants, in about 20 minutes with one TLC worker.
The run receipt records actual wall time. No timeout counts as a reached witness or caught mutant.

## Positive profiles

Every profile checks all 24 progress/native safety invariants and all three progress temporal properties.
The five original model roots remain; these are configurations of RetirementProgress.

| Constant | Previous combined profile | NativeRetirement | NativeImport | NativeStoredRecovery |
| --- | --- | --- | --- | --- |
| BoardPages | two keys | one key | empty | empty |
| StoredPages | one independent key | empty | empty | one key |
| NativeImport | true | false | true | false |
| Workers (modeled background owners) | events, subscriptions, engine, queries | engine | engine | engine |
| WorkKinds (generic UI operations) | create, discard, retry | create | empty | empty |

The fourth profile, `NativeBoardStored`, has BoardPages={"board-a"}, StoredPages={"stored-a"}, NativeImport=FALSE, Workers={} and WorkKinds={}. It checks all 24 safety invariants and the three existing progress temporal properties under Fault=none. The CLEAN cross-family reviewer requested this small combined positive instance. It adds coverage; no earlier profile or directed case loses a bound or check.

One board is enough to check retained writes, failure, unregister ordering, physical closure and admission. Its own failed close can still expose a stored snapshot and cause a second closure pass.
Import has a separate positive profile, so import safety is not accepted through a disabled import domain.
The stored-only profile checks sync uncertainty, failed persistence and the no-board discard path.
A representative background owner preserves the cleanup join in each positive profile. The legacy progress profile still checks all four owners.
The create operation represents the generic work-slot join in the board profile. Under Fault=none, all three generic kinds have the same join decision; the legacy profile still checks all three kinds and their individual skip mutants.

The previous full two-board/import/independent-store product is no longer checked exhaustively. Mixed board/store selection is checked by its directed witness. Selected-versus-unselected ownership keeps two pages in its witness and mutant. This is a smaller bounded claim, not an unbounded proof or a proof of every larger product interleaving.

## Directed native cases

All added witnesses and mutants use no modeled background owners and no generic UI operation. These dimensions do not appear in their reachability goals. In a larger source trace, background owners can settle after retirement before the native steps, and no generic operation needs to start.
The native font, commit, storage, dirty-write, import and recovery steps remain present. No success fairness is added.

| Added witness | Board keys | Independent stored keys | Import | Reason the goal remains reachable |
| --- | --- | --- | --- | --- |
| board-retained-after-storage | 1 | 0 | off | Stored document retention and one failed board can coexist. |
| board-selected-discard | 2 | 0 | off | Keep a selected page and an unselected pending page. |
| recovery-discard-joined | 1 | 0 | off | One selected board still takes all three closure waits. |
| recovery-stale-completion | 1 | 0 | off | The awaited board recovery can outlive generation replacement. |
| import-stale-completion | 0 | 0 | on | A queued import result can outlive generation replacement. |
| uncertain-recovery-closed | 0 | 1 | off | Stored-page sync alone can leave uncertain recovery closed. |
| board-same-attempt-recovery | 1 | 1 | off | The independent stored key triggers the same-attempt retry pass. |
| board-own-snapshot-retry | 1 | 0 | off | The board's failed physical close supplies its own stored snapshot. |
| uncertain-failed-persistence | 0 | 1 | off | Sync uncertainty does not require a board owner. |
| stored-page-only-discard | 0 | 1 | off | No board callback matches; guarded finish runs without closure waits. |
| mixed-retirement-discard | 1 | 1 | off | A selection contains both stored and registered board work. |
| recovery-kind-changed | 1 | 0 | off | Ordinary retry can change volatile recovery to reload before callback delivery. |
| discard-persistence-ordered | 1 | 0 | off | One failed close can restart only after offline and dirty joins. |
| board-conflict-reported | 1 | 0 | off | Accepted work leaves memory after a conflict report. |
| recovery-second-discard-joined | 1 | 0 | off | A rejected first barrier leaves a board owner for the second barrier. |

The import mutants likewise need no board. The uncertain-discard and uncertain-reload mutants need only the stored key. All other added mutants retain the board count their target requires. In particular, discard-unselected keeps two boards. Every configured mutant must still fail its exact named invariant; tool errors and other violations do not count.
The ten original witnesses and 42 original mutants keep their original worker and work-kind sets.

## Unchanged bounds and checks

- One accepted edit per board key, one font wait, one commit/close pipeline. A gesture can conflict and report before deletion. Ordinary retries can cycle without a counter limit.
- One registered UI work slot. Native import is its own alternative, not a second slot.
- One retiring progress generation and one successor. The original SessionTeardown model still checks three private generations and two principals.
- One editor or headless document owner, with its original readiness, snapshot and destruction state.
- At most two selected recovery discards per failure, with separate offline, dirty and persistence observations and real-state join snapshots. A new observed failure resets the attempt count. A rejected barrier permits the second discard; each discard resets its own join observations.
- One dirty-write batch slot, which a board commit can make pending again.
- One initial closure pass and at most one sync/second closure pass per physical attempt. User retries remain unbounded cycles.
- One uncertainty bit and one delayed callback per native pipeline.
- One acknowledgement bit per board. A failed written board can expose its own stored snapshot; acknowledgement is not a durable-retention claim.
- No payload bytes, gesture/image batches or JS/HTTP/Yjs/IndexedDB execution. Unsupported preparation and skipped gesture commit share one reported-conflict outcome; text cannot conflict in source.
- All original 27 invariant definitions, four temporal properties, ten witnesses and 42 mutants remain. The total suite has nine positive configurations, 43 distinct safety invariants, four temporal properties, 25 witnesses and 67 mutants.
- Every JVM uses one TLC worker, one active processor, Serial GC and a 1536 MiB heap. No state constraint, depth cut, symmetry reduction or simulation replaces temporal checking.

## Measured result

At `39511ec1`, all 23 witnesses remain reachable and all 65 mutants fail their exact expected check. The diagnostic completes all 96 case rows within 184.356 seconds through receipt creation, with one worker. Seven positive configurations pass. NativeRetirement alone violates `ReloadHasNoUncertainRetention`; the captured-outcome model mismatch is documented in [the counterexample report](native-retirement-counterexample.md).

The unmodified guard stops at that positive failure after 93.144 monotonic seconds, with exit 1. No successful full-guard wall time or source binding is claimed. The smaller bounds do not remove this counterexample.

## Captured outcome fields

The authorized correction adds two three-valued captures: `storageResult` and `persistenceResult` each range over unseen, ok and failed. The one `releaseError` field ranges over none, retry, volatile, uncertain and reload. One `initial-persistence` stage separates the first two awaits. These values describe settled outcomes, not extra operations. All configuration constants remain identical to `39511ec1`. See [the source mapping](captured-release-outcomes.md).

After the captured-outcome correction, the full guard at `8cab3b65` completes all 96 formal rows successfully in 190.064 monotonic seconds, with one worker and no timeout. The source binding alone still exits 1. All configuration domains remain identical to `39511ec1`. See [the correction receipt](captured-release-outcomes.md).

The fourth native profile completes in 1 minute 58 seconds with 558,204 distinct states. The full bound guard at `ea327657` exits 0 in 324.163 monotonic seconds: nine positives, 23 witnesses and 65 mutants, with no timeout. The [bound receipt](native-retirement-bound-receipt.md) records the exact inputs and archive hash.

## Cross-family review correction at c9fc887604

The conflict outcome adds coverage for accepted gestures. Font readiness remains an
over-approximation for gesture work; the source skips that wait for gestures.
No earlier action or configured domain loses a transition. `BoardWorkAccounted`
also requires every conflicted key to have its report, even while memory remains.

The discard bound grows from one discard per execution to two per observed failure.
Ordinary physical retries remain unbounded. No user action becomes fair.
`RecoveryRetryJoinsClosures` keeps its exact definition and checks the current
barrier's snapshots. Cumulative selected history accounts for earlier selected
discards; pending observations and retry-sent state reset at each new discard.
The new mutants target missing conflict reports and a skipped second barrier.
