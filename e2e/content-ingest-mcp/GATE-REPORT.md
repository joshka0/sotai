# MCP transfer gate baseline

Status: gate authored with the resolved runtime/formal evidence contract.
Date: 2026-10-27. Branch: `feat/content-ingest`. Product code is unchanged.

The coordinator resolved the earlier observation gaps. PH4 and A3 now have
executable WAL-full and decoded export/report fixtures. PH1, PH2, PH3,
PH5, DB3 and DB4 use a separately authored, source-bound TLA+ check.
Reachable E2E assertions remain. The [formal contract](CONTRACT.md#formal-evidence-contract)
names the required properties for each of the nine dependent rows.

## Baseline identity

- Product source: `9bba5bb9e75175aaa33fd8493be7b564a6ae8b08` (`main`).
- Checkout revision: `575fe4288a4a06b4cfe59116982d677e556185a5`.
- Built image: `ingest-mcp-gate:9bba5bb`.
- Image ID: `sha256:070216b2ec82a5b8ccd633c6fe6679f687cbbb9908944dff1e8dab4d86ec2bbb`.
- Image source label: `9bba5bb9e75175aaa33fd8493be7b564a6ae8b08`.
- Started: `2026-10-27T13:19:59.038Z`.
- Runner: Node `v24.13.0`. Application: built Linux container.
- Product input diff from `main`: empty for `server`, `shared`, `db`,
  `web`, `Dockerfile` and `package-lock.json`.

The earlier shared image was removed by its owner. This author rebuilt
one gate image through the existing Dockerfile and Socket Firewall.
[The build receipt](baseline/build.json) records exit 0. No host package
install or dependency tree was needed. The gate image is removed after
all calibration and baseline containers stop.

## Command and totals

Recorded baseline command, exit **1**:

```sh
npm run gate:content-ingest-mcp -- --source main --image ingest-mcp-gate:9bba5bb --out e2e/content-ingest-mcp/artifacts/resolved-baseline
```

To rebuild after image cleanup:

```sh
npm run gate:content-ingest-mcp -- --source main
```

Totals come from [baseline/results.json](baseline/results.json), parsed as
JSON. They do not come from log tails.

| Backend | PASS | RED | PREREQUISITE-RED | HARNESS_ERROR |
|---|---:|---:|---:|---:|
| local | 0 | 1 | 64 | 0 |
| s3 | 0 | 1 | 64 | 0 |
| Total | 0 | 2 | 128 | 0 |

The 130 results contain two discovery checks and 64 MT rows per
backend. Main lacks all five transfer tools. Discovery is RED, and the
128 dependent runtime cases remain PREREQUISITE-RED. None passes through
an unknown-tool error. No transfer scenario runs past that prerequisite.

## Fixture calibration

Recorded command, exit **0**:

```sh
node e2e/content-ingest-mcp/calibrate.mjs --image ingest-mcp-gate:9bba5bb --source main --out e2e/content-ingest-mcp/artifacts/fixture-calibration-3
```

The [calibration receipt](baseline/fixtures/calibration.json) records PASS:

- A real Confluence import from the private invented source produces a
  nonempty report and public page content.
- The report and page exports exclude the private control markers.
- The ZIP reader decompresses the space export and finds the public
  sentinel inside an entry. No private marker or byte digest appears.
- A compressed-entry negative control detects an injected private marker.
- Driver options and the mounted filesystem confirm bounded tmpfs storage.
- The 256 MiB WAL mount fills. Postgres reports actual ENOSPC and refuses
  the ordinary write. It exits 1 without an out-of-memory kill.
- The anchor removes only the gate's fill file. Postgres restarts on the
  same mounts. The earlier acknowledged row remains unchanged.
- Calibration cleanup removes every owned container, volume and network.

The calibration uses ordinary database state and the existing import,
report and export APIs. It does not fabricate an MCP success receipt or
claim that MT53/MT54 passed before transfer tools exist. In their actual
MT handlers, these same fixtures operate on a real private upload session.

The first WAL calibration showed that idle switches do not allocate WAL.
The second reached ENOSPC but found that cleanup cannot run inside the
stopped Postgres container. The passing fixture writes a WAL record
between switches and recovers through the storage anchor. Only the final
passing calibration is retained as acceptance evidence.

## Formal evidence

A separate author supplies `tla/mcp-transfer/check.sh`, the TLA+ model,
code-derived constants and its sync binding. The final condition for
MT11, MT37, MT39, MT41, MT42, MT43, MT44, MT46 and MT58 is checker exit 0
plus an `in sync with <commit>` line whose commit resolves in Git.
A design-mode pass does not count. The gate does not need product hooks,
phase flags, a fixed advisory namespace or a decoder diagnostic endpoint.

At the recorded control, the checker was absent. That control verifies
that absence returns PREREQUISITE-RED. The [control receipt](baseline/fixtures/comparator-control.json)
records that check and the compressed-marker detection. Once present,
the checker must pass against the current code before dependent rows can
pass. Missing formal evidence remains a product-verification prerequisite;
it is no longer an unresolved gate-authoring choice.

## Verification and cleanup

- PAT and OAuth initialize the real MCP server on each backend.
- Two applications become healthy against the same Postgres.
- The S3 control writes and reads invented bytes in the private bucket.
- Fifteen JavaScript modules pass `node --check`; 64 MT handlers are unique.
- Gate-source hashes in [environment.json](baseline/environment.json) match
  the files that accompany this report.
- No timeout occurs in the final runs. Timeout code retries unchanged and
  records `uptime`; timeout behavior is not claimed as exercised.
- Both baseline cleanup receipts prove zero owned resources:
  [local](baseline/local/cleanup.json) and [S3](baseline/s3/cleanup.json).
- The fixture cleanup receipt also proves absence:
  [calibration](baseline/fixtures/cleanup.json).
- No raw token, base64 body or decompressed file content is kept.
  Command receipts omit trailing line whitespace.

No host data folder, dependency tree, build output or worktree was created.
Scratch receipts are removed after the retained evidence is saved. The
supplied shared worktree and branch remain unmerged and unpushed.
Only `e2e/content-ingest-mcp/` changes in this follow-up. The original
package script remains. Product code, design/failure rows, the other ingest
gate and `tla/` remain unchanged by this author.

This report claims gate authoring, fixture calibration and a red baseline.
It claims no successful MCP transfer, formal proof, supported-client
transfer, browser acceptance, deployment or production readiness.

## Maintenance 2026-10-27

### MT13 decision

The implementer's claim is correct. The old fixture grants editor on the
space, restricts the parent, then expects a child upload to succeed.
That restriction cuts the only grant that reaches the child. The child
has no direct grant. The expected success contradicts the authorization
model and does not meet MT13's editable-target precondition.

The authorization sources agree:

- ADR 0001, lines 9-21 and 35-43, makes the proven kernel and its native
  port the access authority. It rejects a separate SQL policy.
- ADR 0002, lines 31-35, gives a child page its actual page parent in the
  authorization tree. Transparent directories do not add another policy.
- `authz/INTENT.md:50-59`, rules 18-21, cuts grants above a restriction
  from the restricted node and its descendants. Space managers are the
  exception. A space editor is not a space manager.
- `authz/kernel/roles.bend:15-27` takes direct grants before walking the
  parent chain. It stops at a restricted node. A direct child editor
  grant therefore survives its parent's restriction.
- `server/authz/roles.ts:14-29` implements the same walk and manager
  exception. `server/authorization/identity.ts:8-17` maps a PAT caller
  to its kernel agent. `server/authorization/routes.ts:59-64` exposes
  kernel read, role and action decisions through `/api/nodes/:id`.
- `authz/laws/progress-cases.bend:14-18,36-38` explicitly denies child
  reads to the space editor after its parent becomes restricted.
  `e2e/authz/closed-cases.json:65-66` retains the before and after calls.
  `e2e/authz/gate.ts` compares those calls with the Bend oracle.

No ambiguity or disagreement appears in those sources. The inherited
editor loses child access. An explicit editor grant on the child keeps
that child editable. No product behavior or policy changes.

### Changed-line reasons

Only MT13 changes in `cases-access.mjs`. The frozen failure row remains
unchanged. Each added line has a specific assertion or fixture purpose.

| Line | Reason |
|---|---|
| 97 | Give the child its own editor grant, so MT13's precondition is true. |
| 98 | Keep one PAT, byte buffer and exact child target throughout the session. |
| 99 | Begin before the parent restriction changes. |
| 100 | Confirm that the same caller initially inherits editor on the parent. |
| 102 | Require the newly restricted parent to return exactly HTTP 404. |
| 103 | Require MCP to hide the parent with `page_not_found`. |
| 104 | Read the exact child's current kernel authority with the same PAT. |
| 105 | Require editor and `can.edit`, rather than any successful read. |
| 106 | Require the ordinary page API to return that exact child. |
| 107 | Require begin retry to retain the session after the policy change. |
| 108 | Require status to retain the acknowledged offset after the policy change. |
| 109 | Require a chunk to commit after the parent restriction changes. |
| 110 | Require completion and exact byte readback on the same session. |

The restriction call moves from old line 97 to line 101. Its arguments
stay unchanged. Old line 98's all-at-once upload becomes the explicit
begin, policy change, retry, status, chunk, completion and readback sequence.
Parent denial and child success are both mandatory. No outcome is optional.

### Isolated execution

The image is `folio:ingest-impl-4af3bc99de95`.
Its source label and the archived product commit are both
`4af3bc99de9599df202213e3a705d29983c0fc6d`.
Its image ID is
`sha256:8344c95c6a37af5c2e7905bfef9e8b87b94691f6479260db661601d05fbdf2e9`.

The first attempt in the shared worktree exits 1 at PREFLIGHT. The unchanged
runner refuses product inputs that differ from the image source.
The [preflight receipt](artifacts/maintenance-2026-10-27-before/results.json)
names the concurrent product edits. No container starts in that attempt.

The coordinator approves a disposable `git archive` of the image's product
commit, with the current gate files copied over it. The runner remains
unchanged. `GIT_DIR` points to the existing Git metadata for read-only
revision lookup. `GIT_WORK_TREE` points to the archive, so the normal
product-input comparison checks the actual archived files. No Git ref,
index, shared product file, dependency tree or shared image is changed.

The archive path is `/tmp/folio-mt13-maint-AmBMy3`. The run uses ports
19383/19384 for local assets and 19385/19386 for S3. Each runner process
creates its own Compose project. The S3 backend uses the gate's private
local service. No external credentials or deployment are involved.

Recorded command for the original case:

```sh
GIT_DIR=<repo>/.git/worktrees/feat-content-ingest GIT_WORK_TREE=/tmp/folio-mt13-maint-AmBMy3 npm --prefix /tmp/folio-mt13-maint-AmBMy3 run gate:content-ingest-mcp -- --source 4af3bc99de9599df202213e3a705d29983c0fc6d --image folio:ingest-impl-4af3bc99de95 --only MT12,MT13,MT14 --port 19383 --out <workspace>/e2e/content-ingest-mcp/artifacts/maintenance-2026-10-27-before-archive
```

The original case exits **1**. Totals parsed from
[the original results](artifacts/maintenance-2026-10-27-before-archive/results.json):

| Backend | PASS | RED | PREREQUISITE-RED | HARNESS_ERROR |
|---|---:|---:|---:|---:|
| local | 3 | 1 | 0 | 0 |
| s3 | 3 | 1 | 0 | 0 |
| Total | 6 | 2 | 0 | 0 |

Each backend includes CONTRACT plus MT12, MT13 and MT14. Only MT13 is RED.
Both original cleanup receipts contain no owned containers, volumes or
networks. The corrected run uses the same command with `--out` set to
`e2e/content-ingest-mcp/artifacts/maintenance-2026-10-27-after-archive`
under the shared worktree's absolute path.

The corrected case exits **0**. Totals parsed from
[the corrected results](artifacts/maintenance-2026-10-27-after-archive/results.json):

| Backend | PASS | RED | PREREQUISITE-RED | HARNESS_ERROR |
|---|---:|---:|---:|---:|
| local | 4 | 0 | 0 | 0 |
| s3 | 4 | 0 | 0 | 0 |
| Total | 8 | 0 | 0 | 0 |

CONTRACT, MT12, MT13 and MT14 pass on both backends. The fixed MT13
requires the parent to change from editor to hidden while the child
retains editor access and completes a pre-existing upload. The ordinary
REST page response, kernel authority response, begin retry, status, chunk,
completion and exact byte readback all agree.

The original and corrected [environment receipts](artifacts/maintenance-2026-10-27-after-archive/environment.json)
record distinct case hashes. The corrected hash matches the checked-in
`cases-access.mjs`. `node --check` and `git diff --check` exit 0.
A scan of all three run folders finds no raw PAT or OAuth bearer strings.
The retained receipts include the initial preflight refusal, both result
files, both environment files and all four backend cleanup files.

Both runs set `cleanupDone` to true. Every cleanup receipt contains empty
container, volume and network lists. The disposable archive is removed
after both runner processes exit. The shared image and shared worktree
remain with their owners. This author creates no worktree or host build.
The gate case, report and selected receipts are committed.

This maintenance run covers MT12, MT13 and MT14 only. It does not rerun
the full transfer gate, the authz differential gate or any formal proof.
It claims no browser, deployment or production acceptance.

### Commit provenance

The shared index changes before this author's commit. The implementer's
commit `580070dc3f70470325ff8ba6c8a700cd529f4227` includes the staged
MT13 case, this maintenance report and nine selected receipt files, as
well as that implementer's product changes. This author makes no product
edits and preserves the commit. The coordinator and implementer receive
the collision report. A separate gate-only follow-up records this fact.
The runtime evidence above still belongs to archived product commit
`4af3bc99de9599df202213e3a705d29983c0fc6d`, not the newer product commit.

Authored paths in `580070d`:

- `e2e/content-ingest-mcp/GATE-REPORT.md`
- `e2e/content-ingest-mcp/artifacts/maintenance-2026-10-27-after-archive/environment.json`
- `e2e/content-ingest-mcp/artifacts/maintenance-2026-10-27-after-archive/local/cleanup.json`
- `e2e/content-ingest-mcp/artifacts/maintenance-2026-10-27-after-archive/results.json`
- `e2e/content-ingest-mcp/artifacts/maintenance-2026-10-27-after-archive/s3/cleanup.json`
- `e2e/content-ingest-mcp/artifacts/maintenance-2026-10-27-before-archive/environment.json`
- `e2e/content-ingest-mcp/artifacts/maintenance-2026-10-27-before-archive/local/cleanup.json`
- `e2e/content-ingest-mcp/artifacts/maintenance-2026-10-27-before-archive/results.json`
- `e2e/content-ingest-mcp/artifacts/maintenance-2026-10-27-before-archive/s3/cleanup.json`
- `e2e/content-ingest-mcp/artifacts/maintenance-2026-10-27-before/results.json`
- `e2e/content-ingest-mcp/cases-access.mjs`

Final `cases-access.mjs` SHA-256:

`0bd9bbd8d2f96f7e972d85f1b068ec88e6c6560a094dac03186ef8d1050bf274`

The working file, `580070d` file and corrected run receipt have the same hash.


## Maintenance 2026-10-27 (2)

The complete MCP gate finishes with **128 PASS and 2 RED** on the required
`17c50b6` image. Both RED rows are MT56, for a credential in the application
log. Every repaired row passes on both backends. No PREREQUISITE-RED or
HARNESS_ERROR remains. This task changes gates only.

### Findings against the contract

| Baseline claim | Finding and repair |
|---|---|
| R1: MT36/37/38/40/60 readback returns 401 | Correct. Private `/files/` serving requires identity before storage lookup. Readback now requires an explicit reader and sends that reader's cookie. |
| R2: MT45/55 expect an object | Correct. User removal returns empty HTTP 204. Those rows now require exactly 204 and zero response bytes. The object-only helper remains unchanged elsewhere. |
| R3: MT54 expects anonymous `/files/` 404 | Correct. A blanket private-space 401 cannot prove absence. A readable completed file controls the same caller's authenticated staged-path 404 checks. |
| R5: S3 MT53 races Postgres readiness | Correct. `/api/health` has no database query. Readiness now requires `SELECT 1` and HTTP health. Three final isolated S3 repeats run below. |

`server/fileAccess.ts` has no diff from `main`. Its private-space rule
explains R1. `server/authorization/routes.ts` returns empty 204 on `main`
and the tested source. The user-removal contract requires that response.
The transfer design's durable-staging section forbids newly staged bytes
from asset routes, including for callers who know the final hash. It does
not freeze an anonymous private-space HTTP status.

All exact-byte, size, SHA-256, MIME and serving-header assertions remain.
MT13 reads as its direct-grant outsider. MT61's separate verifier reads as
the owner; its transfer client remains MCP-only. Before MT55 removes the
uploader, that uploader grants the surviving observer manager access. The
final read uses that enabled observer, with no automatic admin access.

MT54 uses tree mode and first reads a distinct completed control file in
the same private space. The same cookie must get 404 from the staged hash,
the original tree path and the asset-directory path. The anonymous hash
probe remains. The old anonymous tree assertion becomes an authenticated
404, not an optional denial. Database absence, MCP resources, search,
real import-report and decoded ZIP privacy assertions remain.

MT53 still checks the acknowledged prefix, transaction-fault refusal,
retry, real WAL ENOSPC and recovery. It saves sanitized application logs
at a post-Postgres-restart status failure. No such 500 occurs in the
complete run or the final isolated repeats.

### Further fixture failures found by execution

The first combined run reaches the S3 MT38 store fault after the readback
repair. MinIO uses container tmpfs, so stop/start discards its bucket and
all earlier objects. Its initial write/read control passes, but a later
bucket list is empty. MT38/40 then return tool errors. MT42/43 cannot reach
their blocked database conditions after two unchanged waits. Those waits
record `uptime`. An unchanged MT38/40/MT42 invocation reproduces the failure.
These results have invalid fixture preconditions, not product evidence.

MinIO now uses a named 1 GiB tmpfs volume. The existing storage anchor
holds its mount during MinIO restart, as it does for Postgres data and WAL.
The fixture retains its bucket and prior objects. A second diagnostic
finds `storage_unavailable` on the immediate post-start completion retry.
The next independent upload succeeds. The documented premise is that
container start precedes store readiness. The diagnostic keeps all
assertions and records only codes from a fixed safe list.

The final fixture waits for a successful read of the object created before
the outage. It does not recreate a bucket or retry a failed product
completion. Lost control bytes fail readiness. Two unchanged bounded
waits record `uptime` before a timeout becomes a failure. Focused MT38/40
then pass. The complete S3 sequence also passes MT38/40/MT42/MT43.
[The store control](artifacts/maintenance-2026-10-27-2/full/s3/store-restart-control.json)
confirms the original 22-byte object survives, the tmpfs bound is active,
and both MinIO and the storage anchor mount that same volume.

The invalid combined run stops at S3 MT52 and exits 143. A queue-stop race
also leaves a short local attempt through MT05. Neither partial attempt
counts as complete acceptance. Their results and interruption receipts
remain unchanged. Manual cleanup removes only `ingest-mcp-7206-s3` and
`ingest-mcp-67906-local`. Both resource readbacks are empty. The final
complete invocation starts fresh after all fixture repairs.

### Changed-line reasons

| File and new lines | Reason for every changed code line |
|---|---|
| `protocol.mjs:105-106,111` | Require an explicit reader and authenticate exact readback. |
| `cases-access.mjs:68,110,116` | Use the actual uploader, including MT13's direct-grant outsider. |
| `cases-chunks.mjs:33,91,116` | Use the uploader for boundary, replica and completion readback. |
| `cases-commit.mjs:14,27,37,42` | Read each completed private file as its uploader. |
| `cases-commit.mjs:41` | Restore the external store and read its pre-existing control before the product retry. |
| `cases-commit.mjs:60` | Authenticate both exact-byte and disposition-header reads. |
| `cases-commit.mjs:87` | Require removal's empty 204 without using the object parser. |
| `cases-lifecycle.mjs:10` | Let MT54 select tree mode without changing the other fixtures. |
| `cases-lifecycle.mjs:66-67` | Preserve the status assertion and save logs at a post-restart failure. |
| `cases-lifecycle.mjs:73-78` | Prove readable control bytes, then require absence on every staged route. |
| `cases-lifecycle.mjs:85` | Give MT55's surviving observer explicit private-space authority. |
| `cases-lifecycle.mjs:86-87` | Use the uploader before removal and the enabled observer after empty 204. |
| `cases-lifecycle.mjs:108,115,129` | Authenticate the unchanged exact-byte checks as the uploader. |
| `cases-lifecycle.mjs:119` | Use the independent owner's verifier without changing the MCP-only client. |
| `probes.mjs:77` | Authenticate exact readback after WAL-full recovery. |
| `stack.mjs:38-39` | Require database and HTTP readiness; identify timeout receipts. |
| `stack.mjs:43-46` | Read the existing S3 control with bounded I/O and no returned credential or payload. |
| `stack.mjs:47-56` | Wait twice unchanged for that store precondition; record success or timeout with uptime. |
| `compose.yaml:21,37` | Keep the object-store tmpfs mounted through MinIO stop/start. |
| `compose.yaml:81-83` | Bound that private tmpfs to 1 GiB and permit MinIO writes. |
| Artifact-local `.gitattributes:1-5` | Identify generated runner JSON, logs and images for repository hooks. |

Source history identifies the object-only helper and anonymous readback
as gate-authoring choices in `a32cba3`, before transfer tools existed.
The contracts, design, runtime receipts, Git history and source establish
these repairs. The brief forbids delegation, so no investigator agents run.
No external tracker is used for these directly reproduced local fixtures.

### Complete invocation and totals

Exact command, exit **1** because MT56 remains RED:

```sh
GIT_DIR=<repo>/.git/worktrees/feat-content-ingest GIT_WORK_TREE=/tmp/folio-ingest-maint2-gDZtTd node /tmp/folio-ingest-maint2-gDZtTd/e2e/content-ingest-mcp/run.mjs --source 17c50b6 --image folio:ingest-impl-17c50b695a15 --port 19523 --out /tmp/folio-ingest-maint2-gDZtTd/receipts/complete-mcp
```

Totals parsed from [the complete result](artifacts/maintenance-2026-10-27-2/full/results.json):

| Backend | PASS | RED | PREREQUISITE-RED | HARNESS_ERROR |
|---|---:|---:|---:|---:|
| Local | 64 | 1 | 0 | 0 |
| S3 | 64 | 1 | 0 | 0 |
| Total | 128 | 2 | 0 | 0 |

The 130 rows include discovery and all MT01–MT64 rows on both backends.
The [provided baseline](artifacts/maintenance-2026-10-27-2/prior-results.json)
records 111 PASS and 19 RED. Its reason labels are local to that invocation.
The final invocation's R1 means `credential in raw application log`.

Both source-bound formal checks exit 0 on their first attempt and print
`in sync with 17c50b6`. They read 28 product bindings. Their output digests
and every dependent row's receipts remain. Runtime byte and serving checks
still run separately. No source, static or formal result replaces them.

### Final isolated MT53 repeats

Each invocation uses the same command with `--backend s3 --only MT53` and
an output path ending `final-isolated-mt53-1`, `-2`, then `-3`.
The gate executable files and required image remain unchanged between repeats.

| Run | Exit | PASS | RED | PREREQUISITE-RED | HARNESS_ERROR | Owned resources |
|---|---:|---:|---:|---:|---:|---|
| [Repeat 1](artifacts/maintenance-2026-10-27-2/final-mt53-1/results.json) | 0 | 2 | 0 | 0 | 0 | Empty |
| [Repeat 2](artifacts/maintenance-2026-10-27-2/final-mt53-2/results.json) | 0 | 2 | 0 | 0 | 0 | Empty |
| [Repeat 3](artifacts/maintenance-2026-10-27-2/final-mt53-3/results.json) | 0 | 2 | 0 | 0 | 0 | Empty |

Each repeat includes real WAL-full refusal, acknowledged-prefix recovery and
exact readback. None records a timeout. All three gate hashes match the
complete invocation.

### Source and remaining product finding

The archive is from `a70f9ea`, whose product inputs equal
`17c50b695a1502aa518b19739dd95003e1fbebdb`. Current executable gate files and the user-removal contract are copied
over it. `GIT_DIR` permits read-only revision lookup; `GIT_WORK_TREE` points
to the archive. The runner's product-input guard remains unchanged and
passes. Archive construction and gate execution do not alter the shared index,
dependency tree or product files. The final commit selects only gate paths.
The archive keeps the separate author's formal verifier bound to `17c50b6`.
The final gate source hashes match both execution receipts and working files.
[Archive provenance](artifacts/maintenance-2026-10-27-2/archive-provenance.json)
records the original and final gate hashes.

The image is `folio:ingest-impl-17c50b695a15`, ID `sha256:c4efb6fd13d3f4801fbdaf6e29f8cc201a226790973435cf8eee7eefcdc8d65f`.
Its source label matches that product commit. No image or dependency tree
is rebuilt. Two applications, private Postgres/Redis and a private local
MinIO service run in each invocation's own Compose project. No external
credentials, AWS or release stack is used.

MT56's raw-log assertion is unchanged. Sanitized excerpts show incoming
request records for `/api/invite/[redacted]/accept`; the assertion sees the
fixture credential before redaction. The required image predates the
request-log repair `7ce0ac1`. This run does not test that newer product.
The selected evidence contains no raw PAT/OAuth credential or transferred
file payload. Text scans and Kingfisher check the retained output.

### Cleanup and limits

The complete invocation reports `cleanupDone: true`. Each backend and each
final repeat has empty container, volume and network readbacks. Fresh Docker
queries find no resources for any of this author's 17 MCP projects,
including both manually cleaned interrupted attempts. Fresh binds succeed
on all MCP and user-removal fixture ports.

No process uses `/tmp/folio-ingest-maint2-gDZtTd` before removal. The named
scratch archive is removed after all runs exit and selected receipts are
saved. Readback confirms its absence. The shared dependency tree and exact
shared image remain. No worktree is created by this author. The shared
checkout remains with its coordinator.
[The final cleanup readback](artifacts/maintenance-2026-10-27-2/cleanup-readback.json)
records resource absence, free ports, archive removal and shared-input
preservation. Kingfisher and the staged repository hooks check retained
files before the gate-only commit.

The retained evidence includes complete results, source hashes, command
receipts, formal outputs, exact-byte case receipts, decoded report/export
privacy checks, store/WAL controls, safe log excerpts, failure controls and
cleanup receipts. Large duplicate HTTP streams are replaced by hash/count
summaries. No assertion result is changed during retention.

This review reads the gates, referenced designs and contracts, hand-off,
serving/publishing/removal code, the ingest migration (then 059, now
`061_content_ingest.sql`) and health. Other files in
the constructed archive remain unread by this author. The formal runner
reads its own bound files. The user-removal report records its separate
79-case runtime result. No full unit suite, current-image, deployment or
production acceptance is claimed. The shared branch `feat/content-ingest`
remains unmerged and unpushed with its coordinator.

Executor: Codex, `gpt-6.1-sol`, high effort. No subagent runs.

## Maintenance 2026-10-28 (2)

Model: `gpt-6.1-sol`, high effort, in Codex. No delegation or subagents.
Scope: `e2e/content-ingest-mcp/` only. No product code changes.

### Classification and repair

The failure is in the gate. Merge `a5997a3` replaces the internal
`buildAssistantTools` export with `openAssistantTools` and replaces
`handle.tools` with `handle.definitions`. The merge preserves the transfer
tool exclusion. The MCP tool names, schemas and credential checks remain
unchanged. The prior [result](artifacts/maintenance-2026-10-28-2/prior-results.json)
records 108 PASS, 18 RED and four HARNESS_ERROR results. MT05 and MT06 fail
on each backend before their assertions finish.

Commit `e1877d821e645fb5799d3cc4aef91daea697fd1c` repairs the probe.
It calls `openAssistantTools`, supplies its abort signal, and checks the
provider-neutral `definitions`. A positive control requires `read_page`
in that catalog. The probe also calls MCP `tools/list` and requires all
five transfer tools before it tests direct-call refusal. Every original
catalog-exclusion and direct-call assertion remains.

Raw MCP discovery cannot replace the assistant catalog check. The MCP
server registers transfer tools for those actors and refuses their calls
without a bearer credential. The assistant removes the tools before a
provider sees them. The coordinator confirmed this probe choice.

A search of every gate `.mjs` file finds no other old assistant export or
handle access. Other `.tools` reads consume the public MCP listing.
The product-import audit finds only the assistant probe; the other embedded
imports use installed SDKs. The merge changes `server/mcp/assetTransfer.ts`
only to update its ADR reference. All
15 gate modules pass `node --check`; [the static receipt](artifacts/maintenance-2026-10-28-2/static.json)
records their exit codes and the archived probe digest.

### Evidence and scope

Git history, `server/assistant/tools.ts`, its Cursor and Bedrock callers,
`server/mcp.ts`, `server/mcp/assetTransfer.ts`, the accepted design, and the
frozen MT05/MT06 rows explain the intended behavior. The brief, the prior
runtime result and the coordinator's reply confirm the repair scope.
No external issue tracker or error service is needed for this reproduced
local gate defect. The brief forbids investigator agents.

The run uses a complete `git archive` of committed gate revision `e1877d8`.
Its product build inputs equal source `f3077c95023ccf7002ed45c370d5b540d674e6af`.
The existing image `folio:content-ingest-gate-f3077c95023c` has that source
label. No image rebuild, package install, secret, push or deployment occurs.
Other product files in the archive remain unread outside the listed checks.

The first invocation stops at preflight. The shared index has a staged
migration rename, so Git reports an archived file as deleted. No container
starts in that invocation. The retry uses `GIT_INDEX_FILE` populated by
`git read-tree e1877d8` and `GIT_OPTIONAL_LOCKS=0`. The product-input check
then passes. This keeps the check intact and leaves the shared index free.

The local MT05 and MT06 receipts confirm the intended distinction. Raw MCP
lists all five transfer tools. Public, Ask and Agent catalogs each contain
`read_page` and omit all transfer tools. All five direct calls are refused.

[The rejected preflight](artifacts/maintenance-2026-10-28-2/shared-index-preflight/results.json)
and [the process sample](artifacts/maintenance-2026-10-28-2/git-preflight-sample.txt)
remain as setup evidence. An earlier launch ran before archive extraction
finished and failed before loading the runner. Neither attempt exercised a
product case. Their results are separate from the interrupted invocation.

### Receipt I/O repair

The coordinator approved a second gate repair after the long MT52 loop.
Commit `b8361cdd7530fc609abf7663c5f02927b722b967` changes only `protocol.mjs`.
Each API instance opens `http.jsonl` once in append mode. Each response still
writes the same synchronous hash-only receipt. The runner process owns the
file descriptor until exit. No assertion or case changes.

[The runner sample](artifacts/maintenance-2026-10-28-2/runner-sample.txt)
shows `node::fs::WriteFileUtf8` waiting in `uv_fs_open` and `open` during
MT52. The underlying cause of that delay is unconfirmed. The coordinator
instructed this author to keep the active archive unchanged and let both
backends finish. Later invocations use the receipt repair.

[The receipt-writer syntax check](artifacts/maintenance-2026-10-28-2/receipt-writer-static.json)
exits 0. The interrupted runtime invocation uses `e1877d8`, so it does not
exercise the new file-descriptor path. The complete rerun below verifies that path on both backends.

### Interrupted invocation and totals

Exact command, exit **1**:

```sh
GIT_OPTIONAL_LOCKS=0 GIT_INDEX_FILE=/tmp/folio-ingest-mcp-maint2-p45-AAv3iJ/archive.index GIT_DIR=<repo>/.git/worktrees/feat-content-ingest GIT_WORK_TREE=/tmp/folio-ingest-mcp-maint2-p45-AAv3iJ node e2e/content-ingest-mcp/run.mjs --source f3077c95023ccf7002ed45c370d5b540d674e6af --image folio:content-ingest-gate-f3077c95023c --port 20586 --out /tmp/folio-ingest-mcp-maint2-p45-AAv3iJ/receipts/full
```

The command runs from the archive root. The scratch index comes from
`git read-tree e1877d821e645fb5799d3cc4aef91daea697fd1c`.

Totals parsed from [the interrupted result](artifacts/maintenance-2026-10-28-2/interrupted/results.json):

| Backend | PASS | RED | PREREQUISITE-RED | HARNESS_ERROR |
|---|---:|---:|---:|---:|
| Local | 44 | 8 | 0 | 14 |
| S3 | 0 | 0 | 0 | 1 |
| Total | 44 | 8 | 0 | 15 |

Local MT05 and MT06 pass. Their [MT05 receipts](artifacts/maintenance-2026-10-28-2/interrupted/local/MT05-receipts.json)
and [MT06 receipts](artifacts/maintenance-2026-10-28-2/interrupted/local/MT06-receipts.json)
retain the catalog controls and direct-call refusals.

The eight RED rows are MT11, MT37, MT39, MT41, MT42, MT43, MT44 and MT46.
Each uses reason R1, the same formal assertion called R2 in the prior run.
[The formal receipt](artifacts/maintenance-2026-10-28-2/interrupted/local/formal.json)
records exit 2 without timeout. Its output reports source drift since
`7ce0ac1`. No formal result is made green by this repair.

During MT52, the Docker daemon becomes unavailable at
`~/.orbstack/run/docker.sock`. MT52 ends with `fetch failed`.
MT53 through MT64 cannot run their setup commands. Local cleanup cannot
read container logs. S3 setup cannot inspect the image. These produce the
15 HARNESS_ERROR results. The cause of Docker's loss is unknown.

This invocation does not establish the required zero HARNESS_ERROR result.
It does not exercise S3 MT05/MT06 or the last formal-dependent row, MT58.
The complete local and S3 gate must run again when Docker is available.
The separate TLA author's new bindings are outside this archived result.

### Interrupted-run cleanup

The interrupted runner exits with `cleanupDone` false. Docker is unavailable
at that readback. This author attempts no OrbStack restart or release action.

The owned local project is `ingest-mcp-94934-local`. Its containers, volumes
and network cannot be inspected or removed while Docker is unavailable.
The S3 project, `ingest-mcp-94934-s3`, fails before Compose startup.
Its resource absence cannot be independently queried while Docker is down.
The reused image belongs to its original author and remains untouched.

At interruption, `/tmp/folio-ingest-mcp-maint2-p45-AAv3iJ` remains for the
report-source bind mount. The recovery below removes its Compose resources
before removing that archive. No new worktree, image,
package tree, browser, watch or agent pane is created. The shared
`feat/content-ingest` worktree remains with its implementer.

### Recovery and complete rerun

The coordinator reports two OrbStack signal-11 crashes under memory pressure.
The operator approves its restart and requires Docker gate runs to be
serialized. This MCP rerun follows p43's 59-case Bedrock baseline and cleanup.
This author does not restart OrbStack or alter another gate's resources.

[The recovery cleanup receipt](artifacts/maintenance-2026-10-28-2/recovery/old-run-cleanup.json)
confirms no containers, volumes or network remain for either interrupted
project. The old scratch archive is removed after those empty readbacks.
The interrupted results above remain unchanged.

The complete rerun tests commit `8dcaf151bc3b5c32a45dc7284f46402a1ae3cebc`.
It includes the receipt writer repair and the ingest migration (then 060,
now `061_content_ingest.sql` after release merge `0386796`)
and the separately authored transfer rebind from `3746451`. Its five checked
files match Git exactly, and all 15 gate modules pass syntax checks.
Its Git index is private; `GIT_OPTIONAL_LOCKS=0` prevents optional shared
index locks. The later assistant-runtime proof commit `937c83c` is outside
this archive.

The p43 baseline and its cleanup finish before this run starts.
[The pre-start receipt](artifacts/maintenance-2026-10-28-2/recovery/prestart.json)
records no active Compose gate project. Both backends then run sequentially.


### Complete result, 2026-10-29

The run spans 2026-10-28 through 2026-10-29 in Europe/Tallinn.
The exact command below exits **0**, from the committed archive root:

```sh
GIT_OPTIONAL_LOCKS=0 GIT_INDEX_FILE=/tmp/folio-ingest-mcp-rerun-p45-nXrFSy/archive.index GIT_DIR=<repo>/.git/worktrees/feat-content-ingest GIT_WORK_TREE=/tmp/folio-ingest-mcp-rerun-p45-nXrFSy node e2e/content-ingest-mcp/run.mjs --source 8dcaf151bc3b5c32a45dc7284f46402a1ae3cebc --port 20586 --out /tmp/folio-ingest-mcp-rerun-p45-nXrFSy/receipts/full
```

The private index comes from `git read-tree 8dcaf15`. An explicit
`git update-index --refresh` updates only that index's stat cache after
preflight. The source check and all assertions remain unchanged.

The runner builds `ingest-mcp-gate:8dcaf15` once through the existing
Dockerfile, reuses it for both backends, then removes its owned tag.
The [build receipt](artifacts/maintenance-2026-10-28-2/recovery/full/local/build-1.txt) and
[environment receipt](artifacts/maintenance-2026-10-28-2/recovery/full/environment.json) record the build and image provenance.
Both backends use image `sha256:d6066e0346bb31c051128ab33187b14d3d38f7157a7164b09e23efde2b42d249` with source label
`8dcaf151bc3b5c32a45dc7284f46402a1ae3cebc`.

Totals parsed from [results.json](artifacts/maintenance-2026-10-28-2/recovery/full/results.json):

| Backend | PASS | RED | PREREQUISITE-RED | HARNESS_ERROR |
|---|---:|---:|---:|---:|
| Local | 65 | 0 | 0 | 0 |
| S3 | 65 | 0 | 0 | 0 |
| Total | 130 | 0 | 0 | 0 |

All 130 rows run: discovery and MT01 through MT64 on each backend.
MT05 and MT06 pass on local and S3, with every catalog control and direct-call refusal intact.
Both retained-record cases create the full 10,000 real sessions and pass
the global admission check. WAL-full recovery and decoded export privacy
checks also pass on both backends.

The [local formal receipt](artifacts/maintenance-2026-10-28-2/recovery/full/local/formal.json) and
[S3 formal receipt](artifacts/maintenance-2026-10-28-2/recovery/full/s3/formal.json) each record exit 0 on the first attempt, without timeout.
Each invocation passes 11 configurations, catches 60 mutants and reads
28 product bindings. Both print `in sync with f387c0ab25a2bbe345cb985807fc5066a1c3a114`.
All 18 dependent row receipts retain that sync commit and output digest.
The separate TLA rebind resolves the earlier formal drift. No case or
formal condition is weakened.

[Receipt validation](artifacts/maintenance-2026-10-28-2/recovery/validation.json) parses every JSON and JSONL file,
checks all expected row IDs, verifies the formal output digests, and confirms
both image-source labels. It also checks the MT05/MT06 controls and all
18 formal row receipts. The receipt-descriptor repair is exercised by the
complete runtime run, not only its earlier syntax check.

### Final cleanup

The runner reports `cleanupDone: true`. The
[local cleanup](artifacts/maintenance-2026-10-28-2/recovery/full/local/cleanup.json) and
[S3 cleanup](artifacts/maintenance-2026-10-28-2/recovery/full/s3/cleanup.json) each record empty owned-resource readbacks.
[Independent final readbacks](artifacts/maintenance-2026-10-28-2/recovery/final-cleanup.json) confirm no owned
containers, volumes, networks or image tag remain. All four ports bind.
The scratch archive is removed after its receipts are saved and no process
uses its path. The earlier interrupted archive is removed too.

The Docker slot is handed to p44 after both backend runs and Compose/image
cleanup. The existing shared worktree remains with p41. All commits from
this task are under `e2e/content-ingest-mcp/`. This author changes no product code.
