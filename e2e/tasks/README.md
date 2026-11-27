# Tasks gate

Run `npm run gate:tasks` for T01 to T28 and TB01 to TB18 of [the failure list](FAILURES.md), the contract of
[ADR 0018](../../docs/adr/0018-tasks-as-pages.md) and its Amendment 1.
Use `-- --only=T07,T17` to select items.

The gate starts PostgreSQL 17 and Redis 7 in a private Compose project, builds the web
app once for the browser items, starts the repository server, and removes all of it at
exit. It uses the HTTP API, the MCP endpoint (`/mcp`, with a personal access token) and
headless Chromium with real mouse and keyboard input: board drags, the properties panel,
base cell edits and the `/task` dialog. It reads the stack's own Postgres only to see
the stored text of a page (its front matter, the `.base` file) and the rows of
`notifications`.

Each run writes `out/<run>/results.json`, `out/<run>/report.md`, `server.txt` and
screenshots. `out/report.md` is the latest report. `out/` is ignored by Git.

Ports 5360, 5860 and 6760 must be free. The gate refuses an existing `.env` or `web/dist`.
It keeps an existing `data/` and removes `data/` only when it created it.

Results: `PASS`, `RED` (an assertion or a timeout of the product), `HARNESS_ERROR`
(the gate itself broke) and `BUDGET`.
