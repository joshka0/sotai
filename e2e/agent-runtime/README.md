# Agent runtime acceptance gate

This gate drives the real Sotai server, PostgreSQL, Redis and `/mcp`.
It calls a local scripted agent service. It uses no model or Microsoft endpoint.
Read [the contract](CONTRACT.md) and [the row map](COVERAGE.md) before implementation.

Use the repository's Node version and Docker Compose. Install the locked dependencies
with `npm ci` through Socket Firewall. The gate refuses an existing `.env` or `data/`.

```sh
node_modules/.bin/tsrs -p e2e/agent-runtime/tsconfig.json --noEmit
BEDROCK_GATE_PORT_OFFSET=12000 node_modules/.bin/tsx e2e/agent-runtime/run.ts
```

The offset gives the app port 17320, PostgreSQL 17820, Redis 18720 and fake agent 20322.
The inherited stack also reserves 20320 and 20321. All listeners use loopback.
Use `--only G01,R02,A07` to select rows or case groups.
Every case writes HTTP and service receipts below `artifacts/<run>/`.
Grants are saved as hashes. Receipts contain invented content only.

`PASS` means the selected assertions passed. `RED` means product behavior failed,
including the absent `agent` selection. `HARNESS_ERROR` means a fixture or setup
failed. A missing active-grant control is RED, never proof that a bad grant was
correctly refused. Exit 0 requires every selected check and fixture to pass.

The fake records the outbound grant and body. It does not validate either.
It opens a real MCP client with the received bearer, records discovery and calls,
and emits scripted NDJSON. It can call forbidden tools, split UTF-8 bytes, stall,
drop a connection, return 5xx, send malformed events and send data after completion.
A separate self-check proves those fixture operations through a local MCP server.

The stack uses explicit invented credentials and an empty home. Its preload blocks
external TCP connections and child processes. It records legacy SDK imports.
Only the local compiler process and its IPC pipe are allowed.

The runner removes its server, Compose project and disposable data after each invocation.
`cleanupDone` and `dataAbsent` record the cleanup. A 30-minute deadline and signal
handlers also run cleanup. Preserve receipts until the coordinator reads them.

## Tool contract capture

`tool-contract.json` contains names and input schemas captured before product changes.
The existing Cursor SDK fixture receives them from the real assistant adapter.
Sotai context, tool discovery, filtering and MCP stay real. No Cursor service is called.
The capture includes Ask, Agent and public Ask, and records the source revision.
The normal gate compares grant discovery with that frozen artifact.

The following command recreates the artifact on the old source only. It requires
Cursor selection and key routes, so it is not a command for the replacement runtime.

```sh
BEDROCK_GATE_PORT_OFFSET=12000 node_modules/.bin/tsx e2e/agent-runtime/run.ts --capture-tools
```

Do not regenerate the artifact from the new implementation to make a failure pass.
A tool contract change requires an explicit contract update.
