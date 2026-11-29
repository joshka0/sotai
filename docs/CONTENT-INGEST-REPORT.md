# Content ingest layers 1 to 4

Status: implementation complete; acceptance runs pass (see
[Verification](#verification)).
Model: Claude Opus 5.5, in Claude Code. No delegation and no subagents.
Release merge: `0386796`, with Bedrock layer 3 and page comments. The
[release source review](../tla/release-0386796-source-review.md) records the
formal refinement and per-file page-write audit. Each gate table below names
the source commit that its counts checked.
Branch: `feat/content-ingest`. Design:
[content ingest](design/content-ingest.md),
[MCP transfer](design/content-ingest-mcp-transfer.md),
[ADR 0019](adr/0019-content-ingest-upload-contract-and-mcp-transfer.md).

## Changes

| Commit | Change |
|---|---|
| `14941ee` | Layers 1 to 4: one publication service, editor attachments, the five MCP transfer tools, Markdown import from a folder and a zip. Migration `061_content_ingest.sql` (numbered 059, then 060 before release merge `0386796`). |
| `80afba2` | Reading mode: **Edit to attach files** started the upload before the editor had the page id (gate E01). |
| `b1dc671` | A file pasted on the H1 title line was dropped by the title guard after its upload (gate E05 paste). |
| `a737b75` | MT44: hashing and byte classification run before the authorization transaction, for every caller. |
| `4af3bc9` | MT42/MT43: the permit fence and the chunk read on the permit connection. MT44: transfer credentials are resolved before admission. |
| `580070d` | MT42 amendment: the detection window of a lost permit connection. |
| `d227dd7` | `putAsset` keeps its original store behavior; `publishAsset` maps store errors. |
| `1a0c437` | A store write whose permit was already lost starts no IO. |
| `c623f2a` | MT11: each transfer operation re-checks the raw PAT or OAuth token, read-only, inside its transaction. |
| `17c50b6` | The assistant's tool lists exclude the MCP-only tools; the catalog tests move to `toolCatalog.test.ts`. |
| `7ce0ac1` | Invite and share tokens no longer reach the request log (pre-existing defect on `main`, found by MCP gate MT56). |
| `1033b07`, `a70f9ea`, `d7a04c0` | The source sync commit of `verify-mcp-transfer`. |

### Layer 1: attachments in the editor

- Live edit and Source keep one pending item per file in a CodeMirror state
  field (`web/src/editor/attachments.ts`). Only the final Markdown reaches
  Yjs, in one dispatch. Positions map through every change; deleting the
  anchor cancels the item.
- Reading mode catches file drops and pastes and offers **Edit to attach
  files** (D2). A viewer sees **You need edit access to attach files**.
- The REST upload takes an optional `pageId` before one `file` and checks
  editor authority on that exact page before it reads bytes and again inside
  the transaction.

### Layer 2: MCP transfer

- `begin_asset_upload`, `write_asset_upload_chunk`, `get_asset_upload`,
  `complete_asset_upload`, `cancel_asset_upload` stage chunks in Postgres.
  Off in demo mode; not offered to the built-in assistant.
- Limits (MT3) and the lock order are the literals of
  `server/assetTransfer/limits.ts`.
- Authorization transactions serialize across replicas with advisory lock
  `(590161, 0)` and reload a stale kernel state.
- Each operation resolves the request credential before admission. Inside
  the transaction it re-checks the kernel facts: an active user and a token
  that was not revoked. Revocation is a kernel event, so the queue orders it.
- Completion takes two nonblocking advisory permits (namespaces 590162 and
  590163) on a dedicated connection. It reads the chunks on that connection,
  one chunk per read. The publishing transaction checks last that the permit
  backend still holds both locks.
- The credential re-check reads the `api_keys` row or the OAuth access
  token row. It writes nothing, so no `lastRequest` update runs under
  admission.
- A lost permit connection is detected within
  `TRANSFER_PERMIT_PROBE_IDLE_MS + TRANSFER_PERMIT_PROBE_INTERVAL_MS × TRANSFER_PERMIT_PROBE_COUNT`
  (25 s). Detection cancels the store write and drops the assembled bytes.

### Layers 3 and 4: Markdown import

- `POST /api/import/markdown`: a manifest, then folder parts or one zip.
  Every input check runs on original names before a job exists.
- A new import folder per run; each page commits with its content, version,
  kernel event, index rows and report entry in one transaction.
- Reports keep the D6 fields with `reasonCode` and `counts`.

## Verification

Totals come from each run's `results.json`.

| Check | Product commit | Result |
|---|---|---|
| `gate:content-ingest` | `7ce0ac1` (head `efcf713`) | 103 PASS, 0 RED, 0 HARNESS_ERROR. `e2e/content-ingest/artifacts/2026-10-27T23-14-53-883Z-89012/results.json` |
| `gate:content-ingest-mcp` | `7ce0ac1` (head `efcf713`) | 130 PASS, 0 RED, 0 HARNESS_ERROR, local and S3. `e2e/content-ingest-mcp/artifacts/2026-10-27T22-03-07.557Z/results.json` |
| `gate:user-removal` | head `efcf713` | 79 PASS, 0 RED, 0 HARNESS_ERROR. `e2e/user-removal/artifacts/1793138268708-21712/results.json` |
| `gate:onboarding` | head `efcf713` | 92 PASS, 0 RED, 0 HARNESS_ERROR. `e2e/onboarding/artifacts/1793143232895-44075/results.json` |
| `gate:authz` | head `efcf713` | 11394 of 11394 cases agree (seed 20261020). `e2e/authz/artifacts/report.md` |
| `tla/mcp-transfer/check.sh` | `7ce0ac1` | Exit 0; 28 product bindings read; in sync with `7ce0ac1`. |
| `npm run typecheck` | `7ce0ac1` | Exit 0. |
| `npm test -- --maxWorkers 2` | `d7a04c0` | 5323 PASS, 2 failed, 2 skipped, at load 30 to 37. Both failures are timing failures: the graph smoke (1636 ms against 1500 ms) and `brand-source.test.ts` (5000 ms test timeout). An unchanged rerun of both files passed 9 of 9 at load 18. |
| Docker build and `deploy/smoke.mjs` | `7ce0ac1` | The image runs with `deploy/vps/docker-compose.yml`; all smoke checks pass. The raw container log holds no invite or share token after requests to `/api/invite/<t>`, `/api/invite/<t>/accept`, `/api/share/<t>` and `/files/...?share=<t>`. |

### Earlier MCP gate RED results

The run on `17c50b6` (`e2e/content-ingest-mcp/artifacts/2026-10-27T18-34-50.717Z/results.json`)
had 111 PASS and 19 RED. The gate maintainer repaired the gate causes in
`efcf713`; `7ce0ac1` fixed the product cause.

| Reason | Cases | Cause |
|---|---|---|
| R1 `401 !== 200` | MT36, MT37, MT38, MT40, MT60 | Gate: the readback fetches a tree-mode `/files/` URL without credentials. The route answers 401 for a private space, as on `main`. |
| R3 `401 !== 404` | MT54 | Gate: same cause, an unauthenticated `/files/` probe. |
| R2 `expected an object` | MT45, MT55 | Gate: `success()` needs a JSON body; `DELETE /api/users/:id` answers 204, as on `main`. |
| R5 MCP 500 | MT53 (S3 only) | Not confirmed. The gate waits for `/api/health`, which does not touch Postgres, then calls MCP right after a Postgres restart. The app log of that moment was lost. |
| R4 credential in log | MT56 | Product, fixed in `7ce0ac1`. |

The user-removal gate also stopped in setup on `a70f9ea`: the new
`asset_upload_sessions` table had no fixture row. `efcf713` added it.

## Deviations

- **Staging in memory.** Markdown import keeps its input in process memory,
  not in scratch files, so no scratch file can outlive the process. A job
  holds up to 250 MiB while it runs; one import runs per instance.
- **Own zip reader.** JSZip normalizes entry names and cannot bound inflation.
  `server/markdownImport/zip.ts` reads the central directory and inflates
  with `node:zlib` under a hard output cap.
- **Test edits.**
  - `uploads.test.ts`: the tests of the removed placeholder protocol were
    deleted with that protocol. This conflicts with the rail "never delete a
    test"; the behavior they tested no longer exists.
  - `html-paste.dom.test.ts`, `paste-link.dom.test.ts`: the uploader mock
    returns the new response and receives the page id and a signal.
  - `assetMode.test.ts`, `spaceFiles.test.ts`, `content/structureRows.test.ts`:
    a local helper replaces the removed `saveAssetIntoRepo`. The route test
    reads the stored name, because equal bytes keep their first stored name.
  - `server/mcpCases/cases2_0.ts`: the tool count and the writer list include
    the new tools.
- **Not covered by a test.** The release of the assembled buffer after a
  detected permit loss can only be observed through the garbage collector.
  A probe miss without a read needs a silent network partition.
  - `toolAccess.test.ts`: the four catalog tests moved, unchanged except
    for the MCP-only exclusion, to `toolCatalog.test.ts`, because the
    commit hook refuses a grown file over 5000 tokens.
  - `assetTransfer/admission.test.ts`: the caller stub gains
    `revalidate: async () => true`.
- **Timing failures under load.** The graph performance smoke and
  `brand-source.test.ts` fail on the full suite when other agents load the
  machine. Each passed on an unchanged rerun.
- **No Bend proof.** Path containment and target selection in the import have
  no Bend model.

## Pre-existing defect fixed here

Fastify logs each request URL. On `main`, the invite token
(`/api/invite/:token`, `/invite/:token`), the share token
(`/api/share/:token`, `/share/:token.md`, `/share/:token/p/...`) and
`?share=` reached the log unredacted. MCP gate MT56 found it. `7ce0ac1`
redacts them. Sentry events, audit rows and console logs hold no such
secret: `shared/sentryScrub.ts` already strips these tokens, and audit rows
record ids only.

## Gate defects reported

These were reported with evidence and left unchanged; the gate maintainers
repaired them in the gate.

- I25: the fixture's lines after `<img ...>` form one CommonMark HTML block.
- E05: Chromium does not expose a `FormData` body that holds a `File` to
  Playwright `postDataBuffer()`.
- E08 spreadsheet and HTML: Source mode pastes `text/plain` by design.
- Cleanup: `execFileSync` read `compose logs` with the 1 MiB default buffer.
- MT13: the product's REST API also answers 404 for a child of a restricted
  parent to a space-editor grantee. The case expected the opposite.

## Cleanup

- Removed: the `ingest-impl-pg` container and its volume, the smoke stack
  `ingest-impl-smoke` and its volumes, the `folio:ingest-impl-*` images,
  `node_modules`, `data/` and the scratch files.
- `docker image prune` removed dangling images (11.39 GB).
- The gates remove their own Compose stacks (`cleanupDone: true` in each
  `results.json`).

## Parked

- Rich HTML paste still writes temporary image markers into the document.

## Fix round 1

Date: 2026-10-28. Model: Claude Opus 5.5, in Claude Code. No delegation and
no subagents. Source: the review of `7ce0ac1` (findings R01 to R12) and
operator decision R12 of 2026-10-28.

### Merge

`a5997a3` merges `main` at `88d6c71` (Bedrock assistant runtime). Both
branches had split the assistant tool catalog tests; `toolSurface.test.ts`
from `main` keeps the ingest MCP-only assertion, and the duplicate
`toolCatalog.test.ts` is removed. `main` took ADR 0016, so the ingest ADR is
now [ADR 0019](adr/0019-content-ingest-upload-contract-and-mcp-transfer.md).
Both branches added a migration numbered 059. `main`'s
`059_assistant_runtime.sql` is deployed, so the ingest migration, never
deployed, moved to 060 in that merge. Release merge `0386796` moves it to
`061_content_ingest.sql` because page comments uses 060.

### Findings

Each test failed before its fix and passes after it.

| Id | Confirmed | Fix | Failing-first test |
|---|---|---|---|
| R01 | Yes | `planPage` parses with the yielding chunked parser; the job deadline is an `AbortSignal` that stops a parse between chunks and is checked before each commit. | `convert.blocking.test.ts` |
| R02 | Yes | One import input per process (`capacity.ts`), reserved after the manifest check and before any part is read, held until the worker ends, released on every failure. | `routes.admission.test.ts` (R02) |
| R03 | Yes | `credentialHolds` checks the session row or token again, read-only, in the publishing transaction of REST upload and of import admission. | `assetUploadAdmission.test.ts`, `routes.admission.test.ts` (R03) |
| R04 | Yes | A zip entry whose declared size exceeds 50 MiB is refused before inflation; `buildManifest` refuses any larger input file. | `zip.bounds.test.ts` |
| R05 | Yes | A page's new attachments publish in its own transaction, after the kernel admitted CreatePage on its exact parent; a kernel refusal stops the job with `forbidden`. Preflight checks the destination with the kernel's CreatePage decision, so a hidden folder answers like an absent one. | `job.destination.test.ts` (R05), `routes.admission.test.ts` (R05) |
| R06 | Yes | The job keeps its root folder id, follows a move inside the space, and stops with `destination_missing` when the root is deleted or leaves the space. | `job.destination.test.ts` (R06, two cases) |
| R07 | Yes | Admission looks the retry key up inside the serialized transaction, before the busy check; a same-key start in this process waits for the holder's admission. | `routes.admission.test.ts` (R07) |
| R08 | Yes | `setSpaceAssetMode` takes the authorization queue. REST and import read the mode inside their publishing transaction; transfer completion already did. | `assetUploadAdmission.test.ts` (R08), `complete.ordering.test.ts` (R08) |
| R09 | Yes | Completion reads `held.snapshot` only after its last await before the store write. | `complete.ordering.test.ts` (R09, observed with a forced GC) |
| R10 | Yes | A definition used by an image reference is an image source: a missing local image fails the page, and an image data URL is uploaded. | `convert.references.test.ts` (R10) |
| R11 | Yes | Tree-mode URLs encode each path component. The editor encodes tree paths and formats every destination. The importer formats Markdown destinations and percent-encodes HTML attribute URLs. | `assetUploadAdmission.test.ts` (R11), `uploads.targets.test.ts`, `convert.references.test.ts` (R11) |
| R12 | Yes; operator decision 2026-10-28 | The destination is the space root or a folder where the user can create pages. Preflight answers a page, a hidden folder and an absent folder with one error, `invalid_destination`, before reading input. `GET /api/import/markdown/destinations` and the **Destination folder** picker list the allowed folders. Recorded in the [design](design/content-ingest.md#operator-decision-2026-10-28). | `routes.destination.test.ts` |

`f3077c9` fixes a defect of this round that the content-ingest gate found:
a page's node id was taken before its folders were created. The test
`job.destination.test.ts` (nested folders) failed first.

### TLA+ bindings changed

`tla/` is unchanged. A TLA+ author must review and rebind:

- `server/assetTransfer/complete.ts`, `completeUpload` callback in `inQueue`:
  the snapshot is read after the mode check and the second abort check.
  Order now: abort, expiry, ready state, mode, abort, hash, store.
- `server/content/assetFiles.ts`, `setSpaceAssetMode`: now an authorization
  transaction. The model treats a mode change as an independent loss at any
  time; the code now serializes it with publication.
- `server/auth/identity.ts`, `credentialStillValid`: a session branch. The
  transfer still passes token identities only.
- Comment-only edits (ADR 0016 to 0017) in `complete.ts`, `limits.ts`,
  `operations.ts`, `session.ts`. No bound constant changed.

### Verification

Totals come from each run's `results.json`, or the named report.

| Check | Commit | Result |
|---|---|---|
| `npm run typecheck` (tsrs) | `f3077c9` | Exit 0. |
| `npm test -- --maxWorkers 2` | `0ce198b` | 5375 PASS, 3 failed, 2 skipped (`unit.json`), at load 30 to 66. All three were timeouts: a Chromium launch in `assetServing.test.ts`, `storage.test.ts`, `brand-source.test.ts`. An unchanged rerun at load 27 to 31 passed the first two; `brand-source.test.ts` failed again in the batch (9.6 s against 5 s) and passed alone. The import tests pass on `f3077c9`. |
| `gate:content-ingest` | `f3077c9` | 103 PASS, 0 RED, 0 HARNESS_ERROR. `e2e/content-ingest/artifacts/2026-10-28T11-28-20-932Z-95303/results.json`. On `0ce198b`: 98 PASS, 5 RED, fixed by `f3077c9`. |
| `gate:content-ingest-mcp` | `f3077c9` | 108 PASS, 18 RED, 4 HARNESS_ERROR, local and S3. `e2e/content-ingest-mcp/artifacts/2026-10-28T11-32-53.208Z/results.json`. Every RED is reason R2: the formal check `tla/mcp-transfer/check.sh` exits 2 (drift), as expected until the rebind above. The HARNESS_ERRORs are MT05 and MT06: `e2e/content-ingest-mcp/probes.mjs:24` reads `handle.tools`, but since the `main` merge `buildAssistantTools` returns `{ definitions, call, close }`. Gate defect, left unchanged. |
| `gate:assistant-bedrock` | `f3077c9` | 134 PASS, 1 PREREQUISITE-RED (C15). `e2e/assistant-bedrock/artifacts/1793190959836-7724/results.json` |
| `gate:onboarding` | `f3077c9` | 92 PASS, 0 RED, 0 HARNESS_ERROR. `e2e/onboarding/artifacts/1793191274564-72901/results.json` |
| `gate:user-removal` | `f3077c9` | 79 PASS, 0 RED, 0 HARNESS_ERROR. `e2e/user-removal/artifacts/1793191623523-71006/results.json` |
| `gate:authz` | `f3077c9` | 11394 of 11394 cases agree (seed 20261020). `e2e/authz/artifacts/report.md` |
| `tla/user-removal-fence/check.sh` | `f3077c9` | Exit 2. Both models pass and all 12 mutants are caught; the exit is source drift since sync `e169d87` in six covered files. `main` is in sync; the content-ingest branch changed all six before this round, and R03 adds to `identity.ts`. Needs a model review and a new sync commit. |
| `tla/assistant-runtime/check.sh` | `f3077c9` | Exit 2. All ten configurations pass and all 23 mutants are caught; the exit is source drift since sync `c3cc007` in `server/assistant/tools.ts`. `main` is in sync; the drift is the ingest branch's MCP-only tool exclusion (`MCP_ONLY_TOOL_NAMES` with the transfer tools), which entered with the merge. Needs a model review and a new sync commit. |
| Docker build and `deploy/smoke.mjs` | `f3077c9` | Image `folio:ingest-fix1-f3077c9` with `deploy/vps/docker-compose.yml`: all smoke checks pass. |

### Open

- Rebind `tla/mcp-transfer` to the changed locations above, then rerun
  `gate:content-ingest-mcp`.
- Repair `e2e/content-ingest-mcp/probes.mjs` for the new tool handle.
- Resync `tla/user-removal-fence` with the content-ingest changes.
- Resync `tla/assistant-runtime` with the MCP-only tool exclusion in
  `server/assistant/tools.ts`.
- Rebind `tla/mcp-transfer` and the MCP gate report to the current migration
  `061_content_ingest.sql` (release merge `0386796`).
- No Bend proof for import path checks (carried over).

## Fix round 2

Date: 2026-10-29. Model: Claude Opus 5.5, in Claude Code. No delegation and
no subagents. Source: the review of `77ebd0a` (findings F01 to F07) and the
coordinator's directions. F01 follows operator option A: keep ADR 0007.

### Findings

Each test failed before its fix and passes after it.

| Id | Confirmed | Fix | Failing-first test |
|---|---|---|---|
| F01 | Yes | Publication is two steps: `storeAsset` writes the object, `publishAssetMetadata` writes the rows and holds no bytes. An import writes a page's objects before the authorization queue, under the job deadline. Inside the queue the page does only the CreatePage check, metadata rows and page rows; `statement_timeout` bounds each statement by the time left, and the deadline is checked on entry and before commit. The job checks the deadline before it records `done`. | `job.publication.test.ts` |
| F02 | Yes | Import pages are parsed whole in one `node:worker_threads` worker (`parse.ts`); the job deadline terminates it. No parse step runs on the event loop. | `convert.blocking.test.ts` (F02) |
| F03 | Yes | Transfer completion writes the object, sets `held.snapshot = null`, then runs the metadata SQL with a byte-free description. | `complete.ordering.test.ts` (F03, forced GC) |
| F04 | Yes | The preflight looks the retry key up again after a busy answer; a job is committed before it can be seen running. No queue wait (see `1fe3320`). | `routes.retry.test.ts` (F04) |
| F05 | Yes | The input holder signals same-key waiters when its admission transaction settles; the input stays reserved until the worker ends. | `routes.retry.test.ts` (F05) |
| F06 | Yes | Fixed by F02: import parses whole documents, with no chunk cuts, so a far or multiline definition keeps its image role. | `convert.references.test.ts` (F06) |
| F07 | Yes | Live edit and Reading encode each component of an index-resolved raw path (`encodeFilePath`) before they build its `/files` URL. | `web/src/markdown/attachmentUrls.test.ts` |

Unreferenced objects: a page that the queue refuses leaves its written
objects without metadata rows. `/a` cannot serve them. They accumulate only
on refusal, as for every other writer (ADR 0007, design "Publication,
retention and quota").

Gate-found defects of this round, each with a failing-first test:

- `1fe3320`: the F04 fix in `7dc6182` read the preflight in an authorization
  transaction, so a start waited behind a held page commit
  (`gate:content-ingest` J05 timed out twice, and again on an unchanged
  rerun at load 20). Test: `routes.retry.test.ts` (busy while the queue is held).
- `6a1d61a`: the parse worker was always unref'd, so an otherwise idle
  process exited before its tree arrived (seen in the built image). Test:
  `parse.lifetime.test.ts`.

Test edits: `web/src/markdown/ofm/attachments.test.ts` now expects
`src="/files/eng/Attachments/my%20pic.png"` instead of the raw space; the
same file, a stricter match. The round-1 `signal` parameter of
`parseMarkdownAstAsync` is removed; `server/markdownAst.ts` equals the merge
base again.

### TLA+ locations changed

`tla/` is unchanged; w76:p46 rebinds it.

- `server/assetTransfer/complete.ts`, the `inQueue` callback: after the
  hash check, `assetMetadata(held.snapshot)`, `await storeAsset(held.snapshot,
  permit.signal)`, `held.snapshot = null`, an abort check, then
  `publishAssetMetadata`. `tla/mcp-transfer/bindings.py:35-38` pins the old
  `await publishAsset({ asset: held.snapshot, cancel: permit.signal })`.
- `server/assetPublish.ts`: `publishAsset` is `storeAsset` then
  `publishAssetMetadata` (README rows 414, 418, 419).

### Verification

| Check | Commit | Result |
|---|---|---|
| `npm run typecheck` (tsrs) | `6a1d61a` | Exit 0. |
| `npm test -- --maxWorkers 2` | `cf0b5c0` | 5387 PASS, 0 failed, 2 skipped (JSON report), at load 17 to 33. The later commits pass their import and retry tests. |
| `gate:content-ingest` | `6a1d61a` | 103 PASS, 0 RED, 0 HARNESS_ERROR. `e2e/content-ingest/artifacts/2026-10-29T00-48-04-166Z-17822/results.json`. On `cf0b5c0`: 102 PASS, 1 RED (J05), fixed by `1fe3320`. |
| `gate:content-ingest-mcp` | `32d2b3b` (rebind by w76:p46) | 130 PASS, 0 RED, 0 HARNESS_ERROR: 65 local, 65 S3. `e2e/content-ingest-mcp/artifacts/2026-10-29T01-04-50.246Z/results.json`. The earlier run on `1fe3320` had 112 PASS and 18 RED, all formal-check rows: local exit 1 from a collision with the rebind run on shared `.run` paths, S3 exit 2 from drift before the rebind. |
| Docker build and `deploy/smoke.mjs` | `6a1d61a` | All smoke checks pass. A plain script in the built image parses through the worker and exits 0. |

## Fix round 3

Date: 2026-10-29. Model: Claude Opus 5.5, in Claude Code. No delegation and
no subagents. Source: the review of `0fe81ec` (findings G01 to G03). The
class behind G01 and G02 is unbounded work while the global authorization
queue is held.

### Findings

Each test failed before its fix and passes after it.

| Id | Confirmed | Fix | Failing-first test |
|---|---|---|---|
| G01 | Yes | `withinDeadline` (`commit.ts`) wraps the page and root transactions: `statement_timeout` is the time left; when the deadline fires, `pg_cancel_backend` cancels the running statement, and the cancel is awaited before the connection is released; the page checks the deadline between attachments and before each later step. `uniqueRelPath` allocates a tree-mode name or a page path with one query, however many candidates are taken. | `job.publication.test.ts` (G01), `assetPublish.names.test.ts` |
| G02 | Yes | Indexing takes an injected parse (`MarkdownParse`). Search text and link metadata share one parse; an import runs it in its parse worker under the deadline. `contextOf` copied a whole line once per link, so link metadata was quadratic on the main thread (152 s for 28,000 links on one line); it now takes each line's context once. | `job.parse.test.ts` |
| G03 | Yes | The index tries the percent-decoded path of a Markdown file link first, as the browser and `/files` decode it, then the path as written. | `indexV2/fileLinkIdentity.test.ts` |

The commit hook refuses growth of files over 5,000 tokens. So
`indexNewTextPages` moved from `storage.ts` to `content/newTextPages.ts`,
and index phase 1 (`indexPageMeta`, `writePageMeta`) from `indexV2/store.ts`
to `indexV2/pageMeta.ts`. Callers import the new modules directly; both old
files shrank.

Remaining bounded waits inside the page transaction: the Redis space lock
waits at most 5 s and does not take the job signal.

### TLA+ locations changed

`tla/` is unchanged by this round. w76:p46 rebound `tla/mcp-transfer` to
`628c348` in `bba8f49`: `commitPage` returns `withinDeadline(...)`, which
wraps `store.transaction`.

### Verification

| Check | Commit | Result |
|---|---|---|
| `npm run typecheck` (tsrs) | `628c348` | Exit 0. |
| `npm test -- --maxWorkers 2` | `628c348` | 5393 PASS, 0 failed, 2 skipped (JSON report), at load 14 to 26. |
| `gate:content-ingest` | `628c348` | 103 PASS, 0 RED, 0 HARNESS_ERROR. |
| `gate:content-ingest-mcp` | `bba8f49` | 130 PASS, 0 RED, 0 HARNESS_ERROR: 65 local, 65 S3. `e2e/content-ingest-mcp/artifacts/2026-10-29T04-11-38.907Z/results.json` |
| Docker build and `deploy/smoke.mjs` | `628c348` | All smoke checks pass; the parse worker runs in the built image. |
