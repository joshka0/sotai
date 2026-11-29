# 0045: HTML artifacts in a sandboxed frame

Date: 2026-11-12. Status: implementation on `artifact-page-host`; independent acceptance pending. Topic: `effect-folio-html-artifacts`.
Builds on ADR 0007, 0019, 0030 (agent runtime), 0036, 0038, 0044.

## Context

The owner wants artifacts in the style of an AI assistant's artifacts: a small interactive page, written by a
person or an agent, that runs where the documentation is read. Such an artifact is HTML with script. Its author
is not trusted with the reader's session: an editor, a write token or an agent that follows injected text can
write one, and an administrator can open it.

A read-only investigation (2026-11-12; the legacy React build at `9cbc6514`, `main` at `33051717`; the server and
`shared/` are the same on both builds for serving) found:

- No artifact-like feature exists. `web/src` has no `sandbox` attribute, no `srcdoc`, no `postMessage` and no
  `message` listener. Three plain frames exist: PDF view, PDF history and the same-origin appearance preview.
- No global security header exists: no Content-Security-Policy (CSP), `frame-ancestors` or
  `X-Frame-Options` on the application shell, the API or public sites. One CSP exists, for served files:
  `default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox` (`server/safeServe.ts`).
- An uploaded `.html` file is served as `application/octet-stream` with `Content-Disposition: attachment`, that
  CSP and `nosniff`. It never renders on the application origin.
- The session cookie is bound to its host (no `Domain` attribute). A request to any other host arrives
  anonymous. No signed or expiring URL exists; `GET /a/:sha/:filename` is a permanent capability (ADR 0007,
  ADR 0019).
- A cookie write needs an `Origin` equal to `PUBLIC_URL`, and both sockets need the same. A sandboxed frame
  sends `Origin: null` and is refused.
- The server already routes by `Host` for public sites (`resolvePublicSiteByHost`).
- The kernel sees every page kind as `PageType`. A file page (PDF, Office) already has upload, replace,
  versions by `blob_sha256`, history and trash. Comments exist on `doc` pages only. File pages have no share
  links. Publishing exists for a whole space only (ADR 0044).
- The Helm chart has one ingress host and no `tls:` block.

Primary sources agree on the isolation model. The HTML standard says that hostile files "should be served from
a separate dedicated domain". GitHub Pages, GitLab Pages, Val Town, Observable and Google each moved user
content off a subdomain of the product, because a subdomain shares cookies' site with its parent. Chrome
isolates processes per site (scheme and registrable domain), not per origin. A frame with
`sandbox="allow-scripts"` and without `allow-same-origin` has an opaque origin: no cookies, no storage. A
sandboxed frame can still navigate itself; the CSP directive `navigate-to` was removed from the specification
unshipped, so no policy stops a frame that sends data out through its own URL. No standard caps the CPU or
memory of a frame.

## Options

**Where artifact code runs.**

1. A static shim page on a separate registrable domain. The application reads the artifact with the viewer's
   session and hands it to the shim by `postMessage`; the shim runs it in an inner sandboxed frame. Chosen.
2. The same shim on a subdomain of the documentation host. Rejected: same site, so a busy artifact shares the
   application's process, and a shim defect allows a cookie set for the parent domain.
3. A `srcdoc` frame on the application origin, with no second hostname. Rejected: the CSP can come from a
   `<meta>` element only, and one viewer that omits the sandbox runs author script on the application origin.
4. Artifact bytes served by URL from the artifact origin. Rejected: a private artifact then needs a signed URL,
   which is a new credential, and each artifact gets an openable URL on a trusted-looking host.

**What the bridge does first.** 1. No data: `ready`, `resize`, `openLink`. Chosen. 2. Private storage per
viewer. Later. 3. Shared storage that a commenter can write. Later; it needs an owner decision on the kernel
action.

**Who authors.** 1. Any editor of the node, and a write token within its owner's rights, behind an instance
setting that is off by default. Chosen. 2. Managers only. Rejected. 3. Editors, with a manager's approval per
version. Rejected for now: nothing pins a version today (ADR 0044).

**Builds.** 1. Both builds, React first, with new React UI on the legacy React build for the viewer. Chosen (owner
exception to "Do not add new React UI", as in ADR 0044). 2. `main` only. Rejected: the deployed wiki runs the
React build.

## Choice

Owner decisions Q1 to Q4, 2026-11-12.

