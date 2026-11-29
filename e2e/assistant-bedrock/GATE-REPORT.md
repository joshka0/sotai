# Bedrock acceptance gate baseline

## Maintenance 2026-10-29

Fixture commit `5381324a728e61e5f2dfc7edf2a6c40c486c71a2` fixes three
confirmed gate defects. The implementer's full run on committed source
`b5b144f71e6c8d395b883e53f7dab4c2710030b3` includes that commit and the
product fix for public `.agent` rules. No separate maintenance Docker run occurs.

| Result | Cases |
| --- | ---: |
| PASS | 194 |
| RED | 0 |
| PREREQUISITE-RED | 1 |
| HARNESS_ERROR | 0 |
| Total | 195 |

These totals come from `artifacts/1793228420797-96530/results.json`.
Its SHA256 is
`84c9decebb040489aefc93f4717d89bcf7f42a6a4c44ba2a875b4cfc52ffe161`.
The command is `npm run gate:assistant-bedrock` on Node `v24.13.0`.
The receipt starts at `2026-10-28T23:00:20.802Z` (2026-10-29 locally).
The runner returns exit 1 because C15 remains PREREQUISITE-RED.

### Defect classification and changes

| Cases | Evidence and classification | Fixture change | Full-run result |
| --- | --- | --- | --- |
| A21.list_tags, A21.list_properties | Gate defect. Document-body PUT strips arbitrary front matter (`server/routes.ts`). The visible fixture has no tags or properties. | Use the properties PUT route and assert persisted GET values. Keep every tool assertion. | PASS |
| A22.counts | Same gate defect. Hidden metadata supplied through document-body PUT never reaches the index. | Write the hidden body and properties through their separate routes. Assert persisted properties. | PASS |
| A06.agent-revoked | Gate defect. Space managers retain rank 4 on restricted pages (`server/authz/roles.ts`, `privateRole`). | Invite a fresh editor. Check the editor role before discovery and 404 after restriction. | PASS |
| A20.ask, A20.agent, A20.public | Gate defect. Migration 037 makes the space encrypted-key column NOT NULL. Both comparison fixtures assign NULL. | Delete instance and comparison-space keys through public routes. Disable personal keys through the key-policy route. | PASS |
| U11.rules | Product defect under the operator decision of 2026-10-29. Public Ask must receive no `.agent` rules. | Keep the case unchanged. The implemented product removes the rules from public context. | PASS |

The whole-class search covers all gate TypeScript files. It finds three
front-matter metadata writes, one manager actor used for revocation, and two
space-key NULL writes. All are corrected. Other revocation cases use viewers
or a fresh editor. The private-space manager case tests a separate boundary.
No case or assertion is removed or weakened.

The original implementer receipt remains unchanged:
`artifacts/1793225689404-45486/results.json`, source `2408f57`.
Its totals are 186 PASS, 5 RED, 1 PREREQUISITE-RED and 3 HARNESS_ERROR.
The five RED rows are R04, A21.list_tags, A21.list_properties,
A06.agent-revoked and U11.rules. The three HARNESS_ERROR rows are the A20
comparisons. A22.counts previously passed without applying its metadata edit.
This report preserves those original verdicts and separates fixture defects
from product defects. The full run also records R04 PASS.

C15 remains the sole prerequisite. Global authentication requires
`FOLIO_SECRET` at boot, so the gate cannot reach inference without that
separate authentication-secret decision. No C15 assertion changes.

### Verification and cleanup

The receipt hash, all 195 distinct case IDs, selected IDs, totals and gate/package
hashes are checked from the saved receipt. All hashes match the current files.
Git ancestry confirms the tested source includes fixture commit `5381324`.
The repaired cases, A22.counts and unchanged U11.rules each pass on one attempt.

`node_modules/.bin/tsrs -p e2e/assistant-bedrock/tsconfig.json --noEmit`
and `git diff --check` exit 0 for the fixture changes.
The receipt records `cleanupDone:true`, `dataAbsent:true` and no simulator errors.
Fresh Docker label queries find no containers, volumes or networks for
`folio-bedrock-gate-96530-1793228420797`.
Maintenance creates no containers, volumes, scratch archives or worktrees.
The supplied worktree and dependencies stay available for p44's remaining checks.

