# Content gate hand-off

Follow-up 2 applies the operator's greenfield decision at `36de03f`.
I1 and I2 are removed. The draft Git import harness is deleted. Code commit:
`cea8988`. The whole I3 scenario is unchanged. No product file was edited,
and nothing was pushed. No delegation ran.

The catalogue has 34 active items in 81 content and 10 regression scenarios.
I1 and I2's original frozen rows are superseded by the removal amendment.
The runner excludes them from its active-item check and reports their scope.

```sh
npm run gate:content-store
npm run gate:content-store -- --only I
npm run gate:content-store -- --regressions
```

Only `--only I` ran in this follow-up. It selected I3 alone and returned 1:
one RED and zero harness errors. The new space had `.git`; legacy routes
still answered. The real valid-SHA control succeeded on the archived server
before the target requests ran. Read [the run report](report.md) and
[the author report](GATE-REPORT.md) for evidence and limits.

The archived producer remains for I3's valid-SHA control and B2's existing
canvas relink fixture. The I1-only source map and per-kind seeding are gone.
B2 did not run. Full content, regression, browser and built-container
validation did not run. The fixed invocation budget remains 20 minutes.

Root and gate `tsrs` checks passed. No `tsc` or `tsgo` ran. The model was
`gpt-6.1-sol`, effort `high`. No package was installed. The temporary
dependency link is removed, and its target is preserved. Future execution
needs dependencies in this checkout.

Private containers, volume, runner, servers, data and producer archive are
removed. Required ignored receipts remain under `artifacts/`. The unmerged
branch `feat/content-gates` is retained. The worktree cleanup receipt records
why `wt done` retained this checkout.

[Follow-up 1](FOLLOWUP-1-GATE-REPORT.md) and
[its ledger](followup-1-report.md) retain earlier evidence. Their I1/I2
claims describe the old contract. R4's implementation binding and the
coordinator's product assertion-strength review remain outside this task.
