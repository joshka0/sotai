# Layer 3 fix round 1 source review

Reviewed product: `506e38f735a8d1854415678e4eaeb4be1bafb966`.
Reviewed docs: `2408f574f3b2a986b40f3483b184fbfe44e11e92`.
Runtime sync remains `c3cc007c5326f0440bb793a602a37da8eb369098` pending
all required source and mutant results. Historical failures at `a74d65d`
remain in `receipts/bedrock-l3-rebind/`.

## Fixed source paths

- `server/db/runWrites.ts:44-65` retains one tracker per run. Calls retain
  their scope after the client stops waiting. The signal check, statement
  start and tracking share one synchronous step.
- `server/db/pool.ts:61-64` guards and tracks autocommit statements, including
  index updates and audit inserts. Explicit COMMITs retain the same guard.
- `server/assistant/runs.ts:268-270` aborts before awaiting tracked statements,
  then calls `endSteps`. Normal success now drains asynchronous tool writes.
- `server/assistant/runs.ts:287-311` aborts removal's run before the drain.
  Its fulfilled continuation emits, settles and evicts only after that drain.
  The ten-second deadline starts before waiting and returns 503 on expiry.
- The same tracker reaches both adapters through `runtime.ts`, `runState.ts`,
  `cursorRuntime.ts`, `bedrock/turn.ts` and `tools.ts`.

The projection separates `ExecutionAbort` from `ExecutionReturn`, and
`RemovalDiscard` from `RemovalTerminal`. This matches the new await boundaries.
All three safety properties keep their wording. The four earlier write
instances now bind the fixed guard and drain values to TRUE. All original
runtime configurations, bounds and 23 earlier mutants remain unchanged.
A new removal-terminal mutant exercises the separate `discardRun` drain.
The total becomes 29 mandatory mutants.

## Remaining live-room path under review

A live table or board tool can queue its explicit durability request into
a room save owner that already runs outside `RunWrites`:

1. A prior collaborative edit starts a debounced room save outside the tool
   scope. `roomSaveOwner.ts:118` uses `withoutTransactionClient`; the fix
   also exits `RunWrites` there (`authorization/store.ts:105-106`).
2. `collab.editTableDoc` mutates the live Y.Doc at `collab.ts:1240-1242`.
   `editBoardScene` has the same shape at `collab.ts:1640-1641`.
3. `flushExplicit` queues the tool's explicit request at
   `roomSaveOwner.ts:240`, then waits for the existing room writer at line 241.
4. The existing `runSave` loop retains its original async scope. After its
   earlier save completes, it sees the queued explicit request and performs
   its next `persist({ version: true })` outside the run scope
   (`roomSaveOwner.ts:64-95`). The queue entry holds only resolve/reject;
   it does not retain the requesting run or signal.
5. That COMMIT can contain the tool's live edit while the run's tracker is
   empty. Abort can therefore precede its start or completion.

This path consumes the tool's explicit flush request. It is distinct from
an independent future autosave that belongs only to the room.
`RoomToolWrites.cfg` represents that queued request as one tool write in the
same finite bound. Its source binding is `RoomSaveScoped = FALSE`.
The `working` phase permits the prior shared save's completion as unmodeled
room progress before the explicit request starts its COMMIT.
The source result and retained trace are recorded in `receipts/506e38f-rebind/`.

No product code, E2E test, Docker resource or protected documentation changes
in this verification task. The native tests reported by the implementer are
separate evidence; this review does not claim their results as its own run.

## Confirmed source failure

The full source checker exits 1 at `RoomToolWrites.cfg`. TLC exits 12 for
`NoWriteStartsAfterAbort`, after 25 distinct states at depth 4. Its trace is
`ToolStart`, `Stop`, `CommitStart`. The abstract `working` phase includes
queueing the explicit live-room request and awaiting the earlier room save.
Completion of that earlier shared save is environment progress before the
request's COMMIT starts. No user row or authorization lock prevents it.

This is a source failure rather than stale model flags: the new explicit
and autocommit guards bind to TRUE, and the shared owner still lacks the
requesting signal/tracker. The earlier unchanged-model failure is drift.
The full checker stops before the other source instances or mutants run.
No new runtime source sync is recorded.
