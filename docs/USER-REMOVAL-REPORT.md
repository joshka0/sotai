# User removal report

Date: 2026-10-26. Status: complete; acceptance, regressions and cleanup verified.

## Behavior

`DELETE /api/users/:id` and SCIM `DELETE /scim/v2/Users/:id` call one removal
routine. The admin route accepts only a session cookie and returns 204.
Every bearer credential returns 403 before the kernel. Malformed user ids
return 400; well-formed unknown UUIDs return 404. Self-removal needs
`confirmSelfRemoval: true`. The kernel protects the last active administrator. Repeated removal changes nothing.

One transaction locks the target row with `FOR UPDATE`, applies kernel
`DeleteUser`, deletes personal data, writes the anonymous tombstone and records
`user.removed`. It preserves team content, authorship ids, ownership and the
append-only authorization history. A failed commit rolls everything back.
After commit, removal closes sockets, refreshes timer names and cancels live
assistant runs. The response waits for provider cleanup, bounded at ten seconds.
A cleanup timeout reports 503 after erasure; it does not restore the removed user.

Every user-owned insert, update, upsert and increment uses the write fence in
ADR 0014. The fence takes `FOR SHARE` on the enabled owner in the same
transaction. A missing or disabled owner gives 401 before the write.
Queued writers acquire the lock inside the authorization queue. A runtime
guard rejects entry into that queue from an unqueued fenced transaction.
Other users' unqueued writes use independent database transactions.

Deletes, atomic consumes and the two reference-clearing updates in
`server/storage.ts:1101` and `server/storage.ts:1105` are erasure-only. The
operator excluded them from the model write set and requires no fence. This preserves
session cleanup on disable and prevents old analytics from following a reused
space slug. No behavior changed in those two statements.
User-started unstar and saved-search deletes keep their existing fences. The
operator permits these fences; both deletes remain outside the model's write
set. ADR 0014 and the binding table record that choice and each writer's queue
classification.

The **Remove user** action opens a confirmation dialog. Names come from the
retained user row. Timers store the starter id internally and resolve the name
when they send data. Their client field remains `startedByName`.

## Scope and proof sources

- Core implementation: `362c88f`.
- Timer attribution: `67c55a5`.
- Independent race gate: `828218d`, merged unchanged.
- Independent fence model: `b060097`, merged unchanged.
- Kernel: `kernel-proven-2` (`5489fe0`), merged unchanged. The coordinator reports 88 proven laws.
- Native port: only the approved Sync `DeleteUser` branch in `server/authz/lifecycle.ts`.
- Oracle repin and regenerated cases: `663f1a9`, authored by the coordinator.

The implementer did not edit `authz/`, the TLA+ model, its mutants, or either
independent gate. Merge conflicts retained both sets of documentation changes.
Executor: Codex, `gpt-6-astra`, high effort. No delegation, history rewrite
or push occurred.

## Write-path inventory

| Personal data | Fence boundary |
| --- | --- |
| Stars | `server/auth/stars.ts` |
| Saved searches | `server/savedSearches.ts` |
| Access requests and notifications | `server/notifications/store.ts` |
| Invitations | `server/invites.ts` |
| Confluence credentials | `server/userConfluenceCredentials.ts` |
| Self-service profile changes | `server/auth/routes.ts` |
| PATs | `server/auth/tokens.ts` and the Better Auth adapter |
| Share-link creation | `server/shares.ts` and `server/authorization/routes.ts`, inside the authorization queue |
| Sessions, accounts, verification values, OAuth clients, consents, access/refresh tokens and client resources | `server/auth/personalDataAdapter.ts` |
| Assistant settings, conversations and messages | `server/assistant/store.ts` |
| Feedback, surveys and unanswered questions | `server/assistant/analytics.ts` |
| Run creation, progress, terminal state and restart recovery | `server/assistant/runStore.ts` |

Better Auth's existing Kysely adapter is now an exact direct dependency at
1.7.11. The wrapper preserves its mapping and fences its actual create/change
operations. It freezes selected row ids before updates and locks owners in
sorted order. New-user creation and unowned pre-authentication values have no
existing owner to fence. The independent gate exercises consent and both
refresh-token storage stages.

There is no current writer for `git_credentials`. Legacy `space_members`,
`page_access_grants` and `share_links` are not the live authorization store.
Removal still erases their rows. Live memberships, grants and share links use
the kernel event log. U1 checks all 26 personal-data predicates.

## Verification evidence

