# Source review: page index consistency at `4d850cc`

Reviewed source: `4d850ccb6473c76f1b145aa7c5aa8167bd666a2a` (branch
`index-consistency`, ADR 0025 phase 2). Previous sync commit:
`21c2431e4a294bc9742acec458c2b7fcc598e77f`.

`main` (`f655d92`) changes no covered file. The branch changes 13:

| File | Change | Fence effect |
| --- | --- | --- |
| `server/auth/personalData.ts` | `withPersonalDataWrite` is split into a join path and an own-transaction path, both through `fencedWrite` | Inside an open authorization or personal transaction it joins that client, as `withTransaction` did before. Outside, it opens its own transaction and sets the optional `statement_timeout` first. In both paths the first statement of the scope is `SELECT 1 FROM users WHERE id = $1 AND disabled = false FOR SHARE`, and no row throws 401 before `write`. `Fence`, `Write`, `Commit` and `Abort` are unchanged. |
| `server/auth/personalDataAdapter.ts` | `transaction` joins an open transaction instead of calling `withTransaction` | Same client as before; the fenced adapter methods still call `withPersonalDataWrite`. |
| `server/db/pool.ts` | `withTransaction` throws inside an open transaction; a COMMIT that Postgres answers with ROLLBACK throws; checkout times out after 5 s; shutdown destroys handed-out clients after its budget | A nested call now fails and rolls back the outer transaction instead of joining it. That refuses a write; it never adds one. The removal's `FOR UPDATE` and each writer's `FOR SHARE` stay on one client until COMMIT or rollback. A checkout timeout ends a write before `BEGIN`. A destroyed client rolls back (`Abort`, `RemovalAbort`). |
| `server/authorization/store.ts` | `refresh` queues one refresh behind a running one; `transaction` bumps `space_index_gen` before COMMIT and indexes committed pages after the client is released | Queue entry, `pg_advisory_xact_lock(590161, 0)` and the refusal from a personal scope are unchanged. The generation row is written only inside the queue and takes no `users` lock. The post-commit index holds no queue entry, no `users` lock and writes no personal row. |
| `server/content/pageContent.ts` | `writePageContent` takes a scope: its own transaction, or the caller's authorization client | `recordAssignments` still runs after the `page_content` `FOR UPDATE` in the body transaction: unqueued for its own transaction, queued when it joins the authorization client. Its per-recipient fences are unchanged. |
| `server/authorization/resources.ts` | Writers read the page after the transaction (`savedMeta`, `createdMeta`); `movePageToPath` splits into a wrapper and `moveToParentPath` | Reads after COMMIT only. `createPage` keeps `recordAssignments` inside the queue. |
| `server/storage.ts` | Page index writers leave; copy and delete join the caller's transaction | No personal-data writer. The two erasure-only updates move to lines 978 and 982 (`insertSpaceRow`); their SQL is unchanged. |
| `server/content/newTextPages.ts` | Created text pages get an identity row; the index writer derives the rest | No personal row. |
| `server/assetPublish.ts` | `noteSpaceChange` replaces link resolution | No personal row. Transfer staging still fences through `assetTransfer/session.ts`. |
| `server/auth/http.ts` | `get-session` calls `authorization.refresh()` before it reads the state | Read of committed kernel state. No write. |
| `server/shares.ts` | `resolveShareToken` refreshes first | Read only. `createShareLink` and its fence are unchanged. |
| `db/migrations/064_page_index_consistency.sql` | Index columns, `space_index_gen`, link columns | No personal table and no foreign key to `users`. |
| `package.json` | `gate:page-index` script | None. |

## Conclusion

In sync. No personal-data writer is added or removed. Every writer keeps its
fence statement first, on its transaction client, and keeps its queue
classification. The lock order stays queue, then user row; or user row
without the queue. No model, property, mutant or bound changes. No product
bug.
