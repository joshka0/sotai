# Layer 3 fix round 2 source review

Reviewed product: `5773fa5a259be1377fb7e6fa55c7a3f990b8e7bd`.
The earlier reviews and failing traces remain unchanged.

## Source order

- `server/collab.ts:1235` selects `writeTableInTransaction` inside a tool scope.
  That helper merges the durable snapshot and live history in a private document.
- `server/collab.ts:1638` selects `writeBoardSceneCommitted` inside a tool scope.
  `server/content/boardPersist.ts:19-38` builds and destroys a private document.
  It writes the body, snapshot and version through `writePageContent`.
- `server/content/pageContent.ts:129-159` commits before publishing the snapshot.
  An authorization transaction defers publication through `afterCommit`.
- `server/content/roomSaveOwner.ts:232` refuses an explicit tool flush.
  A tool request cannot join a shared writer that owns another async scope.
- `server/db/runWrites.ts:75-78` exposes scope membership without exiting it.
  The staged transactions retain the existing abort guard and write tracker.
- Fix1's abort, tracked statement drain, terminal and response order remains.
  Read `source-review-506e38f.md` for those paths.

A refused staged COMMIT leaves no tool edit in the live document.
A later shared autosave therefore cannot persist that refused edit.
An autosave of an already committed snapshot is outside this logical tool write.
The original shared-room trace no longer matches this source order.
The unchanged-model failure is retained as model drift, not a new source bug.

## Model changes

`RoomToolWrites.cfg` now binds `RoomSaveScoped` and `RoomPublishAfterCommit`
to TRUE. `RoomPublish` follows `CommitComplete`. `RoomRetryStart` permits a
shared writer to consume a prematurely published, uncommitted tool edit.
The new `room-publish-before-commit` mutant reverses only the publication flag.
It must fail `NoWriteStartsAfterAbort`. `room-save-outside-run` remains mandatory.

All three write properties keep their wording. One run and one write remain
the projection bound. Off and removal keep their six-second and ten-second
expiry events. No fairness forces a held COMMIT to finish. A deadline answers
failure; success requires the tracked COMMIT to settle.

The five write instances join the original ten runtime instances.
The eight write mutants join the original 23 mutants. No original property,
configuration, module or bound changes. The separate fence model is unchanged.

This is source and finite-model evidence. Native tests reported by the
implementer, Docker gates, SDK behavior and live acceptance are separate.
No product code or E2E test changes belong to this verification task.

## Read drain follow-up at df934d9

Reviewed follow-up: `df934d9fab877638cb3c9b2311f24836efd17195`.
`pool.ts:60-90` selects the untracked branch only inside a tool scope,
without an active transaction, for text that starts with SELECT.
That branch runs through `BEGIN READ ONLY`; it does not trust the prefix
as a guarantee. `commitRunWrite` still checks abort before starting it.
Every other direct query retains tracking. Statements inside an existing
transaction retain that transaction's tracked and guarded COMMIT.

The projection's write class is a durable application-row write.
PostgreSQL READ ONLY blocks INSERT, UPDATE and DELETE of persistent tables,
including those reached through functions. SELECT INTO is also refused.
Thus the excluded read branch adds no content or personal-row COMMIT.
The existing write actions, invariants and bounds remain unchanged.
A blocked read can outlive the run; its physical read-only COMMIT is not
an application-row write. This review does not establish prompt read release
or SDK cancellation.

READ ONLY does permit NOTIFY. The source comment claiming otherwise is
incorrect. `server/indexV2/store.ts:460` uses SELECT pg_notify. Notification
delivery is outside this durable-content write projection. The implementer
and coordinator received this caveat before final sync.

Sources: [PostgreSQL transaction access mode](https://www.postgresql.org/docs/current/sql-set-transaction.html)
and [PostgreSQL command classification](https://github.com/postgres/postgres/blob/master/src/backend/tcop/utility.c).
These restrictions do not promise absence of every temporary or disk write.

## Final product head after U11

Reviewed head: `b5b144f71e6c8d395b883e53f7dab4c2710030b3`.
`89ff5596fd909f4736f4bcca2d3f14f1d62e6f6f` changes context assembly:
a public run passes no space to `agentRulesMarkdown`. ADR 0016 records it.
This changes prompt input, not a modeled COMMIT or shutdown transition.
The source review checks that boundary; these models do not prove prompt secrecy.
`b5b144f` corrects the READ ONLY comment's NOTIFY claim. It changes no code.
The final sync target follows both the read-drain and U11 fixes.

## Final verification

Pre-sync: 15 source instances pass and all 31 mutants are caught; checker exit 2.
After review, sync advances to `b5b144f71e6c8d395b883e53f7dab4c2710030b3`.
The full synchronized rerun exits 0. Source counts, depths, temporal branches
and exact model/checker hashes match pre-sync. All 47 original configurations
and three original modules remain byte-identical. The separate fence also
exits 0 with two source instances and 12 caught mutants at the same sync.
All owned scratch and the runtime lock are absent after the checkers exit.

Gate-report commit `8e6a75a1669dc82eb1dd454903251829cd772181` changes only
`e2e/assistant-bedrock/GATE-REPORT.md`. It changes no covered source.
Both final source diffs remain empty against the reviewed `b5b144f` binding.
