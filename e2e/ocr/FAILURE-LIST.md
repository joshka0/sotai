# OCR for PDF file pages: failure list

This list is the contract for OCR layer 1 (ADR 0010). A separate gate author turns it into `gate:ocr`. The implementer never edits the gate.

The gate runs against the real server with private Postgres, Redis and an `s3` asset store (MinIO), and uploads generated fixtures only. Each item is a failure. The gate passes when none happens.

A "scanned PDF" is an image-only PDF with no text operators. A "text PDF" has a text layer. Each fixture holds known distinctive words and numbers.

## Text reaches search and MCP

| Id | Failure |
|---|---|
| O1 | After a scanned PDF is uploaded and OCR finishes, a search for one of its distinctive words, or for one of its table numbers, does not return the page. Check both REST search and MCP `sotai_search_pages`. |
| O2 | After OCR finishes, MCP `sotai_read_page` on the page does not return the page's text with OCR status `done`, or the text misses a known word or number. |
| O3 | A text PDF (with a text layer) is not searchable by its content after processing. |
| O4 | A multi-page scanned PDF loses the text of any page, or `sotai_read_page` does not mark where each page starts. |
| O5 | Before OCR finishes, `sotai_read_page` does not report a status of `pending` or `running`, or search returns text from another page. |

## Correctness under change

| Id | Failure |
|---|---|
| C1 | A file page replaced with a new PDF still returns the old file's text in search or `sotai_read_page` after the new OCR finishes, or returns the new text before it. |
| C2 | A replace while OCR of the old blob is running lets the old result overwrite the new one. |
| C3 | A restore of an earlier version does not show that version's text after processing. |
| C4 | A page moved to trash while OCR runs gets OCR text written to it or becomes searchable. A restored page from trash is searchable by its text again. |
| C5 | A replace of a PDF page with an Office file leaves the PDF's text searchable. |
| C6 | Uploading the same bytes as two pages produces text for one page only, or one page's text appears under the other. |

## Authorization

| Id | Failure |
|---|---|
| A1 | A user who cannot read the page finds it, or a snippet of its OCR text, through REST search, MCP `sotai_search_pages`, or MCP `sotai_read_page`. |
| A2 | OCR text appears on a public site, share link or export of a page that the viewer cannot otherwise read. |

## Durability and limits

| Id | Failure |
|---|---|
| D1 | The server restarts while a job is pending or running, and the page never gets its text. |
| D2 | A corrupt PDF, an encrypted PDF, or a PDF above the page cap blocks later jobs, crashes the server, or leaves the status `running` forever. Its status must end as `failed` with a reason, and the page stays readable and downloadable. |
| D3 | While OCR runs on a large PDF, a normal page read or save takes longer than 2 seconds. |
| D4 | A Postgres outage during OCR loses the job: after Postgres returns, the page does not get its text. |
| D5 | The uploaded PDF bytes change. Download, the page route and `/files/...` must return the original bytes. |

## No regression

| Id | Failure |
|---|---|
| R1 | An existing gate fails: `gate:content-layer23`, `gate:authz`, `gate:authz-http`, `gate:authz-sockets`, `gate:offline-ids`, the sign-in gate, `gate:pele-export`. |
| R2 | `npm test` has a failure. |
| R3 | A test is deleted, skipped, loosened, or given a longer timeout. |
| R4 | `bash tla/page-write-order/check.sh` fails. |
| R5 | The Docker image does not build, or `deploy/smoke.mjs` fails on a fresh stack. |

## Budget

One gate invocation within 20 minutes, plus `-- --regressions` within 60 minutes.
