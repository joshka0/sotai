# OCR acceptance gate report

Date: 2026-10-25. Branch: `feat/ocr-gate`.
Product baseline: `b52f7cfbcaa2a2e63a73ace9ef07dcc4dcc31ebd`.

## Result

`npm run gate:ocr` exits 1 as expected on the pre-OCR product.
All 18 content items have executable cases. D2 has three cases, for 20 results.
The final run has **20 RED, zero HARNESS_ERROR, zero BUDGET**.
Every case stops at `read_page missing valid ocrStatus (got undefined)`.
The run takes 20,805 ms within its 1,200,000 ms budget.

This proves that the gate reaches the real app and detects the absent OCR interface.
It does not prove later OCR, authorization, replacement, outage or recovery behavior.
Those assertions cannot run until the product supplies OCR.
No product source, existing gate, failure-list item or ADR was changed.
No agent was delegated work. No branch was pushed.

## Delivered

- `npm run gate:ocr`: O1–O5, C1–C6, A1–A2 and D1–D5.
- `npm run gate:ocr -- --regressions`: R1–R5, with a fixed 60-minute budget.
- `CONTRACT.md`: MCP `ocrStatus`, `ocrText`, `ocrError`, page markers and `OCR_MAX_PAGES`.
- Private Postgres, Redis and MinIO, plus the real source server.
- Ports 5097, 5697, 6597 and 5997, separate from the content-layer gate.
- Generated image-only, multi-page, text, corrupt, encrypted, over-cap and Office fixtures.
- Fixture words, table numbers, page counts and SHA-256 hashes in the saved manifest.
- Tesseract calibration, PDF.js text-layer checks and real password-protection checks.
- REST and HTTP MCP observers, app-issued PATs, asset bytes and read-only Postgres evidence.
- Reports, source snapshots, hashes, traces, process IDs and cleanup receipts.
- Process and database faults only after an observed OCR `running` state.
- Owned-resource cleanup on normal exit, interruption and budget expiry.

The gate copies the existing stack rules and command observers.
It imports the existing strict suite-result judge. The original helper folders are unchanged.

## Verification

| Command or control | Result |
|---|---|
| `node_modules/.bin/tsrs -p e2e/ocr/tsconfig.json --noEmit` | PASS |
| `npm run typecheck` | PASS; tsrs only |
| `npm run gate:ocr` | Expected RED; 20 RED, zero HARNESS_ERROR |
| `npm run gate:ocr -- --regressions --only R3,R4` | R3 PASS; R4 RED |
| Final focused R3 invocation | PASS |
| Occupied-port control | PASS; refusal preserves the listener |
| Normal document REST/MCP search control | PASS |
| MinIO write/read/delete control | PASS |
| Original PDF download, page route, files route and MinIO bytes | PASS before OCR |
| Protected product, gate, failure-list and ADR diffs | Empty |
| `git diff --check` | PASS |

R4 runs seven model configurations and catches 19 mutants.
It exits 2 at the code-binding check because `server/assets.ts` changed after sync commit `15b243b`.
This is a baseline failure. This task does not change the model or its binding.
R1, R2 and R5 are implemented but not run. The complete regression mode is not claimed green.
The suite runner explicitly supplies private S3 settings and creates its bucket before invocation.
This final regression isolation change passes tsrs; it does not change the content checks.
R3 preserves the baseline tests and records their full diff for independent review if they change.

## Evidence

Final receipt: `artifacts/1792950424279-46173/results.json`.
Final receipt SHA-256: `e28d4563b91fcbc81746f1beb538ba842485d35404bc6b74c05605e7eab2787e`.
Full scenario results: [report.md](report.md).
The final run folder also holds `sources.json`, `fixtures.json`, calibration text, `trace.jsonl` and `server.txt`.
The R3/R4 receipt is `artifacts/1792950063111-11909/results.json`.
The port refusal receipt is `artifacts/port-refusal.json`.
Generated binary fixtures are removed after cleanup. Text evidence remains local under the ignored artifacts folder.

## Harness repairs and cleanup

The first preflight failed because ImageMagick had no Helvetica alias.
The gate now uses the installed macOS Arial font file.
Two Compose preflights failed because an unquoted tmpfs option split at its comma.
The option is now quoted. The failed-run receipts remain as diagnostic evidence.
One failed Compose start created two containers after `down` returned.
Those named containers and their volume were removed after ownership inspection.
The stack now reaps and checks its project labels after `down`.

The final run removes its server, three containers, Postgres volume, network and `data/`.
A final Docker listing finds no OCR-gate or OCR-smoke resources.
No other agent's OCR development containers were touched.
The assigned worktree and requested evidence remain for the coordinator.
The dependency tree installed for this task is removed after verification.
