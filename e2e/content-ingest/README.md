# Run the content ingest gate

Use Node 24 or later, Docker Compose, and the pinned Playwright Chromium.
Install the lockfile through Socket Firewall:

```sh
sfw npm ci --no-audit --no-fund
npm run gate:content-ingest
```

The default run builds the repository Dockerfile. It starts a private Postgres,
Redis and app stack. Only the app listens on loopback port 5337. An occupied port
stops setup. The gate never reads `.env` or uses the deployed instance.

To reuse an image built from the exact tested product source:

```sh
npm run gate:content-ingest -- --image sotai:content-ingest-gate-9bba5bb
```

Select an exact test id or a design failure id. A failure id selects all of its
variants. `--list` prints the selected inventory without starting services.

```sh
npm run gate:content-ingest -- --only E01,I05
npm run gate:content-ingest -- --list
```

Each run saves `artifacts/<timestamp>-<pid>/results.json` and browser traces.
Read totals from that receipt. `GATE-REPORT.md` records the calibrated main-code
baseline. The small checked-in `baseline-results.json` preserves that receipt.
Large traces stay in ignored run evidence.

The gate removes its containers, network and data volume in `finally`.
The caller removes a newly built image and installed `node_modules` after saving
the receipts. The gate reuses dependencies and build caches between selections.
Keep browser evidence until the coordinator has read the result.

Read [CONTRACT.md](CONTRACT.md) before implementing. Read
[FAILURE-LIST.md](FAILURE-LIST.md) for row coverage and limits.
