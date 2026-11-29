# Offline open blocked by another tab gate

This gate checks the cases in [FAILURE-LIST.md](FAILURE-LIST.md). It runs real
Chromium IndexedDB through Playwright. The "old tab" is a second page of the
same browser context. It opens `folio-offline` at version 1, creates the
legacy stores `pages` and `dirty`, and ignores `versionchange`
([oldTab.ts](oldTab.ts)).

Run from the repository root:

```sh
npm run gate:offline-open-blocked
```

Run one project or case (the runner still starts PostgreSQL and Redis):

```sh
npm run gate:offline-open-blocked -- --project module
npm run gate:offline-open-blocked -- --project app -g '\[01\]'
```

You need Node 24 or later, the installed dependencies (`@playwright/test`
1.63.0 and its Chromium headless shell), and a running Docker daemon. Free
ports: 4892, 4893, 4894, 5492, 6392. The runner stops with an error if one is
occupied.

## Two projects

| Project | Spec | What it drives | Cases |
|---|---|---|---|
| `app` | [app.spec.ts](app.spec.ts) | The built web client (`web/dist`) served by the real server, with PostgreSQL 17 and Redis 7 in a new Compose project `sotai-gates2-openblocked-<pid>-<id>` | 1, 3 (navigation), 4 (notice), 7 |
| `module` | [module.spec.ts](module.spec.ts) | The real `web/src/app/offline/db.ts`, unchanged, served by a Vite dev server on port 4894 (`harness/`). The spec calls its exported stores from `page.evaluate`. | 2, 3, 4 (memory reads), 5, 6, 7, 8, 9 |

In the `app` project the tab under test is the second new tab. One new tab
alone passes on the unfixed code: its open request fires `blocked`, and the
tab falls back to memory. That request stays queued in the browser. A second
open request from the same origin waits behind it and fires no event, so the
second tab shows "Loading the page…" forever. This is the incident.
[01], [03] and [04] of the `app` project use that set of tabs.

The app build bundles `db.ts` as a private module, so a test cannot call its
stores. The `module` project serves the same file with the same `@shared`
alias as `web/vite.config.ts`. The `app` project proves that the user-visible
page loads.

## Cases that this gate does not cover

Case 10 (every other versioned open) has no second target. `web/src/app`
opens no other IndexedDB database with an explicit version. `y-indexeddb`
opens the `folio-y-*` databases at version 1, which never needs an upgrade,
so no other tab can block it. If a versioned open is added, extend `app.spec.ts`.

Case 4, "writes stay readable in the same tab", is checked at the store, not
by typing in the editor.

## Evidence

- `report.md`: counts and the first failure of each case.
- `artifacts/results.json`: the Playwright JSON result.
- `artifacts/run.json`: source revision, client build stamp, Compose project.
- `artifacts/test-results/<case>/trace.zip` and screenshots (not committed).
  Open a trace with `npx playwright show-trace <path>`.
- `artifacts/server.log`: the server output (not committed).

Every wait is short (10 s for the page, 2 s for a store call, 45 s per case),
so a hang fails fast.
