# Content store layer 1: fifth review

Target: `6a0d678`. Fix code: `37c6421`. Verify binding: `36b6b4c`.

**Two findings remain open: one P1 and one P2.** Five requested findings
are fixed for their reported scenarios. N6 is partly fixed. Its new
generation consumption can lose pending user edits after a rollback. The
failed-open cleanup also introduces a room resource leak, N9.

## Evidence and limits

The review compares `f49fe3a` with the named target. All product and test
line numbers below refer to `6a0d678`. The fourth review supplies finding
identities. ADR 0007 and its amendments, the write-order protocol, the failure
list and its amendment, and the layer 1 briefs remain the contract. The
report's “Fix round 4” section was checked as claims.

`npm run typecheck` passed, exit 0, with `tsrs` for both projects in the shared
worktree. The anticipated test-only mirror-wait follow-up, `7a59d20`, landed
during this review. It is excluded from this review. No tests, gates, model
checker, or containers were run. Named tests mean their assertions were read,
not executed. Failing scenarios below are derived from source, not runtime
reproductions. The implementer's mutant and gate results were not repeated.

Only this review file was written. Existing `e2e/` artifacts were preserved.
Deferred F9, F11, the file-membership part of F10, N3, and original findings
17–19 remain excluded from the findings and count.

## Requested verdicts

| Finding | Verdict | Check and conclusion |
|---|---|---|
| N6 | **Partly fixed** | `server/content/roomSaveOwner.ts:57` and line 118 schedule retry and debounce work outside the authorization context through `server/authorization/store.ts:101`. This fixes retention of the released client by those timers. `server/contentTransactionSave.test.ts:47`, “a failed form submission cannot persist its first column after rollback,” checks the original 79-column case, rev, and version count after the debounce window. However, `room.consume(seen)` at `roomSaveOwner.ts:237` runs before the outer COMMIT. It can clear an unrelated user's pending edit even when the save rolls back. See N6 below. |
| N7 | **Fixed for the reported failed-seed data loss** | `server/collab.ts:2127` rethrows the initializer failure. The bind catch removes the save owner and writer at lines 2132–2133; the opening catch removes the served doc at line 233. `server/firstOpenFailure.test.ts:107` requires a connection error, checks both seeded/live flags are false at lines 110–111, then requires a later successful connection to show the original committed body at line 129. An initializer read failure can no longer become a successful empty-room handshake. Resource disposal is a separate new defect, N9 below. |
| F2 | **Fixed** | `server/content/roomSaveOwner.ts:168`–`:173` schedules reinsertion even when a disconnect joins an existing close. The microtask follows this caller's synchronous dependency deletion, just as on the first close. `server/contentRoomClose.test.ts:171`, “a reconnect during the backoff joins the unsaved room, not a new one,” uses real A/B/C connections, checks the served room after B disconnects, and checks C sees A's text before eventual persistence. The reported second-disconnect gap is closed. |
| F5 | **Fixed** | `server/collab.ts:286` returns false for an explicit save when the index row is absent. Both the queued and direct transaction paths reject false persistence results (`server/content/roomSaveOwner.ts:74`, line 231). `server/contentTransactionSave.test.ts:85` performs a real delete, including index removal, then requires the explicit flush to reject at line 93. This reaches the early return missed by the earlier trash-flag-only test. |
| F8 | **Fixed** | `server/collab.ts:2225` and line 2337 select the merged text by snapshot presence, rather than by text truthiness. An empty text backed by CRDT history therefore stays empty. `server/moveRebase.test.ts:105`, “clearing all prose is not replaced by the committed body during a move,” deletes the live text and checks that neither the row nor room regains the old prose or link. The earlier publication-gap paragraph check remains. |
| N8 | **Fixed** | `server/offlineCreate.test.ts:279` now throws when a temp file remains at the deadline. Line 297 requires the exact final `editor-made.md`. A stuck `.editor-made.md.…tmp` can satisfy neither successful settlement nor the accepted-create file assertion. |

## Open P1 finding

### N6. A staged save is marked clean before the transaction can roll back

Locations: `server/content/roomSaveOwner.ts:120`–`:124`,
`:229`–`:238`, `:68`–`:73`, `:112`, `:183`–`:190`;
`server/authorization/store.ts:83`–`:91`;
`server/forms/submission.ts:119`–`:125`, `:199`–`:207`.

