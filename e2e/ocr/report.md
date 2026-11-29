# OCR gate run

Source: `1d3fea227ae7b1fc00102bc27aee59778538b386`. Baseline: `b52f7cfbcaa2a2e63a73ace9ef07dcc4dcc31ebd`.

Reproduce: `npm run gate:ocr -- --regressions --only R3,R4,R5`.

Started: 2026-10-25T22:13:43.602Z. Elapsed: 56238 ms. Budget: 3600000 ms.

Results: {"PASS":2,"RED":0,"PREREQUISITE-RED":1,"HARNESS_ERROR":0,"BUDGET":0}. Cleanup complete: true.

Receipt: `artifacts/1792966423600-52810/results.json`. Sources, HTTP/MCP traces, fixture manifest and server log are in that folder.

| Item | Selected | Finished | Result |
|---|---:|---:|---|
| O1 | 0 | 0 | NOT RUN |
| O2 | 0 | 0 | NOT RUN |
| O3 | 0 | 0 | NOT RUN |
| O4 | 0 | 0 | NOT RUN |
| O5 | 0 | 0 | NOT RUN |
| C1 | 0 | 0 | NOT RUN |
| C2 | 0 | 0 | NOT RUN |
| C3 | 0 | 0 | NOT RUN |
| C4 | 0 | 0 | NOT RUN |
| C5 | 0 | 0 | NOT RUN |
| C6 | 0 | 0 | NOT RUN |
| A1 | 0 | 0 | NOT RUN |
| A2 | 0 | 0 | NOT RUN |
| D1 | 0 | 0 | NOT RUN |
| D2 | 0 | 0 | NOT RUN |
| D3 | 0 | 0 | NOT RUN |
| D4 | 0 | 0 | NOT RUN |
| D5 | 0 | 0 | NOT RUN |
| R1 | 0 | 0 | NOT RUN |
| R2 | 0 | 0 | NOT RUN |
| R3 | 1 | 1 | PREREQUISITE-RED |
| R4 | 1 | 1 | PASS |
| R5 | 1 | 1 | PASS |

| Item | Scenario | Result | Evidence and first failure |
|---|---|---|---|
| R3 | No existing tests are deleted, skipped, loosened or given longer timeouts | PREREQUISITE-RED | Error: R3 needs independent assertion-strength review of R3-changes.patch; source grep cannot approve changed tests; Diff from b52f7cfbcaa2a2e63a73ace9ef07dcc4dcc31ebd: M	.claude/skills/verify-page-write-order/SKILL.md A	.claude/skills/verify-pdf-ocr/SKILL.md M	.env.example M	CHANGELOG.md M	Dockerfile A	db/migrations/056_page_ocr.sql A	db/migrations/057_ocr_attempts.sql M	docker-compose.yml M	docs/FEATURES.md M	docs/HANDOFF.md M	docs/INSTALL.md M	docs/LIMITATIONS.md M	docs/MCP.md A	docs/OCR-REPORT.md A	docs/OCR-REVIEW.md A	docs/adr/0011-ocr-processing-bounds.md M	package.json M	server/content/binaryPages.ts M	server/content/derivedWrites.ts A	server/content/indexRow.ts M	server/content/pageContent.ts A	server/filePageDownload.test.ts A	server/filePageDownload.ts M	server/index.ts M	server/mcp/pageReads.ts M	server/mcpOutputSchemas.ts A	server/ocr/errors.ts A	server/ocr/extract.ts A	server/ocr/limits.ts A	server/ocr/metadata.test.ts A	server/ocr/presentation.test.ts A	server/ocr/process.ts A	server/ocr/processLimits.test.ts A	server/ocr/scratch.ts A	server/ocr/store.ts A	server/ocr/worker.test.ts A	server/ocr/worker.ts M	server/publicSiteMeta.ts M	server/routes.ts M	server/shareMeta.ts M	server/storage.ts M	shared/contracts.ts A	shared/filePages.ts A	tla/pdf-ocr/.gitignore A	tla/pdf-ocr/Ocr.cfg A	tla/pdf-ocr/Ocr.tla A	tla/pdf-ocr/check.sh A	tla/pdf-ocr/failed-text.cfg A	tla/pdf-ocr/no-blob-check.cfg A	tla/pdf-ocr/no-identity-check.cfg A	tla/pdf-ocr/no-kind-check.cfg A	tla/pdf-ocr/no-live-check.cfg A	tla/pdf-ocr/no-running-recovery.cfg A	tla/pdf-ocr/unbounded-retry.cfg A	web/src/forms/FormRenderer.requiredFocus.test.tsx M	web/src/forms/FormRenderer.tsx |
| R4 | Page write-order TLA+ verification passes | PASS | ; R4-model: exit=0, signal=null; log=e2e/ocr/artifacts/1792966423600-52810/R4-model.txt |
| R5 | Docker image builds and deploy smoke passes on a fresh private stack | PASS | ; R5-build: exit=0, signal=null; log=e2e/ocr/artifacts/1792966423600-52810/R5-build.txt; R5-container: exit=0, signal=null; log=e2e/ocr/artifacts/1792966423600-52810/R5-container.txt; R5-smoke: exit=0, signal=null; log=e2e/ocr/artifacts/1792966423600-52810/R5-smoke.txt |
