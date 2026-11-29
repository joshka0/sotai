# Content store gate run

Source: `ce5fc6f6eded3ece1be25dbd2450f0caad0da462`. Product diff from HEAD: 263616 bytes.

Started: 2026-10-23T10:47:18.163Z. Elapsed: 24166 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only I3`.

Frozen failure list SHA-256: `6f3888882756dc291bea17e6ac11a3386bffff59d1e7598acbea1b7de2873ede`.

Results: {"PASS":1,"RED":0,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

I1 and I2 are out of scope under the 2026-10-23 greenfield amendment.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| I3 | PASS | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| I3 | Git routes return 404, a new space has no .git | PASS | ; Created doc 01M5M5Z9DR3YT0NRH55JZCP05Q; Valid-SHA positive control: archived server returned 2xx for 93738622ebe221b8fe57c971dc1799d9b08d7878 on 01M5M5YXYP6BRYYDQ787SJTSJ1; 3 evidence entries omitted; see JSON; GET /api/pages/01M5M5Z9DR3YT0NRH55JZCP05Q/history/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa: 404; POST /api/pages/01M5M5Z9DR3YT0NRH55JZCP05Q/restore/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa: 404; GET /api/pages/01M5M5YXYP6BRYYDQ787SJTSJ1/history/93738622ebe221b8fe57c971dc1799d9b08d7878: 404; POST /api/pages/01M5M5YXYP6BRYYDQ787SJTSJ1/restore/93738622ebe221b8fe57c971dc1799d9b08d7878: 404; New space .git exists=false |

Full evidence: `artifacts/results.json`. Owned server output: `artifacts/server-33549.txt`. All fixture content is synthetic.

The source SHA names the merged checkout under test. Gate hashes identify the independent observer. This focused follow-up run does not judge the unfinished implementation. See GATE-REPORT.md for scope and remaining contract decisions.
