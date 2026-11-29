# Source review: page index consistency at `4d850cc`

Reviewed source: `4d850ccb6473c76f1b145aa7c5aa8167bd666a2a` (branch
`index-consistency`, ADR 0025 phase 2). Previous sync commit:
`21c2431e4a294bc9742acec458c2b7fcc598e77f`
(`source-review-tasks.md`).

Coverage is all of `server`, `shared`, `db`, both package files and the two
transfer documents. From `21c2431` to `4d850cc`, 120 covered files change.
`main` (`f655d92`) changes none of them; the branch changes all of them.
No file under `server/assetTransfer/`, `server/mcpRoutes.ts`,
`server/assets.ts`, `server/content/assetFiles.ts`,
`server/authorization/removeUser.ts`, the two transfer documents or
`package-lock.json` changes.

## Covered changes

| Changed group | Refinement effect |
| --- | --- |
| `server/authorization/store.ts:transaction` | See "Authorization transaction" below. Queue entry, the advisory lock `pg_advisory_xact_lock(590161, 0)`, the revision replay and COMMIT before publication are unchanged. |
| `server/assetPublish.ts:publishAssetMetadata` | `pageIndex.resolveLinks(...)` becomes `noteSpaceChange(space)`. Path allocation and the `space_files` insert stay on the admission client. The binding strings (`assetMetadata`, `storeAsset`, `publishAsset`, `if (!transactionClient())`) are unchanged. |
| `server/auth/personalData.ts:withPersonalDataWrite` | Inside an open authorization transaction it joins that client and takes `users ... FOR SHARE` there, as before. Outside, it opens its own transaction. `Locks.Take` keeps the same lock order: queue, then enabled user, then reservation or session rows. |
| `server/db/pool.ts` | `withTransaction` no longer nests; it throws inside an open transaction. No transfer path calls it. The pool gets `connectionTimeoutMillis: 5000`, a per-client `error` listener and the shutdown helper `closeHandedOutClients`. See "Pool and shutdown" below. |
| `server/auth/personalDataAdapter.ts` | Its `transaction` joins an open transaction instead of calling `withTransaction`. Same client as before. |
| `server/markdownImport/commit.ts` | `indexNewTextPages` no longer parses in the import deadline. `withinDeadline`, the store-before-admission order and the metadata call are unchanged; the source binding checks them. |
| `server/mcp/pageWrites.ts`, `server/mcpOutputSchemas.ts` | Front matter checks for `create_page` and `update_page`. No transfer tool changes. |
| `db/migrations/064_page_index_consistency.sql` | Adds index columns to `page_content`, the table `space_index_gen` and two link columns. No transfer, session, reservation, chunk or receipt table changes. `061_content_ingest.sql` is unchanged. |
| Page index phase 2: `server/indexV2/*`, `server/content/*`, `server/collab.ts`, `server/storage.ts`, `server/routes.ts`, `server/pagePutRoute.ts`, `server/properties.ts`, `server/trash/*`, `server/ocr/*`, `server/frontmatter*.ts`, `server/offThread.ts`, `server/lineEndings.ts`, `server/sidecarText.ts` and the other page writers | Content and index writers. The transfer code calls none of them. |
| Shutdown and sockets: `server/shutdown.ts`, `server/index.ts`, `server/notifications/socket.ts`, `server/treeSignal.ts` | See "Pool and shutdown" below. `index.ts` still starts `startTransferCleanup` at its old place; shutdown now stops it in step 1, before admitted requests finish. Cleanup uses `SKIP LOCKED` and only reduces charges, so stopping it early adds no transfer state. |
| Authorization reads: `server/auth/session.ts`, `server/auth/http.ts`, `server/shares.ts`, `server/authorization/visibility.ts`, `server/authorization/resources.ts`, `server/publicSites.ts`, `server/export/shareScope.ts` | Page roles match by id; anonymous checks call `refresh()`. `checkTarget` and `confirmIdentity` run inside the admission transaction, which replays the committed revision itself. |
| `shared/*`, `package.json` (`gate:page-index`) and tests | No transfer type, limit or transition. |

## Authorization transaction

Completion admission (`complete.ts:inQueue`) still runs its callback inside
`transaction`. The transaction adds two steps:

1. Before COMMIT, when the callback noted a space change, one
   `INSERT INTO space_index_gen ... ON CONFLICT DO UPDATE` statement runs on
   the admission client. A completion notes its space through
   `publishAssetMetadata`. The row lock on `space_index_gen` is held until
   COMMIT. Only this statement writes the table, and it runs only inside the
   authorization queue. Readers use plain `SELECT`. So no transaction waits
   on this row while it holds a transfer lock, and `Locks.tla`'s
   `NoLockCycle` and `CommonOrder` still describe the lock order. A failure
   of the statement rolls back like any precommit failure (`Crash`).
2. After COMMIT and after the client goes back to the pool, the outermost
   call indexes the committed pages and wakes the sweeper. A completion
   commits no page content, so `indexCommittedPages` does not run for it;
   `wakeSweeper` is synchronous and does not throw.

`permit.fence()` remains the last statement of the callback. The revision
update and the generation statement follow it, before COMMIT; the session
and global queue locks are held across both, as for the revision update
before this change. `PermitLoss.Fence`, `Commit` still hold. The receipt
commits before `Respond`; a retry reads the saved receipt (`RetryReceipt`).

## Pool and shutdown

`connectionTimeoutMillis` ends a wait for a pool client after 5 s with an
error. `withFinalizationPermits` checks out its permit client from the same
pool (`permits.ts:47`). A timeout there throws before the first `acquire`,
so no permit is taken and no work starts. An admission or chunk transaction
that times out at checkout ends before `BEGIN` with no state change.

At shutdown, when the 10-s budget runs out, `closeHandedOutClients` destroys
the socket of every handed-out pool client, and the pool closes each client
it hands out after that. An admission transaction then rolls back (`Crash`).
A destroyed permit client emits `error` or `end`, which aborts
`permit.signal`; Postgres ends the session and releases its advisory locks
(`PermitLoss.Lose`, `Abort`). The new per-client `error` listener in
`pool.ts` only logs; it does not replace the permit's own listeners. No new
transfer state follows either step.

## Conclusion

In sync. No model, property, mutant, bound, frozen capture or expected value
changes. The source binding passes at `4d850cc` with all 28 frozen values,
the completion order, the publication order and the advisory inventory. The
advisory inventory is unchanged: ADR 0025 adds no advisory lock. No product
bug.
