# Content layers 2 and 3 gate run

Source: `b2a80fc70f173b40c2a6b0f8eb5305db65d118ac`. Product checkpoint: `5ab64216f5722573416600dc27efb9c75c9e5aa4`. Product diff: 0 bytes.

Reproduce: `npm run gate:content-layer23 -- '--only' 'N4,B9'`.

Started: 2026-10-23T15:14:24.236Z. Elapsed: 1736 ms. Fixed budget: 1200000 ms.

Results: {"PASS":0,"RED":0,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":3,"BUDGET":0}.

Full receipt: `artifacts/results-1792768464236-14954.json`. Observer source: `artifacts/source-1792768464236-14954.json`.

PREREQUISITE-RED means an absent required table, row or version blocked later assertions. PARKED means a named contract or review is missing. Neither is PASS. Observer controls run before the target; no private credential is in the receipt.

| Item | Selected | Finished | Result |
|---|---:|---:|---|
| N1 | 0 | 0 | NOT RUN |
| N2 | 0 | 0 | NOT RUN |
| N3 | 0 | 0 | NOT RUN |
| N4 | 1 | 1 | HARNESS_ERROR |
| N5 | 0 | 0 | NOT RUN |
| B1 | 0 | 0 | NOT RUN |
| B2 | 0 | 0 | NOT RUN |
| B3 | 0 | 0 | NOT RUN |
| B4 | 0 | 0 | NOT RUN |
| B5 | 0 | 0 | NOT RUN |
| B6 | 0 | 0 | NOT RUN |
| B7 | 0 | 0 | NOT RUN |
| B8 | 0 | 0 | NOT RUN |
| B9 | 2 | 2 | HARNESS_ERROR |
| T1 | 0 | 0 | NOT RUN |
| T2 | 0 | 0 | NOT RUN |
| T3 | 0 | 0 | NOT RUN |
| R1 | 0 | 0 | NOT RUN |
| R2 | 0 | 0 | NOT RUN |
| R3 | 0 | 0 | NOT RUN |
| R4 | 0 | 0 | NOT RUN |
| N4 | 1 | 1 | HARNESS_ERROR |
| B9 | 2 | 2 | HARNESS_ERROR |
| T3 | 0 | 0 | NOT RUN |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| B9 | file: move, rename, duplicate, copy, trash and restore preserve blob bytes | HARNESS_ERROR | setup: AssertionError [ERR_ASSERTION]: data/ already exists; the gate needs a clean worktree |
| B9 | parent page: move, rename, trash and restore retain binary children and relative tree files | HARNESS_ERROR | setup: AssertionError [ERR_ASSERTION]: data/ already exists; the gate needs a clean worktree |
| N4 | removed Git, vault and light-footprint surfaces return 404 and space creation rejects their fields | HARNESS_ERROR | setup: AssertionError [ERR_ASSERTION]: data/ already exists; the gate needs a clean worktree |
