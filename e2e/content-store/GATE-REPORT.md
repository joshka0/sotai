# Content gate follow-up 2

The gate follows the greenfield decision in `36de03f`. The operator removed
disk-file import (I1) and Git import (I2) because there is no data to carry
over. This decision replaces the CLI answer in `f29aaf1`.

## Changes and scope

Code commit: `cea8988e7887f63c2ba40a44a5827a78bcd69a09`.

- Remove all six I1 scenarios and the parked I2 scenario.
- Delete the uncommitted Git import harness. No CLI scenario or remote
  fixture ran. Remove its draft runner and stack changes.
- Remove I1's per-kind source collection and import controls. Keep the
  archived producer for the real valid-SHA I3 control and the existing
  canvas B2 fixture.
- Exclude I1 and I2 from the active-item check. Their original rows remain
  in the frozen list, followed by the operator's removal amendment. Reports
  state that these items are out of scope, rather than PASS or PARKED.
- Keep the whole I3 scenario unchanged. It still checks `.git`, removed
  Git routes, invalid-SHA routes and both routes with a valid legacy SHA.

The catalogue has 91 scenarios: 81 content and 10 regression scenarios,
for 34 active items. `--only I` selects I3 alone. Both invocation modes
keep the fixed 20-minute cap.

The gate author changed only `e2e/content-store/`. Product files, migrations,
models, package files and the failure list are unchanged from `36de03f`.
Nothing was pushed. No delegation or package install ran. The model was
`gpt-6.1-sol`, effort `high`.

## Focused validation

Run on code commit `cea8988`, with zero product diff:

```sh
npm run gate:content-store -- --only I
```

The command returned 1. Its one selected scenario finished RED, with zero
HARNESS_ERROR, PREREQUISITE-RED, PARKED or BUDGET results. This proves the
focused harness ran. It does not judge the unfinished implementation.

The archived `03865f1` server first returned 2xx for a real Git commit.
The target then returned these observations:

| Check | Observed |
|---|---|
| New space `.git` | Present; first failed assertion |
| `POST /api/spaces/:space/sync` | 200 |
| `POST /api/spaces/:space/connect-git` | 400 |
| `POST /api/spaces/:space/git/reset-to-remote` | 400 |
| Invalid-SHA history GET and restore POST | Both 404 |
| Valid-SHA history GET and restore POST | Both 200 |

All route requests ran before the `.git` assertion. Their responses are
evidence; later route assertions did not run after that first failure.
No assertion was weakened, and no product fix was made.

[The run report](report.md) records the command, source, contract hash and
first failure. Full receipts remain in:

- `artifacts/greenfield-results.json`
- `artifacts/observer-57607.json`
- `artifacts/server-57607.txt`
- `artifacts/greenfield-cleanup.json`

`npm run typecheck` returned 0 using `tsrs`. The separate gate command,
`node_modules/.bin/tsrs -p e2e/content-store/tsconfig.json --noEmit`, also
returned 0 after the code change. No `tsc` or `tsgo` ran. Static comparison
confirmed that the I3 scenario is byte-identical to `36de03f`. The code
commit's secret scan found no findings. `git diff --check` passed.

## Limits and earlier evidence

Only I3 ran. The other 90 scenarios did not run in this follow-up. No full
content run, regression run, browser check or built-container check ran.
The existing B2 canvas fixture was retained but not executed. I1 and I2
are removed requirements; earlier results for them are historical evidence.

[The follow-up 1 report](FOLLOWUP-1-GATE-REPORT.md) and
[its ledger](followup-1-report.md) preserve the previous focused checks.
[The baseline report](BASELINE-GATE-REPORT.md) and
[baseline ledger](baseline-report.md) preserve the original self-check.
The earlier unmet W2/S1 named-failure checks remain unmet by this work.
R4's implementation binding and product assertion-strength review remain
outside this follow-up. Archived producer files outside its required paths
remain unread. No contract question remains parked for I1 or I2.

## Cleanup

The owned runner and both server PIDs exited. The private Compose project,
containers, volume, `data/` and archived producer folder are absent. The
temporary dependency link is removed; its target installation is preserved.
No I2 remote or clone was created. Other agents' containers were left alone.

Required run evidence remains under `e2e/content-store/artifacts/`. The
unmerged branch `feat/content-gates` and its assigned checkout remain for
that evidence. The worktree cleanup receipt records the retention reason.
