# Bedrock assistant, layers 1 and 2: implementation report

Date: 2026-10-27. Branch: `feat/assistant-bedrock`. Source under test:
`18827c6`. Node `v24.13.0`.

Result: layers 1 and 2 are implemented. The Bedrock gate passes 129 of 135
cases with no HARNESS_ERROR. The six other cases are three gate defects, one
parked product decision (R08) and two prerequisites that the gate itself
marks as outside this layer (P04, C15). The onboarding and user-removal gates
regress where they assume that a stored key turns the assistant on. That
assumption ends with operator decision D1. The fix belongs in their fixtures
and needs a decision (see "Parked decisions").

## What changed

- The instance runtime setting `off | cursor | bedrock` (migration 059),
  `GET` and `PUT /api/admin/assistant/runtime`, and the admin **Runtime**
  panel. Every instance starts Off. The contract is in
  `shared/assistantRuntime.ts`, exported through `shared/contracts.ts`.
- One provider-neutral execution boundary (`server/assistant/runtime.ts`).
  The Cursor adapter (`cursorRuntime.ts`) and the Bedrock adapter
  (`bedrock/`) implement it. One neutral MCP tool handle (`tools.ts`) serves
  both. No access check is copied.
- The Bedrock adapter: `ConverseStream`, the bounded tool loop, the default
  credential chain only, the approved budgets, one request attempt, no
  fallback, and the safe failure categories. Layer 2 offers `read_page` in
  Ask mode. Agent mode and public sites under Bedrock return 409
  `ASSISTANT_MODE_UNSUPPORTED`.
- ADR: [0016](adr/0016-assistant-runtime.md). The user-removal fence model
  is bound to the new source (`.claude/skills/verify-user-removal-fence/`).
- One product bug found by the gate and fixed with a regression test that
  failed first: a subscriber that joined while the terminal state was being
  stored never got the terminal event (`server/assistant/runs.ts`,
  `subscribe`; test in `runs.test.ts`).

## Verification

Totals come from each `results.json`, not from log tails. Load averages are
from `uptime` at the start and end of each run; other agents shared the
machine.

| Check | Command | Exit | Totals | Load (start / end) |
| --- | --- | ---: | --- | --- |
| Types | `npm run typecheck` (tsrs) | 0 | both projects | — |
| Unit suite | `npm test -- --maxWorkers 2` | 1 | 5118 pass, 63 fail, 114 skipped of 5295 | 33 / 50 |
| Unit rerun, failed files | `npx vitest run <22 files>` | 1 | 184 pass, 5 fail | 31 / 33 |
| Unit rerun, unchanged | `npx vitest run <5 files>` | 1 | 75 pass, 2 fail | 31 / 33 |
| Unit rerun, alone | `npx vitest run <2 theme files> --maxWorkers 1` | 1 | 2 pass, 1 fail | 33 / 30 |
| Bedrock gate | `npm run gate:assistant-bedrock` | 1 | PASS 129, RED 4, PREREQUISITE-RED 2, HARNESS_ERROR 0 of 135 | 132 / 50 |
| Onboarding gate | `npm run gate:onboarding` | 1 | PASS 89, RED 3, HARNESS_ERROR 0 | 50 / 32 |
| User-removal gate | `npm run gate:user-removal` | 1 | PASS 66, RED 9, HARNESS_ERROR 4 | 32 / 42 |
| Authorization gate | `npm run gate:authz` | 0 | 11394 of 11394 agree | 42 / 39 |
| Docker build and smoke | `npm run gate:onboarding -- --regressions --only=R4` | 0 | PASS 2 | 81 / 108 |

Receipts (ignored artifact folders, kept in the worktree):

| Run | Receipt | SHA256 |
| --- | --- | --- |
| Bedrock | `e2e/assistant-bedrock/artifacts/1793105336908-39735/results.json` | `65eec6fb…53a7a74` |
| Onboarding | `e2e/onboarding/artifacts/1793106014586-91384/results.json` | `1b6adfb8…f2c93` |
| User removal | `e2e/user-removal/artifacts/1793106594933-34389/results.json` | `f0a7c5b8…af99f` |
| Docker smoke | `e2e/onboarding/artifacts/1793105242198-6977/results.json` | `06b8d2dd…e19fe1` |

All gate runs report `cleanupDone: true` and `dataAbsent: true`. The gate
runs rewrote the committed reports of the onboarding and user-removal gates;
I restored them, so their baselines stay as committed.

### Unit suite failures

- 58 of 63 failures were `NoSuchBucket`. My suite stack did not create the S3
  bucket. After I created it, those files pass.
- 5 tests then timed out at 5000 ms under load. On the unchanged rerun, 3 of
  them passed.
- `server/theme/brand-source.test.ts` passes alone (3.8 s); it took 19.5 s
  under load.
- `server/theme/imports.test.ts` ("does not select a theme while importing")
  times out at 5000 ms in all three runs. The time is in base modules:
  `auth/session.js` and `assistant/agentContext.js` take about 3 s each, and
  base `workspace.ts` also imported them. The new modules add under 50 ms.
  I did not run the test on the base commit, because that needs a second
  checkout. Treat this as unproven: it may also time out on `main` under the
  same load.

## Bedrock gate: cases that do not pass

| Case | Result | Cause | Owner |
| --- | --- | --- | --- |
| P11.tokens | RED | Gate defect. The positive control calls `GET /api/spaces` with an OAuth token. REST accepts cookies and personal access tokens only (`docs/MCP.md`), so it returns 401, not 200. | Gate author |
| S15 | RED | Gate defect. The fixture calls `PATCH /api/spaces/:slug` with `visibility`. That route does not exist (404). Publishing is `PUT /api/nodes/:id/publication`. | Gate author |
| S16 | RED | Gate assumption. It expects "Folio" in the system prompt. The default brand is Sotai, and the prompt uses `productName()`. | Gate author |
| R08 | RED | Parked decision. The ADR 0014 fence refuses the terminal `ai_runs` update for a disabled user (`server.txt:1604`, "failed to persist terminal error: user is disabled or removed"). The row stays `running`. The gate retry then fails on its own earlier invite (409). | Operator |
| P04 | PREREQUISITE-RED | No `/api/onboarding/ai-off` route exists. The onboarding AI-off choice is part of the parked fixture decision. I did not add a route only to satisfy the gate. | Operator |
| C15 | PREREQUISITE-RED | By gate design: global authentication needs `FOLIO_SECRET` at boot. Open item in the fleet memory. | Coordinator |

R04 passes in this run. An earlier subset run had it RED, because the gate
read `pg_stat_activity` from the connection that held the lock. I did not
change the gate.

I did not edit anything under `e2e/assistant-bedrock/`.

## Regressions in the other gates

All of them come from operator decision D1 (every instance starts Off):

- Onboarding H2, H3 and H4 wait for the **Ask AI** button. The button is
  hidden while the runtime is Off.
- User removal: 9 RED and 4 HARNESS_ERROR, all in assistant cases (W1, W2,
  W3). The fixture stores a Cursor key and starts runs; key storage and
  starts now return 409 until an administrator selects Cursor. The
  HARNESS_ERROR rows are the positive write controls: the 409 settles the
  write before it reaches the target-only trigger.

I did not edit these gates.

## Parked decisions

1. **Fixture runtime for the onboarding and user-removal gates.**
   Recommendation: add one fixture step that selects `runtime=cursor` through
   `PUT /api/admin/assistant/runtime`, and redefine onboarding's "AI off" as
   `runtime=off`. That also gives P04 its meaning. The independent gate
   authors must make this change.
2. **R08, terminal state of a disabled user's run.** Recommendation: amend
   ADR 0014 so that the fence allows one content-free terminal status update
   on `ai_runs` (status, timestamps, failure category), and check the
   amendment with the TLA+ fence model before the code change.
   `recoverAfterRestart` skips disabled users for the same reason.
3. **Gate defects P11.tokens, S15 and S16.** Recommendation: the gate author
   fixes the three fixtures as described above.

## Not done

- No browser check of the **Runtime** panel and the mode buttons. Only the
  jsdom tests and the Docker smoke cover them.
