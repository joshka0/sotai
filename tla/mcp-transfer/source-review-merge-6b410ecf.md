# Source review: merge of space home and assistant steps at `6b410ecf`

Reviewed source: `6b410ecf` (`integrate/tasks`). Previous sync: `fd8dbe92`.
Command: `git diff fd8dbe92 HEAD` over the covered files of the verify skill.
The commits are `955a41ae` (starter and Confluence page seeds pass `title`),
`b18650bc` (merge of `feat/space-home`) and `6b410ecf` (merge of
`feat/assistant-steps`, ADR 0027, migration 065).

## Verdict

The model still matches. No chunk, permit, lock, capacity or decode step
changes, and every value that `bindings.json` reads from code is read from
unchanged text.

## Transfer code

`git diff fd8dbe92 HEAD` over these paths is empty: `server/assetTransfer/*`,
`server/mcpRoutes.ts`, `server/mcp/*`, `server/assets.ts`,
`server/content/assetFiles.ts`, `server/auth/personalData.ts`,
`server/auth/personalDataAdapter.ts`, `server/authorization/removeUser.ts`,
`server/demoLimits.ts`. So the bound constants and the source-order checks of
`bindings.py` read the same text as at `fd8dbe92`.

## Other drift

The covered paths are `server`, `shared`, `db` and the package files, so the
rest of the diff counts as drift. It is the space home (`spaceHome.ts`,
`search.ts`, `scripts/backfillSpaceHomes.ts`), the `.agent` guards
(`agentWrite.ts`, `agentPath.ts`, `collabRank.ts`, `auth/session.ts`,
`authorization/*`, `export/shareScope.ts`), the assistant run steps
(`assistant/*`, `shared/assistantRuns.ts`, `shared/contracts.ts`, migration
065) and their tests and fixtures. None of them reads or writes an upload
session, a permit, a blob or a transfer lock. `shared/contracts.ts` moves the
assistant step types out (`shared/assistantRuns.ts`) and adds no transfer type.
