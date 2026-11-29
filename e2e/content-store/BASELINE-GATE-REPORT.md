# Archived content store baseline author report

This report records `ec3c163` before the coordinator amendment at `c420d36`.
Its parked decisions and CLI describe that earlier observer. See
[GATE-REPORT.md](GATE-REPORT.md) for the amended gate.

The independent gate is authored and committed. Baseline acceptance is RED.
The brief's named-failure self-check is incomplete for **W2 and S1**.
Their observed baseline behavior worked; missing tables block the remaining
assertions. No failure was forced. The contract and thresholds are unchanged.

## Commits and scope

- `e291366`: add the independent real-server gate, route adapters, fault
  runners, result classes, regression controls and strict Vitest receipt.
- `3ffd39f`: add the durable pre-delete control, explicit delete/version
  restore permission cases and separate legacy import checks for every kind.
- `94e4b8d`: record this report, per-run evidence, hand-off and local changelog.
- The final cleanup note records the retained evidence path. Nothing was pushed.

The branch is `feat/content-gates`. The product baseline is
`03865f12a999604421226244ce662431cb9bf574`. Product code, migrations, the
protocol, ADR and frozen failure list are unchanged. The gate drives real
HTTP, MCP and Yjs clients. It reads Postgres and mirrors. Faults use Docker
stop/start, directory permissions and SIGKILL. No product test hook was added.

The model was `gpt-6.1-sol`, effort `high`, verified from its process command.
No agent was delegated work. No package was installed. A temporary dependency
link reused the implementation checkout's installation after the lockfiles
compared equal. That link is removed; its target was preserved.

## Self-check on 03865f1

[The baseline ledger](baseline-report.md) records all 36 items and 101 current
scenarios. The latest results, across separate invocations, are 7 PASS,
32 RED, 51 PREREQUISITE-RED and 11 PARKED. They are not one complete run.
Each batch has an exact reproduction command and full JSON evidence.

The first full invocation used `npm run gate:content-store`. It reached the
20-minute budget with nine harness errors and an unfinished regression tail.
Those first failures remain in [the diagnostic report](diagnostic-report.md).
The corrected content selection and all later focused checks had no harness
error. The final code has not had a second complete invocation. The fixed
budget still cannot fit the observed content and regression schedules.