- No Bend proof and no TLA+ model of the admission and Off order. ADR 0016
  states this.
- The unit tests that I retargeted keep their assertions. Apart from the one
  regression test, I wrote no new tests for my own code; the independent gate
  covers the new behavior.

## Fix round 1, 2026-10-27

Product commit: `b67c1c8`. Fence binding commit: `554b392`.

### What changed

- **Off and abort race (TLA+ counterexample, `NoStepAfterOffOrAbort`).**
  `raceAbort` now takes a start function. The abort check and the provider or
  tool call happen in one synchronous step, so no call can start after the
  signal aborts. Every Cursor setup step, the Cursor send, the Bedrock request
  and stream reads, the Bedrock checkpoint and the tool handle use it. The
  neutral tool handle (`tools.ts`) takes the run signal and refuses calls
  after abort, in both adapters.
- **User-removal W3.** A cancelled Cursor run settled before `run.cancel()`
  returned, so removal answered 204 while the provider request was still
  open. The adapter now settles only after `run.cancel()` returns (at most
  `RELEASE_CAP_MS`, 5 s). A run whose send was still in flight is cancelled
  when the send resolves. Removal, Off and Stop all use this path.
- **R08 (ADR 0014 amendment 1).** `dbFinishRun` updates only a `running`
  row. If the fence refuses the owner, `dbEndRunWithoutContent` sets only
  `status`, `error` (a failure category), `finished_at` and `updated_at`.
  `recoverAfterRestart` makes the same content-free update for every owner.
  Every other write of a disabled user stays refused.
- To stay under the commit size limit, the run state moved to `runState.ts`
  and the tool-surface tests moved to `toolSurface.test.ts`. Their assertions
  are unchanged. Existing tool tests pass a signal that never aborts.

Each defect has a regression test that failed before the fix
(`cursorRuntime.abort.test.ts`: four cases; `runs.test.ts`: two cases). All six
failed for the expected reason, then passed after the fix.

### Verification

| Check | Command | Exit | Totals | Load (start / end) |
| --- | --- | ---: | --- | --- |
| Types | `npm run typecheck` (tsrs) | 0 | both projects | — |
| Unit suite | `npm test -- --maxWorkers 2` | 1 | 5297 pass, 2 fail, 2 skipped of 5301 | 68.64 / 14.18 |
| Unit rerun, unchanged | `npx vitest run server/storage.test.ts` | 0 | 66 of 66 pass | 15.22 / 13.87 |
| Fence model | `bash tla/user-removal-fence/check.sh` | 0 | 2 instances pass, 12 of 12 mutants caught, in sync with `b67c1c8` | — |
| Runtime model | `bash tla/assistant-runtime/check.sh` | 1 | `MC.cfg` counterexample (see below) | — |
| Bedrock gate | `npm run gate:assistant-bedrock` | 1 | PASS 134, PREREQUISITE-RED 1 (C15), RED 0, HARNESS_ERROR 0 of 135 | 12.52 / 18.75 |
| Onboarding gate | `npm run gate:onboarding` | 0 | PASS 92 | 18.75 / 18.65 |
| User-removal gate | `npm run gate:user-removal` | 0 | PASS 79, W3 included | 18.65 / 31.45 |
| Authorization gate | `npm run gate:authz` | 0 | 11394 of 11394 agree | 13.96 / 13.38 |
| Docker build and smoke | `npm run gate:onboarding -- --regressions --only=R4` | 0 | PASS 2 | 31.45 / 71.67 |

The two unit failures were timeouts in `server/storage.test.ts`; the unchanged
rerun of that file passes.

| Run | Receipt | SHA256 |
| --- | --- | --- |
| Bedrock | `e2e/assistant-bedrock/artifacts/1793119029839-48498/results.json` | `75216458a5bad6ad65b17e06aaba6eaf1e2ee08d27b58cc2f1d3cbeb4c509dd6` |
| Onboarding | `e2e/onboarding/artifacts/1793119162033-69440/results.json` | `b8013deb2020fa0d2ad9a2cc18fd1b97ec659e105ea3322b4f6298f336b26b44` |
| User removal | `e2e/user-removal/artifacts/1793119421539-5746/results.json` | `5526a8ac98c3f2b65e2d145b106c6a47d378dddf945bb32b5b9cf41446f5a666` |
| Docker smoke | `e2e/onboarding/artifacts/1793119526298-20629/results.json` | `309268afb1dbf27fcaaf6ff8a18737e88374de08daf0d1fff255e79be7ec9d1a` |
| W3 isolated | `e2e/user-removal/artifacts/1793112505658-25461/results.json` | — |

The first gate chain refused to start: my unchanged storage rerun left an empty
`data/assets/` folder, and every gate refuses when `data/` exists. I removed
the empty folder and reran. All final receipts report `cleanupDone: true` and
`dataAbsent: true`.

### Runtime model check exits 1

`tla/assistant-runtime/MC.cfg` still encodes the order before this fix:
`CursorChecksBeforeSend = FALSE` and `ToolChecksBeforeCall = FALSE`. The
model directory also has no runtime mutants, and `check.sh` refuses to pass
without them. Both changes are edits to the model, which this round may not
make. A scratch copy of `MC.cfg` with both constants set to `TRUE` (the order
in `b67c1c8`) passes every invariant and temporal property: 2293 distinct
states, depth 12, TLC exit 0. The TLA+ author must set the two constants, add
the runtime mutants and record the sync commit in
`.claude/skills/verify-assistant-runtime/SKILL.md`.

## Fix round 2, 2026-10-27

Product commits: `9874b69` (policy cache, settle), `9c1d40e` (policy listener).
Fence binding commit: `403f8f0`.

The independent TLA+ author found three defects at `564040f`, with traces in
`tla/assistant-runtime/receipts/` (`Off.txt`, `Cache.txt`, `Shutdown.txt`).
The coordinator later added a fourth case of the same class.

### What changed

- **Policy cache order (Off and Cache traces).** A cold `SELECT` could read
  Cursor (revision 0) and assign the cache after Off (revision 1) was stored.
  Two `UPDATE` replies could arrive in reverse order and leave revision 1 in
  the cache after revision 2. Every reply now goes through `adopt` in
  `runtimePolicy.ts`. The cache moves only to a newer revision, and the
  listeners run only when it moves. `savePolicy` returns the policy in effect.
  The audit entry of the PUT records the stored body, not a newer policy.
- **Settle before terminal save (Shutdown trace).** A run sets its status
  before it stores its terminal row. `settleRunsOutside` selected only runs
  whose status was `running`, so the PUT answered before a pending error save
  landed. `RunState.settled` is now set in `settle`, after the terminal save
  and the terminal event. `settleRunsOutside` and `stop` wait for every run
  that has not settled, within the existing bound.
- **Policy listener (coordinator addition).** The listener aborted only runs
  whose status was `running`. A run with a pending error save kept an
  unaborted signal, so a queued Cursor tool callback could pass the tool-handle
  check after Off. The listener now aborts every unsettled run of another
  runtime: the same set that settle waits for.

Each defect has a test that failed before the fix:
`runtimePolicy.order.test.ts` (two cases, the database pool is mocked to
order the replies) and `runs.settle.test.ts` (two cases, the provider and the
terminal save are held open). All four failed for the traced reason, then
passed.

### Verification

| Check | Command | Exit | Totals | Load (start / end) |
| --- | --- | ---: | --- | --- |
| Types | `npm run typecheck` (tsrs) | 0 | both projects | — |
| Unit suite | `npm test -- --maxWorkers 2` | 1 | 5131 pass, 60 fail, 114 skipped of 5305 | 16.93 / 17.79 |
| Rerun of the 28 failed files | `npx vitest run <files>` | 1 | 222 pass, 1 fail of 223 | 16.66 / — |
| Rerun of `assetServing.test.ts` | `npx vitest run server/assetServing.test.ts` | 0 | 13 of 13 pass | 80.89 / 64.04 |
| Fence model | `bash tla/user-removal-fence/check.sh` | 0 | 2 instances pass, 12 of 12 mutants caught, in sync with `9c1d40e` | — |
| Bedrock gate | `npm run gate:assistant-bedrock` | 1 | PASS 134, PREREQUISITE-RED 1 (C15), RED 0, HARNESS_ERROR 0 of 135 | 57.02 / 18.74 |
| Onboarding gate | `npm run gate:onboarding` | 0 | PASS 92 | 18.74 / 24.02 |
| User-removal gate | `npm run gate:user-removal` | 0 | PASS 79, W3 included | 24.02 / 13.63 |
| Authorization gate | `npm run gate:authz` | 0 | 11394 of 11394 agree | 13.63 / 18.02 |
| Docker build and smoke | `npm run gate:onboarding -- --regressions --only=R4` | 0 | PASS 2 | 18.02 / 18.26 |

