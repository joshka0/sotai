# Source review: merge of main into the production line at `fd8dbe92`

Reviewed source: `fd8dbe92`. Previous sync: `4d850cc`
(`source-review-index-consistency.md`). Command:
`git diff 4d850cc HEAD` over the covered paths (`server`, `shared`, `db`, both
package files, the two transfer documents).

## Verdict

The model still matches. The 71 listed files are production's SCIM, access
matrix, commenter role, read audit and HeroUI work plus the merge. Roughly 35
differ only by an ADR number or a migration rename.

None of these files changed since `4d850cc`: `server/assetTransfer/*`
(limits, complete, sessions), `server/mcpRoutes.ts`, `server/assets.ts`,
`server/content/assetFiles.ts`, `server/auth/personalData.ts`,
`server/auth/personalDataAdapter.ts`, `server/authorization/removeUser.ts`,
`server/demoLimits.ts`, `server/mcp/assetTransfer.ts`, the two transfer
documents. So every value that `bindings.json` reads from code and every
source-order check in `bindings.py` reads the same text as at `4d850cc`.
`server/assetPublish.ts` changed one comment line (ADR number).

## Changed groups

| Group | Effect on the model |
| --- | --- |
| `server/authorization/store.ts` | `BatchRefused`, `setMetadata`. `transaction`, the queue and the advisory lock are unchanged. |
| SCIM (`authorization/scim*.ts`, `scimUsers.ts`, `auth/entraAccountKey.ts`, `auth/betterAuth.ts`, `auth/accounts.ts`) | Users and accounts rows under the authorization queue, with the user-row lock after the queue (see `../user-removal-fence/source-review-scim.md`). `Locks.tla` order (queue, enabled user, reservation or session rows) holds. No transfer table is touched. |
| Access matrix and read audit (`authz/*`, `authorization/readAudit.ts`, `accessBatch.ts`, `visibility.ts`, routes) | Kernel decisions and one `audit_log` insert in an authorization transaction. No transfer lock or table. |
| Assistant and MCP reads (`assistant/*`, `mcp/authorization.ts`, `mcp/metadata.ts`, `mcp/pageReads.ts`, `mcp/search.ts`, `mcp/tableReads.ts`) | Granted-access narrowing of reads. No transfer tool changes. |
| Comments, export, search, tables, bases, `pageChanges*`, `propertiesRoutes`, `fileAccess`, `filePageDownload`, `requestOrigin` | Rights, routes and reads. No transfer state. |
| `server/index.ts` | `rekeyEntraAccounts()` before `listen`. `startTransferCleanup` keeps its place. |
| `db/migrations` | `062_page_level_comment_threads.sql` is new (comment tables only). 063 and 064 are renames. `061_content_ingest.sql` is unchanged. |
| `package.json`, `package-lock.json` | HeroUI, motion, shiki, react-aria and two gate scripts. No transfer dependency. |
| `shared/accessBatch.ts`, `shared/pageComments.ts` | New types for the access batch and page comments. |
