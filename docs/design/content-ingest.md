# Content ingest design

Status: proposed. Date: 2026-10-27. Source revision: `9bba5bb`.
Topic: `effect-folio-content-ingest`.

This document proposes Markdown import and one attachment upload contract.
The editor, MCP and import workers use that contract and the existing asset store.
No behavior in this document is implemented by this design task.
The [failure list](content-ingest-FAILURE-LIST.md) is the contract for an independent test author.

## Current behavior and corrected premise

| Area | Source fact | Effect on this proposal |
|---|---|---|
| Editor | [`uploads.ts`](../../web/src/editor/uploads.ts) already handles image paste, rich HTML paste and file drop. | Extend the existing pipeline. Do not add another uploader. |
| Mount | [`CodeMirrorHost.tsx`](../../web/src/editor/CodeMirrorHost.tsx) registers `assetUploads()`. | Live edit and Source already have handlers. |
| Reading | [`PageEditor`](../../web/src/editor/index.tsx) mounts the reading view separately. | Catch file drops on the document surface before the browser navigates. |
| Upload | [`routesAssets.ts`](../../server/routesAssets.ts) requires space editor access and token write scope. | Add optional page context and repeat checks at commit. |
| Storage | [`assets.ts`](../../server/assets.ts) stores SHA-256 objects in local storage or S3, with metadata in Postgres. | Reuse the objects and metadata. |
| Asset mode | [`assetFiles.ts`](../../server/content/assetFiles.ts) backs logical tree files with the same objects. | Preserve both existing modes. The name `repo` no longer means Git storage. |
| Serving | [`assetRoute.ts`](../../server/assetRoute.ts) serves `/a/<sha>/<name>` without a session. | An attachment URL is a capability, including on a restricted page. |
| Limits | [`index.ts`](../../server/index.ts) caps normal multipart files at 50 MiB. Confluence permits 64 MiB. | Align the common limit only after decision D4. |
| MCP | [`mcpRoutes.ts`](../../server/mcpRoutes.ts) uses stateless Streamable HTTP with a 1 MiB body limit. | Use bounded base64 arguments for the first tool. |
| Import | [`confluenceImportJobs.ts`](../../server/confluenceImportJobs.ts) stores jobs and reports in Postgres. | Extend that job model. |

The coordinator corrected the brief's missing-handler claim on 2026-10-27.
The reported screenshot shows Reading mode, where CodeMirror is absent.
Reading-mode drop is the working cause of navigation. This task has no browser reproduction.
The repair must also check events over rendered images, padding and nested document widgets.

