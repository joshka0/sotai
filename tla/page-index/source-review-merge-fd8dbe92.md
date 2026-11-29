# Page index source review at `fd8dbe92`

Reviewed source: `fd8dbe92` (integration branch `integrate/tasks`: local main
merged into the production line). Previous binding: `4d850cc`
(`source-review-design.md`). Command:
`git diff 4d850cc HEAD -- server/authorization/store.ts server/collab.ts server/routes.ts`.

## Verdict

The design model still matches. No step, constant, lock or ordering changed.

## Drifted covered files

| File | Change | Effect on the model |
| --- | --- | --- |
| `server/authorization/store.ts` | New reason `BatchRefused` (409); new `setMetadata` (one `UPDATE authorization_ids`, no content or index write); ADR number in comments 0023 to 0025 | None. `transaction`, `noteContentCommit`, `noteSpaceChange` and the post-commit index are unchanged. |
| `server/collab.ts` | Frame helpers move to `content/collabFrames.ts`; the upgrade handler calls `recordContentRead` before `handleUpgrade`; comment renumber | None. `persistDoc`, `editDocBodyWith`, `editDocContentWith` are unchanged. `recordContentRead` (`server/authorization/readAudit.ts`) inserts an `audit_log` row in an authorization transaction for admin reads only. It writes no `page_content` or `pages_index` row and calls no `noteContentCommit`. |
| `server/routes.ts` | `requestOrigin` and `liveCopyContent` move to their own files; read routes call `recordContentRead` after the read | None. The same audit insert as above. No index writer changes. |

Moved helpers (`liveCopyContent`, `collabFrames`) read room state or decode
frames. They write no index input.
