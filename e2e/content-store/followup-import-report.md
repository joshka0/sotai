# Content store gate run

Source: `6e36190a0dab4dc69f2a7131601f209bee0b2109`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T19:21:53.836Z. Elapsed: 28518 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only I1,I3`.

Frozen failure list SHA-256: `24ad44d58298524c063ab2a7a69672a701503b06b78fe7a5d90d174772300fc8`.

Results: {"PASS":5,"RED":2,"PREREQUISITE-RED":0,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| I1 | FAIL | 6/6 |
| I3 | FAIL | 1/1 |
| I1 | FAIL | 6/6 |
| I3 | FAIL | 1/1 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| I1 | doc: startup imports the old-format file once and reads it back | PASS | ; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | board: startup imports the old-format file once and reads it back | PASS | ; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | table: startup imports the old-format file once and reads it back | PASS | ; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | form: startup imports the old-format file once and reads it back | PASS | ; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | base: startup imports the old-format file once and reads it back | PASS | ; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | canvas: startup imports the old-format file once and reads it back | RED | AssertionError [ERR_ASSERTION]: legacy legacy-canvas.canvas was not imported into node tree  0 !== 1 ; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I3 | Git routes return 404, a new space has no .git | RED | AssertionError [ERR_ASSERTION]: new spaces must not get a Git repository  true !== false ; Created doc 01M5JH0Y3WNE5AD1MCD8T1406F; Valid-SHA positive control: archived server returned 2xx for 1aa0d7f630923276ad586db420f3e7fb1c1ecf28 on 01M5JH0EESCSGGKXJYVB6YK9P4; 3 evidence entries omitted; see JSON; GET /api/pages/01M5JH0Y3WNE5AD1MCD8T1406F/history/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa: 404; POST /api/pages/01M5JH0Y3WNE5AD1MCD8T1406F/restore/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa: 404; GET /api/pages/01M5JH0EESCSGGKXJYVB6YK9P4/history/1aa0d7f630923276ad586db420f3e7fb1c1ecf28: 200; POST /api/pages/01M5JH0EESCSGGKXJYVB6YK9P4/restore/1aa0d7f630923276ad586db420f3e7fb1c1ecf28: 200; New space .git exists=true |

Full evidence: `artifacts/followup-import-results.json`. Owned server output: `artifacts/server-99659.txt`. All fixture content is synthetic.

The source SHA names the merged checkout under test. Gate hashes identify the independent observer. This focused follow-up run does not judge the unfinished implementation. See GATE-REPORT.md for scope and remaining contract decisions.
