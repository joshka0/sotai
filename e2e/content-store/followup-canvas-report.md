# Content store gate run

Source: `6e36190a0dab4dc69f2a7131601f209bee0b2109`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T19:23:21.053Z. Elapsed: 23051 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only B2 --match canvas`.

Frozen failure list SHA-256: `24ad44d58298524c063ab2a7a69672a701503b06b78fe7a5d90d174772300fc8`.

Results: {"PASS":0,"RED":1,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| B2 | FAIL | 1/1 |
| B2 | FAIL | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| B2 | canvas: poisoned mirror before relink | RED | AssertionError [ERR_ASSERTION]: imported relink canvas has a node  0 !== 1  |

Full evidence: `artifacts/followup-canvas-results.json`. Owned server output: `artifacts/server-13932.txt`. All fixture content is synthetic.

The source SHA names the merged checkout under test. Gate hashes identify the independent observer. This focused follow-up run does not judge the unfinished implementation. See GATE-REPORT.md for scope and remaining contract decisions.
