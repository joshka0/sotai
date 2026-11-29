# Content layers 2 and 3 gate

This gate checks [the frozen failure list](FAILURE-LIST.md) against the real
server. It uses HTTP, MCP, Yjs, private Postgres and Redis, and a private
MinIO container. It imports no product module. The asset backend is `s3`;
B8 repeats every B1–B7 scenario with `local`.

```sh
npm run gate:content-layer23
npm run gate:content-layer23 -- --only B1
npm run gate:content-layer23 -- --only T1
npm run gate:content-layer23 -- --regressions
npm run gate:content-layer23 -- --regressions --only R4
```

The content runner stops checks at 20 minutes. The regression runner stops
at 60 minutes (amendment 2026-10-23). Teardown follows the cap. The default runs N, B and T.
`--regressions` runs R. Do not mix content and regression item filters.
`--match` selects scenario names that contain its text. The runner returns
zero only when every selected scenario passes.

The gate refuses existing `data/`, `.env` or occupied service ports. It uses
4994 for HTTP, 5594 for Postgres, 6494 for Redis, 5994 for MinIO and 5995 for
a local S3 fault gateway. R2 uses its own HTTP/Postgres/Redis ports,
5094/5694/6594. Each container has a unique name. Database and
MinIO credentials exist only in the fixture process environment. The runner
removes its servers, containers, volumes and data after each invocation.
The cached MinIO image is pinned by digest in `runtime.ts`.

The regression subprocess preload forwards the six asset environment names
when an older runner starts the server with a restricted environment. It
also supplies `--maxWorkers 2` when a runner omits it from a Vitest launch.
Its receipt records variable names and backend only. No credential value
is written. Existing regression assertions and thresholds are unchanged.

The shared command runner adds `compose-receipt.mjs` to child Node options.
It records only a project name and an in-checkout Compose config path in
`e2e/content-store/artifacts/<command>-<pid>.txt.compose.jsonl`. After child
exit, the parent removes remaining resources with that exact project label.
Interrupted output preservation and an orphan-network cleanup control have
separate receipts. Cleanup never selects another checkout's project.

The S3 gateway forwards real signed requests to MinIO. During the B5 blob
fault, it returns 503 for uploads. A deferred constraint trigger in the
private database supplies the other B5 fault. The local fault makes the
asset directory read-only. No product hook supplies a fault.

`report.md` records every item, including items that did not run. Unique
receipts under `artifacts/` keep results, source snapshots, hashes, process
ids, source revisions and evidence. The first failed diagnostic remains in
that folder. Read [GATE-REPORT.md](GATE-REPORT.md) for the full-run receipts,
parked contracts and the limits of each result.

## Runtime observations

`observe.mjs` loads before the server. It records Node filesystem operations
under `data/repos` and Git launches. It preserves callback and promisify
behavior. An inherited Git trace supplies a second Git observer. A separate
control process must first read and write a probe under its own `repos`
folder and launch Git; the receipt must show all three operations.

N1 and N5 run at the end, so their observations include every target startup
and content case in the invocation. Fixture producers and the gate process
are outside the target. N1 also checks the final file inventory. These are
observations of exercised Node APIs and inherited Git processes, not an OS
filesystem audit or proof about unexercised native extensions.

N3 follows relative imports from `server/index.ts` and `db/migrate.ts` and
checks reachable production modules under `server/` and `db/`. It checks
static imports, literal dynamic imports and literal `require` calls. Tests
and their fixtures are excluded by reachability. Computed import paths and
extra production entry points need review.

## Layer 1 carry-over for T1

T1 imports the existing case functions and clients. The Postgres-only profile
removes mirror assertions from these cases. The original layer 1 runner
keeps its mirror profile. N1 and N2 own disk absence and corruption checks.
All canonical body, snapshot, revision, version, permission and live-room
assertions remain. The fixed timer and outage thresholds stay unchanged.

