# Content store gate run

Source: `73b1fbd683ba81fbaccac59ee170c2cdde189f58`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T19:24:43.140Z. Elapsed: 11600 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only W5 --match table`.

Frozen failure list SHA-256: `24ad44d58298524c063ab2a7a69672a701503b06b78fe7a5d90d174772300fc8`.

Results: {"PASS":0,"RED":0,"PREREQUISITE-RED":1,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| W5 | FAIL | 1/1 |
| W5 | FAIL | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| W5 | table: replace, close, unload and reopen | PREREQUISITE-RED | Error: no earlier version exists for structured restore; Created table 01M5JH5JY9ZP0SC39Z9414P7MS; Row unavailable: no page_content row for 01M5JH5JY9ZP0SC39Z9414P7MS |

Full evidence: `artifacts/followup-table-restore-results.json`. Owned server output: `artifacts/server-42264.txt`. All fixture content is synthetic.

The source SHA names the merged checkout under test. Gate hashes identify the independent observer. This focused follow-up run does not judge the unfinished implementation. See GATE-REPORT.md for scope and remaining contract decisions.
