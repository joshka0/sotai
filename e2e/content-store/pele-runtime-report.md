# Content store gate run

Source: `03865f12a999604421226244ce662431cb9bf574`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T18:33:57.440Z. Elapsed: 20966 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only R1 --match pele-export`.

Frozen failure list SHA-256: `766c349574a1ba11779f5c964425348798d77af52d611243c7b36b3d6afd671e`.

Results: {"PASS":1,"RED":0,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| R1 | PASS | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R1 | existing pele-export gate | PASS | ; node node_modules/vitest/vitest.mjs run --config vitest.gate.config.ts server/export/peleExport.gate.ts --maxWorkers 2 --reporter=default --reporter=json --reporter=./e2e/content-store/suite-reporter.ts --outputFile=<repository>/e2e/content-store/artifacts/Pele-results-29011.json: exit=0, signal=null; log=e2e/content-store/artifacts/R1-pele-export-29011.txt; Pele result={"passed":7,"failed":0,"skipped":0,"todo":0,"total":7,"failures":[]}; runtime receipt=e2e/content-store/artifacts/Pele-runtime-29011.json |

Full evidence: `artifacts/pele-runtime-results.json`. The regression service startup log is `artifacts/R1-pele-server.txt`. All fixture content is synthetic.

The source SHA names the product under test. Uncommitted gate files are the independent observer. See GATE-REPORT.md for baseline self-check limits and parked contract decisions.
