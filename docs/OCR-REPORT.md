# PDF OCR layer 1

Status: implementation and all review fixes are complete. OCR content passes
20/20; R1, R4 and R5 pass. R3 has independent coordinator approval. R2 passes
all assertions but retains a load-related cleanup-hook failure, with three
successful isolated controls approved by the coordinator.

## Behavior

Migrations 056 and 057 store OCR per `(page_id, blob_sha256)`, with status,
engine, text, safe error, timestamps, attempt count and deadline. Upload,
replace and version restore enqueue after commit. Startup and 60-second
sweeps recover missing and interrupted work. One in-process worker renders
PDF pages with Poppler and reads them with English Tesseract.

Each page starts with `--- page N ---`. The default page cap is 50; the gate
sets 8. A job gets at most three claims within 80 seconds from its first
claim. Each parser command has a 20-second wall limit. The page cap is a
maximum, not guaranteed capacity within the deadline. Invalid, encrypted and
over-cap PDFs fail. Transient errors can retry within the remaining budget.
A missing asset or persistent publication error cannot be reclaimed forever.

Publication locks the content row and checks the live flag, blob and PDF kind.
OCR text and the search index commit together. Other binary index writers
retain the current blob's text. OCR changes neither PDF bytes nor page revision.
The existing page role check protects search and MCP reads. Public/shared
non-document previews retain their generic descriptions.

MCP returns `ocrStatus`, `ocrError`, at most 32,768 UTF-16 units of `ocrText`,
`ocrTruncated`, and the content-is-data note. Search keeps the full stored text.
Terminal failures do not restart on every sweep; a new blob gets a new job.
See [ADR 0010](adr/0010-ocr-for-pdf-file-pages.md) and
[ADR 0011](adr/0011-ocr-processing-bounds.md).

## Current checks

| Check | Result and evidence |
| --- | --- |
| `npm run typecheck` | Passed with tsrs after the scratch-token fix. `artifacts/ocr/` retains command logs. |
| OCR content | 20/20 passed after all runtime changes. `e2e/ocr/artifacts/1792963989430-19144/results.json`. |
| R1 | All seven gates passed: content-layer23, authz, authz-http, sockets, offline IDs, sign-in and export. `e2e/ocr/artifacts/1792961575173-96916/results.json`. |
| R2 | 5,251 assertions pass; two existing tests skipped; zero unhandled errors. The strict gate is RED for one 10-second cleanup-hook timeout. Receipt: `e2e/ocr/artifacts/1792964238223-49727/results.json`. Isolated controls pass; see below. |
| R3/R4/R5 | R4 and R5 pass. R3 reports `PREREQUISITE-RED` because the runner cannot supply independent review; the coordinator supplied it. Receipt: `e2e/ocr/artifacts/1792966423600-52810/results.json`. |
| Focused OCR tests | Ten review regressions passed. The later PID-reuse case also passed; all eight worker tests pass together. |
| Focused form tests | 31 tests across four files passed, including unchanged cancellation tests. |
| OCR model | 5,528 distinct states pass; all seven mutants are caught. `1d3fea2` binds the model to `1f1c6e1`. |
| Linux containment | Parser aborted under its memory limit; server remained healthy. See the receipt below. |

R1 ran at `e1905e7`. At the coordinator's direction, the isolated scratch-token
fix followed R1. It changes no job, authorization or publication transition.
The worker suite, type check, OCR model and all 20 OCR content cases passed
again after that fix. The earlier standalone content-layer23 run also passed
all 81 cases: `e2e/content-layer23/artifacts/results-1792950765972-29669.json`.

The final page-write-order model passes seven instances and catches all 19
mutants. Its first post-review invocation rejected a stale binding for
migration 057 after all model checks passed. That migration only adds OCR
retry fields and an index. Commit `2aea0f8` updates the binding after source
review; no model property changed. The OCR model now includes pending/running/done/
failed outcomes, running-row recovery, bounded attempts, separate kind and
identity checks, and an old worker retained across delete/restore. Its checker
reads the attempt bound from production code. The mutants remove the blob,
live, identity, kind or retry fence, publish failed text, or omit recovery.
This is a finite safety check, not a liveness proof. SQL execution, elapsed
deadlines, OCR accuracy, resources and ACLs use runtime checks. One process
per database and `Recreate` remain assumptions.

## Review and regression tests

The Claude Sonnet 5.5 source review is preserved unchanged in
[OCR-REVIEW.md](OCR-REVIEW.md), commit `1da308d`. Its SHA-256 is
`e3cb46ddba14bcbb10de2ec67a12c5ddf77570f717ccd65844513bf4eb2982fb`.
It found no authorization bypass or stale/wrong-page publication. All eight
findings are addressed: preview disclosure, finite retries, transient errors
and safe messages, child resources/environment, deadline documentation,
idle sweeps, scratch cleanup, and bounded MCP output.

