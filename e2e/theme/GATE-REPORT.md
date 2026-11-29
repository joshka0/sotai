# Instance theme gate baseline

## First-run scene revision (2026-10-26)

The gate replaces the populated-instance `/welcome` scene with the first-run
start screen at `/`. It signs up the bootstrap instance admin, checks that
`GET /api/spaces` returns no spaces, and samples both modes before creating
any space. It checks again that sampling created no space. T1 keeps the same
colour observer and rules. T2 checks the saved first-run text.

The onboarding contract is `feat/onboarding-gate` at
`20fe9a7efe989a625c6e820a03185f4162c452ec` (`CONTRACT.md` and A1, A2, H1, H5
in `FAILURE-LIST.md`). The old scene came from gate commit `d0991b8`.
The contract now requires `[data-testid="start-screen"]` at `/`.

The coordinator approved moving the existing T3 and V3 logo checks to the
text-page header. Their assertions stay unchanged. T3 also checks the logo
saved with each first-run sample. These four added T3 cases bring the full
registered gate to 280 cases. No gate case navigates to `/welcome`.

### Main baseline

Command: `npm run gate:theme -- --only=T1,T2`. Exit: **1**, as expected.
Product source: `main` at `c8ec58324f2d8223d0117dc57bf281bbdfd4b46c`.
The gate edits were uncommitted during this run. The receipt saves the exact
gate sources and hashes; the current gate files match those hashes.

Receipt: `artifacts/1793043930255-17343/results.json`.
Elapsed: **315,685 ms**, within the 1,200,000 ms budget.

| Item | PASS | PREREQUISITE-RED | RED | HARNESS_ERROR | BUDGET |
|---|---:|---:|---:|---:|---:|
| T1 | 48 | 4 | 0 | 0 | 0 |
| T2 | 34 | 4 | 0 | 0 | 0 |
| Total | 82 | 8 | 0 | 0 | 0 |

All eight prerequisite results concern the missing first-run start screen:
two themes, two modes, T1 and T2. Every other selected case passes.
The four `*-start-screen-missing.json` files and screenshots show the old
wizard at `/`. Both `*-first-run-spaces.json` files record empty space lists
before and after the samples. This is an absent product prerequisite, not
a timeout or a colour-comparison failure.

An earlier invocation found a gate defect before selecting cases. The new
check expected `[]`; the actual API response is `{ spaces: [] }`.
The check now reads the existing response field. That receipt remains at
`artifacts/1793043628324-82443/results.json`: one SETUP HARNESS_ERROR,
exit **1**. The successful baseline above is a separate invocation.

### Verification and limits

Gate `tsrs` passes: `node_modules/.bin/tsrs -p e2e/theme/tsconfig.json --noEmit`.
`git diff --check` passes. The final run also builds the real web app.
Executor: GPT-6.1 Sol, high effort. No delegation occurred.

T3, V3, the full theme gate and regressions were not run for this revision.
The new start screen is absent on this baseline, so its passing colour,
brand-name and logo behavior remains for onboarding integration to prove.
No product code changed.

Both invocations record `cleanupDone: true` and `dataAbsent: true`.
Readback confirms no owned container, volume or network remains.
The gate removes its data, generated theme files and web build.
The installed dependency tree is removed after verification.
Receipts, source snapshots, logs and screenshots remain in ignored artifacts
in this coordinator-owned worktree. The unmerged branch is
`feat/theme-gate-first-run`. No push, release change or port-forward change
occurred.

## Original pre-theme baseline

The independent theme gate is complete. The product has no theme support.
No product code changed. The coordinator's failure-list amendment `06b0b9c`
was merged before gate work continued. All results below use the real server.
Browser cases use Playwright Chromium.

## Commands

```sh
npm run gate:theme
npm run gate:theme -- --regressions
npm run gate:theme -- --only=C2
npm run gate:theme -- --regressions --only=R5
npm run typecheck
node_modules/.bin/tsrs -p e2e/theme/tsconfig.json --noEmit
```

Dependencies were installed through Socket Firewall. PDF exports use installed
Google Chrome. No external service credentials are required.

## Complete theme run

The complete run tested gate source `e6d15685965f0f808c7da9e46616e83a4d87fe79`.
Product source is unchanged from `8f2ae74`. Command: `npm run gate:theme`.
Exit: **1**. All 228 cases finished in 523,340 ms, within the 1,200,000 ms budget.
The raw receipt records **11 PASS and 217 RED**, with zero HARNESS_ERROR,
PREREQUISITE-RED or BUDGET results.

