# Source review: tasks branch since `5e4d753`

Reviewed source: `aec7102863651d8d292df3c3301fbbbded052738` (branch `tasks`).
Previous sync commit: `5e4d75332e38ee997addc4af10db506e140d68a8`.

## Covered changes since the sync commit

| File | Change | Effect on the model |
| --- | --- | --- |
| `server/collab.ts` | Flush merge moves to `content/roomMerge.ts`; a committed flush awaits `reindexAfterFlush`; `editDocBodyWith` and `editDocContentWith` use `replaceYText`; the icon/cover stamp moves to `content/indexStamps.ts`; auto-rename drops its author argument | The tool-call branches (`inRunWrites`) for tables and boards and the `flushExplicit` refusal are unchanged. The moved stamp is the same autocommit `UPDATE pages_index` after the content commit; inside a tool call `db/pool.ts:query` still guards and tracks it. Room flushes run in the room save loop, outside a tool scope. |
| `server/content/pageContent.ts` | `writePageContent` calls `recordAssignments` before COMMIT and `announceAssigned` after it | The notices are more statements in the same transaction. The COMMIT is still the single `commitRunWrite` in `withTransaction`. `announceAssigned` is an in-process socket push with no SQL, in the same after-commit step as `publishSnapshot`, so publication still follows COMMIT. |
| `server/storage.ts` | Order/icon writers move to `content/pageOrderIcon.ts`; `patchEntryContent` to `content/derivedWrites.ts`; `createPage` takes initial properties | Extraction: each writer keeps `writePageContent` and then one autocommit index update. No new COMMIT or publication point. |

## Conclusion

In sync. The changes are extractions or add statements inside an existing
guarded transaction. No admission, drain, terminal, shutdown, abort-guard,
tracking or publication step changes. The model, constants, properties,
bounds and all 33 mutants stay unchanged. The coverage list gets the modules
that took covered tool-path writers: `server/content/pageOrderIcon.ts`,
`server/content/indexStamps.ts`, `server/content/derivedWrites.ts` and
`server/content/roomMerge.ts`. No product bug.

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

Runtime effect: none. The MCP route serves external tokens, not the
in-process assistant, and `runAsSaver` adds no statement or COMMIT. In
sync; no binding change. No product bug.
