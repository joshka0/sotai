# Source review: merge of main into the production line at `fd8dbe92`

Reviewed source: `fd8dbe92`. Previous sync: `4d850cc`.
Command: `git diff 4d850cc HEAD` over the paths in `tla/pdf-ocr/check.sh`.

## Verdict

The model still matches. No job state, claim, retry bound, recovery step or
publication step changes. `OCR_MAX_ATTEMPTS` (`server/ocr/limits.ts`) is
unchanged.

## Files

Of the 15 files that differ, 10 differ only by an ADR number (0023 to 0025 or
0026) or a migration rename: `server/ocr/store.ts`, `server/ocr/worker.test.ts`,
`server/content/binaryPages.ts`, `indexRow.ts`, `pageContent.ts`,
`pageOrderIcon.ts`, `server/filePages.ts`, `server/storage.ts`,
`server/trash/restoreRows.ts` and `server/indexV2/indexPage.ts`. The
comments of `indexRun.ts` and `sweeper.ts` also change (ADR numbers only).

| File | Change | Effect on the model |
| --- | --- | --- |
| `db/migrations/064_page_index_consistency.sql` | Renamed from 063. Only comments differ. | None. |
| `server/authorization/store.ts` | `BatchRefused` reason and `setMetadata` (an `UPDATE authorization_ids`). `transaction` unchanged. | None. |
| `server/index.ts` | `rekeyEntraAccounts()` before `listen`. It updates `accounts` only. OCR recovery and the worker still start where they did, after `listen`. | None. |
