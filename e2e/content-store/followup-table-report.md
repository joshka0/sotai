# Content store gate run

Source: `6e36190a0dab4dc69f2a7131601f209bee0b2109`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T19:19:28.618Z. Elapsed: 31885 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only W1,W5 --match table`.

Frozen failure list SHA-256: `24ad44d58298524c063ab2a7a69672a701503b06b78fe7a5d90d174772300fc8`.

Results: {"PASS":0,"RED":1,"PREREQUISITE-RED":1,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| W1 | FAIL | 1/1 |
| W5 | FAIL | 1/1 |
| W1 | FAIL | 1/1 |
| W5 | FAIL | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| W1 | table: two collab writers with structured or MCP and property writes for 20 s | PREREQUISITE-RED | Error: no page_content row for 01M5JGVXM7YC4TE91DV6YPG9WJ; Created table 01M5JGVXM7YC4TE91DV6YPG9WJ |
| W5 | table: replace, close, unload and reopen | RED | AssertionError [ERR_ASSERTION]: restore precondition: version contains the earlier structured item; Created table 01M5JGWKFY7T5VSB2XF6S5E0M6; Row unavailable: no page_content row for 01M5JGWKFY7T5VSB2XF6S5E0M6 |

Full evidence: `artifacts/followup-table-results.json`. Owned server output: `artifacts/server-77174.txt`. All fixture content is synthetic.

The source SHA names the merged checkout under test. Gate hashes identify the independent observer. This focused follow-up run does not judge the unfinished implementation. See GATE-REPORT.md for scope and remaining contract decisions.
