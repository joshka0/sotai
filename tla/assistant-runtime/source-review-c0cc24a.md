# Bedrock layer 3 fix round 4 review

Reviewed product: `c0cc24a5618a500b6873c27c30c4ea8d74cb50a2`.
Prior runtime and fence sync: `b5b144f71e6c8d395b883e53f7dab4c2710030b3`.
Outcome: source bugs. Neither sync advances.

## Autocommit COMMIT after abort

`server/db/pool.ts:94-98` checks abort before starting `toolQuery`.
The helper awaits a pool connection, BEGIN, statement bounds and the SQL.
It then sends an unguarded `COMMIT` at line 74. Stop, Off, a runtime switch,
removal or the run's own end can abort between those awaits and COMMIT.
The outer guard cannot protect this later synchronous COMMIT start.
Explicit pool and authorization transactions still guard their COMMIT.
READ ONLY SELECTs remain unable to write durable application rows.

The existing one-run, one-write projection describes this split with
`AutocommitChecksAbort = FALSE`. All other constants and properties stay.
TLC exits 12: `NoWriteStartsAfterAbort`, 25 states, depth 4.
The trace is ToolStart, Stop, CommitStart. The stopped run starts a durable
write commit. The same wrapper serves every non-SELECT direct tool query.

## Drain cap before write confirmation

`server/db/runWrites.ts:58-69` returns false when the cap wins its race.
`toolWriteTimeoutMs` defaults to 30,000 ms. `toolWriteDrainMs` adds 2,000 ms.
`server/assistant/runs.ts:270-278` then proceeds to a terminal handler even
when the result is false. `discardRun`, lines 293-300, ignores the boolean
and emits stopped, settles and removes the run on either boolean result.
An unconfirmed COMMIT can therefore complete after the terminal event.
A PostgreSQL statement timeout does not confirm a result delayed in transport.

The retained ToolWrites model adds only this source-reachable cap return.
No old action, property, constant or bound is removed. TLC exits 12:
`NoWriteCommitsAfterTerminal`, 188 states, depth 7. The trace is ToolStart,
CommitStart, ExecutionAbort, DrainCapReturn, Terminal, CommitComplete.
The new early return breaks the previous absolute terminal/write order.
An error or stopped terminal event has the same fence as a complete event.

## Coordinator contract after the traces

The cap bounds the answer, never the terminal event. Stop, Off and removal
answer bounded 503 `ASSISTANT_SHUTDOWN_INCOMPLETE` when writes remain pending.
Terminal emission, settlement and registry removal wait until every tracked
write promise confirms success, rollback or error. `discardRun` follows the
same rule. The model keeps `NoWriteCommitsAfterTerminal` absolute.

The storage assumption is eventual settlement of each tracked write, aided
by statement and lock timeouts and connection keepalive. The reply deadline
does not need storage settlement. The Stop draft records a deadline clock
edge at the source-bound 6,000 ms. It does not prove native timer scheduling
or PostgreSQL timeout delivery. Its new negative probes cover the missed
reply deadline and an unconfirmed successful terminal.

Both source traces were sent to the coordinator. Fix round 5 is in progress.
Review and rerun wait for `CHECKPOINT bedrock-l3-fix5`.

## Shared reads and row fence

F1 filters public properties and front matter tags in `indexV2/read.ts`;
`graph.ts` uses the same body-tag filter. F3 counts readable pages in the MCP
and REST space lists. F4 classifies hidden link targets as unresolved in
listings, totals and graph ghosts. The new queries are SELECTs. None adds a
personal write, COMMIT, enabled-user fence or lock-order change.
`pool.ts` retains READ ONLY enforcement for untracked SELECTs.

The explicit pool and authorization transaction bounds are set after BEGIN
and before callback SQL. Their guarded COMMIT and personal fence order stay.
The authorization queue and user-removal row fence are not redesigned.
The personal-row model cannot establish content-write terminal ordering.

The changed native tests and the report are source context only. No product
code, native test or Docker gate is written or run here. Source bindings,
formal projections and live acceptance remain separate evidence levels.
