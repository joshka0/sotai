# HTML artifact lifecycle proof

Tag `artifact-gc-frozen-2` freezes model `2aaa4f09` (2026-11-18, jos-artifact-gc-rebind-lb1): it adds the ordinary
page write `touch`, the writer lock order `pageFirst` (page row before blob upsert, ADR 0045 since 2026-11-17), the
`TouchReplace` check (`noDeadlock` holds) and the `TouchReplaceOldOrder` witness (the reproduced deadlock). Gemini Carbon
approved it (`review-carbon-2aaa4f09.md`). The drift audit is `source-review-70ab92b1.md`. The native
`TouchReplaceReplay` and the `blob-before-page` mutation case were written by agy (Gemini Hydrogen) after Codex
declined the brief on a provider filter.
The retained receipts apply to implementation `43f6b509` and model `2aaa4f09`: 45 model checks, 6 mutation cases and
8 native traces; integration checks compare its bound source hashes.
Earlier: tag `artifact-gc-frozen-1` froze reviewed model `22a9da622` and packet head `5916889dae`; the first
cross-family review rejected `d0d461f0d`; those receipts applied to implementation `87291ffc4`.
Browser acceptance remains separate. A merge does not rerun the proof.
The packet adds no product behavior and no library. It reuses Quint 0.33.1 and Quint Connect 2.1.0.

## Contract

| Record | Rule |
| --- | --- |
| ADR 0007 | Postgres owns content and explicit page versions. |
| ADR 0019; `server/authorization/store.ts` | Structural writes use a transaction and an advisory authorization lock. |
| ADR 0025; `server/content/pageContent.ts` | Content writes lock the row and store explicit versions before commit. |
| ADR 0017 and ADR 0018 | Comments and task notices follow restored pages. These are outside this proof. |
| ADR 0045 and its interface | Private bytes survive while content or history owns them. Restore keeps every version. |
| Migration 078 | Foreign keys, deferred triggers, collector lock, and current/history reachability checks. |
| Migration 079 | History-owner FK and delete cascade. Existing orphan approval is outside this proof. |

The authorization queue serializes public structural writes. Raw SQL schedules exercise its lower storage boundary.
They do not prove a public-route race. Content updates outside that queue can also invoke the collector.
No suspected production bug is asserted. The plants challenge the storage contract on disposable data.

## Model

`Lifecycle.qnt` separates transactions from page identities. Scenarios cover two removers, a writer against final GC,
a copy against its source purge, restore followed by an edit of the new identity, rewrite, new upload, unused upload,
rollback, and two-hash collection. `Scale` uses three transactions and two hashes.

The steps are Begin, Upsert, Row, Link, ChooseGc, LockGc, CheckGc, DeleteBlob and Commit.
Upsert and reference insertion are separate, so GC can wait while a writer holds an upsert without its reference.
A copy and its source purge contend on the same content row. A copy whose source was purged returns missing.
Each collector predicate reads committed references plus its own transaction changes after its lock.
DELETE has its own row-lock guard even when the earlier explicit collector lock is removed.
Link retains the immediate FK KEY SHARE lock until commit, including when the writer upsert lock is planted out.

A transaction holds additions, removals, new blobs, removed blobs and locks until it ends.
The two-hash scenario can form a wait-for cycle. Abort is enabled only for a cycle or an explicit rollback operation.
Each transaction/action pair has weak fairness. There is no fair, unconditional Abort escape from a failed commit.
`eventualGc` requires each present hash to gain a committed owner or disappear, including transaction-local newly made blobs.
`HistoryRace` lets restore and rewrite contend on the old identity; its negative reachability probe must find the row wait.