This maintenance changes only `e2e/assistant-bedrock/` and makes no product,
TLA+, deployment or live AWS change. No delegation runs. The gate proves
local simulator behavior. It does not prove live AWS, browser, deployment,
formal, onboarding or user-removal acceptance.

The brief, contract, Git blame and source routes establish fixture intent.
The brief forbids delegation, so the `why` source checks run without agents.
Remote review and issue tools are not consulted for these local fixture choices.
Error tracking is irrelevant to the disposable fixture setup.


## Layer 3 baseline complete, 2026-10-28

The independent layer 3 gate now defines 195 cases: 135 existing and 60 new.
The scoped pre-3a baseline completes with zero harness errors. This is
failing-first evidence, not acceptance of the implemented layer 3 behavior.

| Evidence group | PASS | Expected RED | PREREQUISITE-RED | HARNESS_ERROR | Cases |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fresh pre-3a run: new cases plus L16/S15 | 2 | 57 | 0 | 0 | 59 |
| Inherited unchanged cases from coordinator acceptance | 132 | 0 | 1 | 0 | 133 |
| Combined historical baseline | 134 | 57 | 1 | 0 | 192 |

The [condensed index](results.json) links case files by gate area and records
their hashes. Each case row retains its source receipt.
The combined row is not a single full invocation. L16 and S15 use the fresh
result, so they are not counted twice. C15 remains the accepted authentication
secret prerequisite. No product check is removed or weakened to get green.

The fresh command exits 1, as expected for 57 RED cases. Receipt:
`artifacts/1793219533752-41362/results.json`, SHA256
`a14ee16b788e537ef1da4bd1ab386376fcfbfb6ba584d5fb38c463b0da786611`.
It runs committed archive `31cfaf6251f2d6d7b38ecbf4d6f36a2bfcbcba2b`,
whose product paths equal initial main `88d6c71`. Its 57 new cases fail because
Bedrock offers only `read_page`, or because Agent/public admission returns the
required unsupported-mode refusal. L16 and S15 pass. The simulator reports no
errors. Cursor fixture controls observe 18 Ask and 37 Agent tools, including
`read_page`, before the parity assertions. Empty captures cannot pass.

The inherited receipt is `artifacts/1793161588894-41922/results.json`, SHA256
`3cec96cfdd715d9967fda7a11bd0576d2d5bfd35c9531099e2a83830ca4cefc0`.
Its source is `88d6c71a3159e41fe5f3be648495530049b6fbc3`; its complete
135-case result is 134 PASS and C15 PREREQUISITE-RED. The coordinator approves
this inheritance to avoid duplicate work under host memory pressure.

Reproduce the 59-case run from the `31cfaf6` archive with its archive manifest
and existing dependencies. The exact command and all selected IDs are in the
fresh receipt. This equivalent selector chooses the same 59 cases there:

```sh
BEDROCK_GATE_PORT_OFFSET=10000 npm run gate:assistant-bedrock -- --only L16,S15,A20,A21,A09.layer3,A25,A26,S18,A06,A17,A23,L17,A24,R10,U10,U11,U07.layer3,U12,S17
```

The current definitions add A22.counts, U01.layer3 and A20.public after that
archive. `artifacts/current-case-inventory.json` verifies 195 distinct IDs by
registration without running a case body or Docker. The three later cases and
the downstream assertions behind the expected refusals remain for the single
final-head 195-case run. The coordinator assigns that run to p44's end checks.
This gate-author task does not run it or claim current implementation acceptance.

Both fresh cleanup flags are true. Fresh readback verifies all four projects
created by this task have no containers, volumes or networks. All five fixture
ports are free and scratch data is absent. Evidence is in
`artifacts/1793219533752-41362/cleanup-readback.json`. The Docker slot is handed
to the queued MCP gate before report and scratch-file cleanup. Earlier setup
and Docker-daemon failures remain below as diagnostics, with their raw receipts
unchanged. They are not converted into product results.

### Final gate-author checks and cleanup

`./node_modules/.bin/tsrs -p e2e/assistant-bedrock/tsconfig.json --noEmit`
and `git diff --check` both exit 0. Receipt hashes, the 192 distinct indexed
IDs and the 195 distinct registered IDs are checked again. The final A23
fixture also requires tool-start status before cancellation. It retains that
status and the blocked database backend IDs. These downstream controls still
need p44's implemented-product run; this baseline cannot validate them.