| Item | Result classes | Baseline reason and self-check limit |
|---|---|---|
| B1 | 5 PREREQUISITE-RED | All five kinds complete their own write/read setup, then lack the canonical row. Byte equality is unproved. |
| B2 | 16 RED, 2 PREREQUISITE-RED, 4 PARKED | GET returns poison for all five kinds. Collab, property edits, relinks and kind writes also retain poison. PUT and MCP replace the document without poison, then lack a row. Four non-document relinks are parked. |
| B3 | 1 PREREQUISITE-RED | The content row is absent before the frontmatter assertions. Those assertions have not run. |
| B4 | 5 PREREQUISITE-RED | The content row is absent before the transaction and revision comparison. No transaction proof is claimed. |
| W1 | 1 PREREQUISITE-RED, 2 PARKED | The document runs two writers and repeated MCP/property writes for 20 seconds, then lacks a row. Table and board MCP probes reject the doc-only tool; their replacement contract is parked. |
| W2 | 1 PREREQUISITE-RED | Public read contains no removed token and exactly one post-replace token. The row is absent. The required named-failure self-check is NOT MET. |
| W3 | 1 PREREQUISITE-RED | MCP replacement reaches the room; public read has no removed token and one post-replace token. The row is absent. |
| W4 | 1 PREREQUISITE-RED | No page_versions table exists, so the earlier-version precondition cannot be established. |
| W5 | 1 PREREQUISITE-RED, 2 PARKED | Document replacement, client close, server restart and reopen do not revive the removed text. The row is absent. Table and board payloads are parked. |
| W6 | 1 PREREQUISITE-RED, 1 PARKED | Form requests both return 200, then lack a row. Base returns one 200 and one etag conflict (409), which is parked against the two-write oracle. |
| D1 | 1 PREREQUISITE-RED | The live deletion checks run while the client keeps typing; absent content blocks the retained-row check. |
| D2 | 5 PREREQUISITE-RED | Deleted-page PUT, MCP and property controls reject writes for every kind. The absent row blocks the unchanged-body assertion. |
| D3 | 1 RED | The last typed token is committed in ydoc_state and the mirror before deletion. Trash restore then returns the poison and loses that token. |
| D4 | 1 PREREQUISITE-RED | The missing versions table blocks observation of a timer version after deletion. |
| V1 | 5 PREREQUISITE-RED | All five kinds lack content rows before the explicit-action transaction/version loop. |
| V2 | 1 PREREQUISITE-RED | The absent content row blocks measurement of the committed-flush deadline. The 88-to-100-second oracle has not run. |
| V3 | 1 PREREQUISITE-RED | The absent content row blocks the four-minute timer-reset schedule. No quiet-period claim is made. |
| V4 | 1 PREREQUISITE-RED | The missing content row blocks the version setup and uniqueness query. |
| V5 | 1 PREREQUISITE-RED | The missing versions table blocks numeric history checks. The proposed wire shape is parked. |
| V6 | 1 PREREQUISITE-RED | No version exists for the authorized positive control. No denial result counts as access-policy proof. |
| S1 | 1 PREREQUISITE-RED | All 11 observed node and mirror paths move and rename correctly; old files are absent. The missing rows block descendant revision/body checks. The required named-failure self-check is NOT MET. |
| S2 | 1 PREREQUISITE-RED | The typed-descendant move/rename path checks run; absent content prevents the final body/revision assertion. |
| S3 | 1 PREREQUISITE-RED | The rename and live-room setup run, then the canonical row assertion is blocked. |
| S4 | 1 PREREQUISITE-RED | The absent content row prevents the event/node/content/version xmin comparison. |
| S5 | 1 RED | Overlapping structural writes return HTTP 500. Server output includes ENOENT during the concurrent path operations. |
| F1 | 1 RED | Postgres stays stopped for 300,457 ms. The room socket closes and the server exits during the outage; committed recovery cannot be tested on that dead process. |
| F2 | 8 RED, 5 PREREQUISITE-RED | Readonly permission controls refuse actual file writes. PUT, MCP, property, base and structural routes fail with 500 or EACCES, including delete. Other routes reach missing-row prerequisites. Version restore lacks page_versions. |
| F3 | 1 RED | All 20 HTTP-acknowledged bodies are durable in ydoc_state before SIGKILL. After restart, the first successful HTTP response still finds 20 stale mirrors. No new content rows exist on the baseline. |
| F4 | 1 PREREQUISITE-RED | The 10 ms sampler sees 6,981 complete monotonic samples through sequence 200, with no defect in this run. The final missing-row check prevents PASS; one schedule is not a universal ordering proof. |
| I1 | 5 PREREQUISITE-RED, 1 RED | Five text kinds lack content rows after legacy startup. Canvas is absent from the node tree, so its public read cannot run. Each kind now has its own result. |
| I2 | 1 PARKED | No allowed synthetic Git import route/remote is specified. The case is parked without touching a live remote. |
| I3 | 1 RED | The sync route returns 200, connect/reset routes return 400, and a new space has .git. Invalid-SHA 404s do not prove valid legacy history routes were removed. Exec tracing is parked. |
| R1 | 6 PASS, 1 RED | Six existing gates pass on unchanged product code. Offline IDs fails its canvas fixture at the parked import API (16 passed, one failed). No existing assertion changed. |
| R2 | 1 RED | The full suite completes with four failures. Two share-link export failures exceed the two allowed baseline cases. The gate correctly remains RED. |
| R3 | 1 PASS | PASS is expected: no product, existing test, E2E, config or script assertion changed on the baseline. A future implementation diff needs independent review. |
| R4 | 1 PARKED | Six model instances pass and all 28 mutants are caught. The script then exits 2 because its pending-sync guard matches this gate adapter. Full verification remains PARKED. |

## Required named failures

