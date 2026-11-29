# Source review: task assignment notifications

Reviewed source: `aec7102863651d8d292df3c3301fbbbded052738` (branch `tasks`).
Previous sync commit: `d1b508dfcb7e3061a0814835965afe362726c717`. ADR: 0018.

## Covered changes since the sync commit

| File | Change | Fence effect |
| --- | --- | --- |
| `db/migrations/063_task_assigned_notifications.sql` | `notifications.task_page_id` (FK `page_content`, `ON DELETE CASCADE`), `notifications.assigned_by` (FK `users(id)`, no cascade), kind `task_assigned` | A task notice is owned by `user_id`, the recipient. `assigned_by` is a reference to the saver, retained like comment authorship. The user row is never deleted (ADR 0012), so the FK never blocks a removal. |
| `server/notifications/store.ts` | New writer `insertTaskNotifications`; task rows in the feed reads | New personal-data writer, see below. Reads add no lock. |
| `server/notifications/routes.ts` | Feed and unread count include task rows | Reads only. |
| `server/storage.ts` | Order/icon writers move to `content/pageOrderIcon.ts`, `patchEntryContent` to `content/derivedWrites.ts`; `createPage` takes initial properties | No personal-data writer. The two erasure-only updates move to lines 1093 and 1097; their SQL is unchanged. |
| `package.json` | `gate:tasks` script | None. |

## The new writer

`notifications/store.ts:insertTaskNotifications` runs on the caller's
transaction client. For each recipient, in sorted id order, it runs
`SELECT 1 FROM users WHERE id = $1 AND disabled = false FOR SHARE`. No row:
it skips that recipient and writes nothing for it. Otherwise it inserts one
`notifications` row for that recipient. Its only caller is
`tasks/assignments.ts:recordAssignments`. That function first reads
`pages_index`, `space_settings` and `users` without locks, and checks each
candidate with `auth/session.ts:effectivePageRole`. That check reads the
in-memory authorization state (`authorization/store.ts:current`,
`authorization/identity.ts:requestFor`). It takes no queue entry. All page
right checks finish before the first `FOR SHARE`.

Model mapping: each recipient is a write of its owner: `Fence`, `Write`,
then the owning transaction's `Commit` or `Abort`. A skipped recipient is a
refused write that writes nothing (`RefusedWritesWriteNothing`).

## Every path to `recordAssignments`

1. `content/pageContent.ts:writePageContent`. The call is the last
   statement group in the `withTransaction` callback, after the
   `page_content` `FOR UPDATE`, the update and the version insert. The
   callback then returns, and the transaction commits. `announceAssigned`
   runs after the commit (in-process socket push, no SQL).
   - Outside the authorization queue (HTTP saves, collab room flushes, the
     properties API, MCP tools, assistant tool calls): `withTransaction`
     opens its own transaction. `db/pool.ts:withTransaction` reuses only an
     authorization or personal-data client; a plain transaction is not
     visible to nested code. No statement after the first `FOR SHARE`
     enters `authorization/store.ts:transaction`, so the share locks end at
     that COMMIT. This is an unqueued write (rule 5). The `apply` callback
     runs before `recordAssignments`, so it holds no share lock even if it
     awaited the queue.
   - Inside the authorization queue (structural writes such as move and
     rename, and `createPage`): `withTransaction` reuses the queue's client. The share
     locks are taken inside the queue. This is a queued write (rule 5).
   - Assistant tool calls add statement and lock timeouts and a guarded
     COMMIT (`db/runWrites.ts`). A refused COMMIT rolls back the notices
     with the body.
2. `authorization/resources.ts:createPage`, when the request has initial
   properties. It runs inside `store.transaction` after `saveNode`, on
   `store.transactionClient()`. Queue first, then the recipient share locks.
   This is a queued write.

The properties API reaches path 1 through
`properties.ts:updatePageProperties` and `storage.rewriteDocFrontmatter`.
MCP tools reach it through the `collab.ts` and `storage.ts` writers. Neither
adds a queue entry after the body write starts.

## Lock order

- Unqueued: `page_content` `FOR UPDATE`, then recipient `users` rows
  `FOR SHARE` in sorted id order, then the notice inserts, then COMMIT.
- Queued: the queue, the structural row locks, then the same recipient
  share locks.
- Each notice insert also takes `FOR KEY SHARE` on the `assigned_by` user
  row (foreign key check). `FOR KEY SHARE` conflicts with the removal's
  `FOR UPDATE`, so the removal also waits for such a holder. That holder is
  of the same class as a share-lock holder in the model: an unqueued holder
  never enters the queue, and a queued holder already owns it. The saver is
  never a recipient (`recordAssignments` skips the actor).
- The removal takes `FOR UPDATE` only on its target. It does not lock
  `page_content`, `pages_index`, `space_settings` or other users. A save
  that waits for the target's row holds no lock the removal waits for, so
  no cycle exists.

## Removal effects

- `authorization/removeUser.ts:deletePersonalData` deletes
  `notifications WHERE user_id = target`. This covers the target's task
  notices. A save that took the target's share lock first commits before
  the removal's `FOR UPDATE` returns; the removal's later `DELETE` sees the
  committed row and deletes it. A save that waits behind the removal reads
  `disabled = true` and skips the target.
- Notices of other users with `assigned_by = target` stay, as the comment
  author does (ADR 0017, ADR 0018). The feed shows that user as Former
  member. A save that waited behind the removal for the `assigned_by` key
  lock inserts such a notice for another recipient; this is not a personal
  row of the target.

## Conclusion

In sync. `insertTaskNotifications` follows rule 2. Every path to it follows
rule 5: unqueued saves never enter the queue while they hold a share lock,
and `createPage` takes its share locks inside the queue. The model, its
properties, bounds and mutants stay unchanged. The binding table gets one
row and corrected erasure line numbers. The coverage list gets
`server/tasks/assignments.ts`, `server/content/pageContent.ts` and
`server/authorization/resources.ts`, the transaction owners of the writer.
No product bug.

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

Fence effect: the merged authorization queue also takes main's advisory
queue lock after BEGIN. `createPage` still takes recipient share locks
inside that queue; unqueued page saves take neither queue. Content ingest
(`markdownImport/commit.ts`) creates pages inside the queue through
`indexNewTextPages` and does not reach `recordAssignments`. The asset
transfer writers do not call `writePageContent`. In sync; no binding
change. No product bug.
