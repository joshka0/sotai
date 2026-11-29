# Content store baseline evidence

The product baseline is `03865f12a999604421226244ce662431cb9bf574`.
Product source, the frozen list, protocol and ADR are unchanged. The independent gate code is in `e291366` and `3ffd39f`.

The current manifest has 101 scenarios for 36 frozen items. Latest-case results: `{"PREREQUISITE-RED": 51, "RED": 32, "PARKED": 11, "PASS": 7}`.

This ledger joins separate runs. It is not a complete successful invocation. The full attempt reached the fixed 20-minute budget and had gate faults. Corrected selections preserve those first failures and report each rerun separately. W2 and S1 do not meet the required named-failure self-check. See [the archived author report](BASELINE-GATE-REPORT.md).

PASS means every scenario assertion ran and passed. RED is an assertion failure. PREREQUISITE-RED is an absent table, column, row or version; later behavior is unproved. PARKED and BUDGET are incomplete. HARNESS_ERROR belongs to the gate or environment. An item is FAIL unless every selected scenario passes.

## Invocations

All gate commands below returned exit 1 except the two focused Pele invocations, which returned 0. Each invocation kept the 1,200,000 ms cap. Service cleanup can add time after that cap.

| Evidence batch | Exact command | Elapsed ms | Scenario results |
|---|---|---:|---|
| [diagnostic](diagnostic-report.md) | `npm run gate:content-store` | 1201182 | {"PASS": 5, "RED": 27, "PREREQUISITE-RED": 41, "PARKED": 3, "HARNESS_ERROR": 9, "BUDGET": 3} |
| [content](content-report.md) | `npm run gate:content-store -- --only B,W,D,V,S,F,I` | 513681 | {"PASS": 0, "RED": 30, "PREREQUISITE-RED": 46, "PARKED": 8, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [focused](focused-report.md) | `npm run gate:content-store -- --only B1,B3,W1,W2,F1,F3` | 370932 | {"PASS": 0, "RED": 2, "PREREQUISITE-RED": 8, "PARKED": 2, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [reopen-import](reopen-import-report.md) | `npm run gate:content-store -- --only W3,W4,W5,I1` | 22218 | {"PASS": 0, "RED": 0, "PREREQUISITE-RED": 4, "PARKED": 2, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [pele](pele-report.md) | `npm run gate:content-store -- --only R1 --match pele-export` | 20239 | {"PASS": 1, "RED": 0, "PREREQUISITE-RED": 0, "PARKED": 0, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [regression-budget](regression-budget-report.md) | `npm run gate:content-store -- --only R2,R3,R4` | 1201584 | {"PASS": 0, "RED": 0, "PREREQUISITE-RED": 0, "PARKED": 0, "HARNESS_ERROR": 0, "BUDGET": 3} |
| [model-review](model-review-report.md) | `npm run gate:content-store -- --only R3,R4` | 181179 | {"PASS": 1, "RED": 0, "PREREQUISITE-RED": 0, "PARKED": 1, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [pele-runtime](pele-runtime-report.md) | `npm run gate:content-store -- --only R1 --match pele-export` | 20966 | {"PASS": 1, "RED": 0, "PREREQUISITE-RED": 0, "PARKED": 0, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [suite](suite-report.md) | `npm run gate:content-store -- --only R2` | 1175742 | {"PASS": 0, "RED": 1, "PREREQUISITE-RED": 0, "PARKED": 0, "HARNESS_ERROR": 0, "BUDGET": 0} |
| [coverage](coverage-report.md) | `npm run gate:content-store -- --only D3,F2,I1` | 19423 | {"PASS": 0, "RED": 10, "PREREQUISITE-RED": 10, "PARKED": 0, "HARNESS_ERROR": 0, "BUDGET": 0} |

The JSON for each batch is `artifacts/<batch>-results.json`. Each JSON records the source SHA, product diff length, gate file hashes, frozen-list hash, service project, ports and server PIDs. `artifacts/diagnostic-source.json`, `artifacts/control-source.json` and `artifacts/model-source.json` retain earlier observer sources. The source SHA is the checkout HEAD at launch; the final coverage batch launched on `e291366`, whose product tree is still `03865f1`. These snapshots are synthetic test evidence.

## Per-item result

| Item | Outcome | Latest scenario classes |
|---|---|---|
| B1 | FAIL | 5 PREREQUISITE-RED |
| B2 | FAIL | 16 RED, 2 PREREQUISITE-RED, 4 PARKED |
| B3 | FAIL | 1 PREREQUISITE-RED |
| B4 | FAIL | 5 PREREQUISITE-RED |
| W1 | FAIL | 1 PREREQUISITE-RED, 2 PARKED |
| W2 | FAIL | 1 PREREQUISITE-RED |
| W3 | FAIL | 1 PREREQUISITE-RED |
| W4 | FAIL | 1 PREREQUISITE-RED |
| W5 | FAIL | 1 PREREQUISITE-RED, 2 PARKED |
| W6 | FAIL | 1 PREREQUISITE-RED, 1 PARKED |
| D1 | FAIL | 1 PREREQUISITE-RED |
| D2 | FAIL | 5 PREREQUISITE-RED |
| D3 | FAIL | 1 RED |
| D4 | FAIL | 1 PREREQUISITE-RED |
| V1 | FAIL | 5 PREREQUISITE-RED |
| V2 | FAIL | 1 PREREQUISITE-RED |
| V3 | FAIL | 1 PREREQUISITE-RED |
| V4 | FAIL | 1 PREREQUISITE-RED |
| V5 | FAIL | 1 PREREQUISITE-RED |
| V6 | FAIL | 1 PREREQUISITE-RED |
| S1 | FAIL | 1 PREREQUISITE-RED |
| S2 | FAIL | 1 PREREQUISITE-RED |
| S3 | FAIL | 1 PREREQUISITE-RED |
| S4 | FAIL | 1 PREREQUISITE-RED |
| S5 | FAIL | 1 RED |
| F1 | FAIL | 1 RED |
| F2 | FAIL | 8 RED, 5 PREREQUISITE-RED |
| F3 | FAIL | 1 RED |
| F4 | FAIL | 1 PREREQUISITE-RED |
| I1 | FAIL | 5 PREREQUISITE-RED, 1 RED |
| I2 | FAIL | 1 PARKED |
| I3 | FAIL | 1 RED |
| R1 | FAIL | 6 PASS, 1 RED |
| R2 | FAIL | 1 RED |
| R3 | PASS | 1 PASS |
| R4 | FAIL | 1 PARKED |

## Per-scenario evidence

The first failure precedes evidence notes. The linked batch has the complete assertion and exact command. Full notes remain in JSON.

| Item | Scenario | Result | Batch | First failure and observed evidence |
|---|---|---|---|---|
| B1 | doc: own route, GET, row and mirror bytes | PREREQUISITE-RED | [focused](focused-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JCB8CZESX0C05RMHVJDWPS |
| B2 | doc: poisoned mirror before GET | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: GET must ignore the changed mirror; Created doc 01M5JBR03XVJVNXZ5XGVHS73Z4; Row unavailable: relation "page_content" does not exist; GET after out-of-band write contains poison=true; original sha256=31943fecdf9469262443ce2d722e8a2400a8944ba06194ab334f4375136da12d |
| B2 | doc: poisoned mirror before collab | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: collab derived content from the poisoned mirror; Created doc 01M5JBR0FTZBC6VSF20DTQGNN1; Row unavailable: relation "page_content" does not exist |
| B2 | doc: poisoned mirror before PUT | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBR2NJR5C0V6AN3N1G2DK1; Row unavailable: relation "page_content" does not exist |
| B2 | doc: poisoned mirror before MCP | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBR2YGZZCDYFFMBA726W0T; Row unavailable: relation "page_content" does not exist; MCP update_page isError=false |
| B2 | doc: poisoned mirror before property | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: property derived content from the poisoned mirror; Created doc 01M5JBR37WP6T6H17Q2CF1R2EF; Row unavailable: relation "page_content" does not exist |
| B2 | doc: poisoned mirror before relink | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: relink derived content from the poisoned mirror; Created doc 01M5JBR3KYH2790EYY7GMHE0WN; Created doc 01M5JBR3NGNAQJ84N2Q5T8AR4D; Row unavailable: relation "page_content" does not exist |
| B4 | doc: body, snapshot and rev share a transaction | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBR41Y049P00PHR19SRWHT |
| B1 | board: own route, GET, row and mirror bytes | PREREQUISITE-RED | [focused](focused-report.md) | Error: relation "page_content" does not exist; Created board 01M5JCB8PJ2W0HNY52NV05GCDZ |
| B2 | board: poisoned mirror before GET | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: GET must ignore the changed mirror; Created board 01M5JBR4MQQZV14VF4VQ1PTYTD; Row unavailable: relation "page_content" does not exist; GET after out-of-band write contains poison=true; original sha256=620e360cfab915f5b5a10a09178385be7e799ac51ce9d4c1840ed6eb8f346a0f |
| B2 | board: poisoned mirror before own | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: own derived content from the poisoned mirror; Created board 01M5JBR4XZZ146516T3N19RHDE; Row unavailable: relation "page_content" does not exist |
| B2 | board: poisoned mirror before property | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: property derived content from the poisoned mirror; Created board 01M5JBR56HPJ86F2Y0FM5HYDBF; Row unavailable: relation "page_content" does not exist |
| B2 | board: poisoned mirror before relink | PARKED | [content](content-report.md) | Error: The current relinker writes doc and canvas only. Proposed: name the link representation and relink action for each other text kind, or limit this branch of B2 to doc. |
| B4 | board: body, snapshot and rev share a transaction | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created board 01M5JBR5MCH0P7T7BMAHYA63AW |
| B1 | table: own route, GET, row and mirror bytes | PREREQUISITE-RED | [focused](focused-report.md) | Error: relation "page_content" does not exist; Created table 01M5JCB8XXW5849BE1QANQ0VFM |
| B2 | table: poisoned mirror before GET | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: GET must ignore the changed mirror; Created table 01M5JBR65QJ3ZPB8RS8666ANA4; Row unavailable: relation "page_content" does not exist; GET after out-of-band write contains poison=true; original sha256=9bd092be4e0d30f379dcc29902ebd416f6f975a989b46f44043d56528a171ff9 |
| B2 | table: poisoned mirror before own | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: own derived content from the poisoned mirror; Created table 01M5JBR6DNGHM76KE0FZNJ45RM; Row unavailable: relation "page_content" does not exist |
| B2 | table: poisoned mirror before property | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: property derived content from the poisoned mirror; Created table 01M5JBR6N3487SD3B2YJGBFWZ5; Row unavailable: relation "page_content" does not exist |
| B2 | table: poisoned mirror before relink | PARKED | [content](content-report.md) | Error: The current relinker writes doc and canvas only. Proposed: name the link representation and relink action for each other text kind, or limit this branch of B2 to doc. |
| B4 | table: body, snapshot and rev share a transaction | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created table 01M5JBR6WYB76RNERTRT5SM4BT |
| B1 | form: own route, GET, row and mirror bytes | PREREQUISITE-RED | [focused](focused-report.md) | Error: relation "page_content" does not exist; Created form 01M5JCB96PMD3BNW32ERBKVMKZ |
| B2 | form: poisoned mirror before GET | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: GET must ignore the changed mirror; Created form 01M5JBR7D2XCWGAB970SMPNY2K; Row unavailable: relation "page_content" does not exist; GET after out-of-band write contains poison=true; original sha256=6adf3e4db911b8978f0d075d42f8e1cf6a20dd0fd96676f5801896995ea4a36a |
| B2 | form: poisoned mirror before own | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: own derived content from the poisoned mirror; Created form 01M5JBR7NW8BT2WNAN19SN7DC8; Row unavailable: relation "page_content" does not exist |
| B2 | form: poisoned mirror before property | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: property derived content from the poisoned mirror; Created form 01M5JBR7XWDJZXV9K4QZZ61SSZ; Row unavailable: relation "page_content" does not exist |
| B2 | form: poisoned mirror before relink | PARKED | [content](content-report.md) | Error: The current relinker writes doc and canvas only. Proposed: name the link representation and relink action for each other text kind, or limit this branch of B2 to doc. |
| B4 | form: body, snapshot and rev share a transaction | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created form 01M5JBR8846RED3H8498PAB64W |
| B1 | base: own route, GET, row and mirror bytes | PREREQUISITE-RED | [focused](focused-report.md) | Error: relation "page_content" does not exist; Created base base-209173872b1132ee3ff9843c |
| B2 | base: poisoned mirror before GET | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: GET must ignore the changed mirror; Created base base-57eb8c58740d1fe16c992847; Row unavailable: relation "page_content" does not exist; GET after out-of-band write contains poison=true; original sha256=ab3625f3564df64d124525baac2fd3d4c1a3bb826ff8d705f209658e789a8ba4 |
| B2 | base: poisoned mirror before own | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: own derived content from the poisoned mirror; Created base base-31416cc63f59ab99896a6637; Row unavailable: relation "page_content" does not exist |
| B2 | base: poisoned mirror before property | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: property derived content from the poisoned mirror; Created base base-b80dc1429054e07c9fae6134; Row unavailable: relation "page_content" does not exist |
| B2 | base: poisoned mirror before relink | PARKED | [content](content-report.md) | Error: The current relinker writes doc and canvas only. Proposed: name the link representation and relink action for each other text kind, or limit this branch of B2 to doc. |
| B4 | base: body, snapshot and rev share a transaction | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created base base-813049899a8da51865062665 |
| B3 | doc: property, status, icon and cover update only frontmatter | PREREQUISITE-RED | [focused](focused-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JCB9KK84AR5TRX461ZY39C |
| W2 | doc: PUT replaces a pending room edit | PREREQUISITE-RED | [focused](focused-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JCB9TPRC1HE03TF4995WZP; After PUT: removed token count=0; post-commit token count=1 |
| W3 | doc: MCP replaces a pending room edit | PREREQUISITE-RED | [reopen-import](reopen-import-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JCQPZEWWMQRQND86VRM9YK; MCP update_page isError=false; After MCP: removed token count=0; post-commit token count=1 |
| W4 | doc: version restore replaces a pending room edit | PREREQUISITE-RED | [reopen-import](reopen-import-report.md) | Error: relation "page_versions" does not exist; Created doc 01M5JCQSDG64R3FVNMAC0AM7XH |
| W5 | doc: replace, close, unload and reopen | PREREQUISITE-RED | [reopen-import](reopen-import-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JCQSNAB7ZFHKSDE83Y08DY; After PUT: removed token count=0; post-commit token count=1 |
| W1 | doc: two collab writers with MCP and property writes for 20 s | PREREQUISITE-RED | [focused](focused-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JCBC58NJAWKSW3SB3MFQ3D; 7 notes omitted; see JSON; MCP update_page isError=false; MCP update_page isError=false |
| W5 | table: replace, close, unload and reopen | PARKED | [reopen-import](reopen-import-report.md) | Error: W2-W4 name doc full-body routes; no table/board replacement payload is specified. Proposed: name the kind route and payload for each replacement. |
| W1 | table: two collab writers with MCP and property writes for 20 s | PARKED | [focused](focused-report.md) | Error: Specify the MCP replacement payload for table and board, or name their structured tools. A doc-only tool refusal cannot prove a lost collab edit.; Created table 01M5JCC1ZKJH12GYV5PHNVDBTP; MCP update_page isError=true; Structured-kind capability probe: [{"type":"text","text":"update_page does not support data tables — use folio_table_insert/folio_table_update/folio_table_add_column instead"}] |
| W5 | board: replace, close, unload and reopen | PARKED | [reopen-import](reopen-import-report.md) | Error: W2-W4 name doc full-body routes; no table/board replacement payload is specified. Proposed: name the kind route and payload for each replacement. |
| W1 | board: two collab writers with MCP and property writes for 20 s | PARKED | [focused](focused-report.md) | Error: Specify the MCP replacement payload for table and board, or name their structured tools. A doc-only tool refusal cannot prove a lost collab edit.; Created board 01M5JCC25YTXH748VPF59MX4MQ; MCP update_page isError=true; Structured-kind capability probe: [{"type":"text","text":"update_page only supports document pages, not boards"}] |
| W6 | form: concurrent REST commits are whole and increment rev twice | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created form 01M5JBSC1VCZQJXWE61AFHEP1E; Row unavailable: relation "page_content" does not exist; Concurrent form statuses=200,200 |
| W6 | base: concurrent REST commits are whole and increment rev twice | PARKED | [content](content-report.md) | Error: Base PUT requires an etag and rejects a concurrent stale request with 409. Proposed W6 wording: two successful writes, with a retry after a 409, increase rev twice; or explicitly replace the existing CAS contract.; Created base base-3f87a665f3d2aafb3b7aad89; Row unavailable: relation "page_content" does not exist; Concurrent base statuses=409,200 |
| D1 | doc: typing after delete cannot resurrect a page | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBSCKAFD4GKY2WKX8G06MP; Row unavailable: relation "page_content" does not exist |
| D2 | doc: deleted page rejects PUT, MCP and property writes | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBSHX74PZ4EDAE5WMJQW9V; Row unavailable: relation "page_content" does not exist; MCP update_page isError=true |
| D2 | board: deleted page rejects PUT, MCP and property writes | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created board 01M5JBSJ5H37GZT784AAYYPJVY; Row unavailable: relation "page_content" does not exist; MCP update_page isError=true |
| D2 | table: deleted page rejects PUT, MCP and property writes | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created table 01M5JBSJF27A4FCP64ZR1TR6Q8; Row unavailable: relation "page_content" does not exist; MCP update_page isError=true |
| D2 | form: deleted page rejects PUT, MCP and property writes | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created form 01M5JBSJTCHT58M3KTTRNZDA80; Row unavailable: relation "page_content" does not exist; MCP update_page isError=true |
| D2 | base: deleted page rejects PUT, MCP and property writes | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created base base-eb8e55af8626ad89fe7316d4; Row unavailable: relation "page_content" does not exist; MCP update_page isError=true |
| D3 | doc: restore ignores poisoned trash file and keeps last flush | RED | [coverage](coverage-report.md) | AssertionError [ERR_ASSERTION]: restore lost the last flushed text and read the trash file; Created doc 01M5JFGNTFAAFDZGGF1D1BAVH0; Row unavailable: relation "page_content" does not exist; Pre-delete control: last typed token exists in both committed ydoc_state and the mirror; Restored GET: last flush=false, trash poison=true |
| D4 | doc: a deleted page gets no timer version | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_versions" does not exist; Created doc 01M5JBSNND0QPVNVH4WQJHE0XP |
| V1 | doc: explicit writes commit exactly one version | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBSQS9F0Y67QGEP4BSZRXJ |
| V1 | board: explicit writes commit exactly one version | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created board 01M5JBSR0JXBANMJDCDZCV75XJ |
| V1 | table: explicit writes commit exactly one version | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created table 01M5JBSR8HHJX4PX5DG3GDBV0M |
| V1 | form: explicit writes commit exactly one version | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created form 01M5JBSRHPRPW0CP5BCFYDB23T |
| V1 | base: explicit writes commit exactly one version | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created base base-f673b12f2f6dde0949e01976 |
| V2 | doc: timer version appears 88 to 100 seconds after the last flush | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBSRZCF0DCDR2GMXSEE1N7 |
| V3 | doc: one burst each minute for four minutes resets the deadline | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBSS6654JN414CZJ5Q96Q6 |
| V4 | versions have unique (page_id, rev) | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBSSB954PCHKAQ4NBXBN6H |
| V5 | history lists row versions newest first and returns their bodies | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_versions" does not exist; Created doc 01M5JBSSJP72BJCVJ0YAVT3D0D |
| V6 | history uses current page read and edit permissions | PREREQUISITE-RED | [content](content-report.md) | Error: no version exists for authorized history control; Created doc 01M5JBSSTDM5XDB6DMV20AHTYH |
| S1 | 11 pages over three descendant levels move then rename | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBST17GH8BP059AYBF67C5; 30 notes omitted; see JSON; 01M5JBST7EGEN3GX222B97YNF4: content-a131fc2c-cfac-49c3-862b-cf4d64043817/content-b0528566-c21b-4e86-be89-7266e519b49a/content-12ee869c-f3a9-4b2d-88d8-a3e782295f45/content-60a632a2-c3e8-48ee-b8a7-30fdf44dc0d0.md -> destination-52c47240-7442-4b2d-8cfc-82cfa2e904f5-29170bea/renamed-parent-f9c8a0b2-b152-43f9-bd08-e62d4f84fe52/content-b0528566-c21b-4e86-be89-7266e519b49a/content-12ee869c-f3a9-4b2d-88d8-a3e782295f45/content-60a632a2-c3e8-48ee-b8a7-30fdf44dc0d0.md; old file exists=false; 01M5JBST80BCVVQG4VKZ16WHM6: content-a131fc2c-cfac-49c3-862b-cf4d64043817/content-07282614-d5a3-4bd7-bb6a-53103f3f94d8/content-17928817-9fbb-41f7-aa31-cabea753dbf3/content-3d4f905f-4850-4e04-87f4-d4c260f67b5e.md -> destination-52c47240-7442-4b2d-8cfc-82cfa2e904f5-29170bea/renamed-parent-f9c8a0b2-b152-43f9-bd08-e62d4f84fe52/content-07282614-d5a3-4bd7-bb6a-53103f3f94d8/content-17928817-9fbb-41f7-aa31-cabea753dbf3/content-3d4f905f-4850-4e04-87f4-d4c260f67b5e.md; old file exists=false |
| S2 | typing into a descendant during move and rename | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBT017DKQ5W4XKASSVWPP0; 30 notes omitted; see JSON; 01M5JBT08M3MT5HK7BR4W1NFCT: content-f8c24e0b-cbfc-4d27-bf6c-dc95aa5d9d99/content-57ff6d44-cf36-434f-bea3-90bb27d4f4ff/content-d6b04d85-20e0-4bfe-a9b5-e72a76ce4a93/content-7c62dfef-7645-4725-aaf3-790ea2175b15.md -> destination-96e44ce8-e647-4337-b34e-364bc6e7eeec-03941ceb/renamed-parent-0f43781b-fbd1-4ff0-853b-077c22ee2108/content-57ff6d44-cf36-434f-bea3-90bb27d4f4ff/content-d6b04d85-20e0-4bfe-a9b5-e72a76ce4a93/content-7c62dfef-7645-4725-aaf3-790ea2175b15.md; old file exists=false; 01M5JBT095NV0NA54JS2A4202R: content-f8c24e0b-cbfc-4d27-bf6c-dc95aa5d9d99/content-05a9c70e-ce59-40a5-b8cb-9d648e11eb00/content-697a877f-588f-4218-84ae-345d16a36274/content-da968675-5eef-4d5e-8ec8-8ab66c799873.md -> destination-96e44ce8-e647-4337-b34e-364bc6e7eeec-03941ceb/renamed-parent-0f43781b-fbd1-4ff0-853b-077c22ee2108/content-05a9c70e-ce59-40a5-b8cb-9d648e11eb00/content-697a877f-588f-4218-84ae-345d16a36274/content-da968675-5eef-4d5e-8ec8-8ab66c799873.md; old file exists=false |
| S3 | rename relinks an open page without losing its pending text | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBT6AH25K2GKG6G7X4BE3R; Created doc 01M5JBT6BM2PTJCPZ3PV9Y6SYX |
| S4 | structural authorization event, node, content and version share xmin | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JBT8X1GG8X1Y37QPK0PM44 |
| S5 | 20 overlapping subtree writes with concurrent typing finish | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: overlapping rename: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JBT944YTW5A4GD1R5JD3VV; 8 notes omitted; see JSON; Created doc 01M5JBT99N6RAVRR2JB84HWGWW; Created doc 01M5JBT9A9S51QZHSWXFQJNP0W |
| F1 | doc: 300-second Postgres outage retains the live room and all edits | RED | [focused](focused-report.md) | AssertionError [ERR_ASSERTION]: room socket closed during the 300-second outage; Created doc 01M5JCC2B0AKEJGXCDW7D0M698; 59 notes omitted; see JSON; Outage edit 60 at 295071 ms, socket open=false; Postgres remained stopped for 300457 ms; room closed=true, server alive=false |
| F2 | PUT: mirror permission failure cannot fail a commit | RED | [coverage](coverage-report.md) | AssertionError [ERR_ASSERTION]: PUT while mirror read-only: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JFGR6D1WYCPAKP09RYDH1G; Row unavailable: relation "page_content" does not exist |
| F2 | MCP: mirror permission failure cannot fail a commit | RED | [coverage](coverage-report.md) | AssertionError [ERR_ASSERTION]: MCP update_page refused: [{"type":"text","text":"EACCES: permission denied, open '<repository>/data/repos/content-gate-4a1e265e/.content-5f96badb-f1c3-44e1-b961-7c0041ab3cc8.md.63748.mvjwj66b0vqnie.tmp'"}]; Created doc 01M5JFGREEGKNAZ3WCCTN7FRN5; Row unavailable: relation "page_content" does not exist; MCP update_page isError=true |
| F2 | collab: mirror permission failure cannot fail a commit | PREREQUISITE-RED | [coverage](coverage-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JFGRN1E7006DSYQDMW53ET; Row unavailable: relation "page_content" does not exist |
| F2 | property: mirror permission failure cannot fail a commit | RED | [coverage](coverage-report.md) | AssertionError [ERR_ASSERTION]: property while mirror read-only: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JFGTV9WVD8XWC5SQZJ02EK; Row unavailable: relation "page_content" does not exist |
| F2 | board: own route commits while mirror is read-only | PREREQUISITE-RED | [coverage](coverage-report.md) | Error: relation "page_content" does not exist; Created board 01M5JFGV3JBQMQX7XRY4EC0AWF; Row unavailable: relation "page_content" does not exist |
| F2 | table: own route commits while mirror is read-only | PREREQUISITE-RED | [coverage](coverage-report.md) | Error: relation "page_content" does not exist; Created table 01M5JFGVBJEZYB38H4TXX90KXT; Row unavailable: relation "page_content" does not exist |
| F2 | form: own route commits while mirror is read-only | PREREQUISITE-RED | [coverage](coverage-report.md) | Error: relation "page_content" does not exist; Created form 01M5JFGVP3TTD8SCMGZW5VFE70; Row unavailable: relation "page_content" does not exist |
| F2 | base: own route commits while mirror is read-only | RED | [coverage](coverage-report.md) | AssertionError [ERR_ASSERTION]: own route while mirror read-only: expected 2xx, got 500 {"error":"internal server error"}; Created base base-3b4f78b9def5247bf9162188; Row unavailable: relation "page_content" does not exist |
| F2 | move: structural commit survives mirror permission failure | RED | [coverage](coverage-report.md) | AssertionError [ERR_ASSERTION]: structural write while mirror read-only: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JFGW79HBXWQ8JPBDP0FFV9; Row unavailable: relation "page_content" does not exist |
| F2 | rename: structural commit survives mirror permission failure | RED | [coverage](coverage-report.md) | AssertionError [ERR_ASSERTION]: structural write while mirror read-only: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JFGWE8BW3A3PREYZ940XQF; Row unavailable: relation "page_content" does not exist |
| F2 | restore: structural commit survives mirror permission failure | RED | [coverage](coverage-report.md) | AssertionError [ERR_ASSERTION]: restore trash: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JFGWMQPPC861W8AYBS22D6; Row unavailable: relation "page_content" does not exist |
| F2 | delete: content commits while the live mirror cannot move | RED | [coverage](coverage-report.md) | AssertionError [ERR_ASSERTION]: delete page: expected 2xx, got 500 {"error":"internal server error"}; Created doc 01M5JFGWXE8JCXGMFM5RA6G5BZ; Row unavailable: relation "page_content" does not exist |
| F2 | version restore: the row commits while the mirror is read-only | PREREQUISITE-RED | [coverage](coverage-report.md) | Error: relation "page_versions" does not exist; Created doc 01M5JFGX5RH5M7B9XSMY7ZF6WD |
| F3 | 20 committed pages are re-mirrored before the first startup HTTP response | RED | [focused](focused-report.md) | AssertionError [ERR_ASSERTION]: startup served HTTP before re-mirroring acknowledged commits; Recovering the owned server after the previous fault; the previous result stays unchanged; 79 notes omitted; see JSON; 01M5JCNGFR9Z1GSA55EA2J5FC7: no content row; acknowledged body exists in ydoc_state xmin=1294; First successful startup HTTP response: 20/20 mirrors stale; content rows available=0 |
| F4 | 200 mixed writes never expose a partial or older mirror | PREREQUISITE-RED | [content](content-report.md) | Error: relation "page_content" does not exist; Created doc 01M5JC4P3P5DJZNJ6FVNF48QYG; 66 notes omitted; see JSON; MCP update_page isError=false; 6981 mirror samples, highest sequence=200, defects=0 |
| I1 | doc: startup imports the old-format file once and reads it back | PREREQUISITE-RED | [coverage](coverage-report.md) | Error: relation "page_content" does not exist; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | board: startup imports the old-format file once and reads it back | PREREQUISITE-RED | [coverage](coverage-report.md) | Error: relation "page_content" does not exist; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | table: startup imports the old-format file once and reads it back | PREREQUISITE-RED | [coverage](coverage-report.md) | Error: relation "page_content" does not exist; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | form: startup imports the old-format file once and reads it back | PREREQUISITE-RED | [coverage](coverage-report.md) | Error: relation "page_content" does not exist; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | base: startup imports the old-format file once and reads it back | PREREQUISITE-RED | [coverage](coverage-report.md) | Error: relation "page_content" does not exist; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I1 | canvas: startup imports the old-format file once and reads it back | RED | [coverage](coverage-report.md) | AssertionError [ERR_ASSERTION]: legacy legacy-canvas.canvas was not imported into node tree; Fixture producer: HTTP API of archived 03865f1; target starts after it stops, against the same private database and files |
| I2 | one-time Git import has authorization events and never syncs later | PARKED | [content](content-report.md) | Error: No one-time Git import HTTP contract is specified. Existing create-space Git URL validation blocks local remotes. Proposed: specify the import route and an allowed synthetic remote fixture; do not add a product test hook or use a live remote. |
| I3 | Git routes return 404, a new space has no .git | RED | [content](content-report.md) | AssertionError [ERR_ASSERTION]: new spaces must not get a Git repository; Created doc 01M5JC739B9X29TQZ8ZKWKAD6Y; 4 notes omitted; see JSON; POST /api/pages/01M5JC739B9X29TQZ8ZKWKAD6Y/restore/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa: 404; New space .git exists=true |
| R1 | existing authz gate | PASS | [diagnostic](diagnostic-report.md) | ; <node-bin> --import tsx e2e/authz/gate.ts: exit=0, signal=null; log=e2e/content-store/artifacts/R1-authz.txt |
| R1 | existing authz-http gate | PASS | [diagnostic](diagnostic-report.md) | ; <node-bin> --import tsx e2e/authz-http/gate.ts: exit=0, signal=null; log=e2e/content-store/artifacts/R1-authz-http.txt |
| R1 | existing authz-sockets gate | PASS | [diagnostic](diagnostic-report.md) | ; <node-bin> --import tsx e2e/authz-sockets/run.ts --maxWorkers 2: exit=0, signal=null; log=e2e/content-store/artifacts/R1-authz-sockets.txt |
| R1 | existing authz-scale gate | PASS | [diagnostic](diagnostic-report.md) | ; <node-bin> --import tsx e2e/authz-scale/run.ts: exit=0, signal=null; log=e2e/content-store/artifacts/R1-authz-scale.txt |
| R1 | existing offline-ids gate | RED | [diagnostic](diagnostic-report.md) | AssertionError [ERR_ASSERTION]: offline-ids regression gate failed; <node-bin> --import tsx e2e/offline-ids/run.ts: exit=1, signal=null; log=e2e/content-store/artifacts/R1-offline-ids.txt |
| R1 | existing auth gate | PASS | [diagnostic](diagnostic-report.md) | ; <node-bin> --import tsx e2e/auth/run.ts --maxWorkers 2: exit=0, signal=null; log=e2e/content-store/artifacts/R1-auth.txt |
| R1 | existing pele-export gate | PASS | [pele-runtime](pele-runtime-report.md) | ; node node_modules/vitest/vitest.mjs run --config vitest.gate.config.ts server/export/peleExport.gate.ts --maxWorkers 2 --reporter=default --reporter=json --reporter=./e2e/content-store/suite-reporter.ts --outputFile=<workspace>/e2e/content-store/artifacts/Pele-results-29011.json: exit=0, signal=null; log=e2e/content-store/artifacts/R1-pele-export-29011.txt; Pele result={"passed":7,"failed":0,"skipped":0,"todo":0,"total":7,"failures":[]}; runtime receipt=e2e/content-store/artifacts/Pele-runtime-29011.json |
| R2 | full suite has only the two allowed baseline failures | RED | [suite](suite-report.md) | AssertionError [ERR_ASSERTION]: unexpected full-suite assertion failures; node node_modules/vitest/vitest.mjs run --maxWorkers 2 --reporter=default --reporter=json --reporter=./e2e/content-store/suite-reporter.ts --outputFile=<workspace>/e2e/content-store/artifacts/R2-results-38719.json: exit=1, signal=null; log=e2e/content-store/artifacts/R2-suite-38719.txt |
| R3 | review product test changes without allowing weakened assertions | PASS | [model-review](model-review-report.md) | ; Product and existing gate diff from 03865f1: 0 bytes; existing scripts changed=false |
| R4 | page-write-order verification skill binds code to the model | PARKED | [model-review](model-review-report.md) | Error: The pending-sync guard matches the independent gate table names while baseline product code is unchanged. Restrict that guard to implementation files; do not advance the sync commit.; bash tla/page-write-order/check.sh: exit=2, signal=null; log=e2e/content-store/artifacts/R4-model-96797.txt |

## Regression receipts

R1 passed authz (11,381 cases), authz-http (3,251 checks), sockets (25 checks), the 5,000-page scale gate, sign-in (67 tests) and Pele (7 tests). The scale runner kept its frozen threshold. These are baseline controls, not a layer 1 result. Offline IDs failed one of 17 browser cases because its canvas fixture depends on the parked create-space import API. Its failed trace and context are under `artifacts/regression-evidence/`.

R2 completed 5,491 tests: 5,482 passed, four failed and five were skipped by the existing suite. Two failures are the allowed Git TTL and light-footprint cases. Two are outside the allowance in `server/export/shareLinks.test.ts`: line 83 expected a readable asset but got `undefined`; line 92 expected `["diagram.png"]` but got `[]`. The gate remains RED. No failure allowance changed. These failures were observed on unchanged baseline product code; their underlying cause was not diagnosed in this tests-only task.

Raw Vitest results: `artifacts/R2-results-38719.json`. Runtime receipt: `artifacts/R2-runtime-38719.json` reports `reason=failed` and zero unhandled errors. Full output: `artifacts/R2-suite-38719.txt`. R2 finished in 1,175,742 ms including cleanup. The earlier R2 attempt hit its cap and has no final result JSON; it remains a separate budget result.

R3 passed because the product, existing E2E files, test configs and existing scripts were unchanged. This does not review a future implementation. R4 ran all six model instances and caught all 28 mutants, then returned exit 2 because its pending-sync guard matched `e2e/content-store/harness.ts`. R4 remains PARKED; no model sync was advanced.

## Reproduction limits

The first diagnostic run had nine harness errors. The fixes corrected the table fixture route, server recovery after the real Postgres outage, the legacy fixture producer, private services for Pele, and a budget cleanup race. Corrected content, focused, reopen/import, model, Pele, full-suite and final coverage selections had no harness error. The first diagnostic server stream was overwritten before unique log names were added; its assertions and source remain. Later server logs are preserved in the linked batch reports.

The final gate code has not had a second complete invocation. The fixed full budget already expired before the regression tail. Timer and transaction assertions blocked by absent layer 1 tables have not run. The gate has not run on the parallel implementation. `artifacts/baseline-index.json` records this ledger without treating it as one run.

## Final cleanup receipt

Tracked reports are committed in `94e4b8d`. Required raw evidence stays in
`artifacts/`, including Pele HTML/PDF output and the offline server log under
`artifacts/regression-evidence/`. Owned temporary outputs were removed.
`wt done` returned exit 1 and retained only `e2e/content-store/artifacts/`.
The unmerged branch `feat/content-gates` and this assigned checkout remain.
