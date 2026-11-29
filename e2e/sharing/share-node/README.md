# Share a node by email or username: acceptance gate

Independent tests for [ADR 0036](../../../docs/adr/0036-share-node-by-person.md). The contract is
[`FAILURE-LIST.md`](./FAILURE-LIST.md): one test per case id, A01 to A81 (A53 to A81: the D5/D6 verified-email amendment). Each test title starts with its id.
A test fails when the feature is absent or wrong. Never weaken an assertion to make a case pass.

## Run

```sh
npm ci --no-audit --no-fund
(cd node_modules/@heroui-pro/react && gondr run -- node ./dist/postinstall/index.js)
npm run gate:share-node
```

The command starts a disposable PostgreSQL 17 and Redis 7 in Docker (unique container names, free ports),
starts the real `server/index.ts` on a free port against a fresh database, runs every case with one worker,
writes the report, and removes the containers. Use your own services with
`DATABASE_URL=... REDIS_URL=... npm run gate:share-node`. Run one file with `npm run gate:share-node -- rights`.

The verified-email cases (A53 to A81) also start a local fake Microsoft (`fakeMicrosoft.ts`: OIDC issuer, per-tenant
client-credentials tokens, Graph users, domains and the directory-sync reads) and a second server that signs in with it and reads
it (tenants T1, T2, T3 allowed, scheduled sync off). The tests control the fake per tenant: down, 403, throttled with
`Retry-After`, slow, malformed, missing consent, and held requests. No real Microsoft host is called. Cases that run the Entra
sync start their own server on a fresh database (the sync reads only T1 and plans to remove bound accounts outside its scope);
backfill and startup cases start a second server on the same database (a restart).

To tell fixture failures from product failures on a build without the feature, run with `VERIFIED_EMAIL_SOFT=1`: every
assertion of A53 to A81 becomes `expect.soft`, so each case lists all of its failing assertions instead of the first.

Run the other build with `SHARE_NODE_ROOT=<checkout of that build> SHARE_NODE_BUILD=foldkit npm run gate:share-node`.
The case A43 writes `artifacts/contract-digest-<build>.json`. Compare the digests of both builds:
`diff artifacts/contract-digest-react.json artifacts/contract-digest-foldkit.json` (ignore `build` and `sha256`).

## AF21 print cases

`npm run gate:share-node -- print` runs C1, C2 and PR1-PR6 (about 4 minutes; PR5 waits 61 s for a ticket to expire).
Each payload logs `AF21:<id>` with `console.log`; the probe listens on the whole browser context, so script in a
frame, a data: document or a popup counts. It loads the document, clicks every link and button, calls
`requestSubmit()` on every form, and hovers every element; when a click leaves the document it reloads it (a new ticket
for PR2). Requests to other origins are aborted. A result reads `<id>@<phase>`, the phase in which the marker arrived.
PR6 needs the fix commits: `PR6_REACT=<commit> PR6_MAIN=<commit> npm run gate:share-node -- print-access`.

## Evidence

- `artifacts/report.json`: one row per case (id, status, first failure line), totals, and the command.
- `artifacts/vitest-report.json`: the full Vitest JSON report. `artifacts/server.log`: the server log, bearer secrets redacted.

## Files