| Property | Meaning | Negative witness |
| --- | --- | --- |
| `safe` | Every committed reference has a blob. | `UnsafeWitness` disables the FK as well as history-aware GC. |
| `noRefusedCommit` | Valid modeled work can add references and commit; the FK does not hide a collector fault. | `FkMasksGc`; `WriterNoLock`. |
| `gcSound` | The collector never selects a blob that current or historical references own. | `FkMasksGc`, with the FK enabled. |
| `collected` | Ended transactions leave no unreferenced blob. | `NoLock`; `OverRetain`. |
| `history` | Restore keeps old versions through a later edit of the new page id. | `LostHistory`. |
| `live` | Fair work ends and final unused blobs disappear. | `NoCommit`; `NoGc`. |

Reachability witnesses negate `noWriterRace`, `noCopyRace` and `noDeadlock`.
They show a writer before reference insertion, a copy waiting on its purged source, and a two-hash wait cycle.
A model deadlock witness is an over-approximation, not a reproduced application deadlock.

The FK makes committed dangling references impossible by construction. `safe` alone is therefore insufficient.
`gcSound` checks the collector's decision, and `noRefusedCommit` rejects a fault hidden by an FK refusal.
`NoCommit` must fail progress. `OverRetain` must fail without any FK refusal.

## Native binding

`StorageReplay.qnt` imports `Lifecycle.qnt` and specializes its actual transitions into selected schedules.
It does not copy the model's storage decisions. Quint Connect generates ITF traces and dispatches those transitions.
`storage-replay.mjs` compares every committed `(owner, revision, hash)` reference and blob after each action.
The driver uses database reads for that comparison.

| Trace | Real code |
| --- | --- |
| `StorageRemovers` | `deleteContentRow`, the owner cascade, and installed collector triggers. |
| `StorageWriter` | `storeArtifactBlob` in its real authorization transaction; reference insertion follows the held upsert. |
| `StorageCopy` | `readCopyContent` waits on its source row, then refuses the purged source. |
| `LifecycleReplay` | Real upload, replacement, duplicate, trash, restore, purge, unused upload, rollback, and space deletion. |
| `CancelReplay` | A remover rolls back after its collector runs. |

The first three traces bind Lifecycle directly. The full lifecycle and cancellation traces retain the separate finite
`Replay.qnt` schedule. Restore additionally compares old version row ids, revisions, hashes, timestamps and properties.
It requires the old id to have no remaining versions.

Concurrent schedules expose deferred triggers with `SET CONSTRAINTS ALL IMMEDIATE` before COMMIT.
No later reference write occurs in that transaction. Collector bodies and locks remain unchanged.
The driver records actual waits through `pg_stat_activity`, and awaits their settlement after the blocker ends.
StorageWriter requires the collector wait. Its transaction has a statement deadline, and cleanup ends external blockers first.
The model's GC lock/check/delete steps map to phases within one real trigger invocation.
Only committed state is compared between those steps; internal PL/pgSQL state is not inspected.

## Plants

Each plant changes source, executes its installed SQL or emitted JavaScript, restores exact bytes, and requires green again.
Receipts record both source and executable artifact hashes. Tool errors do not count as detected faults.

| Plant | Required red |
| --- | --- |
| `ignore-versions` | The real history FK refuses a rewrite commit. This tests refusal, not collector correctness alone. |
| `writer-no-lock` | `DO NOTHING` removes the upsert lock; `WriterGuardMismatch` reports that GC failed to wait before Link. |
| `no-gc-lock` | The final Lifecycle-bound remover trace has no references but retains its blob. |
| `gc-history-any-page` | An unrelated document version prevents artifact GC; the FK cannot detect this leak. |
| `old-history-id` | The emitted restore function loses historical rows through the real owner cascade. |

## Limits

- The finite scenarios do not cover every combination of page operations, arbitrary history depth, or unbounded transactions.
- The native replay selects schedules. It does not replay every state enumerated by TLC.
- Two-hash deadlock victim selection and the background index/OCR actors are modeled only through their storage effects.
- Authorization admission, HTTP behavior, browser behavior and deployment are outside this proof.
- Production lock wait duration is not bounded. Liveness assumes fair work and PostgreSQL deadlock resolution.
- The native cancellation trace demonstrates rollback. It does not prove a production statement timeout.

[Run the checks](RUN.md) lists the commands and prerequisites.
