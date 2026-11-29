Reviewed `1bb2b63..e493ecc`, read-only. **Fix before release.** “Verified” below means I traced the code path end to end; I did not run browser or database gates.

1. **Blocker — verified — F02, F18: access revocation can leak a comment through the socket.**  
   [service.ts:169](../../../server/comments/service.ts#L169), [dispatch.ts:26](../../../server/notifications/dispatch.ts#L26).\
   A recipient passes `canRead`, then loses page access while delivery awaits database work; `listNotificationsByIds` expands the comment without authorization, and `sendToUser` sends its excerpt and page title. The socket watches account access, not this page.  
   **Fix:** Send a content-free refresh signal and fetch comment notices through the authorized feed.

2. **Major — verified — F03: deleting your first comment deletes other authors’ replies.**  
   [service.ts:119](../../../server/comments/service.ts#L119), [store.ts:154](../../../server/comments/store.ts#L154).\
   Alice starts a thread, Bob replies, and Alice deletes her first comment; the ownership check passes, then `deleteThread` erases Bob’s body too, without administrator rights or a moderation audit. This contradicts ADR 0017’s own-comment rule.  
   **Fix:** Tombstone the first comment while retaining the thread, and reserve whole-thread deletion for page administrators.

3. **Major — verified — F21, F22: thread creation can race restore or purge and leave unreachable rows.**  
   [service.ts:64](../../../server/comments/service.ts#L64), [060_page_comments.sql:19](../../../db/migrations/060_page_comments.sql#L19).\
   A request passes page authorization, pauses before inserting, then resumes after trash restore remaps existing threads or purge removes them; it inserts against the old page ID because it locks no page row and has no page foreign key. Restore misses that thread, or permanent deletion leaves it behind.  
   **Fix:** Lock and validate the live `page_content` row inside the comment transaction, and bind threads to that durable row with a foreign key.

4. **Major — verified — F19: cached notifications retain deleted text and dead links.**  
   [CommentsPanel.tsx:128](../../../web/src/app/comments/CommentsPanel.tsx#L128), `web/src/app/header/NotificationsBell.tsx:178`.\
   After a notice enters the query cache, deleting its comment refreshes only comments; opening the bell still renders the cached excerpt. Trashing its page can likewise leave a cached link that opens a missing page. The fresh HTTP feed correctly excludes these rows.  
   **Fix:** Invalidate affected notification feeds on deletion and revalidate cached notices when the bell opens.

5. **Major — verified — F25: sending one reply can erase the next draft.**  
   [CommentsPanel.tsx:47](../../../web/src/app/comments/CommentsPanel.tsx#L47).\
   Submit reply A over a slow connection, then replace the textarea text with reply B while A is pending; the textarea remains editable, and A’s completion unconditionally calls `setBody('')`, losing B.  
   **Fix:** Disable the textarea while submitting, or clear it only if its current value still equals the submitted value.

6. **Major — verified — F24: actual window focus does not trigger the promised refresh.**  
   [useComments.tsx:38](../../../web/src/app/comments/useComments.tsx#L38).\
   Keep Sotai visible beside another window, add a comment from another client without notifying this user, then refocus Sotai; the installed TanStack focus manager subscribes only to `visibilitychange`, so no refetch occurs. Reopening the page does refetch.  
   **Fix:** Add an actual window `focus` listener that invalidates the current page’s comments.

7. **Major — verified — F16: notification failure becomes permanent after a successful reply.**  
   [service.ts:82](../../../server/comments/service.ts#L82), [service.ts:183](../../../server/comments/service.ts#L183).\
   The reply commits, then a notification insert fails; delivery catches and logs the error, the request still returns success, and no retry record exists. Earlier participants never receive that notice.  
   **Fix:** Persist notification work atomically with the comment and retry delivery from that durable record.

8. **Minor — verified — F16: deleting a reply silently removes its author from later notifications.**  
   [store.ts:166](../../../server/comments/store.ts#L166).\
   Bob deletes his only reply in Alice’s live thread; when Carol replies later, `participantIds` excludes Bob through `NOT deleted`, although ADR 0017 says earlier participants receive replies and defines no unsubscribe rule.  
   **Fix:** Include retained authors of deleted replies when selecting earlier participants.

9. **Minor — verified: inaccessible notices can hide accessible notices from the feed.**  
   [store.ts:302](../../../server/notifications/store.ts#L302), [routes.ts:109](../../../server/notifications/routes.ts#L109).\
   A user has 50 newer notices for pages they can no longer read and one older readable notice; SQL takes 50 before authorization filtering, so the readable notice disappears while the unread count can remain positive.  
   **Fix:** Apply visibility filtering before the final limit, fetching further candidates as needed.

No problem found in these remaining failure paths:

- **F01:** `routes.pageForWrite` and `service.requireWrite` require editor rights.
- **F04:** `service.deleteComment` permits page administrators to delete another author’s comment.
- **F05:** `pageForWrite → requireWriteScope` rejects tokens without write scope.
- **F06:** Routes accept one page ID; `requirePageRole` derives its space, and `getThread` matches both page and thread IDs.
- **F07:** `anchorForRange` uses start association `0` and end association `-1`; `resolveAnchor` verifies both positions belong to the supplied `Y.Text`.
- **F08:** `roomSnapshot` persists Yjs identities; an in-memory snapshot reload preserved the tested ranges.
- **F09:** `replaceDocText` deletes and reinserts in the existing document; tested full rewrites collapsed old ranges, which `resolveAnchor` treats as detached.
- **F10:** Anchors stay in comment tables; the editor decoration path does not write Markdown.
- **F11:** `lockThread → FOR UPDATE OF t` serializes reply, resolve and delete; resolved replies return 409 and deleted threads return 404.
- **F12:** Root deletion hides the thread and erases its replies together, so it leaves no visible orphan replies; finding 2 covers the authority violation.
- **F13, F14:** `commentBodySchema` rejects whitespace-only bodies and bodies above 10,000 characters on create, reply and edit.
- **F15:** `renderCommentMarkdown` drops raw HTML and sanitizes links; direct execution removed tested scripts, event-handler HTML, JavaScript links and images.
- **F17:** `notify` excludes the actor before delivery.
- **F20:** `requirePageRole` cannot find a trashed page’s removed index row.
- **F23:** Author and resolver reads join the retained user row; removal tombstones that row and leaves comments intact.

Migration 060 has the expected thread/comment indexes, user references, comment cascades, paired resolution fields, and notification kind/reference checks. Notification inserts retain the per-recipient transactional user-removal fence. Its **formal source binding is stale**: sync commit `e169d87` predates changes to notification routes/store and migrations; I did not rerun the formal gate.

Of the six choices enumerated in the brief: 409 on resolved replies is consistent; root deletion conflicts with the ADR; requiring edit rights for own edits/deletes adds an unstated restriction; omitting space is sound with global page IDs; mention deduplication is consistent; quotes and anchor correspondence are accepted without checking page text (`service.createThread`). The other three choices were not specified.

memo: done page comments cross-family source review of 1bb2b63..e493ecc; failed page comments ownership: deleting an own root erases other authors' replies; ids branch page-comments, e493ecc [[effect-folio-page-comments]]