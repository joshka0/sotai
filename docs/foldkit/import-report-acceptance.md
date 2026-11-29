# Independent import report acceptance

The tests use the failure list in `import-report-failures.md` and the old React
page at `main:web/src/app/onboarding/ImportReport.tsx` as the contract.
The tested product commit is `fd78ae29aa652ee9838f10b74cac7aaf6747c703`.
The original failing baseline is `b4b40503a1de71053745ecf99b7f8876f4cb346e`.
No product code changes are part of this test set.

## Results

- The independent rerun at `fd78ae2` exits 0: **60 PASS / 0 RED / 0 skipped**.
- The poll-failure regression passes without changes to the tests.
- A failed poll keeps the loaded counts, links, reasons, and destination beside the alert.
- The existing 401/403 checks still clear private report data and stop polling.
- `npm run typecheck` exits 0. The command uses the pinned `tsrs`.
- The 24 Playwright additions are **not run**. The original preflight finds another Docker gate.
- Preflight lists `folio-tasks-gate-80386-1cac39b0-postgres-1` and its Redis container.
- At the test-authoring baseline, the browser modules load with `tsx` and pass a separate `tsrs` check.
- Both browser module checks exit 0. This rerun covers Vitest and typecheck only.
- This report does not claim browser, real-server authorization, formal, or release acceptance.

The scene `a failed poll keeps the loaded counts and links beside the alert`
fails at `b4b4050` and passes at `fd78ae2`. The fix retains the report in
`RefreshFailed` and renders the error beside it. Access refusals still clear
private report data. The earlier RED receipt remains available.

## Test boundaries

| File | What the tests observe |
|---|---|
| `scene.test.ts` | Rendered counts, rows, errors, links, and exact navigation commands. |
| `story.test.ts` | Generation and job identity rules that the view cannot distinguish. |
| `runtime.test.ts` | Real Foldkit subscriptions, commands, decoder, API retries, cancellation, and connectivity, with controlled fetch responses. |
| `locale.scene.test.ts` | View labels for every language in `UI_LANGUAGES`. |
| `locale.runtime.test.ts` | Request errors use the report locale, independent of the global locale. |
| `acceptance.steps.ts` | Shared fixtures and named steps; no production seams. |
| `e2e/onboarding/import-report-acceptance.ts` | Real-server access, React auth lifecycle, real URLs, keyboard use, axe, and phone layout. |

The existing `e2e/onboarding/import-report.ts` registers the new browser cases.
The existing A5, A6, and A8 cases remain intact.
Scene and Story commands are resolved by exact instances when arguments matter.
Settlement points assert `Command.expectNone()`.

## Failure-list coverage

Rows follow each section of the failure list in order. A browser row means an
added scenario, not a passing receipt.

