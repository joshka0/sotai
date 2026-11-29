# Authorization layer 2, round 3

## Round 4: create speed

Scope: brief steps 1, 2 and 5. Another agent owns steps 3 and 4
(`server/authz/replay.ts`, `server/authorization/restoredPolicy.ts`). This
part did not touch those files.

Commit: `38e5834` Index only the files a page create writes, not the whole
space (`server/storage.ts`, `server/pageScan.ts` (new),
`server/authorization/resources.ts`).

### Profile

Method: a scratch copy of the scale gate's stack and create sequence. The
server ran with `--inspect`. A CDP `Profiler` session (200 us sampling)
recorded creates 3,001 to 3,300 (one space, 50 folders,
`POST /api/pages {parent, title}`). The gate itself was not changed.

Before (`6dfa225`): window p50 168.1 ms, p95 247.0 ms; 52.7 s sampled.

| Cost | Share | Note |
| --- | --- | --- |
| idle (I/O wait: file `stat`, PostgreSQL) | 60.6% | mostly the full rescan below |
| `scanSpace` walk, inclusive CPU | 11.5% | one `stat` per page file, every create |
| `listEntries` + `rowToEntry`, inclusive CPU | 5.7% | two `SELECT *` of every page row per create |
| `postgres-date` + `pg` row parsing | 5.2% | from the two reads above and the scan's row read |
| `server/authorization/store.ts` self | 0.9% | about 0.9 ms per create; not changed |

The server log showed `[scan] ... 1 read, 3299 unchanged, 120-162 ms` per
create: the full rescan was about 85% of the create time.

After (`38e5834`): window p50 17.7 ms, p95 27.1 ms; 6.0 s sampled. Idle is
69%; the largest project frames are the authorization kernel and store
(`store.ts` 4.3% self, `fact-index.ts` 1.8%), each under 1 ms per create.

### Fix

- `storage.createPage` indexes only the page files it wrote
  (`indexWrittenPages`), through the per-file indexing and the index v2
  phases that `scanSpace` also uses (`indexPageFile`, `indexQueuedPages`).
  A path that the walk would not index as a page is skipped the same way.
- The authorization create reads the ids of the space and the rows under the
  new page's directory (`listEntryIds`, `listEntriesUnder`), not every full
  row twice.
- `server/pageScan.ts` holds the scan parts that need no storage state, so
  `server/storage.ts` does not grow (the token-limit hook blocks growth).

Behavior change: a create no longer picks up other changes on disk (files
written out of band). They wait for the next full scan (Git sync, boot,
move). See the parked decision.

### Acceptance (final commit `38e5834`)

| Check | Result |
| --- | --- |
| `npm run gate:authz-scale` | `gate:authz-scale PASS: reached 5000/5000 pages; no failures` |
| create, last 100 before 1000 | p50 15.7 ms, p95 21.9 ms |
| create, last 100 before 2500 | p50 15.1 ms, p95 22.3 ms |
| create, last 100 before 5000 | p50 18.1 ms, p95 29.6 ms (limit < 200 ms) |
| page read at 5000 | p50 4.1 ms, p95 10.1 ms (limit < 50 ms) |
| `npm run gate:authz -- --jobs 2 --seed 4242` | `PASS: 11886/11886 cases agree (closed 257, generated 11629, seed 4242)` |
| `npm run gate:authz-http` | `PASS: 3251/3251 cases agree, 727 not run (seed 20261020)` |
| `npm run typecheck` | exit 0 |
| `npm test -- --maxWorkers 2` | exit 1: `Test Files  3 failed \| 443 passed \| 2 skipped (448)`; `Tests  4 failed \| 5482 passed \| 5 skipped (5491)` |

The scale run took 94 s of 900 s, load average 15.4 at start. The gate
rewrote `e2e/authz-scale/report.md`; it is left uncommitted.

Full-suite failures (own PostgreSQL 17 and Redis 7 containers, stopped):

- baseline: `server/gitTree.test.ts` TTL.
- baseline: `server/obsidianVault.test.ts` light footprint (5 s timeout).
- NEW: `server/export/shareLinks.test.ts` "returns the by-name image as an
  asset ..." and "drops what is not a readable file ...". The test writes
  `attachments/*.png` straight to disk, then relies on `createPage`'s full
  rescan to put them into the files index. Proof of cause: with one
  `await storage.scanSpace(space)` added before the first create (local
  probe, reverted, not committed), the file passes 6/6.

### Parked decision

1. Out-of-band files and a create. Options:
   - (recommended) Accept that a create indexes only what it wrote. Change
     the `shareLinks.test.ts` setup to scan the space after it writes the
     attachments; the assertions stay the same. Production writers index
     their own files (`spaceFiles.recordFile` on upload; Git sync and
     import call `scanSpace`).
   - Keep a full rescan per create. The scale gate then fails again
     (p95 about 350 ms at 5,000 pages).
   This part did not edit the test, because the brief forbids changes to
   tests that gate this work.

Not changed, noted: `createWrittenPage`, `createFormFromTable` and `move`
still rescan the whole space; `admitIndexedTree` still reads every row. The
scale gate does not use them. `store.transaction` still copies `ids` and
`nodes`; the profile shows under 1 ms per create, so it stays.

## Round 3

Status: round 3 was handed off at `e8156c8`. Coordinator integration is underway.
The final full suite exits 1 with only two exact round 2 baseline failures.
This meets the brief's baseline exception; it is not a green full-suite claim.
Do not release before the independent integration gates pass.

Agent: `gpt-6.1-sol`, high effort. No sub-delegation ran.

Starting source: `f4ecbfe`. The coordinator supplied green typecheck, HTTP
3251/3251, differential 11886/11886, sign-in 67/67 and offline-id 16/17.
These are supplied results, not reruns by this agent. Offline item 16 waits
for the content-store import and is excluded by this brief.

On 2026-10-20, the operator approved evaluator internals changes with no
changed decision, signature, State type or Fact type. The frozen Bend model,
INTENT, evaluator contract and all gates remain read-only. The operator also
chose retained restrictions and grants on fresh restored nodes. Copies still
inherit destination access. Git import, external Git moves and the startup
orphan-file report remain out of scope.

### Final acceptance

| Check | Source | Result |
| --- | --- | --- |
| Typecheck | final fixture contents | exit 0; no diagnostics (`types-http-fixture.txt`) |
| Differential | `ffcf71a`; evaluator unchanged since | `PASS: 11886/11886 cases agree (closed 257, generated 11629, seed 4242)` |
| Focused graph | `ffcf71a` | `Test Files  1 passed (1)`; `Tests  8 passed (8)` |
| HTTP | `8ae5291`; runtime unchanged since | `PASS: 3251/3251 cases agree, 727 not run (seed 20261020)` |
| Full application suite | `e8156c8` | `Test Files  2 failed, 444 passed, 2 skipped (448)`; `Tests  2 failed, 5481 passed, 5 skipped (5488)` |

The original full-suite result lines use pipe separators:

```text
 Test Files  2 failed | 444 passed | 2 skipped (448)
      Tests  2 failed | 5481 passed | 5 skipped (5488)
```

The required full command is recorded below. It exited 1 after 1248.05s.
The final run also passes the unchanged graph case and all Connect Git,
repository-URL, canvas, merge, copy, trash and protected share suites.
Its graph console records `space 5000 pages / 29017 edges in 357 ms (3552 KB);
local depth 3 (4951 nodes) in 1077 ms`. These are acceptance-run observations,
not a repeated performance benchmark.

Every remaining failure:

- Baseline: `server/gitTree.test.ts` — gitTree.ts (round 19 point 6-api, real local bare repo, no network) TTL: a cache entry auto-expires and its temp clone directory is actually removed from disk.
  Git reports that its current working directory no longer exists during `ls-tree`.
  Exact baseline source: `baseline-full-interrupted.txt`.
- Baseline: `server/obsidianVault.test.ts` — Obsidian vault compatibility, wave 1a (real PG + git) a repository with .obsidian/ is detected, connected as light footprint, and nothing is written into it.
  The case hits its unchanged 5000ms timeout.
  Exact baseline source: `baseline-full-interrupted.txt`.

No new failures remain. The three full-run histories and all first failures
are retained as `application-first.*`, `application-second.*` and
`application-final.*`. The final classifier output is
`artifacts/authz-layer2-round3/application-final-failures.json`.
See `artifacts/authz-layer2-round3/REPRODUCE.md` for disposable services and
commands. The final SHA is checked against `application-final-commit.txt`.
No valid assertions or timeouts were weakened to obtain this result.

Round 3 commits: `ffcf71a`, `a9c214b`, `a34c824`, `8ae5291`, `e8156c8`.
Every commit used normal hooks, two secret-scan jobs and zero findings.

### Evaluator work and evidence

The failure contract was written before code in
`artifacts/authz-layer2-round3/FAILURE-LIST.md`. The evaluator began as the
mechanical port in `064971f`. The brief supplies the full-replay and copying
cause. Source inspection confirms it. Memo topic `effect-folio-auth` and ADR
0001 confirm the frozen oracle and append-only event model. No delegated
investigator ran: the brief forbids sub-delegation. Issue and error-tracking
sources are irrelevant to this measured pure computation; no external
connector was used.

`ffcf71a` caches derived facts by immutable State object and iterates list
and history scans. Its normal hooks passed with two scan jobs and zero findings.
The final evaluator also passed typecheck and the frozen differential gate after
the indexed-lookup change. See `types-evaluator-final.txt` and
`differential-final.txt`.

The first change caches derived facts by immutable State object and iterates
list and history scans. It retains first-match values, list order and fuel.
`npm run typecheck` exited 0. `npm run gate:authz -- --jobs 2 --seed 4242`
exited 0: `PASS: 11886/11886 cases agree (closed 257, generated 11629, seed 4242)`.

Before: the unchanged graph performance case on `f4ecbfe` exited 1:
`Test Files  1 failed (1)`; `Tests  1 failed | 7 skipped (8)`.
It timed out at 60000ms; reporter total `76.06s`. This is not completed graph
latency. The first after run exited 1: `Tests  1 failed | 7 passed (8)`;
the same case timed out at 60000ms. The CPU profile identifies relation-code
comparisons and full-array fact lookups. Direct tag equality removes the code
search for closed Relation constructors. An index of the most recent immutable
fact array limits field, membership and direct-grant scans to their object.
Only one such index is retained; historical snapshots do not retain indexes.

The unchanged graph suite now exits 0: `Test Files  1 passed (1)`;
`Tests  8 passed (8)`. The 5,000-page case completes in 37239ms.
Its existing console line is `graph perf: space 5000 pages / 29017 edges in
802 ms (3552 KB); local depth 3 (4951 nodes) in 1276 ms`. Both original read
assertions remain below 1500ms. Reporter total: `47.04s`. See `graph-indexed.txt`
and its JSON report. This is one acceptance run under shared load.
An AST comparison confirms 212 existing exported function signatures unchanged.
The new fact-index helper is internal. State and Fact types are unchanged.

The focused graph command was:

```sh
DATABASE_URL=postgres://folio@127.0.0.1:32801/folio REDIS_URL=redis://127.0.0.1:32802 npm test -- --maxWorkers 2 server/graph.test.ts --reporter=default --reporter=json --outputFile=artifacts/authz-layer2-round3/graph-indexed.json
```

These are single-run acceptance records on this Mac under shared load, not
an alternating five-run benchmark. No speedup ratio is claimed. The independent
scale gate will measure the required request latency after integration.
Logs, JSON output and profiling artifacts are under
`artifacts/authz-layer2-round3/`. Exact test commands retain `--maxWorkers 2`.

### Restore work

Source restrictions and explicit User, Group and Agent grants are recorded
before DeleteResource removes them. Restore validates that policy and maps it
by type and file path onto fresh nodes. It applies Restrict and Grant commands
as the restoring admin in the same registration transaction. Invalid grantees
or rejected commands fail the restore. Temporary manager grants created by
Restrict are removed when absent from the source policy, after other writes.
Source grants to the restoring actor are applied last, from children to parents.
No publication, link id, deleted resource id or raw fact insertion is restored.

Earlier rows recover missing policy from the authoritative DeleteResource event
prefix. If it cannot be recovered, restore fails closed. A source node whose
file was already missing has no restored counterpart; every newly restored page
must have recorded policy. Implicit destination folders use current authority.
Kernel-policy failures return moved content to trash before the database rolls
back. General filesystem/PostgreSQL commit crash limits remain in ADR 0003.
ADRs 0003 and the handoff now record the operator's 2026-10-20 choice.
Restriction-origin markers are not copied: all source grants are new explicit
Grant commands, as the brief requires.

The first existing restore run failed two cases: `Tests  2 failed | 35 passed
(37)`. One was a mapping bug: source policy contained an index node whose file
had been removed before deletion. Matching policy to fresh restored nodes fixes
it without inventing missing content. The other was an obsolete expectation
that a source editor grant disappears. The operator chose retained grants.

Existing declaration changed: `space: deletion keeps historical readers; restore
creates a private space with fresh nodes and current grants` in
`server/trash/cases/lifecycle.ts`. Only the old `editor` membership-is-undefined
assertion was removed. No positive grant-retention assertion or new gate was
authored. Every other check remains. The independent author must gate source
restriction/grant retention and rejection rollback. The six named suites and
all `e2e/` sources remain unchanged.

Restore is committed as `a9c214b`. Its normal hooks passed with two secret-scan
jobs and zero findings. The five-file recheck passed: `Test Files  5 passed (5)`;
`Tests  37 passed (37)`. On the final policy mapping, the service suite exited 0:
`Test Files  1 passed (1)`; `Tests  15 passed (15)`. Typecheck on that change
exited 0 with no diagnostics. Logs are `restore-tests.txt`,
`restore-recheck.txt`, `restore-final.txt` and `types-final.txt` under the round
3 artifact directory.

### Full-suite result

First full run on `a9c214b`: exit 1. Exact result:
`Test Files  6 failed | 441 passed | 2 skipped (449)`;
`Tests  9 failed | 5474 passed | 5 skipped (5488)`.
Duration: 1514.37s. Eight failed cases match the round 2 baseline. The
canvas rename failure and two suite errors are new observations. All are
retained below; a related baseline timeout does not make a new error baseline.

Every first-run failure:

- Baseline: `server/canvasPages.test.ts` — canvas pages (real fs + real PG + real git) converts to a new board in one commit by the caller; the canvas stays byte for byte.
- New: `server/canvasPages.test.ts` — canvas pages (real fs + real PG + real git) renaming a target through Folio rewrites the canvas’s file cards (and its text cards’ links) in a native space, every other byte kept.
- Baseline: `server/connectGit.test.ts` — POST /api/spaces/:space/connect-git — HTTP routes (real PG + real git, fastify inject) a NON-empty remote 409s for the space admin too, and the space stays local.
- Baseline: `server/gitMerge.test.ts` — mergeFetchedRemote a real conflict returns { conflict: true }.
- Baseline: `server/gitMerge.test.ts` — mergeFetchedRemote a failed merge WITHOUT a conflict throws the real git error and does not pretend to be a conflict.
- Baseline: `server/gitMerge.test.ts` — mergeFetchedRemote without a git identity in the environment creates the merge commit on behalf of Folio instead of "Committer identity unknown".
- Baseline: `server/gitMerge.test.ts` — resetToRemote the working tree matches the remote, backupRef contains the conflict markers.
- New: `server/gitMerge.test.ts` — SUITE SETUP OR TEARDOWN.
- Baseline: `server/gitTree.test.ts` — gitTree.ts (round 19 point 6-api, real local bare repo, no network) TTL: a cache entry auto-expires and its temp clone directory is actually removed from disk.
- Baseline: `server/obsidianVault.test.ts` — Obsidian vault compatibility, wave 1a (real PG + git) a repository with .obsidian/ is detected, connected as light footprint, and nothing is written into it.
- New: `e2e/offline-ids/offline-ids.spec.ts` — SUITE SETUP OR TEARDOWN.

Evidence: `application-first.txt`, `application-first.json`,
`application-first-commit.txt` and `application-first-failures.json` under
`artifacts/authz-layer2-round3/`. The classifier matches file and full case
name against the 433 round 2 baseline entries. It also retains suite errors
when their file has failed cases.

The canvas error is a Git HEAD compare failure after its preceding conversion
times out. The merge suite also reports ENOTEMPTY during teardown. Raw fixture
commands inherited host Git hooks; they now use Folio content-repository hook
isolation. This does not change source-commit hooks. Git merge also waits for
a timed-out body before another case or teardown. No assertion or timeout
changed. Vitest now excludes the separate offline-id Playwright gate, as it
already excludes the separate sign-in runner. No gate source changed.

Existing declarations affected only by merge-fixture lifetime handling:

- mergeFetchedRemote a real conflict returns { conflict: true }.
- mergeFetchedRemote a failed merge WITHOUT a conflict throws the real git error and does not pretend to be a conflict.
- mergeFetchedRemote without a git identity in the environment creates the merge commit on behalf of Folio instead of "Committer identity unknown".
- resetToRemote the working tree matches the remote, backupRef contains the conflict markers.

The first focused check exited 1: `Test Files  1 failed | 4 passed (5)`;
`Tests  4 failed | 29 passed (33)`. Canvas 10/10, share 6/6, session 9/9 and
PAT-share 4/4 passed. The four merge baseline timeouts remained. After the
lifetime fix, unchanged merge cases exit 0: `Test Files  1 passed (1)`;
`Tests  4 passed (4)`. Logs: `follow-up-tests.txt`, `merge-lifecycle.txt`.

The follow-up commits are `a34c824` (Git fixture lifetime and host-hook isolation,
separate Playwright discovery) and `8ae5291` (strict share fields and the
approved OAuth revoke entry point, ADR 0006). Normal hooks passed with two jobs
and zero secret findings. Final typecheck exited 0; see
`types-final-commit.txt`. Merge cases then passed 4/4 in `merge-lifecycle.txt`.
The next full run used `8ae5291`; its result is below. All full runs use:

```sh
DATABASE_URL=postgres://folio@127.0.0.1:32801/folio REDIS_URL=redis://127.0.0.1:32802 npm test -- --maxWorkers 2 --reporter=default --reporter=json --outputFile=artifacts/authz-layer2-round3/application-final.json
```

### Second full run and fixture follow-up

The full run on `8ae5291` exited 1:
`Test Files  3 failed | 443 passed | 2 skipped (448)`;
`Tests  4 failed | 5479 passed | 5 skipped (5488)`. Duration: 1622.46s.
All earlier canvas and merge failures, both suite errors and accidental
Playwright discovery are gone. Three failed cases match the baseline; one
Connect Git access-gating timeout is new. Every failure follows:

- New: `server/connectGit.test.ts` — POST /api/spaces/:space/connect-git — HTTP routes (real PG + real git, fastify inject) is gated: 401 without a session, 403 for a viewer AND an editor, 200 for the space admin.
- Baseline: `server/connectGit.test.ts` — POST /api/spaces/:space/connect-git — HTTP routes (real PG + real git, fastify inject) a NON-empty remote 409s for the space admin too, and the space stays local.
- Baseline: `server/gitTree.test.ts` — gitTree.ts (round 19 point 6-api, real local bare repo, no network) TTL: a cache entry auto-expires and its temp clone directory is actually removed from disk.
- Baseline: `server/obsidianVault.test.ts` — Obsidian vault compatibility, wave 1a (real PG + git) a repository with .obsidian/ is detected, connected as light footprint, and nothing is written into it.

