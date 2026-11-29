# Content layers 2 and 3 gate run

Source: `dfba1d70cd9d9a9430e50f04c72711740e7e574c`. Product checkpoint: `486e15c81cf775ba068459da6ef1b701fff42ec1`. Product diff: 0 bytes.

Reproduce: `npm run gate:content-layer23 -- '--regressions' '--only' 'R1' '--match' 'pele-export'`.

Started: 2026-10-23T13:43:44.666Z. Elapsed: 21018 ms. Fixed budget: 1,200,000 ms.

Results: {"PASS":1,"RED":0,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

Full receipt: `artifacts/results-1792763024666-87344.json`. Observer source: `artifacts/source-1792763024666-87344.json`.

PREREQUISITE-RED means an absent required table, row or version blocked later assertions. PARKED means a named contract or review is missing. Neither is PASS. Observer controls run before the target; no private credential is in the receipt.

| Item | Selected | Finished | Result |
|---|---:|---:|---|
| N1 | 0 | 0 | NOT RUN |
| N2 | 0 | 0 | NOT RUN |
| N3 | 0 | 0 | NOT RUN |
| N4 | 0 | 0 | NOT RUN |
| N5 | 0 | 0 | NOT RUN |
| B1 | 0 | 0 | NOT RUN |
| B2 | 0 | 0 | NOT RUN |
| B3 | 0 | 0 | NOT RUN |
| B4 | 0 | 0 | NOT RUN |
| B5 | 0 | 0 | NOT RUN |
| B6 | 0 | 0 | NOT RUN |
| B7 | 0 | 0 | NOT RUN |
| B8 | 0 | 0 | NOT RUN |
| B9 | 0 | 0 | NOT RUN |
| T1 | 0 | 0 | NOT RUN |
| T2 | 0 | 0 | NOT RUN |
| T3 | 0 | 0 | NOT RUN |
| R1 | 1 | 1 | PASS |
| R2 | 0 | 0 | NOT RUN |
| R3 | 0 | 0 | NOT RUN |
| R4 | 0 | 0 | NOT RUN |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R1 | existing pele-export gate | PASS | ; node node_modules/vitest/vitest.mjs run --config vitest.gate.config.ts server/export/peleExport.gate.ts --maxWorkers 2 --reporter=default --reporter=json --reporter=./e2e/content-store/suite-reporter.ts --outputFile=<repository>/e2e/content-store/artifacts/Pele-results-87344.json: exit=0, signal=null; log=e2e/content-store/artifacts/R1-pele-export-87344.txt; Pele result={"passed":7,"failed":0,"skipped":0,"todo":0,"total":7,"failures":[]}; runtime receipt=e2e/content-store/artifacts/Pele-runtime-87344.json |
