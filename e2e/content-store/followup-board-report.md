# Content store gate run

Source: `6e36190a0dab4dc69f2a7131601f209bee0b2109`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T19:21:00.168Z. Elapsed: 35678 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only W1,W5 --match board`.

Frozen failure list SHA-256: `24ad44d58298524c063ab2a7a69672a701503b06b78fe7a5d90d174772300fc8`.

Results: {"PASS":0,"RED":0,"PREREQUISITE-RED":2,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| W1 | FAIL | 1/1 |
| W5 | FAIL | 1/1 |
| W1 | FAIL | 1/1 |
| W5 | FAIL | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| W1 | board: two collab writers with structured or MCP and property writes for 20 s | PREREQUISITE-RED | Error: no page_content row for 01M5JGYTDJQG9F6K1AM1DK5XR4; Created board 01M5JGYTDJQG9F6K1AM1DK5XR4; Structured board PUT accepted; 4 evidence entries omitted; see JSON; Structured board PUT accepted; Structured board PUT accepted; Structured board PUT accepted; Structured board PUT accepted; Completed the 20-second board writer schedule; 12 retained tokens await canonical checks |
| W5 | board: replace, close, unload and reopen | PREREQUISITE-RED | Error: no earlier version exists for structured restore; Created board 01M5JGZGC1S8XSJ1F9J3HFDC58; Row unavailable: no page_content row for 01M5JGZGC1S8XSJ1F9J3HFDC58; 3 evidence entries omitted; see JSON; Row unavailable: no page_content row for 01M5JGZGC1S8XSJ1F9J3HFDC58; Row unavailable: no page_content row for 01M5JGZGC1S8XSJ1F9J3HFDC58; Row unavailable: no page_content row for 01M5JGZGC1S8XSJ1F9J3HFDC58; Row unavailable: no page_content row for 01M5JGZGC1S8XSJ1F9J3HFDC58; Row unavailable: no page_content row for 01M5JGZGC1S8XSJ1F9J3HFDC58 |

Full evidence: `artifacts/followup-board-results.json`. Owned server output: `artifacts/server-89623.txt`. All fixture content is synthetic.

The source SHA names the merged checkout under test. Gate hashes identify the independent observer. This focused follow-up run does not judge the unfinished implementation. See GATE-REPORT.md for scope and remaining contract decisions.