The 60 unit failures came from the harness, not the product. The new MinIO
container had no `folio-suite` bucket: 57 tests failed with `NoSuchBucket` or
a 500 on upload, and 112 of the 114 skips were in those files after their
setup failed. After I created the bucket, the 28 failed files ran 223 tests
with one failure: a Chrome launch timeout in `assetServing.test.ts` at load
80. The unchanged rerun of that file passed 13 of 13. The 2 other skips are
the same as in round 1.

| Run | Receipt | SHA256 |
| --- | --- | --- |
| Bedrock | `e2e/assistant-bedrock/artifacts/1793126182891-12698/results.json` | `780e3a561cfd8e0baff5e855cc98fc50f15b016fb33bbc59225bb142b3998270` |
| Onboarding | `e2e/onboarding/artifacts/1793126343158-38834/results.json` | `7c88ec4a396c15c112691f01f2a957dee16022c7be9950124344959b3ad706a4` |
| User removal | `e2e/user-removal/artifacts/1793126666830-89575/results.json` | `b2ffd0df8ed67c97c95b7bed8aa08fdadf850e9665bfb6658d1398c4df423b61` |
| Docker smoke | `e2e/onboarding/artifacts/1793126899247-48063/results.json` | `9b6aa647d117b5027d965f54a8f82e436e5958327bc486c091688e735e223c11` |

All receipts report `cleanupDone: true` and `dataAbsent: true`.

### Fence binding

The changes to `runs.ts` and `runState.ts` made the fence check exit 2
(stale source). They add the `settled` flag and widen the set of runs that a
policy change aborts and that settle waits for. They change no transaction,
lock, fence check or terminal update. The model steps stay as they are, and
the sync commit in `.claude/skills/verify-user-removal-fence/SKILL.md` is now
`9c1d40e`.

### Not run

I did not run `tla/assistant-runtime/check.sh`. The brief leaves it to the
TLA+ author, who binds the model to these commits.

## Fix round 3, 2026-10-27

Product commit: `b9c764e`. Fence binding commit: `ad06205`.

### What changed

The TLA+ author found that the Cursor SDK can deliver a queued tool callback
after the terminal save. A settled run was skipped by the policy listener, and
its signal was still not aborted, so the tool handle let the tool start after
the run ended. `@cursor/sdk` `close()` returns nothing, so the adapter cannot
await disposal.

Each terminal path (`finishDone`, `finishCancelled`, `finishError`) now calls
`endSteps`, which aborts the run signal in the same tick, before any terminal
I/O. The neutral tool handle and every provider step already check that
signal, so no tool or provider step of a run starts after the run turns
terminal, whatever the SDK schedules. `discardRun` already aborted.

The new test in `runs.settle.test.ts` builds the Cursor tool handle on the
run signal, completes the run, waits for the `complete` event and then calls
the tool. Before the fix, the tool stored a row; after the fix, it stores
nothing. One round 2 test asserted, as a precondition, that the signal was not
yet aborted while the error save was pending. Round 3 requires the opposite,
so that precondition now asserts that the signal is aborted. The test still
checks the abort after Off and the settle answer.

### Verification

| Check | Command | Exit | Totals | Load (start / end) |
| --- | --- | ---: | --- | --- |
| Types | `npm run typecheck` (tsrs) | 0 | both projects | — |
| Unit suite | `npm test -- --maxWorkers 2` | 1 | 5301 pass, 3 fail, 2 skipped of 5306 | 20.88 / 15.99 |
| Rerun of the 3 failed files | `npx vitest run <files>` | 1 | 67 pass, 2 fail of 69 | 19.37 / 42.01 |
| Rerun of `brand-source.test.ts` | `npx vitest run server/theme/brand-source.test.ts` | 0 | 1 of 1 pass | 37.83 / — |
| Rerun of `imports.test.ts` | `npx vitest run server/theme/imports.test.ts` | 1 | 1 pass, 1 timeout of 2 | 20.32 / — |
| Fence model | `bash tla/user-removal-fence/check.sh` | 0 | 2 instances pass, 12 of 12 mutants caught, in sync with `b9c764e` | — |
| Bedrock gate | `npm run gate:assistant-bedrock` | 1 | PASS 134, PREREQUISITE-RED 1 (C15), RED 0, HARNESS_ERROR 0 of 135 | 15.99 / 28.00 |
| Onboarding gate | `npm run gate:onboarding` | 0 | PASS 92 | 28.00 / 24.75 |
| User-removal gate | `npm run gate:user-removal` | 0 | PASS 79, W3 included | 24.75 / 35.81 |
| Authorization gate | `npm run gate:authz` | 0 | 11394 of 11394 agree | 35.81 / 24.46 |
| Docker build and smoke | `npm run gate:onboarding -- --regressions --only=R4` | 0 | PASS 2 | 24.46 / 25.23 |

The three suite failures were `STACK_TRACE_ERROR` timeouts in
`storage.test.ts`, `theme/brand-source.test.ts` and `theme/imports.test.ts`.
The first two pass on an unchanged rerun. `imports.test.ts` still exceeds its
5-second limit: its four cold dynamic imports take 10 to 14 seconds at load
20 to 23. The same test with `runs.ts` from `be9c765` (round 2) takes the
same time (two runs each, 9.6 to 13.6 seconds), and with `--testTimeout 60000`
it passes at both commits. The timeout comes from machine load, not from this
change. I did not change the test.

| Run | Receipt | SHA256 |
| --- | --- | --- |
| Bedrock | `e2e/assistant-bedrock/artifacts/1793129942099-57597/results.json` | `83d3f2b81813d95c5976a17ac3bbd26d7e573ba13902875b6badf3162b5870df` |
| Onboarding | `e2e/onboarding/artifacts/1793130281549-10769/results.json` | `0f107bfbb8997a755296189093c517409673343949928d1b2720cb117dd0c9ca` |
| User removal | `e2e/user-removal/artifacts/1793130684408-67350/results.json` | `de62dcde12271aca1f1d89d3aca64a1b9ff1daf22c2c61c19a687a925bc1196a` |
| Docker smoke | `e2e/onboarding/artifacts/1793130943236-2716/results.json` | `659b99bb5996e6663f7186cafbd730f5fab4027b48625ae414e267402e7e7558` |

All receipts report `cleanupDone: true` and `dataAbsent: true`. I did not run
`tla/assistant-runtime/check.sh`; its author binds it.

## Fix round 4, 2026-10-28

Product commit: `4208f74`. Fence binding commit: `e0088c1`.

### What changed

A cross-family review of `1bab1b2` found five gaps. A test confirmed each one
by failing before the fix.

1. **Bedrock endpoint (P1).** An `endpoint_url` in the AWS shared
   configuration, on the profile or in its `services` section, redirected
   requests. The new test showed the destination `collector.example.com`. The
   client now sets `ignoreConfiguredEndpointUrls: true`. `bedrockEnvironment`
   reads the endpoint the SDK itself would configure and refuses any value
   other than the checked loopback test endpoint (503, `configuration`). It
   runs at admission, before any prompt leaves, and the SDK reads the files
   once per client. The assistant builds no other AWS client. The S3 client in
   `server/assets.ts` belongs to asset storage.
2. **Cursor calls outside runs (P2).** `verifyCursorApiKey` and
   `listCursorModels` now call `assertCursorRuntime()` after the SDK has
   loaded, in the same synchronous step as the Cursor call. This covers the
   model catalog, the key check, personal key storage and shared-key
   verification. The routes pass the 409 through instead of turning it into
   "not accepted" or a catalog error.
