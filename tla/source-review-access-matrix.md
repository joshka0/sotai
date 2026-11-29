# Source review: access matrix and comment notices (revision 15)

Date: 2026-10-29. Reviewed source: `bffe072` on `release/wiki-access`,
against the earlier sync `d52658723a90d7e4459c3c9deec4ba8285aae0e3`.
Models: `tla/user-removal-fence`, `tla/page-write-order`.

This review covers the access matrix and notice commits only: `1924f7d`,
`bc98a00`, `f90a75a`, `751c439`, `26a45c7`, `12f03d5`. The SCIM commits
(`b5d7c94`, `cc20849`, `9fdd351`, `70413a1`, `80ca68a`) need their own review
by the SCIM owner before one sync line can cover this branch.

| File | Change | Verdict |
|---|---|---|
| `server/authorization/readAudit.ts` (new) | `recordContentRead` runs in an authorization transaction, rechecks `readAnswer` at the queue, and inserts one `audit_log` row only for `FoundByAdminRead`. | Audit rows are outside the fence write set: ADR 0012 keeps audit rows through removal (no personal data). The insert is in the queue with `DeleteUser`; after a removal `readAnswer` is `NotFound`, so no row follows it. No page write. |
| `server/collab.ts` | Calls `recordContentRead` at the upgrade, after the existing rank check and before the session opens. Frame helpers move unchanged to `server/content/collabFrames.ts`. | No page write step and no lock change. Unchanged modeled order. |
| `server/comments/service.ts`, `server/authorization/commentNoticeAccess.ts` (new) | Recipient check changes from `effectivePageRole >= viewer` to `readAnswer = Found`, on the same current-state snapshot, after the same disabled and node checks. | Narrows the recipient set only. The notice insert and its `disabled = false FOR SHARE` fence (`server/notifications/store.ts`) are unchanged. Unchanged modeled order. |
| `server/notifications/routes.ts` | The feed filter uses the same helper. | Read only. |
| `server/authorization/store.ts` | Adds the `BatchRefused` error mapping (409). | No write. |
| `server/routes.ts`, `server/index.ts`, `server/authorization/routes.ts` | Audit calls, an unchanged move of the request origin helper, route registration, group display names in `authorization_ids.metadata`. | No page write step or personal-data write. |
| `db/migrations/062_page_level_comment_threads.sql` | Comment line only (ADR number). | No change. |

No model, property, mutant or bound changes.
