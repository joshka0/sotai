# Onboarding gate run

Source: `b9f84558d9946ea1b0907dab9d336329b9bd59c6` (3 uncommitted files). Test baseline: `7bdfd40`.

Reproduce: `npm run gate:onboarding -- --regressions --only=R4`.

Started: 2026-10-26T15:44:34.927Z. Elapsed: 14747 ms. Budget: 3600000 ms.

Results: {"PASS":2,"RED":0,"PREREQUISITE-RED":0,"HARNESS_ERROR":0,"BUDGET":0}. Cleanup complete: true.

Load average samples: start 105.6/99.2/100.4; end 103.1/99.1/100.3.

Receipt: `artifacts/1793029474926-37919/results.json`. The folder also has gate sources, server logs, HTTP receipts, axe and layout results and screenshots.

| Item | Selected | Finished | Result |
|---|---:|---:|---|
| R1 | 0 | 0 | NOT RUN |
| R2 | 0 | 0 | NOT RUN |
| R3 | 0 | 0 | NOT RUN |
| R4 | 2 | 2 | PASS |

| Item | Scenario | Result | Evidence and failure |
|---|---|---|---|
| R4 | Docker image builds | PASS | ; R4-build: exit=0, signal=null; log=e2e/onboarding/artifacts/1793029474926-37919/R4-build.txt |
| R4 | image passes deploy smoke | PASS | ; R4-smoke: exit=0, signal=null; log=e2e/onboarding/artifacts/1793029474926-37919/R4-smoke.txt |
