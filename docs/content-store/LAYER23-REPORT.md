# Content layers 2 and 3

Base: `1539fd4`. Product source: `3b48d89`. The migration is committed.
Gate source: `191ec67`. All executable acceptance checks pass. R3 requires the
coordinator's independent assertion-strength review and remains PARKED.

## First repair: delayed form focus

Failure list before implementation:

- An invalid submission queues focus for the next animation frame. Unmount
  before that frame must cancel it.
- Repeated invalid submissions before a frame must retain only the latest
  pending focus request.

`FormRenderer.focus.test.tsx` tests these lifecycle cases with controlled
animation frames. Both tests failed on `1539fd4`: unmount left one pending
frame, and repeated submissions left two. The fix retains the frame ID and
cancels it on unmount or before another submission. All 18 focus and choice
cases pass. Existing form assertions remain unchanged.

The coordinator corrected the part 1 diagnosis: the pending callback is a
product lifecycle bug, not only a jsdom limitation. The repair removes that
pending work instead of supplying a test-only `CSS.escape` replacement.
Evidence: `/tmp/folio-content-layer23-evidence-3b48d89/folio-layer23-focus-{red,green,typecheck}.log`.

## Changed tests

| Test | Old assertion | New assertion |
| --- | --- | --- |
| `FormRenderer.focus.test.tsx` | No pending-focus lifecycle coverage. | Unmount leaves no frame; repeated submissions leave one frame. |

## Status

The full suite, type check, build, formal checks, final N/B/T gate, R1, R2 and
R4 pass. No product source changed after `3b48d89`. Gate repairs come from the
coordinator. R3 remains PARKED; this report does not claim review acceptance.

## Cross-family follow-ups

The review is committed unchanged as `0d90527`. Its SHA-256 is recorded in
`/tmp/folio-content-layer23-evidence-3b48d89/folio-layer23-review.sha256`.

- FR-A: a relink sweep now skips a source that was deleted while its write
  waited. Direct PUT and MCP writes still return 404. Both rename and move
  regressions failed with `HttpError: page not found` before the fix. They now
  pass and check that the next backlink is rewritten and trashed content stays unchanged.
- FR-B: a form rename changes only the title key with `writeFrontmatterKeys`.
  Its regression failed because a date became a timestamp and comments and
  quoting disappeared. It now passes with those bytes intact.

`contentReviewFollowups.test.ts` adds three cases. It uses real PostgreSQL and
pauses the first derived write before its lock. All three pass. An earlier
attempt hit database startup before readiness; it did not reach assertions.
Logs: `/tmp/folio-content-layer23-evidence-3b48d89/folio-layer23-review-red-ready.log` and
`/tmp/folio-content-layer23-evidence-3b48d89/folio-layer23-review-green.log`.

## Migration checkpoint

Text bodies and property text use `page_content`. Binary pages and tree
attachments use immutable asset references. Explicit versions store the body,
property text, logical path and blob reference. Trash stores rows and restores
fresh kernel nodes. Export and copy read rows and blobs. Git, scan, mirror,
vault, light-footprint and canvas production modules and routes are removed.

The first N/B invocation did not start: the gate's
`git diff` capture exceeded its default buffer on the uncommitted migration.
A committed checkpoint removes that setup limit. This is not a product pass.

Focused checks: 88 storage/collaboration cases; 44 serving/MCP cases; 13 history
and undo cases; 26 binary-version, restore, ZIP and settings cases pass.
Type checking passes. The model binding and its checks pass. Runtime acceptance
results are listed below.

Additional regressions first failed, then passed: history UI numeric revisions;
properties restored with versions; binary copy size/title; renamed attachment
links; binary trash-restore size; exact property text in ZIP. Converted tests
also caught Range/ETag serving, unseeded board writes, oversized search vectors,
empty-folder collisions and bare-directory links. Their retained assertions
pass after repairs.

See [every changed test and removed case](LAYER23-TEST-CHANGES.md). No retained
assertion is intentionally weakened. New tests use real PostgreSQL except the
UI lifecycle tests. The implementer did not edit frozen gate source. Coordinator gate repairs
`b443b33` and `191ec67` were merged as instructed.

## Moved functions

- Confluence credential UI and tests move from `app/git` to `app/import`.
  The moved files are unchanged.