Evidence is `application-second.txt`, `application-second.json`,
`application-second-commit.txt` and `application-second-failures.json`.
This run also passes the unchanged graph suite 8/8; its console records
`space 5000 pages / 29017 edges in 449 ms (3552 KB); local depth 3
(4951 nodes) in 1063 ms`. It is another acceptance run, not a benchmark.

The shared Git HTTP fixture inherited host hooks in its CGI backend and
setup commands. It now uses the existing content Git environment on both
sides. Connect Git also waits for a timed-out body before deleting its spaces.
No assertions, timeouts, HTTP scenarios or production URL policy changed.
This affects the five existing Connect Git declarations through fixture
lifetime only; their titles and bodies remain unchanged. The shared fixture
also serves the nine repository-URL cases.

Typecheck exited 0 (`types-http-fixture.txt`). Existing focused cases exit 0:
`Test Files  3 passed (3)`; `Tests  15 passed (15)`. This includes all five
Connect Git cases, nine repository-URL cases and the host-hook counterexample.
Evidence: `http-fixture-tests.txt` and `http-fixture-tests.json`.

The fixture follow-up is committed as `e8156c8`. Normal hooks passed with two
jobs and zero findings. It changes test fixtures only; runtime sources remain
identical to the HTTP-gated `8ae5291`. The final full run on `e8156c8` is complete;
its verdict is above and its starting SHA is in `application-final-commit.txt`.

The preserved Connect Git declarations with lifetime handling are:

- POST /api/spaces/:space/connect-git — HTTP routes (real PG + real git, fastify inject) is gated: 401 without a session, 403 for a viewer AND an editor, 200 for the space admin.
- POST /api/spaces/:space/connect-git — HTTP routes (real PG + real git, fastify inject) a NON-empty remote 409s for the space admin too, and the space stays local.
- POST /api/spaces/:space/connect-git — HTTP routes (real PG + real git, fastify inject) a missing repoUrl 400s (schema validation) rather than reaching storage.
- POST /api/spaces/:space/connect-git — HTTP routes (real PG + real git, fastify inject) an unknown space 404s — same requireSpaceRole existence check every other space-scoped route uses.
- POST /api/spaces/:space/connect-git — HTTP routes (real PG + real git, fastify inject) refuses a local-filesystem "remote" (file://, absolute, relative) with 400, leaving the space local.

### Share decisions added to round 3

On 2026-10-20, the operator chose strict share-create bodies: only optional
`expiresAt` is accepted. Unknown keys, including `mode`, return 400. An absent
body defaults to an empty object; null is invalid. Validation runs before
allocating a link id or applying a command. The browser already sends only
`expiresAt` or an empty object.

An agent can revoke a share link created by its owning user when the kernel
grants current Share authority on the target. Viewer ceilings fail. The
existing revoke command already retains the Token actor and enforces those
conditions. No evaluator decision change or Person impersonation was added.

The operator chose MCP OAuth bearer access specifically on
`DELETE /api/share-links/:id`. Other REST routes still reject MCP OAuth.
The exact routed method and pattern select the credential surface; ordinary
bearer precedence and cookie CSRF checks remain. ADR 0006, MCP docs and the
handoff record the choice. A5/A6 are owned by the independent socket-gate
author and are not authored or claimed as verified here.

### Final HTTP check

On `8ae5291`, `npm run gate:authz-http` exited 0:
`PASS: 3251/3251 cases agree, 727 not run (seed 20261020)`.
Reproduce: `npm run gate:authz-http -- --seed 20261020 --cases 8 --steps 30 --views 6`.
Evidence: `http-final.txt` and `http-final-report.md` in the round 3 directory.
This does not include the independent socket gate A5/A6 additions.

### Parked and cleanup

This agent did not merge or run the independent scale, restore or socket
A5/A6 gates. After receiving DONE, the coordinator merged gates-3 as `8c7cc72`.
Every result above applies to the handed-off `e8156c8`, not that later merge.
The authors and coordinator own merged-tree acceptance. Scope checks compare
`f4ecbfe..e8156c8`; the coordinator's later gate edits are outside this agent's
work. The supplied sign-in and offline-id results are not local reruns. Offline
item 16 waits for content import, as directed. No operator decision remains
parked.

Git import and external Git moves stay parked for the PostgreSQL/S3 content
store after layer 2 merges. The startup orphan-file check is skipped by the
operator's choice. Files-first, PostgreSQL-commit-last ordering remains.

The two owned synthetic database containers and the HTTP gate's compose
project are gone. The owned test `data/`, root `.env` and first-run merge
leftover are absent. The one-off edit script was removed; requested evidence
is retained. No test or app server remains. No panes, watches, worktrees,
build images or frontend build outputs were created in round 3. `wt mine`
returns no owned worktrees. The assigned worktree and branch are kept because
they hold unmerged, unpushed commits. This report is the only untracked file.
No push, vault write, sub-delegation or Bend proof ran. `final-checks.json`
records the cleanup checks. The report stays uncommitted.

No new local browser or built-app-container claim is made. The focused restore
suite does not replace the independent restriction/grant rejection cases. The
HTTP pass does not include the new socket A5/A6 cases or the scale gate.
Callback: exactly one `DONE authz-layer2-r3` was sent to `w76:p1B`. The command
exited 0; `herdr agent wait ... --until working --timeout 30000` exited 0 and
confirmed the same coordinator session was working. Receipt:
`artifacts/authz-layer2-round3/callback-receipt.json`.

---

# Authorization layer 2, round 2

Status: blocked. Do not merge or release yet.

Latest commit: `ae65412`. The default HTTP gate and existing form and MCP
suites pass on this commit. Typecheck also passes. The 5,000-page kernel
admission case still times out and is not a baseline failure. Its repair needs
the frozen evaluator owner; do not bypass admission or weaken assertions.
The independent offline-id browser gate must rerun. Independent form-denial
and response-privacy cases remain required. The operator's nullable-id schema
choice is implemented and no longer parked.

The full application run and later focused runs are recorded separately below.
There is no clean final full-suite verdict. Git import and external Git moves
stay parked; the startup orphan-file report is removed by operator decision.

## Round 2 commits and evidence

- `907d5e7`: the coordinator committed round 1 under a one-time operator waiver. This agent did not bypass a hook.
- `bd78477`: pure splits of MCP, tags, and three test files. The normal token-limit and secret-scan hooks passed. The scan used two jobs and found zero secrets.
- `8f79e1e`: remove obsolete admin matrix modules.
- `8014ddd`: resource wiring, kernel fixtures, fresh restores, native dialogs, form authority, and offline handoff.
- `3229adf`: demo guards, scoped tree invalidation, index links, and isolated demo fixtures.
- `dfdc492`: require paired-table access before form choices, table-path healing, field metadata, and paired renames.
- `7a33a6e`: record the form-access checks in the handoff and changelog.
- `ae65412`: implement the approved nullable paired-table id for MCP form writes; record ADR 0005.
- Typecheck after the split: exit 0.
- Existing focused tests: exit 0; `Test Files  3 passed (3)` and `Tests  21 passed | 34 skipped (55)`. The filter selects pure rewriting and MCP registration tests, not integration acceptance.
- Move check: all 40 MCP registrations and all 47 tests in the three moved test files retain identical token streams. Every module added by that pure split is below 14,000 bytes.
- Evidence: `artifacts/authz-layer2-round2/`. No source in the forbidden gate or evaluator paths was edited.

## Round 2 operator answers

The operator chose to add `--jobs 2` to the local repository secret-scan hook.
Reason: keep normal commits within the two-job cap. No check was skipped.
The hook is local, outside tracked source.

The operator chose the recorded space creator as the sponsor for background Git
policy changes. Manual sync uses its authenticated caller. A change that the
sponsor cannot authorize must be reported. It must not add rights.

The brief directs files-first, PostgreSQL-commit-last ordering and retained user
rows with disable plus a kernel tombstone. Physical deletion remains out of
scope. The later scope update below removes the startup check.

## Scope update from the coordinator

On 2026-10-20, the operator chose to move page content from Git to PostgreSQL
and S3 after layer 2 merges. The decision is ADR 0002 on `feat/content-store`.
Git import and external Git moves are parked and are out of round 2 scope.
The draft integration and startup orphan check were removed before commit.
The existing repository-import refusal remains. No new Git admission path ships.

The operator also removed the startup report for files without nodes. The
files-first, PostgreSQL-commit-last order still applies to round 2 mutations.
Trash restore and the admin and share dialogs remain in scope.
The earlier recorded-creator approval is parked with the Git work.

The operator chose separate page and folder operations. `index.md` and
`README.md` are ordinary page files. Folder operations use the folder node id.
The operator chose destination access for copies. Copies allocate fresh nodes
and inherit destination grants. ADRs 0002 and 0003 on this branch record these
choices. The content-store ADR with the same number belongs to its own branch.

The operator approved transparent directories below pages. The frozen kernel
rejects `CreateFolder` below a page. A path such as `plan/sub/child.md` therefore
keeps its file path and uses the Plan page as its authorization parent.
The intermediate directory has no node or independent policy. ADR 0002 records
this choice. No evaluator or gate source changed.

The offline-id gate reported a stalled open-page handoff. The draft now confirms
the open room before changing cache identities and preserves its editing mode.
No client source calls `/api/pages/:id/access`. The independent browser gate
must rerun this handoff after integration. This is not browser proof.

## Round 2 baseline

Revision `9123a93` was extracted with `git archive 9123a93 | tar -x -C <scratch>`.
The archive linked this checkout's `node_modules`. No worktree was created.
The full command `npm test -- --maxWorkers 2 --reporter=default --reporter=json --outputFile=<artifact>/baseline.json`
completed 77 files, then was interrupted in the 3,000-document stress test (exit 130).
It has no full-suite verdict. Eight failed cases in completed files are recorded.

The remaining 55 files from round 1's 130 failed files were then run with the
same command plus those file names. Exit 1: `Test Files  37 failed | 18 passed (55)`;
`Tests  425 failed | 190 passed (615)`. The exact argument vector is
`artifacts/authz-layer2-round2/baseline-command.json`. The union covers every
round 1 failed file. Each of the 433 failed cases is named in
`artifacts/authz-layer2-round2/baseline-failures.json`. The JSON reporter output
and both command logs are retained beside it.

An intermediate attempt after interruption failed during migration because the
interrupted stress schema held `citext`, `pg_trgm`, and `unaccent` outside the
next test's search path. It was stopped (exit 130), both verified scratch schemas
were dropped, and the 55-file run was restarted. That attempt is setup failure,
not product baseline evidence. The source archive is removed after this record.

## Round 2 fixture failure list

Before changing fixtures, preserve these failure cases as the contract:

- A fixture user must exist in both Better Auth storage and the kernel; inactive users get no rights.
- A fixture space, folder, or page must have a kernel node and current parent.
- Grants must be accepted kernel commands, including grants to the system everyone group; old ACL rows grant no rights.
- Restricted pages must keep the kernel's local restriction and narrowing behavior. Removed ownership and membership rules must not be restored.
- Agent fixtures must keep their owner, ceiling, revocation, and token channel rules.
- A deleted resource id must not become live again. A restore must create fresh nodes through current authority.
- Restore must also admit empty descendant folders with fresh ids. Transparent directories below pages must not become forbidden folder nodes.
- A scan or move must not silently grant authority to an external file or path.
- Node 25 storage setup must work once for the suite, without changes in individual tests.

## Round 2 implementation record

- `8f79e1e`: remove four obsolete admin matrix modules. A staging path error left only these already-staged deletions in this commit. No history was rewritten.
- `8014ddd`: resource wiring, fresh-id trash restore, kernel-backed fixtures, current admin/share dialogs, offline handoff, and form submission authority.
- Both normal commits passed the token and secret-scan hooks. The scan used two jobs and found zero secrets.
- Model: gpt-6.1-sol, high effort. No sub-agent, push, dependency install, or frozen evaluator edit.
- Operator chose editor on both the form and paired table. Reason: viewers and anonymous readers have no write right (rules 14 and 39). ADR 0004 records the choice.
- The form submit route now runs inside the authenticated scope and checks both nodes plus token write scope before table writes. Shared forms are read-only.
- Focused `repair6` run: exit 0, `Test Files  5 passed (5)`; `Tests  75 passed (75)`.
- Form editor run: exit 0, `Test Files  1 passed (1)`; `Tests  16 passed (16)`.
- `npm run typecheck`: exit 0. Exact output is `typecheck-final.txt`; TypeScript printed no diagnostics.
- The independent offline-id browser gate must rerun. AUX browser reports its extension disconnected. No browser or built-container proof is claimed.
- The 5000-page graph fixture currently times out during admission at the existing 60000ms limit. Its timing, node and edge assertions were not weakened. This is not a recorded baseline failure.
- The canvas conversion case still times out at 5000ms in a focused run. This exact case also failed in the recorded baseline.

## Round 2 acceptance on committed source

The HTTP and typecheck rows refer to `ae65412`. Self-check and differential results refer to `3229adf`; their frozen sources and inputs are unchanged. The full-suite row records `8014ddd`. Later focused runs do not replace its failed verdict. The four pre-existing dirty sign-in artifacts and this uncommitted report are excluded from all implementation commits.

| Command | Exit | Exact result |
| --- | --- | --- |
| `npm run gate:authz-http` | 0 | `PASS: 3251/3251 cases agree, 727 not run (seed 20261020)` |
| `npm run gate:authz-http -- --self-check` | 0 | `PASS: self-check` |
| `npm run gate:authz -- --jobs 2 --seed 4242` | 0 | `PASS: 11886/11886 cases agree (closed 257, generated 11629, seed 4242)` |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json --noEmit && tsc -p tsconfig.node.json --noEmit`; no diagnostics |
| `npm test -- --maxWorkers 2` | 1 | On `8014ddd`: `Test Files  10 failed \| 425 passed \| 2 skipped (437)`; `Tests  34 failed \| 5441 passed \| 14 skipped (5489)` |

The HTTP gate executed 75 server resets against PostgreSQL 17, Redis 7 and its local OIDC mock. The gate removed its containers and `data/` directory. Its pass does not prove live-session revocation, search, tree filtering, or the offline browser handoff. See `http-ae65412.txt` and `http-ae65412-report.md` in the round 2 artifact directory.

The production build also passed (exit 0): `SENTRY_AUTH_TOKEN= SENTRY_DSN= RAYON_NUM_THREADS=2 npm run build`. Exact output: `✓ built in 2.05s`. It reported large chunk warnings. No built-container or browser proof is claimed.

## Follow-up after the full application run

- `3229adf`: restore native-route demo guards, limit resource tree invalidation to affected spaces, and fix links after ordinary index-file renames.
- Normal hooks passed with two scan jobs and zero findings. No hook was bypassed.
- The full run on `8014ddd` exited 1: `Test Files  10 failed | 425 passed | 2 skipped (437)`; `Tests  34 failed | 5441 passed | 14 skipped (5489)`.
- Exact command: `DATABASE_URL=postgres://folio@127.0.0.1:32794/folio REDIS_URL=redis://127.0.0.1:32795 npm test -- --maxWorkers 2 --reporter=default --reporter=json --outputFile=artifacts/authz-layer2-round2/application-final.json`.
- Nine failed cases match the recorded baseline. Twenty-five do not: 22 demo cases, the graph admission case, one index-link case and one notification-delivery case.
- Migrating the demo fixture to native routes exposed six failures in three files before the guard fix: `Test Files  3 failed (3)`; `Tests  6 failed | 55 passed (61)`. Native grants, restrictions and .agent folder deletion returned 200 instead of 403.
- The subsequent focused run passed: `Test Files  16 passed (16)`; `Tests  171 passed (171)`. It includes all 122 demo cases, notification delivery, links, slug rename and the retained shared-table cases.
- Exact focused argument vector and renamed file mapping are recorded below. The 16-file result predates the file-name-only rename of eight demo files and the matching demo-account guard on user tombstones. A later typecheck covers those changes.
- Typecheck after the follow-up: exit 0; `typecheck-after-followup.txt` has no diagnostics.
- The frontend production build is reused: `git diff --name-only 8014ddd 3229adf -- web shared package.json package-lock.json` names only `web/src/app/routes/TablePageView.test.tsx`. No build input changed.
- Native user tombstones keep the same demo-account lockout guard as disabling or demoting a demo account. An independent author must cover this route edge case.
- The graph rerun on `3229adf` exited 1: `Test Files  1 failed (1)`; `Tests  1 failed | 7 skipped (8)`. The 60000ms test timeout and 10000ms cleanup-hook timeout remain. This case is not in the baseline. See `graph-after-followup.txt` and its JSON report. Do not treat focused passes as a full-suite pass.

### Follow-up test changes and reasons

The demo split retains 46 declarations and all 122 expanded cases. Forty-one declarations keep identical token streams. Five change for native routes or the approved page/folder model. No timeout changed. Each file has its own schema, so earlier cases do not fill later cases' kernel history.

The native demo fixture replaces old member routes with node grants, page ACL writes with restriction commands, and visibility writes with publication commands. INTENT rules 20, 24, 25, 35 and 59 remove the old policy surface. The demo's refusals and publishing exception stay.

The .agent folder remains protected for demo users. Its index and README files are ordinary pages under ADR 0002. The old index-page protection case now checks the actual folder's delete and move routes. The obsolete index-file rename protection is removed with index-folder aliasing. Explicit restriction in the fixture replaces .agent birthrights under rules 20 and 21.

Retired `web/src/app/routes/TablePageView.test.tsx`: “gives an `edit` token a writable grid”. INTENT rule 39 removes anonymous writes. The existing view-token read-only case remains and passes.

Rewritten `server/slugRename.test.ts`: `rewrites an incoming link written via the implicit bare-directory style ("[[..]]"-picked links are the same relative markdown link on disk — see links.rewriteRelativeLinks)`. ADR 0002 keeps the folder in place; the expected link now names `old-name/new-slug.md`. The implementation no longer truncates that filename as if it still ended in `index.md`.

The revocation-delivery assertion is unchanged. It failed because the new adapter broadcast a resource change to unrelated spaces. The adapter now names the affected space; group and user changes can still affect every space. PostgreSQL still delivers the notification after commit.

The following original demo case names are retained or mapped to the native operation above:

- demo config is off by default: no accounts, no info, no demo account emails
- demo config FOLIO_DEMO_MODE="0" does not switch it on
- demo config FOLIO_DEMO_MODE="false" does not switch it on
- demo config FOLIO_DEMO_MODE="" does not switch it on
- demo config FOLIO_DEMO_MODE="off" does not switch it on
- demo config serves the accounts and the reset interval to a visitor who is not signed in
- demo config keeps the account list (passwords) away from a signed-in session
- demo config reset interval: null when unset or not a positive number
- demo config reads the accounts from a file path
- demo config a broken config yields no accounts and never logs the passwords
- demo config assertNotDemoAccount: 403 for a demo account (case-insensitive email), a no-op for anyone else and outside demo mode
- demo config assertNotDemo: 403 "<what> is disabled in the public demo" in demo mode, a no-op otherwise
- demo config upload cap: none outside demo mode, 5 MB by default in demo mode, FOLIO_DEMO_MAX_UPLOAD_MB overrides, junk falls back to 5
- demo /mcp limit thresholds default to 60 requests/min and 100 writes/hour; the env overrides them; junk falls back
- TRUST_PROXY parsing is off by default (no way to forge X-Forwarded-For) and for explicit "off" values
- TRUST_PROXY parsing true means a proxy on a loopback/private address; a list is taken as addresses/CIDRs
- TRUST_PROXY parsing refuses a bare hop count
- TRUST_PROXY parsing with Fastify: behind a trusted proxy the client is the entry the proxy appended; a forged leading entry or a direct client changes nothing
- demo mode over HTTP GET /api/auth/state carries the demo block for a signed-out visitor only in demo mode
- demo mode over HTTP a signed-in session gets the interval for the banner but no passwords
- demo mode over HTTP demo mode: cannot 'create a PAT' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'save an AI key' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'save the instance-wide AI key' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'change the AI key policy' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'save a space AI key' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'start an AI run' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'start an AI run (legacy stream)' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'list remote branches' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'list provider repos' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'browse a remote tree' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'create a space' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'connect a space to git' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'change what a space indexes' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'import from Confluence' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'save a git credential' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'save a Confluence credential' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'create a share link' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'create an invite' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'change the display name' — 403 for a demo account and for the instance admin
- demo mode over HTTP demo mode: cannot 'change the username' — 403 for a demo account and for the instance admin
- demo mode over HTTP outside demo mode: 'create a PAT' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'save an AI key' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'save the instance-wide AI key' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'change the AI key policy' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'save a space AI key' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'start an AI run' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'start an AI run (legacy stream)' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'list remote branches' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'list provider repos' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'browse a remote tree' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'create a space' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'connect a space to git' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'change what a space indexes' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'import from Confluence' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'save a git credential' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'save a Confluence credential' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'create a share link' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'create an invite' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'change the display name' is not refused by the demo guard
- demo mode over HTTP outside demo mode: 'change the username' is not refused by the demo guard
- demo mode over HTTP demo mode: no PAT is minted, and an ordinary preference (language) still saves
- demo mode over HTTP outside demo mode a PAT can be minted
- demo mode over HTTP PATCH /api/users/:id: a demo admin cannot set a password (its own, a demo account's or anyone's)
- demo mode over HTTP PATCH /api/users/:id: a demo admin cannot disable or demote a demo account, but can rename an ordinary user
- demo mode over HTTP PATCH /api/users/:id: the real instance admin (not a demo account) is unaffected
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'delete a space' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'rename a space' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'set a member role' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'set its own role' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'remove a member' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'revoke an invite' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'git sync' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'git reset-to-remote' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'connect git' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'page permissions' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'purge one trash item' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'empty the trash' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) demo account, space admin: 'trash retention' -> 403 "... is disabled in the public demo"
- demo mode over HTTP space-admin actions (demo-admin-guards) not a demo account (demo mode on): 'delete a space' is not refused by the demo guard
- demo mode over HTTP space-admin actions (demo-admin-guards) not a demo account (demo mode on): 'rename a space' is not refused by the demo guard
- demo mode over HTTP space-admin actions (demo-admin-guards) not a demo account (demo mode on): 'set a member role' is not refused by the demo guard
- demo mode over HTTP space-admin actions (demo-admin-guards) not a demo account (demo mode on): 'set its own role' is not refused by the demo guard
- demo mode over HTTP space-admin actions (demo-admin-guards) not a demo account (demo mode on): 'remove a member' is not refused by the demo guard
- demo mode over HTTP space-admin actions (demo-admin-guards) not a demo account (demo mode on): 'revoke an invite' is not refused by the demo guard
- demo mode over HTTP space-admin actions (demo-admin-guards) not a demo account (demo mode on): 'git sync' is not refused by the demo guard
- demo mode over HTTP space-admin actions (demo-admin-guards) not a demo account (demo mode on): 'git reset-to-remote' is not refused by the demo guard
- demo mode over HTTP space-admin actions (demo-admin-guards) not a demo account (demo mode on): 'page permissions' is not refused by the demo guard
- demo mode over HTTP space-admin actions (demo-admin-guards) not a demo account (demo mode on): 'purge one trash item' is not refused by the demo guard
- demo mode over HTTP space-admin actions (demo-admin-guards) not a demo account (demo mode on): 'empty the trash' is not refused by the demo guard
- demo mode over HTTP space-admin actions (demo-admin-guards) not a demo account (demo mode on): 'trash retention' is not refused by the demo guard
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'delete a space' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'rename a space' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'set a member role' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'set its own role' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'remove a member' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'revoke an invite' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'git sync' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'git reset-to-remote' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'connect git' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'page permissions' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'purge one trash item' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'empty the trash' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) demo mode off: 'trash retention' is not refused for the demo account either
- demo mode over HTTP space-admin actions (demo-admin-guards) the destructive actions really go through for an ordinary admin (the guard is the only difference)
- demo mode over HTTP space-admin actions (demo-admin-guards) .agent stays readable and editable for the demo space admin
- demo mode over HTTP space-admin actions (demo-admin-guards) .agent stays hidden from a demo account that is only an editor
- demo mode over HTTP space-admin actions (demo-admin-guards) the .agent folder itself cannot be deleted, moved or renamed under a demo account; its pages can
- demo mode over HTTP space-admin actions (demo-admin-guards) the .agent index page cannot be deleted, renamed or moved over HTTP by a demo account
- demo mode over HTTP space-admin actions (demo-admin-guards) publishing is allowed in the demo (owner decision 14.10), except hostnames and the public Ask a demo account that administers a space can publish it, change the site settings and take it down again
- demo mode over HTTP space-admin actions (demo-admin-guards) publishing is allowed in the demo (owner decision 14.10), except hostnames and the public Ask the roles still decide: a demo account that is only an editor of the space cannot publish it
- demo mode over HTTP space-admin actions (demo-admin-guards) publishing is allowed in the demo (owner decision 14.10), except hostnames and the public Ask a subdomain or a custom domain is refused with 400 for everyone in demo mode (demo account and ordinary admin alike); nothing is saved
- demo mode over HTTP space-admin actions (demo-admin-guards) publishing is allowed in the demo (owner decision 14.10), except hostnames and the public Ask outside demo mode the hostname refusal is gone (a custom domain saves) and publishing is unchanged
- demo mode over HTTP space-admin actions (demo-admin-guards) publishing is allowed in the demo (owner decision 14.10), except hostnames and the public Ask the public Ask stays off in the demo, even on a published space
- demo mode over HTTP /mcp limits 429 after FOLIO_DEMO_MCP_RPM requests a minute: Retry-After, a JSON-RPC error with the request id, and the next minute is not poisoned
- demo mode over HTTP /mcp limits the per-minute bucket is per user and IP: another user, or the same user from another IP, is not throttled
- demo mode over HTTP /mcp limits unauthenticated /mcp requests get 401 until the per-IP minute cap, then 429
- demo mode over HTTP /mcp limits outside demo mode there is no limit on /mcp
- demo mode over HTTP /mcp limits the write limit counts only writing tools (readOnlyHint=false), per IP per hour; reads are not counted and a refused write records nothing
- demo mode over HTTP /mcp limits a batch is refused as a whole when its writes do not fit, and consumes nothing
- demo mode over HTTP /mcp limits size caps: a request body over 1 MB is 413 (Content-Length, before it is read); one write over 200 KB is 413, a read is not
- demo mode over HTTP /mcp limits a refused-for-size write does not eat the write budget
- demo mode over HTTP /mcp limits outside demo mode a large write is not refused by the demo caps