| Item | Primary checks | Browser-only part and reason |
|---|---|---|
| Access 1: unsigned visitor and retained route | Browser: `sign-in protects the report and retains the requested route`. | React owns the login screen and route; child scenes have neither. |
| Access 2: 401 clears private data and stops polling | Runtime: HTTP 401 notification; 401 after loaded; polling shutdown. Browser: expired-session case. | The real auth owner must re-fetch session state and show sign-in. |
| Access 3: 403 stays signed in and shows a localized error | Runtime: HTTP 403, loaded-report clearing, polling shutdown, and locale errors. Browser: stranger case. | Server policy and React auth ownership need the real stack. |
| Access 4: owner/admin access and stranger denial | Browser: same stored job for owner/admin; intentional 404 for a stranger; 401 anonymous. See [the harness correction](harness-2.md). | The server hides foreign jobs at `server/confluenceImportRoutes.ts:54`. |
| Access 5: logout/user change and late response | Runtime: disposal aborts active work and ignores inbound ports. Browser: held poll, logout, then another user. | React owns user identity changes and host replacement. |
| Access 6: missing job, server/network failures, request behavior | Runtime: 404, 500, offline failure, 503 retry, connectivity. Browser: missing stored job. | Real 404 and auth integration require the server. |
| Lifecycle 1: correct encoded route id | Runtime: `encodes the requested route id and renders the returned report`. | None. |
| Lifecycle 2: queued/running polling, no overlap, later update | Scene: queued/running updates. Runtime: held poll and later completion for both statuses. | None for the child program. |
| Lifecycle 3: terminal and auth refusals stop polling | Runtime: done, error, 401, and 403 stop the real subscription. | Browser expired-session case covers host disposal. |
| Lifecycle 4: stale A/B responses and wrong job id | Story: same-job revisits, independent job/generation mismatches. Runtime: wrong response id rejection. | Navigation URLs are covered separately. |
| Lifecycle 5: unmount cancels timer, request, ports, and late results | Runtime: active request abort, retry-delay cancellation, poll-timer disposal, ignored ports, and released late response. | Browser logout verifies that React actually disposes the child. |
| Lifecycle 6: old report is not the answer to a new request | Scene: clear old rows while another job loads and fails. Runtime: malformed new-route response. | Same-job poll failure preserves the report with an alert; see the regression below. |
| Report 1: counts and empty arrays | Scene: counts differ from job totals; empty arrays show zero and no rows. | None. |
| Report 2: exact imported pages and URLs | Scene: two exact titles/hrefs, exact row count, exact navigation commands. | Browser keyboard activation checks the actual router and page. |
| Report 3: skipped/failed rows and failed imports | Scene: failed job retains every imported, skipped, and failed row with its reason. | Existing A6 cases exercise real partial/refused imports. |
| Report 4: destination space or home | Scene: exact destination href/command and null target fallback to `/`. | Browser destination case checks the real space home. |
| Report 5: translations, roles, keyboard, phone layout | Locale scenes/runtime; scene heading, alert, status, links. Browser keyboard and `screenChecks`. | Layout, focus, and WCAG checks need a browser. Loaded, loading, and missing-report screens are registered. |
| Report 6: terminal job without report | Scene: done/error without report show an alert and no progress status. | None. |
| Boundary 1: invalid successful responses | Runtime: empty body, invalid JSON, 204, null, array, missing fields, wrong types, status/code, malformed rows, wrong job id. | None. |
| Boundary 2: extra fields and shared Zod report shapes | Runtime: shared Zod accepts the fixture; the real decoder renders it with extra job/report/row fields. | None. |
| Reviewer regression: poll failure after a loaded report | Scene: keep all counts, links, reasons, and destination beside the alert. **PASS at fd78ae2.** | The state/view contract is visible in Scene; no browser is needed to reproduce this failure. |

## Reproduce

Run the focused checks from the task worktree:

```sh
npx vitest run web/src/app/onboarding/importReport/scene.test.ts web/src/app/onboarding/importReport/story.test.ts web/src/app/onboarding/importReport/runtime.test.ts web/src/app/onboarding/importReport/locale.scene.test.ts web/src/app/onboarding/importReport/locale.runtime.test.ts --reporter=default --reporter=json --outputFile=artifacts/foldkit-import-report-acceptance/results.json
npm run typecheck
```

Both commands exit 0 at `fd78ae2`. The committed
[acceptance receipt](import-report-acceptance.receipt.json) records the source,
commands, exit codes, totals, and raw receipt hashes.

The raw Vitest receipt stays in the ignored
`artifacts/foldkit-import-report-acceptance/results.json` file.
Its SHA-256 is `79edfe144f136c4837ac4b98b4661951a3249ef2807058e4df2a217f12b76588`.
The earlier RED receipt stays in `results-b4b4050.json` in the same folder.
Its SHA-256 is `6d57296315bb8a0a91adb98dbc2dad04a60d518603ee135d8dc33198a594db82`.

When Docker is available, run the browser checks through the existing gate:

```sh
npm run gate:onboarding -- --only=A5,A6,A8,X3,X4
```

The gate saves screenshots, HTTP receipts, axe results, layout results, and
its `results.json` under `e2e/onboarding/artifacts/<run>/`.

## Stage 3A1 boundary

The root now hosts this feature as a Submodel. The step library uses the shipped feature update, view and subscriptions.
The original assertions remain. The [stage 3A1 acceptance map](stage3a1-acceptance.md) and its receipt record the new run and real root lifetime checks.
Earlier results above describe their stated pre-root revisions.
The real-server report phase ran: 23 PASS and one harness failure before logout. Its raw result remains failed. See the stage 3A1 receipt for the gate artifacts and review.
The [browser correction report](browser-harness-fixes.md) records the logout-step correction. Its browser rerun waits for a new Docker slot.

## Main merge contract

The [main merge acceptance](main-merge-acceptance.md) records fixture corrections
for required outcome reason codes, report counts and job metadata at `30f0b8a`.
It retains the existing assertions and adds error labels, section headings,
warning order, reason-code decoding and session fences. The report directory
passes 97 cases. Both new desktop/phone browser cases pass in the
[first full gate run](gates-2.md). The report phase records 24 PASS and two
stale 403 expectations, which remain failed and unchanged in this receipt.
The old results above remain receipts for their stated revisions.
