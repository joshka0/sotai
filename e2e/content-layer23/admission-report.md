# Content layers 2 and 3 gate run

Source: `a06d46f31478778cf25754c383da7f6ddc030fe9`. Product checkpoint: `486e15c81cf775ba068459da6ef1b701fff42ec1`. Product diff: 0 bytes.

Reproduce: `npm run gate:content-layer23 -- --only T3,N5`.

Started: 2026-10-23T12:52:22.654Z. Elapsed: 17995 ms. Fixed budget: 1,200,000 ms.

Results: {"PASS":2,"RED":0,"PREREQUISITE-RED":0,"PARKED":1,"HARNESS_ERROR":0,"BUDGET":0}.

Full receipt: `artifacts/results-1792759942654-26461.json`. Observer source: `artifacts/source-1792759942654-26461.json`.

PREREQUISITE-RED means an absent required table, row or version blocked later assertions. PARKED means a named contract or review is missing. Neither is PASS. Observer controls run before the target; no private credential is in the receipt.

| Item | Selected | Finished | Result |
|---|---:|---:|---|
| N1 | 0 | 0 | NOT RUN |
| N2 | 0 | 0 | NOT RUN |
| N3 | 0 | 0 | NOT RUN |
| N4 | 0 | 0 | NOT RUN |
| N5 | 1 | 1 | PASS |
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
| T3 | 2 | 2 | PASS, PARKED |
| R1 | 0 | 0 | NOT RUN |
| R2 | 0 | 0 | NOT RUN |
| R3 | 0 | 0 | NOT RUN |
| R4 | 0 | 0 | NOT RUN |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| T3 | startup serves no HTTP while its migration table is locked | PASS | ; Startup waited for a real Postgres migration-table lock; all migration files are recorded before health succeeds |
| T3 | startup work independent of page count needs a bounded oracle | PARKED | Error: T3 gives no workload sizes, work metric or tolerance and includes unavoidable authorization replay. Proposed: prohibit page-content scans and per-page repair during startup; exclude authorization state load, or define bounds for 0/1000/5000 pages. |
| N5 | the target starts no Git process during the whole content invocation | PASS | ; Target Git launches=0; sample=[]; positive observer control is retained |
