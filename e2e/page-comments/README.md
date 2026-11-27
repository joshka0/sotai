# Page comments gate

Run `npm run gate:page-comments` for F01 to F51 of [the failure list](FAILURES.md).
Use `-- --only=F07,F08` to select items.

The gate starts PostgreSQL 17 and Redis 7 in a private Compose project, builds the
web app once for the browser items (F09, F15, F24, F43 to F51), starts the repository server,
and removes all of it at exit. It uses the HTTP API, the `/collab` WebSocket with
real Yjs documents, and headless Chromium. It reads the stack's own Postgres only
to see whether a page's text is stored and whether comment rows exist.

Each run writes `out/<run>/results.json`, `out/<run>/report.md`, `server.txt` and
screenshots. `out/report.md` is the latest report. `out/` is ignored by Git.

F08 restarts the server and runs last. Ports 5340, 5840 and 6740 must be free.
The gate refuses an existing `data/`, `.env` or `web/dist`.
