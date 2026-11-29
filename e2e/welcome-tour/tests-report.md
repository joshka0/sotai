# Welcome tour tests report (JOS-40, Round 12)

## Exact commands and summary

### 1. Typecheck & lint
```bash
npx tsrs -p tsconfig.json --noEmit
npm run -s lint
```
- `npx tsrs -p tsconfig.json --noEmit`: **Pass** (0 errors).
- `npm run -s lint`: **Pass** (`oxlint: no findings beyond oxlint-baseline.json`).

### 2. Browser suite (two consecutive runs)
```bash
node e2e/welcome-tour/run.mjs
node e2e/welcome-tour/run.mjs
```
Environment: built app in `web/dist` (`NODE_ENV=production`), fresh Postgres database `effect_folio_tour_tests`, Redis prefix `effect-folio:tour-tests:` (both created and dropped by `run.mjs` on each run), Chromium headless via Playwright (`e2e/welcome-tour/playwright.config.ts`).

- **Run 1:** **36 passed / 36** (53.8s) — 0 failed.
- **Run 2:** **36 passed / 36** (51.8s) — 0 failed.
- **Untested items:** None (all items F1–F29, G1–G12, T1–T14 are covered and passing).

## Fix applied in Round 12
- **`G10 G11 G12`** (`e2e/welcome-tour/tours.browser.ts`): waited for `plan1`'s `"Step 2 of 2"` announcement to land in `__toursTestAnnouncements` before clearing the array for `plan2`, and polled for `plan2`'s 3 announcements (`started`, `Step 2 of 2`, `finished`). Checked `F17` in `e2e/welcome-tour/tour.browser.ts` (already waits 500ms after each step without mid-test clearing).

## Browser test results (both runs)

### `e2e/welcome-tour/tour.browser.ts` (22 / 22 passed)

| Test | Items | Run 1 | Run 2 |
|---|---|---|---|
| `F1`–`F25 F26 F27` (all 22 tests) | F1–F29 | **Pass** | **Pass** |

### `e2e/welcome-tour/tours.browser.ts` (14 / 14 passed)

| Test | Items | Run 1 | Run 2 |
|---|---|---|---|
| `G1 G2 T8 T9 T10` | G1, G2, T8, T9, T10 | Pass | Pass |
| `G3 G4` | G3, G4 | Pass | Pass |
| `G5` | G5 | Pass | Pass |
| `G6 G7` | G6, G7 | Pass | Pass |
| `G8` | G8 | Pass | Pass |
| `G9` | G9 | Pass | Pass |
| `G10 G11 G12` | G10, G11, G12 | Pass | Pass |
| `T1 T3 T4 T5 T6` | T1, T3, T4, T5, T6 | Pass | Pass |
| `T2` | T2 | Pass | Pass |
| `T7` | T7 | Pass | Pass |
| `T11` | T11 | Pass | Pass |
| `T12` | T12 | Pass | Pass |
| `T13` | T13 | Pass | Pass |
| `T14` | T14 | Pass | Pass |