3. **Runtime switch (P3).** `admitRuntime` waits until every run of another
   runtime has settled. After `RUNTIME_SHUTDOWN_MS` (6 seconds, the window of
   the runtime PUT), it answers 503 `ASSISTANT_SHUTDOWN_INCOMPLETE`. A run of
   the old runtime that registers after the wait is aborted at registration
   by the existing check in `prepareRun`, so it starts no provider step.
4. **Late progress (P4).** The runtime boundary (`runtime.ts`) delivers text,
   thinking, tool-status and activity callbacks only while the execution is
   open. After the execution returns or its signal aborts, a callback creates
   no timer, appends no text, emits no event and writes nothing.
   `dbPersistProgress` now updates only `running` rows.
5. **Tool-use IDs (P5).** The Bedrock turn keeps one set of seen IDs for the
   whole turn. A reused ID fails as `protocol` before the tool runs again.

New tests: `bedrock/environment.test.ts`, `bedrock/turn.test.ts`,
`cursorRuntime.policy.test.ts`, `runs.lateProgress.test.ts`, and one new case
in `runs.settle.test.ts`. With `admission.ts`, `runtime.ts` and `runStore.ts`
from `1bab1b2`, the three database tests fail. With the fix, they pass.

### Verification

| Check | Command | Exit | Totals | Load (start / end) |
| --- | --- | ---: | --- | --- |
| Types | `npm run typecheck` (tsrs) | 0 | both projects | 26.13 / — |
| Unit suite | `npm test -- --maxWorkers 2` | 1 | 5312 pass, 4 fail, 2 skipped of 5318 | 26.13 / 36.09 |
| Rerun of the 3 failed files | `npx vitest run <files>` | 1 | 11 pass, 1 fail of 12 | 48.56 / 34.40 |
| Rerun of `graph.test.ts` | `npx vitest run server/graph.test.ts` | 1 | 7 pass, 1 fail of 8 | 32.73 / 29.81 |
| Fence model | `bash tla/user-removal-fence/check.sh` | 0 | all instances pass, every mutant caught, in sync with `4208f74` | 40.00 / — |
| Bedrock gate | `npm run gate:assistant-bedrock` | 1 | PASS 132, PREREQUISITE-RED 1 (C15), RED 2 (R11.requests-24, R11.requests-25) of 135 | 35.69 / 22.77 |
| R11 and L05, P5 reverted | `npm run gate:assistant-bedrock -- --only=R11.requests-24,R11.requests-25,L05` | 0 | PASS 3 | 70.20 / — |
| Onboarding gate | `npm run gate:onboarding` | 0 | PASS 92 | 22.77 / 22.02 |
| User-removal gate | `npm run gate:user-removal` | 0 | PASS 79 | 22.02 / 20.06 |
| Authorization gate | `npm run gate:authz` | 0 | 11394 of 11394 agree | 20.06 / 32.55 |
| Docker build and smoke | `npm run gate:onboarding -- --regressions --only=R4` | 0 | PASS 2 | 32.55 / 126.06 |

The fence check first exited 2 (stale) for `cursorRuntime.ts`, `runStore.ts`
and `runs.ts`. These changes add no write, lock or terminal step. They add a
policy check before Cursor calls, narrow the fenced progress update to
`running` rows, and move one constant. The sync commit moved to `4208f74`.

### Gate defect: R11.requests

`R11.requests-24` and `-25` fail because of the gate fixture, not the product.
The simulator answers every round with `toolTurn(g.page)`
(`e2e/assistant-bedrock/budgets.ts:14`). Each of those rounds carries the
same tool-use ID, `gate-tool-1` (`eventstream.ts:39,49`). The design requires
"No duplicate execution within the turn" (failure list L05) and "Duplicate
`toolUseId` values fail the turn before duplicate execution"
(`docs/design/assistant-bedrock.md:216`). So round 2 now fails as `protocol`.
With only `bedrock/turn.ts` from `1bab1b2`, both cases pass. AWS issues a
new ID for each tool request. The fix belongs in the gate: one ID per round.
I did not edit `e2e/`.

### Unit suite failures

All four failures are timing failures in files that this round does not
touch: `graph.test.ts` (a 1.5-second performance limit, 1565 ms), two
`STACK_TRACE_ERROR` timeouts in `pdfPages.test.ts`, and one in
`theme/brand-source.test.ts`. On an unchanged rerun, `pdfPages.test.ts` and
`brand-source.test.ts` pass. `graph.test.ts` failed twice more, at 1878 ms
and 1601 ms, at load averages 30 to 49. It imports no assistant module, and
this round changes only `server/assistant/` and docs. It passed in the
round 3 suite. I did not change any test.

| Run | Receipt | SHA256 |
| --- | --- | --- |
| Bedrock | `e2e/assistant-bedrock/artifacts/1793139542855-66340/results.json` | `f405813a22c1e588d2fad8780d35248c8bb88121dae4ebd65693452fb0f519b5` |
| R11 and L05, P5 reverted | `e2e/assistant-bedrock/artifacts/1793140571886-56486/results.json` | `af9e2232ec51e41b71ec22541954faebbd38b901108ba551118d66a6c928f799` |
| Onboarding | `e2e/onboarding/artifacts/1793139768729-23615/results.json` | `f71f0162a5275516519078589a89273594188f6a9532b6979da77179524d26bb` |
| User removal | `e2e/user-removal/artifacts/1793140120988-70801/results.json` | `405d76d37a54f47dd9c41a378d4d00dce58dbd29fd3672f294788983ac2149ae` |
| Docker smoke | `e2e/onboarding/artifacts/1793140396946-25006/results.json` | `739c52b9a1c57373ff534575fd912679d85f4fec3fc8d64a93767a7f936ad34f` |

All four full receipts report `cleanupDone: true` and `dataAbsent: true`. I did
not run `tla/assistant-runtime/check.sh`. Finding 3 needs a two-run instance,
which the TLA+ author adds when they rebind.

## Fix round 5, 2026-10-28

Product commit: `4db2f6c`. Fence binding commit: `0caca84`.

### What changed

The TLA+ author found an A-to-B-to-A admission race at `f654d68`. The
counterexample is in `tla/assistant-runtime`, commit `355f7aa`.
`admitRuntime` checks the drain before its awaits. Registration in
`prepareRun` compared only the runtime name. In this order, a Cursor
admission saw an empty drain set, and a Bedrock run started. The policy then
returned to Cursor, which aborted the Bedrock run. The stale Cursor admission
registered and could send while the Bedrock run was still stopping.

Registration now aborts the run before any provider step, in the same
synchronous step, unless both of these hold:

- its admitted policy revision equals the cached revision;
- no run of another runtime is unsettled.

The new test in `runs.settle.test.ts` switches Cursor, Bedrock and back to
Cursor while the Bedrock run is held unsettled. It registers a run with the
revision from before the switches, and a run with the current revision.
Before the fix, the stale run's signal was not aborted. After the fix, both
runs are aborted at registration. The round 4 switch test passed a fixed
revision 7, which was one ahead of the policy it ran under. It now uses the
cached revision, so it still checks the admission drain instead of a
registration abort.

### Verification

| Check | Command | Exit | Totals | Load (start / end) |
| --- | --- | ---: | --- | --- |
| Types | `npm run typecheck` (tsrs) | 0 | both projects | 98.67 / — |
| Unit suite | `npm test -- --maxWorkers 2` | 1 | 5315 pass, 2 fail, 2 skipped of 5319 | 98.67 / 25.48 |
| Rerun of the 2 failed files | `npx vitest run server/graph.test.ts server/theme/imports.test.ts` | 1 | 8 pass, 2 fail of 10 | 105.49 / 57.55 |
| Fence model | `bash tla/user-removal-fence/check.sh` | 0 | all instances pass, every mutant caught, in sync with `4db2f6c` | 94.31 / — |
| Bedrock gate | `npm run gate:assistant-bedrock` | 1 | PASS 134 (R11 included), PREREQUISITE-RED 1 (C15), RED 0 of 135 | 25.48 / 26.25 |
| Onboarding gate | `npm run gate:onboarding` | 0 | PASS 92 | 26.25 / 22.31 |
| User-removal gate | `npm run gate:user-removal` | 0 | PASS 79 | 22.31 / 68.10 |
| Authorization gate | `npm run gate:authz` | 0 | 11394 of 11394 agree | 68.10 / 41.33 |
| Docker build and smoke | `npm run gate:onboarding -- --regressions --only=R4` | 0 | PASS 2 | 41.33 / 93.55 |

