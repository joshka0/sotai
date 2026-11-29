# Source review: SCIM provisioning (feat/scim-provisioning)

Reviewed: `git diff 0386796 7a65740 -- server db package.json package-lock.json`.
Question: does any SCIM change write a personal row of an existing user
outside the protocol in [ADR 0014](../../docs/adr/0014-user-removal-write-fence.md)?
Date: 2026-10-29. Reviewer: w76:p4W (the author of these changes; an
independent review is still open).

## Verdict

No new lock order and no personal row after removal. The model, its
properties, mutants and bounds stay unchanged. Two writers join the writer
table, both in existing classes. Three files should join the coverage list.

## Per file

| File | Change | Verdict |
| --- | --- | --- |
| `server/authorization/scimUsers.ts` (new) | `provision`: `INSERT users`, kernel `ProvisionUser`, `UPDATE users` (disabled), `INSERT accounts`, all in one `authorization/store.ts:transaction`. | **Fits "User creation".** The user does not exist before the commit, so no removal can target it. Queue entry precedes every statement. |
| same | `convert`: kernel `ConvertUser`, `DELETE accounts` (credential), `UPDATE users` (`password_hash`, `disabled`), `INSERT accounts` (Entra), `INSERT audit_log`, in one queued transaction; sessions end after commit. | **Fits "administrative updates": queued, deleted users refused.** The account insert is not fenced with `FOR SHARE`. It runs while the transaction holds the authorization queue, which the removal also holds for its whole transaction, so the two never interleave. After a removal commits, the email is `removed-<id>@invalid`, so the email match fails, and kernel `ConvertUser` refuses a deleted user (`Invalid`) inside the same transaction. The credential delete is erasure. The `UPDATE users` takes the row lock after the queue: lock order queue, then user row, as the removal. |
| same | `PATCH /Users/:id`: kernel enable or disable (existing `updateUser`), then `UPDATE users` name and email for a synced user only. | **Fits "administrative updates".** One queued transaction; the synced-user check inside it excludes `UserDeleted`. The 404 pre-check outside the transaction only reads. |
| same | `DELETE /Users/:id`: 404 pre-check, then the existing `removeUser`. | **Unchanged removal.** The pre-check only reads. |
| `server/auth/accounts.ts` | New `endBrowserSessions`: `deleteUserSessions`, `closeUserConnections`, after commit. | **Outside the write set: erasure.** It deletes sessions and creates no row. |
| `server/auth/entraAccountKey.ts` (new) | `UPDATE accounts SET account_id` for Entra accounts keyed by `sub`, at boot. | **Outside the write set, like restart recovery.** It runs in `server/index.ts` before `app.listen`, so no request and no removal runs at the same time. It updates existing rows and creates none. |
| `server/auth/betterAuth.ts` | `accountSubject` for the Entra provider. | **No change to the adapter fence.** Better Auth still writes accounts through `personalDataAdapter.ts`; only the key value changes. |
| `server/authorization/store.ts` | `setMetadata` on `authorization_ids` (group display names); rollback fix (`7a65740`). | **No personal row; queue and transaction unchanged.** |
| `server/authorization/routes.ts` | SCIM routes moved to `scim*.ts`. | **No writer change.** |
| `server/authorization/scim.ts`, `scimFilter.ts`, `scimResources.ts` (new) | Transport, reads, filters. | **Read only.** |
| `server/authorization/scimGroups.ts` (new) | Kernel group commands and `setMetadata`. | **No personal row.** |
| `server/authz/lifecycle.ts`, `replay.ts`, `types.ts`, `users.ts` | Kernel `ProvisionUser`, `ConvertUser` (kernel-proven-3). | **Kernel decisions only;** `DeleteUser` unchanged. |
| `server/index.ts` | Calls `rekeyEntraAccounts` before `recoverAfterRestart` and `listen`. | **Boot order only.** |
| `package.json` | `gate:scim` script. | **No dependency change.** |

## For the combined sync

- Add to the coverage list: `server/authorization/scimUsers.ts`,
  `server/auth/entraAccountKey.ts`, `server/auth/accounts.ts`.
- Add two rows to the writer table: "SCIM provisioning and conversion:
  queued; new users as User creation, conversion and profile updates as
  administrative updates" and "Entra account rekey: boot, before listen".
- Remove the rekey row when `entraAccountKey.ts` is removed (its removal
  condition is in the file).

## Checker run

`bash tla/user-removal-fence/check.sh` on `7a65740`, model and inputs
unchanged: `MC.cfg` passes (384396 distinct states), `Recovery.cfg` passes
(88), all 12 mutants are caught. Exit 2 for covered-source drift only
(`package.json`, `server/auth/betterAuth.ts`, `server/authorization/routes.ts`,
`server/authorization/store.ts`, `server/authz/lifecycle.ts`). The sync line
stays at `0386796`: the coordinator sets one combined sync on
`release/wiki-access`.