All ADRs 0001 through 0015 were read for this proposal.
[ADR 0007's final amendment](../adr/0007-content-in-postgres-and-s3.md) controls attachment privacy and retention.
Some older paragraphs in [MCP.md](../MCP.md) still describe Git and canvases.
The current source and later ADR amendments take precedence.
This task leaves those documents unchanged.

## Shared upload contract

### Authority and destination

An upload receives an authenticated principal, a space, a filename and bytes.
The principal retains its credential kind and kernel agent identity.
A token never becomes its owning Person to run the upload.

| Destination | Required authority |
|---|---|
| Space attachment without a page | Space editor or admin, as today. |
| Attachment for an existing page | Space editor or admin, plus editor authority on that exact page. |
| Import attachment for a new page | Current CreatePage authority at the destination, checked again when the page commits. |
| Cover for an existing page | The same existing-page checks. |

Page context must belong to the named space and a live node.
A space editor cannot upload on behalf of a restricted page they cannot edit.
Page grants cannot widen space access. Restrictions do not propagate to children.
An instance administrator gets no automatic private-space upload right.
Hidden targets return the same not-found result as absent targets.
Share tokens, anonymous visitors and public-site assistants cannot upload.

REST retains cookie and PAT authentication. Cookie writes retain origin and CSRF checks.
MCP accepts PATs and audience-bound OAuth access tokens, never session cookies.
Every bearer upload requires `write` scope and a kernel ceiling that permits the destination write.
OAuth tokens are not added to the REST upload route.
The built-in assistant cannot upload in Ask mode.

The existing `POST /api/spaces/:space/assets` remains the REST adapter.
It takes one multipart field named `file`, and an optional `pageId` field before that file.
The editor and cover control send `pageId`.
Missing page context retains the existing space-level attachment operation.
This is an existing use case, not a second storage path.
Reject repeated control fields, multiple files, unknown fields and malformed ids.
The importer calls the same application service with its destination context.
It does not make a loopback HTTP call or impersonate a system administrator.

### Bytes, names and response

The proposed common decoded-file limit is 50 MiB, inclusive, subject to D4.
MiB means 1,048,576 bytes. Zero-byte downloads are valid; they are never images.
Count observed bytes before retaining a complete buffer or starting publication.
Reject truncated multipart bodies. A declared Content-Length is not proof of size.
MCP has a lower transport limit, specified below.
Demo limits remain lower when configured. Markdown bulk import stays disabled in demo mode.

Accept arbitrary attachment bytes within the limit.
Derive the serving type from bytes and the existing `safeServe.ts` policy.
The extension and claimed MIME type cannot grant an inline rendering policy.
Return an image insertion only for a type classified as an inline image.
Unsupported browser image formats remain downloadable even when preview fails.
PDF attachments stay attachments. Uploading one into prose does not create a file page.

Keep SVG sandboxing, opaque HTML downloads, `nosniff`, safe disposition names and S3 download metadata.
Do not sanitize a file by silently changing its bytes.
This contract provides safe serving, not malware detection.
Importing a zip is a separate parsing operation; attaching a zip never expands it.

Normalize a filename to a safe basename once at ingress.
Remove path separators and control characters, and bound it to 255 UTF-8 bytes.
Use `asset` when no usable basename remains. Reject an overlong result.
Treat names as labels, never filesystem paths, HTML or Markdown instructions.
Use the existing Markdown target formatter and escape labels and target delimiters.

Compute lowercase SHA-256 from the exact accepted bytes on the server.
The S3 object key stays the hash. Local storage stays `data/assets/<prefix>/<sha>`.
Concurrent equal bytes share one object. Never overwrite a hash with different bytes.
Content deduplication grants no authority and reveals no other uploader or page.
Keep the first committed asset metadata, as the current conflict rule does.
Return a safe canonical filename and serving type that match the stored response policy.

Proposed shared success result:

```json
{
  "sha256": "<64 lowercase hex characters>",
  "size": 1234,
  "filename": "diagram.png",
  "contentType": "image/png",
  "insertion": "image",
  "url": "/a/<sha>/diagram.png"
}
```

`insertion` is `image` or `link`. `path` is also present for the existing tree mode.
In tree mode, `url` uses `/files/<space>/<path>` and `path` names the logical space file.
The editor uses a page-relative target for that result, as it does today.
The final shared schema belongs in `shared/contracts.ts` before implementation crosses zones.
The response contains no store credentials, bucket address, server path or other user's metadata.

Examples of stored page text:

```markdown
![Diagram](/a/<sha>/diagram.png)
[Archive](/a/<sha>/notes.zip)
![Diagram](../assets/diagram.png)
```

The last example is the existing tree mode.
Reading, Live edit, Source and MCP `sotai_read_page` already understand this Markdown.
`sotai_read_page` returns the reference as page text; it does not attach binary blocks automatically.

### Publication, retention and quota

Perform network transfer and hashing outside the authorization queue.
Stage bytes privately until validation finishes.
An initial authority check permits receipt of bytes, not final publication.
Before publication, enter the authorization transaction and check current authority again.
Only then may the transaction insert asset metadata and any `space_files` row.
The blob write finishes before metadata commits, as ADR 0007 requires.
Local atomic publication keeps the existing temporary-file and rename discipline.
If final publication needs an object-store write, that final write remains inside the admitted operation.
Bound its timeout. Never hold the queue across request-body receipt, decompression or conversion.

This ordering can leave object bytes after a database failure.
Without committed metadata, `/a` cannot serve a new hash.
An existing hash may already be public through an earlier valid upload.
Do not delete an object to roll back a failed upload; another page may use it.

ADR 0007 retains asset blobs indefinitely. This proposal preserves that rule.
Removing a Markdown reference, undoing insertion, deleting a page or removing a user does not revoke a capability URL.
A metadata row from an abandoned successful upload can also remain reachable by its URL.
Do not promise cleanup or revocation. No collector is part of this plan.
A future collector needs its own concurrency proof against equal-hash uploads and history references.

Tree-mode `/files` checks remain in force, but they do not make the underlying hash a secret revocation mechanism.
The global asset record can still serve `/a` when its hash is known.
A hash is deterministic and may be known elsewhere. It is not a fresh random access token.
Decision D1 addresses this existing policy before private notes enter an import.

No durable per-space storage quota exists in this revision.
Keep per-file and per-import bounds. Return explicit storage-full errors.
Do not claim those bounds limit retained storage across repeated uploads.
A durable quota needs an operator policy for shared hashes, history and abandoned uploads (D5).

## Editor interaction

### Reading mode

Use the page document surface to catch external file dragover and drop events.
Prevent browser navigation in Reading, Live edit, Source and read-only page views.
Do not capture text drags, links, tree moves or files dropped onto unrelated app controls.
File-page replacement and sidebar upload retain their current targets.

Recommended behavior in Reading is an explicit **Edit to attach files** action (D2).
For an editor, retain the selected files in this mounted page's memory until they choose that action or cancel.
On action, switch to Live edit and insert at the end of the body, after the protected title.
A viewer gets **You need edit access to attach files** and no upload.
On page change or reload, clear the pending files. State that files need reselection after reload.
Do not turn a Reading-mode drop into an unconfirmed content mutation.

Handle a file paste in Reading only when the page surface has focus.
Apply the same edit action to file clipboard items.
Do not replace text paste in a search field, comment, dialog or another input.
Many browsers provide no file clipboard item outside an editable control.
Where the browser supplies none, do not claim that paste uploads a file; retain the file picker action.

### Live edit and Source

Keep `uploads.ts`, its rich HTML conversion and its ordinary CodeMirror dispatch path.
Drop images as Markdown images and other files as links.
For paste, prefer file images. Paste non-image file items as links only when no text representation exists.
Preserve plain text, Markdown, spreadsheet and rich HTML paste precedence.
Suppress duplicate file-plus-HTML representations of one pasted image.
The slash-menu image picker uses the same service and authority checks.

Show one local progress item per file, with its name, state and cancel action.
Report sent bytes as transfer progress. Completion requires the committed server response.
Screen readers receive state changes; they do not receive an announcement for each network packet.
Do not put percentages, object URLs, base64 bytes or temporary upload markers in Yjs.

Assign each upload a local operation id and bind it to the current page and Y.Doc.
Use Yjs relative positions and mapped CodeMirror decorations for the insertion location.
Cancel the insertion when a local or remote deletion removes its pending range, or a full body replacement invalidates it.
Anchor a zero-width point to the following character, or the preceding character at the document end.
Deleting that anchor cancels insertion; inserting text before it only moves the point.
An empty body uses its protected title boundary until the first body character exists.
Matching filename text is not an identity.
Same-name uploads and two collaborators must never replace each other's pending item.
Keep selected files in their input order, even if requests finish in a different order.

On success, dispatch only the final Markdown insertion through the Yjs binding.
Recheck the page, session, pending item and current editability before dispatch.
Do not PUT the whole page, clear `ydoc_state`, remount a room or drop a socket.
One undo removes the completed insertion. Undo never deletes the shared blob.
Remote users see final references through normal collaboration.
The existing acknowledgement badge still reports whether the text reached the server.
An uploaded file alone does not mean its Markdown reference is saved.

On failure, keep a local retry item with a safe reason and **Retry** or **Remove**.
Do not leave broken Markdown in the page.
Retry rechecks authority and size. A lost success response can safely repeat content storage.
Cancel or navigation aborts the request where possible; a late response cannot insert into another page.
If the request already committed, the unused asset follows ADR 0007 retention.

Offline text editing stays available.
New file uploads fail locally with **Connect to upload files**.
Do not persist file bytes in IndexedDB or queue automatic uploads after reconnect.
If the connection fails during an upload, retain a retry item only while this view stays mounted.
An offline-created page waits for its server id before it can accept an attachment.
This avoids uploading to a local id or claiming a file was saved offline.

## MCP upload

### Documentation and type evidence

Checked on 2026-10-27:

- [MCP tools specification](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) defines JSON arguments and structured results.
- [MCP transports specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) carries JSON-RPC over Streamable HTTP.
- [Current SDK tool documentation](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/servers/tools.md) describes schema validation and tool annotations.
- [`sdk@1.32.1` tool types](https://unpkg.com/@modelcontextprotocol/sdk@1.32.1/dist/esm/server/mcp.d.ts) expose `registerTool`, input schemas and output schemas.
- [`sdk@1.32.1` protocol types](https://unpkg.com/@modelcontextprotocol/sdk@1.32.1/dist/esm/types.d.ts) define `arguments` as an optional string-keyed record of unknown values.
- [`sdk@1.32.1` transport types](https://unpkg.com/@modelcontextprotocol/sdk@1.32.1/dist/esm/server/webStandardStreamableHttp.d.ts) document a 4 MiB default body cap only when the SDK reads the body.

`package-lock.json` pins SDK 1.32.1. This checkout has no installed dependencies.
The exact published declaration files were fetched without installation.
Current main-branch SDK examples use newer package names; they do not require an upgrade here.
Sotai passes a parsed request body to the transport, so Fastify's 1 MiB limit is decisive.
Binary resource result types do not grant a server access to a client's local file.

### Proposed tool

Name: `upload_asset`. Title: **Upload an attachment**.
One file per call. Required input fields:

```json
{
  "space": "handbook",
  "pageId": "<existing document id>",
  "filename": "diagram.png",
  "dataBase64": "<canonical padded base64>"
}
```

Require a live document in that space and the shared existing-page upload authority.
Require `write` scope. Keep the actual PAT or OAuth kernel agent and ceiling.
Reject public actors, Ask mode, removed users, revoked tokens and cookie-only calls.
Do not accept a client path, `file:` URI, fetch URL or store key.
The client reads its own file and serializes its bytes.
A model with no file-reading tool cannot upload a local file merely by naming it.

Decoded bytes are at most 524,288 bytes (512 KiB), inclusive.
Canonical base64 then uses at most 699,052 characters.
Bound each text field and the complete JSON request to the existing 1 MiB cap.
Validate base64 alphabet, padding, length and round-trip form before decoding.
Reject data URLs, whitespace, URL-safe base64 and silently ignored trailing data.
Recheck decoded length. Never echo the bytes into results, errors, audit or tracing.

Return the shared success object as `structuredContent` and JSON text, as existing tools do.
Use `isError: true` with safe reasons for tool-level validation, authority and storage failures.
Malformed JSON and transport-size errors keep the endpoint's protocol and HTTP handling.
Declare an object output schema and all four tool annotations.
The tool is a write, non-destructive, with `openWorldHint: false`.
Use `idempotentHint: false` because tree mode can allocate another logical filename.
Add the tool to the MCP write registry and demo write inspection.
Do not log a full MCP call merely to diagnose a failed upload.

The tool stores bytes only. It never changes the page text.
The agent calls `sotai_read_page`, inserts the returned URL with ordinary Markdown, then calls `sotai_update_page`.
Read the page again to confirm the result.
`sotai_update_page` remains a full replacement, with last-writer-wins behavior against simultaneous typing under ADR 0007.
Do not promise conflict-free append. Uploading does not solve that existing replacement limitation.
For a new page, call `sotai_create_page` first, then upload to its returned id.
A later failed text update leaves an unused attachment under the existing retention policy.

The first tool does not add chunk sessions, signed URLs, MCP Tasks or remote fetch.
Files above 512 KiB use the existing browser or PAT REST upload.
An OAuth-only client has no large-file upload route in this first layer.
That limit is an explicit operator choice in D3.

## Markdown import

### Start and input

Add **Import Markdown** beside **Import from Confluence** in the space menu.
The dialog selects an existing editable space and a destination folder (amended by the 2026-10-28 decision below).
Offer **Choose folder** and **Choose zip**. Zip works where folder selection is unavailable.
Folder input uses browser-provided relative paths, never a server directory path.
Directory drag-and-drop is not needed for the first version.

Always create one fresh import folder under the chosen destination.
Use the selected folder or zip basename as its display name.
Choose a collision-free logical path under current destination authority.
Never replace the space home, an existing page or an existing import tree.
For first run, create a blank space through the existing onboarding action, then import there.
Do not add another rule for identifying a first-run instance.
A dedicated CLI is not required for local Markdown files.

Folder and zip adapters produce the same bounded manifest of relative paths and bytes.
For folder input, send a manifest and indexed file parts in one multipart import request.
For zip input, send one archive part. Do not post each file as a separate job.
Proposed route: `POST /api/import/markdown`, authenticated by cookie or write-scoped PAT.
The route checks the target before reading bytes and again before admitting a job.
Do not add OAuth to this REST route.

Proposed fixed bounds, subject to D4:

| Item | Bound |
|---|---|
| Zip transfer | 50 MiB compressed |
| Folder transfer and zip expansion | 250 MiB of file bytes in total |
| Entries, including directories | 5,000 |
| Markdown pages | 2,000 |
| One Markdown file | 1 MiB of UTF-8 bytes |
| One attachment | 50 MiB decoded |
| Path | 1,024 UTF-8 bytes; 32 components |
| Expansion ratio | 100:1 against compressed archive bytes |
| Active import worker | One per server; reject another active import with 409 |
| Transfer and conversion | Each has a five-minute deadline; terminate bounded parsing work on expiry |

These are proposed safety limits, not measured throughput claims.
Enforce observed expansion while reading, even when zip metadata lies.
Enforce multipart part, field and total byte limits separately from per-file limits.
Check the zip directory and each original entry name before any path normalization can hide traversal.
Reject absolute paths, drive and UNC paths, `..` components, NULs, encoded separators and symlink entries.
Reject encrypted, multipart, corrupt or unsupported-compression archives.
Do not recurse into nested archives or fetch external links.
Use no extraction path selected by an archive entry.

The repo already depends on JSZip. Its presence alone does not prove bounded archive handling.
Before implementation selects the parser, check its current docs and types for original names, streaming and cancellation.
The independent gate must show that parsing and inflation obey the byte, entry, time and memory bounds.
If JSZip cannot meet them, propose the parser change before implementation. Do not add an unchecked fallback.

Stage input in private, job-owned temporary storage with a fixed ownership marker.
It is transfer scratch, not a second permanent attachment store.
Do not put source archives in `/a` or commit source file bytes into job JSON.
Delete scratch after terminal completion or cancellation.
At restart, interrupt active jobs and remove only scratch owned by a dead process.
Clean pre-job partial uploads on disconnect or timeout too.

### Folder tree, paths and titles

Preserve relative Markdown paths below the fresh import root.
`guides/setup.md` becomes a document at `<import-root>/guides/setup.md`.
Use existing folder admission and ADR 0002's page/folder distinction.
`guides/index.md` and `guides/README.md` remain ordinary pages.
Neither file silently becomes its containing folder.
`plan.md` with `plan/child.md` uses Plan as the child's page parent, as existing registration does.
Directories below a page remain transparent in authorization under ADR 0002.
Explain that mapping in the import dialog. Do not invent a separate folder policy there.
Omit empty folders and report that omission.

Normalize paths to POSIX separators and Unicode NFC before building the manifest.
Reject canonical duplicates, case-fold collisions and file/directory conflicts before any page write.
Treat duplicate zip entries as an error, even when their bytes agree.
Do not silently select the first duplicate or rename links by filename guessing.
Same titles at different valid paths are allowed.
Use the first H1 as the title; otherwise use a string front-matter title, then the filename stem.
If the body has no H1, add the chosen title after front matter.
Do not add an H1 inside a code fence or before a front-matter delimiter.

Match `.md` and `.markdown` extensions without case sensitivity.
Import them as documents, with `.markdown` mapped to `.md` before collision checks.
Do not interpret `.table.md`, `.form.md`, `.base`, `.canvas` or board files as executable Sotai structures.
Report these specialized files as unsupported and skip them in this version.
Skip `.agent`, `_templates`, `.folio`, `.obsidian`, `.git`, dotfiles and platform metadata.
Apply reserved-name checks to every path component after normalization and case folding.
Imported content cannot install assistant instructions, publishing settings or access policies.
Other non-Markdown files are uploaded only when a supported document references them.
Report unreferenced files as skipped. Never publish the whole selected folder as attachments.

### Front matter and content conversion

Parse UTF-8, accepting a UTF-8 BOM. Reject invalid UTF-8 and binary Markdown.
Normalize line endings through the existing text write path.
Parse YAML with a safe schema, bounded aliases, depth and scalar sizes.
Never evaluate tags or object constructors.
Malformed front matter fails that page and keeps other independent pages eligible.

Allocate a fresh Sotai page id. Never adopt an imported `id` or deleted node id.
Remove the imported `id` with a warning. Preserve other inert foreign properties.
Do not let front matter set grants, ownership, public visibility or a destination path.
Use current validation for `status`, `icon`, `cover`, tags and ordering.
Rewrite a local `cover` through the same attachment resolver.
Preserve foreign key spelling and values where safe; do not reserialize the entire body from a property map.
Report any reserved key that cannot survive unchanged and state the chosen result.

Use the existing Markdown parser and link resolver to identify targets.
Do not run regular expressions across code, prose and HTML to rewrite paths.
Resolve paths from the source document directory against the selected input root.
Decode a URI component once and then recheck containment.
The source-path map, not a title, decides which imported file a relative link names.
Emit page-relative Markdown links using the final destination-path map.
Keep labels and valid `#heading` and `#^block` fragments.

Resolve wikilinks against the selected manifest with the existing shortest-path rules.
Convert a unique target, including its alias and fragment, to an ordinary Markdown link.
Keep a unique document embed as the supported existing embed syntax with its mapped target.
Convert attachment embeds to an image or file link from the upload result.
For ambiguous or missing local targets, report the source and keep visible text plus the original target as code.
Do not leave an unresolved name that can bind to an unrelated destination page later.
Do not choose between duplicate basenames by iteration order.

Rewrite inline links, reference definitions, image references and parsed HTML `src` or `href` attributes.
HTML uses the existing renderer's sanitizer; importing cannot widen its allowed elements or attributes.
Report unsupported local `srcset`, CSS URLs and media constructs; do not silently upload their targets.
Leave safe external `https:` and `http:` targets unchanged. Do not fetch them.
Reject active URL schemes and local `file:` targets.
Decode bounded image data URLs only through the shared upload validator; never retain inline base64 in imported text.
Other data URLs are reported and replaced with visible labels.

Resolve relative images and file links from the source directory.
Upload each referenced source file once per job, then reuse its result for every reference.
Hash-level deduplication also covers different paths with equal bytes.
Respect the destination space's existing asset mode.
No new PDF or Office file pages are created from attachment links in this version.
If an attachment fails, fail each dependent page before its content commits.
Independent pages continue. Do not count a page with missing required images as imported.

### Job commits and reports

Reuse `import_jobs` and `GET /api/import/jobs/:id` from ADR 0015.
Keep `queued`, `running`, `done` and `error`; interrupted jobs use `error` with a specific reason.
Store source kind `markdown` or `confluence` in the common contract.
Keep provider-specific parsing in its importer. Shared jobs must not require a fake Confluence URL or credential.
Any required schema change is a new forward-only migration.

Before **Import**, show the input name, known transfer size, destination and attachment capability policy.
State the folder mapping, skipped-file rules and fixed limits in that dialog.
After **Import**, preflight the complete manifest before creating the import root or pages.
The persisted report records authoritative counts, skipped files and path changes.
The worker retains the initiating principal and validates current credentials and authority for each publication.
It never continues a revoked PAT job as the owning user.
On an authorization failure, mark the job error; reserve ordinary per-page failures for independent conversion or storage faults.
Cookie jobs stop if that session ends or its owner is removed.
Do not store raw session cookies, PATs or Confluence credentials for restart recovery.

Convert pages and stage assets outside the authorization queue.
Process source parents before their dependent descendants.
Commit each new page's content, snapshot, initial version, kernel event, index and report entry in one transaction.
The job's source-path-to-page-id result is part of that commit.
Do not create a blank live page and fill it later.
Resolve forward page references through the complete destination-path map.
The normal index resolves those links when their target pages commit.
This also permits cycles without creating empty pages or a whole-import transaction.
If a target page fails, leave its local reference unresolved and add a warning to each committed referring page's report entry.
The target stays inside the fresh import root, so it cannot bind to an unrelated existing page.
If a page parent fails, skip its descendants. Independent pages continue.
Required attachment failures still fail the referring page before commit.
Final reporting distinguishes a committed page from a page whose links all resolved.

A server restart marks unfinished jobs interrupted and preserves committed results, as ADR 0015 requires.
Do not resume automatically from retained scratch or credentials.
A browser poll or lost start response must not start another worker.
Use an actor-bound start retry key to recover the same admitted job after a lost response.
A manual new import creates a fresh root and says that earlier partial pages remain.
Automatic in-place re-import, overwrite and rollback of committed pages are outside this proposal.
Users can remove an unwanted import root through ordinary authorized trash operations.

Extend the existing report with stable reason codes and totals.
D6 recommends those fields without new source paths or hashes for the first implementation.
The following detailed report is the alternative that requires separate approval:

| Record | Fields |
|---|---|
| Imported page | Source relative path, page id, destination path, title and page URL. |
| Attachment | Source relative path, safe name, size, hash, reused/uploaded outcome and reference count. |
| Skipped or failed input | Source relative path, safe reason code and reason text. |
| Warning | Source relative path, location and loss such as an unresolved link or removed imported id. |
| Summary | Source kind, accepted counts, committed counts, byte totals and terminal reason. |

The path-to-id map needed by the worker stays in operational job state, even when D6 omits it from report responses.
The GET adapter projects only the approved report fields; it must not return raw operational job state.
The existing creator-or-instance-admin rule controls report access.
Report access never grants page access. Opening a report link still runs the page kernel check.
Do not put page bodies, file bytes, credentials, source absolute paths or stack traces in a report.
Report titles and source paths are retained team import metadata under ADR 0015; this is an explicit disclosure boundary.
Do not add asset capability URLs to the report. A hash is still sensitive under D1.
Before implementation, confirm the added path/hash report fields with the operator (D6).
Unauthenticated or unrelated users learn neither job existence nor report counts.
Report pages show terminal errors and warnings, not only the successful-page list.

### Confluence and Wiki.js

Confluence keeps its remote tree fetch, credential UI and conversion rules.
Its worker moves attachment publication through the shared validator after D4.
The existing silent attachment failures must become report outcomes under that contract.
Do not copy the current runner's use of a bare user id into a new token-authorized job.
Do not rewrite working Confluence conversion as part of Markdown parsing.

The Wiki.js importer stays a separate CLI, as the brief requires.
No Wiki.js CLI exists in this source revision; its command and behavior were not inspected here.
A future CLI upload adapter must use this contract, but this design does not claim an adapter exists.
No new Markdown CLI or migration of the deployed wiki is needed for this scope.

## Authorization, removal, indexing and history

[ADR 0001](../adr/0001-authz-event-log.md) keeps the kernel authoritative.
New page and folder admission uses existing kernel commands and the actual initiating actor.
An import never creates policies from YAML or bypasses the kernel through direct indexing.
Recheck destination identity after moves, deletion, grant changes and token revocation.
No page restriction is inferred from a folder name or from a restricted parent page.

[ADR 0014](../adr/0014-user-removal-write-fence.md) sets lock order.
Enter the authorization queue before taking the enabled user's `FOR SHARE` lock.
Use that same transaction for newly attributed metadata, job admission and content publication.
Never enter the queue from `withPersonalDataWrite` while holding its user lock.
Background work must resolve the retained user again; it must not retain profile strings after removal.
When removal commits, stop new publications from that job and clear its live credentials and scratch.
Committed team pages, assets, versions and reports remain, attributed to Former member.
A terminal report update after removal may record a system interruption result without adding the removed profile back.
Classify any new attribution or job field in the removal gate before shipping it.

Text commits use existing content transactions and live-room publication rules.
Import targets are new nodes; no active document is silently replaced.
Index headings, properties, tags, backlinks and text through the normal index path.
Do not bypass search ACLs when linking or reporting imported pages.
Bound search vectors through the current indexer, not an unbounded import-only vector.

[ADRs 0010 and 0011](../adr/0010-ocr-for-pdf-file-pages.md) limit OCR to PDF file pages.
Inline image uploads, PDF attachments and Markdown imports do not enqueue OCR.
Existing PDF file-page creation and replacement still enqueue bounded OCR after commit.
Search indexes Markdown text and link labels; it does not claim full-text attachment search.

Editor insertion follows collaborative flushes and the 90-second quiet-version rule.
An import page gets one explicit initial version with its committed content.
MCP text updates retain explicit versions. Uploading bytes alone creates no page version.
Restoring older text can still use its old hash URL because blobs remain immutable and retained.
Binary file-page history and restore keep their current access checks and OCR blob binding.

## Layered plan

Each layer needs an independent author to derive checks from the failure list before implementation starts.
No tests or models are written by this design task.

| Layer | Smallest complete behavior | Evidence required before the next layer |
|---|---|---|
| 1 | Repair Reading-mode file navigation through the existing upload pipeline. Add page context, safe insertion state and retry behavior. | Real browser paste/drop in Reading, Live edit and Source; two Yjs peers; denied writes; saved trace and exact command. |
| 2 | Add `upload_asset` for one 512 KiB file and ordinary page linking. | PAT and OAuth calls; exact size boundaries; read-only/Ask refusal; binary readback and page readback. |
| 3 | Import a bounded folder of UTF-8 Markdown with referenced assets, relative links and persistent reports. | Built-container folder import; hash readback; access checks; restart between page commits; retained report. |
| 4 | Add bounded zip input and wikilink/HTML/reference rewrites through the same manifest pipeline. | Zip slip/bomb/corruption cases; path collision cases; conversion losses; scratch cleanup receipts. |
| 5 | Bring Confluence attachment limits and reports under the approved common contract. | Existing Confluence regressions; no changed target or overwrite behavior; complete per-attachment outcomes. |

Approval of D1 through D6 precedes the layers that depend on those decisions.
Layer 1 starts with a browser reproduction, including Reading-mode drops over nested rendered content.
Do not create a second uploader to make that reproduction pass.
Before release, update HANDOFF, FEATURES, MCP and the changelog to describe implemented behavior only.

Use Bend for pure decisions worth proving, such as canonical path containment and unique target selection.
Use differential checks against those proven decisions.
Use TLA+ for publication/removal lock order, import commit/retry order and equal-hash publication races.
Extend existing page-write and user-removal model bindings where applicable.
Bind any new model to code values and its sync commit in the verification skill.
Run `tsrs`, relevant existing suites and build checks when product code changes.
Use the built container for archive parsing, storage headers and binary readback.
Keep source review, formal evidence, runtime evidence and operator acceptance separate.

## Decisions for the operator

These are proposals, not accepted ADR choices. No contract or schema changes in this task.
When you approve a structural choice, record it in a new ADR before implementation.

| Id | Choice, recommendation first | Consequence |
|---|---|---|
| D1 | **Keep ADR 0007 capability attachments for this scope, with an import preview that states the policy.** Or redesign attachment reads around page authority. | Capability URLs remain readable after restriction or removal. Private attachment reads need a separate access design, history rules and migration decision. |
| D2 | **Catch Reading-mode file events and offer Edit to attach files.** Or switch editors to Live edit and insert automatically. | The recommendation prevents navigation and leaves mutation deliberate. Viewers never upload in either option. |
| D3 | **Start MCP at 512 KiB decoded with base64 JSON.** Or design a resumable large-file transfer first. | The recommendation fits the existing 1 MiB endpoint. OAuth-only clients cannot upload larger files in that layer. |
| D4 | **Use 50 MiB attachments and the fixed import bounds above.** Or retain Confluence's 64 MiB limit and raise the shared transport bounds deliberately. | The recommendation lowers Confluence's current allowance. Do not change it without approval. |
| D5 | **Keep existing indefinite retention and state that no durable quota exists.** Or define a durable storage quota before ingest ships. | A quota needs rules for shared hashes, history, abandoned uploads and account removal. Per-job limits alone do not cap total cost. |
| D6 | **Retain only current report fields plus safe counts/reason codes; omit new source paths and hashes initially.** Or retain the detailed path/hash report above for creators and instance admins. | Detailed reports help repair imports but extend retained metadata and admin disclosure. The existing report access rule does not grant page access. |

No option authorizes a deployment change, a live import or a data deletion.

## Operator decisions, 2026-10-27

- D1: keep ADR 0007 capability attachments. The import preview states the policy. Private attachment reads are a separate later design.
- D2: catch Reading-mode file events and offer Edit. Nothing is written without the user's click.
- D3: large files first. The MCP upload tool waits for a resumable large-file transfer design (`docs/design/content-ingest-mcp-transfer.md`). Layers that do not need MCP upload go ahead.
- D4: 50 MiB attachments and the fixed import bounds; Confluence drops from 64 MiB to 50 MiB.
- D5: no durable quota; existing indefinite retention.
- D6: import reports keep current fields plus safe counts and reason codes; no new source paths or hashes.

## Operator decision, 2026-10-28

- R12: the import destination is the space root or an existing folder only. A page is never a destination.
- The import dialog has a **Destination folder** picker. It lists the space root and only the folders in which the user can create pages.
- Preflight refuses a page, a hidden folder and an absent folder with one error, `invalid_destination`, before it reads any input part.
- The kernel stays unchanged. The check is the kernel's own CreatePage decision on the destination.
