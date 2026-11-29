# Source review: tasks branch and main since `1f1c6e1`

Reviewed source: `aec7102863651d8d292df3c3301fbbbded052738` (branch `tasks`,
which contains `main`). Previous sync commit: `1f1c6e1`.

## Covered changes since the sync commit

| File | Change | Effect on the OCR model |
| --- | --- | --- |
| `server/authorization/store.ts` | Refuses queue entry from a personal-data scope; tool statement bounds and guarded COMMIT inside an assistant tool call | `finishOcrJob` still joins the tail, then locks `page_content`. The OCR worker runs outside a tool scope, so the bounds are empty and `commitRunWrite` runs the plain COMMIT. `Publish` is unchanged. |
| `server/content/derivedWrites.ts` | `patchEntryContent` moves here from `storage.ts`; plain-text helpers move to `pagePlainText.ts` | Extraction. `patchEntryContent` stamps text pages only. `reindexTextPageFromRow` still sends PDF and Office pages to `refreshBinaryIndex` (`Reindex`). |
| `server/content/pageContent.ts` | `writePageContent` records task notices for document pages | `recordAssignments` returns at once for every kind but `doc`. `restoreContentRow` and its `refreshBinaryIndex` call are unchanged. |
| `server/index.ts` | Theme set-up, import-job interruption before authorization load, comment routes, save-actor hook | `startOcrWorker` keeps its place after listen; shutdown order is unchanged. |
| `server/storage.ts` | Order/icon writers move to `content/pageOrderIcon.ts`; `createPage` takes initial properties for documents only | `setBinaryPageOrder` and `setBinaryPageIcon` move unchanged: they update `sort_order` or `icon` only, never indexed text. `createPage` still refuses PDF and Office kinds. |
| `server/trash/restoreRows.ts` | Moves comment threads and task notices to the new page id | The restore still gives a fresh page id, inserts the content row, and indexes through `refreshBinaryIndex` (`Restore`). The two updates touch no OCR row. |

## Conclusion

In sync. All changes are extractions or unrelated to the OCR protocol. No
claim, retry, recovery, publication, replace or reindex transition changes.
The model, its properties, bounds and mutants stay unchanged. The source
guard in `check.sh` gets `server/content/pageOrderIcon.ts`, so the binary
order and icon writers that left `storage.ts` stay covered. No product bug.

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

OCR effect: none. The resolutions touch no OCR job, publication or binary
index step. In sync; no binding change. No product bug.
