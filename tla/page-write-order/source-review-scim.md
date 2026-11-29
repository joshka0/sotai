# Source review: SCIM provisioning (feat/scim-provisioning)

Reviewed: `git diff 0386796 7a65740` of the covered files. Date: 2026-10-29.
Reviewer: w76:p4W (author of the changes).

| Covered file | Bound element | Change | Verdict |
| --- | --- | --- | --- |
| `server/authorization/store.ts` | `transaction` | New `setMetadata` (writes `authorization_ids.metadata` in the active transaction) and its rollback fix `7a65740`. `transaction` itself is unchanged. | **No page write and no lock change.** |
| `server/index.ts` | start-up before `app.listen` | `rekeyEntraAccounts()` runs after the Better Auth context and before `recoverAfterRestart` and `listen`; it updates `accounts` only. OCR still starts after `listen`. | **No page write; start-up order of bound steps unchanged.** |

No other covered file changed. `bash tla/page-write-order/check.sh` on
`7a65740`, model unchanged: all 7 instances pass (`Asset`, `MC-mcp`,
`MC-reopen`, `MC-structure`, `MC-timer`, `MC`, `Tree`), all 19 mutants are
caught, exit 2 for drift in the two files above only. The sync line stays at
`0386796` for the combined sync on `release/wiki-access`.
