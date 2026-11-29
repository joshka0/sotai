# Content layers 2 and 3 gate run

Source: `b683221997cb2fdc1c13500b4fa94e43be8a134b`. Product checkpoint: `6c440d700aaba6f3035d4441ac2e29da3174f67d`. Product diff: 0 bytes.

Reproduce: `npm run gate:content-layer23 -- '--regressions' '--only' 'R2'`.

Started: 2026-10-23T15:51:38.606Z. Elapsed: 1163375 ms. Fixed budget: 3600000 ms.

Results: {"PASS":0,"RED":1,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

Full receipt: `artifacts/results-1792770698606-55269.json`. Observer source: `artifacts/source-1792770698606-55269.json`.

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
| R3 | 0 | 0 | NOT RUN |
| R4 | 0 | 0 | NOT RUN |
| N4 | 0 | 0 | NOT RUN |
| B9 | 0 | 0 | NOT RUN |
| T3 | 0 | 0 | NOT RUN |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R2 | the full suite has zero assertion or runtime failures | RED | AssertionError [ERR_ASSERTION]: unexpected full-suite assertion failures + actual - expected  + [ +   { +     file: '<repository>/server/collabTables.test.ts', +     messages: [ +       "AssertionError: expected '---\\nfolio: table\\nversion: 1\\nid: 01…' to be '---\\nfolio: table\\nversion: 1\\nid: 01…' // Object.is equality\n" + +         '    at <repository>/server/collabTables.test.ts:657:50\n' + +         '    at file://<workspace>/node_modules/@vitest/runner/dist/chunk-artifact.js:1903:20' +     ], +     name: 'table bindState / persistDoc (real PG + real files) SEATBELT (d): an unconfirmed-seeded doc with fewer rows than the file is refused' +   }, +   { +     file: '<repository>/server/gitTree.test.ts', +     messages: [ +       'GitError: git ls-tree -d --name-only main: failed: fatal: Unable to read current working directory: No such file or directory\n' + +         '    at execGitTree (<repository>/server/gitTree.ts:75:11)\n' + +         '    at listRepoTreeDirs (<repository>/server/gitTree.ts:209:24)\n' + +         '    at <repository>/server/gitTree.test.ts:206:7\n' + +         '    at file://<workspace>/node_modules/@vitest/runner/dist/chunk-artifact.js:1903:20' +     ], +     name: 'gitTree.ts (round 19 point 6-api, real local bare repo, no network) TTL: a cache entry auto-expires and its temp clone directory is actually removed from disk' +   }, +   { +     file: '<repository>/server/tagLifecycle.test.ts', +     messages: [ +       'AssertionError: expected [ Array(1) ] to deeply equal []\n' + +         '    at <repository>/server/tagLifecycle.test.ts:261:22\n' + +         '    at file://<workspace>/node_modules/@vitest/runner/dist/chunk-artifact.js:302:11\n' + +         '    at file://<workspace>/node_modules/@vitest/runner/dist/chunk-artifact.js:1903:26\n' + +         '    at file://<workspace>/node_modules/@vitest/runner/dist/chunk-artifact.js:2326:20\n' + +         '    at new Promise (<anonymous>)\n' + +         '    at runWithCancel (file://<workspace>/node_modules/@vitest/runner/dist/chunk-artifact.js:2323:10)\n' + +         '    at file://<workspace>/node_modules/@vitest/runner/dist/chunk-artifact.js:2305:20\n' + +         '    at new Promise (<anonymous>)\n' + +         '    at runWithTimeout (file://<workspace>/node_modules/@vitest/runner/dist/chunk-artifact.js:2272:10)\n' + +         '    at file://<workspace>/node_modules/@vitest/runner/dist/chunk-artifact.js:2956:64' +     ], +     name: "tags of every page kind survive the page lifecycle, 'plain space' (real PG + git) reports the kind x step table" +   } + ] - [] ; node node_modules/vitest/vitest.mjs run --maxWorkers 2 --reporter=default --reporter=json --reporter=./e2e/content-store/suite-reporter.ts --outputFile=<repository>/e2e/content-layer23/artifacts/suite-55269.json: exit=1, signal=null; log=e2e/content-store/artifacts/layer23-suite-55269.txt; Suite JSON=e2e/content-layer23/artifacts/suite-55269.json; runtime receipt=e2e/content-store/artifacts/layer23-suite-runtime-55269.json |
