# Offline page-id swap gate

This gate checks the items in [FAILURE-LIST.md](FAILURE-LIST.md). It drives
the built web client in headless Chromium against the real server. The cases
come from the failure list. The client code was read only to find selectors,
store names, and how to go offline.

Run from the repository root:

```sh
npm run gate:offline-ids
```

You need Node 24 or later, the installed dependencies (`@playwright/test`
1.63.0 and its Chromium headless shell), and a running Docker daemon.
To get the browser, run `npx playwright install chromium-headless-shell`.

## What a run does

1. The runner refuses occupied ports (4890, 4891, 5490, 6390) or an existing
   `data/` directory.
2. It builds `web/dist` when a file in `web/`, `shared/` or
   `package-lock.json` changed since the last gate build. The stamp is
   `web/dist/.offline-gate-stamp`.
3. It starts PostgreSQL 17 and Redis 7 in a new Compose project named
   `sotai-gates2-offline-<pid>-<id>`. PostgreSQL data stays in memory.
4. Before each case, the reset controller on port 4891 stops the server,
   empties the database and Redis, removes `data/`, and starts the server
   with `NODE_ENV=production` on port 4890.
5. Playwright runs the cases with one worker.
6. The runner stops the server, removes the Compose project and `data/`,
   and writes the report.

## Evidence

- `report.md`: counts and the first failure of each case.
- `artifacts/results.json`: the Playwright JSON result.
- `artifacts/run.json`: source revision, uncommitted source files, client
  build stamp, Compose project, and server PIDs.
- `artifacts/test-results/<case>/trace.zip` and screenshots (not committed).
  Open a trace with `npx playwright show-trace <path>`.
- `artifacts/server.log`: the server output (not committed).

## Fixture notes

- The bootstrap admin creates the space (rule 30). Item 17 invites a second
  user as viewer. Item 8 invites a second user as editor.
- The browser goes offline with Playwright's `context.setOffline`. The
  client trusts the browser `offline` event at once.
- A new page opens in **Reading** mode. The gate selects **Source** mode to
  type raw text.
- Item 10 replaces IndexedDB write methods in the page with methods that
  throw while a session-storage flag is set.
- Item 16 needs a canvas page. Canvas pages come only from `.canvas` files
  in an imported Git repository. The gate has no hermetic Git host, so this
  case fails as a blocked fixture until one exists.

## Self-check (2026-10-20)

Two defects were planted in an uncommitted copy of
`web/src/app/offline/syncEngine.ts`, one at a time, and then reverted.

| Plant | Expected red | Result | Report |
|---|---|---|---|
| Skip `swapDirtyDocId` | Item 11 | Not caught: item 11 stayed green | [plant-skip-dirty-remap.md](self-check/plant-skip-dirty-remap.md) |
| Children keep the parent's device id | Item 05 | Caught: item 05 red, all other cases unchanged | [plant-skip-child-parent-remap.md](self-check/plant-skip-child-parent-remap.md) |

Item 11 is weak. In the gate's flows the dirty store never holds a device
id, so a client that skips the dirty-queue remap still passes it.
