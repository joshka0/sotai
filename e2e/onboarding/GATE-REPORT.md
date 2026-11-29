# Onboarding gate baseline

The onboarding gate is complete. It ran against the current product, which
has no onboarding layer 1 yet. No product code changed. The gate reads the
[failure list](FAILURE-LIST.md) at `7bdfd40` (with the operator's decisions
and the AI-off amendment) and selects by [the contract](CONTRACT.md). A8
(import report persistence, `68886fb`) was added after the content run; its
targeted run is below.

## Commands

```sh
npm run gate:onboarding
npm run gate:onboarding -- --regressions
npm run gate:onboarding -- --only=A5
node_modules/.bin/tsrs -p e2e/onboarding/tsconfig.json --noEmit
```

The gate added one exact dev dependency, `axe-core@4.10.3` (MPL-2.0), through
Socket Firewall. No external credential is needed.

## Content run

Gate source: `69286e0`. Command: `npm run gate:onboarding`. Exit: **1**.
All 90 cases finished in 673,942 ms, within the 1,200,000 ms budget.
Result: **24 PASS, 65 RED, 1 PREREQUISITE-RED, 0 HARNESS_ERROR, 0 BUDGET**.
Cleanup is complete: no container, volume, `data/` or `web/dist` remains.
Receipt: `artifacts/1793029718869-96366/results.json` (local, ignored by Git).
Load average was between 64 and 128 for most of the run. Server starts took
3.8 to 6.8 s.

| Item | PASS | RED | Observation |
|---|---:|---:|---|
| I1 | 3 | 0 | Invited, OIDC and member users land on a space home. |
| I2 | 0 | 3 | `/welcome` offers **Skip** and the wizard to non-creators. |
| I3 | 0 | 2 | No "ask your admin" page (`data-testid="no-space"`). |
| I4 | 2 | 0 | A grant or instance-wide change lands the waiting user on reload. |
| I5 | 2 | 0 | Invited and OIDC users read both instance-wide spaces as viewers. |
| I6 | 2 | 0 | Admin disable and SCIM deactivation both end the read. |
| I7 | 0 | 1 | The acceptance form asks for a theme. |
| A1 | 0 | 1 | No start screen. |
| A2 | 1 | 0 | With a space, `/` shows no start screen to admin or user. |
| A3, A4 | 0 | 2 | No start screen choices. |
| A5 | 1 | 1 | Control PASS: the existing job imports the fixture tree (3 pages). The start screen import is absent. |
| A6 | 0 | 2 | No import report for the partial or refused import. |
| A7 | 0 | 5 | No start screen to leave, double-click or reload. |
| A8 | – | – | Not in this run; see the import persistence run. |
| H1 | 3 | 0 | No tour or dialog at sign-up, invite acceptance or OIDC first sign-in. |
| H2, H3, H4 | 0 | 9 | No `data-hint` elements. |
| H5 | 1 | 2 | No **Take the tour** entry; nothing starts by itself. |
| H6 | 0 | 1 | No tour. |
| H7 | 0 | 1 + 1 prerequisite | Ask AI stays with AI off. The text check has no tour or hint to read. |
| H8 | 0 | 1 | `driver.js` is not a dependency. |
| E1 | 0 | 1 | The heading is the slug; the page says "no file on disk". |
| E2 | 2 | 0 | A viewer sees no create action on an empty space or folder. |
| E3 | 0 | 4 | No `data-testid="empty-state"`. |
| X1, X2 | 0 | 4 | No start screen or no-space page. |
| X3 | 4 | 16 | The empty space home has no axe violation in all four modes. Other screens are absent. |
| X4 | 2 | 8 | The empty space home fits 390x844. Other screens are absent. |
| S1 | 1 | 1 | 63 removed wizard keys or strings remain. Used onboarding keys exist. |

## Import persistence run (A5, A6, A8)

Gate source: `0db4fe5`. Command: `npm run gate:onboarding -- --only=A5,A6,A8`.
Exit: **1**. All 5 cases finished in 119,062 ms. Result: **1 PASS, 4 RED**,
0 HARNESS_ERROR. Cleanup is complete. Receipt:
`artifacts/1793030681196-20558/results.json` (local); the folder also holds
this run's `report.md`, so the committed `report.md` stays the full baseline.

| Item | Result | Observation |
|---|---|---|
| A5 | 1 PASS, 1 RED | The fixture control passes. The start screen import is absent. |
| A6 | 2 RED | No start screen import and no report. |
| A8 | RED | The gate starts the partial import through `POST /api/import/confluence`. Before the restart the job answers 200 with `status: error`: the broken page ends the whole job. After the restart it answers 404 `import job not found`. The report page and the space-home link are absent before and after. |

A8 compares the full job JSON, the report page (counts, failures, page links)
and the space-home **Import report** link before and after `Stack.restart()`.
The restart keeps the database, `data/` and Redis.

## Regression run

Gate source: `b9f8455`. Command: `npm run gate:onboarding -- --regressions`.
Exit: **1**. Elapsed: 3,233,380 ms of the 3,600,000 ms budget.
Receipt: `artifacts/1793026004976-39464/results.json` (local).

| Item | Result | Evidence |
|---|---|---|
| R1 | 5 PASS, 1 RED | theme, ocr, content-layer23, authz-http and sign-in pass. offline-ids failed case 11 on a 15 s fetch timeout. |
| R2 | PASS | 5,300 tests pass, 2 skipped, 0 failed; no runtime errors. |
| R3 | PASS | Only `package.json` and the lockfile changed against `7bdfd40`. |
| R4 | 1 PASS, 1 RED | The image builds. The smoke refused a `data/` folder that npm test left. |

