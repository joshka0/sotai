Reviewed `22e895e..87ae526` and ADR Amendment 1, read-only. **Fix before release.** Six findings are fixed; three are partly fixed. These are source conclusions. I did not rerun the reported 32/32 gate.

- **NEW — Major: notification work can exhaust the connection pool and deadlock.** [service.ts:186](../../../server/comments/service.ts#L186), [service.ts:201](../../../server/comments/service.ts#L201), [pool.ts:88](../../../server/db/pool.ts#L88).\
  Ten concurrent replies can occupy the default ten connections. The thread-lock holder then calls `userIdsByUsername` or `findUserById` through the pool and waits for another connection; the other transactions cannot finish. Plain `withTransaction` does not publish its client to those helpers, and no acquisition timeout is configured. Pass the transaction client through these reads.

- **NEW — Major: editing migration 060 leaves existing databases without the cascade.** [060_page_comments.sql:21](../../../db/migrations/060_page_comments.sql#L21), [migrate.ts:42](../../../db/migrate.ts#L42), [trash/service.ts:98](../../../server/trash/service.ts#L98).\
  A database that already applied 060 skips the changed file. Purge now omits its explicit thread deletion, so it leaves threads, comments and notices behind on that database. Add the foreign key in a new numbered migration, with existing rows handled explicitly.

- **#3 — Partly fixed; original Major.** [store.ts:151](../../../server/comments/store.ts#L151), [restoreRows.ts:35](../../../server/trash/restoreRows.ts#L35).\
  Fresh schemas are fixed: every comment write locks and checks the live content row; restore moves threads **before** deleting the old row; purge cascades through content → threads → comments → notices. A delayed write after trash/restore fails the live-row check. Existing schemas retain the migration defect above.

- **#4 — Partly fixed; original Major.** `web/src/app/header/NotificationsBell.tsx:143`, `web/src/app/header/NotificationsBell.tsx:245`.\
  Own deletions invalidate the feed, and reopening hides cached excerpts until refetch succeeds. However, cached headlines, page titles and links still render immediately. Trash the page in another client, then open the bell with a slow or failed refetch: its dead link remains clickable. Gate the whole comment row on successful revalidation.

- **#9 — Partly fixed; original Minor. The new cap preserves the same failure.** [routes.ts:110](../../../server/notifications/routes.ts#L110).\
  Scanning windows fixes the original 50-row case, but stops at 40 × 50 candidates. With 2,000 newer inaccessible notices and one older readable notice, the readable notice still disappears while unread remains positive. There is no continuation API.

- **#1 — Fixed; original Blocker.** [dispatch.ts:52](../../../server/notifications/dispatch.ts#L52), [routes.ts:119](../../../server/notifications/routes.ts#L119).\
  Revoking access between notification insertion and socket delivery now yields only `{type:'refresh'}`. Comment content leaves through HTTP only after the recipient’s page-read check and filtering. Reading excerpts internally before that check does not send them to the client.

- **#2 — Fixed; original Major.** [service.ts:141](../../../server/comments/service.ts#L141).\
  Alice deleting her own root now erases only her text and retains Bob’s replies. Whole-thread deletion requires an administrator deleting another author’s root; moderation records an audit event.

- **#5 — Fixed; original Major.** [CommentsPanel.tsx:50](../../../web/src/app/comments/CommentsPanel.tsx#L50).\
  If reply B replaces the textarea while A sends, A’s completion retains B through the functional state update.

- **#6 — Fixed; original Major.** [useComments.tsx:46](../../../web/src/app/comments/useComments.tsx#L46).\
  Refocusing a window that remained visible now invalidates its comments through an actual window `focus` listener.

- **#7 — Fixed for atomic persistence; original Major.** [service.ts:92](../../../server/comments/service.ts#L92), [notifications/store.ts:217](../../../server/notifications/store.ts#L217).\
  Notification inserts use the comment’s client; an insert error rolls back both. Concurrent recipient removal is fenced by the user-row share lock: removal either follows the insert and deletes the notice, or wins first and the disabled recipient is skipped. Refresh follows commit; losing that signal leaves the durable notice available through HTTP.

- **#8 — Fixed; original Minor.** [store.ts:184](../../../server/comments/store.ts#L184).\
  Bob deleting his only reply no longer removes him from later recipient selection; retained deleted comments still contribute their authors.

I found **no page/thread lock-order inversion**: comment writes take content before thread; restore and purge also take content first. Page-body writes lock content without taking thread locks. This is source inspection, not a concurrent runtime proof.

memo: done page comments fix re-review by source inspection at 87ae526; failed comment transaction connection ownership: nested pool reads can deadlock; failed notification cache revalidation: stale links remain; failed feed completeness: 2000 candidate cap; ids branch page-comments [[effect-folio-page-comments]]