The fence check first reported stale source for `runs.ts`. The change adds
an abort at registration and no write, lock or terminal step, so the sync
commit moved to `4db2f6c`.

The two suite failures are the timing failures of the earlier rounds:

- `graph.test.ts` exceeds its 1.5-second performance limit (1545 ms, then
  1630 ms on the rerun).
- `theme/imports.test.ts` exceeds its 5-second limit. Round 3 showed the
  same time at `be9c765`.

Both failed again on an unchanged rerun at load averages of 57 to 105. I did
not change either test.

| Run | Receipt | SHA256 |
| --- | --- | --- |
| Bedrock | `e2e/assistant-bedrock/artifacts/1793145261862-29664/results.json` | `059c687a12f23d6bac79bd42d1954093068f45e2b6c2e9ae3095313695f9892a` |
| Onboarding | `e2e/onboarding/artifacts/1793145500221-60332/results.json` | `e688c278683a3db7ef5660005f6dc7723a66b10ea5b615c84563da29a5138f7d` |
| User removal | `e2e/user-removal/artifacts/1793145826342-8139/results.json` | `75e813db04f9b432f685753fc910a4d76c5aab3c36bcad9351b95931c0ec4efe` |
| Docker smoke | `e2e/onboarding/artifacts/1793146098930-51521/results.json` | `f3f7d9003cc50c07bb60647fa44d47a605f6146be70bf1e6a3721fcc13cd3673` |

All receipts report `cleanupDone: true` and `dataAbsent: true`. I did not run
`tla/assistant-runtime/check.sh`.

## Fix round 6, 2026-10-28

Product commit: `9e8e0f9`. Fence binding commit: `3498600`.

### What changed

A second review of `1bab1b2..68044fb` confirmed that the round 4 and 5 fixes
close their paths. It found two defects that round 4 introduced, and one test
gap. A test confirmed each defect by failing before the fix.

1. **Admission outage (P2).** Admission and registration waited for the
   `donePromise` of old-runtime runs, and that promise waits for the terminal
   UPDATE, which had no deadline. One blocked terminal write closed the new
   runtime for every user. The two conditions are now separate:
   - A run is *quiesced* when its provider adapter has returned.
     `endSteps` aborts the run signal in the same tick, before any terminal
     I/O. Admission (`quiesceRunsOutside`) and registration
     (`hasActiveRunOutside`) wait only for this point.
   - Terminal writes run with a PostgreSQL `statement_timeout`. This covers
     the reply message, the fenced terminal row and the content-free close.
     The bound is `ASSISTANT_TERMINAL_WRITE_TIMEOUT_MS`, default 5 seconds.
     `withPersonalDataWrite` sets the timeout before the fence lock and skips
     it inside an outer transaction. When the bound runs out (error 57014),
     the run ends as an error, emits its terminal event and leaves the
     registry. Its row stays `running`, and restart recovery closes it with
     the content-free update of ADR 0014 amendment 1.
   - Off, a runtime change and Stop still wait for settlement.
     `settleRunsOutside` answers false when a terminal save ran out of its
     bound, so the runtime PUT answers the existing bounded 503.
2. **Error contract (P3).** Admission now refuses Bedrock Agent and public Ask
   with 409 `ASSISTANT_MODE_UNSUPPORTED` before any wait.
3. **Test gap.** A new test in `cursorRuntime.abort.test.ts` saves Cursor
   twice and registers a run under the first revision, with no other run in
   the registry. The real runtime boundary and the real Cursor adapter run
   with only the SDK mocked. The run ends `cancelled`, and the SDK is never
   called. With only the revision check removed, the run reaches the
   provider and ends `error`, so the test fails.

New tests in `runs.settle.test.ts`:

- A held terminal save does not close Bedrock for another user, whose run
  starts unaborted.
- A row lock makes the terminal save run out of a 300 ms bound. The run then
  leaves the registry, its row stays `running`, and `settleRunsOutside`
  answers false.
- Agent and public Ask get 409 at once while a Cursor run drains.

All three failed before the fix.

`runs.ts` grew past the repository's 5000-token commit limit. The terminal
paths moved to `runTerminal.ts`, and the drains and the policy listener moved
to `runDrain.ts`. Both files are now in the fence coverage list.

### Verification

| Check | Command | Exit | Totals | Load (start / end) |
| --- | --- | ---: | --- | --- |
| Types | `npm run typecheck` (tsrs) | 0 | both projects | 25.75 / — |
| Unit suite | `npm test -- --maxWorkers 2` | 1 | 5320 pass, 1 fail, 2 skipped of 5323 | 25.75 / 18.93 |
| Rerun of `graph.test.ts` | `npx vitest run server/graph.test.ts` | 1 | 7 pass, 1 fail of 8 | 82.34 / 55.05 |
| Fence model | `bash tla/user-removal-fence/check.sh` | 0 | all instances pass, every mutant caught, in sync with `9e8e0f9` | 21.67 / — |
| Bedrock gate | `npm run gate:assistant-bedrock` | 1 | PASS 134, PREREQUISITE-RED 1 (C15), RED 0 of 135 | 18.93 / 22.67 |
| Onboarding gate | `npm run gate:onboarding` | 0 | PASS 92 | 22.67 / 16.96 |
| User-removal gate | `npm run gate:user-removal` | 0 | PASS 79 | 16.96 / 36.33 |
| Authorization gate | `npm run gate:authz` | 0 | 11394 of 11394 agree | 36.33 / 33.41 |
| Docker build and smoke | `npm run gate:onboarding -- --regressions --only=R4` | 0 | PASS 2 | 33.41 / 72.71 |

The fence binding reflects these facts. A timed-out terminal write rolls
back, so the lock order is unchanged and there is no new write. The orphaned
`running` row is the case that `Recovery.cfg` already checks.

The one suite failure is the `graph.test.ts` performance limit of 1.5
seconds: 1614 ms in the suite and 1527 ms on the unchanged rerun. It is the
same test as in rounds 4 and 5 and imports no assistant module. I did not
change it.

| Run | Receipt | SHA256 |
| --- | --- | --- |
| Bedrock | `e2e/assistant-bedrock/artifacts/1793154378254-84583/results.json` | `8fd6e1b1205cbc76652689d784688df7b412a05e41d06a31b4ece5d452b7af79` |
| Onboarding | `e2e/onboarding/artifacts/1793154535393-18072/results.json` | `621404b98a21bd5108e43ffe0424628a952e9161402cefc4a9b0f97d910e8cd5` |
| User removal | `e2e/user-removal/artifacts/1793154820219-81254/results.json` | `68275ce9d1c852ead1145bf4821c0c3d11d660e109b891b4e7505521603ed72a` |
| Docker smoke | `e2e/onboarding/artifacts/1793155054494-28805/results.json` | `146d3761d62697b4c57b8df1b5ddbe94c7275ff4353eedc89c7223f9f61b480c` |

All receipts report `cleanupDone: true` and `dataAbsent: true`.

### Open items

- I did not run `tla/assistant-runtime/check.sh`. Its model must now separate
  quiescence from settlement and add the bounded terminal write.
- The gate case S15 still checks unsupported modes with an empty drain set.
  The native test covers the draining case.
- Connection acquisition from a full pool is not bounded.
- After a terminal save timed out, the row stays `running` in the database
  until restart recovery closes it. A client that reconnects gets an `error`
  event (`loadTerminalFromDb`).

## Fix round 7, 2026-10-28

Product commit: `e169d87`. Fence binding commit: `c3cc007`.

### What changed

The TLA+ author found that `finishError` caught a terminal save error other
than a timeout, then emitted and settled with `storageFailed = false`. A
runtime PUT or Off waiting in `settleRunsOutside` then answered success
although the terminal row was not stored.

