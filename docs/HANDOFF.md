# Hand-off

The current state of Sotai, for whoever picks the work up next — a person or
an agent. It describes what exists now. It is rewritten with every public
update rather than appended to, so there is no history to dig through.

Version: **0.4.0**.

Root Vitest excludes `e2e/**/*.spec.*`, so new Playwright gate folders need
no exclusion entry. `e2e/auth/*.test.ts` uses its dedicated Vitest config.

Cold client test imports run in setup. Fresh-browser helpers prewarm and
discard a module graph, then keep real reboots inside the behavior check.
The i18next prewarm check rejects application initialization.

## What Sotai is

A team wiki whose content lives in Postgres and an asset store. People write in the browser, together
and in real time; AI agents read and write the same pages through MCP; a space
can be published as a read-only website. One server process, PostgreSQL, Redis,
and an asset store.

## How it is put together

| Part | What it does |
|---|---|
| `server/` | Fastify: REST API, authentication and access, real-time collaboration, MCP, the assistant runtime, import and export |
| `web/` | React 19 interface: CodeMirror 6 editor, data tables, Excalidraw whiteboards, administration |
| `shared/` | Contracts between server and client (`contracts.ts`), the data-table codec, form codec |
| `db/migrations/` | Forward-only SQL migrations, applied at startup |

| Storage | Holds | Can it be rebuilt? |
|---|---|---|
| PostgreSQL | Text content, versions, settings, accounts, access rights, sessions, tokens, the search index, page order for file pages, collaborative-editing snapshots (and with them whiteboard reactions), backups of live text the server replaced, trash records, notifications, the publishing settings of public sites, shared AI keys (encrypted), assistant conversations and analytics | The derived index can be rebuilt from content rows. Content and operational state need backups |
| Redis | The sign-in rate limit, locks, presence | Transient by design |
| Asset store (local disk or S3) | Binary page versions and attachments, addressed by content hash | No |

Some limits are only in the memory of the server process, not in Redis: the
limits on public-site downloads and on questions to Sotai AI, the cache that
maps hosts to public sites, and the demo-mode limits on `/mcp`. A restart resets them, and a second process would count on its own.

### Pages and files

| Kind | File | Notes |
|---|---|---|
| Document | `*.md` | Title is the first `#` heading. Front matter holds Sotai's own keys (`id`, `order`, `status`, `icon`, `cover`); keys written by other tools are kept as they are.  |
| Whiteboard | `*.excalidraw.svg` | An SVG with the editable scene embedded |
| Data table | `*.table.md` | Schema and views in front matter, rows as a GFM table |
| Form | `*.form.md` | Paired one to one with a data table |
| PDF | `*.pdf` | View only. Never written to by Sotai |
| Office | `*.docx`, `*.xlsx`, `*.pptx` | View only, rendered in the browser |

A page with children takes one of two shapes: `X/index.md`, or `X.md` with a
folder `X/` next to it. Every operation that moves, renames, deletes or
restores a page has to handle both.

**PDF text.** `page_ocr` holds derived text per page and immutable blob. One
worker runs Poppler and English Tesseract after commit. It caps jobs at
`OCR_MAX_PAGES` (default 50), three claims and 80 seconds from the first
claim. The cap does not guarantee that many pages fit the deadline. Startup
and 60-second sweeps recover missing and interrupted jobs within their budget.
The result and search index commit together after checking the live page and
blob under the content row lock. Child tools receive no server secrets; Linux
also enforces their memory limit. CPU/file limits apply on Linux and macOS.
MCP returns status, safe errors, bounded text and `ocrTruncated`. Search keeps
the full text; public/shared previews omit it. The page revision and PDF bytes
do not change. See OCR-REPORT.md.

**Replacing a file page.** A PDF or Office page can be given a new file
(`server/filePages.ts`). The page id never changes, so everything keyed by it
(access rules, shares, stars, the URL) carries over; only the bytes and, if the
extension differs, the last part of the path change.

- `POST /api/pages/:id/file` takes one multipart `file`, runs the same name and
  magic-byte checks as the upload that creates a file page, needs the editor
  role and a write scope, and is not reachable through share links. Any of the
  four types may replace any other (pdf to pptx and back). It answers with the
  page plus `previousRev`.
- Every replace commits a new numeric revision and an explicit version. The
  blob reference, path, size and content revision share one transaction.
- `previousRev` identifies the version that Undo restores.
- `GET /api/pages/:id/history/:rev/file` reads the immutable bytes at a revision.
  An old revision keeps its original extension and serving policy.


### Real-time collaboration

One Yjs document per open page, in a room named by the page id, over
`/collab`. Documents, data tables and whiteboards all use it. The server
loads the committed snapshot under a row lock when the room opens. A flush
commits the body and snapshot about 800 ms after a change.

Viewers get a connection whose updates the server discards, and a page the
person may only view (page access) opens read-only instead of in an editor
whose typing would be dropped. A write made by an agent goes through the live
document when the room is open, so it appears in every open tab at once.

**Typed text must reach the server, and the browser must know it did.**

- *Editor to document.* `web/src/editor/collab-sync.ts` replaces
  y-codemirror's sync plugin. It never throws, compares the editor with the
  `Y.Text` after every change and repairs any difference, and hands the
  `Y.Text` whatever only the editor had when the view goes away. CodeMirror
  switches a plugin off for good when it throws once; an earlier plugin did
  exactly that and left text on screen that the document never saw.
