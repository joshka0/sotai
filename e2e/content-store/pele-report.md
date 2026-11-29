# Content store gate run

Source: `03865f12a999604421226244ce662431cb9bf574`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T18:08:18.876Z. Elapsed: 20239 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only R1 --match pele-export`.

Frozen failure list SHA-256: `766c349574a1ba11779f5c964425348798d77af52d611243c7b36b3d6afd671e`.

Results: {"PASS":1,"RED":0,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| R1 | PASS | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R1 | existing pele-export gate | PASS | ; node node_modules/vitest/vitest.mjs run --config vitest.gate.config.ts server/export/peleExport.gate.ts --maxWorkers 2: exit=0, signal=null; log=e2e/content-store/artifacts/R1-pele-export-88102.txt |

Full evidence: `artifacts/pele-results.json`. This regression-only invocation did not start the content fixture. The later strict Pele run owns the retained service startup log. All fixture content is synthetic.

The source SHA names the product under test. Uncommitted gate files are the independent observer. See GATE-REPORT.md for baseline self-check limits and parked contract decisions.
