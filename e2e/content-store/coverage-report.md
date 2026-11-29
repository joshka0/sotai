# Content store gate run

Source: `e29136682b75c7db72031ddc603a30be9efd6bae`. Product diff from HEAD: 0 bytes.

Started: 2026-10-22T18:55:48.497Z. Elapsed: 19423 ms. Budget: 1,200,000 ms.

Reproduce: `npm run gate:content-store -- --only D3,F2,I1`.

Frozen failure list SHA-256: `766c349574a1ba11779f5c964425348798d77af52d611243c7b36b3d6afd671e`.

Results: {"PASS":0,"RED":10,"PREREQUISITE-RED":10,"PARKED":0,"HARNESS_ERROR":0,"BUDGET":0}.

PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.

| Item | Outcome | Finished scenarios |
|---|---|---|
| D3 | FAIL | 1/1 |
| F2 | FAIL | 13/13 |
| I1 | FAIL | 6/6 |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| D3 | doc: restore ignores poisoned trash file and keeps last flush | RED | AssertionError [ERR_ASSERTION]: restore lost the last flushed text and read the trash file; Created doc 01M5JFGNTFAAFDZGGF1D1BAVH0; Row unavailable: relation "page_content" does not exist; Pre-delete control: last typed token exists in both committed ydoc_state and the mirror; Restored GET: last flush=false, trash poison=true |
| F2 | PUT: mirror permission failure cannot fail a commit | RED | AssertionError [ERR_ASSERTION]: PUT while mirror read-only: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JFGR6D1WYCPAKP09RYDH1G; Row unavailable: relation "page_content" does not exist |
| F2 | MCP: mirror permission failure cannot fail a commit | RED | AssertionError [ERR_ASSERTION]: MCP update_page refused: [{"type":"text","text":"EACCES: permission denied, open '<repository>/data/repos/content-gate-4a1e265e/.content-5f96badb-f1c3-44e1-b961-7c0041ab3cc8.md.63748.mvjwj66b0vqnie.tmp'"}]; Created doc 01M5JFGREEGKNAZ3WCCTN7FRN5; Row unavailable: relation "page_content" does not exist; MCP update_page isError=true |
| F2 | collab: mirror permission failure cannot fail a commit | PREREQUISITE-RED | Error: relation "page_content" does not exist; Created doc 01M5JFGRN1E7006DSYQDMW53ET; Row unavailable: relation "page_content" does not exist |
| F2 | property: mirror permission failure cannot fail a commit | RED | AssertionError [ERR_ASSERTION]: property while mirror read-only: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JFGTV9WVD8XWC5SQZJ02EK; Row unavailable: relation "page_content" does not exist |
| F2 | board: own route commits while mirror is read-only | PREREQUISITE-RED | Error: relation "page_content" does not exist; Created board 01M5JFGV3JBQMQX7XRY4EC0AWF; Row unavailable: relation "page_content" does not exist |
| F2 | table: own route commits while mirror is read-only | PREREQUISITE-RED | Error: relation "page_content" does not exist; Created table 01M5JFGVBJEZYB38H4TXX90KXT; Row unavailable: relation "page_content" does not exist |
| F2 | form: own route commits while mirror is read-only | PREREQUISITE-RED | Error: relation "page_content" does not exist; Created form 01M5JFGVP3TTD8SCMGZW5VFE70; Row unavailable: relation "page_content" does not exist |
| F2 | base: own route commits while mirror is read-only | RED | AssertionError [ERR_ASSERTION]: own route while mirror read-only: expected 2xx, got 500 {"error":"internal server error"}; Created base base-3b4f78b9def5247bf9162188; Row unavailable: relation "page_content" does not exist |
| F2 | move: structural commit survives mirror permission failure | RED | AssertionError [ERR_ASSERTION]: structural write while mirror read-only: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JFGW79HBXWQ8JPBDP0FFV9; Row unavailable: relation "page_content" does not exist |
| F2 | rename: structural commit survives mirror permission failure | RED | AssertionError [ERR_ASSERTION]: structural write while mirror read-only: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JFGWE8BW3A3PREYZ940XQF; Row unavailable: relation "page_content" does not exist |
| F2 | restore: structural commit survives mirror permission failure | RED | AssertionError [ERR_ASSERTION]: restore trash: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JFGWMQPPC861W8AYBS22D6; Row unavailable: relation "page_content" does not exist |
| F2 | delete: content commits while the live mirror cannot move | RED | AssertionError [ERR_ASSERTION]: delete page: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JFGWXE8JCXGMFM5RA6G5BZ; Row unavailable: relation "page_content" does not exist |
| F2 | version restore: the row commits while the mirror is read-only | PREREQUISITE-RED | Error: relation "page_versions" does not exist; Created doc 01M5JFGX5RH5M7B9XSMY7ZF6WD |
| I1 | doc: startup imports the old-format file once and reads it back | PREREQUISITE-RED | Error: relation "page_content" does not exist; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | board: startup imports the old-format file once and reads it back | PREREQUISITE-RED | Error: relation "page_content" does not exist; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | table: startup imports the old-format file once and reads it back | PREREQUISITE-RED | Error: relation "page_content" does not exist; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | form: startup imports the old-format file once and reads it back | PREREQUISITE-RED | Error: relation "page_content" does not exist; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | base: startup imports the old-format file once and reads it back | PREREQUISITE-RED | Error: relation "page_content" does not exist; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | canvas: startup imports the old-format file once and reads it back | RED | AssertionError [ERR_ASSERTION]: legacy legacy-canvas.canvas was not imported into node tree  0 !== 1 ; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |

Full evidence: `artifacts/coverage-results.json`. Owned server output: `artifacts/server-62278.txt`. All fixture content is synthetic.

The source SHA names the product under test. Uncommitted gate files are the independent observer. See GATE-REPORT.md for baseline self-check limits and parked contract decisions.
