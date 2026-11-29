# Layer 3 fix round 1 fence review

Product: `506e38f735a8d1854415678e4eaeb4be1bafb966`.
Docs and sync target: `2408f574f3b2a986b40f3483b184fbfe44e11e92`.
Seven covered files change since the last review at `a74d65d`.

`runState.ts` adds one tracker per run. `cursorRuntime.ts` passes it into the
tool context. `tools.ts` retains that tracker in every tool call, including
work that continues after cancellation. These changes add no personal row,
user lock or authorization queue entry.

`runWrites.ts` guards and tracks statement starts. `pool.ts` now also sends
nontransactional queries through that guard. Transactional statements retain
their active client and guarded COMMIT. A guard rejection rolls back; it
cannot skip the enabled-user share lock or write before it.

`authorization/store.ts` leaves the run-write scope when it schedules shared
room, version and OCR jobs outside its transaction client. Those jobs do not
write this model's personal rows or acquire its user locks. Their lifecycle
is separate from the personal-data fence.

`runs.ts` aborts and drains tracked statements outside the authorization
queue. Its removal continuation emits, settles and evicts only after that
drain, within the existing ten-second response bound. The earlier removal
transaction still takes the user lock before deleting rows and releasing the
queue. Message and content-bearing terminal writes retain their owner fence.
The content-free terminal update and recovery remain unchanged.

The original model, both configurations, all 12 mutants and every bound remain
unchanged. The checker uses one worker to fit the recorded CPU budget.
The pre-sync full run passes both instances and catches every mutant, then
exits 2 only for the old marker. Final rerun receipts are retained separately.
A runtime live-room write counterexample does not create a personal row after
removal; it does not invalidate this fence result or establish runtime acceptance.

Final synchronized rerun: exit 0. Both instances pass and all 12 mutants
are caught. State counts and depths match the pre-sync run.