The released-client part is fixed. The new `consume` step introduces a
different lost-write path. `state.persist` inside an authorization
transaction stages its body and snapshot on that transaction's client. It
does not perform the outer COMMIT. Nevertheless, `flushExplicit` immediately
calls `consume`, which clears `dirty` and cancels the room's timer. There is
no rollback hook to restore the consumed generation.

Concrete failing interleaving:

1. Open a table with an existing row, 79 columns, and neither form system
   column. Change an existing cell over the WebSocket from `old` to `typed`.
   The edit is still pending its 800 ms debounce.
2. Before that timer runs, submit a valid paired form. Its transaction A
   adds the first system column, reaching the allowed limit of 80. The
   direct save merges both `typed` and that column into A's staged snapshot.
3. No newer room update arrives. `consume(seen)` clears the dirty flag for
   both changes and cancels the timer, although neither change has committed.
4. The second system column would make 81 columns. `addColumn` rejects it
   at `server/tables/columns.ts:30`. A rolls back. Finish this sequence before
   the debounce starts an independent save.
5. Disconnect the last client without another edit. Close settlement finds
   no dirty generation, explicit request, or in-flight save. `runSave` returns
   without writing; the close unregisters and destroys the room.

The durable row still has `old`, and a fresh client loads `old`. The user's
independent `typed` edit has lost its save and was discarded on close. This
is a regression introduced by the new `consume` call. The new test has no
pending user edit and does not close/reopen the room, so keeping its committed
column count at 79 does not prove that pending edits survived the rollback.

The same premature clean decision is possible when the outer COMMIT fails.
A staged snapshot must not count as durable work. Preserve independent user
edits through rollback, and account for the failed transaction's own live
mutations without later committing them as a background edit.

## Additional P2 finding

### N9. Failed opening rooms retain their awareness timers

Locations: `server/collab.ts:224`–`:234`;
`node_modules/y-websocket/bin/utils.cjs:118`;
`node_modules/y-protocols/dist/awareness.cjs:71`, `:85`–`:114`.

The new failure catch removes the room from `docs` but never destroys the
`WSSharedDoc` it created. That doc constructs an `Awareness` object. Its
interval retains the awareness object, which retains the doc. The interval
is cleared by awareness destruction, reached through the doc's destroy
event. Deleting the map entry does not run that lifecycle.

Keep the initializer failing before its locked read, as in the new N7 test,
and repeatedly reconnect to the page. Each failed attempt now removes its
entry, so the next attempt creates another `WSSharedDoc`. Every abandoned
doc keeps its interval after the 500 response. Since the WebSocket upgrade
never completed, y-websocket's normal last-disconnect destruction cannot
run for these docs. Recovery and a later successful connection do not release
the abandoned instances.

The resulting timer and room retention grows with failed attempts. The N7
test checks map removal and recovery, but not destruction. Dispose of a
failed opening room's resources when its opening lifecycle ends.

## Remaining fix audit

The extraction of `flushExplicit` preserves the earlier direct transaction
bypass, so it does not restore the N1 form-submission wait cycle. The moved
`structuredPersistOk` keeps the same status decisions. Its new caller fixes
the specific missing-index early return. The repeated-close insertion keeps
the doc-identity guard and does not replace another served doc.

No new wrong-row transfer or additional deadlock was identified in the
reviewed changes. This fix changes no trash-batch selector, content transfer
SQL, or path-to-id lookup. The `withoutTransactionClient` helper exits only
the authorization AsyncLocalStorage context; it does not release a client
or change the foreground transaction's lock order.

The new tests use real row operations for the rollback and deleted-index
cases. The N7 wrapper injects failure at the initializer boundary and then
uses the real WebSocket upgrade/retry path. The F2 addition uses the real
dependency close order. The F8 empty-room case does not attach a save timer,
which keeps the deletion pending until the move reads it. No test was removed,
skipped, or given a weaker existing matcher in `37c6421`. The ignored
mirror-wait follow-up is outside that conclusion.

The verify skill binds `37c6421` and lists the two functions moved to
`roomSaveOwner.ts`. A read-only diff of all 31 covered paths from that code
commit to `6a0d678` was empty, exit 0. This confirms the file binding, not
model coverage of rollback or object disposal. No model checker ran.