- *Local copy.* The page's IndexedDB copy is reopened and rewritten in full
  when its connection breaks (another tab may delete it). It is deleted only
  after a matching accepted checkpoint from the current socket covers the
  local updates (ADR 0034). Its state vector must also cover local insertions.
  Ordinary sync replies and y-websocket's `synced` flag cannot confirm edits.
  `web/src/app/collabAck.ts` captures each checkpoint after preceding updates,
  including deletions. Read-only refusal keeps pending work and ends confirmation
  waits unsuccessfully. The badge and offline panel show the refusal reason.
  A fresh socket must resend and confirm the work before cleanup.
  `beforeunload` asks before a tab with pending local edits closes.
- *Server.* A failed flush retains the dirty room and retries with capped
  backoff. A row lock protects the body, snapshot and revision together.
  Live text normalizes CRLF and CR to LF. REST and MCP replacements merge
  with the current room under that lock and publish after the commit.

**Whiteboard reactions** (`web/src/diagrams/reactionsModel.ts`,
`BoardReactions.tsx`) live in a dedicated root of the board's `Y.Doc`,
`reactions: Y.Map`, one key per reaction: `<elementId>|<emoji>|<userId>`.
Adding is a `set`, removing a `delete`; because each triple owns its key, two
people reacting to one shape at once both survive the merge. The scene is never
touched, so a reaction is neither a scene edit nor an undo step. The map
travels over the same socket as the scene, is cached offline with the doc and
is persisted by the room snapshot, which encodes every root of the doc. It is
not written to the SVG file. The add button is not a hover affordance: it shows
only for exactly one selected reactable element (`reactionTarget` in
`reactionsModel.ts`; a bound label stands for its container), in Edit mode, with
the selection tool and no gesture in progress (drag, resize, rotate, text
editing, drawing), at the lower right corner of the selection frame, and the
palette closes when the selection goes. `BoardCanvas` passes
`canReact = canWrite && isEditingNow`: in View mode and for a read-only viewer
the chips are shown but inert, and there is no add or remove.

Other people's carets and selections are drawn by Sotai's own plugin,
`web/src/editor/remote-selections.ts`, swapped in for the one that ships with
`y-codemirror.next` (same awareness `cursor` field and relative positions, so
old and new clients see each other). It emits one mark per selection, with the
colour in a CSS variable, and no line decorations. The presence fade in
`editor.css` dims the selection background and the caret after a peer has been
idle for a few seconds; it must only ever touch those. Building the
decorations never throws: positions are mapped from the `\r\n` text of the
`Y.Text`, clamped and sorted, a failure keeps the previous set, and a caret that
would fall inside an atomic range (a replaced list marker, a widget) is moved
to its edge. It is presentation only and writes nothing to the document.

The sidebar tree has its own signal. Database triggers on the page tables
publish through PostgreSQL `LISTEN`/`NOTIFY`; the server listens on a
dedicated connection and sends `{type:'tree', space, v}` over the per-user
`/events` socket, only to sessions that can read that space. The client
answers by invalidating its tree query, with a little jitter. Signals are
coalesced, so a burst of changes costs a few refreshes, but the last change
of a burst always shows within a second or two.

### Inline syntax and the editor

The editor has three parsers for the same text, and an inline construct has to
exist in each: the Lezer grammar of the editor (`web/src/editor/*-syntax.ts`),
the remark/micromark pipeline of Reading (`web/src/markdown/pipeline.ts`), and
the server's export and import code (`server/export/`, `server/confluenceImport.ts`).
Plain TypeScript with no DOM lives in `shared/` so both sides import it.

HTML print and PDF export render Mermaid fences on the server with Pele
(`server/export/pele.ts`), through the shared print pipeline. Each SVG has
its own ID prefix and uses the web diagram font. Diagram links and images
are disabled, so diagrams need no network or browser JavaScript. If Pele
rejects a fence, the export keeps its source and shows Pele's error message.
Pele is a production dependency so the runtime container can render it.
The export gate passes all seven checks; the targeted export tests and
typecheck pass. Container verification stops at `npm ci --omit=dev`: the
lockfile lacks `@emnapi/core@1.11.3`, `@emnapi/runtime@1.11.3` and
`@emnapi/wasi-threads@1.2.3`. The unchanged `d26d1aa` manifests fail the
same check. A production container run remains unverified.

- **Status tag**, `:status[Done]{color=green}`: a remark text directive.
  `shared/status.ts` holds the palette (grey, blue, green, yellow, red,
  purple; anything else is grey), the label escaping and the parser of the
  attributes. Reading renders `span.sotai-status.sotai-status--<colour>`; Live
  edit shows an atomic badge widget with a popover (`status-widget.ts`). The
  label is stored as typed; capitals come from CSS, so search, export and copy
  keep the original characters. Search indexes the label and strips the syntax
  (`stripStatusDirectives`), so the colour is never a search hit. PDF and DOCX
  take the colours from `STATUS_PALETTE`, which is kept equal to
  `web/src/markdown/status.css` by hand. A Confluence status macro (rendered
  lozenge or storage-format macro) becomes the tag; inside a table that has to
  stay raw HTML, the styled span is kept, and Reading renders it identically.
- **Underline**, `++text++`: a delimiter pair resolved like `~~`. The Lezer
  rule is `web/src/editor/underline-syntax.ts`, the Reading/export rule is a
  micromark extension in `shared/underline.ts`; the two copies must stay in
  step. Exactly two plus signs, with the same left/right flanking rules as GFM
  strike-through, so `C++`, `a + b` and `+++` stay text. It renders as `<ins>`.
  `<ins>` and `<u>` written as raw HTML on old pages are still read and shown
  underlined. `underline-migrate.ts` is a pure function that rewrites such
  pairs as `++` (un-crossing `<ins>**x</ins>**` into `**++x++**`), converting
  a pair only if the result really parses and counting the ones it left;
  nothing in the application calls it, and nothing runs it by itself.
