# User removal gate run

Source: `6d910e6268492e5859c2f9b05356bf494addd48b`. Baseline: `7b06925b474d5333a6190ba0414b57469ec413ae`.
Command: `npm run gate:user-removal -- --regressions`.
Started: 2026-10-26T12:41:55.899Z. Elapsed: 2878673 ms. Budget: 3600000 ms.
Results: {"PASS":6,"RED":0,"PREREQUISITE-RED":0,"HARNESS_ERROR":0,"BUDGET":0}. Cleanup complete: true.
Receipt: `artifacts/1793018515899-81233/results.json`.

| Item | Selected | Finished | Result |
|---|---:|---:|---|
| U1 | 0 | 0 | NOT RUN |
| U2 | 0 | 0 | NOT RUN |
| U3 | 0 | 0 | NOT RUN |
| U4 | 0 | 0 | NOT RUN |
| U5 | 0 | 0 | NOT RUN |
| U6 | 0 | 0 | NOT RUN |
| A1 | 0 | 0 | NOT RUN |
| A2 | 0 | 0 | NOT RUN |
| A3 | 0 | 0 | NOT RUN |
| A4 | 0 | 0 | NOT RUN |
| A5 | 0 | 0 | NOT RUN |
| A6 | 0 | 0 | NOT RUN |
| R1 | 4 | 4 | PASS |
| R2 | 1 | 1 | PASS |
| R3 | 1 | 1 | PASS |

| Item | Scenario | Result | Evidence and failure |
|---|---|---|---|
| R1 | content-layer23 existing content/sign-in gate | PASS | ; R1-content-layer23: exit=0, signal=null; log=e2e/user-removal/artifacts/1793018515899-81233/R1-content-layer23.txt |
| R1 | authz-http existing content/sign-in gate | PASS | ; R1-authz-http: exit=0, signal=null; log=e2e/user-removal/artifacts/1793018515899-81233/R1-authz-http.txt |
| R1 | offline-ids existing content/sign-in gate | PASS | ; R1-offline-ids: exit=0, signal=null; log=e2e/user-removal/artifacts/1793018515899-81233/R1-offline-ids.txt |
| R1 | auth existing content/sign-in gate | PASS | ; R1-auth: exit=0, signal=null; log=e2e/user-removal/artifacts/1793018515899-81233/R1-auth.txt |
| R2 | full npm test suite has no assertion or runtime errors | PASS | ; R2-tests: exit=0, signal=null; log=e2e/user-removal/artifacts/1793018515899-81233/R2-tests.txt; {"passed":5251,"failed":0,"skipped":2,"todo":0,"total":5253,"failures":[]} |
| R3 | retained test strength and timeouts unchanged | PASS | ; R3-review.json |