| Item | Named-failure proof | Evidence |
|---|---|---|
| W2 | NOT MET | Removed token count 0; post-replace token count 1. Canonical row absent. The behavior the brief expects to fail already works in this observed baseline schedule. |
| B2 | MET for the observed disk-source behavior | All five GETs expose the poisoned mirror. Other supported paths also retain poison. Some route/kind branches remain prerequisite-blocked or parked. |
| D3 | MET | Durable snapshot and mirror contain the last flush before deletion. Restore returns trash poison and loses the flush. |
| S1 | NOT MET | All 11 observed paths are correct after move/rename. Canonical rows and revision checks are absent. |
| F3 | MET for startup mirror behavior, with a legacy control | 20 committed snapshots and 20 HTTP acknowledgements precede SIGKILL. The first startup response still exposes 20 stale mirrors. The content-row transaction is unproved. |

## Validation and regression controls

`npm run typecheck` returned 0. The separate gate check returned 0 with
`node_modules/.bin/tsrs -p e2e/content-store/tsconfig.json --noEmit`.
`git diff --check` passed. No `tsc` ran. Secret scans on the two code
commits found zero findings. Vitest used at most two workers. No full gate
runs overlapped.

R1 passed authz, authz-http, sockets, scale, sign-in and Pele. Its offline
IDs browser gate failed at the canvas fixture because create-space import
is parked in the baseline. The existing report and failed browser trace
are retained. The browser runner built the client successfully. This does
not prove runtime behavior in the built application container.

R2 completed 5,491 tests: 5,482 passed, four failed and five existing tests
were skipped. The allowed Git TTL and light-footprint failures occurred.
Two additional failures in `server/export/shareLinks.test.ts` expected an
image asset and instead got `undefined` or an empty asset list. Their cause
was not diagnosed. The product tree is unchanged, and the allowance is
unchanged. The runtime receipt reports zero unhandled errors. See
[the full-suite report](suite-report.md) and its raw JSON/output paths.

The first separate R2 attempt reached the budget before a final JSON result.
The corrected budget handler stopped it and removed its services. That
attempt remains a BUDGET result. The later complete run returned RED;
it does not turn the first attempt into a successful run.

The harness now records a separate runtime-error receipt. Standard Vitest
JSON omits those errors. A real seven-test Pele run checked that reporting
path and passed with zero runtime errors. R3 checked the unchanged baseline;
it has not reviewed the parallel implementation. R4 retains its exit 2 and
the complete model/mutation output.

## Parked decisions

These are proposed contract changes or names. None changes the frozen list.

| Item | Gap and recommendation |
|---|---|
| Schema | `page_content`, `page_id`, `body`, `rev` and `page_versions` are fixed. The gate proposes `trashed` for the unspecified trash flag. All table names are in `harness.ts` in `schema`. Confirm the flag name before integration. |
| V5, V6, W4 | The gate proposes numeric revisions at `GET /api/pages/:id/history/:rev` and `POST /api/pages/:id/restore/:rev`, a history response `{history:[{rev}]}`, and a version response `{body}`. The protocol does not fix these wire shapes. Confirm them or change the adapter. |
| B1 | Document GET currently omits frontmatter; base GET returns metadata and has a separate `/base/source` route. Literal GET/whole-row byte equality would change the document API. Proposed: compare document body and metadata through their public fields; compare the whole serialized source with the row and mirror. Keep the existing oracle until the coordinator resolves this. |
| B2 | The protocol queues mirrors after commits. It does not promise repair after a disk-only edit with no later commit. The GET scenario tests the read, then makes a real write to queue repair. Proposed wording: the mirror converges within five seconds of the next content commit. |
| B2 | The current relinker writes documents and canvases. Relink scenarios for board, table, form and base are parked. Specify a link representation and route for those kinds, or limit this branch to documents. |
| W1 | MCP `update_page` currently rejects tables and boards. The gate records those refusals. Specify whether layer 1 extends the tool or whether these scenarios use the kinds' structured tools. A refusal does not test lost edits. |
| W5 | W2-W4 specify document replacement payloads. W5 also names tables and boards. Specify each structured replacement route and payload. Those two scenarios are parked. The document scenario uses a process restart to ensure the old room cannot serve the new client. It does not prove the natural unload callback. |
| W6 | Base PUT requires an etag. Two concurrent requests with that etag yield a 409. Proposed: require two successful writes, with a retry after conflict, or explicitly replace the existing compare-and-swap contract. The gate parks this scenario when it observes 409. |
| V1, S4, D3 | The protocol clears the trash flag on the retained content identity. Existing trash restore allocates fresh page/node ids. The gate follows the retained-row protocol. The coordinator must reconcile that identity with the authorization contract. |
| I1 | The list says every kind has frontmatter. Native boards use SVG comments, bases use YAML, and canvases use JSON. The legacy fixture keeps each kind's real format, as protocol rule 19 requires. Proposed: say “with each kind's existing metadata format.” |
| I2 | No one-time Git import route or allowed synthetic remote is specified. Existing create-space imports are parked, and local remotes are refused. Specify the route and an allowed disposable remote. The gate does not use a live remote or add a product test hook. |
| I3 | Route removal and absence of `.git` are executable. Proving no short-lived Git child process ran needs OS exec tracing. Process polling cannot prove absence. The exec-tracing part remains parked. |
| R3 | A changed implementation test diff needs an independent reviewer. The gate passes the unchanged baseline and parks a product diff for review. A text search cannot judge whether an assertion became weaker. |
| R4 | The verify script's pending-sync guard searches gate code too. The new gate must name the two tables, so it triggers that guard even though product code is unchanged. Proposed: restrict the implementation guard to production code. This report does not change the model or its guard. |
| Budget | The full gate keeps the fixed 20-minute cap. The first full run exhausted it during R2. The timer, outage and existing regression runs compete for that same cap. Proposed: define separate bounded content and regression invocations. No threshold was increased. |

