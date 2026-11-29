# Instance theme gate run

Source: `ea157feddd28215bbc7c5aa89d07fd141b318ddb`. Test baseline: `8f2ae7490e49935f7ba22907febf6c4f6e5bd1e1`.

Reproduce: `npm run gate:theme -- --regressions --only=R2`.

Started: 2026-10-26T13:22:22.989Z. Elapsed: 898936 ms. Budget: 3600000 ms.

Results: {"PASS":1,"RED":0,"PREREQUISITE-RED":0,"HARNESS_ERROR":0,"BUDGET":0}. Cleanup complete: true.

Receipt: `artifacts/1793020942988-59716/results.json`. The directory also has gate sources, logs, computed colours, fixture hashes and screenshots.

| Item | Selected | Finished | Result |
|---|---:|---:|---|
| T1 | 0 | 0 | NOT RUN |
| T2 | 0 | 0 | NOT RUN |
| T3 | 0 | 0 | NOT RUN |
| T4 | 0 | 0 | NOT RUN |
| T5 | 0 | 0 | NOT RUN |
| V1 | 0 | 0 | NOT RUN |
| V2 | 0 | 0 | NOT RUN |
| V3 | 0 | 0 | NOT RUN |
| C1 | 0 | 0 | NOT RUN |
| C2 | 0 | 0 | NOT RUN |
| R1 | 0 | 0 | NOT RUN |
| R2 | 1 | 1 | PASS |
| R3 | 0 | 0 | NOT RUN |
| R4 | 0 | 0 | NOT RUN |
| R5 | 0 | 0 | NOT RUN |

| Item | Scenario | Result | Evidence and failure |
|---|---|---|---|
| R2 | full npm test suite has no assertion or runtime errors | PASS | ; R2-tests: exit=0, signal=null; log=e2e/theme/artifacts/1793020942988-59716/R2-tests.txt; {"passed":5300,"failed":0,"skipped":2,"todo":0,"total":5302,"failures":[]} |
