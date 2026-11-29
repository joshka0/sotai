# Source review: merge of main into the production line at `fd8dbe92`

Reviewed source: `fd8dbe92`. Previous sync: `4d850cc`.
Command: `git diff 4d850cc HEAD` over the covered files of the verify skill.
The production commits were reviewed before:
`source-review-scim.md`, `../source-review-access-matrix.md`,
`../source-review-commenter-role.md`. This pass reads the diff again against
those claims.

## Verdict

The model, its properties, mutants and bounds stay unchanged. The writer table
and coverage list already name `scimUsers.ts`, `entraAccountKey.ts`, `accounts.ts`
and `readAudit.ts`.

## Files

| File | Change | Effect on the fence |
| --- | --- | --- |
| `server/authorization/scimUsers.ts` | `provision` and `convert` run inside `S.transaction` (queued). `PATCH` runs its updates inside `S.transaction`. `convert` refuses a deleted user through the kernel `ConvertUser`. | Fits "User creation" and "administrative updates". Lock order: queue, then user row. |
| `server/auth/entraAccountKey.ts`, `server/index.ts` | Boot rekey of `accounts.account_id`, before `listen`. | Outside the write set, like restart recovery. |
| `server/auth/accounts.ts` | `endBrowserSessions` deletes sessions and closes sockets after commit. | Erasure. Creates no row. |
| `server/auth/betterAuth.ts` | `accountSubject` for the Entra provider. | The adapter fence is unchanged. |
| `server/authz/lifecycle.ts` | Kernel `ProvisionUser` and `ConvertUser` for `Sync`. `DeleteUser` unchanged. | Decisions only. |
| `server/authorization/store.ts` | `BatchRefused`, `setMetadata` (`authorization_ids`, no personal row). | None. |
| `server/authorization/routes.ts` | SCIM routes move out. Group display name through `setMetadata`. Space summary and admin-read audit entries are reads. | No personal row. |
| `server/authorization/readAudit.ts` | `audit_log` insert in an authorization transaction, rechecked at the queue. | Audit rows survive removal (ADR 0012). After a removal `readAnswer` is `NotFound`, so no row follows it. |
| `server/comments/service.ts`, `server/authorization/commentNoticeAccess.ts`, `server/notifications/routes.ts` | Recipient check becomes `readAnswer = Found` over the in-memory state. The notice insert with its `disabled = false FOR SHARE` fence (`notifications/store.ts`) is unchanged. | Narrows recipients only. |
| `server/auth/store.ts` | `listMentionableUsers` uses `readAnswer`. | Read only. |
| `server/assistant/tools.ts` | `assistant: true` narrows reads. | None. |
| `db/migrations/062..064`, `package.json`, `package-lock.json` | New comment-thread constraint (062), renames (063, 064), HeroUI dependencies and gate scripts. | No new personal table or writer. |
| `server/assetPublish.ts`, `authorization/resources.ts`, `content/newTextPages.ts`, `content/pageContent.ts`, `db/pool.ts`, `storage.ts` | ADR number in comments only. | None. |
