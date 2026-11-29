# Content ingest gate baseline

Date: 2026-10-27. Branch: `feat/content-ingest`.
Product baseline: main `9bba5bb9e75175aaa33fd8493be7b564a6ae8b08`.
Branch HEAD during the run: `7b383d400b5c0ccf8f957fc3a4b056342868ef30`.
Only design documents differ from main in that HEAD. Product paths have no diff.

## Result

The baseline is RED for missing content ingest behavior. It is not an acceptance
result for a later implementation. No product source, test or deployment changed.

| Status | Cases |
|---|---:|
| PASS | 0 |
| RED | 17 |
| PREREQUISITE-RED | 86 |
| HARNESS_ERROR | 0 |
| Total | 103 |

These totals are parsed from the final `results.json`, not from console output.
The checked-in [baseline receipt](baseline-results.json) preserves each case id,
status, source hashes, image identity and totals. Its `fullReceipt` field names
the retained full receipt with errors and evidence references.

Reproduce the image and run:

```sh
docker build --label folio.gate=content-ingest \
  --label folio.source=9bba5bb9e75175aaa33fd8493be7b564a6ae8b08 \
  -t folio:content-ingest-gate-9bba5bb .
npm run gate:content-ingest -- --image folio:content-ingest-gate-9bba5bb
```

Run that build on the baseline product source. The prebuilt-image check refuses
a mismatch in product paths or the lockfile. A normal `npm run gate:content-ingest`
builds the current checkout instead.

The final command exits `1`, which means product RED. Image build exits `0`.
Node syntax checks pass for every new `.mjs` file. This gate changes no TypeScript;
no TypeScript compiler, full product suite or release build is claimed here.
The repository Dockerfile does run the production web build and SDK native check.

## Observed product failures

| Checks | Observation |
|---|---|
| A04, A05 | REST returns 201 for a hidden restricted-page context or a page where the caller is only a viewer. |
| A06 | REST returns 201 when page context belongs to another space. |
| A07 variants | REST returns 201 for local, folder and missing page contexts. |
| A12 | REST accepts duplicate `pageId` fields. |
| E01 variants | File drop is not cancelled on Reading text, image, padding or a rendered table cell. |
| E03 | Reading ignores the supplied file clipboard item and offers no Edit action. |
| E02 | The read-only Reading document leaves file events uncancelled. |
| E05 variants | Live edit and Source send uploads without the page id. |

Reading evidence records `prevented: false` and `uncancelled: true` in Chromium.
This proves that the handler leaves the default action enabled. Synthetic browser
events do not prove an OS file manager's actual navigation behavior.

## Missing prerequisites

| Product prerequisite | Blocked cases |
|---|---:|
| Valid folder request to `/api/import/markdown` returns 404 | 64 |
| Committed shared upload response schema is absent | 13 |
| Named local pending/retry upload items are absent | 7 |
| Space menu has no **Import Markdown** action | 2 |

A valid positive request establishes each missing prerequisite. Missing import
routes never count as passing archive or permission refusals. Conversion, archive
resource checks and restart checks remain unreached against this baseline.

## Evidence and calibration

- Full run: `artifacts/2026-10-27T12-47-12-305Z-3971/results.json`.
- HTTP receipt: `http.jsonl` in that directory. It records statuses, lengths and hashes, without cookies or file bodies.
- Browser evidence: 20 screenshots and 20 Playwright traces in that directory.
- Image id: `sha256:a433c89f1392aa337f7e8d5f04bbfd9107d830edbf0445f77a98cc387a12a1c0`.
- Image source label: `9bba5bb9e75175aaa33fd8493be7b564a6ae8b08`.
- Positive zip fixtures round-trip through JSZip in stored and deflated form, with CRC checks.
- CRC-32 fixture generation matches the standard `123456789` vector, `cbf43926`.
- Unsafe original names remain in generated archive bytes.
- All 103 selected cases finish on the first attempt. No timeout is classified as a product failure.
- The setup memory receipt reads the app cgroup successfully. Archive memory bounds remain unexercised because the route is absent.

The first smoke run found a fixture error: invitation acceptance returns 201,
while the draft expected 200. The HTTP adapter now expects the existing 201.
That smoke receipt remains under `artifacts/2026-10-27T12-30-42-196Z-17684/`.
The next smoke run and the final run have zero gate errors. No product behavior
was changed to repair the fixture.

## Contract and coverage limits

The [contract](CONTRACT.md) names the route, multipart manifest, report keys,
reason codes and UI controls where the approved design leaves an observable open.
The [mapping](FAILURE-LIST.md) classifies all 156 failure rows. It identifies
partial coverage and unautomated cases by id. This is a selected runtime gate,
not proof of every clause in that broader failure list.

Layer 2 is outside this gate: M01–M15, and the MCP/OAuth-only clauses A10, A11,
and A14. The separate MCP gate owns its later accepted transfer contract.
Layer 5 is outside this gate: R02 and Confluence-specific clauses. U26 is deferred
by D5. No MCP or Confluence test is weakened or removed here.

Remaining release evidence includes credential/removal races, the complete
publication lock order, S3, storage faults, all clipboard types, binding faults,
full accessibility checks and derived-view ACLs. The mapping gives the exact
row limits. Parser deadlines and all inclusive maximum positive imports still
need execution evidence. Unreached assertions need calibration against the real
implementation by the independent gate author.

No Bend, TLA+, production, AWS, OrbStack release or human acceptance
claim follows from this run. HANDOFF and the changelog remain unchanged because
the task authorizes gate code only and implements no product behavior.

## Cleanup