- **Copy and cut** in Live edit (`copy-markdown.ts`, `copy-html.ts`): the
  selection is mapped back to source through the syntax tree. Every inline
  construct the selection cuts into contributes whatever part of its opening
  and closing marker the selection does not already contain; block prefixes
  (`## `, `- `, `> `) come along only when the selection covers the start of a
  line. The clipboard gets `text/plain` (that Markdown) and `text/html` (the
  rendered result). Adding an inline form to the grammar means adding a line
  to the table of layers in `copy-markdown.ts` and a test. Pasting HTML from
  Sotai or from Reading goes through `html-paste.ts`, which turns highlight,
  status tags and strike-through back into their Markdown.
- **Lists** in Live edit are drawn like Reading: a bullet widget replaces the
  marker (disc, circle, square by depth), nested items indent per level with a
  hanging indent, numbers stay real text, task items show the checkbox. In
  Reading, markers hang in a gutter outside the item.
- **Table cells** have a flat inline tokenizer of their own
  (`gfm-table.ts`); it now builds a nested tree, so a cell draws bold inside
  underline, highlight inside bold and a status tag, and reading a rich cell
  back keeps underline and highlight.

### Content persistence

Explicit writes insert a version in their transaction. Collaborative flushes
restart a 90-second quiet-version timer. A failed flush retries with capped
backoff. Open rooms merge with the locked snapshot before content is committed.
Space settings use Postgres rows and etags. Images use either capability URLs
or logical tree paths backed by immutable assets.

### Offline

An offline page uses a local id and stores its Yjs state in IndexedDB. On
reconnect, a retry key gives one server id. The client changes references and
the URL after the new room is ready, while keeping the editor and selection.

There is no service worker: Sotai itself is loaded from the server.

### Access

Roles per space (admin, editor, viewer); space visibility (`private`, `instance`
for reading by every active user, or `public` for reading by anyone, see
"Public sites"); page-level access that can only narrow what the space allows
and is not inherited by child pages. An active instance administrator can
read every live resource. Admin-only content reads go to the space audit.
The access matrix batches space-level grants and revokes. Agents do not
receive admin read. Before deployment, run `npx tsx scripts/authz-log-check.ts`
on an ordered authorization log export. The independent access-matrix gate
and browser verification remain open.
An invitation opened by someone who is already signed in can be accepted with
that account; signing out is a separate secondary action.

Every path that returns content filters by these rules: the tree, search,
quick switcher, subtree, backlinks, collaboration, MCP, export. The public
site applies its own, narrower policy (see below).

**Public-demo mode** (`server/demo.ts`, `SOTAI_DEMO_MODE=1`) is inert unless
switched on (for a shared demo instance with one login and a data reset
every 24 hours): `GET /api/auth/state` then carries the demo accounts (to
signed-out visitors only) and the reset interval, the sign-in screen shows
account cards and the app a banner. For everyone in that mode, tokens, the
assistant and AI keys, endpoints that reach a host the caller picks (git,
Confluence import), space creation, share links, invitations, name changes,
changing a space's visibility or publishing settings and setting shared AI keys
answer 403, and uploads are capped. Demo accounts may be space administrators for editing `.agent`, but delete/rename space, members and roles, git sync, page permissions, trash purge and removing `.agent` itself answer 403 (`server/demo.ts`); `/mcp` and the OAuth credential endpoints are rate and size limited (`server/demoLimits.ts`, `SOTAI_DEMO_MCP_RPM`, `SOTAI_DEMO_MCP_WRITES_PER_HOUR`). **`TRUST_PROXY`** (`server/trustProxy.ts`,
off by default) lets `request.ip` come from `X-Forwarded-For`, but only from a
proxy on a loopback or private address; without it the sign-in rate limit is
one bucket for all visitors behind a proxy.

**Link previews** (`server/pageMeta.ts`): link-preview bots read the raw HTML
and never run the app's JavaScript, so `index.html` is rewritten per request
(`/`, `/index.html` and the SPA fallback) with `description`, `og:*`,
`twitter:*` and the page title. A plain instance gets neutral defaults and
`/og/og-sotai.png`; demo mode gets its own text and `/og/og-demo.png`;
`SOTAI_OG_TITLE`, `SOTAI_OG_DESCRIPTION` and `SOTAI_OG_IMAGE` override each.
Every value reaches an HTML attribute and is escaped. Share links
(`server/shareMeta.ts`) run on top and replace title, description and URL with
the shared page's own.

**Optional analytics** (`server/analytics.ts`, `web/src/analytics/`) is off
unless `SOTAI_POSTHOG_KEY` is set, and then it is the operator's own PostHog
project. Without a key `GET /api/auth/state` carries no analytics block, the
browser never loads the library, and the server never opens a connection.
Only event names, page kinds and space slugs are sent, never page content,
titles, search words, names or e-mail addresses; there is no identify call, no
person profile, no cookie (the id is in `sessionStorage`), and Do Not Track
turns it off. Session replay masks inputs and page content. The two OAuth
consent steps are server-rendered pages without scripts, so the server reports
them itself with the same anonymous id. Anything new that is sent must be
added to this list and to `docs/INSTALL.md`.

### Sign-in

Sign-in is Better Auth, in process, at `/api/auth/*`, on the same PostgreSQL
(migration 050 creates its tables). `GET /api/auth/state` drives the web app.

