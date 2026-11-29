# Content store layer 1: sixth review

Target: `e01221e`. Fix code: `e74ab03`. Verify binding: `2b273a2`.
Test-wait change: `7a59d20`.

**One finding remains open: new P1 N10.** The reported N6 rollback loss and
N9 failed-room resource leak are fixed. The new transaction path can create
duplicate column identities when a successful form submission overlaps a
pending live schema edit. The room then refuses subsequent saves.

## Evidence and limits

This review checks N6 and N9 against the fifth review. Its new-defect search
is limited to `e74ab03` and `7a59d20`. All product and test locations below
refer to `e01221e`. The report's “Fix round 5” section was checked as claims.
ADR 0007 and its amendments, protocol rules 1–22, the failure list and its
amendment, and the layer 1 briefs remain the contract.

`npm run typecheck` passed, exit 0, on the requested target, using `tsrs` for
both projects. No tests, gates, model checker, or containers were run. Named
tests mean their assertions were read, not executed. The failing interleaving
below is derived from source, not a runtime reproduction. The implementer's
mutant and gate results were not repeated.

Only this review file was written. Existing `e2e/` artifacts were preserved.
Deferred F9, F11, the file-membership part of F10, N3, and original findings
17–19 remain excluded from the findings and count.

## Requested verdicts

| Finding | Verdict | Check and conclusion |
|---|---|---|
| N6 | **Fixed for the reported rollback loss** | `server/collab.ts:1445`–`:1487` stages a transaction's table patches in a separate doc and publishes them only through `afterCommit`. It neither puts the failed column in the live room nor consumes the user's pending generation. The remaining direct-flush branch now consumes only after COMMIT (`server/content/roomSaveOwner.ts:237`). `server/contentTransactionSave.test.ts:96`, “a pending user cell edit survives the rollback, and the failed column does not,” changes a live cell before the 80/81-column failure and then requires both the typed cell and the original 79-column schema in the committed row at lines 117–121. The older rev/version rollback check remains. This closes the reported lost dirty generation; the successful-schema case is N10 below. |
| N9 | **Fixed** | The failed-opening catch destroys its abandoned doc after removing it from the served map (`server/collab.ts:233`–`:236`). This reaches the awareness destroy listener and interval cleanup in the installed CJS dependency (`node_modules/y-protocols/dist/awareness.cjs:104`–`:114`). `server/firstOpenFailure.test.ts:105` spies on the CJS `Y.Doc.prototype.destroy` used by `WSSharedDoc` and requires exactly one destruction at line 118 after the failed handshake. The later successful recovery/body check remains. Repeated failed openings now dispose of each abandoned room. |

## New P1 finding

### N10. A successful transaction forks a pending live column into duplicate ids

Introduced by `e74ab03`.

Locations: `server/tables/core.ts:71`–`:73`;
`server/collab.ts:1453`–`:1463`, `:1484`–`:1485`;
`server/forms/submission.ts:119`–`:125`;
`server/content/tablePersist.ts:76`–`:95`;
`server/content/roomSaveOwner.ts:138`–`:141`.

The new transaction read ignores the live table, and the new transaction
writer builds from the stored snapshot alone. Its patch can therefore create
a second Yjs array item with an id already present in a pending live edit.
Applying the committed snapshot to the live doc merges operation identities;
it does not deduplicate array entries by the table's semantic column id.

Concrete failing interleaving:

1. Open a table with a paired form before its first submission. The committed
   snapshot has no `submitter` or `submitted_at` column.
2. In the table editor, create a text column named `Submitter`. The client
   derives id `submitter` (`web/src/tables/TablePage.tsx:304`,
   `web/src/tables/core.ts:141`). Let that WebSocket update reach the server
   room, but keep its 800 ms debounce pending. The live doc now has one new
   `submitter` array item whose operation identity is absent from Postgres.
3. Before the flush runs, submit a valid form. Inside its authorization
   transaction, `loadDoc` reads the stored table, so `ensureSystemColumns`
   sees both system columns as missing. The new writer independently inserts
   a `submitter` item into the stored history, as well as `submitted_at` and
   the submitted row. Those writes commit successfully.
4. The after-COMMIT hooks apply those snapshots to the original live room.
   The client's pending `submitter` item and the transaction's independent
   `submitter` item both survive in the columns array. The room now has two
   columns with the same id.
5. Let the room flush. `persistTableDoc` detects the duplicate column ids and
   refuses the write. Ordinary persistence treats that refusal as done, so
   the room loses its pending-save flag. Further explicit table writes reject
   for the same duplicate state. Further WebSocket edits also cannot persist;
   a last disconnect can release the room with those edits still unsaved.

The form request can return success while leaving the open table unable to
save. This is a new path: before this change, the transaction's `loadDoc`
observed the live `submitter` column, and the live patch path reused its
identity. The new rollback regression changes only an existing cell, so it
does not cover this successful schema collision.

The staged working state must account for the locked snapshot and the live
history without mutating the room before COMMIT. System-column existence
checks must use that same working state. Keeping the duplicate seatbelt is
necessary, but it cannot repair the identity fork after publication.

## Audit of `7a59d20`

No new wait accepts an unmet condition:

- `server/testWait.ts:30`–`:36`: `pollUntil` returns only after a true result
  and throws at its deadline. Its body is unchanged from the two extracted
  test-local helpers.
- `server/testWait.ts:14`–`:25`: `waitSynced` resolves only for the synced
  flag or a true sync event, and rejects at its deadline. The extracted body
  retains its previous behavior.
- `server/testWait.ts:4`–`:10`: `untilFile` returns only when its predicate
  passes and throws on timeout. Its body was not changed in this commit.

The canvas waits compare the complete expected text after rename and move
(`server/canvasPages/fixture.ts:183`, line 194), and retain the exact file
assertions. The board no-churn case waits for the fixture's payload before
taking its file baseline (`server/collabBoards.test.ts:460`). The blank-table
seatbelt case waits for equality with the committed body before taking its
baseline (`server/collabTables.test.ts:589`). Their existing assertions
remain. No new skip, todo, timeout increase, or mock was found in this commit.

## Other changed-code checks

The moved `persistTableDoc` body compares equal to its `6a0d678` body after
removing the new helper-binding await. The four helper exports resolve to
the same implementations. Its duplicate, seatbelt, conflict-marker, version,
and row-lock decisions were retained. The dynamic import adds no eager
persistence call during module initialization.

The new table branch still takes the row lock through the current
authorization transaction and does not await an independent room save. No
additional deadlock or wrong-row transfer was identified in these two
commits. Neither commit changes trash-batch selection or transfer SQL.

The verify skill binds `e74ab03` and covers the new `tablePersist.ts` module
and `loadDoc`. A read-only diff of all 32 covered paths from `e74ab03` to
`e01221e` was empty, exit 0. This confirms the file binding, not model coverage
of the pending-schema interleaving. No model checker ran.
