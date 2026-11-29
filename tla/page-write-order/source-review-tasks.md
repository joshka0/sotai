# Source review: tasks branch and main since `3a74f20`

Reviewed source: `aec7102863651d8d292df3c3301fbbbded052738` (branch `tasks`,
which contains `main` with Bedrock layer 3 and page comments). Previous sync
commit: `3a74f20`. The drift has 273 commits. Rules refer to `PROTOCOL.md`.

## Covered changes since the sync commit

| File | Change | Effect on the model |
| --- | --- | --- |
| `db/migrations/058_onboarding.sql` | `users.dismissed_hints`, `import_jobs` table | None: no content, version or event row. |
| `db/migrations/059_assistant_runtime.sql` | Runtime columns on assistant settings, conversations and runs | None. |
| `db/migrations/060_page_comments.sql` | `page_comment_threads` (FK `page_content`, cascade), `page_comments`, comment notices | Comment transactions lock `page_content` `FOR SHARE`, see below. No change to body, `rev`, `ydoc` or versions. |
| `db/migrations/063_task_assigned_notifications.sql` | `notifications.task_page_id` (FK `page_content`, cascade), `assigned_by` | Task notices are inserted in the body write transaction, see below. |
| `server/db/pool.ts` | `activeTransactionClient` adds the personal-data client; assistant tool calls get statement and lock timeouts, guarded COMMIT and tracked autocommit statements | A tool write is still one transaction. A refused COMMIT or a lock timeout rolls back: the request fails and commits nothing. No lock order changes. |
| `server/authorization/store.ts` | Refuses queue entry from a personal-data scope; tool statement bounds; guarded COMMIT; `withoutTransactionClient` also leaves the tool scope | The tail, BEGIN, commit-then-publish and `afterCommit` order are unchanged (rules 12, 15). A refused COMMIT is a rollback. |
| `server/authorization/resources.ts` | `createSpace` seeds a starter space inside the tail; `createPage` calls `recordAssignments` inside the tail after `saveNode`; rename drops its author argument | Seeding creates new rows through `indexNewTextPages` and `admitIndexedTree` in the same authorization transaction (rule 15). `recordAssignments` takes no `page_content` lock and no tail entry. |
| `server/collab.ts` | Flush merge moves to `content/roomMerge.ts`; flush awaits `reindexAfterFlush` after commit; `editDocBodyWith` and `editDocContentWith` use `replaceYText`; tool calls write tables and boards commit-first; auto-rename drops its author argument | See below. |
| `server/content/pageContent.ts` | `writePageContent` calls `recordAssignments` before COMMIT; `announceAssigned` after COMMIT | See below. |
| `server/content/roomSaveOwner.ts` | `flushExplicit` refuses a tool call | A tool write no longer queues a room flush; it commits first and publishes after (rule 13). Fewer interleavings. |
| `server/content/roomText.ts` | New `replaceYText` | See below. |
| `server/content/derivedWrites.ts` | `patchEntryContent` moves here from `storage.ts`; plain-text helpers move to `pagePlainText.ts` | Extraction. Index rows only, after the content commit. |
| `server/storage.ts` | Order/icon writers move to `content/pageOrderIcon.ts`; `stampIconCover` in `content/indexStamps.ts`; `createPage` writes initial properties into the seed text | Extraction: each moved writer keeps `writePageContent`, then the `pages_index` update. Initial properties are part of the first body and version (rules 6, 19). |
| `server/indexV2/store.ts` | `indexPageMeta` moves to `indexV2/pageMeta.ts` | Extraction: the same transaction, `pages_index` `FOR NO KEY UPDATE`, and derived rows. |
| `server/properties.ts`, `server/tags/rename.ts` | Sidecar index stamp moves to `stampSidecarWrite`; embedded property and tag writers no longer reindex directly | Index work only, after the content commit. The body writes are unchanged. |
| `server/routes.ts` | Import routes move out; space list adds counts; create space takes a template; rename drops its author argument | No body write order changes. |
| `server/spaceAppearance.ts` | Drops the author argument | None. |
| `server/trash/restoreRows.ts` | Moves comment threads and task notices to the new page id before the old row is deleted | Two more updates inside the restore transaction, after the locked select and the new content row (rule 18). No `page_content` lock is added. |
| `server/index.ts` | Theme, import-job interruption at start, comment routes, `bindSaveActor` hook | Start-up still finishes migrations and authorization load before listen. No content write order changes. |

## Body writes

`writePageContent` now calls `tasks/assignments.ts:recordAssignments` after
the update and the version insert, before COMMIT. It reads `pages_index`,
`space_settings` and `users`, checks the page right in memory
(`effectivePageRole`, no tail entry), locks recipient `users` rows
`FOR SHARE` and inserts notices. So rule 12 still holds: the transaction
never waits for the authz tail while it holds the row lock. A share lock can
wait for the user removal's `FOR UPDATE`. The removal holds the tail but
takes no `page_content` lock, so no cycle exists (the user removal fence
model checks that lock order). The notices commit with the body or not at
all; they do not change body, `rev`, `ydoc` or the version. Model steps
`BodyCommit` and `FlushCommit` stay one transaction.

