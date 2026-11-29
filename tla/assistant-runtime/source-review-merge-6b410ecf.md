# Source review: merge of space home and assistant steps at `6b410ecf`

Reviewed source: `6b410ecf` (`integrate/tasks`). Previous sync: `fd8dbe92`.
Command: `git diff fd8dbe92 HEAD` over the covered files of the verify skill.
The commits are `955a41ae` (starter and Confluence page seeds pass `title`),
`b18650bc` (merge of `feat/space-home`) and `6b410ecf` (merge of
`feat/assistant-steps`, ADR 0027, migration 065).

## Verdict

The model still matches. No run state, admission, cache, switch, shutdown or
tool-write step changes. The steps feature adds in-memory data to a run and
one column to the terminal message write.

## Real changes

| File | Change | Effect on the model |
| --- | --- | --- |
| `assistant/steps.ts` (new), `runs.ts`, `runState.ts` | `RunState` gains `steps` and `publicRun`. `recordStep` caps and stores a step and emits a `step` event. | None. It returns when `run.removed`. It does not change `status`, the registry, the admission slot or the settle order. `discardRun` also empties `steps` with the other retained state. |
| `runtime.ts` | `RuntimeProgress.onStep`. | None. `executeAssistantRuntime` passes it through `open()` like `onTool` and `onThinking`: after return or abort it changes nothing. |
| `runTerminal.ts`, `store.ts` | `finishDone` and `finishCancelled` pass `run.steps` to `insertMessage`; the `INSERT` gains the `steps` column. | None. Same statement count, same `withConversationWrite`, same terminal write timeout, same order (message, then `dbFinishRun`). |
| `runStore.ts`, `routes.ts`, `publicRoutes.ts` | `serializeMessage` moves to `runStore.ts` and returns `steps`. | None. Reads. |
| `cursorRuntime.ts` | `cursorSteps` maps SDK events to `onStep`. | None. The send, stream, cancel and `withCap` closing steps are unchanged. |
| `bedrock/stream.ts`, `bedrock/turn.ts` | `onReasoningBlock` at a block stop; `runTools` calls `onStep` before and after `tools.call`; agent mode adds `additionalModelRequestFields` (adaptive thinking). | None. The tool-call sequence, `checkpoint` calls and the budget are unchanged. The two new `onStep` calls are in-memory only. |
| `bedrock/turn.test.ts` | One line: the test's progress stub gains `onStep`. | None. A test. |
| `authorization/store.ts`, `collab.ts`, `storage.ts` | `.agent` gate in `apply`; `liveRank`; unused constant removed. | None. |
