# Offline page-id swap gate

Run: 2026-10-23T15:46:51.400Z

Source under test: `b683221997cb2fdc1c13500b4fa94e43be8a134b` (clean web, server and shared).

Client build stamp: `cae1ce89105cdad6195c5dac3f24c8df18e297386a8061a3d72d19c52f900259` (reused).

Reproduce: `npm run gate:offline-ids`

Exit code: 1. Cases: 17. Passed: 16. Failed: 1.

Each case has a Playwright trace and screenshots under `../offline-ids/artifacts/test-results/`.
Open a trace with `npx playwright show-trace <path>/trace.zip`. The server log is `../offline-ids/artifacts/server.log`.

| Item | Case | Result | First failure |
|---|---|---|---|
| 01 | [01] an offline page syncs under a new server id with its title and text | PASS |  |
| 02 | [02] the server answers 404 for the device id, also to its creator | PASS |  |
| 03 | [03] text typed before, during and after the in-flight create reaches the server once | FAIL | Error: server page 01M5MQ48KJQ24ZBWVNWR3JWV3B must hold GATEAFTERITZ1P6 server page 01M5MQ48KJQ24ZBWVNWR3JWV3B must hold GATEAFTERITZ1P6 expect(received).toContain(expected) // indexOf |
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