| Check | Result and receipt |
| --- | --- |
| Initial removal gate | 3 PASS, 24 RED before implementation; `e2e/user-removal/artifacts/1793029495157-41875/results.json` |
| Core before kernel update | 17 PASS, 10 expected SCIM RED; `e2e/user-removal/artifacts/1793029852738-28274/results.json` |
| Fence baseline | 34 PASS, 18 RED; `e2e/user-removal/artifacts/1793032865284-73284/results.json` |
| Fence with missing conversation fixture keys | 50 PASS, two conversation-start 409 failures; `e2e/user-removal/artifacts/1793033716925-27409/results.json` |
| Final default combined U/A/W gate | 79 PASS, zero failures in every other category; all 52 W cases PASS; cleanup complete and `data/` absent; `e2e/user-removal/artifacts/1793038012920-90387/results.json` |
| Focused fence suites | 11 files, 59 tests PASS; `artifacts/user-removal/fence-focused.log` |
| Timer regression | Failed first on the old name and absent live frames; then all 26 timer tests PASS |
| Type check | Project and removal gate pass with `tsrs` |
| Model before binding | 75,948 states, all eight mutants caught; exit 2 because the source binding was pending |

An earlier progress message incorrectly claimed all 52 W cases passed from
the log tail. The parsed receipt has 50 passes and two conversation-start
failures. The coordinator received this correction. Both fixtures lacked a provider key.
A proposed product reorder exposed four missing positive controls and was
withdrawn. That run has 75 PASS and four HARNESS_ERROR results at
`e2e/user-removal/artifacts/1793035071043-63009/results.json`. The coordinator
fixed OAuth fixture rate limiting in `44f0deb` and both conversation keys in
`f8b9ef0`. Both gate fixes were merged unchanged. The final combined receipt
then passed all 79 cases, including all 52 W cases. No conversation-route
reorder was needed.

A later combined run recorded an observer flake: 78 PASS and one U4 SCIM
failure at `e2e/user-removal/artifacts/1793037732362-91714/results.json`.
The text observation missed Former member, but its following screenshot
`target-scim-admin.png` shows both Former member rows. The observer waited
only for the People heading, before the rows loaded. API and MCP captures
recorded zero identity leaks. Host load is retained in
`artifacts/user-removal/u4-retry-load.txt`. An unchanged retry passed all 79
cases (`1793037899764-55255`), but that is extra evidence only. The coordinator
fixed the observer in `219e34a` to wait for the admin's own row. That gate fix
was merged unchanged. Its default combined run passed all 79 cases:
`e2e/user-removal/artifacts/1793038012920-90387/results.json`. Cleanup completed,
with `data/` absent. This is the final acceptance receipt.

The first W3 implementation closed the application stream before provider
cleanup finished. Waiting for run execution and SDK cancellation fixed that
failure. The unchanged W3 case then passed. Removed runs discard buffered
output and cannot store messages through the disabled-user fence.

The differential gate passed all 11,394 comparisons: 292 closed cases and
11,102 generated comparisons, seed 20261020. A second run used an artifact-only
wrapper that forwarded the native evaluator unchanged and counted Sync deletes.
It also passed 11,394 comparisons. `apply` compared 26 Sync DeleteUser decisions:
five accepted and 21 rejected. `applyLive` compared two more, both rejected.
Total: 28 direct comparisons, five accepted and 23 rejected. Receipts:
`artifacts/user-removal/authz-differential.log`, `authz-counted.log` and
`sync-delete-comparisons.jsonl`.

The bound TLA+ checks exited 0: 75,948 states and eight mutants caught.
The first binding used product `0b4695f` and binding commit `da4851f`.
After the approved transport changes, product `05d3a39` and binding commit
`3e8233a` passed again. The final validation-order fix uses product `e4720f2`
and binding commit `86381e9`. The operator's rule-7 clarification is recorded
in `d507a76`, with explicit queue classifications in binding commit `e68e7e0`.
The final check exits 0 with source in sync at `d507a76`. Receipts:
`artifacts/user-removal/tla-bound.log` and `tla-final-bound.log`.

The final `npm run gate:authz-http` passed 3,253 of 3,253 comparisons, with
771 not run. Seed: 20261020; eight sequences, 30 steps, six views. The final
mismatch object is empty. Receipts: `artifacts/user-removal/authz-http-final/gate.txt`,
`authz-http-final-report.md` and `authz-http-final-mismatches.json`.
The bearer and malformed-id status mismatches are resolved. Neither final
gate reports a self-removal confirmation mismatch.

The final full suite passed with `--maxWorkers 2`: 468 files passed and one
existing file was skipped. Tests: 5,301 passed, zero failed, two existing
skips. The runtime receipt reports `reason: passed` and `errors: []`.
Receipts: `artifacts/user-removal/full-suite-final.json`, `full-suite-final.log`
and `full-runtime-final.json`.

Reproduce the full suite with the task's private Postgres URL as `DATABASE_URL`:

```sh
CONTENT_SUITE_RECEIPT=e2e/content-store/artifacts/user-removal-full-runtime-final.json \
npm test -- --maxWorkers 2 --reporter=default --reporter=json \
  --reporter=./e2e/content-store/suite-reporter.ts \
  --outputFile=artifacts/user-removal/full-suite-final.json
```

The first R2 run exited 1 with 5,300 passes, one graph performance assertion
failure and two existing skips. It recorded no runtime errors and completed
cleanup. Receipt: `e2e/user-removal/artifacts/1793039645187-93073/results.json`;
assertions and runtime evidence are beside it in `R2-suite.json` and
`R2-runtime.json`. The unchanged focused `server/graph.test.ts` rerun passed
all eight tests. Receipts: `artifacts/user-removal/r2-graph-retry.log` and
`r2-graph-retry-load.txt`. The same file passed the full two-worker run.
This is inconclusive as a performance-regression claim: the shared host load
varied, and no limiter was profiled. No threshold or assertion changed.
The strict R2 failure remains recorded. The unchanged full R2 rerun passed:
5,301 tests, zero failures, two existing skips and zero runtime errors.
Its gate totals are one PASS and zero other statuses; cleanup completed and
`data/` is absent. Final R2 receipt:
`e2e/user-removal/artifacts/1793040718628-6067/results.json`; assertion and
runtime receipts are `R2-suite.json` and `R2-runtime.json` beside it.

The Docker build passed, including the native Cursor SDK check in the Alpine
runtime image. `deploy/smoke.mjs` passed first-account sign-in, page text
readback, byte-for-byte attachment and binary-page readback, anonymous refusal,
Chromium PDF export and a live WebSocket connection. Image digest:
`sha256:b701c2157bcbdca7a710973c4953eef4fd25f7b2bbe7f0c979290d1e3b2f83cd`.
The image, private smoke containers, volumes and network were removed.
Receipts: `artifacts/user-removal/docker-build.log`, `docker-smoke.log` and
`docker-cleanup.log`. Commands:

```sh
docker build -t folio:user-removal-p20 .
docker compose -p folio-user-removal-smoke-p20 \
  -f artifacts/user-removal/smoke.compose.yaml up -d --wait
node deploy/smoke.mjs http://127.0.0.1:5297 smoke@example.com
docker compose -p folio-user-removal-smoke-p20 \
  -f artifacts/user-removal/smoke.compose.yaml down -v
docker image rm folio:user-removal-p20
```

## Earlier regression results

The full two-worker suite exited 1: 5,300 tests passed, one failed and two
existing tests were skipped. It recorded zero unhandled errors. The Sentry
redaction test received no event after `flushSentry(500)` and failed before its
redaction assertions. An unchanged focused rerun passed all ten Sentry tests.
Receipts and host load are under `artifacts/user-removal/`. No timeout changed.
One earlier run was interrupted because the runtime reporter output path was
invalid; that run is not acceptance evidence.

R1 before the fence passed content-layer23, offline IDs and all 67 sign-in
checks. The authorization HTTP gate agreed on 3,195 of 3,199 comparisons, with
779 combinations not run. Four mismatches were reported to the coordinator:
bearer deletion 401 versus 403, two unknown-user deletions 404 versus 400, and
new-account sign-in after removal versus reuse of the deleted kernel id.
The coordinator later resolved the transport mismatch: bearer removal is 403,
malformed ids are 400, and well-formed unknown ids remain 404. Identity behavior
was retained.
Receipt: `e2e/user-removal/artifacts/1793031231023-37773/results.json`.

| Gate and earlier case | Expected | Actual | Refreshed R1 |
| --- | --- | --- | --- |
| `authz-http`: closed `authz/laws/revision-cases.bend`, Token agent 1, `DeleteUser 4` | Forbidden, 403 | 401; removal accepts session cookies only | Same closed case, still 401 versus 403 |
| `authz-http`: sequence 3 step 23, Person 4, `DeleteUser 9` | Invalid, 400 | 404 for `absent-user-9` | Same sequence/step and target; actor is now Person 1; still 404 versus 400 |
| `authz-http`: sequence 4 step 23, Person 1, `DeleteUser 0` | Invalid, 400 | 404 for `absent-user-0` | Exact case absent; same mismatch class now occurs at sequence 0 step 25, Person 1, `DeleteUser 7` |
| `authz-http`: sequence 1 step 24, synced `FirstSignIn 7` | Invalid, rejected sign-in | New account admitted; the mismatch receipt does not record an HTTP status | No FirstSignIn mismatch in the refreshed receipt |