- `server/auth/betterAuth.ts`: the Better Auth configuration (email and
  password, Microsoft Entra ID, personal access tokens, MCP OAuth provider).
- `server/auth/identity.ts`: the one Identity seam. It resolves a request to
  `{user, kind, scopes, credentialId}` for REST, MCP and sockets.
- `server/auth/signupPolicy.ts`: who may sign up (an invitation for that
  email, or `SOTAI_BOOTSTRAP_ADMIN_EMAIL` once).
- `server/auth/liveConnections.ts`: closes sockets (code 4401) when a session
  ends or a user is disabled.

`SOTAI_SECRET` (32 characters or more) also signs cookies and encrypts
sign-in state.

### Public sites

A space whose visibility is `public` is also a read-only website for people
without an account. It is the running application in a second mode, not a
static export: nothing is copied, and the publishing settings live in
PostgreSQL, not in Git.

- **Visibility.** `public` includes `instance`: every active user stays an
  implicit viewer, so signed-in people read a public space exactly as they read
  an open one. The one predicate is `spaceOpenToInstance()` in
  `shared/contracts.ts` (sessions, page access and the access matrix use it);
  SQL says `visibility IN ('instance','public')`. Migration 038 widens the
  check constraint and adds `public_subdomain`, `public_domain`,
  `public_allow_download` and `public_allow_assistant` (the two hosts are
  unique).
- **An anonymous caller is not a `User`.** The policy is a set of page ids,
  `publicReadablePageIds(slug)` in `server/publicSites.ts`: every page, minus
  pages with a `page_access` row, minus `.agent/**`, minus `_templates/`.
  `isPublicPage` is the point check used by collaboration, page, export and
  MCP code; `publicMayReadFile` decides files (a file is public only if a
  public page uses it). A restriction is not inherited, so the children of a
  locked page stay public. The documents say so; the publishing dialog only
  says that restricted pages stay hidden.
- **Settings.** `GET|PUT /api/spaces/:space/public-settings` (cookie session
  only; space or instance administrator; audited as `space.public_settings`
  and `space.visibility`; refused for demo accounts). Changing visibility
  clears the host cache.
- **Addresses.** `<PUBLIC_URL>/public/<slug>[/p/<id>]` always;
  `<label>.<PUBLIC_SITES_DOMAIN>`; a custom domain. `resolvePublicSiteByHost`
  maps the `Host` header (behind `TRUST_PROXY`, `X-Forwarded-Host`) to a space
  and caches it for ten seconds in process memory. The host of `PUBLIC_URL` is
  never a site. On a site host `index.html` carries a `sotai-public-site` meta
  tag (`server/pageMeta.ts`), the SPA mounts the site at `/` and redirects
  `/public/<slug>/…` and `/s/<slug>/…`. The session cookie is bound to its
  host, so a reader on a subdomain or a domain is always anonymous; "Sign in"
  leads to the main host, and `GuestGate` sends signed-out visitors of
  `/s/<slug>/…` of a public space to the site (`?signin=1` opts out).
- **Server.** `server/publicSiteRoutes.ts`: anonymous `GET /api/public/site`
  (by Host), `/api/public/spaces/:slug`, `…/tree`, `…/pages/:id`, `…/resolve`
  and `…/search` (query cut at 200 characters, at most 50 hits). `buildPageDoc`
  is shared with `/api/pages/:id` and the share route. Downloads
  (`…/pages/:id/export.md|pdf|docx`) exist only when the space allows them;
  PDF and DOCX are limited per address (`PUBLIC_EXPORT_PER_MINUTE`, a sliding
  window in `server/rateLimit.ts`), Markdown is not.
- **Web.** `web/src/app/public/**` is mounted outside `AuthProvider`, because
  the shell and sidebar need a session. Documents arrive as Markdown over HTTP;
  a data table is a live read-only grid over the collaboration socket as an
  anonymous viewer whose awareness is silent (no names or cursors go in or
  out); a whiteboard is a static SVG; a form is view only; PDF and Office files
  come through `/files/<space>/…`. `web/src/markdown/publicSite.ts` rewrites
  links and images for guests.

### Agents

- **MCP** at `/mcp`, 40 tools, each with explicit `title` and
  `readOnlyHint` / `destructiveHint` / `idempotentHint` / `openWorldHint`
  annotations, plus a short `instructions` text on `initialize`. `sotai_search` and `sotai_fetch` are read-only twins of `sotai_search_pages` and `sotai_read_page` with the same access rules; they exist because ChatGPT deep research and company knowledge only accept tools with exactly those names. Ready-made client setups live in `integrations/` (placeholders only), and `.claude-plugin/marketplace.json` makes the Claude Code plugin installable from this repository. It accepts a
  personal access token (`sotai_pat_…`) or an OAuth access token
  (`sotai_oat_…`, refresh `sotai_ort_…`); code in `server/mcpRoutes.ts`. The authorization server is Better Auth
  `oauth-provider` under `/api/auth`: discovery, dynamic client
  registration and Client ID Metadata Documents, authorization code with PKCE
  S256 only, consent page `/oauth/consent` (an app page), audience
  `https://<host>/mcp` (RFC 8707). OAuth tokens work on `/mcp` only, never on
  REST, and a `read` grant cannot run write tools. Metadata and audience are
  built from `PUBLIC_URL`, so it must be set to the public address, and the
  reverse proxy must pass `/api/*` and `/.well-known/*` to the app.
- **Markdown links**: `/share/<token>.md` returns a page, or a page with its
  subtree, as one Markdown document.
