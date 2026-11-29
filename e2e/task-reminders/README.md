# Run the task reminder acceptance gate

Read [the contract and assumptions](CONTRACT.md) before you implement reminders.
The gate uses the real Sotai server, PostgreSQL, Redis and MCP. A loopback
service records reminder events. No model or Microsoft endpoint is used.

If this worktree has no dependencies, install the locked dependencies through
Socket Firewall (`sfw npm ci`). You can also reuse a matching installed tree
with a temporary root `node_modules` symlink. The baseline reused the sibling
`feat-agent-runtime` dependency tree. It installed no package. Do not remove a
dependency tree you do not own.

From the repository root, run:

```sh
TASK_GATE_PORT_OFFSET=17000 node ./node_modules/tsx/dist/cli.mjs e2e/task-reminders/run.ts
```

To run selected failure rows or named sub-checks, append `--only=O02,W02,W08`.
To check the gate's types, run:

```sh
node_modules/.bin/tsrs -p e2e/task-reminders/tsconfig.json --noEmit
```

Each run writes `artifacts/<timestamp>-<pid>/results.json`, `REPORT.md`, fixture
controls, per-check service receipts and redacted server logs. A RED run exits
1. A green run exits 0. `HARNESS_ERROR` never counts as a product RED.

The runner removes its server children, Compose containers, volumes, network
and root `data/` fixtures. The receipt records cleanup and source input hashes.
Keep the requested evidence. Remove temporary dependency symlinks after the run.