`artifacts/1793219533752-41362/final-cleanup.json` records a second fresh
resource readback after cleanup. All owned Compose resources, scratch archive,
probe files, resume files, sample and stream files are absent. Saved console
logs and the startup sample stay with the ignored receipts. No process uses
the scratch archive before removal. The supplied worktree, unmerged branch
`feat/assistant-bedrock-tools` and parent dependencies remain.

No active watcher probe remains. One terminal watcher delivery stays queued:
`delivery-5195d5cf04294ce54debdf2873963bf8`. The watcher CLI refuses cancellation
of a terminal continuation. This callback is stale; it must not restart the
completed baseline. The shared watcher daemon stays unchanged.

## Historical initial layer 1/2 baseline

Date: 2026-10-27. Result: expected product RED. No product acceptance is claimed.

## Baseline result

The full command exits 1:

```sh
npm run gate:assistant-bedrock
```

These totals come from the final `results.json`, not a log tail:

| Result | Cases |
| --- | ---: |
| PASS | 0 |
| RED | 1 |
| PREREQUISITE-RED | 134 |
| HARNESS_ERROR | 0 |
| Total | 135 |

P01 is RED because `GET /api/admin/assistant/runtime` returns 404.
The other cases require that policy endpoint before they can select Bedrock.
They report PREREQUISITE-RED. Their Bedrock assertions have not run against an
implementation. These results establish the baseline; they do not establish
that each later assertion or product path passes.

The gate maps all 108 design failure rows. It owns 83 rows, with the partial
boundaries stated in [FAILURE-LIST.md](FAILURE-LIST.md). It assigns 25 whole
rows to layers 3 or 4. The complete gate contains 135 executable cases.

## Source and receipts

| Evidence | Value |
| --- | --- |
| Branch | `feat/assistant-bedrock` |
| Run HEAD before the gate commit | `5ea6a33d3f268fc9679828c06c36600377afc243` |
| Design source baseline | `c40e571771f42d711b535098277695e8e88b2572` |
| Main at the final run | `9bba5bb9e75175aaa33fd8493be7b564a6ae8b08` |
| App source comparison | `git diff main --name-only -- server shared db` is empty |
| Node | `v24.13.0` |
| Started | `2026-10-27T10:22:54.163Z` |
| Elapsed | `40176` ms |
| Full receipt | `artifacts/1793096574141-71871/results.json` |
| Full receipt SHA256 | `b21315defd03f2f97fc76fd4f06f3cc3046764d392a84951b6b74a7a57bdf1b2` |

The recorded main update changes the theme deployment chart. The app source
under test matches main. The gate uses its own Compose stack and does not
exercise that chart or the release.

The current [results.json](results.json) supersedes this historical condensed
index. The full historical receipt stays in the retained, ignored artifact directory. That
directory also holds HTTP hashes, per-case provider receipts, fixture controls,
simulator self-checks, server logs and authoring diagnostics. The recorded
gate-source and package hashes match the final files.

## Verification

| Check | Exit | Evidence |
| --- | ---: | --- |
| `node_modules/.bin/tsrs -p e2e/assistant-bedrock/tsconfig.json --noEmit` | 0 | Gate compiles independently |
| `npm run typecheck` | 0 | Both repository tsrs checks pass |
| `git diff --check` | 0 | No whitespace errors |
| Full baseline | 1 | Expected RED totals above, zero HARNESS_ERROR |
| `npm run gate:assistant-bedrock -- --only P01` | 1 | One RED, zero HARNESS_ERROR; `artifacts/1793096325758-29071/results.json` |

The filtered receipt predates the URL-construction change. The final full run
exercises the corrected stack; the filter selection code is unchanged.

The simulator self-check passes through
`@aws-sdk/client-bedrock-runtime@3.1115.0`. It sends two signed local requests.
The SDK decodes fragmented Unicode text and split tool JSON over cleartext
HTTP/2. The independent Smithy decoder validates the frames and rejects a
corrupt checksum. The CRC32 reference vector is `cbf43926`.

The isolation probe confirms that external TCP, Cursor imports and arbitrary
child commands are blocked. Only the local TypeScript compiler and its IPC
pipe are allowed. The product cases make zero inference requests in this
baseline. The two protocol-probe requests go only to the local simulator.

The test dependency is an exact development pin released on 2026-08-20.
The final lockfile preserves every pre-existing package entry. No product
source, migration, shared contract, existing gate or deployment file changes.

## Authoring corrections

