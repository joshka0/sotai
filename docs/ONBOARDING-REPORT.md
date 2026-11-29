# Onboarding layer 1

Status: Implementation checks complete. R3 has an independent coordinator PASS;
its automated RED is retained below.
Model: GPT-6 Astra, high effort, in Codex. No delegation.
Branch: `feat/onboarding`.
Product implementation: `a9dee9f`; reviewed test correction: `0662250`;
Docker lockfile correction: `e653f79`.

## Changes

- First run means the instance has no spaces. Only an instance admin sees
  the start screen. Other users land on a readable space or an access
  message with sign-out.
- The start screen offers Confluence import, a blank space and a starter
  template. The starter transaction creates Home, How we work, Runbooks
  and the Meeting notes template under `_templates/`.
- Import jobs and reports live in Postgres. Page failures do not stop other
  pages. Reports and space-home links survive restart. Interrupted jobs keep
  saved results and record the interruption. Credentials are not saved.
- Hint dismissal is a server-side user preference. Anonymization clears it.
  Driver.js is pinned to 1.10.2. The tour starts only from the user menu or
  quick switcher and selects visible controls, including in the phone drawer.
- AI entry points follow the instance policy. Invite acceptance uses System
  theme. Empty views use plain text and the space name. Editors have a main
  New page action. Sidebar controls and tabs have valid interactive markup.

## Contract decisions

[ADR 0015](adr/0015-onboarding-and-import-reports.md) records the first-run
meaning and job storage. The coordinator classified completed import reports
as team history. The creator reference stays on the anonymized Former member
row. Reports contain no credentials or personal profile data. Anonymization
clears `dismissed_hints`.

Migration `db/migrations/058_onboarding.sql` was committed at `7d99da7`.
The coordinator's removal-gate classification and fixture commits,
`86b0b42` and `ac1bb3a`, are merged. U3 checks a non-empty retained report.

The old wizard came from `bd82385`. Its comment and test described automatic
space/page creation and `/welcome` as a second creation path. The current
brief and acceptance contract replace that behavior. There is no compatibility
route. The removed wizard test is declared in
`e2e/onboarding/REMOVED-TESTS.md`.

## Evidence

Counts come from saved JSON receipts. Gate commands use disposable local
services. No live deployment or live data was changed.

| Check | Result | Receipt |
|---|---|---|
| Baseline onboarding | 24 PASS, 66 RED, 1 prerequisite RED | `e2e/onboarding/artifacts/1793042397315-57824/results.json` |
| Typecheck | PASS, tsrs | `artifacts/onboarding/typecheck.log` |
| Full suite, two workers | 5,292 PASS, 0 failed, 2 skipped; no runtime errors | `artifacts/onboarding/suite-1793047236388/results.json` and `runtime.json` |
| Corrected H6 before product fix | Desktop PASS, phone RED; 9 PASS and 1 RED overall | `e2e/onboarding/artifacts/1793046725602-53562/results.json` |
| Full onboarding content | 92 PASS; all other totals zero | `e2e/onboarding/artifacts/1793046923634-82689/results.json` |
| Full revised theme content | 280 PASS; all other totals zero | `e2e/theme/artifacts/1793048422788-25921/results.json` |
| OCR content | 20 PASS; all other totals zero | `e2e/ocr/artifacts/1793049099080-43793/results.json` |
| Content layers 2/3 | 80 PASS, 1 RED: T3 startup observer timeout | `e2e/content-layer23/artifacts/results-1793049278419-71408.json` |
| Unchanged T3 rerun | 1 PASS; all other totals zero | `e2e/content-layer23/artifacts/results-1793052080259-77555.json` |
| Authorization HTTP, offline IDs, sign-in | Each R1 group PASS; sign-in 67 PASS | `e2e/onboarding/artifacts/1793048413748-24467/results.json` and nested reports |
| First regression invocation | 5 PASS, 1 RED, 4 BUDGET | `e2e/onboarding/artifacts/1793048413748-24467/results.json` |
| Full regression suite, one worker (R2) | 5,292 PASS, 0 failed, 2 skipped; no runtime errors | `e2e/onboarding/artifacts/1793052561586-59422/results.json`, `R2-suite.json` and `R2-runtime.json` |
| Reviewed trash-page check | 7 PASS | `artifacts/onboarding/trash-review-results.json` |
| R3 independent review | Coordinator PASS; automated gate remains RED | `e2e/onboarding/artifacts/1793052168978-94367/R3-review.json` and `R3-changes.patch` |
| Docker build and deployment smoke | 2 PASS; all other totals zero | `e2e/onboarding/artifacts/1793052323588-23438/results.json` |
| Full user-removal content | 79 PASS; all other totals zero | `e2e/user-removal/artifacts/1793052403671-34345/results.json` |