| Layer 1 item | Treatment and reason |
|---|---|
| B1 | Keep every supported kind's public read, whole canonical body and metadata checks. Drop mirror equality. |
| B2 | Drop mirror poisoning and repair. N1 forbids the mirror; N2 checks reader independence from disk. |
| B3 | Keep property, status, icon and cover edits and their body checks. |
| B4 | Keep the same-row body, snapshot and revision observation. |
| W1–W6 | Keep every writer race, structured write, restore/reopen schedule and etag retry. |
| D1 | Keep deletion, tree filtering and unchanged canonical body checks. Drop the live-file assertion. |
| D2 | Keep rejected writes and unchanged row checks for every supported kind. |
| D3 | Keep the last flush, row-based restore, fresh identity and snapshot checks. Drop trash-file poisoning. |
| D4 | Keep the 100-second no-version observation after delete. |
| V1–V6 | Keep explicit and timer versions, uniqueness, history ordering and permission checks. |
| S1–S2 | Keep descendant paths, revisions, canonical bodies and concurrent text. Drop file existence and equality checks. |
| S3–S4 | Keep relinking and the authorization/node/content/version transaction checks. |
| S5 | Keep overlapping writes, retained typing and unique canonical paths. Drop mirror convergence. |
| F1 | Keep the real 300-second Postgres outage, open room and retained edits. |
| F2 | Drop mirror permission failures: no mirror exists in this contract. B5 supplies binary-store faults. |
| F3 | Drop startup re-mirroring after a crash. T3 checks migration admission; there is no mirror to repair. |
| F4 | Drop mirror file atomicity and monotonicity. Canonical row atomicity remains in B4, W and T2. |
| I1–I2 | Remove: both imports are out of scope under the greenfield decision. |
| I3 | Reuse the Git removal assertions. A real checkout SHA and a successful numeric history GET replace the old imported-page fixture. The old page-to-Git-SHA positive control cannot exist in greenfield data. |
| R1 | Run the same seven existing gates under the regression invocation. |
| R2 | Reuse the suite parser and runtime receipt with zero allowed failures. |
| R3 | Retain the source, fixture and configuration diff for the independent reviewer. Do not infer assertion strength from a text search. |
| R4 | Require the real model checker and binding guard to return zero. |

V2, V3, V4 and D4 use independent pages and run in one timer cohort. Each
keeps its original assertions and delays. Their individual outcomes are in
the cohort evidence. No outage, restart or structural case overlaps that
cohort. The rest of T1 runs in sequence.

## Amended checks

The operator removed the canvas kind. N1 creates only the five supported
text kinds. N3 also rejects canvas kind handling and canvas reader/converter
imports in reachable production code. T3 checks migration admission only;
the amendment removed the startup-work clause because it had no metric.

N4 uses the route table at `486e15c`, `server/routes.ts` and
`server/auth/routes.ts`. The vault detector shares `GET /api/git/tree`;
vault/light-footprint settings share the scan-settings route. That baseline
has no separate vault endpoint. All 11 pairs below must return 404. The
caller is authenticated, and the space and page exist.

| Method | Baseline path |
|---|---|
| POST | `/api/git/branches` |
| GET | `/api/git/repos` |
| GET | `/api/git/tree` |
| GET | `/api/me/git-credentials` |
| POST | `/api/me/git-credentials` |
| DELETE | `/api/me/git-credentials/:id` |
| GET | `/api/spaces/:space/git` |
| PATCH | `/api/spaces/:space/scan-settings` |
| GET | `/api/pages/:id/canvas` |
| GET | `/api/pages/:id/canvas/convert` |
| POST | `/api/pages/:id/canvas/convert` |

Space creation must reject `lightFootprint: true` and a nonempty `rootPath`
independently. No remote repository is contacted.

B9 checks move, slug rename, delete and restore on a parent document whose
subtree contains a PDF page and a relative tree image. The parent starts at
`assets.md`, so the public tree-image upload under `assets/` belongs to that
subtree. Each stage checks both byte routes, the image bytes and relative
link, and the unchanged blob inventory. Duplicate and copy apply to the
single-file case only. The offline-id case 16 now creates a board offline,
then checks its server payload, tree navigation, URL and reopened board for
the server id and the absence of the device id.

R2 writes its runtime receipt under `e2e/content-store/artifacts/`, the
shared reporter's allowed directory. It requires both JSON receipts before
it judges the suite with zero allowed failures. Missing receipts are a
harness error.

## Type checks

```sh
npm run typecheck
node_modules/.bin/tsrs -p e2e/content-layer23/tsconfig.json --noEmit
```

No package install is part of a run. Do not replace `tsrs` with `tsc` or
`tsgo`. Keep receipts when you clean the checkout.
