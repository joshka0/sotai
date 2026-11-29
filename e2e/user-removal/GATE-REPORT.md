# User removal write-fence gate baseline

The independent W1–W4 gate uses the real server, Postgres and HTTP routes.
It changes no product code. The baseline product is `67c55a5a24c301c5d5308f1cdcc87fba7fb9bd27`
on `feat/user-removal`, before the write fence. The gate branch merged that
commit at `ccb6e2a`. Files outside the gate and the inspected server write
routes were not reviewed as part of this task.

The contract commit `daf558b` came first. The coordinator then approved
triggers in the disposable database. A table lock would block both INSERT
and removal's DELETE and could hide the race. Each trigger waits only for
the target user. Each case releases its advisory lock, waits for requests,
then drops the trigger and function. No product hook or migration is added.
[CONTRACT.md](CONTRACT.md) records the trigger SQL and observations.

The coordinator amended W4 at `85fe8ba`. Stars and saved searches must finish
while removal waits on the target row. A different user's PAT creation may
wait in the authorization transaction queue, then must succeed after removal
finishes. The gate follows that amendment and protocol rule 6. The generated
`report.md` included in `85fe8ba` was the intended earlier run receipt.

## Commands and receipts

```sh
npm run gate:user-removal -- --only=W1,W2,W3,W4
npm run typecheck
node_modules/.bin/tsrs -p e2e/user-removal/tsconfig.json --noEmit
```

Both final invocations ran at gate commit
`ccedd4080dd5b903e7c12e4484f2b12cb985493d`. They have identical source
hashes and the same outcome for every selected case. Both exit with code 1
because the product is RED. Neither run has a harness, prerequisite or budget
error. Both finish within the 900,000 ms invocation budget.

| Run | Receipt | Elapsed | PASS | RED |
|---|---|---:|---:|---:|
| Baseline | `artifacts/1793031580428-20698/results.json` | 22,605 ms | 34 | 18 |
| Unchanged repeat | `artifacts/1793031652390-32010/results.json` | 22,906 ms | 34 | 18 |

The host was loaded during both runs. `uptime` before the baseline reported
load averages `30.08 45.66 49.48`; before the unchanged repeat it reported
`54.15 52.15 51.77`. W3 also has the explicit post-removal delta receipt;
its RED result does not depend on the cancellation bound alone.

The project and gate type checks pass with `tsrs`. The build in each gate
invocation passes. Dependencies were installed through `sfw npm ci`.
No package or product source changed for this task.

## Results

| Item | Cases | PASS | RED | Observation |
|---|---:|---:|---:|---|
| W1 | 24 | 7 | 17 | Thirteen surviving-row failures; four wrong refusal statuses. |
| W2 | 24 | 24 | 0 | Every removal returns 204 after release. |
| W3 | 1 | 0 | 1 | The old stream receives a model delta after removal. |
| W4 | 3 | 3 | 0 | Other users retain successful writes under the amended queue rule. |
| Total | 52 | 34 | 18 | Zero HARNESS_ERROR, PREREQUISITE-RED or BUDGET. |

W1 holds 24 real write paths after authentication. Seven commit before removal
because the current server serializes them or takes an existing row lock.
Removal then deletes their rows. Seventeen return RED on the unfenced product:

- Thirteen leave personal rows after removal. These are the three star kinds,
  saved searches, invitations, Confluence PAT and cloud credentials, assistant
  model and key settings, both conversation-start routes, notification delivery
  and access requests.
- Four reach a foreign-key failure after removal and return 500, rather than
  the protocol's disabled-user refusal 401. These are user-message creation,
  run creation, message feedback and conversation surveys. Their final row
  count is zero; the status assertion still returns RED.

W2 checks progress for all 24 schedules. The gate observes either removal's
completion, a database wait for the writer, or the server's internal queue.
Receipts identify the schedule. A case passes only when removal returns 204
within 15 seconds after release.

