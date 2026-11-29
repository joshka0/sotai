# Content layers 2 and 3 gate run

Source: `aecc8c8853c125cbc23709888849257c08062237`. Product checkpoint: `486e15c81cf775ba068459da6ef1b701fff42ec1`. Product diff: 0 bytes.

Reproduce: `npm run gate:content-layer23 -- '--regressions' '--only' 'R2'`.

Started: 2026-10-23T13:58:30.956Z. Elapsed: 1201645 ms. Fixed budget: 1,200,000 ms.

Results: {"PASS":0,"RED":0,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":1}.

Full receipt: `artifacts/results-1792763910956-31875.json`. Observer source: `artifacts/source-1792763910956-31875.json`.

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
| R1 | 0 | 0 | NOT RUN |
| R2 | 1 | 1 | BUDGET |
| R3 | 0 | 0 | NOT RUN |
| R4 | 0 | 0 | NOT RUN |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R2 | the full suite has zero assertion or runtime failures | BUDGET | 20-minute invocation budget exhausted |