The content gate's final phone screenshot shows the tour on the visible page
button: `e2e/onboarding/artifacts/1793046923634-82689/screens/043-open-tour-step-dark-phone.png`.
The start screen and dark phone hint screenshots were also viewed.

The first regression invocation reached its fixed 60-minute budget during
R2. R2, R3 and the two R4 cases were unfinished. The runner confirmed cleanup.
These cases were split into separate invocations without changing the budget.

T3 waited 10 seconds for server startup to reach a locked migration table.
The unchanged rerun passed. Load was recorded in
`artifacts/onboarding/t3-rerun-uptime.txt`; the coordinator classified the
initial timeout as load. Its original RED receipt is retained.

## Independent gate corrections and review

The implementer did not edit executable files under `e2e/onboarding/`.
The following corrections came from independent authors and were merged:

- `20fe9a7`: A4 excludes the structural space-root folder from the content
  count. The product tree API and the three content assertions are unchanged.
- `557686e`: the theme gate samples the first-run screen at `/` before any
  space exists. Other logo checks use the text-page header. No case opens
  `/welcome`.
- `55724d1`, then `0621e23`: H6 checks desktop and phone target occlusion.
  The final probe removes Driver's pointer-event classes during the check.
  It failed on the unchanged `10bc451` tour before the product fix.

R3 compares with `7bdfd40`, which predates required merges from main. Its
receipt at `0662250` has no undeclared deletion and no changed existing script.
The 23 timeout-pattern hits come from nine user-removal gate files unchanged
from main `c8ec583`. Of 52 review paths, 35 are unchanged from that main,
10 changed through the approved independent theme/removal gate branches,
and seven are modified tests from this implementation. The declared wizard
test deletion is separate.

The coordinator independently reviewed and approved the test changes:

- Four tree-row selectors use `data-tree-page-id` after the accessibility fix.
- Invite setup no longer clicks the removed Light field.
- The table-page mock supplies `useAuthOptional`.
- The whiteboard-import polling helper accepts an asynchronous check with the
  same timeout. Persistent-job callers await the database read.
- The trash test pins the literal sentence, "Deleted pages appear here until
  you restore or remove them." The bundle-derived assertion was rejected and
  corrected in `0662250`; the file then passed all seven tests.
- The obsolete wizard test was removed as declared in `REMOVED-TESTS.md`.

The coordinator's R3 disposition is PASS: no check was loosened or given a
longer timeout. The automated RED and its patch remain as evidence.

## Failures corrected during implementation

The initial implementation run exposed an AI hint aimed at a hidden composer,
nested interactive sidebar controls and non-tab controls inside a tablist.
These were fixed and the full content gate passed. One run was invalid because
an export changed while the server was loading. All later runs froze source.

The first full suite also found instrumentation import order and stale test
fixtures. Instrumentation is again the first import. The reviewed fixture
changes preserve the original assertions except the declared wizard removal
and the approved visible-copy change. The full two-worker rerun passed.

The first R4 build failed because npm 11 had dropped two bundled WASM records
from the lockfile. npm 10 in the image refused `npm ci`. Two package-lock-only
attempts through Socket Firewall changed nothing. Commit `e653f79` restores
the original bundled records from main, with no dependency version upgrade.
The Docker build, native SDK check and deployment smoke then passed.

## Reproduce

```sh
npm run typecheck
node --import tsx artifacts/onboarding/run-suite.ts
npm run gate:onboarding
npm run gate:onboarding -- --regressions
npm run gate:content-layer23 -- --only=T3
npm run gate:onboarding -- --regressions --only=R2
npm run gate:onboarding -- --regressions --only=R3,R4
npm run gate:onboarding -- --regressions --only=R4
npm run gate:user-removal
npm test -- web/src/app/trash/TrashPage.test.tsx --maxWorkers 1
```

The saved suite runner starts a private Postgres/Redis/asset stack and invokes
`npm test -- --maxWorkers 2` with `DATABASE_URL`. R1 runs the full theme content
gate. R4 builds the Docker image and runs `deploy/smoke.mjs` against it.

## Cleanup and limits

The final content, theme, OCR, R2, R4 and user-removal receipts confirm cleanup.
No owned container, volume, test image, `data/` or `web/dist/` remains. Generated
tracked gate reports were saved with the evidence and returned to their
committed contents. Temporary scripts, logs, lock-repair copies and the
dependency tree installed for this run were removed.

The supplied worktree and ignored receipts remain for coordinator review.
The unmerged branch is `feat/onboarding`; nothing was pushed. No worktree or
agent pane was created. The live OrbStack release and port-forward were not
changed. The coordinator's shipping decision remains separate.