W3 starts a real assistant run through `POST /api/assistant/runs`. The installed
Cursor SDK connects to the gate's local backend and opens
`/agent.v1.AgentService/RunSSE`. A Connect protobuf text delta reaches the old
subscription before removal. After removal returns 204, a second provider delta
also reaches that subscription. The stream and model request remain open.
No message row survives in the observed interval. The post-removal delta proves
RED without a timing inference. `W3-provider-before.json` and `W3-after.json`
record both observations. The provider receives only invented fixture data.

W4 passes under amendment `85fe8ba`. Another user's stars and saved searches
persist while the target row stays locked and removal waits. Another user's
PAT creation succeeds and persists after the queued removal returns 204.
Target-only triggers remain installed during all three checks.

## Coverage and limits

The inspected writers are in `server/auth/routes.ts`, `server/auth/tokens.ts`,
`server/savedSearchesRoutes.ts`, `server/notifications/`, `server/inviteRoutes.ts`,
`server/userConfluenceCredentials.ts`, `server/assistant/routes.ts`,
`server/assistant/store.ts`, `server/assistant/analytics.ts`,
`server/auth/betterAuth.ts` and `server/authorization/routes.ts`.
The gate imports no product module.

The current server has no writer for `git_credentials`. SQL-only U1 fixtures
still cover erasure of that table. The active share-link route writes
`authorization_ids.metadata.createdBy`, not `share_links`. The share-link race
also verifies that the link cannot read its page after removal. These limits
are explicit; the gate does not claim an HTTP writer that does not exist.

These new races use admin removal. This run does not rerun SCIM deletion,
U1–U6, A1–A6, regressions or the full unit suite. W5 belongs to the separate
TLA+ author. The earlier U/A and regression results remain historical evidence
in Git and `regression-report.md`; they do not prove the current product.
No browser check is needed for these API-only additions.

## Cleanup

Both final receipts report `cleanupDone: true` and `dataAbsent: true`.
Docker readback finds no containers, volumes or networks with either final
Compose project label. `cleanup-readback.json` records fresh binds on all five
fixture ports and the absence of `data/` and `web/dist`. No gate server or
build process remains. The gate closes the assistant subscription, model
backend and issuer. The dependency tree installed for this task is removed.
The two final receipt folders and the earlier complete receipt cited by the
coordinator's `85fe8ba` report remain. Superseded debug receipts are removed.
No Docker image was built. Shared cached images remain. `wt mine` lists no
owned worktree; this worktree belongs to the coordinator.

No delegation, push, history rewrite, OrbStack release change or port-forward
change occurred. The coordinator-owned worktree stays with the requested run
evidence. Branch `feat/user-removal-gate` is unmerged and unpushed.

## Maintenance 2026-10-27 (content ingest)

- `database.ts` `personal`: added `asset_upload_sessions:'user_id'`. Migration 059 adds this user foreign key. The table holds private MCP upload staging bytes and the credential binding. `server/authorization/removeUser.ts` deletes the rows in the removal transaction, and their chunks cascade. The coordinator classified it, not the implementer. No assertion changed.
- Not covered: the reservation row `asset_upload_reservations.scope = 'user:<id>'` has no foreign key, so the inventory does not list it. `removeUser.ts` deletes it.


## Maintenance 2026-10-27 (2)

The default user-removal gate passes all 79 runtime cases on archived
product `17c50b6`. This maintenance repairs the missing upload-session
fixture and a configured-port defect in the local OIDC issuer. It changes
no product code or existing assertion.

### Contract findings

The [original setup result](artifacts/maintenance-2026-10-27-2/prior-results.json)
has one HARNESS_ERROR: `asset_upload_sessions fixture is empty`.
Commit `62e5280` classifies that user foreign key but does not seed a row.
Migration 059 gives each chunk a cascading foreign key to its session.
Removal deletes sessions in its transaction. U1 must observe both tables.

The fixture now seeds one ready session and one acknowledged private chunk.
It saves the upload ID before removal. U1 queries chunks by that saved ID,
so a missing session cannot hide a surviving chunk. Its positive control
requires both rows. The unchanged post-removal comparison requires zero.
A4 includes chunks in its rollback and retry checks.

