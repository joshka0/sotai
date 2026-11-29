# Content store gate run

Source: `03865f12a999604421226244ce662431cb9bf574`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T18:30:00.652Z. Elapsed: 181179 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only R3,R4`.

Frozen failure list SHA-256: `766c349574a1ba11779f5c964425348798d77af52d611243c7b36b3d6afd671e`.

Results: {"PASS":1,"RED":0,"PREREQUISITE-RED":0,"PARKED":1,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| R3 | PASS | 1/1 |
| R4 | FAIL | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R3 | review product test changes without allowing weakened assertions | PASS | ; Product and existing gate diff from 03865f1: 0 bytes; existing scripts changed=false |
| R4 | page-write-order verification skill binds code to the model | PARKED | Error: The pending-sync guard matches the independent gate table names while baseline product code is unchanged. Restrict that guard to implementation files; do not advance the sync commit.; bash tla/page-write-order/check.sh: exit=2, signal=null; log=e2e/content-store/artifacts/R4-model-96797.txt |

Full evidence: `artifacts/model-review-results.json`. This model/diff invocation did not start a content server. All fixture content is synthetic.

The source SHA names the product under test. Uncommitted gate files are the independent observer. See GATE-REPORT.md for baseline self-check limits and parked contract decisions.
