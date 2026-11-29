> Archive: follow-up 1 used the earlier contract. Commit `36de03f` later removed I1 and I2.

# Content gate follow-up checks

The gate follows the coordinator amendment at `c420d36`.
Merge commit: `6e36190`. Gate code: `73b1fbd` and `08de451`. Product files were merged, not edited by the gate author.

These are focused checks of the gate on an unfinished implementation. They are not an implementation review, a full gate result or release proof. No full content or regression invocation ran in this follow-up.

Current catalogue: 98 scenarios, with 88 in the default content invocation and 10 under `--regressions`. Latest focused observations: `{"PREREQUISITE-RED": 16, "NOT RUN": 73, "RED": 3, "PASS": 6}`. Unselected scenarios remain NOT RUN.

The two invocations each enforce the unchanged 1,200,000 ms cap. Their full execution time is unverified here. Thresholds and the amended failure list were not edited.

## Exact commands

Each content selection returned exit 1. The R3 regression selection returned exit 0. All seven listed selections had zero harness errors and stayed within the fixed cap. R3 also passed once before the report-format correction; that receipt is retained separately.

| Evidence batch | Exact command | Elapsed ms | Results |
|---|---|---:|---|
| [basic](followup-basic-report.md) | `npm run gate:content-store -- --only B1,B4,W6` | 13184 | {"PASS": 0, "RED": 0, "PREREQUISITE-RED": 12, "PARKED": 0, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [table](followup-table-report.md) | `npm run gate:content-store -- --only W1,W5 --match table` | 31885 | {"PASS": 0, "RED": 1, "PREREQUISITE-RED": 1, "PARKED": 0, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [board](followup-board-report.md) | `npm run gate:content-store -- --only W1,W5 --match board` | 35679 | {"PASS": 0, "RED": 0, "PREREQUISITE-RED": 2, "PARKED": 0, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [import](followup-import-report.md) | `npm run gate:content-store -- --only I1,I3` | 28519 | {"PASS": 5, "RED": 2, "PREREQUISITE-RED": 0, "PARKED": 0, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [canvas](followup-canvas-report.md) | `npm run gate:content-store -- --only B2 --match canvas` | 23051 | {"PASS": 0, "RED": 1, "PREREQUISITE-RED": 0, "PARKED": 0, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [table-restore](followup-table-restore-report.md) | `npm run gate:content-store -- --only W5 --match table` | 11602 | {"PASS": 0, "RED": 0, "PREREQUISITE-RED": 1, "PARKED": 0, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [regression](followup-regression-report.md) | `npm run gate:content-store -- --regressions --only R3` | 85 | {"PASS": 1, "RED": 0, "PREREQUISITE-RED": 0, "PARKED": 0, "HARNESS_ERROR": 0, "BUDGET": 0} |

Each batch has `artifacts/followup-<batch>-results.json`, with full notes, file hashes, service project and PIDs. Later batches retain the exact observer source in the `sourceSnapshot` file named by their JSON. The first basic selection preceded that snapshot feature; its hashes remain. `artifacts/followup-index.json` joins these observations and keeps unselected cases explicit.

## Per-item scope

PREREQUISITE-RED means a required row, snapshot or earlier version is absent. Later assertions did not run. RED means an assertion did not hold in this focused run. Neither class is a diagnosis of the mid-implementation product. PASS covers the selected scenario only.

| Item | Latest focused classes |
|---|---|
| B1 | 5 PREREQUISITE-RED |
| B2 | 18 NOT RUN, 1 RED |
| B3 | 1 NOT RUN |
| B4 | 5 PREREQUISITE-RED |
| W1 | 1 NOT RUN, 2 PREREQUISITE-RED |
| W2 | 1 NOT RUN |
| W3 | 1 NOT RUN |
| W4 | 1 NOT RUN |
| W5 | 1 NOT RUN, 2 PREREQUISITE-RED |
| W6 | 2 PREREQUISITE-RED |
| D1 | 1 NOT RUN |
| D2 | 5 NOT RUN |
| D3 | 1 NOT RUN |
| D4 | 1 NOT RUN |
| V1 | 5 NOT RUN |
| V2 | 1 NOT RUN |
| V3 | 1 NOT RUN |
| V4 | 1 NOT RUN |
| V5 | 1 NOT RUN |
| V6 | 1 NOT RUN |
| S1 | 1 NOT RUN |
| S2 | 1 NOT RUN |
| S3 | 1 NOT RUN |
| S4 | 1 NOT RUN |
| S5 | 1 NOT RUN |
| F1 | 1 NOT RUN |
| F2 | 13 NOT RUN |
| F3 | 1 NOT RUN |
| F4 | 1 NOT RUN |
| I1 | 5 PASS, 1 RED |
| I2 | 1 NOT RUN |
| I3 | 1 RED |
| R1 | 7 NOT RUN |
| R2 | 1 NOT RUN |
| R3 | 1 PASS |
| R4 | 1 NOT RUN |

## Observed scenarios

| Item | Scenario | Result | Batch | First failure and notes |
|---|---|---|---|---|
| B1 | doc: own route, GET, row and mirror bytes | PREREQUISITE-RED | [basic](followup-basic-report.md) | Error: no page_content row for 01M5JGRZ95ZJN54EB84GDRGBDA; Created doc 01M5JGRZ95ZJN54EB84GDRGBDA |
| B4 | doc: body, snapshot and rev share a transaction | PREREQUISITE-RED | [basic](followup-basic-report.md) | Error: no page_content row for 01M5JGRZK8JWPP8Q45B0BVQWH9; Created doc 01M5JGRZK8JWPP8Q45B0BVQWH9 |
| B1 | board: own route, GET, row and mirror bytes | PREREQUISITE-RED | [basic](followup-basic-report.md) | Error: no page_content row for 01M5JGRZT61XEMZA6CYPMTDJ92; Created board 01M5JGRZT61XEMZA6CYPMTDJ92 |
| B4 | board: body, snapshot and rev share a transaction | PREREQUISITE-RED | [basic](followup-basic-report.md) | Error: no page_content row for 01M5JGS015FNRPWD8WXF171CKY; Created board 01M5JGS015FNRPWD8WXF171CKY |
| B1 | table: own route, GET, row and mirror bytes | PREREQUISITE-RED | [basic](followup-basic-report.md) | Error: no page_content row for 01M5JGS06SX4601FK42DMX7DPJ; Created table 01M5JGS06SX4601FK42DMX7DPJ |
| B4 | table: body, snapshot and rev share a transaction | PREREQUISITE-RED | [basic](followup-basic-report.md) | Error: no page_content row for 01M5JGS0DWXW25RV3EJHGSDYBZ; Created table 01M5JGS0DWXW25RV3EJHGSDYBZ |
| B1 | form: own route, GET, row and mirror bytes | PREREQUISITE-RED | [basic](followup-basic-report.md) | Error: no page_content row for 01M5JGS0PNH073T2RH4VE3VY5P; Created form 01M5JGS0PNH073T2RH4VE3VY5P |
| B4 | form: body, snapshot and rev share a transaction | PREREQUISITE-RED | [basic](followup-basic-report.md) | Error: no page_content row for 01M5JGS0Y8PWQNDTJT09A0D9SJ; Created form 01M5JGS0Y8PWQNDTJT09A0D9SJ |
| B1 | base: own route, GET, row and mirror bytes | PREREQUISITE-RED | [basic](followup-basic-report.md) | Error: no page_content row for base-98def597351c83a1cae3b090; Created base base-98def597351c83a1cae3b090 |
| B4 | base: body, snapshot and rev share a transaction | PREREQUISITE-RED | [basic](followup-basic-report.md) | Error: no page_content row for base-91b5b10877c59b2436fd620f; Created base base-91b5b10877c59b2436fd620f |
| W6 | form: concurrent REST commits are whole and increment rev twice | PREREQUISITE-RED | [basic](followup-basic-report.md) | Error: no page_content row for 01M5JGS1JT5HWCTB6TE3A302NT; Created form 01M5JGS1JT5HWCTB6TE3A302NT; Row unavailable: no page_content row for 01M5JGS1JT5HWCTB6TE3A302NT; Concurrent form statuses=200,200 |
| W6 | base: concurrent REST commits are whole and increment rev twice | PREREQUISITE-RED | [basic](followup-basic-report.md) | Error: no page_content row for base-6c4776cf19dc9f31a593c277; Created base base-6c4776cf19dc9f31a593c277; Row unavailable: no page_content row for base-6c4776cf19dc9f31a593c277; Concurrent base statuses=200,409; Base writer 1 retried once: HTTP 200 |
| W1 | table: two collab writers with structured or MCP and property writes for 20 s | PREREQUISITE-RED | [table](followup-table-report.md) | Error: no page_content row for 01M5JGVXM7YC4TE91DV6YPG9WJ; Created table 01M5JGVXM7YC4TE91DV6YPG9WJ |
| W5 | table: replace, close, unload and reopen | PREREQUISITE-RED | [table-restore](followup-table-restore-report.md) | Error: no earlier version exists for structured restore; Created table 01M5JH5JY9ZP0SC39Z9414P7MS; Row unavailable: no page_content row for 01M5JH5JY9ZP0SC39Z9414P7MS |
| W1 | board: two collab writers with structured or MCP and property writes for 20 s | PREREQUISITE-RED | [board](followup-board-report.md) | Error: no page_content row for 01M5JGYTDJQG9F6K1AM1DK5XR4; Created board 01M5JGYTDJQG9F6K1AM1DK5XR4; 7 notes omitted; see JSON; Structured board PUT accepted; Structured board PUT accepted; Completed the 20-second board writer schedule; 12 retained tokens await canonical checks |
| W5 | board: replace, close, unload and reopen | PREREQUISITE-RED | [board](followup-board-report.md) | Error: no earlier version exists for structured restore; Created board 01M5JGZGC1S8XSJ1F9J3HFDC58; 6 notes omitted; see JSON; Row unavailable: no page_content row for 01M5JGZGC1S8XSJ1F9J3HFDC58; Row unavailable: no page_content row for 01M5JGZGC1S8XSJ1F9J3HFDC58; Row unavailable: no page_content row for 01M5JGZGC1S8XSJ1F9J3HFDC58 |
| B2 | canvas: poisoned mirror before relink | RED | [canvas](followup-canvas-report.md) | AssertionError [ERR_ASSERTION]: imported relink canvas has a node |
| I1 | doc: startup imports the old-format file once and reads it back | PASS | [import](followup-import-report.md) | ; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | board: startup imports the old-format file once and reads it back | PASS | [import](followup-import-report.md) | ; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | table: startup imports the old-format file once and reads it back | PASS | [import](followup-import-report.md) | ; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | form: startup imports the old-format file once and reads it back | PASS | [import](followup-import-report.md) | ; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | base: startup imports the old-format file once and reads it back | PASS | [import](followup-import-report.md) | ; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | canvas: startup imports the old-format file once and reads it back | RED | [import](followup-import-report.md) | AssertionError [ERR_ASSERTION]: legacy legacy-canvas.canvas was not imported into node tree; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I3 | Git routes return 404, a new space has no .git | RED | [import](followup-import-report.md) | AssertionError [ERR_ASSERTION]: new spaces must not get a Git repository; Created doc 01M5JH0Y3WNE5AD1MCD8T1406F; 6 notes omitted; see JSON; GET /api/pages/01M5JH0EESCSGGKXJYVB6YK9P4/history/1aa0d7f630923276ad586db420f3e7fb1c1ecf28: 200; POST /api/pages/01M5JH0EESCSGGKXJYVB6YK9P4/restore/1aa0d7f630923276ad586db420f3e7fb1c1ecf28: 200; New space .git exists=true |
| R3 | existing E2E test files are unchanged | PASS | [regression](followup-regression-report.md) | ; Existing E2E test and fixture source changes: [] |

## Harness controls and limits

The base control observed concurrent statuses 200 and 409, fetched a new etag, and retried the conflicting writer once to 200. The missing row blocked the revision/body checks. The table and board schedules accepted the structured tools/routes for 20 seconds. Canonical snapshot checks remained blocked by absent rows.

The first table restore selection classified an absent earlier version as RED. The gate now classifies an empty version precondition as PREREQUISITE-RED. The original report is preserved, and the focused repeat records that classification. Restore, item-survival and reopen assertions remain required when a version exists.

The legacy fixture supplies a real commit and checks that the archived server can read it through history before the target starts. The target checks both history and restore with that valid SHA, in addition to the invalid-SHA negatives. Its observed responses are in the import JSON. No process-poll absence claim remains.

Five text import scenarios reached their assertions. Canvas registration blocked the canvas import and relink checks. Canonical-row and earlier-version prerequisites blocked other selected assertions. The follow-up does not prove the unexecuted history, trash transfer, transaction, timer, outage or startup-fault cases. R4 was not rerun; the implementer owns its guard and sync binding at part C.

I2 remains PARKED by the amendment until the operator supplies the import route and disposable remote. [The author report](GATE-REPORT.md) maps every amendment to the gate. [The old baseline ledger](baseline-report.md) and [old author report](BASELINE-GATE-REPORT.md) preserve the earlier self-check; those results are not reassigned to this merged tree.
