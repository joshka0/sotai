# Content store gate run

Source: `03865f12a999604421226244ce662431cb9bf574`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T18:09:07.799Z. Elapsed: 1201584 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only R2,R3,R4`.

Frozen failure list SHA-256: `766c349574a1ba11779f5c964425348798d77af52d611243c7b36b3d6afd671e`.

Results: {"PASS":0,"RED":0,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":3}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| R2 | FAIL | 1/1 |
| R3 | FAIL | 1/1 |
| R4 | FAIL | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R2 | full suite has only the two allowed baseline failures | BUDGET | 20-minute run budget exhausted |
| R3 | review product test changes without allowing weakened assertions | BUDGET | 20-minute run budget exhausted |
| R4 | page-write-order verification skill binds code to the model | BUDGET | 20-minute run budget exhausted |

Full evidence: `artifacts/regression-budget-results.json`. This regression-only invocation did not start the content fixture. Its command log is retained; its service startup stream was overwritten by the later complete suite run. All fixture content is synthetic.

The source SHA names the product under test. Uncommitted gate files are the independent observer. See GATE-REPORT.md for baseline self-check limits and parked contract decisions.
