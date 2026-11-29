# Content store gate run

Source: `03865f12a999604421226244ce662431cb9bf574`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T18:07:11.031Z. Elapsed: 22218 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only W3,W4,W5,I1`.

Frozen failure list SHA-256: `766c349574a1ba11779f5c964425348798d77af52d611243c7b36b3d6afd671e`.

Results: {"PASS":0,"RED":0,"PREREQUISITE-RED":4,"PARKED":2,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| W3 | FAIL | 1/1 |
| W4 | FAIL | 1/1 |
| W5 | FAIL | 3/3 |
| I1 | FAIL | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| W3 | doc: MCP replaces a pending room edit | PREREQUISITE-RED | Created doc 01M5JCQPZEWWMQRQND86VRM9YK; MCP update_page isError=false; After MCP: removed token count=0; post-commit token count=1; Error: relation "page_content" does not exist |
| W4 | doc: version restore replaces a pending room edit | PREREQUISITE-RED | Created doc 01M5JCQSDG64R3FVNMAC0AM7XH; Error: relation "page_versions" does not exist |
| W5 | doc: replace, close, unload and reopen | PREREQUISITE-RED | Created doc 01M5JCQSNAB7ZFHKSDE83Y08DY; After PUT: removed token count=0; post-commit token count=1; Error: relation "page_content" does not exist |
| W5 | table: replace, close, unload and reopen | PARKED | Error: W2-W4 name doc full-body routes; no table/board replacement payload is specified. Proposed: name the kind route and payload for each replacement. |
| W5 | board: replace, close, unload and reopen | PARKED | Error: W2-W4 name doc full-body routes; no table/board replacement payload is specified. Proposed: name the kind route and payload for each replacement. |
| I1 | startup imports old-format files of every kind once | PREREQUISITE-RED | Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files; Error: relation "page_content" does not exist |

Full evidence: `artifacts/reopen-import-results.json`. Owned server output: `artifacts/server-70228.txt`. All fixture content is synthetic.

The source SHA names the product under test. Uncommitted gate files are the independent observer. See GATE-REPORT.md for baseline self-check limits and parked contract decisions.
