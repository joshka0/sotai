# Final layer 1 repairs

Base: `90f827a`. The unchanged final review is committed as `dc9a12d`
(`Add the final layer 1 review`). This report covers FR1–FR5 and FR7–FR10.
FR6 remains deferred to layer 2+3. The coordinator also deferred the existing
Git-tree cache expiry failure found by the full suite; its module and test
remain unchanged. The layer 2+3 brief was read for context;
that implementation has not started.

## Changes

| Finding | Repair | Regression evidence |
| --- | --- | --- |
| FR1 | A document title rename derives from the locked history and commits body, snapshot and explicit version together. | `contentFinalWrites`: rename a closed document, reopen it, then flush another edit. |
| FR2 | Live document and table title renames use synchronous content writers. They publish only after commit. | `contentFinalWrites`: check body, revision and explicit version immediately after each rename returns. |
| FR3 | The shared writer merges the room found under the row lock. Publication looks up the current room after commit. Restores use this boundary too. | `contentFinalWrites`: pause a cold PUT, open and edit its room, then release the PUT. The room and stored body must equal the replacement. |
| FR4 | All room kinds initialize from one locked row. They adopt its snapshot, or seed and store that one history while holding the lock. | `contentFinalOpen`: hold a real row lock, start table initialization, commit another table body, then release initialization. Check room and stored snapshot against the committed table. |
| FR5 | Preserved metadata comes from the locked body. Table/form title changes derive there. Column conversion uses the locked table, including pending room state. | `contentFinalWrites`: concurrent icon, table/form content and cell-value writes survive the paused operation. |
| FR7 | ID assignment retains the document session and CodeMirror view. A changed page path reconfigures editor services without replacing the view. | `idAssignment.dom`: pause the acknowledgement; type before, during and after it; assert the same document, view, caret, focus and complete text. |
| FR8 | Version jobs retain their revision and identity, retry failures with capped backoff, and check both after locking. | `contentFinalVersions`: recover from a failed quiet timer without another edit; reject an old timer after a newer flush and wait for the new quiet period. |
| FR9 | Direct content writers throw 404 when the locked row is missing or deleted. Background flushes retain their terminal no-write result. Binary sidecar writes do not touch a text row. | `contentFinalWrites`: delete after the PUT pre-read and before its lock; assert 404 and unchanged trashed content. Existing tag-lifecycle tests also check binary property saves. |
| FR10 | Restore row identity/value-event checks, reordered-column restoration, space/title independence, and retained Git remote/credential cases. | `collabTablesRestore`, `spaceTitleIndependence`, `gitRemoteRetained`. |

## Regression-first record

Before product changes, the source was still `90f827a`; only the review commit
and the new regression files differed. The nine write cases failed, the
first-open case failed, both timer cases failed, and the paused editor handoff
failed because it created two documents. These were the intended failures.

Two additional FR3 cases then failed against `7ec5795`: unchanged table and
board replacements left pending edits in a room opened during the write.
Those full replacements now commit their snapshot and version even when the
stored body is unchanged. Table transformations check the merged current
content before treating a request as a no-op.

The retained FR10 behavior passed on the baseline once the moved relative
import was corrected. FR10 repairs missing coverage, not a reproduced product
failure. There is no claim that these restored assertions were red on the
baseline. Their assertions were checked against the deleted originals.

The new test harness needed three corrections: a CodeMirror geometry stub for
jsdom, a PostgreSQL activity query outside the held transaction's statistics
snapshot, and a barrier that awaits actual timer transactions rather than a
fixed number of event-loop turns. The typed document input includes its final
newline explicitly. No existing assertion, timeout, skip or matcher was loosened.

## Moved code and changed tests

- `CodeMirrorHost` moved from `editor/index.tsx` to `editor/CodeMirrorHost.tsx`.
  A direct comparison against `90f827a` shows only the export and the services
  compartment change. The view setup, cleanup, title repair, presence, link
  lookup and mode configuration remain present.
- The y-websocket adapter moved unchanged from `collab.ts` to
  `content/roomRegistry.ts`. The content writer shares the real room map
  without importing the full collaboration service. Existing file-access
  tests caught that unwanted service dependency; their mock was not expanded.
- The three title writers moved from `storage.ts` to `content/rename.ts`.
  Their signatures and storage exports stay the same. The intended differences
  are the locked derivation and snapshot/version writes described above.