- **Artifact origin.** One environment variable names the artifact origin, for example
  `https://artifacts.example.net` beside an application at `https://docs.example.com`. Its default is unset,
  and unset means the feature is off. It must be a different registrable domain from `PUBLIC_URL`, from
  `PUBLIC_SITES_DOMAIN` and from every custom site domain; the server refuses to start otherwise. One fixed
  hostname serves every artifact: opaque origins separate artifacts from each other, so no wildcard DNS record
  or wildcard certificate is needed.
- **The shim.** On the artifact host the server answers one static page and nothing else; every other path is
  404, and the shim is not served on any other host. Every response on that host carries the CSP below and
  `X-Content-Type-Options: nosniff`, and no `Set-Cookie`. The shim holds no data and reads no cookie.
- **Delivery.** The application reads the artifact bytes through the existing authenticated page-file read,
  with the viewer's session, and posts them to the shim with the exact artifact origin as target. The shim
  accepts a message only from the application origin, and places the content in an inner frame with
  `sandbox="allow-scripts"`. No other sandbox token is set: no `allow-same-origin`, top navigation, popups,
  forms, modals or downloads. The frame's `allow` attribute is empty.
- **CSP on the artifact host**: `default-src 'none'`; script, style, image, media and font from inline, `data:`
  and `blob:` only; `connect-src 'none'`; `form-action 'none'`; `base-uri 'none'`; `frame-ancestors` the
  application origin. The inner frame inherits it. An artifact is one self-contained file.
- **The bridge, first version.** Messages have the shape `{ id, method, params }` and a schema in
  `shared/contracts.ts`. The methods are `ready`, `resize` and `openLink`. `openLink` shows the full URL in a
  confirmation drawn by the application and opens it with `noopener`. No method makes a server call or
  returns data. A message never names a node, a path or a user: the application binds the node from its own
  route state. The application accepts a message only from its own frame's window and the artifact origin,
  drops unknown methods and oversized messages, and limits calls per frame.
- **The rule for every later method.** A bridge call never returns data that the artifact's editors could not
  read themselves. The viewer's identity is such data. This closes the open channel of self-navigation by
  leaving nothing to send.
- **The node.** A new page kind for an HTML artifact on the file-page path: upload, replace, versions, history
  and trash work as for a PDF. The body is at most 1 MiB. The kernel is unchanged; `Read` shows it and `Edit`
  replaces it. An import (Confluence, Markdown, zip) never creates the kind.
- **Authoring.** An editor of the node, and a write token within its owner's rights. An instance
  administrator turns the feature on with a cookie session; the default is off. With the feature off, or the
  origin unset, the kind cannot be created and an existing artifact is offered as a download.
- **The viewer.** One shared module in `web/src/app/ui` creates the frame and owns the bridge; no other code
  may put artifact content into a frame. The legacy React build wraps it in a React component, `main` in a Foldkit
  mount. The application draws a label outside the frame: sandboxed content, and the last editor. The frame
  mounts on the artifact's own screen only, and a Stop control removes it.
- **First version scope.** Signed-in viewers only. No share link, no public site, no comments, no editor in the
  application, no storage. Every other read path (Markdown pipeline, print, export, search, embeds, page
  metadata) treats an artifact as a file: a title and a link, never its body.
- **Application shell.** The shell gains `frame-ancestors 'self'`.

## Consequences

- Deployment: a second hostname with its certificate, routed to the same service; a second ingress host and a
  TLS entry in the chart; one more site block for the Caddy and Compose installs. Local development uses
  `127.0.0.1` beside `localhost` as the second site (to confirm in a browser).
- Kernel and proofs: no kernel change, no Bend packet and no Quint model for the first version; `gate:authz`
  stays pinned. The first storage method adds a gated `*.pure.ts` bridge decision with a small Bend packet in
  the `authz/email-trust` pattern (laws: AF08, AF09, role monotonicity, no node taken from a message). Quint
  is needed only for shared storage with concurrent writers or a per-view grant with revocation.
- Gates: an independent author writes the cases of the failure list first, in a real browser, because jsdom
  does not model the sandbox. React build first, then `main`.
- AGENTS.md gains an invariant when this ships: artifact content runs only in the sandboxed frame on the
  artifact origin, and the bridge returns no data that the artifact's editors could not read.
- Storing HTML in the asset store bends "Postgres is the source of truth for text": an artifact is treated as a
  file, as a PDF is. A Postgres body with diff and search is a later option.
- Limits: phishing inside the frame cannot be prevented, only labelled. A frame can send out what its author
  put into it. On a browser without site isolation a busy artifact can freeze the tab.
- Open: whether a token can create a file page over MCP today; how a public site on its own host would frame
  the shim (`frame-ancestors` per site); the kernel action for a viewer's write to shared storage.

## Failure list

