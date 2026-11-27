# Artifact page gate

Browser gate for HTML artifacts served from the application's own host at `/a/:id`,
isolated by a CSP sandbox (ADR 0045 and its addendum). The interface it follows is
`docs/adr/0045-html-artifacts-interface.md`. An independent author wrote the cases from the
failure list AF01–AF25. The implementer must not weaken them.

## Run

Against the application (Chromium, Playwright from the repo). The lifecycle cases (`[LC*]`) read
and write the gate's own disposable database, so start one with no volume, a Redis, and the
application with `PUBLIC_URL` equal to the proxy origin:

Save this service configuration as `/tmp/artifact-gate-services.yaml`:

```yaml
services:
  postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: sotai
      POSTGRES_PASSWORD: sotai
      POSTGRES_DB: sotai
    ports: ["127.0.0.1::5432"]
  redis:
    image: redis:7-alpine
    ports: ["127.0.0.1::6379"]
```

Start the services. Use their published ports in the application commands:

```sh
docker compose -p artifact-page-gate -f /tmp/artifact-gate-services.yaml up -d
docker compose -p artifact-page-gate -f /tmp/artifact-gate-services.yaml port postgres 5432
docker compose -p artifact-page-gate -f /tmp/artifact-gate-services.yaml port redis 6379
npm run build
env NODE_ENV=production PORT=4985 PUBLIC_URL=http://127.0.0.1:4981 SOTAI_BOOTSTRAP_ADMIN_EMAIL=bootstrap@example.com \
  DATABASE_URL=postgres://sotai:sotai@127.0.0.1:<pg-port>/sotai REDIS_URL=redis://127.0.0.1:<redis-port> \
  SOTAI_SECRET=artifact-gate-local-fixture-only-32-bytes node --import tsx server/index.ts &
AP_APP_URL=http://127.0.0.1:4985 AP_DATABASE_URL=postgres://sotai:sotai@127.0.0.1:<pg-port>/sotai \
  npm run gate:artifact-page -- --target=app
docker compose -p artifact-page-gate -f /tmp/artifact-gate-services.yaml down -v
```