- `gitRemoteRetained` restores all seven cases from
  `cb2f852:server/gitNativeCases/cases2_0.ts`. Imports now address their new
  locations. Native `git init` replaces the deleted `initWithCommit` fixture
  helper. The branch, default-branch, askpass and URL assertions remain.
  `serveDumbHttp` moved from the old fixture module without behavior changes.
- `collabTablesRestore` adds row identity, no-value-event and complete-value
  assertions. Its column case now also changes column order before restore.
- `contentRoomSave` retains its existing assertions. Its pause moved from the
  removed table `storeSnapshot` call to the end of `initRoomSnapshot`, before
  `bindState` attaches its update listener. The request still lands while the
  seeded room is binding and must commit before it returns.
- New mocks only pause write/initialization boundaries or inject a failed
  transaction. They delegate successful database work to real PostgreSQL.
  The editor component uses real CodeMirror, Yjs and the offline handoff with
  a controlled provider and acknowledgement boundary.

The shared publication path uses Yjs update containment to avoid redundant
transactions. Room binding initializes typed roots before it adopts a stored
snapshot. The existing table edit test caught deferred array initialization
as three extra transactions; the typed-root initialization fixes that cause. The old
file-reconciliation helpers made unreachable by locked initialization were
removed. No test file was deleted or skipped.

## Formal check

The existing six instances and all mutants passed before resync. The guard
then returned stale source, as required. The updated model makes the successful
quiet-version insert wait for the row lock. Failed attempts and invalidated
jobs are stuttering steps; eventual database recovery remains an assumption.
No property, instance bound or mutant expectation was weakened.

The verify skill now names the current writers and initialization/publication
boundaries. Its old mirror claims were stale: the committed model already
removed the mirror. The skill now states that limit and lists only the two
properties actually checked by the tree instance. The pending-sync guard is
still restricted to `server/` and `db/`.

## Validation status

The final product source is `4ffd63a`; the verification binding is `2e1defb`.
The focused write and restore run passes 86 cases in nine files. Another
focused run passes all 86 cases for file access, room writes, timers and the
editor handoff.

| Check | Result |
| --- | --- |
| `npm run typecheck` | PASS with tsrs. |
| `npm test -- --maxWorkers 2` | RED: 5,483 passed, one deferred Git-cache failure, five existing skips; one separate jsdom uncaught error. |
| `bash tla/page-write-order/check.sh` | PASS: six instances, 18 caught mutants, in sync with `4ffd63a`. |
| Content gate `--only B,W,D,V,S` | PASS: all 64 scenarios; product diff 0 bytes. |
| Content gate `--only F` | PASS: all 16 fault scenarios; product diff 0 bytes. |
| Content gate `--regressions --only R4` | PASS: source/model binding check. |
| Offline-ID gate, three runs | PASS: 17/17 in each run; case 03 passes three times; clean product source and cleanup confirmed. |

The Git-cache failure is at `server/gitTree.ts:105` / `gitTree.test.ts:206`.
Its timer starts before the clone settles. Expiry removes the directory while
`ls-tree` still needs it. The module and test are unchanged from `90f827a`.
The coordinator chose to defer it to the Git removal in layers 2+3.

The uncaught error is at `web/src/forms/FormRenderer.tsx:105` during
`FormRenderer.choices.test.tsx`: the delayed focus callback uses `CSS.escape`.
The form source is unchanged. A direct environment probe reports
`jsdom CSS.escape: undefined` and `Chromium CSS.escape: function`.
This is a separate, unresolved unit-harness limit. No test was skipped or
weakened to hide it.

The first broad run exposed integration failures during development. Binary
sidecar saves, deferred Yjs root initialization and the unwanted collaboration
service dependency were repaired. Their existing assertions pass in focused
runs and in the final full run. An intermediate repeat was stopped after the
same cache failure so the extra FR3 cases could be fixed; it is not a completed
full-suite result.

## Evidence and cleanup

Original gate artifacts and each completed run are archived separately in
`/tmp/folio-content-layer1-final-7ec5795/`. The directory name records the first
repair commit; the final product source is `4ffd63a`. Gate runs use `2e1defb`
with no product diff. The evidence includes baseline failures, focused runs,
the final full-suite log, model results, moved-code comparisons and browser
traces. Protected gate source hashes remain unchanged.

The two unit-test containers and their volumes were removed. Their generated
`data/` tree was removed before the gates. Each gate owns its disposable stack
and cleans that stack on exit. Original dirty gate reports remain preserved
in `before-gates.tgz`; generated reports are not included in the commits.
No other owner's process was stopped. No worktree was created, and nothing was pushed.