- `normalizeFilePath` moves from file access to `content/filePath.ts`.
- The credential host normalizer moves to `credentialHost.ts`.
- DOCX image loading and rendering move to `export/docxImages.ts`. Functions
  match the pre-extraction code, with export modifiers and row/blob reads.
- Confluence map persistence moves to `confluenceMap.ts`. Its functions match
  the pre-extraction code; storage now uses `space_settings`.
- Move link rebasing is extracted from `movePage` and also used for rename.
  The added same-directory rewrite preserves bare-directory aliases.

The extraction comparison hashes are in `/tmp/folio-content-layer23-evidence-3b48d89/folio-layer23-moved-comparisons.json`.

## Acceptance evidence

The first full content gate at `f9f2216` passed 80 cases. Only N3 failed.
Receipt: `e2e/content-layer23/artifacts/results-1792858727518-35832.json`.
The run included the five-minute database outage, real quiet-version timers,
subtree transaction snapshots, both blob backends, and startup migration lock.
The earlier N/B-only run passed 34 cases with the same N3 failure.

The coordinator kept N3 frozen and required explicit names: `tokenizeOfm` in
`shared/ofm/tokenize.ts`, no canvas extension classification or kind handling,
and migration 055 removes canvas from page, trash and link constraints. Three
SQL regressions first accepted the removed values; the new constraints reject
them. The tokenizer body is unchanged after the function/type name replacement.
The coordinator's R3 capture repair is merged at `87f72b8` from `b443b33`.

The first full suite reported 23 failures, 5,187 passes and two existing skips.
Some failures captured code loaded before fixes that completed during that run.
The remaining failures identified retained fixtures, Git/canvas expectations,
and the index-page link rewrite. Focused repairs then passed 92 tests; the final
focused run passed 83 tests. The final full suite result appears below.

Four additional regressions failed before fixes: folder move link rebasing,
attachment/page path collisions, failed purge losing its trash record, and
concurrent local uploads exposing a partial blob. They now pass. Local uploads
publish a completed private file by atomic rename. The added two-writer TLA+
model passes and its partial-publication mutant fails its named invariant.
The final model suite passes all seven instances and catches all 19 mutants.
The verify skill binds the covered source at `532a128`; binding commit `73635c9`.
`bash tla/page-write-order/check.sh` exits 0 and reports the source in sync.
Log: `/tmp/folio-content-layer23-evidence-3b48d89/folio-layer23-tla-final.log`. The pending guard covers `server/` and `db/`.

The `relink.ts` extraction copies four function bodies byte-for-byte. All
callers import the new module directly. The deleted Git conflict-marker guard
has no purpose without Git synchronization. The retained board/table seed
checks remain.

## Full suite result

`npm test -- --maxWorkers 2` passed on `3b48d89`: 438 files and 5,212 tests
passed, with one file and two tests already skipped. Exit 0. No test threshold,
timeout or skip changed. Log: `/tmp/folio-content-layer23-evidence-3b48d89/folio-layer23-full3.log`.

The preceding run reported 5,210 passes, two assertion failures and one cleanup
hook timeout. The graph returned correct results but exceeded its existing
1,500 ms local-query threshold by 44 ms. The unchanged focused graph suite
passed. Chromium cleanup exceeded its existing ten-second hook limit. Both
passed in the fresh full run without product or test changes. These observations
do not establish a performance regression or its cause. The other assertion
caught an unnecessary wording change; restoring "changed elsewhere" preserved
the retained properties-panel assertions, all 14 of which pass.

The commit hook required the growing app translation bundle to be split.
Property translations now use small per-language files, merged by the existing
bundle loader. Their keys and values match the original objects. Existing
property, language and Confluence UI tests pass (25 cases). No test was added
or weakened for this split.

The coordinator's N3 choice is applied. Its frozen static assertion checked
271 production files and found no removed imports or paths. The final full
N/B/T gate passes all 81 cases with exit 0 on `3b48d89`. Its receipt is
`e2e/content-layer23/artifacts/results-1792861167514-11054.json`.
The receipt reports no uncommitted product diff. The gate removed its containers
and `data/`; all reserved ports were free before the R1-R4 invocation.
R3 reached its required independent review pause with no capture error. Its
patch is `e2e/content-layer23/artifacts/test-diff-23256.patch`.