| Item | PASS | RED | Observation |
|---|---:|---:|---|
| T1 | 0 | 52 | All 13 screens ran under both themes and both modes. Root tokens are absent. Chrome uses fixed colours. |
| T2 | 0 | 38 | The selected name is absent from browser, share/public, export and MCP locations. No email check exists. |
| T3 | 0 | 4 | Generated logos and favicon are absent. |
| T4 | 2 | 2 | The no-font theme retains the default stack. The test-brand font is absent. |
| T5 | 0 | 14 | Theme tokens are absent. The explicit-dark grid stays light under `html[data-theme="dark"]`. |
| V1 | 0 | 10 | Missing tokens, invalid colours, missing logo and unknown keys reach a listening server. |
| V2 | 0 | 88 | Invalid contrast pairs and values just below the AA limits do not prevent startup. |
| V3 | 0 | 8 | The theme file is ignored. Hostile fields and literal replacement names cannot satisfy the contract. |
| C1 | 4 | 0 | Content colours, table chips, board notes, editor cell colours and collaborator colours match. |
| C2 | 5 | 1 | Exports match. The table comparator incorrectly includes a database write timestamp. See the correction below. |
| Total | 11 | 217 | All selected cases finished. No harness or budget errors occurred. |

The C2 RED was a gate defect. The sole difference was `table.meta.updatedAt`
from two fresh databases. Commit `a3bb7cd` excludes that write timestamp.
Column identities, cell keys, values and stored board backgrounds remain checked.
The focused C2 rerun is recorded separately below. The complete receipt remains
unchanged; its counts are not replaced with counts from another invocation.

The V3 name contains the literal patterns `$&`, "$`", `$'` and `$1`.
The gate checks browser titles, Open Graph tags, share/public titles and page
heads, including source HTML parsed into an inert DOM. It compares head
structure to detect extra markup. These cases are RED because the configured
name is absent. They do not establish an injection exploit or safe handling.

## Focused checks

C2 rerun source: `a3bb7cdf8375162cae66b2136d9fb47b28cd568f`.
Command: `npm run gate:theme -- --only=C2`. Exit: **0**.
All **6 cases PASS** in 52,304 ms, with zero harness errors.
Receipt: `artifacts/1793008863372-19416/results.json`.
The corrected observer compares stored content, PDF and DOCX across both themes.

R5 was rerun after the exact PDF canvas exception. Source: `e6d1568`.
Command: `npm run gate:theme -- --regressions --only=R5`. Exit: **1**.
The scan finds **4,335** raw-colour entries. It finishes in 2,805 ms with zero
harness errors. Receipt: `artifacts/1793007977230-79823/results.json`.

## Complete regression run

Source: `89771e476976246c9d9bb7f16ae7ab6fde41a04f`.
Command: `npm run gate:theme -- --regressions`. Exit: **1**.
The run finishes in 2,850,867 ms, within the 3,600,000 ms budget.
Result: **9 PASS, 2 RED**, zero HARNESS_ERROR, PREREQUISITE-RED or BUDGET.

| Item | Result | Evidence |
|---|---|---|
| R1 | Five PASS | OCR 20/20; content-layer23 including the database outage; authorization 3,251 comparisons; offline IDs 17/17; sign-in 67/67. |
| R2 | PASS | 451 test files pass. 5,251 tests pass and two existing tests are skipped. The runtime receipt has no errors. |
| R3 | PASS | Existing checks and scripts are unchanged from the baseline. |
| R4 build | PASS | The real Docker image builds. |
| R4 default | PASS | The image passes the deploy smoke with fresh services. |
| R4 custom | RED | Functional smoke steps pass, but the mounted custom theme is ignored. |
| R5 | RED | The original scan finds 4,336 entries. The later exact PDF canvas exception removes one. |

The authorization gate reports 727 intrinsic cases as not run. The theme gate
does not claim these as tested. Later commits add theme cases, comparator
checks and declaration exceptions. The full regression run was not repeated
for those changes; the source receipt above identifies what ran.

## Evidence and controls

