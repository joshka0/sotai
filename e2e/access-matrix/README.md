# Access matrix gate

Run `npm run gate:access-matrix` for R01 to R22, B01 to B10, M01 to M11 and A01 to A05 of
[the failure list](FAILURES.md). Use `-- --only=R01,B05` to select items. Each
route verdict of [ROUTES.md](ROUTES.md) has a case: pages, files, tables, bases,
history, exports, print tickets, live sessions, public, share and list routes.

The gate starts PostgreSQL 17 and Redis 7 in a private Compose project, builds the
web app once for the browser items (M01 to M10), starts the repository server,
and removes all of it at exit. It uses the HTTP API, the `/collab` WebSocket and
headless Chromium. The only direct database read is a count of the admin-read
audit rows (R06, where nobody manages the space and no one can read its audit).

Cases that need an admin-only read use a space whose admin removed her own grant
and whose pages a second person wrote, so that the instance admin holds no grant.
M09 creates 100 people through SCIM and 15 spaces and runs last.

Each run writes `out/<run>/results.json`, `out/<run>/report.md`, `server.txt` and
screenshots. `out/report.md` is the latest report. `out/` is ignored by Git.

Ports 5342, 5842 and 6742 must be free. The gate refuses an existing `data/`,
`.env` or `web/dist`. It lends the server the Chromium of Playwright for the PDF
export.

Not covered: concurrent writers other than eight parallel opens of one page (R07),
the crash of the server between a read and its audit row, and a browser other
than Chromium.