Early smoke runs are harness diagnostics, not product results.

- The first connection guard blocked the tsx IPC pipe. The guard now permits only its compiler pipe and command.
- Cold server imports exceeded 90-second and 180-second startup budgets under high host load.
- The 180-second attempt was rerun unchanged. Both receipts contain uptime; both failed before admission checks.
- The bounded startup allowance is now 600 seconds. The accepted full run stays within that startup allowance.
- The real SDK probe exposed an HTTP/2 transport mismatch. The simulator now uses the SDK's default transport.
- The commit hook flagged a generated URL template. Standard URL construction now passes the same full baseline.
- A private-space fixture needed an instance-admin creator. Its owner now has that role; other actors retain their intended roles.

`authoring-diagnostics.json` retains the failed setup results, commands, uptime
and cleanup confirmations. The final full run retries no case. It has no
simulator errors or harness errors.

## C15 prerequisite

`server/auth/config.ts` requires `FOLIO_SECRET` before the HTTP server starts.
The design also says that other app features can still require that secret.
The gate uses an invented app secret for ordinary setup. P02, P14, P16 and C15
use invalid retained Cursor ciphertext to expose an unwanted decryption path.

The literal C15 no-secret case remains PREREQUISITE-RED when authentication
refuses startup. It cannot prove Bedrock inference through an HTTP server that
cannot start. No authentication bypass, alternate runtime path or product
change is added. The coordinator must resolve this acceptance boundary before
requiring C15 to go green. The recommendation is to retain the app's auth
secret and prove that Bedrock does not use Cursor encryption. A literal
secretless app needs a separate auth-secret design.

## Cleanup and limits

The final full receipt confirms `cleanupDone:true` and `dataAbsent:true`.
The runner removes its private Compose project and verifies that no owned
containers, volumes or networks remain. It stops only its recorded server PID.
The final filtered run has its own cleanup receipt. Authoring dependencies are
removed after verification. The supplied worktree and requested evidence stay
for the coordinator; no worktree is created by this task.

No real Bedrock, AWS control plane, vault credential, browser, built-container
acceptance, release, port-forward or formal proof is used. The gate does not
prove Pod Identity, IAM, retention, regional routing or browser behavior.
Those checks remain in the named later layers. Nothing is pushed.

## Maintenance 2026-10-27

The maintenance brief authorizes fixture changes only. Product source stays
unchanged. Source and contracts confirm all four claimed gate defects:

| Case | Source evidence | Fixture correction |
| --- | --- | --- |
| P04 | D1, ADR 0016 and `server/assistant/runtimeRoutes.ts:35` define runtime Off. | Use the existing admin runtime PUT; keep the successful response and stored-Off assertions. |
| P11.tokens | `docs/MCP.md:30` confines OAuth to MCP, except share-link deletion. | Keep the PAT REST control; initialize MCP and list tools with OAuth before both forbidden policy writes. |
| S15 | `server/authorization/routes.ts:106` defines publication PUT and DELETE. | Publish and unpublish through the node route; keep public eligibility and unsupported-mode assertions. |
| S16 | `server/theme/index.ts:13` loads Sotai; `server/assistant/context.ts:226` uses `productName()`. | Read the expected brand from `/api/theme`; require that brand in the prompt. |

Every changed source or contract line has this reason:

| File and lines after this change | Reason |
| --- | --- |
| `policy.ts:4-6` | Import the installed MCP client and transport; remove the unused P04 prerequisite import. |
| `policy.ts:32` (replaces old lines 30-31) | Apply Off through the approved admin route; remove the obsolete missing-route prerequisite. |
| `policy.ts:88` | Keep a successful REST positive control for the PAT. |
| `policy.ts:89-93` | Prove OAuth works at MCP and close the client after the positive control. |
| `policy.ts:95` | Match the coordinator disposition: PAT policy writes return 403; OAuth policy writes return 401. |
| Old `policy.ts:88` | Remove the shared REST control, which incorrectly rejected a valid OAuth credential. |
| `cancellation.ts:27-30` | Refresh the statistics snapshot for each real lock-observation poll, per coordinator disposition. |
| `persistence.ts:8` | Parse the public theme's nonempty brand name with the existing boundary helper. |
| `persistence.ts:118` | Publish the eligible public-site fixture with the existing route. |
| `persistence.ts:126` | Unpublish that fixture in cleanup with the matching route. |
| `persistence.ts:130-131` | Compare the prompt with the configured brand; retain the page/tool assertions. |
| `CONTRACT.md:29` | State the distinct PAT and OAuth refusal codes and retain unchanged runtime. |
| `CONTRACT.md:35` | Bind onboarding Off to D1 and ADR 0016; remove the invented route. |
| `FAILURE-LIST.md:13` | Record P04's approved admin-route observation. |
| This section | Record the maintenance rationale, checks, receipts and remaining failures. |