The browser reaches the application only through the gate proxy on `http://127.0.0.1:4981`
(`AP_PROXY_PORT`). The proxy is the application origin, so `PUBLIC_URL` must be that origin.
The bootstrap administrator email must be `bootstrap@example.com`, as in the other live gates.
The gate enables HTML artifacts itself and signs in once per run (a failed sign-up would count
toward the application's sign-in limit; a limited run is reported `INVALID RUN`, not red).

Other runs:

```
npm run gate:artifact-page -- --target=app 'AF01a'      # one case (title regular expression)
npm run gate:artifact-page -- --target=app --plants     # clean run, then every planted fault
npm run gate:artifact-page -- --target=stub --plants    # same against the stub (no database cases)
npm run gate:artifact-page -- --target=stub --plant=allow-same-origin
```

`--target=stub` runs against `stub-app.ts`, a small server that answers the documented
interface, without the database cases. It proves nothing about the product. The exit code is 0 only when the clean run is
green and every plant turned its cases red.

Cases: `isolation.spec.ts`, `access.spec.ts`, `viewer.spec.ts` (browser), `lifecycle.spec.ts` (database), helpers in `harness.ts`.
Outputs: `artifacts/report.md` (clean results and the plant table), `artifacts/test-results-*`
(a trace and screenshot for each failing case; not committed).

## Servers the gate starts

| Server | Host | Role |
| --- | --- | --- |
| proxy | `127.0.0.1:4981` | The application origin for the browser. Logs every request. Applies a planted fault to the response. Serves `/__gate/frame`, an application-origin page that holds a cookie, storage, IndexedDB and DOM secrets and frames the artifact with no `sandbox` attribute, so only the response header isolates it. |
| counter | `localhost:4982` | Any artifact request to another host lands here. The clean run must leave it empty. |
| foreign | `localhost:4983` | A page on another site that frames the artifact. |

The artifact is `probe.ts`: it tries every escape (cookie, storage, IndexedDB, `parent` and
`top` DOM, top navigation, popup, forms, modals, fetch, XHR, image, script, style, font,
frame, WebSocket, EventSource, beacon, and the same-host API with credentials) and reports
each result. It also checks that an inline script, an inline style and a `data:` image work,
so a green case is not a broken page.

## Coverage map

| Case | AF id | What it proves |
| --- | --- | --- |
| `[AF01a]` | AF01 | Framed by an application page: `window.origin` is `null`; cookie, `localStorage`, `sessionStorage`, IndexedDB, `parent.document` and `top.document` throw. |
| `[AF01b]` | AF01 | Opened directly at `/a/:id` (a link to it): same denial. |
| `[AF01c]` | AF01 | `document.cookie` read and write throw, framed and direct; the cookie jar is unchanged. |
| `[AF02]` | AF02 (browser half) | The viewer frame on the normal page route has `sandbox="allow-scripts"` only, empty `allow`, `no-referrer`, no `srcdoc`. The source-scan half (no other frame takes artifact content) is not covered. |
| `[AF03a]` | AF03 | No top navigation, no popup. |
| `[AF03b]` | AF03 | No form submission, to itself or to a new window. |
| `[AF04]` | AF04 (modals) | No `alert`, `confirm` or dialog. |
| `[AF04b]` | AF04 (label) | The viewer shows **Sandboxed content** outside the frame. |
| `[AF12]` | AF12 (Stop) | **Stop** removes the frame and disables itself. Resource isolation is a stated limit. |
| `[AF05a]` | AF05 | No request reaches another host by any of 12 channels. |
| `[AF05b]` | AF05 | Same host: a credentialed `fetch()` and `POST` to the application API are refused and never reach the server. |
| `[AF17]` | AF17 | Every `/a/:id` response (owner, reader, stranger, anonymous; GET, HEAD, POST, OPTIONS, Range, conditional, unknown id) carries the exact policy, and none sets a cookie. |
| `[AF18]` | AF18 | A page on another site cannot frame the artifact. A positive control shows the application origin can. |
| `[AF19a]` | AF19 | Anonymous and a signed-in stranger get no bytes, by GET, HEAD, Range and conditional requests, and in a browser. |
| `[AF19b]` | AF19 | After revocation, a reload and a new visit give no bytes. |
| `[AF19c]` | AF19 | The bytes are not in the public store: `/a/<sha256>/demo.html`, with the sha computed from the uploaded bytes, gives no bytes without a session and with another user's session. |
| `[AF13]` | AF13 | A page list mounts no artifact frame and requests no artifact. |
| `[AF25a]` | AF25 | The artifact cannot frame the application. |
| `[AF25b]` | AF25 | The shell and the artifact page send `frame-ancestors 'self'`. |
| `[URL]` | ADR option 4, interface note ("no body in the URL") | No URL, frame URL or `data:`/`blob:` document URL carries the artifact bytes, in three modes. |
| `[LC1]` | AF19 / lifecycle | Trashing keeps the private bytes; a permanent purge removes the `html_artifact_blobs` row and every reference. |
| `[LC2]` | lifecycle | Deleting and purging a space leaves no private bytes of its artifacts. |
| `[LC3]` | lifecycle | The bytes stay while another page or a history version references the hash; they go with the last reference. |
| `[LC4]` | lifecycle | Race: one transaction removes the last reference to a hash while another upserts the blob and adds a reference. 40 randomized runs (`AP_RACE_RUNS`): random order and delays; both commit, no reference points to a missing blob, the added reference keeps its blob. |
| `[LC5]` | lifecycle | Duplicate, trash, restore, delete, purge: no blob and no `page_versions` row remain; the original keeps its bytes meanwhile. |
| `[LC6]` | restore keeps history (2026-11-14) | After trash and restore the restored id lists every earlier version in order (`[top+2, top+1, ...earlier]`, earlier `created_at` unchanged) and the old id holds none. |

## Planted faults

A plant rewrites what the application answers, inside the proxy, like a real defect. It
never touches product code. `plants.ts` holds each plant and the cases it must turn red.
The last run's table is in `artifacts/report.md`.

| Plant | Fault |
| --- | --- |
| `allow-same-origin` | Sandbox gains `allow-same-origin`. |
| `no-sandbox` | The `sandbox` directive is removed. |
| `top-navigation`, `popups`, `modals` | The sandbox gains that token. |
| `forms` | Sandbox gains `allow-forms` and `form-action` is dropped. |
| `connect-open` | The CSP allows every network source. |
| `connect-directive-missing` | The explicit `connect-src` is removed (the header case catches it; `default-src 'none'` still blocks). |
| `frame-src-open` | Nested frames to any URL. |
| `frame-ancestors-open` | `frame-ancestors` removed. |
| `shell-frameable` | The shell loses `frame-ancestors`. |
| `set-cookie`, `sniffing` | A cookie is set; `nosniff` is removed. |
| `serve-cached` | A refused read gets the bytes of an earlier allowed read. |
| `global-asset-store` | The bytes are also in the global store: `/a/<sha256>/<name>` serves them. |
| `bytes-in-url` | The page writes its text into its URL fragment. |
| `gc-disabled` (database) | The blob collector never deletes. |
| `gc-ignores-versions` (database) | The collector no longer counts `page_versions`. |
| `gc-without-lock` (database) | The collector skips the blob row lock that writers hold. |
| `restore-leaves-versions` (database) | A trigger stops version rows from moving to the restored id. |
| `label-removed`, `stop-ignored` | The outside label disappears; a click on Stop never reaches the application. |
| `viewer-same-origin` | The viewer frame gets `allow-same-origin` and `allow`. |
| `list-mounts` | A list mounts the artifact frame. |

## Not covered

- AF06: not preventable by design.
- AF07–AF11, AF14, AF21–AF23: bridge messages, per-frame limits, Markdown, print, export,
  import and version history. They need the bridge, the viewer's message handling and the
  print and import routes. The interface note gives no test hooks for them.
- AF15, AF16: deferred to the separate domain.
- AF20: the ordinary attachment route; no upload helper for a non-artifact `.html` is in the note.
- AF24: needs an application started with the feature off.
- The AF02 source scan (no other frame takes artifact content).
- The last-editor text of the label, and the bridge (`ready`, `resize`, `openLink`).