Both REDs are harness or host faults, not product faults:

- offline-ids: load average was about 99. The standalone rerun,
  `npm run gate:offline-ids` at load 85 to 95, passed **17 of 17**. The log is
  in the receipt folder as `offline-ids-standalone-rerun.txt`.
- R4: npm test leaves empty `data/assets/` folders. Commit `6d53b41` makes R2
  record and remove them. The rerun
  `npm run gate:onboarding -- --regressions --only=R4` passed **both** R4
  cases (receipt `artifacts/1793029474926-37919/results.json`).
  `regression-report.md` shows that rerun.
- The offline-ids gate also leaves `web/dist`. Commit `69286e0` makes the
  regression runner remove a build that appears during its run.

The full regression run was not repeated after these two fixes. The next
regression run with the implementation shows them working.

## Limits

- The start screen, the "ask your admin" page, the import report, hints and
  the tour do not exist yet. Their REDs show that a contract element is
  missing. These branches of the gate have not yet run against a passing
  implementation. Expect harness defects there on the first implementation
  run, and fix them in the gate, not in the product.
- A5 and A6 use a local Confluence server. The control case proves that the
  existing job reads it. The fixture has no skipped page, so the skipped list
  is checked only for its count and shape.
- H4 checks focus, cover, `aria-modal` and `inert`. It does not type into the
  page behind a hint.
- X1 accepts an outline or a box shadow as visible focus.
- H6 requires focus on the **User menu** button after Escape. This is stricter
  than the failure list; the contract states it.
- S1's used-key check covers `onboarding.*` keys only.
- I2 counts **Skip** on `/welcome` as a control that creates a space, because
  today's **Skip** creates on a first run.

## Contract decisions to confirm

- AI off is the key state (no shared key, personal keys off), set through the
  admin routes (`2155fd9`).
- Hint dismissal is read from `user.dismissedHints` in `GET /api/auth/state`
  and written with `PATCH /api/me/preferences` `{ dismissHint }`.
- The import report is a `report` field on `GET /api/import/jobs/:id` and
  the route `/import/:jobId`. Jobs and reports are stored in Postgres and
  survive a restart (coordinator decision, A8, `68886fb`).

## Maintenance 2026-10-27

D1 and ADR 0016 replace key presence with an explicit instance runtime.
`server/assistant/settingsRoutes.ts:32` returns Off until an instance admin
selects Cursor. This confirms the H2, H3 and H4 fixture defect. The gate
selects Cursor once in the populated-instance setup. All hint assertions stay.
H7 selects Off through the same route and keeps every visibility assertion.

Every changed source or contract line has this reason:

| File and lines after this change | Reason |
| --- | --- |
| `access.ts:16` | Select Cursor as the instance admin before the assistant hint cases. |
| `help.ts:133` | Name the approved Off condition in the existing fixture comment. |
| `help.ts:135` (replaces old lines 135-136) | Select Off directly; remove the obsolete shared-key deletion, receipt note and personal-key policy setup. |
| `CONTRACT.md:133-135` | Define Off by the instance runtime and its existing admin route. |
| `CONTRACT.md:138-139` | State that the visible Ask AI fixture requires Cursor and personal keys allowed. |
| `FAILURE-LIST.md:114-117` | Mark the old key-presence amendment superseded by D1 and ADR 0016; preserve H7's outcomes. |
| This section | Record the maintenance rationale, checks, receipts and remaining failures. |

The earlier key-state decision in this report is historical. D1 and ADR 0016
now define the fixture. No hint, focus, dismissal, layout or tour assertion is
removed or loosened.

The gate type check passes (exit 0):

```sh
./node_modules/.bin/tsrs -p e2e/onboarding/tsconfig.json --noEmit
```

### Maintenance verification

`npm run gate:onboarding` exits 0. Receipt:
`artifacts/1793108863412-43128/results.json`, SHA256
`dca4187467985fb4f60d40536c1ddeb385296a6a46b198778891236883724a81`.
Parsed JSON totals: 92 PASS, 0 RED, 0 PREREQUISITE-RED,
0 HARNESS_ERROR, 0 BUDGET. Source is
`555e3f83600fcf06ea2c08eb11552dfbc9997069` plus the gate fixture edits.
The source hashes and screenshots are in the receipt folder.
H2, H3, H4 and the H7 runtime-Off case all pass with their assertions retained.

Elapsed time is 421674 ms. Receipt load averages start at 60.8/45.2/52.0
and end at 68.3/59.6/57.2. No case times out or needs a retry.
`cleanupDone` and `dataAbsent` are true. The runner removes its private
services, browser, mocks and web build. The generated run report is kept in
the receipt folder; the historical committed `report.md` stays unchanged.
No regression mode or full unit suite is claimed.

### Maintenance cleanup

Fresh readback in `artifacts/1793108863412-43128/maintenance-cleanup.json` confirms that
all seven maintenance Compose projects have no containers, volumes or networks.
All 16 fixture ports bind and release. `data/`, `web/dist` and `node_modules`
are absent. The two temporary historical-report copies are removed.
The historical committed run reports stay unchanged; all requested receipts stay.

Only `e2e/` changes in this task. No product code, release, AWS resource,
deployment or port-forward changes. Nothing is pushed. No worktree is
created. The coordinator's `feat/assistant-bedrock` worktree and unmerged branch
stay with the run evidence. Model: GPT-6.1 Sol, high effort; no delegation.