- **The built-in assistant** runs on the server as a job, survives a closed
  browser, and uses the MCP tool implementations in-process. In Ask mode the
  write tools are refused by the server. The Cursor agent is given **no
  built-in file, shell or network tools** (`tools: ['mcp']`, passed on both
  create and resume): those tools would bypass the application access checks. It sees only the in-process tools (Sotai MCP,
  `report_unanswered_question`, `read_skill`), minus the MCP-only `sotai_search` and
  `sotai_fetch`. A caller with no role in a space
  or page gets "not found", identical to a missing one. `toolAccess.test.ts`
  pins every read tool against a private space, a page hidden by page access
  and `.agent`.
- **Whose key pays** (`server/assistant/sharedKeys.ts`, migration 037). A run
  uses the first key that exists: the person's own (while personal keys are
  allowed), then the key of the space the question is asked in, then the key of
  the instance, then `CURSOR_API_KEY`. This applies only while Cursor is the
  instance runtime. `resolveApiKey(userId, space)` in
  `server/assistant/cursorKeys.ts` is the only place that decides;
  `GET /api/assistant/settings?space=` reports `apiKeySource`
  (`personal`, `space`, `instance`, `environment` or `none`) and
  `personalKeysAllowed`. Instance administrators set the instance key and the
  policy (`GET|PUT|DELETE /api/admin/assistant/key`, `PUT
  /api/admin/assistant/key-policy`); space administrators set the key of their
  space (`GET|PUT|DELETE /api/spaces/:space/assistant-key`). All of these need
  the cookie session and are refused in demo mode. Shared keys are encrypted
  with `SOTAI_SECRET`, the API never returns one (only the key's name, the
  Cursor account, who set it and when), and every change is audited
  (`assistant.instance_key_set|removed`, `assistant.space_key_set|removed`,
  `assistant.key_policy`). When personal keys are off, a stored personal key is
  ignored, not deleted.
- **Ask Sotai AI on a public site** (`server/assistant/publicRoutes.ts`,
  migration 039). Visitors are anonymous. Their runs belong to a built-in
  system user, "Public visitor" (`users.is_system`): no password, cannot sign
  in, hidden from lists of people, a viewer of public spaces only. The run
  carries `publicSpace` in the MCP actor (`server/mcp.ts`), so `sotai_list_spaces`,
  `sotai_list_tree`, `sotai_search_pages`/`sotai_search`, `sotai_read_page`/`sotai_fetch`,
  `sotai_table_list` and `sotai_get_backlinks` answer only about that one space and
  only about its public pages; `sotai_page_history` and `sotai_page_at_sha` are refused,
  there are no write tools, and any mode other than Ask is rejected
  (`server/assistant/tools.ts`). Routes: `POST
  /api/public/spaces/:slug/assistant/runs`, `GET …/runs/:runId/events`, `POST
  …/runs/:runId/stop`, `GET …/conversations/:id`. A conversation is reached only
  with the guest token of the browser that started it (the database stores its
  SHA-256 hash, compared in constant time). Answers: 404 when the space is not
  public or the switch is off, 403 in demo mode, 409 when no key exists, 429
  with `Retry-After` past the limits (per address, `PUBLIC_ASSISTANT_RUNS_PER_HOUR`,
  default 50; per site, `PUBLIC_ASSISTANT_SPACE_RUNS_PER_HOUR`, default 500;
  both in process memory). The key is resolved space, instance, environment.
  The `.agent` rules of the space are part of the prompt of these runs too.
  The conversations show up in the assistant analytics under "Public visitor".
- **`.agent`**: pages in this folder of a space are added to every assistant
  run in that space, up to about 60,000 characters, cut at a page boundary.
  The folder is visible to space administrators only.
- **Assistant analytics** (migration 032): ratings of answers, a periodic
  survey, and questions the assistant reported through the built-in
  `report_unanswered_question` tool. They are read at `/admin/assistant`
  (`/api/admin/assistant/*`), which needs a cookie session; a token is
  refused. An instance administrator sees everything; a space administrator
  (explicit `admin` role) sees only runs in their spaces and, inside them, only
  those runs' messages. The rule is applied in SQL (`visibleMessage` in
  `server/assistant/adminRoutes.ts`), never by filtering in JS, and a filter by
  someone else's space is refused. Opening a conversation is written to the
  audit log (`assistant.conversation_viewed`, lowercase id as target); the
  conversation page reads it back as "Who opened this conversation" (migration
  033, a partial index). Reading that list is not itself audited, and the page
  must not reload a conversation on window focus, since each load counts as an
  opening.
  The `missing` argument of `report_unanswered_question` is described to the
  model as a short statement of the gap plus Markdown links to pages read in
  that run (`[title](/s/<space>/p/<id>)`), never invented ones; the description
  is pinned in `analytics.test.ts`. `GET /api/admin/assistant/access` also
  returns `spaceRefs` (`{slug, name}`) so the space administrator's note can
  show names. `insertUnanswered` takes an advisory lock per run: the same
  question (case, spacing and trailing punctuation ignored) in one run is not
  recorded twice, an empty `missing` is only completed. There is no unique
  index, so no migration.

## What must never break

- Postgres holds text, versions, properties and collaborative snapshots.
  The asset store holds binaries. Both need backups.
- The collaborative-editing snapshot is not a cache. Deleting it or dropping
  sockets to force a reload duplicates content in clients that still hold the
  old document.
- Whatever Sotai writes into a Markdown table must remain a valid GFM table
  that GitHub and GitLab render without debris.
- The tree signal carries no titles, paths or page ids, and goes only to
  sessions that can read the space. The tree itself is always fetched
  through the access checks.
