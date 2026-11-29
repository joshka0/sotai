# OCR gate contract

This contract supplies the missing wire names in ADR 0010 and `FAILURE-LIST.md`.
The gate does not require a private table name or import a product module.

## MCP sotai_read_page

For a readable PDF page, `structuredContent` has these fields:

| Field | Value |
|---|---|
| `ocrStatus` | `pending`, `running`, `done`, or `failed` |
| `ocrText` | String. At `done`, all recognized text for the current blob. Before `done`, absent or empty. |
| `ocrError` | Nonempty reason string when `ocrStatus` is `failed`. |

`ocrText` starts each PDF page with `--- page N ---` on its own line.
`N` starts at 1. The text after a marker belongs to that page.
The MCP output schema must retain these fields.
An Office page has no searchable text from the PDF it replaced.

An upload or replace answers before processing finishes.
The gate samples `pending` or `running` after upload.
It polls for an observed `running` state before each process, database, trash, or replace fault.
A missing status is a product failure. A missed running window is RED, never PASS.
The gate permits 90 seconds for one job and 30 seconds to observe `running`.
The fixed invocation budgets remain 20 minutes for content and 60 minutes for regressions.

## Page cap

The worker reads `OCR_MAX_PAGES`. Its default is 50 pages.
An empty value uses the default. A PDF above the cap ends as `failed`.
The gate sets `OCR_MAX_PAGES=8`, uses eight pages for concurrent work, and nine for the cap failure.
It does not change the cap to accommodate a failure.

## Existing interfaces

| Operation | Interface |
|---|---|
| Upload | `POST /api/spaces/:space/file`, multipart `file` and `parentPath` |
| Replace | `POST /api/pages/:id/file`, multipart `file` |
| REST search | `GET /api/search?q=...`, response `hits[].id` |
| MCP search | `sotai_search_pages({query})`, response `structuredContent.hits[].id` |
| PAT | `POST /api/me/tokens`, cookie session, read/write scopes |
| Version restore | `GET /api/pages/:id/history`, then `POST /api/pages/:id/restore/:rev` |
| Trash restore | `GET /api/trash`, then `POST /api/trash/:id/restore`, response `pageId` |
| Bytes | `/api/pages/:id/file?download=1`, `/api/pages/:id/file`, `/files/:space/:path` |

Authorization checks use an authorized viewer control before page restriction.
Public/share checks use a readable document in the same space as a positive control.
No share link for the restricted PDF is required.
Postgres reads provide evidence only. The gate never inserts jobs, changes rows, or installs triggers.
Process death uses SIGKILL. The database fault stops only the gate's Postgres container for five seconds.
A fresh running job followed by its completion provides a worker barrier after replace and trash.
This barrier relies on ADR 0010's single worker with concurrency 1.

## Regression evidence

R1 invokes each named existing gate, including the sign-in runner at `e2e/auth/run.ts`.
R2 requires zero assertion failures and zero unhandled runtime errors.
R3 freezes existing tests at `b52f7cfbcaa2a2e63a73ace9ef07dcc4dcc31ebd`.
If existing tests or test configuration change, R3 requires independent review of its saved patch.
It reports `PREREQUISITE-RED` until that review is supplied. It cannot approve assertion strength by text matching.
R4 invokes `bash tla/page-write-order/check.sh`.
R5 builds the Dockerfile and runs `deploy/smoke.mjs` against the resulting image on fresh private services.
