# User removal acceptance gate

Run `npm run gate:user-removal` for U1–U6, A1–A6 and W1–W4. Run
`npm run gate:user-removal -- --regressions` for R1–R3. Use
`-- --only=U1,U2` to select items in the chosen mode.

The gate runs the real server, Postgres 17, Redis 7, Chromium and a local OIDC
issuer. It creates real sessions, password and OIDC identities, a PAT and an
OAuth grant. A Yjs peer publishes the target identity before removal. SQL
fixtures cover all classified personal and retained team tables. No product
module is imported. No external service credentials are needed.

Read [the contract](CONTRACT.md) and [the failure list](FAILURE-LIST.md).
Install the locked dependencies with `npm ci`. Playwright Chromium must be
installed. The runner builds the frontend once and removes its build at exit.

The main stack uses ports 5298, 5898, 6798 and 8198. Regression fixtures also
use 5299, 5899, 6799 and 5999. Busy ports and existing `.env`, `data/` or
`web/dist` are refused. Each Compose project has a random private name. The
runner removes only its own services and data. A main invocation has a
15-minute budget; a regression invocation has 60 minutes.

`report.md` and `regression-report.md` show selected cases and outcomes.
Ignored `artifacts/<run>/` directories preserve source snapshots, hashes,
HTTP status receipts, database counts and hashes, screenshots and sanitized
logs. Cookies, PATs and OAuth secrets are not saved. Chromium screenshots
replace session-bearing network traces.

R1 runs authorization HTTP, offline ID, sign-in and content-layer23 gates.
R2 uses both assertion and runtime receipts from the complete test suite.
R3 accepts unchanged existing tests and scripts. If an existing check changes,
R3 requires independent review of its saved patch. Nested gate reports are
preserved byte for byte; changed reports are copied into this gate's evidence.

Run the independent write-fence cases with:

```sh
npm run gate:user-removal -- --only=W1,W2,W3,W4
```

W1 holds real writes with target-only triggers in the disposable database.
W2 checks removal progress for the same schedules. W3 uses a local Cursor
backend on port 8298 and the real assistant run/event routes. It proves a
text delta arrives before removal, then probes the same stream after removal.
W4 writes as another user while removal waits on a locked target row.
Stars and saved searches must complete before release. A PAT write may use
the authorization queue, then must succeed after removal finishes (`85fe8ba`).
The gate removes each trigger and closes the local backend. W5 belongs to the
separate TLA+ verification gate; this HTTP gate does not claim its result.