## Later verification on 3229adf

The 22-file follow-up exited 1: `Test Files  8 failed | 14 passed (22)`; `Tests  8 failed | 173 passed | 34 skipped (215)`. Its reporter duration is `4779.68s`. Several test times span large wall-clock gaps. The cause of those gaps is unverified. Do not read this run as clean baseline agreement or performance evidence.

All 122 demo cases passed on the renamed files. The shared-table and link unit cases also passed. The failures include five setup-hook timeouts with secondary teardown errors, a canvas Git index-lock error after the conversion timeout, and a cache-cleanup timeout. These late failures are not all exact baseline cases. Exact output and the full argument vector are in `remaining-tests.txt` and `remaining-tests.json`.

After the run, PostgreSQL had no active client query, no OOM kill and no container restart. The two orphan test schemas were removed from this run's isolated database. A clean retry passed: `Test Files  3 passed (3)`; `Tests  25 passed (25)` for `server/treeSignal.test.ts`, `server/treeSignalDelivery.test.ts`, and `server/slugRename.test.ts`. No source, assertion or timeout changed for the retry.

The late run's failed case names are:

- `server/canvasPages.test.ts`: canvas pages (real fs + real PG + real git) converts to a new board in one commit by the caller; the canvas stays byte for byte
- `server/canvasPages.test.ts`: canvas pages (real fs + real PG + real git) renaming a target through Folio rewrites the canvas’s file cards (and its text cards’ links) in a native space, every other byte kept
- `server/connectGit.test.ts`: suite setup timeout and secondary teardown error; cases skipped.
- `server/gitMerge.test.ts`: mergeFetchedRemote a real conflict returns { conflict: true }
- `server/gitMerge.test.ts`: mergeFetchedRemote a failed merge WITHOUT a conflict throws the real git error and does not pretend to be a conflict
- `server/gitMerge.test.ts`: mergeFetchedRemote without a git identity in the environment creates the merge commit on behalf of Folio instead of "Committer identity unknown"
- `server/gitMerge.test.ts`: resetToRemote the working tree matches the remote, backupRef contains the conflict markers
- `server/gitTree.test.ts`: gitTree.ts (round 19 point 6-api, real local bare repo, no network) TTL: a cache entry auto-expires and its temp clone directory is actually removed from disk
- `server/gitTree.test.ts`: gitTree.ts (round 19 point 6-api, real local bare repo, no network) stopGitTreeCache removes every cached temp directory immediately, even ones far from their TTL
- `server/obsidianVault.test.ts`: suite setup timeout and secondary teardown error; cases skipped.
- `server/slugRename.test.ts`: suite setup timeout and secondary teardown error; cases skipped.
- `server/treeSignal.test.ts`: suite setup timeout and secondary teardown error; cases skipped.
- `server/treeSignalDelivery.test.ts`: suite setup timeout and secondary teardown error; cases skipped.

The two later Git failures also passed in isolation on `3229adf`: `Test Files  2 passed (2)`; `Tests  2 passed | 22 skipped (24)`. The filter is `renaming a target through Folio|stopGitTreeCache removes` on `server/canvasPages.test.ts` and `server/gitTree.test.ts`. No assertion, timeout or source changed. See `git-cascade-recheck.txt` and its JSON output. This is not a full-suite pass.

Synthetic `data/` and the generated `web/dist/` were removed before the final HTTP gate. Both paths were absent before this agent's runs. The frontend build log is retained. Cleanup used non-force removal after the tool rejected the force form.

## Form-access follow-up

`dfdc492` checks the paired table before it returns choices or an MCP form's
nested table id. It preserves the actual user or agent principal, including
agent ceilings. A share reader gets table choices only when the link scope
includes that table. Public readers need the table's own public read policy.
A lookup cannot heal a private table's current path into the form before the
caller passes the paired-table read or edit check. Forward and undo renames
change the paired table only when the actor may edit it. Field updates require
readable table metadata; new columns still require table editor access.

The existing choice case first failed with leaked options: exit 1,
`Tests  1 failed | 14 skipped (15)` in `form-read-before-fix.txt`.
The first follow-up passed form, MCP-builder and form-editor cases but retained
the exact baseline canvas conversion timeout: exit 1,
`Test Files  1 failed | 3 passed (4)`; `Tests  1 failed | 56 passed (57)`.
See `form-read-after-fix.txt` and its JSON report.

The later focused command completed with a passing JSON report on the form-access source:

```sh
DATABASE_URL=postgres://folio@127.0.0.1:32796/folio REDIS_URL=redis://127.0.0.1:32797 npm test -- --maxWorkers 2 server/forms/service.test.ts server/mcpBuilders.test.ts server/pageChanges.test.ts server/agentAccess.test.ts --reporter=default --reporter=json --outputFile=artifacts/authz-layer2-round2/form-scope-tests.json
```

Exact result: `Test Files  4 passed (4)`; `Tests  37 passed (37)`.
`npm run typecheck` also exited 0 with no diagnostics; see
`form-final-types.txt`. The self-check and differential results from `3229adf`
are reused: the frozen oracle, evaluator, gate sources and inputs did not change.
The frontend build is also reused: these commits changed no frontend, shared or
build inputs. Both implementation and documentation commits passed
normal hooks with two scan jobs and zero findings. No new gate test was authored.

Four existing test declarations changed in this follow-up. Rule 40 requires
separate access checks for the paired table. The two rename cases keep all their
assertions and now supply the authorized fixture actor:

- `renaming a form also renames its paired table title`
- `renames the paired table even when the stored table path has gone stale`

The two choice cases use the paired table's read policy:

- `the form payload carries each choice field's options and multiple — and nothing about columns outside the form`: include the paired table in the share scope; keep every choice assertion.
- `a signed-in member gets the member list; a share guest and the public site never do`: expect no table choices when that reader cannot read the table; keep the member-privacy assertions.

The read-only inventory now records 248 changed or removed existing test
declarations against `bd78477`; see `test-changes.json` and `test-changes.txt`.
The failure list records denied paired-table rename and MCP response privacy
for independent gate authors. These focused passes do not prove those new cases.

### Nullable paired-table response

The operator chose nullable `tableId`. Reason: keep form-only wording edits
available without exposing an unreadable paired table under INTENT rule 40.
ADR 0005 records the public schema change. The form write output now permits
null. `update_form` uses the actual reader for its lookup, returns null for an
unreadable pair, and never heals that table's path through the write lookup.
Field updates still require paired-table read; adding columns requires edit.
The operator choice is closed. Independent privacy gate cases remain required.

`npm run typecheck` exited 0 with no diagnostics after this change. See
`form-nullable-types.txt`. The existing form and MCP suites on `ae65412`
exited 0: `Test Files  2 passed (2)`; `Tests  31 passed (31)`. Exact command:

```sh
DATABASE_URL=postgres://folio@127.0.0.1:32798/folio REDIS_URL=redis://127.0.0.1:32799 npm test -- --maxWorkers 2 server/forms/service.test.ts server/mcpBuilders.test.ts --reporter=default --reporter=json --outputFile=artifacts/authz-layer2-round2/form-nullable-tests.json
```

The schema passes the SDK's existing output validation. No new assertions were
authored; independent denied-table and nullable-output cases are still required.
Both owned form-test containers were stopped and removed. Their generated data
was removed before the next gate.

The HTTP run that began on `7a33a6e` exited 0:
`PASS: 3251/3251 cases agree, 727 not run (seed 20261020)`.
The MCP-only nullable change landed during that run. It is not labeled as
whole-source proof of `ae65412`. See `http-form-scope.txt` and its copied report.
The final `npm run gate:authz-http` held `ae65412` fixed and exited 0:
`PASS: 3251/3251 cases agree, 727 not run (seed 20261020)`. It completed all
75 resets and removed its services and generated data. See `http-ae65412.txt`,
`http-ae65412-report.md` and `http-ae65412-mismatches.json`.

## Cleanup and preserved work

- The baseline archive is removed. No worktree was created for it.
- Every owned application-test PostgreSQL and Redis pair is stopped and removed. Their databases and anonymous volumes were disposable.
- The agent's temporary split scripts under `/tmp` are removed. The one-off demo mutation script is removed. Read-only inventories and result artifacts remain.
- Synthetic application-test `data/` and generated `web/dist/` are removed. The final gate also removed its data and containers. Final Docker queries found no `folio-authz-r2` or `folio-http-gate` containers. Local process inspection found no active test runner or server. Existing agent and MCP processes remain.
- No pane or watch was created. The assigned worktree stays: `feat/authz-wire` is unmerged and unpushed. `wt mine` listed no separately owned worktree to remove.
- `lsof` found no Git process with its cwd inside this worktree after application testing. Orphan Git processes outside the tree have unknown ownership and were left alone; metadata is in `unowned-git-processes.txt`.
- The four pre-existing dirty files under `e2e/auth/` remain untouched. They are not in any round 2 commit.
- `git diff --check` passes. The index is empty. The only new uncommitted deliverable is this report; the four pre-existing dirty sign-in artifacts remain.
- No source under the frozen gate or evaluator paths changed. No physical user deletion, Git admission, external Git move integration, startup orphan check, vault write, sub-agent or push was added.
- The built application container and real-browser flows were not verified. The sign-in gate was not rerun: another agent owns its fixture changes, and its pre-existing dirty artifacts were preserved. The independent offline-id gate must rerun after integration.

## Existing test changes

No new gate test was authored. The brief permits rewrites only where INTENT removes the old behavior. Valid assertions and timeouts remain. New behavior needs independently authored gate cases. The fixture failure contract is `artifacts/authz-layer2-round2/fixture-failures.md`.

The original inventory below compares `bd78477` with the initial integration source. The follow-up above records the later demo, link and shared-table changes. It lists each changed test declaration by its original name. “Removed or renamed” is the inventory classification; a renamed replacement may remain. Pure moves with unchanged token streams are excluded. Shared hook and import fixture migrations are listed separately.

### server/agentAccess.test.ts

Rules 20, 21, 40: explicit restrictions replace .agent birthrights; managers retain restricted access.

- removed or renamed: a page under .agent/ is indexed, and is present for an admin but absent for an editor in the tree AND in search

### server/assistant/publicRoutes.test.ts

Rules 35, 40: anonymous system access comes from publication, never old visibility or membership rows.

- rewritten: the system user: viewer of public spaces only (never instance/private), never admin; never signs in, never listed as a person

### server/assistant/spaceAccess.test.ts

Rules 20, 21, 40: explicit kernel restrictions replace implicit .agent ownership rules.

- rewritten: buildAgentContext requires the user: a non-member is refused (404) before any page of the space is rendered; a member gets the rules

### server/assistant/spaceSlugReuse.test.ts

Rules 51, 57: deleted space identities never return; restoration creates a fresh slug.

- removed or renamed: detaches the old runs and reports when a NEW space takes the same slug
- removed or renamed: keeps them when the deleted space itself is restored

### server/auth/session.test.ts

Rules 6, 35, 40: public policy and explicit everyone grants replace old visibility rows.

- rewritten: the public visitor system user (migration 039): viewer of PUBLIC spaces only — never instance/private, never via a membership row, never admin

### server/auth/store.test.ts

Rule 26: a space may have no manager; the obsolete space_members admin counter was removed.

- removed or renamed: countSpaceAdmins counts space_members with role=admin, optionally excluding one user (regression: uuid/text parameter typing)

### server/bases/bases.test.ts

Rule 57: the fixture writes content without replacing its server-assigned id.

