# Source review: commenter role and page-level threads (ADR 0021)

Date: 2026-10-29. Reviewed source: `d52658723a90d7e4459c3c9deec4ba8285aae0e3`
against the earlier sync `0386796cbe8addbe667996fd99f0d087bbbc29c9`.
Models: `tla/page-write-order`, `tla/user-removal-fence`.

| File | Change | Verdict |
|---|---|---|
| `db/migrations/062_page_level_comment_threads.sql` | Drops `NOT NULL` on `anchor_start`, `anchor_end` and `quote`; adds a check that all three are set or all are null. | No new table, lock, trigger or write step. Unchanged modeled order. |
| `server/comments/service.ts` | The write right becomes `requireComment` (kernel `Comment` action); `setResolved` needs `mayResolve`. `createThread` passes an optional anchor and quote. | Each write still runs `lockPage` or `lockThread`, then its statements, then `notify`, in one transaction. The checks run before the transaction. The comment notification fence path is unchanged. Unchanged modeled order. |
| `server/comments/store.ts` | `insertThread` takes an optional anchor and quote and writes null for a page-level thread. `toThread` maps a null target. `Viewer.mayWrite` becomes `mayComment`. | Same single INSERT on the caller's transaction. Reads are unchanged. Unchanged modeled order. |

No model, property, mutant or bound changes. A page-level thread is a
comment row like any other for both models: neither model reads the anchor.
