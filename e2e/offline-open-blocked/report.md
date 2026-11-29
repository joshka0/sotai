# Offline open blocked by another tab gate

Run: 2026-11-09T10:02:07.480Z

Source under test: `8137bd04df969860ff11e26dcd320f00fc574625` (clean web, server and shared).

Client build stamp: `d7c778acb623d578d3adbce46d6496d4385aaf1ec2b8a993a3825a8336d41c6a` (reused).

Reproduce: `npm run gate:offline-open-blocked`

Exit code: 1. Cases: 12. Passed: 5. Failed: 7.

Each case has a Playwright trace and screenshots under `artifacts/test-results/`.
Open a trace with `npx playwright show-trace <path>/trace.zip`. The server log is `artifacts/server.log`.

| Item | Case | Result | First failure |
|---|---|---|---|
| 01 | [01] with an old tab holding version 1, a second new tab renders a server page and requests it | FAIL | Error: the page body must render while the old tab holds the database expect(locator).toContainText(expected) failed Locator: getByRole('main') |
| 02 | [02] with an old tab holding version 1, getAll, put and delete on both stores settle within 2 s | FAIL | Error: dirty.getAll did not settle within 2000 ms: it waits for the old tab expect(received).toBe(expected) // Object.is equality Expected: true |
| 03 | [03] with an old tab holding version 1, a second new tab renders a page and then navigates to another | FAIL | Error: expect(locator).toContainText(expected) failed Locator: getByRole('main') Expected substring: "Hiring plan" |
| 03 | [03] with an old tab holding version 1, the second store, a retry and a later store object settle within 2 s | FAIL | Error: second store did not settle within 2000 ms: it waits for the old tab expect(received).toBe(expected) // Object.is equality Expected: true |
| 04 | [04] while blocked, the app reports offline storage as unavailable in the retained-work notice | FAIL | Error: expect(locator).toContainText(expected) failed Locator: getByRole('main') Expected substring: "Release checklist" |
| 04 | [04] while blocked, a write made in the tab stays readable in the same tab | FAIL | Error: dirty.put did not settle within 2000 ms: it waits for the old tab expect(received).toBe(expected) // Object.is equality Expected: true |
| 05 | [05] when the old tab closes, the pending upgrade completes and legacy records stay | FAIL | Error: dirty.getAll while blocked did not settle within 2000 ms: it waits for the old tab expect(received).toBe(expected) // Object.is equality Expected: true |
| 06 | [06] a blocked request that later succeeds leaves no connection that blocks a third tab | PASS |  |
| 07 | [07] without an old tab, the app opens version 2, keeps legacy records, and renders the page | PASS |  |
| 07 | [07] without an old tab, version 2 opens, legacy records stay, and written data is read back after a reload | PASS |  |
| 08 | [08] a newer tab that requests a higher version gets through, and the next store call opens again | PASS |  |
| 09 | [09] an open that fails with an error rejects into memory, and a later call opens the database again | PASS |  |
