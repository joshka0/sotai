# 0010: OCR for PDF file pages

Date: 2026-10-25. Status: accepted. Topic: `effect-folio-ocr`.

## Context

Folio stores PDF and Office file pages as immutable blobs (ADR 0007). It extracts no text from them. Search matches a PDF by its title only, and MCP `read_page` returns metadata and a note. A test on 2026-10-25 showed that Tesseract reads a noisy 250 DPI scan with 51/51 prose words and 12/12 table numbers. Folio has no background job system: slow work runs inside the HTTP request. The app runs one replica (ADR 0008).

## Options

1. OCR inside the upload transaction. Rejected: it holds the authorization queue for minutes.
2. OCR after commit, in a background worker. Chosen.
3. Write the result as a new PDF version with an invisible text layer. Deferred: it changes the user's file, races user replaces, and needs a page revision.
4. Keep the original blob and store the OCR result as a derived record. Chosen.
5. A cloud OCR API. Rejected for now: page content would leave the cluster.

## Choice

The operator chose these on 2026-10-25:

- Engine: Tesseract, run inside our own image. No cloud OCR.
- Worker: in the one web process, concurrency 1, with a page cap.
- Scope: PDF file pages only (scanned and mixed PDFs). No standalone images, no Office files.
- Output: OCR text in Folio's search and in MCP `read_page`. No new PDF version, no searchable-PDF download in this layer.

The result lives in a new table keyed by `(page_id, blob_sha256)`. A job row is written after the upload or replace commits. The worker writes the text and the page's search text in one transaction, after it checks that the page is live and still points at the same blob. A page revision does not change, so the write-order protocol (`tla/page-write-order/PROTOCOL.md`) is unchanged.

## Consequences

- Search finds words and numbers from scanned and text PDFs. MCP agents can read the text.
- The image grows by Tesseract, its English data, and a PDF-to-image renderer.
- An upload answers before OCR finishes. `read_page` reports the OCR status.
- OCR text is readable only by users who can read the page, through the same role checks as the file.
- Later layers (not started): word boxes and table extraction, a searchable-PDF download, a separate worker deployment, more languages, standalone images, Office files.

2026-11-14 Sotai rename: Current MCP tool names: `sotai_read_page`. Historical text above is unchanged.
