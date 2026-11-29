# Content layers 2 and 3 gate run

Source: `a06d46f31478778cf25754c383da7f6ddc030fe9`. Product checkpoint: `486e15c81cf775ba068459da6ef1b701fff42ec1`. Product diff: 0 bytes.

Reproduce: `npm run gate:content-layer23 -- --regressions`.

Started: 2026-10-23T12:56:41.004Z. Elapsed: 1208284 ms. Fixed budget: 1,200,000 ms.

Results: {"PASS":4,"RED":1,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":5}.

Full receipt: `artifacts/results-1792760201004-23463.json`. Observer source: `artifacts/source-1792760201004-23463.json`.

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
| R1 | 7 | 7 | PASS, RED, BUDGET |
| R2 | 1 | 1 | BUDGET |
| R3 | 1 | 1 | BUDGET |
| R4 | 1 | 1 | BUDGET |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R1 | existing authz gate | PASS | ; node --import tsx e2e/authz/gate.ts: exit=0, signal=null; log=e2e/content-store/artifacts/R1-authz-23463.txt |
| R1 | existing authz-http gate | PASS | ; node --import tsx e2e/authz-http/gate.ts: exit=0, signal=null; log=e2e/content-store/artifacts/R1-authz-http-23463.txt |
| R1 | existing authz-sockets gate | PASS | ; node --import tsx e2e/authz-sockets/run.ts --maxWorkers 2: exit=0, signal=null; log=e2e/content-store/artifacts/R1-authz-sockets-23463.txt |
| R1 | existing authz-scale gate | PASS | ; node --import tsx e2e/authz-scale/run.ts: exit=0, signal=null; log=e2e/content-store/artifacts/R1-authz-scale-23463.txt |
| R1 | existing offline-ids gate | RED | AssertionError [ERR_ASSERTION]: offline-ids regression gate failed  1 !== 0 ; node --import tsx e2e/offline-ids/run.ts: exit=1, signal=null; log=e2e/content-store/artifacts/R1-offline-ids-23463.txt |
| R1 | existing auth gate | BUDGET | 20-minute invocation budget exhausted |
| R1 | existing pele-export gate | BUDGET | 20-minute invocation budget exhausted |
| R2 | the full suite has zero assertion or runtime failures | BUDGET | 20-minute invocation budget exhausted |
| R3 | product test changes require the independent reviewer | BUDGET | 20-minute invocation budget exhausted |
| R4 | all model checks pass and the implementer binds retained rules | BUDGET | 20-minute invocation budget exhausted |