- A table cell must not re-render in the middle of input-method composition.
  During composition the cell only reads the DOM; cleanup waits for
  `compositionend`.
- Sotai never writes into a PDF or an Office file. Replacing a page's file
  swaps the whole file; it never edits one.
- A file replace or restore commits a new content revision and explicit version.
- Binary history reads bytes without text decoding.
- `previousRev` is the numeric revision that Undo restores.
- An empty whiteboard scene never overwrites a non-empty file.
- Access is checked on the server. The interface hiding a button is not a
  guard.
- A token never has more rights than its owner. Administrative and access
  operations are cookie-only.
- A disabled user is refused everywhere (cookie, token, OAuth token, sockets).
  The last active instance admin cannot be disabled or demoted.
- An invitation is pinned to one email address and works once.
- No automatic account linking: a Microsoft sign-in for an email with a
  password account is refused. Only the signed-in user links a Microsoft
  account, from Settings, with the same email and an allowed tenant
  (`admitMicrosoftLink`, `server/authorization/microsoftLink.pure.ts`).
- `PUBLIC_URL` is the only trusted origin: a cookie-authenticated write from
  another origin gets 403.
- Page content is data, not instructions.
- Migrations are forward-only.
- The link between the editor and the `Y.Text` never throws and never stays
  switched off. Any exception in a document `update` handler (a local-storage
  provider, for instance) must be caught where it is raised.
- A local copy is deleted only after the current socket accepts its numbered
  checkpoint and the response vector covers its insertions. Refused edits stay
  on the device. "The socket says synced" is not an acknowledgement.
- A live room's text is never replaced without saving the old text first.
- A live room never holds a carriage return.
- A default install sends nothing to anyone. Analytics stays opt-in, behind a
  key the operator sets.
- Remote selections never use line decorations, and no presence style may set
  `opacity` or `visibility` on anything that wraps document text. Fade the
  background and the caret widget only.
- Copy and cut in Live edit put Markdown on the clipboard, not the visible
  characters. Replaced markers (`**`, `==`, `++`, link brackets) are outside a
  mouse selection of the visible word.
- The `++` underline keeps its flanking rule and "exactly two" rule in both
  parsers. Do not write underline as an HTML tag pair: a pair knows nothing
  about the `**` pair around it and the two can cross.
- Importing a Confluence tree must never replace a page that already exists at
  the target, least of all a space's own `index.md`, which the tree does not
  list.
- A Confluence import job publishes as its initiating credential, checked
  again before each page (`publisher` in `server/confluenceImportRunner.ts`).
  Never pass a bare user id to `actorFor` in a job: the kernel then decides as
  the person, also for a token. Still open: a job with no target space creates
  the new space as the person (`resolveOrCreateTargetSpace`).
- A table write with an open room commits on a copy of the room first
  (`writeTableInTransaction`), then reaches the room. Do not write to the room
  and flush afterwards: an error answer then leaves the change in the room.
- A collab socket is handed to a room only when that room is seeded
  (`isDocSeeded` in the upgrade handler). A room that closed during admission
  closes the new socket with 1013, and the client connects again.
- An anonymous request is answered from the public policy and nothing else.
  A route, tool or socket that serves content to someone without a session
  asks `isPublicPage` / `publicReadablePageIds` / `publicMayReadFile`; it never
  widens a normal route to accept no session. Restricted pages, `.agent/**`
  and templates are never public.
- A visitor of a public site must not receive anyone's name, cursor or
  presence: the anonymous collaboration connection is a silent viewer in both
  directions.
- Publishing settings, shared AI keys and their policy are changed by cookie
  session only, never by a token, and never in demo mode. A shared key is never
  returned by any endpoint, is stored encrypted and every change is audited.
- Ask Sotai AI on a public site stays Ask only, confined to one space and its
  public pages, and its conversation is reachable only with the guest token
  that created it. The token is stored as a hash and never logged.
- The host of `PUBLIC_URL` is never served as a public site.
- MCP-only tools (`sotai_search`/`sotai_fetch`) are not offered to the in-app assistant;
  the assistant tool set must not contain URL/path/command-looking tools. The
  external `/mcp` endpoint keeps all 23. The skip list is
  `MCP_ONLY_TOOL_NAMES` in `server/assistant/tools.ts`, pinned in
  `toolAccess.test.ts`.

## Lessons that cost something

Each of these was a real defect. They are here so that nobody pays twice.

**Collaboration**

- Put only detached copies into a Yjs map or array. Storing the live object
  that the editor mutates makes "has it changed?" always answer no.
- After subscribing to awareness or document changes, recompute at once: the
  state may have arrived before the subscription was committed.
- Compare a file with the document body through one normalizing function. A
  trailing newline once made every reopened page look changed.
- A reaction, a cursor, anything a person adds to a shared object, gets its own
  key in a shared map. A field on the shared object is last-writer-wins and
  loses one of two simultaneous writers.
- `Y.Text` positions and the editor's can differ when the text contains `\r`;
  two clients then rewrite the same span and double it. Normalize on entry.
- A write that fails must leave the next attempt something to work from: keep
  the state, retry with backoff, and let the newer state win on the next open.
- An exception inside a `Y.Doc` `update` handler (a local-storage provider
  writing to a closed connection, for example) escapes into the editor binding
  and, in CodeMirror, switches that plugin off for good. A test for this layer
  makes the persistence provider fail and then checks that the text still
  arrives.

**Editor**

