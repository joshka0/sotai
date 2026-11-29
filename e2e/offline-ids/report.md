# Offline page-id swap gate

Run: 2026-11-02T02:36:45.680Z

Source under test: `0c5aa890842d522733c866947db7642e43a6c852` (clean web, server and shared).

Client build stamp: `b6a146b9b585dab48a755c737f3e6b0d1da21c33bf54886603cb931b15d94698` (rebuilt for this run).

Reproduce: `npm run gate:offline-ids`

Exit code: 0. Cases: 17. Passed: 17. Failed: 0.

Each case has a Playwright trace and screenshots under `artifacts/test-results/`.
Open a trace with `npx playwright show-trace <path>/trace.zip`. The server log is `artifacts/server.log`.

| Item | Case | Result | First failure |
|---|---|---|---|
| 01 | [01] an offline page syncs under a new server id with its title and text | PASS |  |
| 02 | [02] the server answers 404 for the device id, also to its creator | PASS |  |
| 03 | [03] text typed before, during and after the in-flight create reaches the server once | PASS |  |
| 04 | [04] text typed after the swap reaches the server without a reload | PASS |  |
| 05 | [05] an offline parent and child sync with the child under the parent server id | PASS |  |
| 06 | [06] a lost create answer is retried with the same key and leaves one page | PASS |  |
| 07 | [07] the same actor and retry key answer 201 then 200 with one page id | PASS |  |
| 08 | [08] another actor with the same retry key gets a different new page | PASS |  |
| 09 | [09] a reload right after the create answer settles with one server page | PASS |  |
| 10 | [10] an IndexedDB failure during the swap loses no text and makes no duplicate | PASS |  |
| 11 | [11] no dirty entry names the device id after the client settles | PASS |  |
| 12 | [12] no local page record names the device id after the client settles | PASS |  |
| 13 | [13] no y-indexeddb room is named for the device id; a remaining room is the server id | PASS |  |
| 14 | [14] the rendered tree shows the page once under its server id and never the device id | PASS |  |
| 15 | [15] the open URL changes to the server id without a reload, and the new URL reopens the page | PASS |  |
| 16 | [16] an offline board opens under its server id after the swap | PASS |  |
| 17 | [17] a second user sees the page only under its server id | PASS |  |
