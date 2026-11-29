# Source review: merge of space home and assistant steps at `6b410ecf`

Reviewed source: `6b410ecf` (`integrate/tasks`). Previous sync: `fd8dbe92`.
Command: `git diff fd8dbe92 HEAD` over the covered files of the verify skill.
The commits are `955a41ae` (starter and Confluence page seeds pass `title`),
`b18650bc` (merge of `feat/space-home`) and `6b410ecf` (merge of
`feat/assistant-steps`, ADR 0027, migration 065).

## Verdict

The model, its properties, mutants and bounds stay unchanged. Nothing in the
three commits writes a removed user's data after the fence, and no new row
needs deleting at removal.

## The steps column (ADR 0027, migration 065)

| Question | Answer |
| --- | --- |
| Does `insertMessage` leave the fence? | No. `assistant/store.ts:insertMessage` still runs `INSERT INTO ai_messages` inside `withConversationWrite`, which takes `withPersonalDataWrite(owner)` (`SELECT 1 FROM users ... disabled = false FOR SHARE`, 401 when no row). The new fifth argument `steps` only adds a column to that one statement. |
| Does it add a row or a table? | No. `ai_messages.steps jsonb` is a column of the existing row. `removeUser.ts` deletes `ai_conversations` by `user_id`; `ai_messages` goes with it by `ON DELETE CASCADE` (`022_ai_assistant.sql`). The steps go with their message. |
| Do the two callers change? | `runTerminal.ts:finishDone` and `finishCancelled` pass `run.steps` to the same call. They stay behind the same removal skip: a removed run skips them, because removal deletes its `ai_runs` rows. |
| Is the in-memory step list a new writer? | No. `runs.ts:recordStep` returns when `run.removed`; `discardRun` sets `run.steps.length = 0` with the other retained state. `emit` of a `step` event only reaches subscribers. `runtime.ts` passes `onStep` only while `open()`, like the other callbacks. |
| Who else writes the column? | Nobody. `serializeMessage` and `toMessageRow` only read it. `publicRoutes.ts` and `routes.ts` read through `serializeMessage`. |
| Does a step hold data of another person? | A tool result can quote page text. It sits in the removed user's own message row, so removal erases it. A public visitor's run records no output and no reasoning (`steps.ts:recordableStep`), and has no user row. |

## Other drifted files

| File | Change | Effect on the fence |
| --- | --- | --- |
| `assistant/cursorRuntime.ts`, `assistant/bedrock/*` | Map provider events to `onStep`. | No write. |
| `assistant/runState.ts`, `runStore.ts`, `routes.ts` | `steps` and `publicRun` fields; `serializeMessage` takes `steps`. | Reads and memory only. |
| `authorization/store.ts` | `assertAgentNodeReachable` before `kernel.apply`. | A refusal before the command. No row. |
| `authorization/resources.ts` | `.agent` gates; `seedSpaceHome` in `createSpace`. | The home page is a page row, not personal data of a user. It runs in the authorization transaction like the starter seed. |
| `authorization/routes.ts` | `hiddenAgentNode` hides `.agent` nodes from reads. | Reads only. |
| `storage.ts` | Removes the unused `TEXT_KIND_SET`. | None. |
| `db/migrations/065_assistant_message_steps.sql` | New column, no new table. | No new personal table. |