- rewritten: a ```base block preview sees `this` = the embedding page

### server/collabTables.test.ts

Rules 16, 36, 39: three authenticated editors retain writes; the share guest is a viewer and cannot add rows.

- removed or renamed: three logged-in clients and one anonymous share-link guest edit the same table at once

### server/confluenceImport.test.ts

Rules 30, 40, 57: kernel-backed creator and admitted files; ADR 0002 separates ordinary index pages from folders.

- rewritten: a name that matches no existing space (by slug or by translit) creates a new one, with the caller as admin
- rewritten: an input that IS already an existing slug resolves to it, isNew:false (no duplicate created)
- rewritten: a NAME that translit-slugs to an already-existing space resolves to THAT space, not a fresh "-2" duplicate
- rewritten: THE BUG, reproduced then fixed: importing into a nonexistent target-space NAME creates the space (creator admin) and the job proceeds past space resolution into the actual network walk
- rewritten: HAPPY PATH end-to-end against a real local mock Confluence server: new space created, page imported, content correct, job reaches done
- rewritten: REGRESSION: importing into an existing space with pages (target = space root) must not take over the space home index.md -- the page lands as a visible tree node
- rewritten: empty space (placeholder home only): the root becomes the space home, as before
- rewritten: space with other pages: the root goes into its own sub-directory; a taken slug gets -2; a re-import reuses the earlier sub-directory
- rewritten: nested target: a folder with its own index.md gets the root as a child instead of being replaced; a folder without one keeps the old behaviour
- rewritten: round 19 point 5b, end-to-end: a genuinely empty Confluence page imports with a valid `[!NOTE]` placeholder, not a blank body
- rewritten: rejects a credentialId that does not exist, or belongs to someone else, with a 404 -- never a 403 that would confirm the id is real
- rewritten: rejects a call with neither credentialId nor auth (defensive -- the route's own confluenceImportBodySchema already enforces this before a real request gets here)
- rewritten: a "pat" credentialId resolves to a Bearer auth object, and a full import run actually sends the DECRYPTED token as the Authorization header
- rewritten: a "cloud" credentialId resolves to a Basic auth object built from the decrypted token + stored email, sent as such over the wire
- rewritten: save=true persists a raw one-off credential, and a REPEAT import against the same host then succeeds via credentialId alone, with no raw token in sight
- rewritten: save=true with a cloud auth missing an email fails the save with a 400 -- no partial/invalid row left behind

### server/confluenceWhiteboard.test.ts

Rules 30, 40, 57: kernel-backed creator and admitted files; ADR 0002 separates ordinary index pages from folders.

- rewritten: a whiteboard URL lands as a kind=board .excalidraw.svg page, and re-importing reuses the same page id
- rewritten: honours targetPath, dropping the board next to the pages under that subdirectory
- rewritten: a failing board fetch fails the job with a readable message and never leaks the token

### server/copyAccess.test.ts

Rules 20, 21, 51, 57 and operator approval: fresh copies inherit destination access; source grants stay on source nodes.

- rewritten: precondition: page access hides the restricted pages from the editor and the viewer, not from the owner
- removed or renamed: cannot be duplicated: there is no "next to it" — and nothing is written

### server/copyAccessOwner.test.ts

Rules 20, 21, 51, 57 and operator approval: fresh copies inherit destination access; source grants stay on source nodes.

- rewritten: the originals keep their restrictions and grants
- removed or renamed: gets a copy of it that is private to them: the page is copied, not the other readers or the owner

### server/deletePageKeepsChildren.test.ts

Rules 51, 57 and ADR 0002: restore allocates fresh ids; an index file operates independently from its folder.

- removed or renamed: restoring that deletion brings the page AND its children back at their original paths, with ids intact
- removed or renamed: regression: shape-(1) index-page delete/restore is unaffected
- rewritten: regression: an ordinary leaf page with no sibling children directory still deletes/restores as a single file (childrenCount 0)

### server/duplicatePage.test.ts

Rules 11, 57 and ADR 0002: independent page files and their true descendant paths receive fresh copy ids.

- rewritten: copies the page and its children next to the original, the sent title on the copy alone
- rewritten: works with no body at all — the copy then keeps the title

### server/embed.test.ts

Rules 20, 21, 40: explicit restrictions replace old ownership; hidden resource refusals use 404.

- rewritten: ACL: the same gate as reading the page - no session 401, no access 403, a restricted page for its granted people only, `.agent` for admins only, a missing page 404

### server/export/routes.test.ts

Rules 36, 39, 40: viewer-only subtree links, kernel-backed fixtures and current readable sets replace old share flags.

- rewritten: serves raw markdown with the right content-type, noindex, and NO frontmatter
- rewritten: rewrites links and images to absolute URLs, carrying the token so an agent can actually fetch them
- rewritten: a REVOKED token breaks the md link immediately (404, same as an unknown one)
- rewritten: an EDIT token reads through this route but cannot write through it
- rewritten: reports page count and truncation state in headers
- removed or renamed: a token created WITHOUT the flag collates the single page only
- removed or renamed: a token created WITH the flag collates the subtree, and `?children=0` narrows it back
- rewritten: the flag persists on the token and comes back through listSharesForPage
- rewritten: shareGrantsPage — the predicate the /files/ hook can narrow onto — is index-based, not prefix-based
- rewritten: a child page's own asset URL is served under the subtree share with the token attached
- removed or renamed: flips a single-page token to subtree, and the md link follows immediately
- removed or renamed: narrows it back, so the change is not one-way

### server/export/shareLinks.test.ts

Rules 36, 38, 39, 45, 61: viewer-only subtree links, current creator authority and native node routes replace old modes and toggles.

- rewritten: returns the by-name image as an asset with the resolved path, and the file is then readable with the token
- rewritten: drops what is not a readable file: a note link, an unresolved name
- rewritten: does not grant a file only another, unshared page references
- rewritten: 404s a page that is not in the share, even though it exists
- rewritten: 404s an unknown or revoked token alike
- rewritten: leaks no page id, fragment, display text or line context

### server/export/sharePayload.test.ts

Rules 36, 38, 39, 45, 61: viewer-only subtree links, current creator authority and native node routes replace old modes and toggles.

- rewritten: a token WITH includeChildren carries the subtree and rootPageId; the root itself is not among the children
- removed or renamed: a token WITHOUT includeChildren carries neither field at all (old payload shape, byte-compatible)
- removed or renamed: fetches a CHILD page through a subtree token, and 404s the same child through a single-page token
- rewritten: the `foo-bar` prefix trap: a sibling whose path merely starts with the root slug is 404 through ?page=
- rewritten: deep descendants resolve too (grandchild), and ?page=<rootId> is just the root payload
- rewritten: a child payload is READ-ONLY even under an edit token (mode forced to view)
- rewritten: board and table children come back with their own kind-specific content
- rewritten: REVOKING the token kills root and child access in the same instant, indistinguishable from an unknown token
- rewritten: garbage ?page= values 404 without leaking anything

### server/export/shareScopeAcl.test.ts

Rules 36, 38, 39, 45, 61: viewer-only subtree links, current creator authority and native node routes replace old modes and toggles.

- removed or renamed: precondition: page access hides the restricted child from the editor, but not its (non-inheriting) descendant
- rewritten: the allowed set holds the root and the open descendants — not the restricted child, not anything below it
- rewritten: public JSON: navigation never names them, and ?page= for either 404s exactly like an unknown token
- rewritten: public Markdown: neither page is collated, with or without ?children=1
- rewritten: collab WebSocket: the subtree token opens an open child room but neither the restricted page nor the page below it
- rewritten: restricting a page AFTER the link exists removes it and its subtree at the next request; lifting the restriction brings them back
- rewritten: the root is always included: a restricted page can still be shared by its own explicit link
- rewritten: .agent pages (admin-only) never ride along in a subtree share of the space home page

### server/fileAccess.test.ts

Rules 21, 36, 40: managers keep access; links cover the permitted subtree; unreadable resources return 404.

- rewritten: a viewer cannot read the file of a page that page access hides from them (same verdict as the page API)
- rewritten: no session is 401; a session without a role in the space is 403
- rewritten: …and nothing else of the space: other pages' Markdown, their attachments, restricted pages, unreferenced files
- rewritten: unknown and revoked tokens are 401; a token used against another space is 403
- rewritten: refusals carry no file headers: 401, 403 and 404 answer plain JSON errors

### server/foreignIdCollision.test.ts

Rules 51, 57: deleted ids remain retired and fresh restores do not collide.

- rewritten: a file carried from one space into another (outside Folio) takes its id along

### server/forms/service.test.ts

Rules 14, 39 and ADR 0004: authenticated form answers replace anonymous submissions; ordinary index pages use the new tree.

- rewritten: resolvePairedTableId reports which path it looked for when the table is truly gone
- removed or renamed: a user field: a member's handle is stored, a stranger's is rejected, and an anonymous answer to it is ignored

### server/frontmatterPreserve.test.ts

Rule 57: fixture writes preserve their admitted id instead of requesting a client id.

- rewritten: a subtree copy keeps the foreign keys of every page in it

### server/gitNative.test.ts

Rules 11, 51, 57 and ADR 0002: index files are ordinary pages; restores use fresh ids. No Git import or external move policy was added.

- rewritten: a new empty space is git-initialized with a translit-slugged directory name and one commit
- rewritten: tree: index/README dirs, same-named page parents, and genuine synthetic folders
- rewritten: table history: getPageAtSha returns the RAW file (schema intact) for a table page, not frontmatter-stripped
- rewritten: the askpass helper answers a one-off token with the x-access-token username (what GitHub and GitLab both accept for a PAT)
- rewritten: a PUT-equivalent (applyMarkdownUpdate) on a LIVE doc persists icon/cover to file+DB immediately, not deferred to a later body-change debounce
- rewritten: live: set (undefined -> string), persisted immediately to file+DB
- rewritten: live: clear (string -> null), persisted immediately even though the body text does not change
- rewritten: live: preserve (field absent leaves an existing value untouched)
- rewritten: on a LIVE doc, persists immediately (not deferred to the debounced write-back) — same immediacy as icon/cover
- removed or renamed: renaming the space root page's title (non-live, renameDocDirect) updates .folio's name and the spaces.name DB column
- removed or renamed: renaming the space root page's title on a LIVE doc (collab.applyH1Rename) ALSO updates .folio's name

### server/graph.test.ts

Rules 20, 21, 40, 41: explicit kernel grants and restrictions; the 5000-page fixture is admitted without changing timing assertions.

- rewritten: an outsider gets 403 for the space graph and for a page graph
- rewritten: local graph: depth and direction, edges among the found pages, closed pages left out
- rewritten: performance smoke: 5k pages and 20k links answer in about a second

### server/indexV2.test.ts

Rules 35, 40, 57: fixtures publish and admit through the kernel; index pages remain ordinary nodes.

- rewritten: a link to a page that does not exist yet is unresolved; creating the page resolves it; deleting it keeps the rows as unresolved; restoring it from the trash resolves them again
- rewritten: REST: backlinks with context, page meta, tags, unresolved links and orphans count only readable, non-template sources
- rewritten: MCP: get_page_metadata, list_unresolved_links, list_orphans and get_backlinks answer with the same rules; a public-site actor sees only the public page set

### server/lightFootprint.test.ts

Rules 11, 51, 57 and ADR 0002: ordinary index operations and fresh restore ids; explicit fixture grants replace implicit admin access.

- rewritten: ids follow a Folio move, a folder move, a slug rename and an external rename
- rewritten: copy gives the copy its own id without writing one; trash restore brings the ids back

### server/mcp.test.ts

Rules 11, 40 and ADR 0002: MCP consumes the admitted tree with ordinary index pages.

- rewritten: reports the product version from package.json on initialize, not a hard-coded one

### server/mcpBuilders.test.ts

Rules 20, 21: the form has its own explicit editor grant; its locked table still requires separate write access.

- rewritten: validation, roles and the paired table's own access

### server/mentions.test.ts

Rules 20, 40, 41: fixtures grant current read access; restricted identities do not leak.

- rewritten: round 27: an instance admin with NO explicit membership row is now REJECTED by the role gate too, same as any other outsider — the old admin bypass in effectiveRole is gone
- rewritten: an unrelated outsider is rejected with 403, not handed the list

### server/movePageLinks.test.ts

Rules 11, 52 and ADR 0002: move the page and its own descendant directory, never siblings of an index file.

- removed or renamed: moves an index page with its whole directory: co-moved links stay as written, outward and incoming links are fixed, files inside move along

### server/moveRenameKeepsChildren.test.ts

Rules 11, 52 and ADR 0002: ordinary index renames preserve siblings and kernel parent paths.

- removed or renamed: regression: shape-(1) directory-index pages still rename/move their whole subtree exactly as before

### server/offlineCreate.test.ts

Rule 57: server ids and actor-scoped retry keys replace caller ids and collision responses.

- removed or renamed: doc: the page gets the client id, the file is written from the Y.Text, and ydoc_state holds the client bytes
- rewritten: doc: a room opened for that id holds the text exactly once and merges the client's later edits without doubling
- rewritten: doc: the same holds for a production room (y-websocket's WSSharedDoc, built from the CJS copy of yjs)
- rewritten: doc: a client doc with no text yields the ordinary starter file (titled by the form) and still gets its snapshot
- removed or renamed: doc: an id without a ydocState is honoured too (no snapshot; the room will seed from the file as usual)
- rewritten: board: the file embeds the scene from the client's doc and the room opens with exactly those elements
- rewritten: board: a board with no elements gets the blank starter file (no scene payload) but still its snapshot
- rewritten: replay: the same create again answers 200 with the same meta, changes nothing and records no second page change
- rewritten: replay still needs the create permissions: a viewer gets 403, for a fresh id and for an existing one
- removed or renamed: conflict: an id owned by a page of another space is a 409 and the existing page is untouched
- removed or renamed: conflict: an id owned by a page of another kind (same space) is a 409
- rewritten: invalid ydocState is a 400 and creates nothing
- removed or renamed: ydocState without an id is a 400
- removed or renamed: other kinds honour the id and ignore ydocState (no snapshot is stored for them)

### server/pageAccess.test.ts

Rules 20, 21, 22: restriction uses current kernel grants; a manager keeps access.

- rewritten: hides a private page and allows separate viewer/editor grants

### server/pageChanges.test.ts

Rules 51, 52, 57: undo uses kernel moves and fresh restore identities; historical space ids stay retired.

- rewritten: undoes the deletion of a page — it comes back from the trash to its place
- rewritten: does not show up in a NEW space that takes the same slug
- rewritten: is kept while the space sits in the trash, so restoring the space brings it back

### server/pageTimerRoutes.test.ts

Rules 40, 54: unreadable pages return 404; fixtures use accepted grants.

- rewritten: a viewer cannot change the timer; a stranger cannot even read it; an unknown page is 404
- rewritten: a folder listing has its own, space-wide timer under /api/spaces/:space/timer, with the same rules and fan-out

### server/publicSites.test.ts

Rules 35, 51, 57: restored spaces use fresh private identities; historical publication does not revive.

- rewritten: delete -> restore of a published space keeps its visibility and publish settings; a domain taken meanwhile is left empty

### server/routes.test.ts

Rules 40, 57 and ADR 0002: hidden resources return 404 and server ids replace caller ids.

- rewritten: reports pageCount, kind=local (no origin), and members with roles+details for a local space
- rewritten: reports kind=remote for a space cloned from a repo (has an origin)
- removed or renamed: a space with zero members reports an empty members array, not an error
- rewritten: username is present when the member has one set, and omitted (not just undefined) when they don't

### server/shareCollab.test.ts

Rules 36, 38, 39, 45, 61: viewer-only subtree links, current creator authority and native node routes replace old modes and toggles.

- removed or renamed: edit-mode share token gets real write access; view-mode is read-only; wrong page/revoked/absent tokens are all rejected
- rewritten: fix/share-identity: session wins over a share token when it grants access; falls back to the token when the session has none; anonymous still gets the token role
- rewritten: P0 regression: guest sees the FULL pre-existing body via the restore-from-snapshot branch, not an empty doc
- rewritten: P0 regression: guest as the very first-ever opener (no snapshot yet) still sees the FULL pre-existing body, not an empty doc
- removed or renamed: R23 tail: subtree token opens a CHILD room read-only; prefix siblings and single-page tokens stay rejected; revocation is instant

### server/sharePatGuard.test.ts

Rules 36, 38, 39, 45, 61: viewer-only subtree links, current creator authority and native node routes replace old modes and toggles.

- removed or renamed: POST /api/pages/:id/shares with a PAT (read or write): 403, no token in the body, and no link is minted
- removed or renamed: PATCH /api/shares/:id with a PAT: 403, the token is not echoed back, and includeChildren stays unchanged
- removed or renamed: DELETE /api/shares/:id with a PAT: 403 and the link keeps working
- removed or renamed: the browser session of the same editor still lists, creates, changes and revokes links (the guard is targeted)

### server/shares.test.ts

Rules 36, 38, 39, 45, 61: viewer-only subtree links, current creator authority and native node routes replace old modes and toggles.

- rewritten: create -> list -> resolve -> revoke -> resolve fails, list no longer shows it
- removed or renamed: multiple share links on the same page keep independent modes and insertion order
- rewritten: deleting the page cascades to remove its share_links rows
- rewritten: getShareForRevoke / revoke round-trip used by the DELETE route's creator-or-admin check

### server/slugRename.test.ts

Rules 11, 52 and ADR 0002: ordinary index file renames update admitted paths without renaming unrelated folders.

- removed or renamed: renames a directory-index page: the whole subtree relocates together, every nested page keeps its own id, and the commit message names the primary (index) rename
- rewritten: rewrites an incoming link written via the implicit bare-directory style ("[[..]]"-picked links are the same relative markdown link on disk — see links.rewriteRelativeLinks)
- removed or renamed: 400s when trying to change the slug of the space root

### server/spaceFiles.test.ts

Rules 11, 40: the tree returns real folder ids and a root folder wrapper.

- rewritten: filters by folder prefix and a case-insensitive substring, pages with limit/offset, and answers 403 outside the space

### server/spacesRepoUrl.test.ts

Coordinator scope override: repository imports are refused while Git admission is parked; local path and argument probes remain.

- rewritten: POST /api/spaces 400s every local-path spelling of repoUrl, and creates nothing
- rewritten: the original exploit: an outsider cannot clone a private space and read its pages
- removed or renamed: a real http(s) remote still works end to end — 201, cloned content, caller is admin
- removed or renamed: an https URL that simply does not resolve fails as "could not clone", NOT as "invalid repository URL"

### server/storage.test.ts

Rules 11, 51, 57 and ADR 0002: ordinary index files, explicit folder nodes and fresh restore ids replace index-folder aliasing.

- removed or renamed: includeChildren copies a directory-index page's whole subtree with fresh ids; includeChildren=false copies only the root
- removed or renamed: copies a directory-index page into the directory ABOVE its own, and a board keeps its scene and its child
- removed or renamed: refuses the space root — there is no "next to it"
- removed or renamed: lists the directory's other entries, recursing into subdirectories
- removed or renamed: README.md acts as the index when there is no index.md
- rewritten: THE BUG: a leaf page with a same-named directory now reports that directory's contents as its children
- rewritten: the claimed directory is not ALSO listed as a sibling of the file that owns it
- rewritten: a plain leaf with no same-named directory has no children (not an error, just empty)
- rewritten: works for a board file too (X.excalidraw.svg next to X/), not just markdown
- rewritten: depth=1 returns direct children only, with empty children arrays
- rewritten: a clamped depth really does stop the walk (?depth=99 -> 5 levels, not the whole space)
- rewritten: a directory with no page of its own is transparent — its pages are hoisted, never a non-navigable dir: node
- rewritten: carries a page icon through, and leaves it off when there is none
- rewritten: excludes _templates/ from the subtree, same as getTree does
- removed or renamed: is viewer-gated: a user with no membership in the page's space is refused (403), a member is not
- rewritten: creates a space, creates pages, builds a tree, and resolves relative links
- rewritten: a board with NO order comment falls back to name ordering (sorts after ordered siblings), not to a random slot

### server/syncEditorGate.test.ts

Rules 16, 40: unreadable spaces return 404; readable viewers cannot sync.

- rewritten: 401 without a session, 403 for a viewer and for a non-member, allowed for an editor and the admin

### server/tables/service.test.ts

Rules 12, 18, 40, 57: replace direct legacy fixture rows with accepted kernel commands and server node ids; keep valid content assertions.

- rewritten: creates a table page with the given column schema

### server/tags.test.ts

Rules 12, 18, 40, 57: replace direct legacy fixture rows with accepted kernel commands and server node ids; keep valid content assertions.

- rewritten: guards: an outsider is refused, a missing space is 404, a path that is not .../pages is 404
- rewritten: rename is refused for a viewer, an outsider, a read-scope token, a bad body, and for the same tag

### server/trash/backfill.test.ts

Rules 20, 21, 40, 51, 57: historical trash readers and current destination rights replace old ACL reconciliation; restores create fresh nodes.

- removed or renamed: a backfilled SPACE (payload null) restores end-to-end: files come home, the space is registered and indexed — memberships alone need re-granting by hand

### server/trash/restoreAccess.test.ts

Rules 20, 21, 51, 57: retired old owner reconciliation, ACL restoration and deleted-id reuse assertions. Fresh-node restore is covered by retained lifecycle tests; an independent author must cover new edge cases.

- removed or renamed: "only me": after delete and restore an editor and a viewer still cannot read it, the owner can, and the rule is exactly as before
- removed or renamed: "specific people": the grantee reads it after the restore, the others cannot, and the grant is exactly as before
- removed or renamed: the undo of a delete (personal history) brings the restriction back too
- removed or renamed: the index row of a restored restricted page is never committed without its rule: there is no moment at which it is open
- removed or renamed: a page that was never restricted stays open (no rule invented)
- removed or renamed: %s: restricted before the delete, restricted after the restore

### server/trash/restoreAccessChanged.test.ts

Rules 20, 21, 51, 57: retired old owner reconciliation, ACL restoration and deleted-id reuse assertions. Fresh-node restore is covered by retained lifecycle tests; an independent author must cover new edge cases.

- removed or renamed: a grantee who left the space meanwhile: the restore works, the page stays restricted, that grant is dropped and the others stay
- removed or renamed: the owner left the space meanwhile: the restore works and the page stays hidden from everyone else; it is still theirs if they come back
- removed or renamed: the account of the owner is gone: the restore works and the page stays restricted, to the admin who restored it
- removed or renamed: the restore lands under a new name (the old path is taken): the restriction goes with the page, not with the path
- removed or renamed: a restricted PDF inside a folder that is restored under a new name keeps its restriction, whatever id the rescan gives the file
- removed or renamed: restore without failing and without inventing a rule: what was not recorded cannot be brought back
- removed or renamed: its restricted pages are still restricted

### server/trash/restoreAccessInTrash.test.ts

Rules 20, 21, 40, 51, 57: historical trash readers and current destination rights replace old ACL reconciliation; restores create fresh nodes.

- rewritten: an editor and a viewer see nothing in the trash and can neither restore nor delete it; there is no way to read its content from the trash
- removed or renamed: an admin who may not read the page sees that something was deleted, but neither its title nor its path; an entitled person sees both
- removed or renamed: an admin who may not read the page can restore it, and gains nothing by it: the rule stays with the owner as before, and the answer does not give the path away

### server/trash/restoreAccessShapes.test.ts

Rules 20, 21, 51, 57: retired old owner reconciliation, ACL restoration and deleted-id reuse assertions. Fresh-node restore is covered by retained lifecycle tests; an independent author must cover new edge cases.

- removed or renamed: a restricted child (and a restricted grandchild under it) is still restricted after the parent is restored
- removed or renamed: a restricted parent: it comes back restricted, its open child as open as before (the rule is not inherited), and the list keeps its name from an admin it was hidden from
- removed or renamed: restored by an admin who is not the owner: the restrictions stay with the owner as before, not with the admin

### server/trash/service.test.ts

Rules 20, 21, 40, 51, 57: historical trash readers and current destination rights replace old ACL reconciliation; restores create fresh nodes.

- rewritten: deleting a doc records a trash row (kind/path/title/deleted_by) and moves the file into data/.trash
- removed or renamed: restores a doc to its original path with the same page id, removes the row, and lands a dedicated "docs: restore" commit
- removed or renamed: board: delete records kind board; restore keeps the folio-id and the svg file
- rewritten: table: a .table.md restores with its schema intact (id in frontmatter, default view preserved)
- removed or renamed: folder: deleting an index page trashes the whole directory (children_count) and restore brings the subtree back with the same ids
- removed or renamed: space: deletion snapshots members into payload; restore recreates the spaces row, memberships with roles, and the pages
- rewritten: admin space deletion moves and restores a complete imported repo even without a root index page
- removed or renamed: restoring a page whose space is still deleted is refused with a truthful conflict; after the space returns, the page restores too
- rewritten: path conflict: never overwrites — restores alongside as -restored / -restored-2 and reports the ACTUAL path
- rewritten: permissions: a space admin sees only their space; a foreign item is invisible and cannot be restored/purged; a plain user sees nothing

### server/treeSignal.test.ts

Rules 42, 43: kernel-backed grant fixtures trigger transaction-commit tree invalidation; ordinary index layout follows ADR 0002.

- rewritten: a trash restore produces the signal (the delete before it did too)
- rewritten: rename, move, duplicate, copy, delete and an access change each produce a signal; a content-only edit does not

### web/src/app/admin/access/AccessAdmin.test.tsx

Rules 27, 28, 56, 59, 65: explicit audited grants and node routes replace the old matrix, membership and visibility controls.

- removed or renamed: an instance admin sees the three tabs and the People tab by default, listing every user
- removed or renamed: Spaces tab shows repository, sync metadata, ZIP export and manual sync for a git-backed space
- removed or renamed: Spaces tab: a public space is badged "Public", the badge steps it back to private, and "Make public" is in the actions menu with the internet-wide warning
- removed or renamed: Matrix tab: an instance-visibility space with no explicit row renders the grey implicit-viewer cell, not a role dropdown
- removed or renamed: switching to Spaces tab loads the admin spaces list (degrading to empty state here)

### web/src/app/admin/access/AddPersonDialog.test.tsx

Rules 27, 28, 56, 59, 65: explicit audited grants and node routes replace the old matrix, membership and visibility controls.

- rewritten: invite path: posts to /api/invites instead, with the same memberships shape, and shows the reveal box

### web/src/app/collabOffline.test.ts

Rule 57: server ids and actor-scoped retry keys replace caller ids and collision responses.

- rewritten: connects the SAME provider when the server has created the page, and from then on records offline edits like any server page
- rewritten: a server-created event that lands while the disk is still loading connects once the load is done, not before

### web/src/app/share/ShareButton.export.test.tsx

Rules 36, 38, 39, 45, 61: viewer-only subtree links, current creator authority and native node routes replace old modes and toggles.

- removed or renamed: sends includeChildren: true on create once the box is ticked
- removed or renamed: defaults to false — an unticked box must not silently widen the link
- removed or renamed: captions the checkbox with BOTH meanings of the one flag
- removed or renamed: shows an existing link's stored flag as a ticked 'include children' box
- removed or renamed: a link created without the flag shows the same box unticked — never a caption that reads the other way
- removed or renamed: ticking the box on an existing link widens that very link
- removed or renamed: keeps per-link scope controls when both links exist, with no creation-only checkbox

### web/src/app/share/ShareButton.test.tsx

Rules 36, 38, 39, 45, 61: viewer-only subtree links, current creator authority and native node routes replace old modes and toggles.

- rewritten: leaves the loading state and shows "Create link" once GET .../shares resolves, for a board-shaped pageId same as any other page

### web/src/app/share/SharedPageView.test.tsx

Rules 36, 38, 39, 45, 61: viewer-only subtree links, current creator authority and native node routes replace old modes and toggles.

- removed or renamed: a session that only grants viewer access forces the doc editor read-only, even though the share link itself says edit
- removed or renamed: a logged-in user with real EDITOR access keeps their own session role — the share link's edit mode still works
- removed or renamed: a genuinely anonymous guest (no session) keeps working exactly as before — no session role to ask for, the link's own edit mode wins

### web/src/app/sidebar/PageTree.live.test.tsx

Rule 11 and ADR 0002: page and folder identities are separate; index pages remain visible.

- rewritten: does not disturb a rename in progress: the typed text and the focus survive the refetch

### web/src/app/sidebar/PageTree.test.tsx

Rule 11 and ADR 0002: page and folder identities are separate; index pages remain visible.

- removed or renamed: a directory index page is unchanged — its children ARE its directory

### web/src/app/sidebar/PublishSpaceDialog.test.tsx

Rules 25, 35: node publication replaces the obsolete space visibility route.

- removed or renamed: asks for confirmation before publishing, in plain words, then PATCHes the visibility

### web/src/app/sidebar/treeUtils.test.ts

Rule 11 and ADR 0002: root folder wrappers and ordinary index pages replace index-folder aliasing.

- removed or renamed: unwraps a single root-index node into its children
- removed or renamed: drops a stray literal index.md entry from a flat tree (home is shown separately)
- removed or renamed: returns an empty list for a space with only an index page
- removed or renamed: a directory index is its directory — children are that directory's entries
- rewritten: targets INSIDE an index page that already has children
- rewritten: an index page with no children yet still targets its own directory (nothing else makes sense)
- rewritten: a README.md is treated as a directory index too, same as index.md

### web/src/diagrams/boardEndpoints.test.ts

Rule 39: shared boards have no write endpoint; authenticated endpoints retain their behavior.

- rewritten: uses the public per-token share routes when a share token is given
- rewritten: prefers the share token over pageId even when both are present
- rewritten: URL-encodes tokens and ids that need it

### Fixture imports and shared setup only

Rules 12, 18, 40 and 57 require admitted nodes and accepted grants. These files keep their test bodies and use the shared kernel fixture or corrected setup. Node 25 localStorage is fixed once in Vitest configuration.

- `server/adminPatGuard.test.ts`
- `server/appLinks.test.ts`
- `server/assetMode.test.ts`
- `server/assetServing.test.ts`
- `server/assistant/analytics.test.ts`
- `server/assistant/analytics.testApp.ts`
- `server/assistant/analyticsAdminRoutes.test.ts`
- `server/assistant/formBuilder.test.ts`
- `server/assistant/runs.test.ts`
- `server/assistant/sharedKeys.testApp.ts`
- `server/assistant/toolAccess.test.ts`
- `server/bases/bases.testApp.ts`
- `server/bases/basesEditing.test.ts`
- `server/collabBoards.test.ts`
- `server/connectGit.test.ts`
- `server/contentSafety.test.ts`
- `server/copyAccess.testApp.ts`
- `server/createPageStem.test.ts`
- `server/demo.test.ts`
- `server/embed.testApp.ts`
- `server/embedPublicSite.test.ts`
- `server/export/docx.test.ts`
- `server/export/markdown.test.ts`
- `server/export/pageExportRoutes.test.ts`
- `server/export/pdf.test.ts`
- `server/export/routes.testApp.ts`
- `server/export/slugOf.test.ts`
- `server/export/spaceSettings.test.ts`
- `server/export/spaceZip.test.ts`
- `server/freeNameRename.test.ts`
- `server/invites.test.ts`
- `server/links.test.ts`
- `server/notifications/routes.test.ts`
- `server/obsidianCorpus.test.ts`
- `server/obsidianVault.test.ts`
- `server/officePages.test.ts`
- `server/ofmSearch.test.ts`
- `server/openRoundTrip.test.ts`
- `server/pdfPages.test.ts`
- `server/preferences.test.ts`
- `server/properties.test.ts`
- `server/propertiesLive.test.ts`
- `server/propertiesVaultStatus.test.ts`
- `server/propertyTypes.test.ts`
- `server/publicSeo.test.ts`
- `server/replaceFilePage.test.ts`
- `server/savedSearches.test.ts`
- `server/scanEventLoop.test.ts`
- `server/scanSettingsRoute.test.ts`
- `server/search.test.ts`
- `server/shareMeta.test.ts`
- `server/spaceAppearance.test.ts`
- `server/syncOpenRoom.test.ts`
- `server/syncOpenRoom.testApp.ts`
- `server/syncOpenRoomBoard.test.ts`
- `server/syncOpenRoomTable.test.ts`
- `server/tables/pageRoutesGaps.test.ts`
- `server/tagLifecycle.test.ts`
- `server/trash/restoreAccess.testApp.ts`
- `server/treeSignal.testApp.ts`
- `server/treeSignalDelivery.test.ts`
- `server/userConfluenceCredentials.test.ts`
- `server/userGitCredentials.test.ts`
- `web/src/app/files/replaceFile.dom.test.tsx`
- `web/src/app/offline/syncEngine.test.ts`
- `web/src/app/sidebar/treeReveal.test.tsx`
- `web/src/bases/NewBaseDialog.test.tsx`

## Named baseline failures

The following 433 names are baseline evidence, not a claim that the baseline suite completed. Each source file is retained in the artifact directory.

- `web/src/app/collabIdentity.test.ts`: anonUser (the guest fallback resolveAuthedIdentity is NOT used for) mints a random "Adjective Animal" name for a guest with no stored identity (source: `baseline.json`)
- `web/src/app/lastSpace.test.ts`: lastSpace returns the stored slug, and null when nothing is stored (source: `baseline.json`)
- `web/src/app/lastSpace.test.ts`: lastSpace an empty slug does not overwrite the previous one (Shell renders outside a space route too) (source: `baseline.json`)
- `web/src/app/lastSpace.test.ts`: choosing the target for RootRedirect leads to where the user was, not to the first one in the list (source: `baseline.json`)
- `web/src/app/lastSpace.test.ts`: choosing the target for RootRedirect without a memory it behaves as before (source: `baseline.json`)
- `web/src/app/lastSpace.test.ts`: choosing the target for RootRedirect a space that is not in the server response (access taken away / renamed) is ignored (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas board mode toggle (DEV-PLAN Round 21) defaults to "View" — Excalidraw mounts with viewModeEnabled=true and nothing is written to storage yet (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas board mode toggle (DEV-PLAN Round 21) respects a stored "edit" choice on open — Excalidraw mounts already editable, no click needed (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas board mode toggle (DEV-PLAN Round 21) clicking "Edit" threads viewModeEnabled=false through to Excalidraw and persists the choice (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas board mode toggle (DEV-PLAN Round 21) switching back to "View" never calls the (share-only) autosave scheduler's flush — the collab path has nothing debounced to flush, every edit already landed in the Y.Doc (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas board mode toggle (DEV-PLAN Round 21) reports whether the board is being edited (View -> false, Edit -> true, back to View -> false) for the page's read-only properties (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas board mode toggle (DEV-PLAN Round 21) switching TO "Edit" does not touch the flush path either (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas share-interference fix: useHandleLibrary gated to edit mode passes excalidrawAPI: null to useHandleLibrary while the default "View" mode is active — the hydration never runs for a plain viewer (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas share-interference fix: useHandleLibrary gated to edit mode passes the real excalidrawAPI to useHandleLibrary once switched to "Edit" (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas share-interference fix: useHandleLibrary gated to edit mode a board opened directly into "Edit" (stored choice) gets the real excalidrawAPI without needing a click (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas share-interference fix: useHandleLibrary gated to edit mode switching back to "View" degates useHandleLibrary again (excalidrawAPI back to null) (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas export menu (owner-reported export bug) passes UIOptions.canvasActions.saveAsImage: false to Excalidraw, hiding the broken built-in export dialog (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas export menu (owner-reported export bug) renders the export menu regardless of view/edit mode (exporting is read-only) (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas export menu (owner-reported export bug) clicking PNG calls exportToBlob with a forced white/light background at 2x scale, and downloads it under a name derived from the page path (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas export menu (owner-reported export bug) clicking SVG calls exportToSvg with an embedded scene and a forced white/light background, and downloads it under a name derived from the page path (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas export menu (owner-reported export bug) falls back to a sanitized title, then the generic name, when the page has no usable path (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas export menu (owner-reported export bug) clicking "copy to clipboard" calls exportToClipboard with type: png and never touches downloadBlob (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas chrome placement positions the row with a measured inline offset on BOTH axes, NOT a top-3/max-md:top-16 breakpoint or a right-3 class (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas chrome placement positions the save chip with a measured inline offset, not the old hard-coded bottom-14 — Round 29: the chip now shows the collab connection state ("Live") rather than a REST save cycle (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas chrome placement keeps the full desktop row (fit button + export menu + mode toggle) when matchMedia says desktop (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas chrome placement collapses the whole row into one icon-only menu below md (Round 25b-1 §1) (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas chrome placement below md, a stored desktop "edit" choice does not open the board in edit mode (Round 25b-1 §2) (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas chrome offset recompute timing (an obstacle that appears AFTER the initial measurement) reacts to an obstacle inserted after mount via MutationObserver -> requestAnimationFrame, with no user action (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas chrome offset recompute timing (an obstacle that appears AFTER the initial measurement) falls back to a short setTimeout when requestAnimationFrame is queued but never calls back — the hidden-tab case the owner could not reproduce live (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas sticky-note palette (Miro-style stickies, owner request) is not rendered in the default "View" (view-only) mode (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas sticky-note palette (Miro-style stickies, owner request) appears, with one swatch per configured colour, once switched to "Edit" (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas sticky-note palette (Miro-style stickies, owner request) disappears again when switching back to "View" (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas sticky-note palette (Miro-style stickies, owner request) clicking a swatch inserts one standard-size, opaque, correctly-coloured sticky centred on the viewport, and switches the active tool to selection (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas a board created offline (local page) is ready without a single page request, takes its space from the registry, and names exports after the registry entry (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas a board created offline (local page) a server board still fetches its metadata, and its space (from the response) reaches the session (source: `baseline.json`)
- `web/src/diagrams/BoardCanvas.test.tsx`: BoardCanvas a board created offline (local page) when the server creates the board, the mounted board picks up the real path and space — no reload, no new fetch (source: `baseline.json`)
- `web/src/diagrams/boardMode.test.ts`: readStoredBoardMode defaults to "view" ("View") when nothing is stored (source: `baseline.json`)
- `web/src/diagrams/boardMode.test.ts`: readStoredBoardMode respects a stored "edit" choice (source: `baseline.json`)
- `web/src/diagrams/boardMode.test.ts`: readStoredBoardMode respects a stored "view" choice explicitly (not just the default) (source: `baseline.json`)
- `web/src/diagrams/boardMode.test.ts`: readStoredBoardMode falls back to the given fallback for an unrecognized stored value (source: `baseline.json`)
- `web/src/diagrams/boardMode.test.ts`: readStoredBoardMode falls back when storage.getItem throws (private browsing / disabled storage) (source: `baseline.json`)
- `web/src/diagrams/boardMode.test.ts`: storeBoardMode persists the choice under folio.board.mode, readable back by readStoredBoardMode (source: `baseline.json`)
- `web/src/diagrams/boardMode.test.ts`: storeBoardMode round-trips back to "view" after having been set to "edit" (source: `baseline.json`)
- `web/src/diagrams/boardMode.test.ts`: storeBoardMode does not throw when storage.setItem throws (quota exceeded / disabled storage) (source: `baseline.json`)
- `web/src/diagrams/boardMode.test.ts`: storeBoardMode writes nothing at all on a phone-sized viewport (Round 25b-1 §2, write side) (source: `baseline.json`)
- `web/src/diagrams/boardMode.test.ts`: initialBoardMode honours the stored preference on a desktop-sized viewport (source: `baseline.json`)
- `web/src/diagrams/boardMode.test.ts`: initialBoardMode always opens in "View" on a phone, even with "edit" inherited from the desktop (source: `baseline.json`)
- `web/src/diagrams/boardMode.test.ts`: initialBoardMode defaults to "view" on both when nothing is stored (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport returns null when nothing is stored for this page (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport round-trips a viewport written by storeViewport (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport keys strictly per page — a viewport stored for one page never leaks into another (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport returns null for an empty pageId regardless of what else is stored (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport returns null for malformed JSON (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport returns null for a malformed stored shape (missing zoom) — never feeds a broken viewport back to Excalidraw (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport returns null for a malformed stored shape (non-finite scrollX) — never feeds a broken viewport back to Excalidraw (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport returns null for a malformed stored shape (NaN zoom) — never feeds a broken viewport back to Excalidraw (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport returns null for a malformed stored shape (zero zoom) — never feeds a broken viewport back to Excalidraw (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport returns null for a malformed stored shape (negative zoom) — never feeds a broken viewport back to Excalidraw (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport returns null for a malformed stored shape (string field) — never feeds a broken viewport back to Excalidraw (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport drops a stored viewport with the minimum clamp (0.1) so the board is fitted afresh (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport drops a stored viewport with below the minimum clamp so the board is fitted afresh (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport drops a stored viewport with the maximum clamp (30) so the board is fitted afresh (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport drops a stored viewport with an implausible zoom (5) so the board is fitted afresh (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport drops a stored viewport with a corrupted scroll so the board is fitted afresh (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport keeps an ordinary zoom just above the floor and at the plausible ceiling (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: readStoredViewport falls back to null when storage.getItem throws (private browsing / disabled storage) (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: storeViewport persists under folio.board.viewport:<pageId> (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: storeViewport is a no-op for an empty pageId — nothing stable to key it on (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: storeViewport does not throw when storage.setItem throws (quota exceeded / disabled storage) (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: storeViewport range never writes a viewport with zoom 0.1 (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: storeViewport range never writes a viewport with zoom 30 (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: storeViewport range never writes a viewport with zoom NaN (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: storeViewport range never writes a viewport with zoom 0 (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: storeViewport range a later unusable viewport does not overwrite a good stored one (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: createViewportPersister does not write immediately — only after delayMs of quiet (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: createViewportPersister coalesces a burst of notifyChange calls into a single write of the LAST value (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: createViewportPersister flush() writes the pending viewport immediately and cancels the debounce timer (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: createViewportPersister flush(viewport) writes the given viewport even with nothing pending (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: createViewportPersister flush() with nothing pending and no argument is a no-op (source: `baseline.json`)
- `web/src/diagrams/boardViewport.test.ts`: createViewportPersister cancel() drops a pending change without ever writing it (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields renders each kind as the right control (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields submits option values, arrays for multiple, a member handle and a link (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields a radio answer can be changed and cleared; unchecking a checkbox removes it from the list (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields a multi-select list filters by the search box and a member by @username (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields blocks submit for an empty required choice (radio, checkboxes, list, dropdown) and says so (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields shows a required choice with a star and marks the group required (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields the status colours show as chips (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields arrow keys are the browser radio behaviour: the options of one group share one name (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields a user field of an anonymous respondent (hidden) is not on the form at all (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields a hidden required field does not block the submit and is not sent (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields without choices every choice field falls back to a text input, as before (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields a select without options says so instead of an empty control (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice fields a link needs a URL; the label alone is not an answer (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice answers and the draft keeps a multiple answer as an array in the draft and restores every control (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice answers and the draft drops a restored answer whose option was removed since, and says which (source: `baseline.json`)
- `web/src/forms/FormRenderer.choices.test.tsx`: FormRenderer choice answers and the draft Clear empties the choice controls and the link boxes too (source: `baseline.json`)
- `web/src/forms/FormRenderer.test.tsx`: FormRenderer answers draft autosaves answers after the debounce, not on every keystroke (source: `baseline.json`)
- `web/src/forms/FormRenderer.test.tsx`: FormRenderer answers draft restores answers after a reload, with a note and a Clear button (source: `baseline.json`)
- `web/src/forms/FormRenderer.test.tsx`: FormRenderer answers draft flushes a pending write when the component unmounts before the debounce fires (source: `baseline.json`)
- `web/src/forms/FormRenderer.test.tsx`: FormRenderer answers draft clears the draft after a successful submit and does not bring it back (source: `baseline.json`)
- `web/src/forms/FormRenderer.test.tsx`: FormRenderer answers draft keeps the draft when the submit fails (source: `baseline.json`)
- `web/src/forms/FormRenderer.test.tsx`: FormRenderer answers draft keeps two forms and two users apart (source: `baseline.json`)
- `web/src/forms/FormRenderer.test.tsx`: FormRenderer answers draft registers a beforeunload warning only while there are unsent answers (source: `baseline.json`)
- `web/src/forms/FormRenderer.test.tsx`: FormRenderer answers draft removes the warning once the answers are cleared (source: `baseline.json`)
- `web/src/forms/FormRenderer.test.tsx`: FormRenderer answers draft stores nothing and warns about nothing without a draft key or when sending is disabled (source: `baseline.json`)
- `web/src/forms/FormRenderer.test.tsx`: FormRenderer answers draft drops answers of fields that no longer exist when restoring (source: `baseline.json`)
- `web/src/forms/FormRenderer.test.tsx`: toAnswersDraft keeps plain answers, drops empty ones and never stores non-primitive or sensitive-kind values (source: `baseline.json`)
- `web/src/forms/draftStorage.test.ts`: draft keys isolates builder drafts per user and per form page (source: `baseline.json`)
- `web/src/forms/draftStorage.test.ts`: draft keys isolates respondent answers per form and per who is filling (user / share token / embed) (source: `baseline.json`)
- `web/src/forms/draftStorage.test.ts`: readDraft / writeDraft / removeDraft round-trips data with its timestamp (source: `baseline.json`)
- `web/src/forms/draftStorage.test.ts`: readDraft / writeDraft / removeDraft treats malformed JSON, a foreign shape and an abandoned (too old) draft as no draft (source: `baseline.json`)
- `web/src/forms/draftStorage.test.ts`: readDraft / writeDraft / removeDraft never throws when storage is unavailable (source: `baseline.json`)
- `web/src/forms/draftStorage.test.ts`: formatDraftTime shows only the time for today and adds the date otherwise (source: `baseline.json`)
- `web/src/editor/collab.test.tsx`: useCollabSession identity — fix/doc-share-role a logged-in visitor rendering outside <AuthProvider> (a doc share link) gets their real name/id, not an anonymous guest (source: `baseline.json`)
- `web/src/editor/collab.test.tsx`: useCollabSession identity — fix/doc-share-role a genuinely anonymous guest (no session at all) still gets the random per-browser guest identity, unaffected by this fix (source: `baseline.json`)
- `web/src/editor/collab.test.tsx`: useCollabSession offline mode a share link is left exactly as it was: the socket opens at once, the session is there at once, nothing is recorded (source: `baseline.json`)
- `web/src/editor/collab.test.tsx`: useCollabSession offline mode a server page: the provider starts disconnected and is connected once its on-disk copy is in (source: `baseline.json`)
- `web/src/editor/collab.test.tsx`: useCollabSession offline mode a local page: a disconnected provider, a session that reports synced and offline, content from the registry when nothing else can supply it (source: `baseline.json`)
- `web/src/editor/collab.test.tsx`: useCollabSession offline mode a local page connects its SAME provider, once, when the server has created it — same session, same doc, still synced (source: `baseline.json`)
- `web/src/editor/collab.test.tsx`: useCollabSession offline mode an edit made while the socket is down is recorded as unsynced with the space it was given; a local page's is not (source: `baseline.json`)
- `web/src/editor/collab.test.tsx`: useCollabSession offline mode a space that arrives after the session opened does not rebuild it — and is used from then on (source: `baseline.json`)
- `web/src/editor/collab.test.tsx`: unconfirmed edits (content-loss fix, 06.10.2026) leaving the page asks first while an edit is unconfirmed, and not for a page only looked at (source: `baseline.json`)
- `web/src/editor/collab.test.tsx`: unconfirmed edits (content-loss fix, 06.10.2026) the badge says "unsaved" once a connected edit stays unconfirmed past the warning delay (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor title repair on open gives a page without an H1 its title back in an ordinary space (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor title repair on open leaves an H1 below a blank line alone (no duplicate heading) (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor title repair on open inserts nothing in a light-footprint space (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode opens a page in reading mode when the reader has never chosen (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode ignores a stored choice — every page opens in reading (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode ignores a stored value that is not a mode (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode lists the modes reading first, then live, then source (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode keeps the picked mode on this page, and carries it to no other (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode keeps the outer share-page scroll when the inner reader is not the real scroller (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode shows no toggle at all to a reader who cannot edit (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode switch on a phone collapses the three buttons into one naming the current mode (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode switch on a phone keeps the segmented control on a desktop (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode switch on a phone offers all three modes in the menu, with the current one marked (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode switch on a phone switches and remembers the mode picked from the menu (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode switch on a phone reports its own open state to assistive tech (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode switch on a phone names the current mode for a screen reader, not just in the visible label (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode switch on a phone closes the menu on a second activation instead of stacking another (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode switch on a phone closes on a real second tap, which dismisses the menu before the click (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode switch on a phone does not swallow a tap after a press that never became a click (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode switch on a phone leaves nothing behind in the body when the editor unmounts (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode switch on a phone still leaves room for the chrome-start slot beside it (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor mode switch on a phone shows no switch at all to a reader who cannot edit (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor chrome-lead and below-chrome slots shows the lead first in the chrome row and the body right under it, in reading mode (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor chrome-lead and below-chrome slots keeps the lead beside chrome-start when editing, and renders nothing without them (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor chrome-lead and below-chrome slots hands the current mode to slots given as functions (the properties are read-only in reading) (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor chrome-start slot is left out entirely in reading mode (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor chrome-start slot comes back as soon as the page is being edited (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor chrome-start slot stays hidden for a read-only page, which is always reading (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor command-panel button stands beside the mode switch, not inside the editor (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor command-panel button says what it does and names the shortcut, for a pointer and a screen reader (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor command-panel button shows the panel state, and toggles it on a click (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor command-panel button opens already unpressed on a page left with the panel hidden (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor command-panel button follows a toggle it did not make — the ⌥⇧P press inside the editor (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor command-panel button keeps working after a remount, so the subscription is not left dangling (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor command-panel button is left out of reading mode, where there is no panel to show (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor command-panel button is left out for a reader who cannot edit (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor connection dot shows the dot and no wording on the row (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor connection dot still announces itself as connected (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor connection dot still announces itself as offline (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor connection dot announces the third state too, rather than falling back to a bare key (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor connection dot tells the states apart by shape, not only by colour (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor connection dot keeps the state on the wrapper, which is what colours the glyph (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor connection dot folds the peer count into the tooltip instead of dropping it (source: `baseline.json`)
- `web/src/editor/index.dom.test.tsx`: PageEditor connection dot leaves the peer count out when there is nobody else on the page (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: why the hotkey is not a keymap entry is dead as a plain CodeMirror binding on a Mac — the bug, reproduced (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: matchesToolbarHotkey accepts the Mac press, whose character is not a P at all (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: matchesToolbarHotkey accepts the Windows and Linux press (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: matchesToolbarHotkey accepts a synthetic press that carries no code, by keyCode (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: matchesToolbarHotkey accepts a layout where P is not the physical KeyP (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: matchesToolbarHotkey ignores another letter (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: matchesToolbarHotkey ignores the same key without both modifiers (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: matchesToolbarHotkey leaves ⌘⌥⇧P and ⌃⌥⇧P to whoever else wants them (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: the hotkey in a real editor, on a Mac hides the strip and brings it back, one press each way (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: the hotkey in a real editor, on a Mac toggles once per press, not twice (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: the hotkey in a real editor, on a Mac claims the press, so the browser cannot also act on it (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: the hotkey in a real editor, on a Mac writes the new state through to storage (source: `baseline.json`)
- `web/src/editor/pin-toolbar-hotkey.dom.test.ts`: the hotkey in a real editor, on a Mac tells the chrome-row button what it just did (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the strip is pinned until somebody says otherwise (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the strip carries the formatting bar and a button per primary command (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the strip makes a link from the strip, over a selection made in the document (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the strip keeps the link out of the block list — it has its own button (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the strip offers the blocks the owner named, callouts and page tree included (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the strip puts every remaining «/» command behind the overflow button (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the strip re-reads the pressed states as the caret moves (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: what the buttons write inserts exactly what the «/» menu inserts, from a blank line (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: what the buttons write opens a fresh line for a block rather than mangling the one being typed on (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: what the buttons write restyles the line the caret is on for a heading, a list or a task (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: what the buttons write swaps one line style for another instead of stacking them up (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: what the buttons write restyles every line the selection touches (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: what the buttons write writes the marker INSIDE a blockquote rather than unquoting the line (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: what the buttons write leaves the caret ready to type on a blank line, as it always did (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: what the buttons write agrees with the direct command runner on every primary entry (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the indent/dedent buttons nests a list item exactly like Tab, and sits disabled off a list line (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: pin and unpin remembers being unpinned, and says how to get it back (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: pin and unpin shows the way-back hint once and not on every unpin (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: pin and unpin starts unpinned when that is what was stored, and comes back on the hotkey (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: pin and unpin binds a hotkey no browser has already claimed (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: pin and unpin unpins from the button on the strip itself (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the way back, now in the chrome row hides the panel outright instead of leaving a reveal strip behind (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the way back, now in the chrome row publishes every toggle to whoever is rendering the button (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the way back, now in the chrome row brings the strip back from a toggle that has no view in hand (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the way back, now in the chrome row reads back as hidden on a fresh load of a page left unpinned (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the way back, now in the chrome row does not depend on the one-off hint having been seen (source: `baseline.json`)
- `web/src/editor/pin-toolbar.dom.test.ts`: the way back, now in the chrome row stops talking to a view once it is destroyed (source: `baseline.json`)
- `web/src/markdown/index.dom.test.tsx`: <Markdown> table fit/scroll toggle measures a wide table as --wide, defaults it to --fit, and gives the toggle an accessible name (source: `baseline.json`)
- `web/src/markdown/index.dom.test.tsx`: <Markdown> table fit/scroll toggle leaves a table without --fit when it never measures as wide (nothing to fit) (source: `baseline.json`)
- `web/src/markdown/index.dom.test.tsx`: <Markdown> table fit/scroll toggle clicking the toggle switches the table to scroll mode and persists the choice for this page (source: `baseline.json`)
- `web/src/markdown/index.dom.test.tsx`: <Markdown> table fit/scroll toggle reads a previously-saved scroll choice back on a fresh mount, instead of defaulting to fit (source: `baseline.json`)
- `web/src/markdown/index.dom.test.tsx`: <Markdown> table fit/scroll toggle keyboard: Enter on the focused toggle activates it, same as a pointer click (source: `baseline.json`)
- `web/src/markdown/index.dom.test.tsx`: <Markdown> table fit/scroll toggle a table with explicit column widths (folio-table-sized) keeps them and never gets a toggle (source: `baseline.json`)
- `web/src/markdown/tableFit.test.ts`: readTableScrollOverrides / writeTableScrollOverrides reads back exactly what was written, round-tripped through JSON (source: `baseline.json`)
- `web/src/markdown/tableFit.test.ts`: readTableScrollOverrides / writeTableScrollOverrides returns an empty set for a page with nothing stored (source: `baseline.json`)
- `web/src/markdown/tableFit.test.ts`: readTableScrollOverrides / writeTableScrollOverrides returns an empty set instead of throwing on corrupt JSON (source: `baseline.json`)
- `web/src/markdown/tableFit.test.ts`: readTableScrollOverrides / writeTableScrollOverrides is scoped per page id — writing one page does not touch another (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — views renders the saved views as tabs and selects the first (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — views applies the second view’s filter and hidden columns on switch (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — draft (spec §5) shows no save buttons until the view is actually changed (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — draft (spec §5) turning a filter into a draft offers Save / Save as new, and does not touch the saved view (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — draft (spec §5) resetting the draft removes it and hides the buttons again (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — draft (spec §5) a viewer keeps the draft but is offered no way to save it (spec §12) (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — panels and search counts hidden columns on the Hide button (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — panels and search counts only COMPLETE filter rules (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — panels and search narrows the rows via the global search box (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — panels and search search is diacritic- and case-insensitive (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — panels and search shows the "nothing found" state rather than an empty grid with no explanation (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — panels and search reports shown-of-total row counts (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — role gating (spec §12) passes readOnly to the grid and hides the add buttons for a viewer (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — role gating (spec §12) an editor gets the add buttons and an editable grid (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — rows adds a row through the toolbar (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — rows locks row add/remove while a sort is active (spec §4) (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — rows opens the row detail panel on a deep link and shows every column, hidden ones included (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — controlled mode (wave 3 seam) emits patches to onPatch instead of mutating its own state (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — controlled mode (wave 3 seam) emits a columns:create patch carrying the type picked at creation (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — adding a column with its type (owner request) offers all nine types in one place (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — adding a column with its type (owner request) takes a name in the same popover, with no modal round-trip (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — adding a column with its type (owner request) Enter in the name field commits the default text type (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — adding a column with its type (owner request) seeds a `status` column with the spec §3 preset instead of an empty list (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — adding a column with its type (owner request) a `select` column starts with an empty, editable option list (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — adding a column with its type (owner request) never collides ids with an existing column (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — column width (spec §5: per view, via the draft) a resize becomes a view DRAFT, not a silent write to the shared view (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — column width (spec §5: per view, via the draft) saving the draft is what writes the width to the view (source: `baseline.json`)
- `web/src/tables/TablePage.test.tsx`: TablePage — column width (spec §5: per view, via the draft) resetting the draft puts the width back (source: `baseline.json`)
- `web/src/app/auth/SettingsDialog.test.tsx`: SettingsDialog (round 28) opens from the user menu and shows all five personal controls (source: `baseline.json`)
- `web/src/app/auth/SettingsDialog.test.tsx`: SettingsDialog (round 28) PATCHes the trimmed name and updates the menu label and avatar initials without a reload (source: `baseline.json`)
- `web/src/app/auth/SettingsDialog.test.tsx`: SettingsDialog (round 28) does not PATCH when the name is unchanged after trimming (source: `baseline.json`)
- `web/src/app/auth/SettingsDialog.test.tsx`: SettingsDialog (round 28) rejects an empty (or whitespace-only) name client-side: no PATCH, a toast, and the saved name back in the field (source: `baseline.json`)
- `web/src/app/auth/SettingsDialog.test.tsx`: SettingsDialog (round 28) Escape in a field reverts that field only — the dialog itself stays open (source: `baseline.json`)
- `web/src/app/auth/SettingsDialog.test.tsx`: SettingsDialog (round 28) reverts and toasts when the server refuses the name (source: `baseline.json`)
- `web/src/app/auth/SettingsDialog.test.tsx`: SettingsDialog (round 28) keeps the username 409 path working now that the field lives in the dialog (source: `baseline.json`)
- `web/src/app/auth/UserMenu.assistantAnalytics.test.tsx`: UserMenu: Assistant analytics item shows it to a space admin whose access query succeeds, next to the assistant settings (no Administration heading) (source: `baseline.json`)
- `web/src/app/auth/UserMenu.assistantAnalytics.test.tsx`: UserMenu: Assistant analytics item hides it when the access query is refused (403) (source: `baseline.json`)
- `web/src/app/auth/UserMenu.assistantAnalytics.test.tsx`: UserMenu: Assistant analytics item shows it to an instance admin without asking the access endpoint (source: `baseline.json`)
- `web/src/app/assistant/AssistantFeedback.test.tsx`: assistant answer feedback rates an answer, then clears it by clicking the active button again (source: `baseline.json`)
- `web/src/app/assistant/AssistantFeedback.test.tsx`: assistant answer feedback switches from 👍 to 👎 in one click (source: `baseline.json`)
- `web/src/app/assistant/AssistantFeedback.test.tsx`: assistant answer feedback rolls the rating back and shows a toast when saving fails (source: `baseline.json`)
- `web/src/app/assistant/AssistantFeedback.test.tsx`: assistant answer feedback shows the privacy note near the input (source: `baseline.json`)
- `web/src/app/assistant/AssistantFeedback.test.tsx`: assistant survey is not shown when the conversation has no surveyDue (source: `baseline.json`)
- `web/src/app/assistant/AssistantFeedback.test.tsx`: assistant survey is not shown when surveyDue points at an older answer than the last message (source: `baseline.json`)
- `web/src/app/assistant/AssistantFeedback.test.tsx`: assistant survey posts "Yes" and thanks the user (source: `baseline.json`)
- `web/src/app/assistant/AssistantFeedback.test.tsx`: assistant survey posts "Not now" as skipped and hides the card without a thank-you (source: `baseline.json`)
- `web/src/app/assistant/AssistantFeedback.test.tsx`: assistant survey sends the answer at once, then the comment as a second POST for the same message (source: `baseline.json`)
- `web/src/app/assistant/AssistantFeedback.test.tsx`: assistant survey lets the user skip the comment after "No" (source: `baseline.json`)
- `web/src/app/assistant/AssistantFeedback.test.tsx`: assistant survey keeps the card for a survey that becomes due on a later answer (source: `baseline.json`)
- `web/src/app/assistant/AssistantPanel.locale.test.tsx`: AssistantPanel mode switch labels renders en labels (source: `baseline.json`)
- `web/src/app/assistant/AssistantPanel.locale.test.tsx`: AssistantPanel mode switch labels renders uk labels (source: `baseline.json`)
- `web/src/app/assistant/AssistantSettingsModal.policy.test.tsx`: AssistantSettingsModal under the personal-key policy hides the key form and explains the shared key when personal keys are disabled (source: `baseline.json`)
- `web/src/app/assistant/AssistantSettingsModal.policy.test.tsx`: AssistantSettingsModal under the personal-key policy shows the key form when personal keys are allowed (source: `baseline.json`)
- `web/src/app/files/replaceFile.dom.test.tsx`: tree row menu offers the item on a pptx and a pdf row, not on a document row (source: `baseline.json`)
- `web/src/app/files/replaceFile.dom.test.tsx`: tree row menu shows no row menu at all to a viewer (source: `baseline.json`)
- `web/src/app/files/replaceFile.dom.test.tsx`: tree row menu uploads the chosen file to the page, refreshes the tree, and offers an Undo that restores the replaced version (source: `baseline.json`)
- `web/src/app/files/replaceFile.dom.test.tsx`: tree row menu says so when the new file is identical to the current one, and offers no Undo (source: `baseline.json`)
- `web/src/app/files/replaceFile.dom.test.tsx`: page header has the button on a file page for an editor, and the file picker takes all four types (source: `baseline.json`)
- `web/src/app/files/replaceFile.dom.test.tsx`: page header has no button for a viewer, nor on a page that is not a file (source: `baseline.json`)
- `web/src/app/files/replaceFile.dom.test.tsx`: drop target on the open file page asks «Replace with …?» after a drop, uploads only on confirm, and mentions the extension change (source: `baseline.json`)
- `web/src/app/files/replaceFile.dom.test.tsx`: drop target on the open file page does not upload when the confirmation is cancelled (source: `baseline.json`)
- `web/src/app/files/replaceFile.dom.test.tsx`: drop target on the open file page refuses a file of an unsupported type with a message and no dialog (source: `baseline.json`)
- `web/src/app/files/replaceFile.dom.test.tsx`: drop target on the open file page does nothing for a viewer (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.localGraph.test.tsx`: OutlinePanel — local graph section shows the local graph of the page at depth 1, even with no headings; depth buttons refetch; it can be hidden (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.localGraph.test.tsx`: OutlinePanel — local graph section labels the depth buttons: a visible "Depth" and a tooltip per button (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.localGraph.test.tsx`: OutlinePanel — local graph section collapses from its header, remembered globally (another page, another space): no canvas and no request while collapsed (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.localGraph.test.tsx`: OutlinePanel — local graph section sends the tree-structure setting (on by default, off when the space turned it off) (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.localGraph.test.tsx`: OutlinePanel — local graph section a page whose only neighbour is its parent (a tree edge) is not "empty"; with no neighbour at all the hint says how to get links (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.localGraph.test.tsx`: OutlinePanel — local graph section a page of another space is labelled with its space and opens there (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.localGraph.test.tsx`: OutlinePanel — local graph section renders nothing on a surface without a space when there is nothing to outline (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — <1100px floating trigger + overlay drawer (Round 22) opens an overlay drawer listing every heading when the floating trigger is clicked (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — <1100px floating trigger + overlay drawer (Round 22) clicking a heading in the drawer scrolls to it and closes the drawer (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — <1100px floating trigger + overlay drawer (Round 22) closes on Escape (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — <1100px floating trigger + overlay drawer (Round 22) closes when the backdrop is clicked (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — Notes section renders no Notes section at all when the page has no callouts/checklist items (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — Notes section renders the panel — with a Notes section, no Outline entries — for a page with entries but no headings (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — Notes section hides completed checklist items by default but shows a done/total counter (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — Notes section clicking a note entry hands off to scrollActiveEditorToOffset first (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — Notes section falls back to the data-note-index DOM lookup when the editor reports it did not handle it (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — Notes section independent toggles a hidden outline leaves the notes in place and gives an icon to bring it back (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — Notes section independent toggles hidden notes leave the outline in place and give an icon to bring them back (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — Notes section independent toggles both hidden — a rail of two icons stays (source: `baseline.json`)
- `web/src/app/outline/OutlinePanel.test.tsx`: OutlinePanel — Notes section independent toggles a page without headings shows the notes alone, without an empty outline (source: `baseline.json`)
- `web/src/app/onboarding/Onboarding.test.tsx`: Onboarding — a first run (no space yet) is what the root route shows when there is no space at all (source: `baseline.json`)
- `web/src/app/onboarding/Onboarding.test.tsx`: Onboarding — a first run (no space yet) walks choice -> features -> Folio AI, then creates the space and the chosen page and opens it (source: `baseline.json`)
- `web/src/app/onboarding/Onboarding.test.tsx`: Onboarding — a first run (no space yet) opens a first DOCUMENT ready to type in — through router state, never the URL (source: `baseline.json`)
- `web/src/app/onboarding/Onboarding.test.tsx`: Onboarding — a first run (no space yet) names the space by default when the field is left empty (source: `baseline.json`)
- `web/src/app/onboarding/Onboarding.test.tsx`: Onboarding — a first run (no space yet) goes back a step without losing the choice (source: `baseline.json`)
- `web/src/app/onboarding/Onboarding.test.tsx`: Onboarding — a first run (no space yet) a retry after the page failed reuses the space that was already made (source: `baseline.json`)
- `web/src/app/onboarding/Onboarding.test.tsx`: Onboarding — a first run (no space yet) offers to connect an existing Git repository instead (source: `baseline.json`)
- `web/src/app/onboarding/Onboarding.test.tsx`: Onboarding — the tour at /welcome, with spaces already there makes no space: the page goes into the one the person was last in (source: `baseline.json`)
- `web/src/app/onboarding/Onboarding.test.tsx`: Onboarding — the tour at /welcome, with spaces already there "Skip" just leaves, creating nothing (source: `baseline.json`)
- `web/src/app/onboarding/Onboarding.test.tsx`: Onboarding — the tour at /welcome, with spaces already there someone who can only read sees the tour and ends with "Go to Folio" (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PropertiesPanel is collapsed by default, counts the editable properties, opens on click and remembers it per space (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PropertiesPanel renders an editor per type and sends the WHOLE editable map in one PUT, with the etag (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PropertiesPanel Esc puts the old value back and sends nothing; tag chips are normalized when added (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PropertiesPanel shows a Folio key with a foreign value read-only, with a badge, and still sends it back unchanged (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PropertiesPanel is read-only for a viewer: no editors, no add button (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PropertiesPanel on a 409 stops editing, shows the reload prompt, and Reload reads the front matter again (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PropertiesPanel reading mode: an editor of the page gets values only — no editors, no add, no remove, no type picker (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PagePropertiesPopover (tables, forms, boards, files) puts the toggle in the header, closed, and takes no room in the page (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PagePropertiesPopover (tables, forms, boards, files) says "Add property" when the page has none and the user may edit; a reader sees no toggle (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PagePropertiesPopover (tables, forms, boards, files) opens a popover under the toggle with the editors; a save sends the page's own keys only (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PagePropertiesPopover (tables, forms, boards, files) closes on Escape (focus back on the toggle), on a click outside, and on the toggle itself (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PagePropertiesPopover (tables, forms, boards, files) Escape inside a field only cancels that edit and keeps the popover open (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PagePropertiesPopover (tables, forms, boards, files) is read-only without edit rights, and shows nothing at all on a page without properties (source: `baseline.json`)
- `web/src/app/properties/PropertiesPanel.test.tsx`: PagePropertiesPopover (tables, forms, boards, files) renders where it stands without a shell, and nothing while the shell's slot is not mounted yet (source: `baseline.json`)
- `web/src/app/properties/propertiesLive.test.tsx`: applyPagePropertiesFrame refetches a cached page whose etag moved; skips the same etag, a page not open here and a malformed frame (source: `baseline.json`)
- `web/src/app/properties/propertiesLive.test.tsx`: applyPagePropertiesFrame waits for a save of that page in flight, then refetches once it ends (source: `baseline.json`)
- `web/src/app/properties/propertiesLive.test.tsx`: applyPagePropertiesFrame a space-wide frame re-reads every open properties panel; base views of THAT space refresh once, after a short delay (source: `baseline.json`)
- `web/src/app/properties/propertiesLive.test.tsx`: the panel, live another user's change shows up without a reload; this tab's own save does not refetch (source: `baseline.json`)
- `web/src/app/properties/propertiesLive.test.tsx`: the panel, live never overwrites a field being typed into: the hint says what changed, Enter keeps ours, other keys merge (source: `baseline.json`)
- `web/src/app/properties/propertiesLive.test.tsx`: the panel, live Esc on a field changed meanwhile takes the other value (source: `baseline.json`)
- `web/src/app/properties/propertiesLive.test.tsx`: the panel, live a field with focus but no edit simply shows the new value (source: `baseline.json`)
- `web/src/app/properties/propertiesLive.test.tsx`: the panel, live a property removed by someone else while it is being edited stays, says so, and Enter puts it back (source: `baseline.json`)
- `web/src/app/properties/propertiesLive.test.tsx`: status in a light-footprint space is an ordinary text property: `doing` is editable, not foreign, no draft/published/archived picker (source: `baseline.json`)
- `web/src/app/properties/propertiesLive.test.tsx`: status in a light-footprint space even `draft` there is plain text (source: `baseline.json`)
- `web/src/app/properties/propertiesLive.test.tsx`: status in a light-footprint space in a native space (status among folioKeys) the draft/published/archived picker stays (source: `baseline.json`)
- `web/src/app/public/PublicAskPanel.test.tsx`: <PublicAskPanel> is a header button that toggles the chat sheet, and remembers the open state for the tab (source: `baseline.json`)
- `web/src/app/public/PublicAskPanel.test.tsx`: <PublicAskPanel> streams the answer into the chat and remembers the conversation (source: `baseline.json`)
- `web/src/app/public/PublicAskPanel.test.tsx`: <PublicAskPanel> restores the remembered conversation when opened, and forgets one the server no longer knows (source: `baseline.json`)
- `web/src/app/public/PublicAskPanel.test.tsx`: <PublicAskPanel> says so when the visitor is rate limited, and gives the question back (source: `baseline.json`)
- `web/src/app/switcher/QuickSwitcher.test.tsx`: QuickSwitcher — search v2 lists the operators while nothing is typed and while the query holds one, and a click types the operator in (source: `baseline.json`)
- `web/src/app/switcher/QuickSwitcher.test.tsx`: QuickSwitcher — search v2 opens with the query it is given, searches it, and shows each hit with its kind icon and tag chips (source: `baseline.json`)
- `web/src/app/switcher/QuickSwitcher.test.tsx`: QuickSwitcher — search v2 lists a hit of every page kind, none dropped (a board / PDF / Office page found by its property tag) (source: `baseline.json`)
- `web/src/app/switcher/QuickSwitcher.test.tsx`: QuickSwitcher — search v2 puts saved searches first on an empty query, runs one on click, and deletes one after a confirm (source: `baseline.json`)
- `web/src/app/switcher/QuickSwitcher.test.tsx`: QuickSwitcher — search v2 saves the current search by name, pinned to the space (source: `baseline.json`)
- `web/src/app/timer/chime.test.ts`: the end-of-timer chime stays silent and says so while the browser has not allowed audio yet (source: `baseline.json`)
- `web/src/app/timer/chime.test.ts`: the end-of-timer chime rings four notes once audio is unlocked by a gesture (source: `baseline.json`)
- `web/src/app/timer/chime.test.ts`: the end-of-timer chime the first click anywhere unlocks the audio, and the listeners then go away (source: `baseline.json`)
- `web/src/app/timer/chime.test.ts`: the end-of-timer chime the mute switch is respected and persists (source: `baseline.json`)
- `web/src/app/timer/chime.test.ts`: the end-of-timer chime a browser without Web Audio does not throw (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor local draft writes nothing for an untouched form (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor local draft autosaves every edit (debounced) including fields (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor local draft offers the draft on reopen, restores it on request and keeps editing from there (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor local draft does not overwrite the offered draft while the banner is up (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor local draft discarding the offered draft removes it (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor local draft warns when the saved form changed after the draft was started (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor local draft removes the draft after a successful Save (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor local draft keeps the draft when Save fails (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor local draft keeps drafts apart per form page and per user (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor leaving with unsaved changes registers a beforeunload warning only while the form has unsaved changes (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor leaving with unsaved changes closes straight away when nothing changed (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor leaving with unsaved changes asks before closing with changes (Cancel) and offers keep-editing / keep-draft / discard (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor leaving with unsaved changes asks before closing with changes (X) and offers keep-editing / keep-draft / discard (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor leaving with unsaved changes asks before closing with changes (Escape) and offers keep-editing / keep-draft / discard (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor leaving with unsaved changes "Close, keep draft" closes and leaves the draft in storage (source: `baseline.json`)
- `web/src/app/routes/FormDefinitionEditor.test.tsx`: FormDefinitionEditor leaving with unsaved changes "Discard changes" closes and removes the draft for good (source: `baseline.json`)
- `web/src/app/routes/TablePageView.test.tsx`: PageContent — kind === "table" mounts the data-table surface instead of the prose editor (source: `baseline.json`)
- `web/src/app/routes/TablePageView.test.tsx`: PageContent — kind === "table" runs CONTROLLED off the CRDT: an edit becomes a patch, and does NOT mutate local state (source: `baseline.json`)
- `web/src/app/routes/TablePageView.test.tsx`: PageContent — kind === "table" CONTROL: the same render of a doc page does get the prose editor and the outline (source: `baseline.json`)
- `web/src/app/routes/TablePageView.test.tsx`: PageContent — kind === "table" recovers the page identity from GET /api/tables/:id when the page endpoint 400s (source: `baseline.json`)
- `web/src/app/routes/TablePageView.test.tsx`: PageContent — kind === "table" surfaces the original page error when the fallback is not a table either (source: `baseline.json`)
- `web/src/app/routes/TablePageView.test.tsx`: PageContent — ?row= deep link (spec §11) opens the row panel for the row named in the query string (source: `baseline.json`)
- `web/src/app/routes/TablePageView.test.tsx`: PageContent — ?row= deep link (spec §11) does not open a panel — and says so — when the linked row is gone (source: `baseline.json`)
- `web/src/app/routes/TablePageView.test.tsx`: PageContent — ?row= deep link (spec §11) drops the active view’s filters when the linked row is filtered out of it (source: `baseline.json`)
- `web/src/app/routes/TablePageView.test.tsx`: SharedPageView — a shared table (spec §12/§17.11) gives a `view` token a read-only grid (source: `baseline.json`)
- `web/src/app/routes/TablePageView.test.tsx`: SharedPageView — a shared table (spec §12/§17.11) gives an `edit` token a writable grid (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.live.test.tsx`: PageTree — live refresh from the /events socket a tree frame for the visible space shows a page created elsewhere, with no reload and no focus change (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.live.test.tsx`: PageTree — live refresh from the /events socket refetches only the space the frame names (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.live.test.tsx`: PageTree — live refresh from the /events socket a burst of frames is one refetch (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.live.test.tsx`: PageTree — live refresh from the /events socket a frame whose counter is lower than the ones before (the server restarted, its counter began again) still refreshes (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.live.test.tsx`: PageTree — live refresh from the /events socket many signals one after another over a long session each reach the server (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.live.test.tsx`: PageTree — live refresh from the /events socket ignores frames it does not understand and frames that name no space (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.live.test.tsx`: PageTree — live refresh from the /events socket does not disturb a rename in progress: the typed text and the focus survive the refetch (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.live.test.tsx`: PageTree — live refresh from the /events socket a socket that comes back after a break refetches each tree somebody is looking at exactly once (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree drag and drop makes page rows draggable but never a folder pseudo-node (it has no page id to move) (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree drag and drop drops a row after its neighbour as a plain swap of the two order values, with no move request (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree drag and drop drops a row INTO a folder as one move plus the orders that append it there (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree drag and drop refuses a drop into the dragged page's own subtree — no request at all (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree drag and drop refuses a drop onto the dragged row itself (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree drag and drop accepts a legal drop by preventing the dragover default (what turns the row into a drop target) (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree drag and drop surfaces a failed drop as a toast and refetches the tree, so nothing is left showing a position the server does not have (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree drag and drop keeps the accessible path: Move up / Move down / Move are still in the row menu (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree — Duplicate in the row menu asks the server for a copy next to the page, named apart from the original (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree — Duplicate in the row menu a folder without a page of its own has nothing to duplicate — no menu at all (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree — "+" creates a real child a leaf page gets its child in its OWN same-named folder, not beside itself (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree — "+" creates a real child a nested leaf page gets a folder nested next to it (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree — "+" creates a real child a directory index page is unchanged — its children ARE its directory (source: `baseline.json`)
- `web/src/app/sidebar/PageTree.test.tsx`: PageTree — refetches on window focus (picks up changes made elsewhere) shows a page restored from trash in another tab once this tab regains focus, with no manual refetch (source: `baseline.json`)
- `web/src/app/sidebar/TagsSection.test.tsx`: buildTagTree nests by "/", gives a parent nobody tagged no count, and sorts siblings (source: `baseline.json`)
- `web/src/app/sidebar/TagsSection.test.tsx`: TagsSection lists tags as a collapsed tree with counts and opens a tag in the switcher on click (source: `baseline.json`)
- `web/src/app/sidebar/TagsSection.test.tsx`: TagsSection renames a tag from the row menu: the dialog posts {from, to} and the toast reports changed and skipped pages (source: `baseline.json`)
- `web/src/app/sidebar/TagsSection.test.tsx`: TagsSection offers no rename to a viewer (source: `baseline.json`)
- `web/src/app/sidebar/treeReveal.test.tsx`: ancestorIds walks from the outermost ancestor to the parent (source: `baseline.json`)
- `web/src/app/sidebar/treeReveal.test.tsx`: the tree shows bases and canvases as rows with their own icons (source: `baseline.json`)
- `web/src/app/sidebar/treeReveal.test.tsx`: reveal request expands every ancestor of the page and scrolls its row into view (source: `baseline.json`)
- `web/src/app/sidebar/treeReveal.test.tsx`: reveal request waits for the tree to hold the page, and ignores another space (source: `baseline.json`)
- `web/src/diagrams/libraries/libraryPersistence.test.ts`: folioLibraryAdapter load() with nothing saved yet returns exactly the bundled presets (source: `baseline.json`)
- `web/src/diagrams/libraries/libraryPersistence.test.ts`: folioLibraryAdapter save() then load() round-trips a user-added item alongside the presets (source: `baseline.json`)
- `web/src/diagrams/libraries/libraryPersistence.test.ts`: folioLibraryAdapter re-saving the full merged set (as useHandleLibrary does on every library edit) never duplicates a preset (source: `baseline.json`)
- `web/src/diagrams/libraries/libraryPersistence.test.ts`: folioLibraryAdapter a user library edit that drops one preset item does not resurrect it via load() re-merging it back in from the bundle (source: `baseline.json`)
- `web/src/diagrams/libraries/libraryPersistence.test.ts`: folioLibraryAdapter load() tolerates corrupt JSON in the storage key (falls back to presets only) (source: `baseline.json`)
- `web/src/diagrams/libraries/libraryPersistence.test.ts`: folioLibraryAdapter load() tolerates a non-array value in the storage key (source: `baseline.json`)
- `web/src/diagrams/libraries/libraryPersistence.test.ts`: folioLibraryAdapter when localStorage.setItem throws (quota exceeded / disabled storage) save() does not throw (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: isDirty is false for an untouched copy (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: isDirty is true once a filter rule is added (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: isDirty ignores name and icon — those are shared edits, not draftable (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: saveDraft / loadDraft round-trips the draftable slice (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: saveDraft / loadDraft keys drafts per page AND per view, so they do not collide (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: saveDraft / loadDraft clears the entry when the draft matches the saved view (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: saveDraft / loadDraft drops a persisted draft that is no longer different from the view (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: saveDraft / loadDraft returns null on malformed JSON instead of throwing (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: saveDraft / loadDraft survives localStorage being unavailable (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: saveDraft / loadDraft does not throw when the store rejects a write (quota) (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: saveDraft / loadDraft clearDraft removes the entry (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: makeView creates an empty view with no filters or sorting (source: `baseline.json`)
- `web/src/tables/views/viewDraft.test.ts`: makeView copies a source view without sharing its arrays (source: `baseline.json`)
- `server/gitTree.test.ts`: TTL: a cache entry auto-expires and its temp clone directory is actually removed from disk (source: `baseline-full-interrupted.txt`)
- `server/gitMerge.test.ts`: a real conflict returns { conflict: true } (source: `baseline-full-interrupted.txt`)
- `server/gitMerge.test.ts`: a failed merge WITHOUT a conflict throws the real git error and does not pretend to be a conflict (source: `baseline-full-interrupted.txt`)
- `server/gitMerge.test.ts`: creates the merge commit on behalf of Folio instead of "Committer identity unknown" (source: `baseline-full-interrupted.txt`)
- `server/gitMerge.test.ts`: the working tree matches the remote, backupRef contains the conflict markers (source: `baseline-full-interrupted.txt`)
- `server/obsidianVault.test.ts`: a repository with .obsidian/ is detected, connected as light footprint, and nothing is written into it (source: `baseline-full-interrupted.txt`)
- `server/connectGit.test.ts`: a NON-empty remote 409s for the space admin too, and the space stays local (source: `baseline-full-interrupted.txt`)
- `server/canvasPages.test.ts`: converts to a new board in one commit by the caller; the canvas stays byte for byte (source: `baseline-full-interrupted.txt`)

## Round 1 record

This section is historical. Use the round 2 status above for current choices,
source and acceptance. Its old incomplete-work list does not describe this
branch after round 2.

# Authorization layer 2 report

Status: blocked on application integration and acceptance. Do not merge or release this work.

## Commits and working tree

- `023afd646f7220d46531a833d1c48f39e75e22c6`: append-only storage and transaction state. Not pushed.
- The remaining server, client, documentation, and existing-test changes are uncommitted.
- The first combined commit attempt was rejected by the global file-size hook. It requires splits of edited files above 5,000 estimated tokens. The hook prohibits skipping verification or shortening names and comments to bypass the limit. The affected files included `server/canvasPages.test.ts`, `server/mcp.ts`, `server/mcpTagsProperties.test.ts`, `server/propertiesNonDoc.test.ts`, `server/tags.ts`, and `shared/contracts.ts`. The final staged-size check returned exit 1 for five files: `server/canvasPages.test.ts`, `server/mcp.ts`, `server/mcpTagsProperties.test.ts`, `server/propertiesNonDoc.test.ts`, and `server/tags.ts`. The shared page contract now passes after removal of its obsolete client-id definition. The index was then unstaged without changing file content.
- The selected session runs `gpt-6.1-sol` with `model_reasoning_effort=high`, verified from its process arguments. No model override or sub-agent ran.
- No push, new worktree, Bend proof, or write under `~/vaults/` occurred.
- The unchanged repository secret-scan hook launched its default 32 scan jobs during the foundation commit. This exceeded the brief's requested job cap; the hook then reported zero findings. Gate workers and Vitest were capped at two. No hook configuration was changed.
- Keep this worktree and branch. They contain unpushed work and this required uncommitted report.

## Acceptance

| Command | Result | Exact output |
| --- | --- | --- |
| `npm run gate:authz-http` | Exit 0 | `PASS: 3251/3251 cases agree, 727 not run (seed 20261020)` |
| `npm run gate:authz-http -- --self-check` | Exit 0 | `PASS: self-check` |
| `npm run gate:authz -- --jobs 2 --seed 4242` | Exit 0 | `PASS: 11886/11886 cases agree (closed 257, generated 11629, seed 4242)` |
| `npm run typecheck` | Exit 0 on the latest code snapshot | `> tsc -p tsconfig.json --noEmit && tsc -p tsconfig.node.json --noEmit` |
| `npm test -- --maxWorkers 2` | Exit 1 against disposable Postgres and Redis | `Tests  802 failed \| 4439 passed \| 298 skipped (5539)` |
| `bash e2e/auth/run.sh` | Exit 1; count threshold met and item 14 passes | `Tests  3 failed \| 64 passed (67)` |

The final-source HTTP rerun returned exit 0 after 75 server resets. It matched
all 3,251 executed cases; 727 cases were not run. Its Compose project was
`folio-http-gate-55833-6476e4ab`. The source stayed unchanged during this run.
The evaluator and frozen gate code are unchanged. This proves only the commands
and views that the gate could express. The final command output is
`e2e/authz-http/artifacts/layer2/http-final.txt`; hashes of changed source files
are in `source-files.sha256` beside it.

Self-check results:

- `reference: 0/3251 mismatches (as required)`
- `permit-all: 74/952 mismatches (as required)`
- `mutant:viewer-comments: 17/3251 mismatches (as required)`
- `mutant:expiry-inclusive: 1/3251 mismatches (as required)`

Reports: `e2e/authz-http/artifacts/report.md`, `e2e/authz-http/artifacts/self-check.md`, and `e2e/authz/artifacts/report.md`.

The first smoke failure is retained as `e2e/authz-http/artifacts/layer2-first-red.md` and `layer2-first-red.json`. Better Auth called its user-create hook before assigning an id. The initial adapter tried to store an undefined id. The adapter now assigns a UUID before kernel admission. The old user route also returned 404 before the kernel could return `Invalid`; that pre-check is removed. Subsequent smoke runs passed.

One full run stopped at reset 62 during an edit that introduced the live-session module before its store export existed. That run has no acceptance verdict. The later full run completed and passed.

## Application-suite failure evidence

The full application run ended with:

```text
Test Files  130 failed | 308 passed | 2 skipped (440)
     Tests  802 failed | 4439 passed | 298 skipped (5539)
  Duration  1229.62s
```

The log is `e2e/authz-http/artifacts/layer2/application-tests.txt`.
The command was `npm test -- --maxWorkers 2`, with DATABASE_URL and REDIS_URL
set to disposable local services. Later session/OAuth and offline persistence
fixes have typecheck coverage, but the full application suite has not been
rerun after those fixes.

Observed failures include raw-user and ACL fixtures that do not create kernel
users or nodes; missing default space home pages; old invitation and membership
expectations; and incomplete import, trash, and application route integration.
The log also contains Node 25 DOM-environment errors
(`TypeError: localStorage.getItem is not a function`) and old persistence/provider
mocks without the new flush/disconnect calls. These categories do not explain
or dismiss all 802 failures. An independent fixture and integration review is
still required. No assertions were weakened after this run.

A focused unchanged DOM suite passed with Node's experimental web storage
disabled:

```sh
NODE_OPTIONS=--no-experimental-webstorage npx vitest run web/src/diagrams/BoardCanvas.test.tsx --maxWorkers 2
```

Exit 0: `Test Files  1 passed (1)` and `Tests  30 passed (30)`.
This confirms an environment cause for that suite only. It does not resolve the
other application failures. The log is `e2e/authz-http/artifacts/layer2/dom-check.txt`.

## Sign-in gate and contract conflicts

The final-source sign-in rerun returned exit 1:

```text
Test Files  2 failed | 3 passed (5)
     Tests  3 failed | 64 passed (67)
```

Item 14 passed: `configured-tenant SSO provisions once with everyone and no admin rights`.
Items 12 (disabled OAuth access and refresh) and 28 (refresh replay revokes the
whole grant) also passed. The earlier 61/67 RED is retained beside the final
output. Its real defects were missing policy fields on Better Auth get-session,
refresh admission while disabled, and rollback of replay revocations on an OAuth
error response. The source retains stored OAuth credentials while disabled,
as contract decision 8 requires. The sign-in gate does not prove OAuth reuse
after enable.

The final failures are:

- Item 05: `only instance admin can create invitations`.
- Item 32: `sign-out closes an open collaboration socket`.
- Item 32: `disable closes an open collaboration socket`.

Each fails before the target assertion, in `socketPage(member)`, with
`create socket space: expected 2xx, got 403`. The fixture expects an ordinary
invited member to create a space. Rule 30 and the frozen layer 2 contract require
space-creator authority. The correct kernel response for this fixture is 403.
Recommendation: an independent gate author should create these fixture spaces
as an authorized creator, then grant the member access. The frozen gate is
unchanged. These results do not prove the two collaboration-close assertions.
No reset timeout occurred in this rerun. The required threshold of at least
62/67 is met, but the command itself remains RED.

## Changes

- Migration 051 stores kernel records, stable subject ids, node parents and Git paths, and actor-scoped retry answers.
- A serialized transaction applies the unchanged kernel before appending an event. It commits database changes before publishing memory state. Rejected commands roll back their event, id, and domain writes.
- Startup replays each stored command and refuses an invalid log. The deployment remains single-replica.
- The frozen HTTP routes, status/reason mapping, wire ids, anonymous reads, share-link reads, and SCIM bearer channel are implemented.
- Better Auth admission joins the kernel transaction. Invitations carry node grants. New users get `everyone` membership through `FirstSignIn`.
- Personal tokens and MCP OAuth connections map to kernel agents. Token identity is checked against the current owner status and revocation state.
- Page creation rejects every explicit client id. Retry answers are persistent and scoped to the user or agent actor.
- List SQL uses kernel-selected ids before ranking and counting. Agent identity is retained for search and file-policy calls.
- Collaborative sockets use kernel roles and watch committed changes and link deadlines. Notification sockets watch user status. The sign-in gate proved notification closure on sign-out and disable. Its collaboration-close fixtures failed before opening their sockets; collaboration revocation and expiry remain unproved.
- The offline client copies the Yjs history to the server-id room, changes open providers, remaps children and dirty entries, updates cached ids (including canvas file-card references), and changes the URL.

## Existing tests changed

No new test was authored. The frozen `e2e/authz-http/`, `e2e/authz/`, and `e2e/auth/` tests are unchanged.

Removed:

- `server/access/routes.test.ts` and `server/access/accessBoundary.test.ts`: their old access routes and SQL policy are removed by the brief.
- `server/inviteExisting.test.ts`: the old accept-existing membership path is removed. The frozen contract admits new accounts through `FirstSignIn`.
- One test in `server/offlineCreate.test.ts`, named `storage.createPage itself refuses to stamp an id twice`: storage no longer accepts client ids or implements that collision path. Other old offline tests remain and may require an independent revision.

Changed fixtures or imports:

- `server/adminPatGuard.test.ts`: remove cases for deleted access routes; invitation fixtures use grants.
- `server/demo.test.ts`: remove the deleted bulk-access case and registration; invitation fixtures use grants.
- `server/invites.test.ts`: invitation fixtures and stored-field checks use node grants.
- `web/src/app/offline/syncEngine.test.ts`: fixture requests use retryKey; the location fixture supplies the browser location needed by navigation code. No id-swap assertions were added.
- Imports now point to the kernel-backed visibility module in `server/appLinks.test.ts`, `server/bases/bases.test.ts`, `server/canvasPages.test.ts`, `server/freeNameRename.test.ts`, `server/mcpTagsProperties.test.ts`, `server/propertiesNonDoc.test.ts`, `server/propertiesVaultStatus.test.ts`, `server/spaceFiles.test.ts`, and `server/tagLifecycle.test.ts`.

## Parked decisions and incomplete work

1. The commit hook requires file splits beyond the authorization change. The required refactor remains outside this implementation batch. No hook was bypassed.
2. Browser verification needs the visible browser extension connected. AUX reports `controller ready, extension disconnected`. The browser verification guide says: “Any other result stops work that needs the visible or logged-in browser.” No hidden browser was used.
3. Existing application fixtures insert users and ACL rows directly. They do not create kernel users, nodes, or grants. The legacy suite must be assessed independently; do not make production accept old ACL rows to turn those fixtures green.
4. Git imports, external Git moves, and trash restoration need a complete node-registration and parent-change path. The frozen HTTP gate does not exercise these operations. The current repository-import create route refuses a repoUrl. This is incomplete application behavior, not a passing implementation of imports.
5. Existing administration and share dialogs still call some removed API routes. A contract-based UI update remains. Do not restore the removed server ACL routes as a fallback.
6. Filesystem writes cannot participate in a PostgreSQL commit. The database event and node writes are atomic, but a file failure or database commit failure can leave files and policy out of step. Recovery and fault-injection coverage remain.
7. User deletion currently disables the account record and writes the kernel tombstone. Retention, email reuse, and invitation retention after issuer deletion need an explicit domain decision before physical account deletion.
8. The offline id swap needs an independent browser gate, including edits during create, parent-child creates, lost responses, reloads during the swap, persistence failure, dirty queues, query caches, open URLs, and canvas references. A passing HTTP gate does not prove it.

## Cleanup

The test runner removed the final HTTP and sign-in Compose projects. The
application-suite Postgres and Redis containers were stopped and removed.
The original empty `data/repos` directory is restored. Final container
queries found none of the owned HTTP, sign-in, or application-test containers.
The process inventory found no test server or test runner. Existing agent/MCP
processes were left running. `wt mine` listed no worktree created by this pane.
This assigned worktree remains on `feat/authz-wire`, with the unpushed
foundation commit and uncommitted changes. No pane, image, dependency tree, or
new worktree was created. Temporary command logs were copied to the ignored
artifact directory, checked by SHA-256, and removed from `/tmp`.

`git diff --check` passed. The index is empty. The frozen source paths have no
diff; only the sign-in gate's generated reports and artifacts changed.
No release build or built-container proof was run. The visible browser stop
prevented browser proof. This report stays uncommitted, as the brief requires.

## Deleted test names

These names identify the removed old-behavior tests. No replacement assertions were written.

### server/access/routes.test.ts

- `buildAccessMatrix: instance-admin only`
- `buildAccessMatrix: reports every space with its visibility, and roles ONLY from explicit membership (not the instance-visibility implicit viewer)`
- `applyAccessBulk: instance-admin can grant/revoke across multiple spaces in one batch; each writes access.grant/access.revoke`
- `applyAccessBulk: an instance-admin granting THEMSELVES access is allowed but writes access.self_grant, carrying an optional reason`
- `applyAccessBulk: a space admin (not instance-admin) may change roles ONLY in a space they administer — other spaces in the same batch fail as row-level errors, not a whole-batch rejection`
- `applyAccessBulk: rejects (as a row error, membership untouched) revoking or demoting the last admin of a space`
- `applyAccessBulk: unknown space and unknown user each surface as their own row error`
- `updateSpaceVisibility: instance-admin or the space's own admin may change it; an editor/outsider may not; writes a space.visibility audit event`
- `updateSpaceVisibility: 404 for a space that does not exist`
- `getSpaceAccessLog: visible to instance-admins and the space's own admin, not to an editor or outsider`
- `getSpaceAccessLog: a publishing-settings change shows up in the feed as space.public_settings (and not in any one user's own access log)`
- `getUserAccess: instance-admin only; reports explicit memberships and that user's own access-change log`

### server/access/accessBoundary.test.ts

- `path 1 — cannot open a page in a space they are not a member of (requireSpaceRole/requirePageRole throw); CAN open one in a visibility:instance space as a read-only viewer`
- `path 2 — does not see the private space in the page tree / space switcher (membershipsFor); DOES see the visibility:instance space`
- `path 3 — does not find the private space's content via search; DOES find the visibility:instance space's content`
- `path 4 — cannot connect to the private space's collab websocket room (rejected before the WS upgrade completes); CAN connect read-only to the visibility:instance space's room`
- `path 5 — MCP tools scope down the same way: list_spaces omits the private space (and includes the instance one), search_pages finds nothing there, read_page errors`
- `path 6 — not offered as a mentionable user in the private space; IS offered in the visibility:instance space`
- `bonus: a disabled user gets nothing via either explicit membership or visibility:instance`

### server/inviteExisting.test.ts

- `uses the invite for the current user and upgrades their role`
- `never downgrades a stronger existing membership`
- `does not consume an invite pinned to another email`

### Deleted parameterized route cases

`server/adminPatGuard.test.ts` no longer covers these removed routes:

- `GET /api/access/matrix`
- `POST /api/access/bulk`
- `PATCH /api/spaces/:space` (old visibility operation)
- `GET /api/spaces/:space/access-log`
- `GET /api/users/:id/access`

`server/demo.test.ts` no longer includes its `bulk access change` case.
