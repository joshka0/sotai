# Content layers 2 and 3 gate run

Source: `1f8280902291c3444c68265cb36dd9959f1bdf88`. Product checkpoint: `5ab64216f5722573416600dc27efb9c75c9e5aa4`. Product diff: 0 bytes.

Reproduce: `npm run gate:content-layer23 -- '--regressions' '--only' 'R1' '--match' 'offline-ids'`.

Started: 2026-10-23T15:07:51.338Z. Elapsed: 221916 ms. Fixed budget: 3600000 ms.

Results: {"PASS":0,"RED":1,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

Full receipt: `artifacts/results-1792768071338-62350.json`. Observer source: `artifacts/source-1792768071338-62350.json`.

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
| R1 | 1 | 1 | RED |
| R2 | 0 | 0 | NOT RUN |
| R3 | 0 | 0 | NOT RUN |
| R4 | 0 | 0 | NOT RUN |
| N4 | 0 | 0 | NOT RUN |
| B9 | 0 | 0 | NOT RUN |
| T3 | 0 | 0 | NOT RUN |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R1 | existing offline-ids gate | RED | AssertionError [ERR_ASSERTION]: offline-ids regression gate failed  1 !== 0 ; node --import tsx e2e/offline-ids/run.ts: exit=1, signal=null; log=e2e/content-store/artifacts/R1-offline-ids-62350.txt; Removed 2 remaining container resource(s) from owned Compose project folio-gates2-offline-62647-9cdfa66d; Removed 1 remaining network resource(s) from owned Compose project folio-gates2-offline-62647-9cdfa66d |
