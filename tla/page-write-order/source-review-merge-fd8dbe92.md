# Source review: merge of main into the production line at `fd8dbe92`

Reviewed source: `fd8dbe92` (`integrate/tasks`). Previous sync: `4d850cc`.
Command: `git diff 4d850cc HEAD` over the covered files of the verify skill.
Earlier reviews of the production commits: `../source-review-access-matrix.md`,
`../source-review-commenter-role.md`, `source-review-scim.md`.

## Verdict

The model still matches. No bound step, lock, retry or ordering changes.
Of 32 files that differ, the rest of those not listed below differ only by an ADR number in a comment or a
migration rename (ADR 0023 became 0025 and 0026; migrations 062 and 063
became 063 and 064; the SQL of `064_page_index_consistency.sql`, including
`ydoc_ahead`, is unchanged apart from its comments).

## Real changes

| File | Change | Effect on the model |
| --- | --- | --- |
| `server/authorization/store.ts` | `BatchRefused` reason; `setMetadata` (one `UPDATE authorization_ids` on the transaction client). `transaction` is unchanged. | None. No page write, no lock. |
| `server/collab.ts` | Frame helpers move to `content/collabFrames.ts`. The upgrade handler calls `recordContentRead` (an authorization transaction that inserts an `audit_log` row for an admin read) before `handleUpgrade`. | None. `persistDoc`, `flushDoc`, the retry block and the `edit*` writers are unchanged. The audit insert writes no `page_content`, `pages_index` or room state. |
| `server/routes.ts` | `requestOrigin` and `liveCopyContent` move out. Read routes call `recordContentRead` after the read. | None. Move, rename, delete, restore and history routes are unchanged. |
| `server/index.ts` | `rekeyEntraAccounts()` runs before `listen`. It updates `accounts` only. | None. Start-up order of the bound steps is unchanged. |
| `server/comments/service.ts`, `server/comments/store.ts` | Comment right (`mayComment`) and resolve right (`mayResolve`) replace `mayWrite`. A thread can have a null anchor and quote. The notice check uses `commentNoticeAccess.ts` (reads in-memory authorization state, no lock or queue). | None. `lockLivePage` still takes `page_content ... FOR SHARE`. The transaction shape (`withTransaction`, lock, statements, notify) is unchanged. The anchor columns are not model state. |
| `db/migrations/062_page_level_comment_threads.sql` | New: drops NOT NULL on the anchor columns, adds a check. | None. No new table, trigger or write step. |
| `server/shutdown.ts` | Comment only (ADR number). | None. |