R08 stays RED pending the disabled-user fence amendment's product change.
C15 stays PREREQUISITE-RED because authentication requires `FOLIO_SECRET`.
Neither case changes in this maintenance task.

The prior product receipt, `artifacts/1793105336908-39735/results.json`,
records source `18827c6fcc304286cc44e8615bd85b9ab0b72d70` and totals
129 PASS, 4 RED, 2 PREREQUISITE-RED, 0 HARNESS_ERROR. Its P11.tokens error
is `401 !== 200`; S15 reports the missing PATCH route; S16 reports Sotai
in the prompt where the gate requires Folio. P04 reports the absent route.
These are existing receipts, not a fresh pre-edit run.


### Coordinator disposition: P11 OAuth refusal

The first maintenance run reaches P11's policy-write assertion after both
credential controls succeed. PAT returns 403; OAuth returns 401. The original
contract incorrectly required 403 for both.

Coordinator pane `w76:p2Y` directs the correction on 2026-10-27:
`docs/MCP.md:30-32` permits cookies and PATs on REST. REST does not
authenticate OAuth, so 401 is its uniform response. A special OAuth-only
recognition path for this refusal is unnecessary. The contract and P11 now
expect PAT 403 and OAuth 401. The unchanged-runtime assertion remains.
The first run loaded the earlier assertion; the final rerun uses this disposition.

### Type checks

All commands exit 0:

```sh
./node_modules/.bin/tsrs -p e2e/assistant-bedrock/tsconfig.json --noEmit
./node_modules/.bin/tsrs -p e2e/onboarding/tsconfig.json --noEmit
./node_modules/.bin/tsrs -p e2e/user-removal/tsconfig.json --noEmit
```

The Bedrock command also passes after the P11 disposition. No product type
check or unit suite is claimed by this gate-only task.

### First maintenance invocation

`npm run gate:assistant-bedrock` exits 1. Its receipt is
`artifacts/1793107584413-1918/results.json`, SHA256
`89f26e21a590a7a5e76cd73d9b090df1a4dfe442d0a54b72b6f15ed515c83f90`.
The JSON totals are 132 PASS, 2 RED, 1 PREREQUISITE-RED, 0 HARNESS_ERROR
of 135. Source is `022ff6a3f229c3c5930f36b61d5558242af5112b` plus the
gate fixture edits. P04, S15 and S16 pass. P11.tokens loaded the old 403
assertion; the final rerun verifies the coordinator disposition.

Elapsed time is 648629 ms. The receipt records start load 138.74/91.18/74.12,
unchanged R08 retry load 25.20/47.23/58.85, and end load 29.80/43.59/56.48.
R08's first terminal wait times out; its automatic unchanged retry encounters
the earlier invite and returns 409. The product log records the refused
terminal update for the disabled user. This task leaves R08 unchanged.
`cleanupDone` and `dataAbsent` are both true.

### R04 observation diagnosis

The second full run times out twice at R04's lock-observation poll, unchanged.
Its receipt records `attempts: 2` and uptime at the retry. The first full run
passes R04. The implementation report also records this intermittent gate result.