`announceAssigned` joins `publishSnapshot` and `noteCommittedFlush` in the
after-commit step (rules 7, 13). It is an in-process socket push.

## Collab flush

`mergeRoomIntoRow` is the old flush callback, moved: it applies the room
state to the locked `ydoc` (rules 1, 2). After a committed flush,
`persistDoc` starts the auto-rename without waiting and then awaits
`reindexAfterFlush`. That writes derived index rows after the commit and
logs a failure; the flush stays committed (ADR 0018, amendment 5). The
model's `FlushCommit`, retry and room-close steps are unchanged; the index
is outside the model.

Inside a structural transaction, `flushExplicit` runs `persistDoc` on the
tail's client, so the reindex statements run there too. A failed index
statement aborts that transaction, and the structural write rolls back.
`flushExplicit` consumes the dirty generation only in `afterCommit`, so the
room keeps the edit. This is a rollback, not a lost update.

## Replace through the room

`editDocBodyWith` (H1 rename, link rewrite) and `editDocContentWith` (tag
rename) now apply `replaceYText`: they keep the common start and end of the
old and new text and replace only the span between. The model's `Replace`
already keeps items whose text is in the target and removes every live item
whose text is not. `replaceYText` removes every item outside the common
start and end, so every item that the target does not contain is removed
(`ReplaceHolds`), and inserts only the new span (`NoDuplicateText`). The REST
replace and version restore keep the whole-text replacement (`66f4cce`):
both remove every live item and apply to the locked, merged `ydoc`, so
rules 2, 8 and 13 hold.

## New lock holders and writers

- Comment transactions (`comments/service.ts`, `comments/store.ts:lockLivePage`)
  lock `page_content` `FOR SHARE`, then a thread `FOR UPDATE`. They never
  enter the tail. Trash restore locks `page_content` `FOR UPDATE` and then
  updates threads: the same order. A body write waits for a comment
  transaction like any row lock.
- `content/boardPersist.ts:writeBoardSceneCommitted` (assistant tool on a
  live board) captures the room state before `writePageContent`, merges it
  with the locked `ydoc` under the lock, commits with a version, and
  publishes after COMMIT. Committed state is read under the lock (rule 1).
  A room edit made between capture and lock is neither committed nor seen,
  so it stays in the room like an edit made after the write; a Yjs merge
  keeps every committed tombstone. Rules 1, 2, 6 and 13 hold.
- `content/pageOrderIcon.ts`, `content/indexStamps.ts`, `initialProperties.ts`
  and `indexV2/pageMeta.ts` are extractions or derived writes, listed above.

## Conclusion

In sync. No step of the model changes order, and no property, bound or
mutant changes. The binding table gets rows for the task notices and the
comment page lock. The coverage list gets the new modules that hold covered
steps: `server/content/roomMerge.ts`, `server/content/indexStamps.ts`,
`server/content/pageOrderIcon.ts`, `server/content/boardPersist.ts`,
`server/tasks/assignments.ts`, `server/initialProperties.ts`,
`server/indexV2/pageMeta.ts`, `server/starterSpace.ts`,
`server/comments/service.ts` and `server/comments/store.ts`. No product bug.

## Merge with main at `21c2431`

Reviewed source: `21c2431e4a294bc9742acec458c2b7fcc598e77f` (merge of `main`
at content ingest into `tasks`). The merge set the sync commit to main's
`0386796`, which `tla/release-0386796-source-review.md` reviews. The drift
from `0386796` to `21c2431` is the tasks branch, reviewed above, plus these
merge resolutions:

- The task migration is renamed to
  `db/migrations/062_task_assigned_notifications.sql`; `061` is now content
  ingest. Its SQL is unchanged.
- `server/indexV2/pageMeta.ts` and `server/indexV2/store.ts` take main's
  tree-aware `indexPageMeta`. They do not differ from `0386796`.
- `server/storage.ts` imports `indexNewTextPages` from main's
  `content/newTextPages.ts` beside the tasks imports.
- `server/content/derivedWrites.ts` imports both `docIndexText` and
  `docIndexTextFromTree`.
- `server/mcpRoutes.ts` runs `server.connect` and `transport.handleRequest`
  inside `runAsSaver(auth.user.id, ...)`, beside main's `transferCaller`.
  `runAsSaver` only sets an `AsyncLocalStorage` value that
  `recordAssignments` reads to skip the saver. It adds no await, lock,
  transaction or credential.

Write-order effect: none. `indexNewTextPages` keeps its body, version and
index order in `content/newTextPages.ts`, which the merged coverage list
already holds. The resolutions are imports and an async-context wrapper.
In sync; no binding change. No product bug.
