# Onboarding acceptance gate

Run `npm run gate:onboarding` for the I, A, H, E, X and S items.
Run `npm run gate:onboarding -- --regressions` for R1 to R4.
To select items, add `-- --only=A3` or a comma-separated list.
To run only some phases, add `-- --phase="native shell"`: it keeps the phases whose name contains the text. It combines with `--only`.

Read [the failure list](FAILURE-LIST.md) for the required behavior and
[the contract](CONTRACT.md) for the routes, names and observables the gate
uses. [The baseline report](GATE-REPORT.md) gives the commands, results and
limits.

The gate builds the web app and starts the real server against PostgreSQL 17,
Redis 7 and MinIO in a private Compose project. It drives Playwright Chromium
at 1440x900 and 390x844, in light and dark mode. It imports no product module.
Install dependencies through `sfw`. Playwright Chromium must be installed.

Each first-run scenario gets an empty instance: a new database, an empty
`data/` and a flushed Redis. Users come only from the first-admin sign-up,
invite acceptance and OIDC first sign-in. A local OIDC issuer and a local
Confluence server run inside the gate process. SCIM is used only to
deactivate a user (I6).

The gate uses ports 5310 (server), 5810 (PostgreSQL), 6710 (Redis), 5910
(MinIO), 8310 (OIDC) and 8311 (Confluence). It refuses a busy port, `.env`,
an existing `data/` and an existing `web/dist`. A content run has a 20-minute
budget; a regression run has 60 minutes. On budget expiry the runner records
the unfinished cases as BUDGET, closes its browser and server, and removes
only the Compose resources it owns.

`report.md` and `regression-report.md` hold the latest selected cases. Each
run writes `artifacts/<run>/` (ignored by Git): gate sources, server log,
HTTP receipts, axe and layout results, screenshots, and load samples.
Credentials are redacted from logs.

A case registered with `Gate.notRun` keeps its body but does not execute it.
The JSON and Markdown receipts record **NOT RUN** and its reason. This status
does not count as PASS. The invocation still exits nonzero until every selected
case passes. The widget-release scenario uses this status until its browser
fault proves rejection of the tracked unmount Promise.
