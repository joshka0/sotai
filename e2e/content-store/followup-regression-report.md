# Content store gate run

Source: `08de4517d835c4435d1e8ebf35efd51e5170da59`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T19:28:50.383Z. Elapsed: 85 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --regressions --only R3`.

Frozen failure list SHA-256: `24ad44d58298524c063ab2a7a69672a701503b06b78fe7a5d90d174772300fc8`.

Results: {"PASS":1,"RED":0,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| R3 | PASS | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R3 | existing E2E test files are unchanged | PASS | ; Existing E2E test and fixture source changes: [] |

Full evidence: `artifacts/followup-regression-results.json`. This regression selection did not start the content fixture; command logs are listed in the evidence. All fixture content is synthetic.

The source SHA names the merged checkout under test. Gate hashes identify the independent observer. This focused follow-up run does not judge the unfinished implementation. See GATE-REPORT.md for scope and remaining contract decisions.
