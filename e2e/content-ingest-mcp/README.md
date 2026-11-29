# Run the MCP transfer gate

The gate uses Docker and Node 24 or later. It needs no host package
install. The Dockerfile builds the pinned dependencies through Socket
Firewall and emits the application with `tsrs`.

Build and run both asset backends:

```sh
npm run gate:content-ingest-mcp
```

Reuse a built image whose `sotai.source` label matches the product source:

```sh
npm run gate:content-ingest-mcp -- --image ingest-mcp-gate:baseline --source main
```

Select rows or one backend:

```sh
npm run gate:content-ingest-mcp -- --only MT09,MT19,MT29,MT61 --backend s3
```

List the selectable rows:

```sh
npm run gate:content-ingest-mcp -- --list
```

`--port` sets the first private loopback port. The local pair defaults to
5486/5487 and the S3 pair to 5488/5489. The runner refuses occupied ports.
`--out` selects the receipt folder. The default is a timestamped folder
under `artifacts/`. Any non-PASS result exits 1. Totals come from that
folder's `results.json`.

After each backend, the runner removes its Compose containers, volumes
and network and verifies their absence. The default build uses an
`ingest-mcp-gate` image tag. The runner removes that image only when it
created it. Reused images remain with their owner. No host data folder,
dependency tree, browser or worktree is created.

The [contract](CONTRACT.md#formal-evidence-contract) assigns nine rows an
additional formal condition. A separate author supplies
`tla/mcp-transfer/check.sh`, its model and its code bindings. Each row
keeps its reachable E2E assertions, then requires the checker to exit 0
and report an in-sync commit. Missing tools or a missing checker produce
PREREQUISITE-RED. A stale, failed or design-only formal check is RED.

To calibrate the bounded WAL fault and archive/report checks before the
transfer tools exist, reuse the built image:

```sh
node e2e/content-ingest-mcp/calibrate.mjs --source main --image ingest-mcp-gate:baseline
```

That calibration checks the fixtures against the real application and
Postgres. It does not claim that an MCP transfer passed. The WAL mount
holds at most 256 MiB in memory. A storage anchor keeps the bounded data
and WAL volumes live while Postgres restarts. The report source serves
invented public content on the private Compose network. The archive
reader needs Python 3 and installs no package.

Read the [baseline report](GATE-REPORT.md) before interpreting results.