The gate must catch each line, on both builds, in a real browser. AF21 (script in print HTML) is an existing
risk found during the investigation; it is handled as its own security fix and is listed here for the
artifact-specific half only.

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| AF01 | Artifact script reads the application origin's cookies, storage or DOM. | The frame's origin is opaque: `document.cookie` and `localStorage` throw, and `parent.document` is refused. |
| AF02 | A viewer mounts the frame without `sandbox`, or with `allow-same-origin`. | One shared module creates the frame. A test fails on any other frame that takes artifact content. |
| AF03 | The artifact navigates the top window or opens a popup. | Both attempts fail: no top-navigation and no popup token is set. |
| AF04 | The artifact shows a fake sign-in form. | The application draws a label outside the frame: sandboxed content, last editor. No modal dialog, no fullscreen. |
| AF05 | The artifact fetches, or loads an image, font, script or frame from the network. | The header CSP blocks each request. |
| AF06 | The artifact navigates itself to send data out. | Not preventable. The bridge returns no secret; AF08 and AF09 are the checks. |
| AF07 | A bridge message names another node, a path or a user. | The schema has no such field, and extra keys are ignored. |
| AF08 | A bridge call returns data that the artifact's editors cannot read. | Refused for every method, role and viewer kind. In the first version no method returns data. |
| AF09 | An anonymous viewer writes, or reads storage, through the bridge. | Refused. |
| AF10 | A message from another window or origin drives the bridge. | The application accepts only its own frame's window and the artifact origin. |
| AF11 | The bridge floods the application or the server. | The per-frame limit drops calls. |
| AF12 | A busy loop or a memory bomb freezes the application page. | The application stays responsive and its Stop control removes the frame (browsers with site isolation). |
| AF13 | An artifact runs when a page lists or links it. | The frame mounts on the artifact's own screen only. |
| AF14 | Artifact HTML reaches the Markdown pipeline, print, export, search snippets, embeds or page metadata. | Each path shows a title and a link, never the body. |
| AF15 | The artifact host serves the application, the API or a public site; or another host serves the shim. | On the artifact host every path but the shim answers 404. No other host serves the shim. |
| AF16 | A public-site label or custom domain claims the artifact host, or the artifact origin shares a registrable domain with the application. | The site setting is refused. The server refuses to start on such a configuration. |
| AF17 | A response on the artifact host lacks the CSP, or sets a cookie. | Every response there carries the CSP and `nosniff`, and no `Set-Cookie`. |
| AF18 | Another site frames the shim and feeds it content. | `frame-ancestors` names the application origin only, and the shim checks the sender's origin. |
| AF19 | A viewer without `Read` gets the HTML, or keeps it after a revocation and a reload. | The bytes come through the existing page-file read, which checks current authority. |
| AF20 | An uploaded `.html` attachment renders inline on the application origin. | `safeServe` is unchanged: attachment, `application/octet-stream`, sandbox CSP. |
| AF21 | An artifact's body is included in print HTML. | Print and export of an artifact, or of a parent with an artifact child, hold its title and link only. |
| AF22 | An import creates an artifact from an `.html` file. | Imports never create the kind. |
| AF23 | A malicious edit by an editor runs for an administrator. | It runs in the sandbox with the no-data bridge. The version records the editor, and a manager can restore. |
| AF24 | The feature works where it is not configured or not turned on. | The kind cannot be created, and an existing artifact is offered as a download. |
| AF25 | The artifact frames the signed-in application inside itself. | The CSP blocks the nested frame, and the shell sends `frame-ancestors 'self'`. |

## Addendum: same-instance hosting, 2026-11-14

Operator chose to host stored artifacts on the Sotai instance for now. A
separate registrable domain remains required before public launch. This
addendum supersedes the separate-host shim delivery for this implementation;
it does not remove the production plan.

An authenticated `GET /a/:id` serves the stored HTML after the existing page
viewer check. The URL holds a page id only. Private artifact bytes never
travel in a URL. No signed URL, share capability or alternate authentication
path is added. The normal page-file download stays an attachment.

The header CSP applies `sandbox allow-scripts`, without `allow-same-origin`,
and the viewer adds the same iframe sandbox. This makes author code's origin
opaque even when the response uses the instance host. Keep the spike's
`connect-src 'none'`, local-only resource sources, `form-action 'none'`,
`base-uri 'none'`, and exact application-origin `frame-ancestors`, plus
`nosniff`, `no-referrer`, COOP `same-origin`, CORP `cross-origin`, `no-store`
and no `Set-Cookie`. Apply the policy to errors and HEAD responses too.