The coordinator approved every new test file for R3 on 2026-10-25:

| File | Evidence and approval |
| --- | --- |
| `server/filePageDownload.test.ts` | `09e6858`: all four extension/header/byte cases failed first, then passed. Approved by the coordinator. |
| `server/ocr/metadata.test.ts` | `0acaf26`: six Unicode-separator cases failed first, then passed. The added LF/CR cases at `15a3a0f` already passed; all 12 pass in the focused run. Approved by the coordinator. |
| `web/src/forms/FormRenderer.requiredFocus.test.tsx` | `82632ec`: both mounted-frame cases failed on missing `CSS.escape`, then passed. Approved by the coordinator. |
| `server/ocr/presentation.test.ts` | `0a0a281`: public/share previews and missing MCP bounds/flag/note failed first. Both cases pass. Approved by the coordinator. |
| `server/ocr/processLimits.test.ts` | `0a0a281`: real tools inherited secret variable names and unlimited CPU/file limits. The fixed launcher passes. Approved by the coordinator. |
| `server/ocr/worker.test.ts` | `0a0a281`: all seven original cases failed first, then passed. The added PID-reuse case at `4372272` also failed first; all eight pass. The coordinator approved both versions. |

The download regression covers attachment responses (`download=1`). Inline
and attachment responses share the same filename construction; only the
disposition token differs. No separate inline path needed another case.

Metadata regression PDFs contain forged `Pages` and `Encrypted` fields in
titles, separated by U+2028, U+2029, LF or CR. The parser accepts only exact
LF records, one field of each kind in the fixed order, with whole-value
validation. The tests use real Poppler and Tesseract, with no output mocks.

The form error occurred when a mounted RAF ran in jsdom without `CSS.escape`.
`f4f0a89` already cancelled RAF on unmount. The fix retains that cancellation
and finds the field by its literal data value. Existing tests are unchanged.
The two worker spies inject transient/persistent errors only. No existing
test was removed, skipped, loosened or given a longer timeout. The coordinator
explicitly approved a 20-second timeout for the newly added metadata file,
because its loaded-host case had exceeded the 5-second default. All assertions
remain unchanged. Calibration measured a 1.207-second slowest case at load
38→36. A first 4-second choice was tighter than the failed default; the
coordinator replaced it with 20 seconds. All 12 cases pass with the final
limit at `1f1c6e1`, and tsrs passes. Evidence: `metadata-calibration.json`,
`metadata-timeout-20s.json` and calibration load records in `artifacts/ocr/`.

Scratch directories now contain a PID and a random process-instance token.
Cleanup removes dead owners and prior tokens for its own reused PID. It keeps
the current token, other live processes, symlinks and unknown names. The
PID-reuse regression checks both removal and preservation of file contents.

## Linux containment and image size

Children receive PATH, LC_ALL, OMP_THREAD_LIMIT and optional TESSDATA_PREFIX,
with no server credentials. The fixed launcher sets CPU time to 20 seconds
and file size to 131,072 shell blocks. Linux also limits address space to
524,288 KiB. macOS rejects address-space limits; CPU/file limits apply there.
The coordinator rejected a separate macOS memory watchdog. The pod memory
limit is the outer bound.

A fresh private Linux container first completed the text-PDF control. All
three parsers reported the expected limits and no server secret variable
names. A 16,763-byte Flate PDF expanded to 16 MiB of graphics-save operations.
`pdftoppm` aborted with exit 134 and `std::bad_alloc`. The job failed on attempt
one with `pdftoppm could not process this PDF`. All six health samples passed.
The server stayed running, the container was not OOM-killed, and the failed
PDF downloaded byte for byte. The outer test-container limit was 1 GiB.

Receipt: `artifacts/ocr/containment/receipt.json`. The directory retains the
executable `make-bomb.mjs` and `check.mjs`, plus per-tool limit, stderr and exit
records. Command: `node artifacts/ocr/containment/check.mjs`, against the fresh
private `folio-ocr-review-app` on port 5098. That container is removed.
The containment image was `9095d5760f55`; the only later runtime change is
scratch ownership. The child launcher is unchanged.

Both final comparison builds used the same source after the token fix:

| Image | Bytes |
| --- | ---: |
| Without OCR packages (`0f3a44a76980`) | 1,236,962,791 |
| With OCR packages (`ec3f5e971087`) | 1,279,272,037 |
| Added | 42,309,246 |

The added packages are `tesseract-ocr`, `tesseract-ocr-data-eng` and
`poppler-utils`. The baseline already contains `llvm22-libs`; `apk info -r`
identifies Mesa as its dependent. OCR did not introduce LLVM. No cloud OCR
service or npm dependency was added. Host Poppler was installed through
`sfw brew install poppler` for the source gate; Tesseract was already present.

