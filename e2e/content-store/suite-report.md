# Content store gate run

Source: `03865f12a999604421226244ce662431cb9bf574`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T18:35:04.606Z. Elapsed: 1175742 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only R2`.

Frozen failure list SHA-256: `766c349574a1ba11779f5c964425348798d77af52d611243c7b36b3d6afd671e`.

Results: {"PASS":0,"RED":1,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| R2 | FAIL | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R2 | full suite has only the two allowed baseline failures | RED | AssertionError [ERR_ASSERTION]: unexpected full-suite assertion failures + actual - expected  + [ +   { +     file: '<repository>/server/export/shareLinks.test.ts', +     messages: [ +       "AssertionError: expected undefined to match object { kind: 'asset', …(2) }\n" + +         '    at Proxy.<anonymous> (file://<workspace>/node_modules/@vitest/expect/dist/index.js:1283:10)\n' + +         '    at Proxy.<anonymous> (file://<workspace>/node_modules/@vitest/expect/dist/index.js:1156:15)\n' + +         '    at Proxy.methodWrapper (file://<workspace>/node_modules/chai/index.js:1700:25)\n' + +         '    at <repository>/server/export/shareLinks.test.ts:83:19\n' + +         '    at processTicksAndRejections (node:internal/process/task_queues:103:5)\n' + +         '    at file://<workspace>/node_modules/@vitest/runner/dist/chunk-artifact.js:1903:20' +     ], +     name: 'share links route (real PG, fastify inject) returns the by-name image as an asset with the resolved path, and the file is then readable with the token' +   }, +   { +     file: '<repository>/server/export/shareLinks.test.ts', +     messages: [ +       "AssertionError: expected [] to deeply equal [ 'diagram.png' ]\n" + +         '    at <repository>/server/export/shareLinks.test.ts:92:42\n' + +         '    at processTicksAndRejections (node:internal/process/task_queues:103:5)\n' + +         '    at file://<workspace>/node_modules/@vitest/runner/dist/chunk-artifact.js:1903:20' +     ], +     name: 'share links route (real PG, fastify inject) drops what is no |

Full evidence: `artifacts/suite-results.json`. The regression service startup log is `artifacts/R2-server.txt`. All fixture content is synthetic.

The source SHA names the product under test. Uncommitted gate files are the independent observer. See GATE-REPORT.md for baseline self-check limits and parked contract decisions.