| File | Cases |
| --- | --- |
| `inputs-target.case.ts`, `inputs-selectors.case.ts`, `inputs-people.case.ts` | A01-A13: target and person resolution |
| `rights-callers.case.ts`, `rights-tokens.case.ts`, `rights-credentials.case.ts` | A14-A29: authority, disclosure, credentials |
| `effects-grants.case.ts`, `effects-audit-and-failures.case.ts` | A30-A38: effects, audit, rollback, races, demo |
| `mcp.case.ts` | A39-A44: MCP surface, parity, both builds |
| `idroutes.case.ts` | A45-A52: existing id routes, sequential entries, audit label |
| `verified-masking.case.ts` | A53, A63-A67, A70-A72: masked result, request path, unchanged rules, both builds |
| `verified-entra.case.ts` | A54-A58, A61, A62, A73, A74, A78: Graph proof capture, tenant scope, domain exactness, bindings |
| `verified-password.case.ts` | A59, A60, A76, A77: pinned-invite provenance and the startup backfill |
| `verified-proof-life.case.ts` | A68, A69, A75, A79-A81: proof age, renewal, invalidation, ordering, sync cadence, sign-in budget |
| `print-controls.case.ts` | C1, C2: the browser probe on a page the gate serves itself (no Sotai server) |
| `print-script.case.ts` | PR1-PR3: no script in the print document through either route, and the policy headers |
| `print-document.case.ts` | PR4: the print document and the PDF export still render |
| `print-access.case.ts` | PR5, PR6: access, tickets, public site exports, and the same server change on both builds |
| `printProbe.ts`, `printFixture.ts` | the AF21 corpus, the headless Chromium probe, the CSP reader, and the print page fixture |
| `stack.ts`, `world.ts`, `fixture.ts`, `global-setup.ts` | black-box harness: real server, real accounts, real tokens |
| `fakeMicrosoft.ts`, `entraWorld.ts` | the fake Microsoft and the verified-email kit (sign-in without a browser, proof probes) |

## Method

- Fixtures use the product routes: sign-up, invitation, username, token, space, page, grant. Direct SQL only
  inserts rows the product cannot create (a person without KnownUser, a system account) and reads the authorization log.
- Every refusal test first shows that an authorised caller reaches the same check, so a missing route or a blanket
  refusal never counts as the refusal under test.
- Queue and commit races use the real authorization queue lock (`pg_advisory_xact_lock(590161, 0)` held by the test)
  and a deferred trigger that fails COMMIT.

## Not testable here

- A44 and A52 need the reviewed amended Bend model and its differential gate. They are `it.todo` entries.
- A71 runs the proved Bend/native email-trust differential gate (`npm run gate:email-trust`),
  including the inclusive millisecond boundary. Its separate Quint/TLC refresh-publication model,
  trace replay and stale-completion mutant remain formal obligations outside this pure gate.
  See `e2e/email-trust/README.md` for scope, proof pins and the independent strict-age mutant.
- A75 brackets the 24-hour boundary by seconds (just under is usable, just over is not). A request cannot hit one millisecond
  against the database clock; the inclusive millisecond edge belongs to the pure decision (A71).
- The proof table is read by value: a row belongs to a user when its JSON holds the user id, and `entra_graph` /
  `pinned_invite` name its source, as ADR 0036 says. Elapsed time is simulated by moving the row's timestamp columns. Deleting
  a proof row stands for an account admitted before the fix (backfill cases). No case inserts trust.
- Assertions on the audit label accept the owner as display name or e-mail address: ADR 0036 does not fix which.

## Baseline

On `main` with the D5/D6 spec commits (verified-email resolution absent), with one worker against local services:
A01 to A52 pass except the two `todo` entries (A44, A52); A53 to A70 and A72 to A81 fail (28 cases) and A71 is `todo`.
`artifacts/report.json` holds the per-case failure line. A soft run (`VERIFIED_EMAIL_SOFT=1`) shows every remaining
assertion of each new case failing on product behavior (unverified emails granted, no proof table, no Graph read at
sign-in or sync), not on its fixture.

AF21 baseline (2026-11-12, `npm run gate:share-node -- print`, one worker, local services), the same on the legacy React build
9cbc6514 and main 33051717: C1, C2 pass. PR1 and PR2 fail on three of four families (URLs: 24 to 29 detections;
elements: `s-iframe-svg`, `s-embed-svg`, `s-object-svg`; SVG: `v-svg-xlink`, `v-svg-href`, `v-svg-set-href`); the
event-attribute family passes (the renderer drops `on*`). PR3 fails (no CSP, no nosniff). PR4 (3 cases), PR5 (4) and
PR6 (vacuous) pass. Reports: `artifacts/report-af21-react.json`, `artifacts/report-af21-main.json`.

Feature A baseline:

At `64023845` (React base, feature absent) 52 cases fail, 1 passes (A49, a regression guard) and 2 are `todo`
(A44, A52). `artifacts/report.json` holds the per-case failure line. The command is `npm run gate:share-node`.
