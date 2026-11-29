# Content layers 2 and 3 gate run

Source: `b2a80fc70f173b40c2a6b0f8eb5305db65d118ac`. Product checkpoint: `5ab64216f5722573416600dc27efb9c75c9e5aa4`. Product diff: 0 bytes.

Reproduce: `npm run gate:content-layer23 -- '--regressions' '--only' 'R2'`.

Started: 2026-10-23T15:18:11.572Z. Elapsed: 1368475 ms. Fixed budget: 3600000 ms.

Results: {"PASS":0,"RED":1,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

Full receipt: `artifacts/results-1792768691572-51005.json`. Observer source: `artifacts/source-1792768691572-51005.json`.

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
| R2 | the full suite has zero assertion or runtime failures | RED | AssertionError [ERR_ASSERTION]: unhandled runtime errors are not baseline failures + actual - expected  + [ +   { +     message: "Cannot read properties of undefined (reading 'escape')", +     stack: "TypeError: Cannot read properties of undefined (reading 'escape')\n" + +       '    at <repository>/web/src/forms/FormRenderer.tsx:105:99\n' + +       '    at invokeTheCallbackFunction (<workspace>/node_modules/jsdom/lib/generated/idl/Function.js:19:26)\n' + +       '    at runAnimationFrameCallbacks (<workspace>/node_modules/jsdom/lib/jsdom/browser/Window.js:635:13)\n' + +       '    at Timeout.<anonymous> (<workspace>/node_modules/jsdom/lib/jsdom/browser/Window.js:613:11)\n' + +       '    at listOnTimeout (node:internal/timers:605:17)\n' + +       '    at processTimers (node:internal/timers:541:7)' +   } + ] - [] ; node node_modules/vitest/vitest.mjs run --maxWorkers 2 --reporter=default --reporter=json --reporter=./e2e/content-store/suite-reporter.ts --outputFile=<repository>/e2e/content-layer23/artifacts/suite-51005.json: exit=1, signal=null; log=e2e/content-store/artifacts/layer23-suite-51005.txt; Suite JSON=e2e/content-layer23/artifacts/suite-51005.json; runtime receipt=e2e/content-store/artifacts/layer23-suite-runtime-51005.json |
