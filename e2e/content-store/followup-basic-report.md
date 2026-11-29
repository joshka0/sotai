# Content store gate run

Source: `6e36190a0dab4dc69f2a7131601f209bee0b2109`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T19:17:50.293Z. Elapsed: 13184 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only B1,B4,W6`.

Frozen failure list SHA-256: `24ad44d58298524c063ab2a7a69672a701503b06b78fe7a5d90d174772300fc8`.

Results: {"PASS":0,"RED":0,"PREREQUISITE-RED":12,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| B1 | FAIL | 5/5 |
| B4 | FAIL | 5/5 |
| W6 | FAIL | 2/2 |
| B1 | FAIL | 5/5 |
| W6 | FAIL | 2/2 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| B1 | doc: own route, GET, row and mirror bytes | PREREQUISITE-RED | Error: no page_content row for 01M5JGRZ95ZJN54EB84GDRGBDA; Created doc 01M5JGRZ95ZJN54EB84GDRGBDA |
| B4 | doc: body, snapshot and rev share a transaction | PREREQUISITE-RED | Error: no page_content row for 01M5JGRZK8JWPP8Q45B0BVQWH9; Created doc 01M5JGRZK8JWPP8Q45B0BVQWH9 |
| B1 | board: own route, GET, row and mirror bytes | PREREQUISITE-RED | Error: no page_content row for 01M5JGRZT61XEMZA6CYPMTDJ92; Created board 01M5JGRZT61XEMZA6CYPMTDJ92 |
| B4 | board: body, snapshot and rev share a transaction | PREREQUISITE-RED | Error: no page_content row for 01M5JGS015FNRPWD8WXF171CKY; Created board 01M5JGS015FNRPWD8WXF171CKY |
| B1 | table: own route, GET, row and mirror bytes | PREREQUISITE-RED | Error: no page_content row for 01M5JGS06SX4601FK42DMX7DPJ; Created table 01M5JGS06SX4601FK42DMX7DPJ |
| B4 | table: body, snapshot and rev share a transaction | PREREQUISITE-RED | Error: no page_content row for 01M5JGS0DWXW25RV3EJHGSDYBZ; Created table 01M5JGS0DWXW25RV3EJHGSDYBZ |
| B1 | form: own route, GET, row and mirror bytes | PREREQUISITE-RED | Error: no page_content row for 01M5JGS0PNH073T2RH4VE3VY5P; Created form 01M5JGS0PNH073T2RH4VE3VY5P |
| B4 | form: body, snapshot and rev share a transaction | PREREQUISITE-RED | Error: no page_content row for 01M5JGS0Y8PWQNDTJT09A0D9SJ; Created form 01M5JGS0Y8PWQNDTJT09A0D9SJ |
| B1 | base: own route, GET, row and mirror bytes | PREREQUISITE-RED | Error: no page_content row for base-98def597351c83a1cae3b090; Created base base-98def597351c83a1cae3b090 |
| B4 | base: body, snapshot and rev share a transaction | PREREQUISITE-RED | Error: no page_content row for base-91b5b10877c59b2436fd620f; Created base base-91b5b10877c59b2436fd620f |
| W6 | form: concurrent REST commits are whole and increment rev twice | PREREQUISITE-RED | Error: no page_content row for 01M5JGS1JT5HWCTB6TE3A302NT; Created form 01M5JGS1JT5HWCTB6TE3A302NT; Row unavailable: no page_content row for 01M5JGS1JT5HWCTB6TE3A302NT; Concurrent form statuses=200,200 |
| W6 | base: concurrent REST commits are whole and increment rev twice | PREREQUISITE-RED | Error: no page_content row for base-6c4776cf19dc9f31a593c277; Created base base-6c4776cf19dc9f31a593c277; Row unavailable: no page_content row for base-6c4776cf19dc9f31a593c277; Concurrent base statuses=200,409; Base writer 1 retried once: HTTP 200 |

Full evidence: `artifacts/followup-basic-results.json`. Owned server output: `artifacts/server-62839.txt`. All fixture content is synthetic.

The source SHA names the merged checkout under test. Gate hashes identify the independent observer. This focused follow-up run does not judge the unfinished implementation. See GATE-REPORT.md for scope and remaining contract decisions.