- [Complete theme case report](report.md).
- [Complete regression case report](regression-report.md).
- `artifacts/1793008067438-57662/results.json` records all 228 theme cases.
- `artifacts/1793004925431-10615/results.json` records all regression cases.
- Regression `child-evidence/` preserves sanitized child receipts and screenshots.
- Each run retains gate sources, source hashes, logs and generated fixture hashes.
- Theme screenshots and computed-colour JSON cover each screen and mode.
- `brand-explicit-dark-grid.png` visibly shows a white grid in the dark shell.
- Literal-name head receipts redact share capabilities.
- Export specimens and extracted content/colour receipts cover PDF and DOCX.
- Root and gate `tsrs` checks pass. `git diff --check` passes.
- Product source and the existing OCR/content-layer23 folders match the baseline.
- The contrast observer checks black/white at 21:1 and equal colours at 1:1.
- R5 controls cover utilities, CSS hex, bare DOCX hex and adjacent chrome outside each declaration exception.
- The PDF wrapper control exempts only `background:#fff` in `rasterizeSvg`'s `html,body` rule.
- Existing-data setup is refused without deleting the existing data.
- Busy port 5198 is refused; the control listener survives.
- No product modules are imported by the theme assertions.

## Later comparator corrections

The coordinator supplied implemented-theme evidence in
`feat-theming/e2e/theme/artifacts/1793009282933-3996/`. The welcome, text and
board receipts report only unpainted root SVG fills. T1 now samples fill and
stroke on the nine painted SVG element types named in the contract.

Chromium controls reproduce the container false failure before the fix. They
then pass while a planted raw-black child path still fails. A second control
reproduces an intermediate transition colour before the wait is added. The
final control passes after active sampled-element animations settle.
Control receipts and screenshots: `artifacts/svg-paint-controls/`.

The coordinator corrected the public branding rule after commit `7cd3a10`.
Public titles and `og:site_name` keep the owner's site name. T2 rejects the
case-sensitive whole words `Sotai` and `Folio` only in the public browser
title, `og:site_name`, `og:title` and `og:image:alt`. User-content descriptions
are excluded: the coordinator's run `1793010777612-65264` exposed a false
match against `folio-bg-yellow` in `og:description`. Any footer must show the
configured instance brand. Each T2 public case requires the fixed owner title
`Theme content sentinel · Theme specimens`, `og:site_name` equal to
`Theme specimens`, and fallback `og:image:alt` equal to `Theme specimens`,
under both themes and modes. The gate saves these values in
`*-public-identity.json`. V3 checks literal names on
app and share pages, including their Open Graph tags and page heads. Public
pages are outside that literal-name case.

Gate `tsrs` and the focused SVG/transition Chromium controls pass. Public
branding corrections were type-checked; they were not rerun against the real
server. The complete historical runs above were not repeated for these
comparator changes.

## State text contrast extension

V2 includes `accent`, `danger`, `warning` and `success` against each of
`background`, `surface` and `surface-muted`, at 4.5:1. All 21 earlier pairs
remain. The gate now has 33 contrast pairs and 136 V2 cases across both
files and modes, including the four existing near-AA cases. The full theme
invocation now selects 276 cases; the historical 228-case receipt above is
unchanged.

Each added mutant uses state colour `#f87171` against its target white
surface (about 2.77:1). It passes every other pair, including all earlier
pairs. Startup must refuse with that target pair and its measured ratio.
The gate asserts this isolation before each probe. The standalone controls
compare all 48 mutants to the previous 21-pair validator and pass. They also
confirm that all earlier pairs remain and that 136 V2 and 276 total cases
are registered. Receipt: `artifacts/state-text-contrast/controls.json`.
Gate `tsrs` passes. The new cases were not run against the real server in
this correction.

## Limits

C1/C2 passing while theme files are ignored proves baseline stability. The
same checks must pass together with T1–T5 after theme implementation.
V3 requires active configuration before safe handling can pass. R3 requires
independent review if an existing check changes. Browser evidence uses
screenshots and computed styles; it does not retain session-bearing traces.
The contract permits exact content declarations, not whole UI components.

## Cleanup

All completed receipts record `cleanupDone: true` and `dataAbsent: true`.
The gate removes its private containers, volumes, networks, generated themes
and app builds. Final logs, receipts and screenshots remain in ignored
`e2e/theme/artifacts/`. The gate Docker image is removed. The dependency tree
installed for this task is removed after verification.

No delegation, push, release change or port-forward change occurred. The
coordinator-owned worktree is retained with run evidence. The unmerged branch
`feat/theme-gate` retains the commits.