- A third-party plugin that decorates whole lines will fight your own styles.
  `y-codemirror.next` marked the middle lines of a selection with a line
  decoration and wrapped the rest in marks; a fade that set `opacity: 0` on
  those classes made other people's selected text vanish for everyone watching
  (the text was intact; only its drawing was hidden). When a style is
  conditional on someone else's state, make it affect a colour, never the
  text's visibility.
- An HTML tag pair is a bad inline format for Markdown: it ignores the
  delimiter pairs around it and can cross them. A delimiter pair resolved by
  the parser nests and cannot cross.
- A flat tokenizer for table cells shows raw markers for any nested format.
  Anything a cell can contain needs the nested tree, and the read-back of a
  rich cell has to keep every format, or the first keystroke strips them.
- A line of dashes under a paragraph is a Markdown underline-style heading, so
  typing a single `-` re-parsed the whole paragraph as a heading. The editor's
  parser drops that heading form; Reading mode still renders it.
- jsdom does not reproduce `contenteditable`, focus, selection or layout. A
  green unit test proves little here; look in a real browser.
- A test that types instantly passes on code that fails at human speed. Tests
  for input handling need a pause between keystrokes.
- Hidden markup needs atomic ranges, or the caret ends up inside it and Enter
  splits a link in half.
- Third-party editor styles are often more specific than yours. Check the
  computed value, not the rule you wrote.
- Input methods (emoji panel, dead keys, phone keyboards) compose text in
  steps that a plain key handler never sees. Keys pressed during composition
  belong to the composition; test with real composition events, not inserted
  text.

**Markdown**

- A directive parser claims every colon in prose. Times, ratios and ports go
  through it; undeclared inline directives must be returned as the original
  text.
- Do not rewrite absolute asset paths as if they were relative.
- A CSS list marker inside a block-level item (a loose list wraps item text in
  a paragraph) becomes a line of its own. Hang the marker outside the item.
- `:status[...]` is the one inline directive Sotai declares; the rule above
  still applies to every other `:name` in prose.

**Server**

- A tree importer that writes to the "root" of a space writes onto the space's
  home page. Choose the destination so that it cannot clobber or hide a page
  that exists; when in doubt, make a folder of its own and update that in
  place on re-import.
- An anonymous caller is a different kind of caller, not a user with fewer
  rights. Model it as a policy that has to be asked explicitly (a set of
  readable ids) instead of a role, so that a new route cannot be public by
  forgetting a check.
- A session cookie belongs to one host. A site on another host or domain is
  anonymous by construction; do not try to share the cookie across hosts.
- Anything that spends someone's money (a shared AI key) must show whose key is
  in use, and the order in which keys are tried has to live in one function.
- Foreign front matter belongs to other tools. Merge only your own keys, parse
  the result again and check that nothing else moved; a rewrite from parsed
  data is the fallback, never the first move.
- Do heavy work after the port is open, never before. A scan that throws
  during startup takes the whole instance down with no way to see why.
- Do not turn "every file I read failed" into "system failure": with one
  pathological file left to read, it fires every time.
- When production misbehaves, first make the cause visible over HTTP.
- PostgreSQL limits a text-search vector to 1 MB. Cap what goes into it.
- Partial clones fetch blobs during merge and history too, so those need the
  same credentials as fetch and push.
- A health endpoint that checks the process only is green while the database
  is down.
- Do not pace every refresh. Throttling all of them delayed the last change
  of a burst; only intermediate progress refreshes may be spaced out. Measure
  the interval from the start of an API call, not from when it returns.

**Front end and deployment**

- Keep long popover lists internally scrollable and keep their persistent
  actions outside the scroll area. Scroll events from inside a menu must not
  be mistaken for page scroll and close it.
- A missing chunk after a deployment must be a real 404, not `index.html`
  with status 200, and the client should reload once when it sees it.
- A browser remembers a failed dynamic import for the life of the document.
  Retrying means reloading the page.
- Content-hashed assets should be cached as immutable; without that an
  offline tab has nothing to work with.
- A query library may pause requests when the browser reports offline.
  Offline creation needs requests that run regardless.
- The development proxy may break WebSockets. Check collaboration against the
  server port directly.
- Panels inside a container with hidden overflow get clipped whatever their
  z-index. Render them in a portal with fixed positioning.
- Dependency advisories: first try a lock-file update (`npm update <pkg>`), then
  a direct bump, and only then `overrides` in `package.json`. The overrides in
  place (`nanoid`, `katex`, `shell-quote`, and `argparse` inside `gray-matter`'s
  `js-yaml` 3) exist because a parent pins an old range or no fix exists; drop
  each one when its parent catches up and check `npm ls <pkg>` shows no
  `invalid`. `gray-matter` needs `js-yaml` 3 (`safeLoad`), so it cannot simply
  be pointed at 4. Fastify's own `@fastify/proxy-addr` accepts a mis-written
  IPv4-mapped trust subnet the same way as the `proxy-addr` advisory describes;
  keep `TRUST_PROXY` values in plain IPv4 or full IPv6 form.

**Configuration**

- `docker-compose.yml` lists the app's environment variables one by one, so a
  setting that is read in `server/` and documented but not listed there never
  reaches the container: it works from source and silently does nothing under
  Compose (`TRUST_PROXY` and `SOTAI_DEMO_*` were like that). A new setting goes
  into the compose `environment:` block as `${NAME:-}`, into `.env.example` and
  into the table in `docs/INSTALL.md`. Compose then passes an empty string, so
  the server must read an empty value as unset (`||`, or `?? ''` plus a check
  for empty), never `Number(process.env.X ?? 2)`, which turns an empty string
  into 0. A setting whose empty string means something else (`EXPORT_PDF_*`)
  is left out of the compose file on purpose.

