# Offline page-id swap gate

Run: 2026-10-20T11:53:12.045Z

Source under test: `25ca5f72fd39b737552094afb8661b358385a9de` with uncommitted changes: `M web/src/app/offline/syncEngine.ts`.

Client build stamp: `86b221238f9682ce815eaaddbd9db9fc49c411a9b36158ef06e1ad4f94efa34e` (rebuilt for this run).

Reproduce: `npm run gate:offline-ids`

Exit code: 1. Cases: 17. Passed: 9. Failed: 8.

Each case has a Playwright trace and screenshots under `artifacts/test-results/`.
Open a trace with `npx playwright show-trace <path>/trace.zip`. The server log is `artifacts/server.log`.

| Item | Case | Result | First failure |
|---|---|---|---|
| 01 | [01] an offline page syncs under a new server id with its title and text | PASS |  |
| 02 | [02] the server answers 404 for the device id, also to its creator | PASS |  |
| 03 | [03] text typed before, during and after the in-flight create reaches the server once | FAIL | TimeoutError: locator.click: Timeout 15000ms exceeded. Call log:   - waiting for locator('.cm-content').first() |
| 04 | [04] text typed after the swap reaches the server without a reload | FAIL | Error: the source editor must be open to type into expect(locator).toBeVisible() failed Locator: locator('.cm-content').first() |
| 05 | [05] an offline parent and child sync with the child under the parent server id | PASS |  |
| 06 | [06] a lost create answer is retried with the same key and leaves one page | FAIL | Error: expect(locator).toHaveCount(expected) failed Locator:  locator('[data-tree-page-id="01M5CJNJ4QWD1CKD6MW2EDE7EJ"]') Expected: 0 |
| 07 | [07] the same actor and retry key answer 201 then 200 with one page id | PASS |  |
| 08 | [08] another actor with the same retry key gets a different new page | PASS |  |
| 09 | [09] a reload right after the create answer settles with one server page | PASS |  |
| 10 | [10] an IndexedDB failure during the swap loses no text and makes no duplicate | PASS |  |
| 11 | [11] no dirty entry names the device id after the client settles | PASS |  |
| 12 | [12] no local page record names the device id after the client settles | FAIL | Error: local page store still names the device id local page store still names the device id expect(received).toBe(expected) // Object.is equality |
| 13 | [13] no y-indexeddb room is named for the device id; a remaining room is the server id | FAIL | Error: a database is still named for the device id a database is still named for the device id expect(received).toEqual(expected) // deep equality |
| 14 | [14] the rendered tree shows the page once under its server id and never the device id | FAIL | Error: expect(locator).toHaveCount(expected) failed Locator:  locator('[data-tree-page-id="01M5CJTWABJSVHGFF70B91JE5B"]') Expected: 0 |
| 15 | [15] the open URL changes to the server id without a reload, and the new URL reopens the page | FAIL | Error: the address bar must name the server id expect(page).toHaveURL(expected) failed Expected pattern: /\/p\/01M5CJW9GDJ5HG0E1HE4J7X6F3/ |
| 16 | [16] a canvas file card for an offline page links the server id after the swap | FAIL | Error: fixture blocked: no route creates a canvas page (POST /api/spaces with repoUrl answered 400 {"error":"repository imports need authorization node registration"}) expect(received).toBe(expected) // Object.is equality Expected: 201 |
| 17 | [17] a second user sees the page only under its server id | PASS |  |
