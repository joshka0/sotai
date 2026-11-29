# ADR 0019: Upload contract, MCP attachment transfer and Markdown import

Status: Accepted for content ingest layers 1 to 4, 2026-10-27.
Topic: [[effect-folio-content-ingest]]

## Context

Files reached Folio through three unrelated paths: the editor's paste and drop
handler, the cover upload and the Confluence importer. The upload route checked
space authority only. A file dropped in Reading mode navigated the browser away.
MCP clients had no upload at all, and an OAuth-only client cannot use REST.
There was no Markdown import.

The [ingest design](../design/content-ingest.md) and the
[transfer addendum](../design/content-ingest-mcp-transfer.md) record the
operator decisions D1 to D6 and MT1 to MT4 of 2026-10-27. This ADR records how
they are implemented.

The authorization kernel was cached per process with a per-process queue
("one replica owns one kernel state"). The transfer design requires current
authority across two application replicas.

## Options

- Upload contract: keep separate per-caller paths, or one publication service.
- MCP upload: a signed HTTP upload URL, chunked tool calls, or MCP resources.
- Staging: Postgres rows, or private local or S3 objects.
- Zip parsing: JSZip, or a bounded reader over Node's zlib.
- Replicas: keep the single-replica kernel, or serialize authorization
  transactions across replicas and refresh a stale cache.

## Choice

**One publication service.** `server/assetPublish.ts` publishes every new
attachment inside an authorization transaction, after the caller checked
current authority again. The blob write finishes before the metadata row and
is bounded by 30 seconds. Tree mode allocates one new logical file in the same
transaction. Every caller returns the shared result of
`shared/contentIngest.ts`: `sha256`, `size`, the stored `filename` and serving
`contentType`, `insertion` (`image` or `link`), `url`, and `path` in tree mode.
The REST route takes one optional `pageId` field before one `file`, and checks
editor authority on that exact page.

**Editor.** Reading mode catches file drops and pastes on the page surface and
offers **Edit to attach files** (D2). Live edit and Source keep one local
pending item per file; its insertion point is mapped through every change and is
cancelled when an edit deletes its anchor character. Only the final Markdown
reaches Yjs, in one dispatch.

**MCP transfer (MT1, MT2).** Five tools, `begin_asset_upload`,
`write_asset_upload_chunk`, `get_asset_upload`, `complete_asset_upload` and
`cancel_asset_upload`, stage chunks in `asset_upload_sessions` and
`asset_upload_chunks`. A session binds the user, the credential kind and id
(PAT id or `oauth:<connection>`), the page, the space and the asset mode. Every
call resolves the request credential again inside its transaction. The frozen
limits (MT3) are the literals in `server/assetTransfer/limits.ts`. The lock
order is `TRANSFER_LOCK_ORDER`: authorization queue, enabled user, global
reservation, user reservation, session; each operation takes a subsequence.
Completion takes two nonblocking session advisory locks on a dedicated
connection (namespaces 590162 per upload and 590163 for the two slots) before
it reads any chunk. The tools are off in demo mode (MT4) and are never offered
to the in-process assistant. User removal deletes the user's staging rows.

**Replicas.** Every authorization transaction takes
`pg_advisory_xact_lock(590161, 0)` and reloads the kernel state when
`authorization_revision` is ahead of its cache. A transaction that changes
kernel data advances that revision in its own commit. Identity resolution
refreshes a stale cache once per request. Advisory namespaces 590161 to 590163
are two-int keys; the existing bigint locks use a separate key space.

**Markdown import.** `POST /api/import/markdown` takes a manifest and folder
parts, or one zip. All input checks run on original names before a job exists:
paths, collisions, the D4 bounds, and for zip the central directory, declared
and observed sizes, the expansion ratio and CRC-32. The zip reader is our own
over `node:zlib` with a hard output cap; JSZip normalizes entry names and cannot
bound inflation. Bytes stay in process memory, so no scratch file can outlive
the process. The job creates a fresh folder and commits each page with its
content, initial version, kernel event, index rows, report entry and source map
entry in one transaction. Reports keep the D6 fields with `reasonCode` and
`counts`; the source map stays in the `state` column.

## Consequences

- An attachment URL is a capability under ADR 0007 (D1): restricting or
  deleting a page, or removing the uploader, does not revoke it. Equal bytes
  share one object and its first stored name and serving type.
- No durable quota exists (D5). Transfer reservations bound temporary staging
  only; staging adds WAL and backup volume.
- Authorization transactions now serialize across replicas through one
  advisory lock. One slow transaction blocks the other replica's writes too.
- One Markdown import runs per instance; a second start answers 409. Import
  input of up to 250 MiB is held in memory while its job runs.
- New write tools must be added to `MCP_WRITE_TOOL_NAMES`; the registry test
  counts them.
- Rich HTML paste still inserts temporary image markers into the document
  while its data-URL images upload; it is outside this contract change.

2026-11-14 Sotai rename: Current MCP tool names: `sotai_begin_asset_upload`, `sotai_cancel_asset_upload`, `sotai_complete_asset_upload`, `sotai_get_asset_upload`, `sotai_write_asset_upload_chunk`. Historical text above is unchanged.
