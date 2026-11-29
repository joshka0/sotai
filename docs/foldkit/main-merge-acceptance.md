# Foldkit main merge acceptance

Topic: `effect-folio-foldkit-frontend`

Product revision: `30f0b8ac182c1cfdb39e9c34845811971af91546`.
Main merge: `2c760cc`. The independent author changes tests and docs only.
The [merge receipt](https://mdx-view.localhost:1355/s/2026-10-29-1849-effect-folio-foldkit-main-merge)
names four type diagnostics and 27 failures from obsolete import-job fixtures.

## Fixture corrections

| Path | Old setup | Merged setup and preserved assertion |
|---|---|---|
| `onboarding/importReport/acceptance.steps.ts` | Wire jobs omit `sourceKind`, job `reasonCode`, warnings and report `counts`. Outcome rows omit `reasonCode`. | Add the required fields. Keep titles, reason text, URLs, totals and row counts. Display counts still differ from job progress totals. |
| `onboarding/importReport/scene.test.ts` | The empty report omits `counts`. | Add zero counts. Keep every zero-count and absent-row assertion. |
| `onboarding/importReport/runtime.test.ts` | The valid extra-field fixture omits its skipped reason code. Invalid reason fixtures omit it too. | Give these fixtures valid reason codes. Keep shared-schema acceptance and reason-text rejection assertions independent of reason-code rejection. |
| `onboarding/importReport/story.test.ts`, `fk/root/session.story.test.ts` | Exact model expectations use the full wire fixture. | Use an explicit display-model fixture for those expectations. Keep exact state, rows, reason codes, generation, pending state and destination assertions. |
| `fk/root/program.runtime.test.ts` | The late old report omits `counts`. | Add counts for its existing row. Keep cancellation, withdrawal and late-data rejection assertions. |
| `e2e/onboarding/import-report-acceptance.ts` | Real server sign-out is followed by an untagged unauthorized event. | Request the shipped root refresh with browser focus. Keep the login, retained URL, removed rows and later-user assertions. |

Paths in this table are under `web/src/app/`, except the browser module.
The display-model fixture drops wire-only source, job reason code and counts.
The shipped decoder also makes this projection. The wire fixture retains those
fields for request tests. No old assertion is removed or weakened.
No local assertion conflicts with the merged visible behavior.
The later [browser run](gates-2.md) finds two stale 403 expectations in retained
report cases. This author leaves those assertions unchanged and reports them.

## New failure coverage

| Failure-list requirement | New executable checks |
|---|---|
| Server error with or without a report; localized label; retained rows | Four scene cases cover both report states in every installed language. |
| Localized failed/skipped headings and stable skipped list | Two scene cases cover nonempty sections in every installed language. Two empty-section cases forbid headings. |
| Warnings retain order, content and duplicates; stable list | The same scene cases assert all warning positions. Empty and absent lists have no heading or rows. |
| Poll failure keeps the active error and warnings; late job responses cannot expose them | One scene sequence covers failed refresh, wrong job, route change and a late old response. |
| Session replacement removes private errors and warnings | One shipped-root runtime case holds the replacement report and checks withdrawal before releasing it. |
| Shared reason codes survive both skipped and failed decoding | Twenty-four runtime cases cover every shared code in both row kinds. |
| Missing or invalid reason codes are rejected | Four runtime cases isolate missing and unknown codes for both row kinds. |
| S3A2-141: Markdown import disposal and late navigation | Six dialog cases cover current success, retirement and unmount with late 201/401 responses, and current 401. Retirement must join the held request. |
| S3A2-142: attachment and rich-paste retirement | Seven editor cases cover a delayed response body, late success/failure, no later upload, unchanged document and no stale error. Rich paste covers session and editor retirement. |
| S3A2-143: current and obsolete private 401 | The dialog cases and two attachment cases assert current stamped notification and replacement-session safety. |

The report additions are `merge.acceptance.scene.test.ts` and
`merge.boundary.runtime.test.ts` in the report directory.
The root addition is `fk/root/merge-report.runtime.test.ts`.
The ingest additions are `import/MarkdownImportDialog.retirement.test.tsx` and
`web/src/editor/uploads.retirement.test.ts`.

## Verification

| Focused run | Files | PASS | FAIL | Exit |
|---|---:|---:|---:|---:|
| Import report directory | 7 | 97 | 0 | 0 |
| Root session story, shipped runtime, report replacement and navigation | 4 | 27 | 0 | 0 |
| Markdown dialog and editor uploads | 2 | 15 | 0 | 0 |
| **Distinct local total** | **13** | **139** | **0** | **0** |

The total includes **53 new cases** and **86 retained cases**.
`npm run typecheck` and the browser-module `tsrs` check exit 0.
The [receipt](main-merge-acceptance.receipt.json) records exact commands, exit
codes, output tails and test source hashes. Every Vitest run has an outer
deadline, one worker and `--testTimeout=5000`.

The first new dialog run has six fixture failures: the file input is in the
modal portal. The fixture now finds the input through the visible dialog.
All six cases pass without assertion changes. No product RED remains in these runs.
Earlier local acceptance totals remain receipts for their stated revisions.
This report does not claim a fresh run of those earlier full suites.

## Browser and gate limits

Two new Playwright cases cover desktop and phone error/warning reports.
They use a real stored import, then intercept its response to set the error and
warnings. They check retained counts, warning order, layout, screenshots and
removal after a real missing-job response. They do not prove server error creation.
Both cases compile. The original authoring receipt records them as **NOT RUN**.
Both subsequently pass in the [first full gate run](gates-2.md). That full run
remains failed on other cases. Use the existing onboarding gate:

```sh
npm run gate:onboarding -- --only=A5,A6,A8,X3,X4
```

The original authoring task starts no app service, container, browser test or
extra worktree. It makes no product or formal changes.
The product build receipt and Astra's source rebind remain separate evidence.