One shared DOM module owns the viewer on the existing page screen. Since
there is no named-origin shim, bridge sender checks use that frame's exact
window and opaque origin `null`. The bridge still returns no data. Authoring
stays behind an administrator's cookie-only instance setting, off by default.
HTML stays a binary file page, at most 1 MiB; imports do not create the kind.

AF01–AF11, AF13–AF14 and AF17–AF25 still apply with the direct route replacing
the shim. AF15–AF16 remain separate-host production deployment checks. AF12
cannot be guaranteed on a shared site: an opaque origin does not promise a
separate renderer process. The Stop control is present, but CPU and memory
isolation require the planned separate registrable domain and browser proof
before public launch. No AF result is waived or claimed as passed here.

The [gate interface](0045-html-artifacts-interface.md) defines route setup and
headers. The authorization kernel and its frozen proofs remain unchanged;
there is no new access policy or storage bridge to model.

### Private store decision, 2026-11-14

Operator chose a separate private store. ADR 0007's global assets are public
capabilities by hash: storing an artifact there would bypass its viewer
check through `/a/:sha/:filename`. Artifact bytes therefore never enter
`assets`, its local files or its S3 namespace. Existing assets stay unchanged.

The private namespace is the Postgres table `html_artifact_blobs`, with a
1 MiB row limit. `page_content.artifact_sha256` and
`page_versions.artifact_sha256` hold private references. Their public
`blob_sha256` fields stay null. Copy, restore and trash preserve those
references without reading the bytes. Database backups include the private
store; asset-store backups do not hold it.

Only `GET /a/:id` reads the private bytes, after the normal viewer check.
`?download=1` selects an attachment; `?rev=<number>&download=1` selects a
historical attachment under current page authority. The existing file and
history download routes redirect there. With execution off, the route offers
a download. The public two-segment `/a/:sha/:filename` route still reads only
`assets`; it cannot look up a private blob. The routes have different segment
counts and neither is a wildcard.

Private blob deletion is owned by migration 078's deferred constraint triggers
`html_artifact_content_gc`, `html_artifact_version_gc` and
`html_artifact_blob_created_gc`. `collect_html_artifact_blob` removes a blob
at transaction end when neither content nor versions reference it. Trash
purge, space deletion, cascades, erasure and direct reference changes use the
same database rule. A failed or unreferenced upload keeps no private bytes.
The writer upsert and collector lock the private blob row; copy and restore
retain their source reference until the new reference exists. There is no
background sweeper or grace period. A current or historical reference keeps
the blob; its last reference removal deletes it in that transaction.

### Restored page history, 2026-11-14

Operator chose to preserve every page kind's history on trash restore.
`restoreRows` moves all old `page_versions` rows to the restored page id,
before deleting the old content row, in the same authorization transaction.
Revision numbers, bodies, timestamps and authors stay unchanged. The restore
still adds its own next revision. This fixes the old behavior that left
inaccessible versions under the pre-restore id.

Migration 079 logs the count and row-id fingerprint of existing orphan
versions before deletion. When that count is nonzero, it stops without
changing data until the operator approves the reported set. Rerun with the
PostgreSQL session setting `sotai.orphan_versions_approval` equal to the logged
`<count>:<fingerprint>`. A changed set requires a new approval. The migration
locks content and versions while it checks and removes that approved set.
It then adds `page_versions_content_owner`, a foreign key to `page_content`
with `ON DELETE CASCADE`. Fresh databases log zero and need no cleanup
approval. No live database cleanup has run as part of this implementation.

The owning foreign key covers every kind and every deletion of content.
Private blob cleanup follows those cascaded version removals in the same
transaction. The independent gate owns the duplicate, trash, restore, delete
and purge regression, including history preservation and last-reference
collection.

### Lock order: page, then blob, 2026-11-17

Decided by the coordinator for the operator (task jos-artifact-deadlock-sfq). A two-session reproduction on the
migrated schema showed a deadlock: an ordinary write of artifact page P holds P, and at COMMIT its deferred collector
locks blob H `FOR UPDATE`; a concurrent same-byte replace of P upserted H first (holding H) and then waited for P.
Evidence: `/share/effect-folio/malleable/a1-artifact-deadlock/`.

- Every writer takes the page's `page_content` row lock before it stores or locks an artifact blob. One global order,
  page then blob, leaves no cycle with the collector, which locks the blob while its transaction holds the page.
- `replaceBinaryContent` takes a blob producer and calls it only after its page lock (`server/content/binaryPages.ts`).
  The file replace and the import write store their blob through it. Uploading a new page locks no existing page.
- The collector is unchanged. Running it only when `artifact_sha256` changes is not part of this decision, unless a
  failing test shows it is needed on its own.