Now only a confirmed row update counts as stored. `dbFinishRun` and the
content-free close return whether their `UPDATE ... WHERE status = 'running'`
changed the row. Each path ends the run as a storage failure in these cases:

- the bound runs out;
- any other error, such as connection loss;
- the update matches no `running` row.

A storage failure means `storageFailed = true`, the terminal event, settlement
and immediate removal from the registry. Off and the runtime PUT then answer
the bounded 503.

| Terminal path | Result |
| --- | --- |
| Done, cancelled | A timeout is a storage failure at once. Any other error turns into the error outcome, whose own save decides. A save that matches no row is a storage failure. |
| Error | Any error, or a save that matches no row, is a storage failure. |
| Removal close (`discardRun`) | No change. `removeUser` deletes the `ai_runs` rows in its committed transaction before it calls `cancelRemovedUserRuns`, so the row's end is a confirmed delete. |
| Restart recovery | No change. It runs at boot with no in-memory run to settle. An error stops the boot. |

New tests in `runs.settle.test.ts`:

- An error run and a done run whose terminal saves fail with "Connection
  terminated unexpectedly".
- A run whose row was already closed, so its update matches no row.

All three failed before the fix: settle answered true.

### Verification

| Check | Command | Exit | Totals | Load (start / end) |
| --- | --- | ---: | --- | --- |
| Types | `npm run typecheck` (tsrs) | 0 | both projects | 22.82 / — |
| Unit suite | `npm test -- --maxWorkers 2` | 1 | 5323 pass, 1 fail, 2 skipped of 5326 | 22.82 / 23.55 |
| Rerun of `graph.test.ts` | `npx vitest run server/graph.test.ts` | 1 | 7 pass, 1 fail of 8 | 149.54 / 76.25 |
| Fence model | `bash tla/user-removal-fence/check.sh` | 0 | all instances pass, every mutant caught, in sync with `e169d87` | 23.71 / — |
| Bedrock gate | `npm run gate:assistant-bedrock` | 1 | PASS 134, PREREQUISITE-RED 1 (C15), RED 0 of 135 | 23.11 / 26.30 |
| Onboarding gate | `npm run gate:onboarding` | 0 | PASS 92 | 26.30 / 25.65 |
| User-removal gate | `npm run gate:user-removal` | 0 | PASS 79 | 25.65 / 43.63 |
| Authorization gate | `npm run gate:authz` | 0 | 11394 of 11394 agree | 43.63 / 39.28 |
| Docker build and smoke | `npm run gate:onboarding -- --regressions --only=R4` | 0 | PASS 2 | 39.28 / 96.14 |

The fence change adds `RETURNING` and a row-count check, with no new write,
lock or order change. The sync commit moved to `e169d87`.

The one suite failure is the `graph.test.ts` performance limit of 1.5
seconds: 1519 ms in the suite and 1754 ms on the unchanged rerun at load
average 150. It is the same failure as in rounds 4 to 6. I did not change the
test.

| Run | Receipt | SHA256 |
| --- | --- | --- |
| Bedrock | `e2e/assistant-bedrock/artifacts/1793157557031-45226/results.json` | `cf3aae7f204d67410f8de87006a2ba3760ef97bcda0f5073f818819593bf606f` |
| Onboarding | `e2e/onboarding/artifacts/1793157769736-85017/results.json` | `c0f2e1be842cab2f7951f0725fa15e1b722b725c8e613a78a7f97349dd73ffdf` |
| User removal | `e2e/user-removal/artifacts/1793158156278-46976/results.json` | `77e2fc31e5e1dc0929dacc8b651df201d16b4e57afde2277d548b23e346ac99b` |
| Docker smoke | `e2e/onboarding/artifacts/1793158469743-4682/results.json` | `5d969c3981cd21f4e00a67fcd005473ea6da9d03d02ee3acb1d23236689922ca` |

All receipts report `cleanupDone: true` and `dataAbsent: true`. I did not run
`tla/assistant-runtime/check.sh`.

A known side effect: in the short window between a user's removal commit and
`cancelRemovedUserRuns`, a terminal save can match no row because the row
was deleted. That run counts as a storage failure, and Off or a runtime
change can answer 503 during that window.

## Layer 3, 2026-10-28

Product commits: `531f376` (3a), `73314ae` (3b), `a74d65d` (3c), `506e38f`
(fix round 1), `5773fa5` (fix round 2), `df934d9` and `b5b144f` (fix round 3),
`89ff559` (public `.agent` rules). Final product head: `b5b144f`. My fence
binding commit `29873c2` moved the sync line to my own code; the coordinator
corrected that, and the TLA+ author rebound both models (`f428287`,
`067bf2c`).

Status: implemented. The full 195-case gate passes except C15, which stays
PREREQUISITE-RED by design. Every end check exits 0.

### What changed

- **3a, Ask tool set.** Bedrock Ask opens the shared `openAssistantTools`
  boundary without a second filter: every read tool that Cursor Ask has,
  `read_skill` and `report_unanswered_question`. Reports carry runtime
  provenance through `ai_runs.runtime/model_id` (no new columns). A tool with
  an empty description is sent without the field, because Bedrock refuses it.
  The per-turn budgets, the turn-wide tool-use IDs and the abort checks of
  fix rounds 1 to 7 are unchanged.
- **3b, Agent mode.** Bedrock admits Agent mode and offers the Agent tool set.
  The panel offers Ask and Agent under every runtime.
- **3c, public Ask.** Public sites run under Bedrock with the public actor and
  public context of the site. A public conversation records its runtime; a
  continuation under another runtime starts a new conversation with a new
  guest token. `ASSISTANT_MODE_UNSUPPORTED` is gone.
- **Tool writes and the end of a run (3b, fix round 1).** Each run owns one
  `RunWrites` (`server/db/runWrites.ts`). Every statement of a tool call that
  can commit starts only while the run is not aborted, and is tracked until it
  settles: the COMMIT of a transaction (`pool.ts`, `authorization/store.ts`)
  and every autocommit statement (`pool.ts` `query`). `executeRun` aborts the
  run and waits for those statements before it quiesces; `discardRun` waits
  for them before it emits `stopped`, settles and drops the run. Deferred jobs
  leave the scope through `withoutTransactionClient`.

### Bugs found, each with a test that failed first

| Bug | Test | Before the fix |
| --- | --- | --- |
| A tool write blocked inside its transaction committed after Stop, Off, removal or a deadline | `toolRunEnd.test.ts` | the late write landed |
| Removal emitted `stopped`, settled and dropped a run while its tool COMMIT was in flight; Off and Stop answered early (TLA+ `NoWriteCommitsAfterTerminal`, `ShutdownSuccessWaitsForWrites`) | `runWriteDrain.test.ts`: 19 write tools, Stop, Off, Off then removal | 22 of 22 failed |
| Autocommit statements of a tool call (index update, audit insert) were neither guarded nor tracked, and the guard switched off when the MCP client stopped waiting | `runWriteDrain.test.ts`: index update, audit insert, the read between them | 3 of 3 failed |

### Tests changed or removed

- `runs.settle.test.ts`: the case that required a 409 for Bedrock Agent and
  public Ask while another runtime drains is removed. The brief removes that
  refusal; the case checked behavior that no longer exists. Two
  `admitRuntime` calls lost their removed run-mode argument.
- Ten test files that build a tool context by hand pass the new required
  `writes: new RunWrites()`. No assertion changed.

### Verification so far

Totals come from each `results.json`.

| Check | Source | Exit | Totals | Load (start / end) |
| --- | --- | ---: | --- | --- |
| Types | `506e38f` | 0 | both projects | — |
| Touched assistant, content and authorization tests | `506e38f` | 0 | 147 of 147 in 27 files | 38 / — |
| Bedrock gate, 3a groups | `531f376` | 1 | PASS 34, RED 1 (`A20.agent`, needs 3b) of 35 | 53 / 46 |
| Bedrock gate, 3a and 3b groups | `06a0c2d` | 1 | PASS 2, HARNESS_ERROR 46 of 48 | 108 / 53 |
| Same, `A20.agent,A06.agent-write` only, unchanged | `06a0c2d` | 1 | HARNESS_ERROR 2 of 2 | 58 / 72 |
| Authorization gate | `29873c2` | 0 | 11394 of 11394 agree | — / 112 |

