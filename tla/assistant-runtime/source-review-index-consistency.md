# Source review: page index consistency at `4d850cc`

Reviewed source: `4d850ccb6473c76f1b145aa7c5aa8167bd666a2a` (branch
`index-consistency`, ADR 0025 phase 2). Previous sync commit:
`21c2431e4a294bc9742acec458c2b7fcc598e77f`.

`main` (`f655d92`) changes no covered file. The branch changes 13. No file
under `server/assistant/`, `server/mcp/assetTransfer.ts`, `shared/` or the two
documents changes, so admission, drain, policy, provider steps, terminal
storage and shutdown answers keep their source lines. The binding constants
and source actions in the verify skill still name the same lines.

## Covered changes

| File | Change | Runtime effect |
| --- | --- | --- |
| `server/db/pool.ts` | `withTransaction` does not nest and checks that COMMIT answered `COMMIT`; checkout times out after 5 s; shutdown destroys handed-out clients after its budget | The COMMIT still goes through `commitRunWrite`, so a tool transaction's COMMIT starts only before abort and is tracked until it settles (`NoWriteStartsAfterAbort`, `NoWriteCommitsAfterTerminal`). A checkout timeout rejects a terminal save before `BEGIN`: `TerminalSaveRejected`. See "Pool checkout" below. |
| `server/authorization/store.ts` | Before COMMIT: the `space_index_gen` bump. After COMMIT and release: the index of committed pages, and the sweeper wake-up | The guarded COMMIT (`commitRunWrite`) is unchanged. Inside a tool call, the post-commit index is more work of that call: see "Index writes in a tool call" below. |
| `server/content/pageContent.ts` | `writePageContent` joins the caller's authorization client or opens its own transaction; after its own COMMIT it waits for or schedules the page index | Same COMMIT path as before (`withTransaction`, or the authorization transaction). The index after it is covered below. |
| `server/collab.ts`, `server/content/{tablePersist,boardPersist,pageOrderIcon,derivedWrites}.ts`, `server/storage.ts`, `server/content/newTextPages.ts` | Index writers move to `indexV2/indexPage.ts`; body writers pass a scope; `editDocBody` moves to `content/docBodySave.ts` | Room tools still commit before they publish to the room (`inRunWrites` in `collab.ts` is unchanged). `content/indexStamps.ts` is deleted; its index work moved to the index writer. |
| `server/content/roomSaveOwner.ts` | `stopRoomSaves`, `closingRoomsSaved`, `unsavedClosingRooms` for shutdown | Debounced room saves and their retries are armed through `withoutTransactionClient`, which calls `outsideRunWrites`, as before. Process shutdown stays outside this proof. |
| `server/auth/personalData.ts` | Join path and own-transaction path through `fencedWrite` | Same client and fence order. The personal-row fence has its own model. |

## Index writes in a tool call

`indexV2/indexRun.ts:IndexRun.commit` sends its COMMIT through
`commitRunWrite`. Inside a tool call's scope, that COMMIT is refused once the
run's signal has aborted (`RunEndedWriteError`, the index transaction rolls
back and the page stays dirty for the sweeper), and a COMMIT that started is
tracked in the run's `RunWrites` until it settles. The read-only snapshot
transaction passes `readOnly`, so it is not tracked, as for any read. All
other index statements run inside a transaction and cannot commit on their
own. So the index after a tool save is one more tracked COMMIT of the same
call: `ToolWrites.tla` already allows any number of guarded COMMITs per call,
and its three write properties cover it. `scheduleIndex` from a room flush
starts in the scope of its caller; a debounced room save runs outside run writes
(`withoutTransactionClient`), so its index does too. An explicit flush inside
a tool call is refused (`roomSaveOwner.ts:flushDocExplicit`); a live board
tool write commits through `writeBoardSceneCommitted` first.

## Pool checkout

The skill used to say that no application checkout timeout is installed.
`pool.ts` now sets `connectionTimeoutMillis: 5000`. A checkout that waits
longer rejects. For a terminal save, that is a rejected save
(`TerminalSaveRejected`, `RejectionMarksStorageFailure`); for a tool write,
the call fails before `BEGIN`. The eventual-completion assumption on pool
checkout now holds by the timeout, for success or failure.

## Conclusion

In sync. No model, property, mutant, bound or binding constant changes. The
coverage list drops the deleted `server/content/indexStamps.ts` and adds
`server/indexV2/indexRun.ts` (a guarded COMMIT owner) and
`server/content/docBodySave.ts` (the moved MCP and REST body save). No
product bug.