All four earlier case payloads are retained in
`artifacts/user-removal/authz-http-mismatches.json`; the full earlier HTTP
report is `artifacts/user-removal/authz-http-report.md`. None is an admin
self-DeleteUser accepted by the kernel but refused with 409 for missing
`confirmSelfRemoval`. Neither gate was changed to hide these mismatches.

Refreshed R1 authorization HTTP agrees on 3,250 of 3,253 comparisons, with
771 not run (seed 20261020, eight sequences, 30 steps, six views). Its three
mismatches are the statuses above. It reports no self-removal confirmation
mismatch. Receipt: `artifacts/user-removal/authz-http-mismatches-refreshed.json`;
full report: `artifacts/user-removal/authz-http-report-refreshed.md`;
runner log: `e2e/user-removal/artifacts/1793035420499-34177/R1-authz-http.txt`.
The gate runs the same `e2e/authz-http/gate.ts` entry point as
`npm run gate:authz-http`, with the regression stack's asset environment.

That R1 run passed content-layer23, offline IDs and all 67 sign-in checks.
The coordinator then amended the A1 PAT case in `74d4dfc` and authorized the
route status changes. The first HTTP rerun then exposed validation order: three non-admin requests
with malformed ids returned 400 before the caller check. The fix moves UUID
validation after authorization in the shared routine. Those non-admin requests
remain forbidden; authorized callers get 400 for malformed ids. Receipt:
`artifacts/user-removal/authz-http-validation-order-red.json`. The next HTTP
run checks that fix; all earlier failures remain part of the evidence.



A later gate setup refused ports held by the independent gate author. It
reported HARNESS_ERROR and touched no other agent's stack.

## Test changes and R3

The R3 command returned PREREQUISITE-RED for independent review of changed
checks. It found no deleted retained tests and no changed existing test scripts.
Receipt: `e2e/user-removal/artifacts/1793039629805-90506/results.json`; inventory
and patch: `R3-review.json` and `R3-changes.patch` in that directory. The remaining
gate changes are the coordinator-authored oracle repin, generated cases and
HTTP contract documents; the implementer did not edit them.

The coordinator's independent R3 review is **PASS**. Of the 72 listed files,
64 are byte-identical to main `e791df5`; theme R3 reviewed them before merge.
The eight remaining files are the two timer tests and six gate files. The six
gate files are byte-identical to coordinator commit `663f1a9`: the oracle tag
moves from `kernel-proven-1` to `kernel-proven-2`, Sync gains DeleteUser coverage,
closed cases grow from 257 to 292 from the frozen laws, and HTTP documents are
repinned. The coordinator reports that the closed-case generator's `--check`
passes. No check was deleted, skipped, loosened or given a longer timeout.
The scripted prerequisite remains recorded; this independent review resolves it.

The coordinator approved the new timer regression and the literal changes in
`server/pageTimer.test.ts`. After mapping names to user ids and
`startedByName` to `startedByUserId`, that file is identical to `362c88f`.
Counts remain 41 `expect`, 13 `it`, one `toEqual` and 11 `toMatchObject`.
No assertion, skip or timeout was removed or weakened.

Literal `applyTimerAction` call-site changes:

| File | Lines | New argument |
| --- | --- | --- |
| `server/pageTimerRoutes.ts` | 100 (page), 119 (space) | `user.id` |
| `server/pageTimer.test.ts` | 19, 28, 34, 44, 45, 46, 47, 49, 56, 61, 64, 67, 74, 83, 84, 86, 87, 91, 92, 98, 100, 106, 116, 117, 118, 119, 127, 128, 131 | `user-a` |
| `server/pageTimer.test.ts` | 29, 35, 39, 48, 50, 57, 62, 65, 68, 99 | `user-b` |

Client wire assertions still use `startedByName`. The full call-site inventory
is saved in `artifacts/user-removal/timer-calls.txt`.
Theme tests merged from main were reviewed in the theme R3 review; see
`docs/THEME-REPORT.md` and `e2e/theme/GATE-REPORT.md`.

## Cleanup and limits

The final combined and R2 gates report completed cleanup and absent `data/`.
The private Postgres test container and its anonymous volume are removed.
The smoke containers, named volumes, network and image are removed. The task's
`node_modules` and temporary logs/backups are removed; required evidence is
retained under `artifacts/user-removal/` and `e2e/user-removal/artifacts/`.
`local-procs mine` reports no running build, test or app server in this tree.

`wt mine` lists no worktree owned by this agent. The registry assigns this
checkout to coordinator pane `w76:p1V`. It remains at
`<workspace>`, with the unmerged,
unpushed branch `feat/user-removal` and retained evidence. No other pane's
checkout was removed.

No OrbStack release or port-forward changed. No live personal data was removed.
The two existing skipped tests remain skipped. All failures, fixture fixes and
retries above remain in the record; final green results do not erase them.