## Earlier failures and revised load plan

- The first combined regression run reached its 60-minute budget during R2.
  Six R1 gates passed. Export assertions passed, but the shared observer
  rejected the receipt directory. The gate author fixed that path in
  `a34c94f`, which was merged without editing gate source. Receipt:
  `e2e/ocr/artifacts/1792951958808-48934/results.json`.
- The next R1 split passed all seven gates. Receipt:
  `e2e/ocr/artifacts/1792956379040-93005/results.json`.
- The loaded R2 run passed 5,236 tests, failed two, skipped two existing tests,
  and recorded one unhandled form error. The graph measured 455 ms for the
  space query and 1,723 ms for the local query, over its unchanged 1,500 ms
  bound. One metadata case reached the default 5,000 ms limit. The form bug
  was reproduced and fixed separately. Receipt:
  `e2e/ocr/artifacts/1792958534484-30822/results.json`.
- The first R3/R4/R5 split reported the R3 review prerequisite, passed R4, then
  failed during Alpine extraction of `libLLVM.so.22.1` with an I/O error.
  No app container started. Later builds succeeded. Receipt:
  `e2e/ocr/artifacts/1792959783022-68256/results.json`.
- One focused finish-error test hit its unchanged 20-second poll limit under
  load. It then passed alone in 8.26 seconds, and the full ten-test review
  set passed in 31.21 seconds. No assertion or timeout changed.
- The first preview-test draft expected uppercase in a normalized filename.
  That fixture expectation was corrected before the product fix. The corrected
  test then failed on both OCR disclosures. Its red/green logs are retained.

The coordinator first requested quiet reruns below load 16 and a measured
metadata timeout. On 2026-10-25, the coordinator replaced that plan: run R2
and R3/R4/R5 immediately. Conditional graph/metadata reruns below load 64
were unnecessary: both passed in final R2. Graph measured 339 ms and 1,055 ms;
all 12 metadata cases passed with the then-default timeout. The later explicit
20-second metadata limit follows the coordinator's direct instruction.
Load samples for final R2 are retained in `artifacts/ocr/final-r2-load.jsonl`.

The coordinator waived a separate content-layer23 regression invocation;
OCR regressions cover the same gates, suite and model. The running OrbStack
release and its port-forward were not changed. Final cleanup is recorded below.


## Export cleanup control

Final R2 had no failed assertions and no unhandled errors. Its existing
`rasterizeSvg.test.ts` afterAll hook exceeded 10 seconds while closing the
browser/server. The branch changes neither export code nor Chromium. At the
coordinator's request, the unchanged file ran twice alone on this branch and
once from main `1362615e889860b6add838b39556466213c44bde`:

| Run | Result | Seconds | One-minute load, before → after |
| --- | --- | ---: | ---: |
| OCR 1 | 4/4 and cleanup pass | 26.75 | 156.9 → 135.1 |
| OCR 2 | 4/4 and cleanup pass | 22.97 | 197.8 → 223.2 |
| Main control | 4/4 and cleanup pass | 25.34 | 171.3 → 165.2 |

The coordinator authorized treating this as a load failure when the isolated
OCR runs passed. The strict R2 RED receipt is preserved; it is not relabeled.
`artifacts/ocr/export-ocr-1.json`, `export-ocr-2.json` and `export-main.json`
have separate load, exit-code and command logs. No existing test or timeout
changed. These are individual test-run observations, not speedup claims.

The main control used a tracked-source archive and the identical dependency
lock. Its export source, test and Vitest configuration match this branch.
No main worktree changed. Files outside the export test scope were not reviewed.
An extra invocation initially collected the nested archive as well; that
receipt is retained as `export-extra-collection.json`. The archive was moved
outside the worktree, then the exact OCR file and main control ran separately.
The temporary archive is removed.

## Delivery and cleanup

Implementation: Codex, GPT-6 Astra, high effort. The coordinator supplied the
Claude Sonnet 5.5 source review. No coding work was delegated.

Cleanup is complete. All private OCR containers, volumes, networks and owned
images are removed. The temporary main snapshot, OCR scratch directories,
local test data, `web/dist` and the installed `node_modules` tree are removed.
All 71 temporary command files are archived under `artifacts/ocr/logs/` with
a size manifest; their `/tmp` originals are removed. `artifacts/ocr/cleanup.json`
records the empty scratch/data/build inventory. Gate receipts and proof logs
remain for review. Reinstall through `sfw npm ci` before repeating npm checks.

`wt mine` reports no owned worktree. The coordinator-owned `feat/ocr` checkout
is retained with its evidence. The branch remains unmerged and unpushed.
No release, port-forward, foreign process or foreign data was removed.
The only change under the protected OCR gate directory is its generated
`report.md`; gate source is unchanged. The diff adds six test files and
modifies no pre-existing test file.