The live schema query confirms 33 user foreign-key columns: 23 personal
and 10 retained. The contract's old count was stale after the retained
import-job addition. The inventory assertion remains unchanged.

The first private-port run builds, then stops at setup. Its OIDC
`/authorize` request returns 400. The mock issuer hard-codes callback
origin `http://127.0.0.1:5298`, although the runner uses the existing
`REMOVAL_GATE_SERVER_PORT` option. The mock now derives its one allowed
application origin from that port, with the same 5298 default. The exact
origin and `/api/auth/` path checks remain mandatory. No new option or
broader redirect authority is added. That fixture comes from `dcaaec7`.
The [failed result](artifacts/maintenance-2026-10-27-2/oidc-before/results.json)
and hash-only HTTP receipts remain.

### Changed-line reasons

| File and new lines | Reason for every changed line |
|---|---|
| `fixtures.ts:5` | Reuse the existing SHA-256 helper for the staged manifest. |
| `fixtures.ts:53` | Keep one upload ID and invented private byte buffer. |
| `fixtures.ts:54` | Seed one ready upload session owned by the removal target. |
| `fixtures.ts:55` | Seed its acknowledged chunk before removal. |
| `fixtures.ts:56` | Save the upload ID independently of the row that removal deletes. |
| `database.ts:9` | Carry saved upload IDs with the personal-row identity. |
| `database.ts:29` | Check chunks in both the nonempty fixture control and U1 erasure comparison. |
| `database.ts:41` | Include chunks in rollback and unchanged-state comparisons. |
| `mock-oidc.mjs:7,53` | Apply the configured gate port to the same exact-origin callback allowlist. |
| `CONTRACT.md:42,57,80` | State the current foreign-key count and the session/chunk predicates U1 executes. |
| Artifact-local `.gitattributes:1-5` | Identify runner-generated JSON, logs, images and the generated report for the repository hooks. |

### Complete result

Exact command, exit **0**:

```sh
GIT_DIR=<repo>/.git/worktrees/feat-content-ingest GIT_WORK_TREE=/tmp/folio-ingest-maint2-gDZtTd REMOVAL_GATE_SERVER_PORT=19598 REMOVAL_GATE_PG_PORT=19698 REMOVAL_GATE_REDIS_PORT=19798 npm --prefix /tmp/folio-ingest-maint2-gDZtTd run gate:user-removal
```

Totals parsed from [the full result](artifacts/maintenance-2026-10-27-2/full/results.json):

| PASS | RED | PREREQUISITE-RED | HARNESS_ERROR | BUDGET |
|---:|---:|---:|---:|---:|
| 79 | 0 | 0 | 0 | 0 |

| Target | Sessions before | Chunks before | Sessions after | Chunks after |
|---|---:|---:|---:|---:|
| Admin removal | 1 | 1 | 0 | 0 |
| SCIM removal | 1 | 1 | 0 | 0 |

Both A4 rollback-and-retry cases pass with chunks in the state comparison.
Browser identity, old credentials, retained team history and all write-fence
runtime cases pass. The build passes. `tsrs -p e2e/user-removal/tsconfig.json
--noEmit` and `node --check e2e/user-removal/mock-oidc.mjs` also exit 0.

### Source and evidence

The run uses `/tmp/folio-ingest-maint2-gDZtTd`, from `git archive a70f9ea`
with these gate files copied over it. Product inputs equal
`17c50b695a1502aa518b19739dd95003e1fbebdb`. Shared Git metadata supports
read-only revision lookup. `GIT_WORK_TREE` points to the archive. Its
product-input guard is empty. The runner builds its frontend and starts
the real host server, private Postgres, Redis, local OIDC issuer and Chromium.
It does not use the MCP image for that host server.

The receipt's `source` field is `d7a04c022b8da4e9d46663cab3131e945fafd861`, from that shared metadata.
The source bytes tested are `17c50b6`, not the newer HEAD. The retained
archive provenance records the distinction. Dependencies use a symlink to
the shared tree. No package install or shared dependency removal occurs.

