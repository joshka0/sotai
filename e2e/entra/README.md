# Entra gate

Checks the Entra sign-in screen and the Microsoft Graph sync end to end. The
contracts are the two specs of the `feat/entra` branch; [FAILURE-LIST.md](FAILURE-LIST.md)
repeats their failure lists (S1 to S10, G1 to G15) and adds X1 to X3, R1 to R11, T1 and T2.

```sh
gondr run -- npm run gate:entra                      # everything, about 25 minutes
gondr run -- npm run gate:entra -- --only=S1,G3      # selected ids
gondr run -- npm run gate:entra -- --reuse-build     # use an existing web/dist, keep it
```

You need Node 24 or later, a running Docker daemon with Compose, and Playwright
Chromium. The gate refuses to start when `data/` or `.env` exists. When `web/dist`
exists it refuses too, unless you pass `--reuse-build`; otherwise it builds the
frontend and removes the build at exit. Run it alone: it uses ports 5330, 5331,
5830, 6730 and 8330, and it never runs beside another gate.

It writes `report.md` (one row per id and per case) and `artifacts/<run>/`
(`results.json`, one server log per instance, screenshots in `screens/`).
Exit code 0 only when every selected case passes.

## What is real, what is faked

Real: the repository server (a child process, production mode), PostgreSQL 17,
Redis 7, Chromium, the Better Auth callback, the SCIM routes (used as a read
side), the database (read, never written).

Faked, by `fakeEntra.ts`, one process on port 8330:

- Microsoft sign-in: an OIDC issuer with signed ID tokens (`oid`, `tid`,
  `email`). The browser clicks the real **Sign in with Microsoft** button and
  follows the real redirects. Cancel is the issuer answering `access_denied`,
  as Microsoft does. The wrong organisation is a `tid` that is not in
  `ENTRA_TENANT_ID`.
- The client-credentials token endpoint and the Graph slice the sync reads
  (`servicePrincipals`, `appRoleAssignedTo`, `users`, `transitiveMembers`), with
  paging (two items a page), `$select` (a field that the request does not
  select is not returned), nested groups, 429 and 503 with `Retry-After`, broken
  bodies, and holds that stop one response until the test releases it.

The gate points the server at the fake with `ENTRA_ISSUER` and `ENTRA_GRAPH_URL`.

## How the instances are used

Each group of cases runs on its own empty instance (new database, empty
`data/`, flushed Redis). A group with state-sensitive cases (the safety stop,
the races, the schedule) has an instance of its own. The servers run with
`ENTRA_SYNC_INTERVAL_MINUTES=0` so that the schedule never changes a count;
the G15 instances set their own interval.

Races: `sync-race` starts a second server on the same database (a second pod).
G10 holds the first run at its first Graph read and starts the second run on the
other server, 30 times; then it fires two runs together with random offsets, 40
times. G11 interleaves a first Microsoft sign-in with a run in three ways: the
sign-in commits while the run is planning (12 rounds), the run commits while
the sign-in is paused at the code exchange (12 rounds), and both start together
with random offsets (120 rounds). The report notes the round counts.

## Fix round 1 (R1 to R11, T1, T2)

- The fake Graph refuses what Graph refuses (`Request_UnsupportedQuery`, 400): an OData cast on
  `transitiveMembers` without `$count=true` and `ConsistencyLevel: eventual` (on every page), and
  any query parameter except `$select`, `$filter` and `$skiptoken` on `appRoleAssignedTo`
  (Microsoft Graph v1.0 documentation). R1 sends requests to the fake directly and checks the refusals.
- `sync-fixes.ts` (R1, R4, R5, R7) shares one instance. R6, R9, T2 and R2 each have their own
  (`sync-fixes-runs.ts`). R2 starts server B with a 1-minute timer while server A runs only by hand.
  T2 kills the session that holds the sync lock (`pg_terminate_backend`).
- T1 is in `sync-hold.ts`: the digest comes from the held run's `planDigest`.
- R3 is the T1 case, R8 the S6 case that reads the callback codes, R12 is `gate:onboarding`.

## Fix round 2 (C1, C2, N1, N2)

- C1 is in `sync-stale.ts` (the API: an old digest against a plan below the cap, and against a plan that only gained a
  provision) and `sync-stale-ui.ts` (the admin People tab says that the directory changed and that nothing was applied).
- C2 is in `sync-unreported.ts`: a disabled newcomer in an assigned group is named in every run result.
- N1 is in `sync-removal.ts`. A Graph-deleted user has a running assistant execution whose `sotai_update_page` COMMIT waits
  for an advisory lock that the case owns, as in `server/assistant/runDrainCap.test.ts`. The model is the Bedrock simulator of
  `e2e/assistant-bedrock` on port 8320 (the product accepts a model endpoint override only with `NODE_ENV=test`, so this
  instance runs in test mode). One case releases the lock after 3 s and expects the run to answer after the release. The other
  holds it past the 10 s shutdown bound and expects `failed`, an error that names the user, and no `unhandled rejection` line in the server log.
- N2 is in `sync-retire.ts`: SCIM and local groups keyed `<key>#deleted-<kernel id>` exist while `<key>` is deleted and
  created again three times (SCIM `POST /Groups`, and a Graph reassignment with an Entra id).

## Fix round 3 (N3, N4)

- N3 is in `sync-keep.ts`: live groups keyed `<key>#deleted-<n>` (n their own kernel id, another group's id, an unused
  number; made through the API and through SCIM) keep their members and space grant after a server restart. The case
  deletes the `069_*` row of `schema_migrations` before the restart, so a migration 069 would run again on a database
  that holds the groups (with no 069 file it deletes nothing). It is the one place where the gate writes the database.
- N4 is in `sync-retire-wire.ts`: group `team` is deleted and created again while a live group `team#<old kernel id>`
  exists. The space audit, the grants and the admin membership log must show the old group as retired
  (`retired: true`, the old key, its kernel id) and the live groups as plain keys.

## Link Microsoft account (L1 to L30)

- `link-microsoft.ts` runs on its own instance with Microsoft on and delegated tokens on (L5); L2 has an instance with
  Microsoft off. The HTTP cases follow the link redirects with the person's session cookie; the browser cases click
  **Link Microsoft account** in Settings.
- A link callback holds the authorization queue while it runs, so L23 and L24 do not pause one callback at Microsoft:
  both flows get their code, then both callbacks are sent at once. Odd rounds send one of them to a second server on the
  same database.
- L13 sets `users.is_system` between the start and the callback: no API makes a system user, and a system user has no
  session to start a link.

## Not covered

| What | Why |
|---|---|
| G13 (`gate:scim` and `gate:authz-http` still pass) | Those gates own it. Run them one at a time beside this one. |
| The real Microsoft consent page, a real tenant, real Graph | The gate must not reach them. The fakes follow the documented shapes only. |
| The first scheduled run after a restart | The spec says "every N minutes", not when the first run is. |
