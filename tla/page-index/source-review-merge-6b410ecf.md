# Source review: merge of space home and assistant steps at `6b410ecf`

Reviewed source: `6b410ecf` (`integrate/tasks`). Previous sync: `fd8dbe92`.
Command: `git diff fd8dbe92 HEAD` over the covered files of the verify skill.
The commits are `955a41ae` (starter and Confluence page seeds pass `title`),
`b18650bc` (merge of `feat/space-home`) and `6b410ecf` (merge of
`feat/assistant-steps`, ADR 0027, migration 065).

## Verdict

The model still matches. No step, constant, lock or ordering changed.

## Drifted covered files

| File | Change | Effect on the model |
| --- | --- | --- |
| `server/authorization/store.ts` | `assertAgentNodeReachable` runs at the start of `apply`, before `kernel.apply`. It reads memory state and throws `missing()` for a hidden `.agent` node. | None. It writes no row and calls no index step. A throw inside the transaction rolls back like any refused command. `transaction`, `noteContentCommit`, `noteSpaceChange` and the post-commit index are unchanged. |
| `server/collab.ts` | The upgrade handler asks `liveRank` (`collabRank.ts`) for the rank instead of `recheck`. `liveRank` reads memory state and refuses `.agent` rooms. | None. It runs before the room opens. `persistDoc`, `editDocBodyWith`, `editDocContentWith` are unchanged. |
| `server/storage.ts` | Removes the unused `TEXT_KIND_SET` constant. | None. |

Not in the covered list, but they reach it: `starterSpace.ts`, the new
`spaceHome.ts` (`seedSpaceHome`, called by `createSpace` for every new space
that is not a starter) and `confluenceImportRunner.ts` call `indexNewTextPages`
with a `title`. `newTextPages.ts` is unchanged: `title` is the placeholder
title of the identity row (`seed.title ?? titleFallback`), the same
`INSERT INTO pages_index` followed by `createContentRow` and one
`noteSpaceChange`. The index writer still derives the title from the text after
the commit; the seed text starts with the same `# Title` heading. So the title
is not a new writer of a derived column, and no new write runs outside
`indexNewTextPages`.