**Process**

- Two agents in one working tree share one branch. One of them will commit on
  top of the other's work.
- An import that requests only the rendered view of a page cannot see what
  the source system failed to render.
- When a source has many kinds of content, fix the importer in order of how
  many pages each kind affects.

## Known gaps

**Product**

- A person with a pending invitation who signs in with Microsoft becomes a
  plain synced user, and the invitation's grants are not applied. A linked
  Microsoft account gets no synced group roles until an admin converts it.

- Rich HTML paste still writes temporary image markers into the document
  while its data-URL images upload. The pending-item model covers files only.
- Attachments have no durable quota (D5). Transfer limits bound staging only.
- A gate run cannot observe a browser multipart upload body: Chromium does not
  expose a `FormData` body that holds a `File` to Playwright.
- GitHub and GitLab show `++underline++` and `:status[...]{color=…}` as written;
  only Sotai renders them. Status tags degrade to readable text, underline to
  the text between plus signs.
- The conversion of old `<ins>`/`<u>` underline to `++` exists as a function
  (`web/src/editor/underline-migrate.ts`) with no runner in the application:
  old pages keep rendering underlined without it.
- Page access is not inherited by child pages, and there is no "close the
  whole subtree" mode.
- No user groups, no SSO or SCIM.
- One assistant runtime per instance. Bedrock has no conversation memory: each
  turn sends fresh context and the current question only. One agent per space.
- Forms show choice, status, user and link columns as plain text fields, and
  do not follow later changes to the table's columns.
- File pages have no share links. Office files have no search by content. Their version
  history lists, downloads and restores versions, but offers no side-by-side
  comparison, and an Office version has no in-browser preview in the history
  panel (only a download; a PDF is previewed).
- Moving or renaming a page rewrites `[text](path)` links and images, but not
  HTML tags or reference-style links.
- Offline mode does not cover data tables, forms, uploads or templates.
- Reactions exist on whiteboard shapes only, not on documents, tables or
  comments, and live in the database, not in the board's file or in Git.
- The "Not saved" badge reports that the server has not confirmed the latest
  edits; it cannot tell a dropped connection from a role that does not allow
  editing, so its hint mentions both.
- Assets are not carried along when a space's repository is moved.
- Public sites: Sotai generates no `robots.txt` or sitemap and does not mark
  the pages `noindex`. Only downloads and Ask Sotai AI are rate limited; public
  search and the other read routes have no per-address limit. The limits and the
  host cache are in process memory, so several processes behind one address
  need a shared (Redis-backed) limiter and a way to invalidate the cache.
  "Sign in" on a site leads to the main host. The `.agent` rules of a space
  reach the prompt of public Ask runs, so a visitor may get them paraphrased.
- Sotai runs as one server process. Real-time rooms and sockets live in that
  process, so several processes behind one address need a deliberate design.

**Defects**

- Export to PDF and DOCX does not render callouts. DOCX does not render
  Mermaid diagrams.
- Emptying the trash can leave a folder with nested pages behind.
- Nested collapsible sections may not collapse in Live edit.
- On Android the keyboard uses `EditContext`, and composition events may not
  reach the editor, so text typed right under a table can still stick to it.
- `/api/health` reports the process only, not the database.

**Not verified**

- Whiteboard editing and the quick switcher with an open keyboard on a real
  phone.
- Automatic HTTPS with a real domain (checked with a local certificate).
- The install kits on their platforms (only plain Docker Compose and Coolify have been run end to end; Sotai's own production runs on Coolify).

**Languages**

- The interface ships in eleven languages (`uiLanguageSchema` lists them).
  Ukrainian was removed on 2026-11-15 (migration 080 moved stored choices to
  English; `RETIRED_UI_LANGUAGES` maps a choice a browser still keeps). Each
  zone has a bundle per language (`web/src/*/i18n/<code>.json`,
  `server/i18n/<code>.json`, `web/src/emoji/keywords/<code>.ts`,
  `web/src/editor/emoji-aliases/<code>.ts`): adding a language means adding
  files, plus the code in `uiLanguageSchema`, an entry in `LANGUAGE_NAMES`
  (`web/src/i18n/languages.ts`) and the `CHECK`s of `users_lang_check` and
  `instance_settings` (a new migration). `en` is in the entry chunk;
  the rest load on demand through `loadLanguage` (`web/src/i18n/load.ts`, ADR
  0033). An administrator sets the instance default under **General**.
  `scripts/translate-i18n.ts` writes the machine translations; it fills only
  the keys a language file lacks.
- Code, comments, tests and the assistant's prompts are in English. Tests run
  in English; a test that needs Cyrillic text lives in a file of its own.

## Before a release

```bash
npm run typecheck
npm run build
npx vitest run <the files you touched>
```

For a merge gate that needs the full suite, run `npm run test:gate` (add
`-- --maxWorkers 2` on a shared machine). It fails only on a failure that is
not listed in `scripts/test-gate/vitest-baseline.txt`, and it lists baseline
lines that passed so they can be removed when their issue is fixed.

Then start the whole stack from a clean checkout with `docker compose up -d`,
create the first account (set `SOTAI_BOOTSTRAP_ADMIN_EMAIL`), a space and a page, and open the page in two tabs.
If the change touched publishing, make a space public and open
`<PUBLIC_URL>/public/<space>` in a private window: the tree, a page, search and
a data table must work, and a locked page must answer "not found".
If the change touched the Dockerfile, migrations or environment variables,
check it in the built container, not only on the development machine.
