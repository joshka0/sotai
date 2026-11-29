# Content layers 2 and 3 gate run

Source: `9df70b371eca9d4b8b00f5c5e013b752c5dec95b`. Product checkpoint: `486e15c81cf775ba068459da6ef1b701fff42ec1`. Product diff: 0 bytes.

Reproduce: `npm run gate:content-layer23 -- --regressions --only R2,R3,R4`.

Started: 2026-10-23T13:21:30.615Z. Elapsed: 1130056 ms. Fixed budget: 1,200,000 ms.

Results: {"PASS":0,"RED":2,"PREREQUISITE-RED":0,"PARKED":1,"HARNESS_ERROR":0,"BUDGET":0}.

Full receipt: `artifacts/results-1792761690615-61609.json`. Observer source: `artifacts/source-1792761690615-61609.json`.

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
| R2 | 1 | 1 | RED |
| R3 | 1 | 1 | PARKED |
| R4 | 1 | 1 | RED |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R2 | the full suite has zero assertion or runtime failures | RED | AssertionError [ERR_ASSERTION]: suite did not write both result receipts; node node_modules/vitest/vitest.mjs run --maxWorkers 2 --reporter=default --reporter=json --reporter=./e2e/content-store/suite-reporter.ts --outputFile=<repository>/e2e/content-layer23/artifacts/suite-61609.json: exit=1, signal=null; log=e2e/content-store/artifacts/layer23-suite-61609.txt |
| R3 | product test changes require the independent reviewer | PARKED | Error: R3 is an independent assertion-strength review, not a grep verdict. The test diff is retained. The reviewer must approve each change against the removed-module exceptions.; Source, configuration and fixture diff from frozen product baseline 694e657: ["M\tpackage.json","M\tserver/assistant/toolAccess.test.ts","M\tserver/demoAdminFixture.ts","M\tserver/freeNameRename.test.ts","M\tserver/mcpTagsProperties/bases.ts","M\tserver/mcpTagsProperties/fixture.ts","M\tserver/mcpTagsProperties/renames.ts","M\tserver/properties.ts","M\tserver/propertiesNonDoc/sidecars.ts","M\tserver/propertiesNonDoc/tablesForms.ts","M\tserver/replaceFilePage.test.ts","M\tserver/spaceAppearance.test.ts","M\tserver/storage.test.ts","M\tserver/storage.ts","M\tserver/tags/rename.ts","M\tserver/tagsCases/cases1_0.ts","M\tserver/tagsCases/cases1_1.ts","M\tserver/tagsCases/fixture1.ts"] |
| R4 | all model checks pass and the implementer binds retained rules | RED | AssertionError [ERR_ASSERTION]: model or code binding check failed; pending bindings stay RED  2 !== 0 ; bash tla/page-write-order/check.sh: exit=2, signal=null; log=e2e/content-store/artifacts/layer23-model-61609.txt |