The retained artifacts include every full-run receipt, ten browser
screenshots, the generated report, the configured-port setup failure and
the original missing-session result. All fixture data is invented.
Kingfisher finds no secret in the retained artifact scan. This maintenance
covers the default U/A/W runtime mode. It does not rerun regression mode,
the full unit suite or the separate user-removal TLA+ gate.

### Cleanup and limits

The full and configured-port setup receipts both report `cleanupDone: true`
and `dataAbsent: true`. Fresh Docker label queries find no owned containers,
volumes or networks for either project. Fresh binds succeed on 19598,
19698, 19798, 8198 and 8298. The archive has no `data/` or `web/dist`.
[The cleanup readback](artifacts/maintenance-2026-10-27-2/cleanup-readback.json)
records those checks. The shared dependency tree stays with its owner.
The MCP report records final archive removal after its remaining runs.

No push, release change or production data operation occurs. Other product
files in the constructed archive remain unread outside the inspected removal,
staging, serving and health paths. This result claims no current-image,
release or production acceptance.

Executor: Codex, `gpt-6.1-sol`, high effort. No subagent runs.

## Maintenance 2026-10-27

D1 and ADR 0016 require an instance admin to select Cursor before Cursor-only
key and model writes or assistant starts. `server/assistant/runtimePolicy.ts:56`
confirms the old fixtures stop at 409 before they reach the held write. The gate
now selects Cursor once before W1, W2 and W3. Their assertions stay unchanged.

Every changed source line has this reason:

| File and lines after this change | Reason |
| --- | --- |
| `run.ts:8` | Import the existing `ok` response guard for the fixture step. |
| `run.ts:47` | Select Cursor with the instance-admin cookie and require success before the concurrent-write cases. |
| This section | Record the maintenance rationale, checks, receipts and remaining failures. |

The runtime selection does not store a real provider key or contact Cursor.
The existing local provider stub continues to own the assistant controls.

The gate type check passes (exit 0):

```sh
./node_modules/.bin/tsrs -p e2e/user-removal/tsconfig.json --noEmit
```

### Full maintenance invocation

`npm run gate:user-removal` exits 1. Receipt:
`artifacts/1793109318659-36116/results.json`. Parsed totals: 78 PASS,
0 RED, 1 PREREQUISITE-RED, 0 HARNESS_ERROR, 0 BUDGET of 79.
W1 and W2 pass. W3's positive control cannot establish a delivered local
provider delta, so its removal assertions do not execute in this invocation.
The receipt records both cleanup flags true.

`W3-provider-before.json` records a running row, three pending provider
streams, the RunSSE route and one status event. No delta reaches the subscriber.
The gate sends its text probe when *any* provider stream is pending. Earlier
W1 runs can leave other pending streams at that moment. This is a hypothesis
until the unchanged isolated W3 rerun below; no assertion is loosened.

### W3 coordinator disposition and isolated result

`npm run gate:user-removal -- --only=W3` exits 1. Receipt:
`artifacts/1793109726326-27674/results.json`, SHA256
`57d58f258ebf7a997c1a3c28a241ba1041d3c9ee73f482aaa69cbec1f9cde281`.
Parsed totals: 0 PASS, 1 RED, 0 PREREQUISITE-RED, 0 HARNESS_ERROR,
0 BUDGET. Elapsed time is 145352 ms. Both cleanup flags are true.
The unchanged isolated case receives its positive-control delta, removes the
user, then fails `assistant model request continued after removal` (`1 !== 0`).
Its subscription closes and no personal messages remain.

Coordinator pane `w76:p2Y` classifies that isolated RED as a product defect
on 2026-10-27. It belongs to the implementer's fix round. The coordinator also
authorizes a separate gate fix: scope readiness to W3's own stream, then rerun
the full suite. Every removal assertion and deadline stays unchanged.

The local fixture decodes BidiAppend input with the installed protobuf reader.
The pinned Cursor SDK 1.0.35 transport uses the same `x-request-id` for
RunSSE and BidiAppend. Field 1 contains hex input; field 4 contains binary input.
These bindings come from the installed SDK's `bidi_pb` and transport code.
A random marker in W3's own question identifies that input. Only its matching
response receives the positive-control delta and post-removal probe.
The receipt records its request id and whether that exact response stays pending.