## Limits

Missing tables block transaction, revision, version and timer assertions.
Those results are prerequisites, not proof that the later assertion detects
a mutant. The gate has not run on the parallel layer 1 implementation.

W2 already reaches the live room on the baseline. S1 already moves the
observed node and mirror paths. A missing table alone cannot satisfy the
brief's required named-failure self-check for those two items. No failure
was forced, and no oracle was weakened.

The F3 baseline control uses acknowledged PUTs and committed `ydoc_state`
snapshots when content rows are absent. That control can expose stale files
at startup. It does not establish the new content-row transaction contract.

The gate does not cover S3, binary pages, multiple server replicas, every
possible interleaving, natural room unload, or an independent review of a
future implementation diff. R2 is a regression control; its isolated tests
are not end-to-end content-store proof.

The legacy fixture producer is archived source from `03865f1`. It runs in
sequence with the target, against the private services. It adds no test
hooks to the target. Archived files outside the fixture producer's executed
paths were not reviewed. The archive is scratch data, not a second worktree.

The B4 xmin check samples the final committed rows after each tested write.
It cannot observe every intermediate transaction. Missing canonical rows
prevented all runtime transaction assertions on this baseline.

The I3 invalid-SHA negative control cannot establish that a valid legacy
Git history/restore route is absent. A disposable valid-SHA fixture is still
needed for that part of the removal proof.

## Cleanup and retained work

All private Compose projects, Postgres volumes, Redis containers, server
processes and data directories from completed runs were removed. Docker
queries found no worktree-labelled containers and no containers or volumes
for the recorded projects. No `data/`, `.env` or legacy source archive remains.

The owned client build, regression build caches, browser pass traces and
TLA `.run` output were removed after process checks. Regression receipts,
the failed browser trace, source snapshots and required gate evidence remain
under `artifacts/`. Tracked reports in the existing gates were restored from
their saved original bytes. The temporary `node_modules` link was removed;
the other checkout and dependency tree were preserved.

`wt mine` listed no owned worktree. `wt done` was still invoked on this
assigned checkout. After the reports were committed and temporary outputs
were removed, it returned exit 1 and retained one ignored non-build path:
`e2e/content-store/artifacts/`. Required evidence remains there. The checkout
is `<workspace>`.
The unmerged branch `feat/content-gates` is retained. No pane or watch was
created. No push, deployment, live service mutation or package install ran.

Two observation entries were appended to the global spec ledger for the
unspecified trash flag and revision-history wire shape. Both remain
unresolved; this gate does not change those contracts.

Pele HTML/PDF artifacts and the offline server log were moved to
`artifacts/regression-evidence/`. Their original temporary paths were removed.
