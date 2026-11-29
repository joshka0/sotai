# Source review: page comment notifications

Reviewed source: `d1b508d` (branch `page-comments`, merged with `main` at
`4c6e051`). Previous sync commit: `5e4d753`. ADR: 0017.

## Covered changes since the sync commit

| File | Change | Fence effect |
| --- | --- | --- |
| `db/migrations/060_page_comments.sql` | New tables `page_comment_threads`, `page_comments`; `notifications.comment_id` and two kinds | Author columns reference `users(id)` and are retained on removal. No new personal table. |
| `server/notifications/store.ts` | New writer `insertCommentNotifications`; comment feed reads | New personal-data writer, see below. Reads add no lock. |
| `server/notifications/routes.ts` | Cursor feed, read filter | Reads only. `markNotificationsRead` is unchanged. |
| `package.json` | `gate:page-comments` script | None. |

## The new writer

`notifications/store.ts:insertCommentNotifications` runs on the client of
the comment transaction (`server/comments/service.ts`, `withTransaction`).
For each recipient, in sorted id order, it runs
`SELECT 1 FROM users WHERE id = $1 AND disabled = false FOR SHARE`. No row:
it skips that recipient and writes nothing for it. Otherwise it inserts one
`notifications` row. The comment transaction commits or rolls back once.

Model mapping: each recipient is an unqueued write of its owner (`w2`,
`o2`): `Fence`, `Write`, then the owning transaction's `Commit` or `Abort`.
A skipped recipient is a refused write that writes nothing
(`RefusedWritesWriteNothing`).

## Lock order

- The comment transaction never enters the authorization queue. Before the
  fence it locks `page_content` (`FOR SHARE`) and the thread (`FOR UPDATE`).
  The recipient check `canRead` reads in-memory authorization state
  (`authorization/store.ts:current`, `identity.ts:requestFor`); it takes no
  queue entry and no pool connection after boot.
- `recordAudit` for a moderated delete runs after the commit, outside the
  transaction.
- One transaction can hold several recipient `FOR SHARE` locks. Only the
  removal takes `FOR UPDATE` on a `users` row, and only on its target. The
  removal waits only for `FOR SHARE` holders of that target. A comment
  transaction that holds the target's lock waits for no lock that the
  removal holds, so no cycle exists. Sorted order also keeps two comment
  transactions free of a cycle; `FOR SHARE` locks do not conflict anyway.
- The removal does not lock `page_content`, comment threads or comments.

## Outside the personal write set

Comment threads and comments are retained content, like
`page_change_history.actor_id`. A comment of an author whose removal
committed first is stored under the Former member row. This matches ADR
0017; the removal does not delete comments.

## Conclusion

The new writer follows rule 2 and the unqueued lock order. The model, its
properties and its bounds stay unchanged. The binding table gets one row,
and the coverage list gets `server/comments/service.ts`.