R04 polls `pg_stat_activity` through the same connection whose open transaction
holds the table lock. PostgreSQL 17 reuses current-query information within a
transaction until its statistics snapshot is cleared. See
[PostgreSQL statistics snapshots](https://www.postgresql.org/docs/17/monitoring-stats.html#MONITORING-STATS-VIEW).
This explains the timing dependence: the first poll must already see the waiter.
A fresh snapshot on each poll can observe a waiter that arrives later.

Coordinator pane `w76:p2Y` approves the R04 fixture correction on 2026-10-27.
`cancellation.ts:27-30` clears the transaction's statistics snapshot before each
lock-observation poll. The real table lock, wait condition, Stop deadline,
terminal-state assertion, late-result check and next-request count stay unchanged.
This is a gate observation fix, not a product change or a timeout increase.

### Second full invocation

`npm run gate:assistant-bedrock` exits 1. Receipt:
`artifacts/1793108298596-78609/results.json`, SHA256
`c8c037d16fb5104cec16b4f48d716a2dc2ad2d5f58ab1778916b9feed3c291f0`.
JSON totals: 132 PASS, 2 RED, 1 PREREQUISITE-RED, 0 HARNESS_ERROR of 135.
P04, P11.tokens, S15 and S16 pass. R04 and R08 are RED; C15 is
PREREQUISITE-RED. The focused R04 rerun below follows the snapshot correction.
The other assertions are unchanged.

Elapsed time is 433936 ms. Uptime records start load 61.96/52.69/59.10,
unchanged R04 retry load 40.44/45.69/54.71, unchanged R08 retry load
35.13/44.06/53.91, and end load 26.77/40.35/51.92. Both cleanup flags are true.

### Corrected R04 rerun

`npm run gate:assistant-bedrock -- --only=R04` exits 0. Receipt:
`artifacts/1793108796173-24495/results.json`, SHA256
`5e1ed0b552751716a9ea95eef6d9c9d7865311e38acc0e0b9080e910e48bca34`.
JSON totals: 1 PASS, 0 RED, 0 PREREQUISITE-RED, 0 HARNESS_ERROR.
R04 passes on its first attempt. Both cleanup flags are true.
Elapsed time is 36351 ms; start load is 30.61/39.03/50.63 and end load is
34.88/38.94/50.06.

The full run and focused rerun are separate receipts. No full run after the
R04 correction is claimed. All repaired cases pass in these receipts. R08
remains RED; C15 remains PREREQUISITE-RED.

A search of `e2e/assistant-bedrock/*.ts` finds no other `pg_stat_activity`
poll. The corrected R04 poll is the only statistics observation inside the
gate's explicit lock-holding transaction.

### Maintenance cleanup

Fresh readback in `artifacts/1793108796173-24495/maintenance-cleanup.json` confirms that
all seven maintenance Compose projects have no containers, volumes or networks.
All 16 fixture ports bind and release. `data/`, `web/dist` and `node_modules`
are absent. The two temporary historical-report copies are removed.
The historical committed run reports stay unchanged; all requested receipts stay.

Only `e2e/` changes in this task. No product code, release, AWS resource,
deployment or port-forward changes. Nothing is pushed. No worktree is
created. The coordinator's `feat/assistant-bedrock` worktree and unmerged branch
stay with the run evidence. Model: GPT-6.1 Sol, high effort; no delegation.

## Maintenance 2026-10-28

- `eventstream.ts` `toolTurn`: takes an optional `toolUseId`, passed to `tool()`. The default stays `gate-tool-1`.
- `budgets.ts` R11.requests-24/25 and R13: each simulated round now uses `gate-tool-<round>`. Before this change, every round reused `gate-tool-1`. The design (`docs/design/assistant-bedrock.md:216-217`, failure case L05) requires turn-wide refusal of a reused tool-use ID. That refusal ended these multi-round turns early with a protocol error, before the request or token budget under test was reached. The coordinator changed the fixture, not the implementer. No assertion changed.

## Layer 3 authoring and run history, 2026-10-28

The layer 3 gate adds read-tool discovery and access checks, shipped skills,
unanswered reports, Agent writes and public Ask. The latest gate commit at this
checkpoint is `06a0c2d`: 195 cases, including 60 new cases. The failure-list and
contract additions identify each owner and inferred observable. No product code
changes belong to the gate author.

The first archive is commit `31cfaf6251f2d6d7b38ecbf4d6f36a2bfcbcba2b`.
Its product paths equal initial main `88d6c71`; the concurrent implementer's
uncommitted files never enter the run. This earlier gate snapshot has 192 cases,
including 57 new cases. Later gate controls have separate source identity.
The archive uses its own Compose project and port offset 10000. Dependencies
are a symlink to the existing installed tree; no install runs.

### First invocation: environment limit

Command in the committed archive:

```sh
BEDROCK_GATE_PORT_OFFSET=10000 npm run gate:assistant-bedrock
```

The command exits 1 at its unchanged 60-minute invocation budget. Receipt:
`artifacts/1793196170013-68908/results.json`. Its raw totals are 52 PASS,
0 RED, 0 PREREQUISITE-RED and 140 HARNESS_ERROR. Every HARNESS_ERROR has
`attempts:0` and `error:"60-minute invocation budget"`. No attempted product
check fails. The first unexecuted ID is `C05.AWS_BEARER_TOKEN_BEDROCK`.

The coordinator identifies Microsoft Defender scanning as the host startup
constraint. The startup allowance remains 600 seconds. The invocation budget
remains 60 minutes. Uptime records load 135.09/88.27/66.30 at start and
34.84/70.34/80.99 at the budget boundary. These are environment observations,
not product performance claims.

Both cleanup flags are true. Fresh Docker label queries show no owned container,
volume or network. All five fixture ports are free. The raw receipt and archive
manifest are copied back before the scratch copy is reused.

`merge-receipts.mjs` builds a case-level index from unchanged archives. It retains
the raw receipt hashes and totals. It labels only the exact unexecuted budget
rows ENVIRONMENT-LIMITED and leaves other harness errors intact. The current
index, `artifacts/baseline-31cfaf6-merged.json`, has 52 PASS and 140
ENVIRONMENT-LIMITED; `checksComplete` is false. It is not an acceptance result.

A second invocation selects exactly those 140 unexecuted IDs. It uses the same
archive and unchanged budgets. The full original-case target remains 134 PASS
and C15 PREREQUISITE-RED. No layer 3 failing-first result, completed combined
baseline, or current implementation acceptance is claimed at this checkpoint.

### Coordinator scope change

On 2026-10-28, the coordinator narrows the pre-3a run to the 57 new cases in
archive `31cfaf6`, plus L16 and S15: 59 cases. The unchanged existing cases use
the coordinator's accepted `88d6c71` receipt:
`artifacts/1793161588894-41922/results.json`, SHA256
`3cec96cfdd715d9967fda7a11bd0576d2d5bfd35c9531099e2a83830ca4cefc0`.
Fresh readback verifies source `88d6c71`, 134 PASS, C15 PREREQUISITE-RED,
zero RED/HARNESS_ERROR, and both cleanup flags true.

The completed case-level baseline keeps inherited and fresh checks separate.
L16 and S15 use the fresh run, so inherited totals do not double-count them.
The three cases added after archive `31cfaf6` (A22.counts, U01.layer3 and
A20.public) remain for p44's final-head 195-case run. The coordinator assigns
that run to p44's end checks. This gate-author task ends after its scoped
baseline, report and cleanup.

### Second invocation: setup failure

The unchanged retry of the 140 unexecuted IDs fails before any case runs.
Receipt: `artifacts/1793200165678-21508/results.json`. Exit is 1. Raw totals
are 141 HARNESS_ERROR: one SETUP error (`server setup timeout after 600 seconds`)
and 140 zero-attempt `setup did not complete` rows. Both cleanup flags are true;
fresh Docker label queries show no owned resources.

This receipt remains harness diagnostics. It is not converted into product RED,
ignored as an invocation-budget marker, or merged into a judged product result.
The narrowed 59-case retry uses the same archive and unchanged budgets.

### Narrowed attempt and Docker recovery

The first 59-case attempt fails before a case runs. Receipt:
`artifacts/1793204506348-1535/results.json`. Its raw total is 61 HARNESS_ERROR:
one 600-second SETUP timeout, 59 unexecuted cases and one CLEANUP error.
Docker is unavailable during the Compose down command. The raw cleanup flags
remain false, and the raw receipt stays unchanged.

After the operator-approved Docker restart, recovery removes only that owned
project's stopped Postgres and Redis containers, network and scratch data.
`artifacts/1793204506348-1535/cleanup-recovery.json` records empty Docker label
queries, all five ports free and disposable data absent. The recorded gate and
server PIDs are no longer running. This recovery does not make the failed
setup a product result.

The coordinator then serializes this session's Docker gates: the 59-case
baseline runs before the content-ingest MCP rerun and end checks. A fresh
`docker ps` check precedes the retry. The coordinator confirms that the separate
comments session's lightweight project is outside this queue; it stays untouched.
The retry keeps archive `31cfaf6`, all 59 IDs and both original timeouts.

The current authoring model is GPT-6.1 Sol at high effort, verified from this
session's runner metadata. No delegation runs. The final gate also checks every
observable MCP write annotation against signed-in and public Ask discovery.
Backlink fixtures use documented wikilinks to the current page path.