`cleanup.json` records no containers, volumes or networks with the final run's
private project label. All earlier smoke stacks also have cleanup receipts.
The database, assets, job data and injected faults lived in those removed volumes.
The run creates no worktree and no host `data/` or `web/dist/`.

The final handoff records host dependency and image cleanup after the MCP gate
author releases the shared baseline image. Browser receipts are retained evidence,
not scratch. No branch is pushed.


## Maintenance 2026-10-27

The maintenance brief limits changes to this gate. The implementer works on
product code in the same branch. No product assertion is deleted or skipped.
The gate still selects 103 cases. These repairs do not change its contract.

### Claim checks and changed lines

| Claim | Finding and evidence | Change and reason |
|---|---|---|
| I25 fixture | Confirmed. The Markdown parser puts every line after `<img>` into one HTML block until a blank line. The old fixture has no parsed links. The design requires parsed targets to reject active schemes and `file:` URLs. | `conversion.mjs:23` adds one blank line after the script. The safe, remote and unsafe Markdown targets now reach the link parser. All attachment, scheme and DOM assertions remain. |
| Four E05 requests | Confirmed. Chromium omits the body from an ordinary request event when FormData contains a binary PNG File. A passive route handler exposes the same bytes received by an independent HTTP server. Both fetch and XHR reproduce this distinction. `web/src/editor/attachments.ts:34-38` sends page context before the file. | `browser.mjs:96-100` captures the intercepted body and continues the original request without a body override. Lines 105-107 classify absent capture as a gate error, decode the captured body, and retain the page-context assertion. Line 108 also requires page context before the file. Line 109 records byte length and hash without cookies or file bytes. The one-request, HTTP 201, H1 and one-insertion assertions remain. |
| E08 spreadsheet and HTML | Confirmed as mode-selection defects. The contract asks to preserve paste precedence, not to add rich conversion to Source. The design's Editor uploads section and failure row E08 preserve existing formatting behavior. `main:web/src/editor/uploads.ts:299-300` declines rich conversion in Source. `web/src/editor/html-paste.dom.test.ts:230` states the same distinction. | `editor-lifecycle.mjs:58` selects Live edit when the case contains HTML. Plain Markdown stays in Source. Expected table/bold Markdown, zero uploads and absence of an attachment name remain unchanged. Reading cannot insert text without an edit action under D2. No contract decision is needed. |
| Cleanup ENOBUFS | Confirmed. The supplied run ends with `spawnSync docker ENOBUFS`, and `Stack.docker` uses the default 1 MiB buffer for app logs. | `stack.mjs:40` raises the capture limit to 64 MiB. Lines 71-75 put Compose removal in `finally`, so a log-capture error still removes the owned containers and volumes. The log is still redacted. Resource checks and the cleanup receipt remain. |

All changed executable lines belong to the four changes above. No route,
contract, product source, product test, dependency, schema or formal model changes.
Git blame attributes the original gate lines to `1c40085`.

### Calibration

Before the edits, an independent Node HTTP receiver and the pinned Chromium
received a 359-byte multipart body for a PNG File. For fetch and XHR, the
ordinary request observer returned null. With passive routing, both the route
observer and request observer returned all 359 bytes. Each buffer equaled the
receiver's bytes. The route did not set or replace any request body.

Before the fixture edit, `unified` with `remark-parse` found zero links in I25.
With the single blank line, it found `https://example.com/docs`,
`javascript:alert(1)` and `file:///etc/passwd`. The unsafe targets are now real
links. This calibration imports no product module.

The repeated calibration retains its script and receipt under
`artifacts/maintenance-2026-10-27/`. Reproduce it with:

```sh
node e2e/content-ingest/artifacts/maintenance-2026-10-27/calibration.mjs
```

### Run and cleanup

The full run exits `0`. Totals parsed from its final `results.json` are:

| Status | Cases |
|---|---:|
| PASS | 103 |
| RED | 0 |
| PREREQUISITE-RED | 0 |
| HARNESS_ERROR | 0 |

Receipt: `artifacts/2026-10-27T16-55-01-211Z-22484/results.json`.
All 103 cases finish on the first attempt. No timeout needs a rerun.
The receipt records command exit codes and uptime samples.
The exact command is:

```sh
npm run gate:content-ingest -- --image folio:ingest-impl-b1dc6716e60b --port 5437
```

The reused image has source label
`b1dc6716e60bcd497f68251b890f704b384d7116` and image id
`sha256:324a699a4f86e9b3c4166b2a70da674a842d4a5005ec84020f7a854ce324feee`.
The gate verifies that the image matches the current product inputs. It uses
its own randomly named Compose project. The checkout HEAD at run start is
`ec5a7a7e5592d6f01955d2ca5d5966d7b226e9fb`; its product inputs match the image.
Later uncommitted MT44 product work is outside this result. The coordinator
will rerun every gate on the final implementation at acceptance.

`cleanup.json` records no remaining containers, volumes or network for
`folio-ingest-gate-22484-e09f225a`. `cleanupDone` is true. Private data and
injected faults are gone. App logs retain 969,962 bytes after redaction.
The syntax checks for all four changed `.mjs` files and `git diff --check` pass.
No product typecheck, release build, formal proof or deployment is claimed.

This task created no worktree or image and installed no dependencies. The
implementer owns the shared image and `node_modules`, which existed on entry.
Its MCP gate still uses them. The implementer has been told that this task's
last gate ended and that it can clean them after its own use. Run receipts,
screenshots, traces and the calibration are retained as requested evidence.
No branch is pushed. Product edits in the shared tree belong to the implementer
and are excluded from this commit.
