# OCR acceptance gate

Run from this worktree:

```sh
npm run gate:ocr
npm run gate:ocr -- --regressions
node_modules/.bin/tsrs -p e2e/ocr/tsconfig.json --noEmit
```

Use `-- --only O1,C2` for a content subset.
Use `-- --regressions --only R3` for a regression subset.
Each full mode checks that every failure-list item has an executable case.

You need Node 24 or later, Docker Compose, ImageMagick, Tesseract with English data, and macOS Swift/PDFKit.
The gate generates all fixtures. It calibrates scan words and numbers with local Tesseract.
PDF.js verifies page counts, the absence of a scan text layer, and real password protection.
These host tools generate and inspect fixtures. The server must supply its own OCR engine.

The private ports are HTTP 5097, Postgres 5697, Redis 6597 and MinIO 5997.
The stack refuses occupied ports, an existing `data/`, or an existing `.env`.
It does not stop another process or read your local credentials.
Existing regression gates retain their own port refusal rules.
They can refuse if another agent runs the same existing gate at the same time.

The content runner starts the real `server/index.ts` with private Postgres 17, Redis 7 and MinIO.
R5 checks the built container separately.
The runner copies the content-store stack rules and imports its strict suite-result judge.
The original helper folders stay unchanged.

Each run writes `report.md` and `artifacts/<run>/results.json`.
The run folder holds observer source, source hashes, fixture ground truth, calibration text, HTTP/MCP traces and logs.
Generated fixture binaries are removed after cleanup.
No PAT, session cookie or credential value is written to the receipts.
`RED` means a failed product assertion. `HARNESS_ERROR` means setup or observation failed.
`PREREQUISITE-RED` is not a pass. `BUDGET` means the selected work did not finish.
Read the item and scenario rows, not only the totals.

On normal exit, interruption or budget expiry, the runner stops its server and child commands.
It removes its containers, volumes and data.
R5 removes its image tag and smoke container.
Regression command logs retain generated reports before the runner restores their original bytes.