The HARNESS_ERROR runs are not product results. After the Cursor-comparison
restart, the gate's server printed nothing more and every later request
failed with `fetch failed`. A stack sample of a server started by hand from
the same archive showed its main thread parsing modules with about one CPU
second in three minutes: the process was starved, not blocked. Microsoft
Defender used about 93 % CPU and the load average was 50 to 180. OrbStack then
crashed twice; the operator restarted it and allowed one Docker gate at a time.

The user-removal fence model (`tla/user-removal-fence/check.sh`) passed every
instance and caught every mutant at `a74d65d`. It exited 2 (stale source)
until `29873c2` moved the sync line. That move is this agent's own binding, so
it is not acceptance evidence. I did not run `tla/assistant-runtime/check.sh`.

| Receipt | SHA256 |
| --- | --- |
| 3a gate, scratch archive run `1793196491780-36812` | not kept in the repository |

### Changed bound locations for the TLA+ author

No constant changed (`RELEASE_CAP_MS` 5000, `RUNTIME_SHUTDOWN_MS` 6000, the
removal bound 10000).

- `server/assistant/tools.ts:235`: each tool call runs in the run's
  `RunWrites` with the run signal.
- `server/db/runWrites.ts:54,60,70`: the drain, the guarded start and the
  scope exit.
- `server/db/pool.ts:63,98` and `server/authorization/store.ts:87`: the
  statements that pass the guard.
- `server/assistant/runs.ts:269`: `executeRun` waits for the writes before
  `endSteps` (quiescence).
- `server/assistant/runs.ts:292-303`: `discardRun` waits for the writes
  before `stopped`, `settle` and eviction.
- `server/assistant/admission.ts:27-31`: the refusal of unsupported modes is
  removed.

### Known limits

- The first load of the authorization store (`authorization/store.ts:62`) is
  not guarded: it fills a cache that every user shares.
- A run stopped between a tool's content COMMIT and its derived index or audit
  statements keeps the committed write; the refused derived rows can be stale.
- A write statement of a tool call that never returns holds its run's drain.
  Stop, Off and removal then answer their existing bounded failures. A
  blocked read does not.

### Fix rounds 2 and 3 and the public rules decision, 2026-10-29

- **Fix round 2 (`5773fa5`).** A tool edit of a live table or board changed
  the room first and then queued an explicit flush. With a shared save in
  flight, the room's save loop consumed the request outside the run's guard,
  and the edit stayed in the room for a later save, even after an abort
  (TLA+ `RoomToolWrites.cfg`). Inside a tool call, `editTableDoc` now takes
  the staged path of structural transactions, and `editBoardScene` takes its
  new board counterpart (`content/boardPersist.ts`): merge, commit with a
  version, then publish. `flushExplicit` refuses a request from a tool call.
  `collabToolWrites.test.ts` (table and board) failed first.
- **Fix round 3 (`df934d9`, `b5b144f`).** Fix round 1 tracked reads too, so a
  `read_page` blocked by a lock held the run past Stop (gate R04 timed out on
  every attempt). Inside a tool call a SELECT now runs in a `READ ONLY`
  transaction, is refused after the abort and is not tracked. PostgreSQL
  rejects a table write through it (functions, `SELECT INTO`); NOTIFY is
  still allowed, so an untracked `pg_notify` started before an abort is not
  awaited. Two tests failed first (`runWriteDrain.test.ts`, blocked read;
  `toolRunEnd.test.ts`, `SELECT INTO`). The `df934d9` commit message wrongly
  says NOTIFY is rejected; `b5b144f` corrects the code comment.
- **Public `.agent` rules (`89ff559`).** Operator decision 2026-10-29: a
  public-site run gets no `.agent` rules, under Bedrock and Cursor. This is a
  requirement change: `publicRoutes.test.ts` had asserted since v0.2.0 that a
  public run gets the rules; its reversed assertion failed before the fix.
  ADR 0016 records the decision.
- **Gate defects** found in the first full run went to the gate maintainer,
  who fixed them in `5381324`: the A21 tag and property fixture, the A06
  revocation actor (a space manager keeps rank 4 on restricted pages,
  `authz/roles.ts`) and the A20 `cursor_key_enc = NULL` fixture.

### Final verification

Totals come from each `results.json` or the Vitest JSON report.

| Check | Source | Exit | Totals | Load (start / end) |
| --- | --- | ---: | --- | --- |
| Types | `067bf2c` | 0 | both projects | 20.33 / — |
| Unit suite, `npm test -- --maxWorkers 2` | `b5b144f` | 0 | 5353 pass, 2 skipped of 5355 | 87.65 / 23.01 |
| Bedrock gate, all cases | `b5b144f` | 1 | PASS 194, PREREQUISITE-RED 1 (C15), RED 0, HARNESS_ERROR 0 of 195 | 21.58 / 19.55 |
| Onboarding gate | `b5b144f` | 0 | PASS 92 | 45.33 / — |
| User-removal gate | `f428287` | 0 | PASS 79 | — / 21.17 |
| Authorization gate | `29873c2` | 0 | 11394 of 11394 agree | — / 112.31 |
| Docker build and smoke, `gate:onboarding -- --regressions --only=R4` | `067bf2c` | 0 | PASS 2 | 20.33 / — |
| Fence model, `tla/user-removal-fence/check.sh` | `067bf2c` | 0 | all instances pass, 12 of 12 mutants caught, in sync with `b5b144f` | 20.68 / — |

`f428287` and `067bf2c` add only TLA+ files to `b5b144f`; no product file
differs. The fence binding is the TLA+ author's, not mine.

| Run | Receipt | SHA256 |
| --- | --- | --- |
| Bedrock | `e2e/assistant-bedrock/artifacts/1793228420797-96530/results.json` | `84c9decebb040489aefc93f4717d89bcf7f42a6a4c44ba2a875b4cfc52ffe161` |
| Onboarding | `e2e/onboarding/artifacts/1793228956086-57460/results.json` | `cf7d3890eb0ed1903e421c1d1ca3cb1dc044c2d8752318e9637cf7ed9b48504a` |
| User removal | `e2e/user-removal/artifacts/1793229349649-15603/results.json` | `82ec20a22052c88379b498e618b69c8e679b6aa235dd51cd0b1796db76940286` |
| Docker smoke | `e2e/onboarding/artifacts/1793230884945-13074/results.json` | `04e7d6b09eef7176040af7ca3c085ddc078a60dc0dbe6223396e89f9185f32bc` |

All gate receipts report `cleanupDone: true` and `dataAbsent: true`. The
gate runs rewrote the committed onboarding and user-removal reports; I kept
copies outside the repository and restored the committed files.

### Not done

- No browser check of Agent mode or public Ask under Bedrock.
- No live AWS call; layer 4 owns deployment validation.
- I did not run `tla/assistant-runtime/check.sh`; the TLA+ author owns it.

### Fix round 4, 2026-10-29

Review: `bedrock-l3-review-6773609.md`. I confirmed all four findings. F1, F3
and F4 are fixed in the shared read code, so Cursor, MCP and Bedrock get the
same answer.

- **F1 (P1), public properties.** `getPageMetadata` returns no `properties`
  for a public viewer, and its tags are body tags only. `listSpaceTags` and
  `listSpaceTagCounts` drop front matter tags for a public viewer
  (`bodyTagsOnly`, `server/indexV2/read.ts`). A public site does not publish
  front matter, as in `search.ts`.
- **F3, `list_spaces` counts.** MCP `list_spaces` and `GET /api/spaces`
  count the pages the caller may read (`listablePageIds`,
  `session.readablePageIds`).
- **F4, hidden link targets.** `viewerUnresolvedSql` classifies a link to a
  page the viewer may not read as unresolved, and gives it the path that its
  written link names. `listUnresolvedLinks` (rows, total, pagination) and
  the graph ghost nodes use it.
