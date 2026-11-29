# Instance theme acceptance gate

Run `npm run gate:theme` for T1–T5, V1–V3 and C1–C2.
Run `npm run gate:theme -- --regressions` for R1–R5.
Use `-- --only=T5` to select an item, or comma-separated items.

The gate uses the real built web app, server, Chromium, Postgres, Redis and
MinIO. It generates both theme files and their assets. It imports no product
module. The gate uses installed dependencies; install them through `sfw`.
Playwright Chromium must be installed. PDF exports use `CHROMIUM_PATH` or
the existing Google Chrome application on macOS.

Read [the contract](CONTRACT.md) before you implement the theme.
Read [the failure list](FAILURE-LIST.md) for the required behavior.
[The baseline report](GATE-REPORT.md) gives commands, results and limits.

Each content invocation has a 20-minute budget. A regression invocation has
60 minutes. The runner records unfinished cases on budget expiry, closes its
browser and server, and removes only the Compose resources it owns. It refuses
busy ports, `.env`, `data/` and an existing `web/dist` before replacement.
The regression command protects existing gate reports and captures changed
reports in this gate's artifacts. Child commands run in a recorded process
group. Cleanup can stop that group if a child exceeds the invocation budget.

`report.md` and `regression-report.md` give the latest selected cases. Ignored
`artifacts/<run>/` directories hold source snapshots, fixture hashes, HTTP
receipts, computed-colour samples, screenshots, exports and command logs.
Credentials and share capabilities are redacted from logs. Browser screenshots
are used instead of network traces that would retain session cookies.

T1 and T5 accept a token value or a kit derivation from the closed list in
`derivations.ts`, checked and recomputed in the page for each theme and mode.
Controls prove that a literal colour, a foreign variable, a literal in a mix,
an unlisted derivation and a different alpha all fail.

T1 samples SVG fill and stroke on painted shapes. Its browser controls ignore
container fill and still reject a child path with a raw black fill. A planted
CSS transition must reach its final theme colour before sampling.

R5 uses the installed Oxc parser for declaration exceptions and PostCSS for
CSS declaration exceptions. Its executable controls prove that an allowed
content declaration cannot exempt adjacent UI chrome. R3 refuses to approve
changed existing checks without independent assertion-strength review.
