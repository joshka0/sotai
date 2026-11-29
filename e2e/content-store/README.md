# Content store layer 1 gate

This gate owns the cases in [the frozen failure list](FAILURE-LIST.md).
It starts the real server, Postgres 17 and Redis 7. It uses HTTP, MCP and
Yjs WebSocket clients. It imports no server module.

Run from the worktree root:

```sh
npm run gate:content-store
npm run gate:content-store -- --only W2
npm run gate:content-store -- --only B
npm run gate:content-store -- --only B,W,D,V,S,F,I
npm run gate:content-store -- --regressions
npm run gate:content-store -- --regressions --only R1 --match pele-export
```

The default invocation runs B, W, D, V, S, F and I. `--regressions` runs R.
Each invocation has its own fixed 20-minute cap. Filters cannot mix the two
modes. An item filter runs all scenarios for that item. A letter runs one group.
You can select several items or groups with commas.
`--match` selects scenario names that contain its label.
Each run uses ports 4994, 5594 and 6494. The runner refuses occupied ports,
an existing `data/`, or an existing `.env`. It generates the database
password in memory. It removes its containers, volume and data directory
when the run ends. A named Docker volume keeps Postgres data across the
stop/start fault. A tmpfs would lose that data when the container stops.

[report.md](report.md) has the source revision, reproduction command,
frozen-list hash, result and first failure for every scenario.
`artifacts/results.json` keeps the full evidence. The report is written
after each scenario, so a failed run still has evidence.

The runner returns zero only when every selected scenario passes. Results
have these meanings:

| Result | Meaning |
|---|---|
| PASS | All assertions in this scenario passed. |
| RED | An assertion failed. Read its evidence before assigning a cause. |
| PREREQUISITE-RED | A layer 1 table, column, row or version was absent. The behavioral assertions after it did not run. |
| PARKED | The contract does not give an observable or unambiguous check. This is incomplete coverage. |
| HARNESS_ERROR | Setup, transport, parsing or another gate operation failed. This is not a product finding. |
| BUDGET | The fixed 20-minute budget expired, or a signal interrupted the run. |

Schema names are in `harness.ts` in `schema`; history routes are in `routes`.
They follow the 2026-10-22 coordinator amendment. `page_content.ydoc` holds
the snapshot beside body and revision. [GATE-REPORT.md](GATE-REPORT.md) records
focused harness checks, remaining decisions and the old baseline evidence. A missing prerequisite never
counts as proof that the gate detects the behavior behind that prerequisite.

The `--regressions` invocation runs the existing regression gates and full test suite.
Those commands use their own runners and reports. It runs them in sequence.
The content fixture is closed before a regression runner owns `data/`.
Vitest runs use at most two workers. No threshold override is supplied.

Check the gate types with `node_modules/.bin/tsrs -p
e2e/content-store/tsconfig.json --noEmit`. The repository typecheck does not
include `e2e/`, so this check is separate from `npm run typecheck`.

Keep the reports when you clean the checkout. Remove only the scratch data
and logs that your run created. Never stop another gate to free these ports.

When I3 or the canvas B2 scenario is selected, an archived `03865f1`
server creates neutral legacy files first. Its real Git commit supplies a
valid SHA and a successful legacy history read for I3. The target then starts
on those private services and files. The fixture archive is removed after
the old server stops. The canvas relink fixture has its own space, so B2
keeps its own rename target. I1 and I2 have no scenarios: the 2026-10-23
amendment removes both imports because the app is greenfield. `--only I`
runs I3 alone. The catalogue covers 34 active items in 81 content scenarios
and 10 regression scenarios.