## Regression gate results

R1 authorization, HTTP authorization, scale, offline IDs (17 tests), sign-in
(67 tests) and export (seven tests) pass. The socket gate reports 22 passes
and three failed positive controls (L1, S2 and S7). Its helper requires a marker
in `data/repos` and in the manager's GET response (`client.ts:267,279`). The
frozen socket failure list still defines persistence as a page file. With the
approved disk-tree removal, that conjunction cannot succeed. No timeout or
assertion was changed. Log:
`e2e/content-store/artifacts/R1-authz-sockets-14482.txt`.

The requested gate repair is a direct `page_content` check plus the existing
manager GET check. It must keep both accepted/refused markers and all timing
limits. The operator chose a coordinator-owned gate repair, delivered as
`191ec67`, now merged. Source review confirms the direct row query, manager GET
and unchanged wait limits. The socket rerun passes all 25 tests, exit 0; log
`e2e/content-store/artifacts/R1-authz-sockets-39685.txt`. The full R1 rerun passes all seven gates with exit 0. Product source stays
unchanged.

R2 passes its strict full-suite check on unchanged `3b48d89`: 5,212 passed,
zero failed, two existing skips and zero todo. Vitest exits 0. Both the result
JSON and runtime-error receipt are present. Evidence:
`e2e/content-layer23/artifacts/suite-14482.json`,
`e2e/content-store/artifacts/layer23-suite-runtime-14482.json` and
`e2e/content-store/artifacts/layer23-suite-14482.txt`.

The first complete regression invocation exits 1 with eight PASS, one RED and
one PARKED. It has no harness error or budget expiry. The RED is the socket
probe described above; PARKED is the required independent R3 review. R4 passes
all model and binding checks. Receipt:
`e2e/content-layer23/artifacts/results-1792862035057-14482.json`.


## Final checks and review limit

| Check | Result | Evidence |
| --- | --- | --- |
| `npm run typecheck` | PASS, exit 0; `tsrs`, after gate merge. | `folio-layer23-typecheck-final.log` in the evidence folder. |
| `npm test -- --maxWorkers 2` | PASS, exit 0; 438 files, 5,212 tests, two existing skips. | `folio-layer23-full3.log` in the evidence folder. |
| `npm run build` | PASS through the first offline-ID gate; the rerun reused identical inputs. | `e2e/content-store/artifacts/R1-offline-ids-14482.txt`. |
| `bash tla/page-write-order/check.sh` | PASS; seven instances, 19 mutants, bound to `532a128`. | `folio-layer23-tla-final.log`; repeated by R4. |
| `npm run gate:content-layer23` | PASS, exit 0; all 81 cases. | `artifacts/results-1792861167514-11054.json`. |
| `npm run gate:content-layer23 -- --regressions --only R1` | PASS, exit 0; all seven gates after `191ec67`. | `artifacts/results-1792863692383-39685.json`. |
| R2 and R4 in the full regression invocation | PASS; strict suite has no assertion or runtime failure. | `artifacts/results-1792862035057-14482.json`. |
| `npm run gate:content-layer23 -- --regressions --only R3` | PARKED, exit 1; no harness error. | `artifacts/results-1792864646776-62510.json`. |

Receipt paths in the table are relative to `e2e/content-layer23/`.
The final review patch is `e2e/content-layer23/artifacts/test-diff-62510.patch`
(2,702,741 bytes). It includes the coordinator's socket probe repair. The
coordinator must judge assertion strength and the removed-module exceptions.
No independent verdict is claimed here.

## Cleanup

All containers, volumes, networks and test data created for these checks are
removed. `data/` is absent. The rebuilt `web/dist` is removed after the final
gate. No gate or server process remains in this worktree. Raw logs, failed
attempts, extraction comparisons and scripts are retained in
`/tmp/folio-content-layer23-evidence-3b48d89/`. Frozen gate artifacts and the
user's pre-existing dirty artifacts remain uncommitted. No push was made.

Two stopped OIDC containers and their networks predate this run and were left
untouched: `folio-auth-gate-70101-3e6574a4` and
`folio-auth-gate-33602-88111680`, created on 2026-10-23. The provided worktree
and its unmerged `feat/content-store` branch remain for coordinator review.