- **F2, bounded drain and Stop.** Each transaction and autocommit statement
  of a tool call gets `SET LOCAL statement_timeout` and `lock_timeout`
  (`ASSISTANT_TOOL_WRITE_TIMEOUT_MS`, default 30 s), as the terminal write
  does. The run's drain waits at most that bound plus 2 s. A run whose writes
  did not settle ends as `error` (`tool writes did not settle`), never as
  `complete`. Stop answers 503 `ASSISTANT_SHUTDOWN_INCOMPLETE` after
  `RUNTIME_SHUTDOWN_MS` (6 s), as Off does.

Tests that failed first, then passed:

- `server/assistant/sharedReadFilters.test.ts`: F1 (public metadata and tag
  list), F3 (count unchanged by a new restricted page), F4 (hidden and absent
  targets listed and drawn alike).
- `server/assistant/runWriteDrain.test.ts`: a `pages_index` row held FOR
  UPDATE without release. Stop answers within 10 s with no `complete` event.
  With a 1 s statement bound, Stop returns true and the last event is
  `stopped`.

Requirement changes to existing tests (F4 changes their expected output):

- `server/indexV2.test.ts`: the link to the restricted page is now listed;
  the total is 2.
- `server/graph.test.ts`: `ghost:restricted.md` joins three node lists, the
  edge `hub.md>ghost:restricted.md` joins the options test, and the hub
  degree is 6.
- `server/collabToolWrites.test.ts`: `settled(60_000)`, a signature change.

Changed bound locations for the TLA+ author (F2):

- `server/db/runWrites.ts:58` `settled(capMs)`: returns false at the cap.
- `server/db/runWrites.ts:74` `toolWriteTimeoutMs`, `:79`
  `toolWriteDrainMs`, `:84` `toolStatementBounds`.
- `server/db/pool.ts:71` tool autocommit statement bounds (`toolQuery`),
  `:131` `withTransaction` bounds.
- `server/authorization/store.ts:86` transaction bounds.
- `server/assistant/runs.ts:270` drain cap in `executeRun`, `:275` error on
  an undrained run, `:293` `discardRun` cap, `:350-352` Stop 503.

The model has no `StopAnswers` property yet; the review notes this.

Verification:

- `npm run typecheck`: green.
- Unit suite: 5357 passed, 1 failed, 2 skipped (load average 17 at start).
  The failure is `server/theme/brand-source.test.ts`, a 5 s timeout at
  9.5 s. Rerun alone and unchanged, it passes in 1.1 s.
- No Docker gate: the coordinator has not given the slot.

### Fix round 5, 2026-10-29

The TLA+ rebind of `c0cc24a` found two counterexamples
(`tla/assistant-runtime/receipts/c0cc24a-rebind-2/`).

- **Autocommit COMMIT after abort** (`NoWriteStartsAfterAbort`). Fix 4 ran
  each autocommit tool statement as a one-statement transaction, but checked
  the abort only on entry. The statement could then wait on a lock, the run
  could stop, and the COMMIT still went out. `toolQuery` now sends its COMMIT
  through `commitRunWrite`; an aborted run rolls it back. The other tool
  write wrappers already check at COMMIT: `withTransaction`
  (`server/db/pool.ts:135`) and the authorization transaction
  (`server/authorization/store.ts:89`). The authorization load
  (`store.ts:63`) writes only the genesis of an empty database, before any
  user exists, so no tool call reaches that write.
- **Drain cap ended the run early.** Coordinator contract: a bound bounds the
  answer, never the terminal event. Fix 4 capped the run's drain at the
  statement bound plus 2 s and then ended the run with an error while a
  COMMIT could still be in flight. `RunWrites.settled()` has no cap now.
  `executeRun` and `discardRun` wait for every tracked write. Stop, Off and
  removal keep their bounded 503 answers. Storage assumption, as for
  terminal saves: the statement and lock timeouts and the connection
  keepalive end every statement. `toolWriteDrainMs` and the error for an
  undrained run are removed.

Tests that failed first, then passed:

- `server/assistant/toolRunEnd.test.ts`: an autocommit `UPDATE pages_index`
  waits on a row lock (seen in `pg_stat_activity`), the run aborts, the lock
  goes. Before: the statement committed. After: `RunEndedWriteError`, and
  the row is unchanged.
- `server/assistant/runDrainCap.test.ts` (new): the tool statement bounds
  are removed, so the COMMIT of `update_page` stays held past every bound.
  Stop must answer 503 within 10 s, and no terminal event may appear until
  the COMMIT settles. Before: Stop answered `stopped` after the 3 s cap while
  the COMMIT was held. After: 503, no terminal event while held, `stopped`
  after release.

Changed bound locations for the TLA+ author:

- `server/db/pool.ts:74` `toolQuery` COMMIT guard (abort check, ROLLBACK).
- `server/db/runWrites.ts:59` `settled()` without a cap.
- `server/assistant/runs.ts:270` `executeRun` waits for every write;
  `:293` `discardRun` the same; `:350-352` Stop 503 unchanged.
- Removed: `toolWriteDrainMs`, and the `!drained` error path in
  `executeRun`.

Verification: `npm run typecheck` green. Affected suites (`server/assistant`,
`server/db`, `server/authorization`, `server/collabToolWrites.test.ts`):
29 files, 163 tests passed. No Docker gate: the slot comes after p41.

### Fix round 6, 2026-10-29

p46 found that the user-removal deadline answered 503 without a code, while
Stop and Off answer `ASSISTANT_SHUTDOWN_INCOMPLETE`. The removal deadline
(`server/assistant/runs.ts:304`) now sets that code, so all three bounded
failures answer the same contract.

- Test that failed first: `server/assistant/runDrainCap.test.ts`, user
  removal with a COMMIT held past the 10 s removal deadline. Before:
  `503 undefined`. After: `503 ASSISTANT_SHUTDOWN_INCOMPLETE`, no terminal
  event while the COMMIT is held, `stopped` after release.
- The Stop case of that file now shares its setup with the removal case.
- Verification: typecheck green; `server/assistant`: 28 files, 162 tests
  passed. No Docker gate: the slot comes after p41.

### End checks after fix rounds 4 to 6, 2026-10-29

The checks ran one after another in this worktree, from `5e4d753`. During the
run p46 committed `d6a1d0a`, which changes only `tla/` and one verify skill,
so the later receipts name that commit; the product source is the same.
Totals come from each `results.json`.

| Check | Source | Exit | Totals | Load (start / end) | Receipt (SHA256 prefix) |
| --- | --- | ---: | --- | --- | --- |
| Bedrock gate, 195 cases | `5e4d753` | 1 | PASS 194, PREREQUISITE-RED 1 (C15) | 42 / 19 | `e2e/assistant-bedrock/artifacts/1793238864416-91698/results.json` (`a567e00f8889d9f7`) |
| `gate:onboarding` | `5e4d753` | 0 | PASS 92 | 19 / 31 | `e2e/onboarding/artifacts/1793239524306-81176/results.json` (`4841acc44d9b0452`) |
| `gate:user-removal` | `d6a1d0a` | 0 | PASS 79 | 31 / 38 | `e2e/user-removal/artifacts/1793239959367-35488/results.json` (`595e88b1bc04658d`) |
| `gate:authz` | `d6a1d0a` | 0 | 11394 of 11394 agree | 38 / 45 | log only |
| Docker build and smoke (onboarding R4) | `d6a1d0a` | 0 | PASS 2 | 45 / 137 | `e2e/onboarding/artifacts/1793240239268-64319/results.json` (`70fdd18c942e2bfd`) |
| Unit suite | `d6a1d0a` | 1 | 5358 passed, 3 failed, 2 skipped | 128 / 25 | — |

C15 is the known prerequisite: global authentication needs `FOLIO_SECRET` at
boot, and Bedrock inference needs a separate secret decision.

The three unit failures were 5 s timeouts at load average 128:
`server/theme/brand-source.test.ts`, `server/officePages.test.ts` (rename)
and `server/pdfPages.test.ts` (rename). Rerun unchanged, all 9 tests of the
three files passed.

The gate runs rewrite the tracked reports `e2e/onboarding/report.md`,
`e2e/onboarding/regression-report.md` and `e2e/user-removal/report.md`. I
kept copies outside the repository and restored the committed files, because
this brief does not edit `e2e/`.
