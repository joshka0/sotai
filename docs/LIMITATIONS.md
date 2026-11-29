# Limitations

## Hosting and storage

Sotai needs Postgres, Redis, an asset store and a long-running server with
WebSocket support. Run one application instance. Live editing rooms, timers
and some rate limits stay in that process. A restart clears timers.

With `ASSET_BACKEND=local`, persist `/app/data`. With `ASSET_BACKEND=s3`,
provide a private bucket and the variables in [INSTALL.md](INSTALL.md#asset-storage).
Postgres contains the text and version history. Losing it loses that content;
the asset store cannot rebuild it. Back up both stores and `FOLIO_SECRET`.

Blobs are never deleted by the app. Purging pages removes rows but does not
reclaim blob storage. No garbage collector is implemented.

S3 requests use path-style URLs. A provider that requires virtual-hosted URLs
is not supported by the current asset client.

## Access and accounts

Page restrictions do not apply to child pages. Restrict each page that must
stay private. An active instance administrator can read private resources;
admin-only reads are recorded in the space audit.

Uploaded attachments at `/a/<sha>/<filename>` use capability URLs: anyone who
knows the URL can fetch the bytes without a session. Binary file pages require
page access. Keep this distinction in mind when you share attachment links.

Content is not end-to-end encrypted. Server and storage operators are trusted.
Sessions expire at a fixed time after sign-in; they do not slide. Microsoft
sign-in does not link itself to an existing password account with the same email.

## Content and editing

PDF and Office pages can be viewed and replaced, but not edited in Sotai.
PDF text becomes searchable after English OCR. Office content and standalone
images have no text extraction. PDF OCR has a page cap, resource limits and an
80-second deadline with at most three attempts. A complex PDF below the page
cap can fail these limits. MCP returns a bounded text excerpt with a truncation
flag; search uses the full stored text. OCR does not create a searchable PDF download. File-page history has downloads
and restore, but no side-by-side comparison.

Move and rename rewrite Markdown links and wikilinks. HTML tags and reference
links are not rewritten. Search has no stemming.

Whiteboard reactions are in the collaborative snapshot, not the exported SVG.
Readers see a static whiteboard. The shared timer is not available to public
visitors or share-link guests.

Offline editing covers documents and whiteboards already opened on the device.
Data tables, forms, uploads and templates need a connection. A new browser
session needs a connection to open the application.

Confluence import does not support every macro. Check a sample import before
you import a whole space.

## Bases and extended Markdown

A formula column uses the Bases expression language, not Excel syntax. A sheet
sees another sheet's changes within 30 seconds, not at once. One read evaluates at most
3,000,000 expression nodes and loads at most 16 other tables. A lookup in a
100-row sheet reached that budget between 5,000 and 20,000 rows in one measurement;
cells beyond it show `#BUDGET`. A share-link guest computes same-table formulas only.

Bases support table, card and list views. Plugin views, kanban and map views,
plugin functions, cross-space queries and attachments as rows are not supported.
Queries use at most 5,000 candidate pages. A base definition is limited to
256 KB. Dates use UTC. Embedded base blocks are read-only; share links and
public sites do not expose their results.

Dataview and community plugins are not supported. Markdown comments are hidden
in Reading mode but remain in stored content and MCP responses. They do not
protect secrets. Some extended Markdown has no equivalent in PDF or DOCX.

## Graph

A graph includes at most 10,000 readable pages. There are no saved layouts,
pinned positions, time-lapse mode or graphs on public sites and share links.
Hidden pages and links to them are omitted. Tree edges do not count as backlinks.

## Assistant and public sites

The built-in assistant uses Cursor and sends the pages it works with to that
service. It requires a key. Each space has one `.agent` configuration.

Public sites are anonymous and read-only. Forms cannot be submitted there.
Site DNS, certificates and proxy routing are the operator's responsibility.
The bundled Caddy configuration serves one main domain.

Public download and assistant rate limits are per process. Public search and
other read routes have no per-address rate limit. Public assistant requests
use a space, instance or environment key. The space's `.agent` instructions
are part of those requests and can be paraphrased in answers.

## Verification limits

See [DEPLOY-REPORT.md](DEPLOY-REPORT.md) for this branch's build and smoke results.
Local Compose checks do not prove a cloud platform deployment, automatic HTTPS
with public DNS, browser rendering or a paid assistant run.
