# Content layers 2 and 3 gate run

Source: `b2a80fc70f173b40c2a6b0f8eb5305db65d118ac`. Product checkpoint: `5ab64216f5722573416600dc27efb9c75c9e5aa4`. Product diff: 0 bytes.

Reproduce: `npm run gate:content-layer23 -- '--only' 'N4,B9'`.

Started: 2026-10-23T15:16:11.832Z. Elapsed: 19805 ms. Fixed budget: 1200000 ms.

Results: {"PASS":0,"RED":3,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

Full receipt: `artifacts/results-1792768571832-30900.json`. Observer source: `artifacts/source-1792768571832-30900.json`.

PREREQUISITE-RED means an absent required table, row or version blocked later assertions. PARKED means a named contract or review is missing. Neither is PASS. Observer controls run before the target; no private credential is in the receipt.

| Item | Selected | Finished | Result |
|---|---:|---:|---|
| N1 | 0 | 0 | NOT RUN |
| N2 | 0 | 0 | NOT RUN |
| N3 | 0 | 0 | NOT RUN |
| N4 | 1 | 1 | RED |
| N5 | 0 | 0 | NOT RUN |
| B1 | 0 | 0 | NOT RUN |
| B2 | 0 | 0 | NOT RUN |
| B3 | 0 | 0 | NOT RUN |
| B4 | 0 | 0 | NOT RUN |
| B5 | 0 | 0 | NOT RUN |
| B6 | 0 | 0 | NOT RUN |
| B7 | 0 | 0 | NOT RUN |
| B8 | 0 | 0 | NOT RUN |
| B9 | 2 | 2 | RED |
| T1 | 0 | 0 | NOT RUN |
| T2 | 0 | 0 | NOT RUN |
| T3 | 0 | 0 | NOT RUN |
| R1 | 0 | 0 | NOT RUN |
| R2 | 0 | 0 | NOT RUN |
| R3 | 0 | 0 | NOT RUN |
| R4 | 0 | 0 | NOT RUN |
| N4 | 1 | 1 | RED |
| B9 | 2 | 2 | RED |
| T3 | 0 | 0 | NOT RUN |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| B9 | file: move, rename, duplicate, copy, trash and restore preserve blob bytes | RED | AssertionError [ERR_ASSERTION]: the s3 asset store has no blob for 16433926372973f195be228a38cd267cdf86a52e1bdeed6c7994f6f35cca3a55 |
| B9 | parent page: move, rename, trash and restore retain binary children and relative tree files | RED | AssertionError [ERR_ASSERTION]: parent lost its tree file  404 !== 200 ; Created doc 01M5MNBETAK32063AKB6XJWTF2 |
| N4 | removed Git, vault and light-footprint surfaces return 404 and space creation rejects their fields | RED | AssertionError [ERR_ASSERTION]: removed baseline routes still answer + actual - expected  + [ +   { +     request: 'POST /api/git/branches', +     status: 400 +   }, +   { +     request: 'GET /api/git/tree', +     status: 400 +   }, +   { +     request: 'GET /api/me/git-credentials', +     status: 200 +   }, +   { +     request: 'POST /api/me/git-credentials', +     status: 201 +   }, +   { +     request: 'DELETE /api/me/git-credentials/f18fb1d3-353d-4acd-bd01-8330414a0fbe', +     status: 200 +   }, +   { +     request: 'GET /api/spaces/content-gate-d5230b4a/git', +     status: 200 +   }, +   { +     request: 'PATCH /api/spaces/content-gate-d5230b4a/scan-settings', +     status: 200 +   }, +   { +     request: 'GET /api/pages/01M5MNBFA6A4WWQ3WFFZ0ZGTX6/canvas', +     status: 400 +   }, +   { +     request: 'GET /api/pages/01M5MNBFA6A4WWQ3WFFZ0ZGTX6/canvas/convert', +     status: 400 +   }, +   { +     request: 'POST /api/pages/01M5MNBFA6A4WWQ3WFFZ0ZGTX6/canvas/convert', +     status: 400 +   } + ] - [] ; Created doc 01M5MNBFA6A4WWQ3WFFZ0ZGTX6; POST /api/git/branches: 400; GET /api/git/repos?host=example.invalid: 404; GET /api/git/tree: 400; GET /api/me/git-credentials: 200; POST /api/me/git-credentials: 201; DELETE /api/me/git-credentials/f18fb1d3-353d-4acd-bd01-8330414a0fbe: 200; GET /api/spaces/content-gate-d5230b4a/git: 200; PATCH /api/spaces/content-gate-d5230b4a/scan-settings: 200; GET /api/pages/01M5MNBFA6A4WWQ3WFFZ0ZGTX6/canvas: 400; GET /api/pages/01M5MNBFA6A4WWQ3WFFZ0ZGTX6/canvas/convert: 400; POST /api/pages/01M5MNBFA6A4WWQ3WFFZ0ZGTX6/canvas/convert: 400; create {"lightFootprint":true}: 201; create {"rootPath":".obsidian"}: 201 |
