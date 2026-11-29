# Source review: merge of space home and assistant steps at `6b410ecf`

Reviewed source: `6b410ecf` (`integrate/tasks`). Previous sync: `fd8dbe92`.
Command: `git diff fd8dbe92 HEAD` over the covered files of the verify skill.
The commits are `955a41ae` (starter and Confluence page seeds pass `title`),
`b18650bc` (merge of `feat/space-home`) and `6b410ecf` (merge of
`feat/assistant-steps`, ADR 0027, migration 065).

## Verdict

The model still matches. No bound step, lock, retry or ordering changes.

## Real changes

| File | Change | Effect on the model |
| --- | --- | --- |
| `server/authorization/resources.ts` | `createSpace` calls `seedSpaceHome` for a non-starter space. The `.agent` gates (`assertAgentWriteAllowed`, `assertNoAgentInSubtree`, `agentSubtreeGate`) run in `createFolder`, `createPage`, `remove`, `move`, `moveToParentPath`, `createWrittenPage` and `renamePage`. | The seed uses the writer that `seedStarterSpace` already uses (`indexNewTextPages`, then `admitIndexedTree`, in the creation transaction). Each gate runs before the first content, file or room write of its step (in `move` and `remove`, after the kernel command and before the content move or trash rows; in `renamePage`, before `renamePageSlug`). A throw rolls back the transaction. No new write order. |
| `server/authorization/store.ts` | `assertAgentNodeReachable` at the start of `apply`. | None. A refusal before `kernel.apply`. No page write, no lock. |
| `server/collab.ts` | `liveRank` replaces `recheck` in the upgrade handler. | None. `persistDoc`, `flushDoc`, the retry block and the `edit*` writers are unchanged. |
| `server/starterSpace.ts`, `server/confluenceImportRunner.ts` | Seeds and imported pages pass `title` to `indexNewTextPages`. | None. `newTextPages.ts` is unchanged; `title` is the placeholder in the same `INSERT INTO pages_index`. Order stays: identity row, content row, then `noteSpaceChange`. |
| `server/confluenceImportRoutes.ts` | `requireAgentWriteAllowed` before `startImportJob`. | None. A refusal before the job starts. |
| `server/storage.ts` | Removes the unused `TEXT_KIND_SET`. | None. |
| `db/migrations/065_assistant_message_steps.sql` | `ALTER TABLE ai_messages ADD COLUMN steps jsonb`. | None. Not a page table. |
