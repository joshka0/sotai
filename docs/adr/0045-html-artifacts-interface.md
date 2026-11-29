# HTML artifact gate interface

Contract for the independent AF01–AF25 browser gate. Implementation branch:
`artifact-page-host`, based on `rename/sotai-main`. Read the dated addendum
in [ADR 0045](0045-html-artifacts.md) before interpreting the original host cases.

## Routes

- `PUT /api/admin/html-artifacts` with JSON `{ "enabled": true }` enables
  authoring and execution. It requires an instance administrator's cookie
  session and the normal write Origin. The persisted default is false.
- `GET /api/html-artifacts` returns `{ "enabled": boolean }` to a signed-in caller.
- `POST /api/spaces/:space/file` accepts one multipart `file` named `demo.html`.
  Put optional `parentPath` before `file`. The caller needs normal page-create
  authority and write scope. The response is the existing page metadata with
  `kind: "artifact"` and a server-issued page id. Maximum HTML size: 1 MiB.
- `POST /api/pages/:id/file` replaces an artifact with one `.html` file.
  Existing history and restore routes keep immutable blob references.
- `GET /api/pages/:id` returns metadata only for this kind. It also returns
  `artifact: { enabled, lastEditor }`; no HTML appears in Markdown or SVG.
- `GET /a/:id` (and HEAD) serves that page's current HTML. It resolves the
  normal signed-in identity and checks current viewer authority. The id is
  a page id, never a credential. There is no signed URL or body in the URL.
- `GET /api/pages/:id/file?download=1` redirects to `/a/:id?download=1`.
  That route downloads the stored HTML, including when execution is disabled.
- Open the normal `/s/:space/p/:id` page to mount the shared DOM viewer.
  It owns the iframe, outside sandbox label, last editor and Stop button.
  Lists, links, history and embeds do not mount it.

## Lifecycle routes

All writes use the normal authenticated write authority, `Origin` and
`x-sotai-expected-principal` headers. A cookie session uses
`x-sotai-expected-principal: user:<user id>`.

- `POST /api/pages/:id/duplicate` with JSON `{}` returns the copied page id.
- `DELETE /api/pages/:id` moves the page into trash. This is page deletion.
- `DELETE /api/nodes/:space` moves a space into trash; `:space` is its slug.
  Purge its returned space trash item with the same permanent-purge route.
- `GET /api/trash?space=:space` lists visible trash items and their ids.
- `POST /api/trash/:trashId/restore` returns `pageId`, the new restored id.
- `DELETE /api/trash/:trashId` permanently purges one item.
- `DELETE /api/trash?space=:space` permanently purges visible items in a space.

## Viewer selectors

The viewer section has `data-testid="html-artifact-viewer"`. Its outside-frame
label is **Sandboxed content** in English. Its button has accessible name
**Stop**. The iframe has `data-testid="html-artifact-frame"` and the page title
as its accessible name. Stop removes the iframe and disables the button.

## Response policy

Every `/a/:id` response, including refusal and method errors, carries:

```text
Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline' data: blob:; style-src 'unsafe-inline' data: blob:; img-src data: blob:; media-src data: blob:; font-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src about: data: blob:; frame-ancestors <PUBLIC_URL origin>; sandbox allow-scripts
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: cross-origin
Cache-Control: no-store
```

No `Set-Cookie`. Successful execution has `Content-Type: text/html; charset=utf-8`.
No conditional or range response bypasses authorization. Ordinary `/a/:sha/:name`
attachments keep `safeServe`; this one-segment route does not replace them.
The application shell sends `Content-Security-Policy: frame-ancestors 'self'`.

`frame-ancestors` uses the origin of `PUBLIC_URL`. If the gate uses a proxy,
start the app with `PUBLIC_URL` equal to that proxy origin.

The iframe has `sandbox="allow-scripts"`, empty `allow`, and
`referrerpolicy="no-referrer"`. The no-data bridge accepts only its own frame's
window with opaque origin `null`. Messages use `{ id, method, params }` and
methods `ready`, `resize`, `openLink`. Unknown fields never choose a resource.
The bridge drops invalid, oversized and excess calls. Link opening requires
application confirmation of the complete URL and uses `noopener`.

