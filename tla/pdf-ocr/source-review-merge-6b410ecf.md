# Source review: merge of space home and assistant steps at `6b410ecf`

Reviewed source: `6b410ecf` (`integrate/tasks`). Previous sync: `fd8dbe92`.
The commits are `955a41ae` (starter and Confluence page seeds pass `title`),
`b18650bc` (merge of `feat/space-home`) and `6b410ecf` (merge of
`feat/assistant-steps`, ADR 0027, migration 065).

Command: `git diff fd8dbe92 HEAD` over the paths in `tla/pdf-ocr/check.sh`.

## Verdict

The model still matches. No job state, claim, retry bound, recovery step or
publication step changes. `OCR_MAX_ATTEMPTS` (`server/ocr/limits.ts`) is
unchanged.

## Files

| File | Change | Effect on the model |
| --- | --- | --- |
| `server/authorization/store.ts` | `assertAgentNodeReachable` at the start of `apply`. It reads memory state and throws before `kernel.apply`. | None. It writes no `page_ocr` or `pages_index` row. `transaction` is unchanged. |
| `server/storage.ts` | Removes the unused `TEXT_KIND_SET`. | None. |

`server/ocr/*`, `binaryPages.ts`, `indexRow.ts`, `pageOrderIcon.ts`,
`pageContent.ts`, `derivedWrites.ts`, `trash/restoreRows.ts`, `index.ts`,
`filePages.ts`, migrations 056, 057 and 064, and `indexV2/*` did not change.