Every additional changed line has this reason:

| File and lines after this change | Reason |
| --- | --- |
| `model-stub.ts:2-4` | Use HTTP request types, boundary assertions and the installed protobuf reader. |
| `model-stub.ts:6-17` | Decode the two input encodings defined by the pinned SDK; skip unrelated protobuf fields. |
| `model-stub.ts:22-24` | Track input and active responses by transport request id; retain fixture errors. |
| `model-stub.ts:26-31` | Read request bodies asynchronously; report decoder failures as fixture errors. |
| `model-stub.ts:34-40` | Collect BidiAppend input under its transport request id before answering it. |
| `model-stub.ts:55` | Require a request id on the provider stream. |
| `model-stub.ts:59-60` | Bind that id to its response and remove the binding on close. |
| `model-stub.ts:65` | Close the extracted asynchronous request handler. |
| `model-stub.ts:67-73` | Find only the active response whose input contains W3's random marker. |
| `model-stub.ts:74,78` | Send a probe to the selected response; remove the old broadcast behavior. |
| `fence.ts:203-204` | Give W3 a unique question marker through the existing run API. |
| `fence.ts:220-222` | Wait for the matching provider response, then send its positive-control delta. |
| `fence.ts:227-228` | Record and require W3's own active response before removal. |
| `fence.ts:230` | Probe only that response after removal. |
| `fence.ts:233` | Record whether W3's exact response remains pending beside the unchanged aggregate count. |

The user-removal type check passes again after this fixture change (exit 0).

### Final full maintenance invocation

`npm run gate:user-removal` exits 1. Receipt:
`artifacts/1793110340693-82257/results.json`, SHA256
`24c9f2e34d9198fc1c0745966c2bb21d0c987dd8bbb2d47161213d6dfa2eb77f`.
Parsed totals: 78 PASS, 1 RED, 0 PREREQUISITE-RED, 0 HARNESS_ERROR,
0 BUDGET of 79. Source is `555e3f83600fcf06ea2c08eb11552dfbc9997069`
plus the gate edits. Elapsed time is 274106 ms. Both cleanup flags are true.

W1 and W2 pass. W3 now reaches the same product RED as the isolated run:
`assistant model request continued after removal` (`3 !== 0`). Its before
receipt records its own provider request id and a delivered delta. Its after
receipt records `ownProviderRequestPending: true`, a closed subscription,
no stored messages and no late content event. The RED therefore includes
W3's own provider request, not only earlier streams. The coordinator assigns
the provider cancellation defect to the implementer's fix round.

Uptime before the first full run records load 81.43/63.88/58.81. Before the
unchanged isolated rerun it records 78.04/59.36/57.70. Before the final full
run it records 33.04/37.93/46.92; after it, 76.04/50.68/49.66. No timeout is
reported as a product failure. No assertion or timeout is loosened.

The first full receipt SHA256 is
`75e95c5d0c9eb00bc19ad584caabd040d381e67966e42c79bf0880d3636b4911`.
It takes 360295 ms. The generated reports stay in their receipt folders;
the committed historical `report.md` stays unchanged. No regression mode,
full unit suite or product repair is claimed.

### Maintenance cleanup

Fresh readback in `artifacts/1793110340693-82257/maintenance-cleanup.json` confirms that
all seven maintenance Compose projects have no containers, volumes or networks.
All 16 fixture ports bind and release. `data/`, `web/dist` and `node_modules`
are absent. The two temporary historical-report copies are removed.
The historical committed run reports stay unchanged; all requested receipts stay.

Only `e2e/` changes in this task. No product code, release, AWS resource,
deployment or port-forward changes. Nothing is pushed. No worktree is
created. The coordinator's `feat/assistant-bedrock` worktree and unmerged branch
stay with the run evidence. Model: GPT-6.1 Sol, high effort; no delegation.