## Local run

Use Node 24 or later. Install the locked dependencies through `sfw npm ci`
with the repository's licensed HeroUI access configured. Copy `.env.dev.example`
to `.env`, set `FOLIO_BOOTSTRAP_ADMIN_EMAIL=admin@example.com`, then run:

```sh
docker compose -f docker-compose.dev.yml up -d
npm run dev
```

The server is `http://localhost:4870`; the browser is
`http://localhost:4871` (`PUBLIC_URL`). Vite already proxies `/a/`.
Create the first administrator through the sign-in page, create a private
space, enable HTML artifacts with that browser session, and upload synthetic
HTML with the routes above. Existing `e2e/` stacks show disposable database,
account and cookie helpers. Never seed real private content.

For an isolated gate database, start a disposable container with no volume:

```sh
docker run -d --name artifact-gate-pg \
  -e POSTGRES_USER=folio -e POSTGRES_PASSWORD=folio -e POSTGRES_DB=folio \
  -p 127.0.0.1::5432 postgres:17-alpine
docker port artifact-gate-pg 5432/tcp
```

Read the assigned host port from `docker port`. Set
`DATABASE_URL=postgres://folio:folio@127.0.0.1:<port>/folio` for both the app
and database assertions. App startup runs all migrations. Use
`docker exec artifact-gate-pg psql -U folio -d folio` for SQL assertions.
After the gate, remove its container with `docker rm -f artifact-gate-pg`.
Do not use a live database. Existing unit tests use `server/db/testSchema.ts`
to create a separate schema under the supplied `DATABASE_URL`.

The production path is `npm run build`, then `npm start` with `PUBLIC_URL`
set to the origin serving the built app. AF12 resource isolation and AF15–AF16
separate-host deployment remain production gates before public launch.

## Private store and deletion

Artifact bytes live only in Postgres `html_artifact_blobs`, with separate
`artifact_sha256` references on `page_content` and `page_versions`. Their
`blob_sha256` fields stay null. No artifact upload publishes global asset
metadata or an object in the public asset namespace. The public two-segment
`GET /a/:sha/:filename` cannot find a private-only artifact hash.

Only the authenticated one-segment `GET /a/:id` reads private bytes.
`?download=1` downloads the current version, even when execution is off.
`?rev=<number>&download=1` downloads a history version under current page
authority. Existing file and history download routes redirect here.
The route segment counts differ; neither route is a prefix wildcard.

Migration 078 owns private-byte deletion. Its deferred constraint triggers
`html_artifact_content_gc`, `html_artifact_version_gc` and
`html_artifact_blob_created_gc` call `collect_html_artifact_blob`. At commit,
a blob without any content or version reference is deleted. Trash purge,
space deletion, erasure cascades and reference updates use this rule.
Copy, history and trash references retain their blob until the last one goes.
A failed or unreferenced upload leaves no private bytes after its transaction.
There is no scheduled sweeper and no retention grace period.

## Restored history and existing orphan cleanup

All page kinds now keep their full history when restored from trash. The
old version rows move to the new page id in the restore transaction. Migration
079 adds `page_versions_content_owner` (`ON DELETE CASCADE`) so history cannot
outlive its content row. The migration logs an existing-orphan count and
row-id fingerprint before removing anything. For a nonzero count it fails
without deletion unless the operator approved that exact report.

After approval, run the migration with this PostgreSQL session option:

```sh
PGOPTIONS='-c sotai.orphan_versions_approval=<count>:<fingerprint>' \
  ./node_modules/.bin/tsx db/migrate.ts
```

Use the count and fingerprint from that database's failed migration report.
Do not approve a different database from a saved report. No approval is needed
on a fresh database (zero orphans). The migration logs the removed count too.
The server's migration runner forwards PostgreSQL notices to its log.
