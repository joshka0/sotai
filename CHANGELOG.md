# Changelog

Notable changes to Sotai. Versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Guided tours

- A Tours page (user menu, quick switcher) lists six guided tours, one per
  feature area. A space home offers the welcome tour once. Tours run for every
  signed-in person and may cross screens (ADR 0050).
- The tour's ring travels from one step's control to the next and dims the page
  around it. The step text rises in and a progress bar fills. All motion uses
  one scale (`web/src/theme/motion.css`); with reduced motion nothing travels.
- **End tour** now also closes a finished tour.
- The Driver.js tour and the `driver.js` package are removed.
- Migration 083 allows the `welcome-tour` hint.

### Public repository

- Sotai is published at `github.com/joshka0/sotai`; the image is `ghcr.io/joshka0/sotai`. Every deploy kit, plugin
  manifest, install guide and the "Powered by" links point there.
- `LICENSE` keeps the upstream notice `Copyright (c) 2026 Evergreen and Folio contributors` beside the Sotai line. A
  root `NOTICE`, `CODE_OF_CONDUCT.md` and a notice for the bundled Excalidraw community libraries are added.
- The compose files and the VPS, Portainer, Dokploy and CapRover kits create the Postgres role and database `sotai`,
  matching their `DATABASE_URL`. A volume created by an older kit holds the role and database under the upstream name: keep the old values in
  that deployment, or dump and restore into a fresh volume.
- Run receipts and captured artifacts are no longer in the repository; specs, models, gates and failure lists stay.
- The Docker build runs plain `npm ci`; it no longer downloads a Socket Firewall binary.
- CI and the image workflow run on a self-hosted runner. CI adds `npm run check:theme-r5`, the theme gate's raw-colour
  scan as a ratchet over `e2e/theme/r5-baseline.json` (56 known entries), and the `web/` and `shared/` tests through
  the test gate.

### No paid UI package

- Sotai no longer depends on HeroUI Pro. The select, drop zone, chat parts, message box, conversation history,
  command palette and admin data grids are the kit's own components on React Aria, styled with the theme tokens in
  light and dark. Busy dots, shimmer and loading placeholders stand still with reduced motion.
- The Docker build and the end-to-end gates need no `heroui_auth_token` secret and no `HEROUI_AUTH_TOKEN`.

### Added

- Personal spaces (ADR 0047): an instance administrator gives each active person a personal space that only they
  manage (**Create personal spaces** in the admin Spaces screen). The space switcher lists it under **Personal**. A
  personal space is never published. Migration 082 adds `spaces.kind` and `owner_id`.
- The malleable cue: while a browser opted in to the agent surface, the header chip **Agent can change this screen**
  opens the agent panel's details (what the agent can do here), the panel always shows (**No agent changes yet** when
  empty), and hovering or focusing the chip outlines each control the agent may drive now.

### Developer tools

- The dev agent relay (`scripts/agent-relay.ts`) tells its MCP client when the
  page's tools change: on page hello, when the page goes away, and when the page
  sends the new `{ "toolsChanged": true }` marker after its tool list changed.
  Before, a client that listed tools at start never saw the page's tools.

### Verification

- Extend session-teardown checks for retained board work and selected recovery
  discard. Add a page-agent response source mutant and refresh the author map.
  Model reported gesture conflicts and a second discard after barrier rejection.
  Keep each discard's closure observations separate. Add two witnesses and two
  mutants. Freeze the reviewed source binding after the second clean cross-family
  review. Require both conflict-report anchors and the second-discard busy latch.

### In progress

- Rename the current Foldkit build to Sotai. Prefix MCP tools with
  `sotai_` and refuse old names. Move browser settings. Stored pages keep their
  old markers (see Fixed). Preserve offline edits,
  issued token formats, configuration names and upstream identifiers.
  Current main is integrated. Rename and sharing checks pass. The licensed
  Mac typecheck, web build and 60 theme checks pass. The earlier full run
  reproduces 33 base failures. The CLI startup fix removes one baseline
  entry; issue #12 tracks the remaining debt. No live migration has run.

### Removed

- The Ukrainian interface language: its bundles, server texts, emoji keywords and aliases. English is now the
  default and the only bundled language. Migration 080 moves people and an instance default that had chosen
  Ukrainian to English; a browser that still keeps Ukrainian also shows English. Ukrainian page content is not
  affected.

### Fixed

- The server no longer rewrites stored pages at start. Pages keep their old marker names, which the readers accept, and
  old HTML classes get their style again when a page is shown or printed. Old selectors in a
  space's custom style sheets are read as the current names.
- Saving a table or form from before the rename no longer leaves the old kind key beside the new one.
- After this build rebuilds a table, form or board file (a table edit, a room save, a form save or a copy), a release
  from before the rename cannot read that page.
- A property with the old kind key's name is refused on a table or form that still uses that key.
- Verify Entra delegated signing keys before authorization admission. Credential
  rechecks use the verified local key, and discovery has a five-second timeout.

- Refuse page-agent responses after their session generation or screen lifetime
  changes. Ordinary calls and secret fills cannot return a successor's form.

- Capture the session generation in agent panel and keyboard controls. Delayed
  controls from a retired session cannot undo or cancel the successor's work.

- Refuse Keep and Revert messages from retired sidebar sessions and settings
  routes. Stage choices now use the same lifetime gates as other screen messages.

- Allow Entra delegated MCP callers to start attachment uploads (ADR 0029).
  Migration 080 extends the upload credential CHECK and keeps PAT and OAuth kinds.

- Refuse email-proof generation, tenant and provenance writes for disabled
  owners through the existing personal-data fence (ADR 0014).

- Align the Entra sync TLA+ model with ADR 0028: linked Microsoft accounts
  stay local and outside synced groups. Add a linked-account mutant and a
  witness where the same run syncs a normal member.

- Keep Playwright specs out of root Vitest discovery in every e2e folder.
  Preserve the separate auth-gate runner and other Vitest test files.

- Load cold test fixtures before the behavior timer starts. Keep real browser
  reboot checks, all behavior assertions and the five-second budget.

- Count readable pages once per space-list request. Large space lists no longer
  repeat every page lookup and id conversion for each space. Counts keep the
  existing id-based visibility, token, guest and `.agent` rules.

- Keep the artifact Playwright gate out of Vitest discovery. Use standard
  service YAML and URL placeholders in its runbook so the rename audit
  preserves operational names and the browser `fetch()` API.

- Render both bundled Open Graph cards with Sotai and its S mark.
  `scripts/render-og-images.mjs` reproduces the images from the theme.
- Bind the theme gate's HTTP writes and presence socket to its captured
  signup principal. Keep principal admission checks active.
- Isolate temporary Git fixtures from host configuration and hooks.
- Bind each test schema's migrations to its own pool and close that pool
  on completion or failure. Overlapping setups migrate the schemas they
  allocated.
- Wait for the publication card's complete rendered state in SS-34. Keep
  the existing assertions and deadline when a save fails.
- Validate backfill CLI arguments before loading the writer graph. Keep
  argument parsing, exported signatures and pool cleanup unchanged. Remove
  its resolved baseline entry without changing the comparator.

- Keep MCP initialization instructions within the 2,048-character limit
  after prefixing the tool names with `sotai_`.

- The space audit (`GET /api/nodes/<space id>/audit`) keeps the kernel's order among kernel entries even when the
  server clock steps back between two events: it no longer sorts them by recorded time. Recorded administrator
  reads are merged in by time, newest first (`mergeByTime`, `server/authorization/auditTimes.ts`).
  `gate:authz-http` seed 20261020 sequence 3 step 16 passes (3622/3622).

### Changed

- Pages restored from trash keep all their history under the restored id.
  Migration 079 reports existing orphan history and requires approval before
  it removes a nonzero set. History now has an owning content foreign key.

### Added

- Add the anti-slop Oxlint rules and a baseline gate to CI. The baseline
  records existing findings; new findings fail `npm run lint`.

- The frozen Quint model and PostgreSQL trace replay for private HTML blob
  references, commit-time collection and restored history. Tag
  `artifact-gc-frozen-1` retains the reviewed model, bounded liveness checks
  and native fault plants. The integration preserves all bound source hashes.

- HTML artifacts use authenticated same-instance pages with a header sandbox
  and one shared viewer. Execution is off by default. File upload, replace,
  history, restore and trash keep the blob and its version author. Public
  sites and share links exclude this kind. Independent browser acceptance
  and the React port remain pending (ADR 0045).

- The shared authorization case generator (`gate:authz`, `gate:authz-http`) also sends admin batches that the
  kernel refuses in part: some changes are allowed alone, one or two are refused, and nothing may apply (rule 110,
  HTTP failure list item 38). The `batch-partial` self-check mutant is now caught. Earlier cases are unchanged;
  `gate:authz` runs 10840 cases (was 10742), `gate:authz-http` 3744 (was 3622). The audit order red of
  `gate:authz-http` now shows in 7 cases, all the same server fault (see the hand-off).

- Bring `gate:share-node` A35 and `gate:authz-http` in line with INTENT rule 140 (`kernel-proven-8`):
  a person's change on a folder or page has one audit entry; the HTTP gate compares audit entries without
  their `time` in kernel order, adds three rule 140 self-check mutants, and calls the library names of
  Bend 2.0.39. The `batch-partial` self-check stays red (see the hand-off).

- Measure Access history and Only me browser contrast after dialog opening animations settle.

- Add independent Foldkit runtime and real-Postgres acceptance tests for Access history and Only me,
  with browser theme/layout cases, audit-time checks and sequential cross-build comparisons.

- Show integration checks to instance admins. The Graph domain read that
  email sharing needs (`Domain.Read.All`) records its last outcome at
  startup and on each directory sync. The admin Access page lists each check
  with its reason and a one-line fix. A failing check writes an error log
  line `[integration-health] failing:`. `npm run check:integrations` runs the
  checks once for a deploy job: exit 0 ok, 1 failing, 2 unknown. While the
  check fails, `sotai_share_node` adds a `notice` for instance admins and the
  sharing dialog shows them a hint. Other people keep `no such user`. On
  `main` the section and the hint are Foldkit views.
- Let the person who created a folder restrict it (ADR 0047, kernel
  `kernel-proven-8`). The folder must be empty and not yet restricted, and
  the person must still be able to create in its parent; they then manage
  the folder. `POST /api/folders` takes `restricted: true` to create such a
  folder in one step. Managers of the space keep access, and instance admin
  reads stay recorded. Tokens and agents cannot do this.
- Record access changes on folders and pages in the space audit: every
  grant, revoke, restrict and unrestrict by a person appears in
  `GET /api/nodes/<space id>/audit` for the managers of the space, also
  changes made before this release.
- Show the access history of a space to its managers. The space's Access
  dialog has an "Access history" section: who changed access to which folder
  or page, newest first, with the time of each change, and the recorded
  reads by instance admins. The audit answer now carries the time of each
  entry and the names of the people it mentions.
- Add an "Only me" switch to the New folder dialog. It creates a folder that
  only its creator and the managers of the space can open.
- Show Ask AI answers as interactive tables, bar charts and choices (ADR 0048).
  With `ASSISTANT_INTERACTIVE_ANSWERS` on (default off), the assistant may add
  an `openui` block (OpenUI Lang) to a signed-in answer. The signed-in panel
  and the admin conversation view draw it with Sotai's own renderer inside a
  sandboxed frame that cannot read the session, make requests or call tools;
  links open only after a confirmation. The public panel, copy and export show
  the block as text. Image and CI builds set `OPENUI_TELEMETRY_DISABLED=1`.
- Give a person their Entra group memberships at their first Microsoft
  sign-in (ADR 0043). When the directory sync schedule is on, the first
  sign-in that creates a synced account reads the person's groups from
  Microsoft Graph and adds them to the synced groups they belong to, directly
  or through a nested group, so the space roles of those groups apply at once
  instead of after the next sync run. It only adds memberships, never waits
  more than 3 seconds for Graph, and a failure leaves the sign-in unchanged;
  the next run settles everything. Invited sign-ins and Microsoft links wait
  for the run as before.
- `npm run test:gate` runs the full Vitest suite and fails only on a failure
  that is not in the known-failure baseline (`scripts/test-gate/`). Each
  baseline group names its issue. Vitest no longer collects the Playwright
  specs in `e2e/admin-activity`.
- Add the read-only MCP tool `sotai_list_my_tasks`. It lists the open tasks
  assigned to the caller across spaces, earliest due date first, with the
  due date, `state`, an `overdue` flag and the page link. A task is a page
  that a due reminder names the caller on; done states
  (`TASK_DONE_STATES`) are left out, and only pages the caller can read
  count. A token with only `read` (Entra `Folio.Read`) can call it, so the
  Teams bot can answer "what are my tasks?".
- Link a Microsoft account to an existing account. **Settings** offers
  **Link Microsoft account** when Microsoft sign-in is on. The Microsoft
  account must have the same email, come from an allowed tenant and not be
  linked to another user; a user has at most one. The linked account gets
  its tenant and email proof like a Microsoft sign-in, so Entra delegated
  tokens (Teams) now reach a password account. A Microsoft sign-in still
  never links by itself, and nothing unlinks.
- Show a space to a person who holds a grant on a folder or page in it but no
  role on the space (ADR 0038). The space list marks it `guest`; the tree,
  search, tags, graph and files answer from the readable nodes only, and
  space settings, members, templates and counts stay closed.
- Tell a guest what was shared with them (ADR 0038 "Guest view"). Space home
  shows a notice with each shared folder and page and the guest's role there;
  the sidebar labels a guest's top-level entries with that role and offers New
  page on a folder where the guest may create. `GET /api/spaces/:space/my-access`
  answers what the caller can do in a space. Members see no change.
- Show names, not user ids, in the Access dialog of a manager who is not an
  instance admin: `GET /api/nodes/:id/grants` now names the people of its
  user grants.
- Let a space manager who is not an instance admin add a verified account to
  a folder or page by typing its exact email in the Access dialog. An unknown
  and an unverified address give the same `no such user` answer.
- Bind the native email-trust unit to the independently proved 33-law Bend
  model. A71 now runs 4,063 generated/boundary comparisons on both builds;
  a strict-age scratch mutant fails at exactly 24 hours. The concurrent
  refresh formal obligations remain separate.
- Resolve sharing email selectors only from local verified-email evidence.
  Microsoft evidence binds the account's own tenant, canonical mail/UPN and
  Graph-verified domain, and expires after 24 hours. Password evidence needs
  a pinned invitation. Unknown and unverified email selectors share the same
  masked result. Username and id grants retain their existing behavior.
- Share folders and pages by exact email or username through `sotai_share_node`
  and `POST /api/nodes/share`. Tokens need their own Share right and the
  owner's manager authority. Token grants target users or groups; accepted
  changes appear in the space audit with the owner's name and token name.
- Add ten interface languages: Spanish, French, German, Portuguese, Italian,
  Chinese (Simplified), Japanese, Russian, Swedish and Estonian. Russian
  returns, and a Russian browser now opens in Russian instead of Ukrainian. A
  browser that asks for any of them opens in that language. Migration 071
  widens `users_lang_check`. DeepSeek made the translations with
  `scripts/translate-i18n.ts`; they are machine translations.
- Load interface languages on demand (ADR 0033). Ukrainian and English stay in
  the app; any other language downloads once, when someone chooses it.
- Add a default interface language for the instance (ADR 0033). An instance
  administrator sets it under **General** in the user menu. People who have not
  chosen a language see it before the browser language. Migration 072 adds
  `instance_settings`.
- Add an **Add row** line right under the rows of a data table, and name the **Add
  column** control in the header.
- Add a handle under a data table to set its height. The height is remembered in
  this browser. Double-click the handle to fit the page again.
- Show who is on a page as coloured initials in the header: up to three people,
  then `+N`. Hover or focus still lists everyone.
- Add formula columns and workbooks on data tables (ADR 0032). A folder with
  several tables shows sheet tabs. A formula can read another table when the
  reader can read that table. Values are computed on read and never stored.
- Add task due reminders in chat (ADR 0031). When `AGENT_SERVICE_URL` is set,
  Sotai sends each assignee who can read an open task one `task_due` event at
  09:00 on its due date (`TASK_REMINDER_TIME_ZONE`), signed with the run grant
  key under its own token type. The agent service posts it in the person's
  chat. Migration 070 adds the outbox `task_reminders`. `TASK_DONE_STATES`
  names the states that finish a task. Sotai's own feed does not change.
- Add the assistant runtime `agent` (ADR 0030): the external agent service runs
  the model and the tool loop, and Sotai keeps admission, context, access and
  history. An instance administrator selects it through
  `PUT /api/admin/assistant/runtime` when `AGENT_SERVICE_URL` is set; the React
  settings screen does not offer it yet. Migration 069 allows the runtime and
  adds `ai_runs.input_tokens` and `output_tokens`.
- Accept a run grant on `/mcp`: an EdDSA JWT for one assistant run, with the
  tools of that run and 64 tool calls. It fails as soon as the run ends. Serve
  its public key at `/.well-known/jwks.json`.
- Accept Entra delegated access tokens on `/mcp` (ADR 0029, layer 1). An
  agent service in the same tenant calls Sotai for a signed-in person with an
  Entra token for Sotai's API; the call acts as an agent of that person with
  the token's `Folio.Read` or `Folio.Write` scope. Off until
  `ENTRA_DELEGATED_CLIENT_IDS` names the allowed apps. Design:
  `docs/design/entra-delegated-tokens.md`.
- Add a space access matrix for instance administrators. Apply pending grants
  and revokes as one batch. Record admin-only content reads in the space audit.
  Check an authorization log export before deployment with
  `npx tsx scripts/authz-log-check.ts <file>`.
- Add tasks as pages with properties (ADR 0018). A base view with
  `type: board`, `groupBy` and `columns` shows a board; dragging a card writes
  that page's property through the properties API. The property type `person`
  holds `@username` or a list; a save that adds a username notifies that user
  with a `task_assigned` notification in the bell. `/task` in the editor menu
  creates a page in `Tasks/` and inserts a wikilink to it. Migration
  `063_task_assigned_notifications.sql`.
- Add comment threads on document pages (ADR 0017). Select text in Live or
  Source mode and choose Comment. Threads show in a side panel, anchor to the
  text with Yjs relative positions, and keep their quote when the text is gone.
  A reply notifies the earlier participants, and an `@username` mention notifies
  that person if they can read the page. Comments follow their page into the
  trash and out of it, and stay when a user is removed. Migration
  `060_page_comments.sql`; REST routes under `/api/pages/:id/comment-threads`.

### Changed

- Keep browser-only packages out of the production image. `@codemirror/lang-css`,
  `@codemirror/lang-html`, `@effect/platform-browser`, `@excalidraw/common`,
  `@excalidraw/element`, `@excalidraw/laser-pointer`, `@excalidraw/math`, the
  three `@expo-google-fonts` packages, `@foldkit/ui`, `driver.js`, `effect`,
  `foldkit`, `hb-subset-wasm`, `roughjs` and `y-indexeddb` move to
  `devDependencies` (the board export fonts and subsetter are bundled into
  `web/dist`); `@codemirror/lang-json`, `clsx` and `@testing-library/jest-dom`
  are removed (nothing used them). The server's own run-time imports
  `unist-util-visit` (DOCX export) and `y-protocols` (collaboration upgrade)
  become direct `dependencies` instead of arriving through other packages. No
  version changes; the `npm ci --omit=dev` tree shrinks from 607 packages and
  526 MB to 562 packages and 420 MB.
- Leave test and build tools out of the production image. The image's
  production install adds `--legacy-peer-deps`, so Better Auth's optional
  peers (`vitest`, `react`, `react-dom`), which the server never loads, and
  everything they pull in (`vite`, `rolldown`) stay out: the `npm ci
  --omit=dev` tree goes from 562 to 522 packages and from 421 to 349 MB. The
  `micromark-util-*` helpers that `shared/underline.ts` and `shared/ofm/tree.ts`
  import become direct `dependencies`. No version changes. The `sentry` CLI
  stays: `@sentry/node` 11 depends on `@sentry/bundler-plugins`, which depends
  on it, although the server's Sentry entry point never loads either.
- Run Sotai on Node 24 LTS (was Node 22), and test with Vitest 5.
- Keep the page index consistent with the saved content (ADR 0025). One
  writer per page indexes a committed revision and never writes an older one
  over a newer one. A failed or interrupted index is retried by a sweeper in
  every server process, and the index converges within 90 seconds after the
  last write, also after a crash. A REST or MCP save waits up to 2 seconds for
  the index and answers `indexPending: true` when it is not done by then;
  page, property and base saves all carry it. A save of a whole document
  replaces front matter that is not valid YAML instead of failing.
  Renames, moves, deletions, restores, attachments and new spaces update the
  links that point at them without a save of the linking page. Anchor checks
  (`#heading`, `#^block`) are read when the link is read. A page's metadata
  response reads one snapshot. Opening a page no longer changes its
  modification time. Table and board edits in the editor now update their
  title and search text. When the server stops before an open room saves,
  it stores the room's state and marks it unsaved; the next open of that page,
  board or table saves it. A stopping server exits within 15 seconds.
  Migration `064_page_index_consistency.sql` indexes every page once after the
  upgrade.
- Require the expected user on cookie-authenticated writes and collaboration
  reconnects (ADR 0021, pending operator review). Refuse a changed principal
  before application work, close the old browser document's write admission,
  and offer Reload. Send Yjs cross-tab edits through server admission. Keep
  write-response loss distinct from this known refusal. Stamp offline work with
  its creating user and keep other users' or unowned work separate. Check the
  public Origin before socket admission. Recheck initiating credentials inside
  write transactions and first-use OAuth registration. Publish nested writes
  only after the outer transaction confirms COMMIT.
  After a confirmed local sign-out, show Log in with retained-work warnings.
  Keep the old write gate closed and open a fresh document only for the next
  sign-in. Unexpected identity changes still require Reload.
  Retire the browser document when an authenticated write returns 401, even
  when a replacement cookie belongs to the same user. Keep queued offline work.
  Refetch auth state on window focus so another tab's user change retires the
  old private UI. Keep focus refetch disabled for other queries.

- Retry only GET requests automatically in the browser request core. Send
  writes once. If a write response is lost, show that the server may have
  applied the change. Keep HTTP errors separate from unknown outcomes.
- Add the instance assistant runtime setting: Off, Cursor or Amazon Bedrock.
  Every instance starts Off, including existing ones after the migration; an
  administrator selects the runtime in the assistant administration area.
  Move Cursor behind one provider-neutral run boundary and tool handle.
  Add Bedrock Ask with `sotai_read_page` over `ConverseStream`, the AWS default
  credential chain, fixed budgets and no retries or fallback. Rename the run
  deadline variables to `ASSISTANT_ASK_TIMEOUT_MS`,
  `ASSISTANT_AGENT_TIMEOUT_MS` and `ASSISTANT_IDLE_TIMEOUT_MS`.
- Start no assistant provider request or tool call after Stop, Off, user
  removal or a deadline, and close the provider request in flight before a
  cancelled run settles. End the run of a disabled or removed owner with a
  terminal status that holds no content; restart recovery does the same.
- Keep the newest assistant runtime setting when database replies arrive out
  of order, so a late read cannot bring back a runtime after Off. A runtime
  change and Stop now abort and wait for every run until its terminal status
  is stored, not only runs whose status is still running.
- Refuse an assistant tool call that the provider delivers after its run has
  ended: a run aborts its own signal as soon as it turns terminal.
- Send Bedrock requests only to the regional AWS endpoint or the checked test
  endpoint, and refuse an `endpoint_url` in the AWS shared configuration.
  Refuse a Cursor key check or model list once Cursor is no longer the
  runtime. After a runtime change, start no run until the runs of the old
  runtime have stopped. Ignore provider progress that arrives after a run has
  ended. Refuse a Bedrock tool-use ID that repeats anywhere in the turn.
- Start an assistant run only under the exact runtime policy revision it was
  admitted under, so a switch away and back cannot start a stale run.
- After a runtime change, admit the new runtime as soon as the old runs have
  stopped their provider work, without waiting for their final saves. Bound
  each final save of a run. Refuse Bedrock Agent and public Ask at once,
  even while old runs stop.
- Report a failed final save of an assistant run as a failure when the
  assistant is switched off or its runtime changes, whatever the cause of the
  failure.
- Offer Bedrock the same assistant tools as Cursor: every filtered read tool,
  skills and unanswered reports in Ask, the write tools in Agent mode, and
  public-site Ask. Start no database write of an assistant tool call after
  its run was stopped by Stop, Off, user removal or a deadline, and end the
  run only after the writes already started have finished. Bound every
  statement of an assistant tool call (`ASSISTANT_TOOL_WRITE_TIMEOUT_MS`,
  default 30 s), and answer Stop with 503 after 6 seconds when a run has not
  stopped, as Off does. Roll back a one-statement tool write when its run
  stops while the statement runs.
- Show a public site no page properties or front matter tags in page
  metadata, tag lists or the graph. Count only readable pages in a space's
  page count. List and draw a link to a page the reader cannot open like a
  link to a page that does not exist.
- Replace the welcome wizard with an admin first-run screen and an access
  message for users with no readable space. Add a starter template and
  persistent Confluence import reports. Continue after individual page errors.
- Store hint dismissal per user. Add a user-started Driver.js tour, remove
  theme selection from invite acceptance and clarify empty states.

- Sample the theme gate's first-run start screen at `/` before space creation.
  Keep its colour, name and logo checks in light and dark under both themes.
  Use the text-page header for the remaining logo checks.
- Add the admin Remove user action and transactional personal-data erasure.
  Retain team history under Former member. SCIM uses the same routine.
  Fence personal-data writes against removal and stop live assistant runs.
  Resolve timer starter names from retained user identities.
- Revise the authorization model so Entra Sync can delete synced users with
  the same last-active-admin guard and final cleanup as admin deletion.
  Prove the policy in kernel-proven-2 and align the native evaluator through
  11,394 differential comparisons. Strengthen the deletion frame to
  preserve unaffected facts and restrict additions to deletion markers.
  Document first-sign-in provenance, native auditing and Entra call mapping.
  Require provenance preservation after admission, with a closed case
  covering promotion and sync membership updates.

- Add startup-validated instance themes with light and dark semantic tokens.
  Use Sotai as the default brand. Preserve fixed content palettes.
  Mount custom themes with Compose or Helm. Full tests, both Docker smokes
  and all 276 theme cases pass.
- Validate state-text contrast and reject invisible brand names. Keep theme
  requests from blocking app startup. Cache failed preview renders.
- Restore graph fading and DOCX body defaults. Remove unused authorship
  arguments, remaining runtime brand literals and broken translation keys.
- Preserve dollar replacement operators in rendered metadata, PDF template
  fields and clipboard tables. Do not expand placeholders inside inserted
  page data. Eight regression cases failed before the fix and pass after it.

- Add the independent instance theme gate, generated brand fixtures and runtime
  file contract. Keep the pre-theme baseline RED. Check content colours,
  startup validation, browser branding and the explicit-dark table grid.
- Add the independent user removal gate and API contract. Check personal-data
  erasure, retained team history, credential revocation, identity labels,
  authorization, audit and rollback. Keep the pre-removal baseline RED.

- Extract PDF text with a local English Tesseract worker. Search and MCP read
  the result for the current file version. Preserve original file bytes.
- Fix doubled extensions in PDF and Office file-page downloads.
- Add the independent PDF OCR acceptance gate, generated fixtures and wire
  contract. Keep the baseline RED while OCR is absent. Preserve existing gates.

- Document the 20-fixture binary upload matrix, byte checks, browser previews,
  MinIO deduplication, search and MCP behavior. Record missing extraction/OCR,
  the HEIC preview gap and doubled file-page download extensions.

- Add the OrbStack operator proof, screenshots, sanitized traces and repeatable
  browser readback. Keep the release running in the approved localhost mode.
  Document HTTPS and port-forward mode switching, the Traefik rollback, the
  unresolved HTTPS browser error, the bootstrap-only smoke limit and the
  initially stopped `sophia` container and its later running status.

- Add Helm settings for S3, an annotated ServiceAccount and Secret-backed
  external Postgres and Redis URLs. Keep one app replica with `Recreate`.
  Accept exactly one image tag or digest. Add an EKS values example.
- Use SDK addressing for AWS S3 and path-style requests for custom endpoints.
  Verify both modes with a regression that failed before the fix.
- Prove local and S3 assets on OrbStack, including file persistence after pod
  replacement. Record the commands and limits in `docs/K8S-REPORT.md`.

- Align the image, Compose files and deployment kits with Postgres content and
  local or S3 assets. Remove the Git executable from the image. Keep Chromium
  for PDF export. Route build dependency installs through Socket Firewall.
- Update storage, installation, feature and limitation docs. Backups require
  Postgres and the asset store. Repair missing bundled dependency lock records.
- Extend the deployment smoke with binary readback, access and PDF export checks.

- Store text, versions, settings and property text in Postgres. Store binary
  pages and tree attachments as immutable assets. Remove Git, the page mirror,
  disk scans, vault import, light-footprint mode and the canvas page kind.
- Read export, copy and trash restore from rows and blobs. File history uses
  numeric revisions. Purge retains shared blobs and capability URLs.
- Cancel delayed form focus on unmount. Keep form properties unchanged during
  title rename. Skip deleted sources during derived link rewrites.

### Fixed

- The print document (`GET /api/pages/:id/print` and the single-use
  `/api/export/print/:ticket`) no longer runs script from stored content.
  Before, a `javascript:` link or form action in a page body ran on the app's
  origin for any viewer who clicked it, because the body was only cleaned of
  `<script>` and some `on*` attributes by a regular expression. The body,
  with inlined images and board SVGs, now goes through an allowlist
  (`server/export/printSanitize.ts`, hast-util-sanitize): HTML and SVG
  elements and attributes the export draws, URLs only http, https, mailto,
  fragment or relative, `data:` only for images. Both routes send a
  Content-Security-Policy without script (`script-src 'none'`,
  `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`,
  `frame-ancestors 'self'`) and `X-Content-Type-Options: nosniff`.
  `hast-util-sanitize` moves from devDependencies to dependencies, at the
  version already installed.
- Keep the person picked in a combobox. In **Add people** of the Access dialog and in the admin
  Spaces tab, the field showed the user id after a pick and **Add** stayed off.
- Keep the Access dialog readable at phone width: the Add people row and the member rows wrap,
  so the search field and the names keep a usable width.
- Show a switch that is off: its track now stands out from a panel or dialog in light and dark.
- Keep a modal's body inside its dialog: every modal was 3 px wider inside than its frame.
- The Entra sync no longer stalls on a person who linked a Microsoft account
  to a password account. Every run planned a conversion for that person that
  never happened and counted it, and put the local account into each synced
  group they belong to in Graph, which the kernel refused for the whole group:
  the group stopped following Graph for all its members. A linked account now
  stays a local account. The run plans nothing for it, writes each group
  without it, and reports its object id once per run with the reason
  `linked_local_account`. The person keeps their password, Microsoft sign-in
  and personal grants, and gets no group roles (ADR 0028).
- A Confluence import now acts with the present authority of the credential
  that started it. Before each page it authenticates that credential again
  and checks the editor role on the space and on a page it would replace. A
  job started with a token is decided by the kernel as that token, not as the
  token's owner. A job whose initiator lost the right stops with `forbidden`.
  Before, a re-import replaced an existing page after its importer became a
  viewer, and a token job could create pages in a folder outside the token's
  rights.
- Keep table edits of a client whose page reload overlaps the close of its
  old connection. The new connection could land in a room that was never
  confirmed as loaded, and every later edit of that room was refused in
  silence. The server now sends such a connection back to connect again.
- A table restore that answers with an error no longer changes the open
  table or commits later. Restores and server-side table edits now commit
  first and reach the open table only after the commit.
- Keep offline edits when the server refuses them after the editor becomes a
  viewer. Show why the work was not saved. Confirm deletions through numbered
  socket checkpoints so an unrelated sync reply cannot erase the local copy.
- Keep pure offline deletions when a read-only collaborative connection drops
  their updates. Confirm tombstones from server deletion sets. Ignore
  BroadcastChannel evidence and deferred evidence from an earlier connection.
  This local spike still needs full-app acceptance.


- Keep image-alt comments off unrelated text in Reading mode. Reuse hidden-source
  ranges and phrase matches for all comment marks in one measurement.

- Close stale **Shared links** revoke confirmations when the list changes.
- Keep error punctuation in the settings save bar without adding a second full stop, in all twelve languages.

- A long data table now fills the page height. It was limited to 400 px.
- A viewer of a data table no longer sees a white block beside the grid in dark
  mode.
- A formula column on a loop now always shows `#CYCLE`. Before, a column could
  miss the loop and show `#REF` or another error. A Bend proof covers this logic
  (`formula-order/`), and `npm run gate:formula-order` compares the code with it.
- A request on a page no longer answers 404 while a rename of that page
  commits, for example the automatic slug rename after a title edit. A page
  role and the public page check now match the page by id in one read of the
  authorization state.
- Content-store title changes, replacements and room initialization share the
  row lock. Deleted text pages reject writes. Quiet-version jobs retry safely.
- A document editor keeps its session, caret and focus when an offline page
  receives its server id.
- The request log no longer records invite tokens, share tokens in a path or
  `?share=` values.

### Added

- Content ingest (ADR 0019). Attach files by drop or paste in Live edit and
  Source with a local pending item per file; Reading mode offers **Edit to
  attach files** instead of leaving the page. One publication service serves
  REST, MCP and import. The REST upload takes an optional `pageId` and checks
  edit access on that page; its result adds `sha256`, `size`, `contentType`
  and `insertion`.
- MCP attachment upload in chunks: `sotai_begin_asset_upload`,
  `sotai_write_asset_upload_chunk`, `sotai_get_asset_upload`, `sotai_complete_asset_upload` and
  `sotai_cancel_asset_upload`, staged in Postgres, with fixed session, byte and
  assembly limits. Off in the demo.
- Markdown import from a folder or a zip into a new folder under the space
  root or a folder where you can create pages, chosen in the import dialog,
  with the D4 limits and a report of every failed and skipped file with its
  reason code. An import stops when its initiator loses access to a
  destination or its root folder is deleted.
- Authorization transactions take one advisory lock across replicas and
  reload a stale kernel state (migration `061_content_ingest.sql`).
- Authorization layer 2: the kernel backs HTTP, SCIM and node dialogs.
  Viewer-link creation rejects unknown fields. Agents can revoke their owner's
  links within their ceiling; MCP OAuth can use the revoke route. Copies inherit
  destination access. Restores use fresh ids and keep restrictions and grants.
  Index/README pages are independent of folders. Forms keep paired-table policy;
  MCP hides unreadable ids. Snapshot caches and loops preserve decisions.
- Offline creates use server ids and actor-scoped retry keys. An open editor
  confirms its new room before cache identities change. Integration gates remain
  pending. Do not release yet.

- **Sign-in runs on Better Auth.** Accounts come only from an invitation: one
  email, single use, an expiry, and revocable. `FOLIO_BOOTSTRAP_ADMIN_EMAIL`
  names the one address that may create the first instance admin without an
  invitation. "Sign in with Microsoft" signs in users of the configured Entra
  tenant (`ENTRA_*`) and creates their account on the first sign-in.
  `FOLIO_SECRET` must have at least 32 characters, and
  `FOLIO_SESSION_TTL_SECONDS` sets the session lifetime. MCP OAuth now lives
  under `/api/auth`. Personal access tokens keep working as Bearer tokens.
  **Upgrade:** everybody signs in again; old passwords, sessions and tokens
  stop working.
- **Sotai's git commands never run the server user's own git hooks.** A global
  `core.hooksPath` or `init.templateDir` on the host no longer slows or blocks
  saves in space repositories.
- **Mermaid diagrams in HTML and PDF exports.** The server renders each
  Mermaid fence as an inline SVG with Pele. If Pele rejects a fence, the
  export shows its error message and the source. Diagrams need no browser
  JavaScript or network access.

- **Properties update live.** When someone else changes a page's properties (the
  panel, a base cell, MCP `sotai_set_page_properties`, a tag rename, the page icon, a Git
  sync), everyone who has the page open and may read it sees the change without a
  reload, and the bases of that space refresh. The server sends a small
  `page-properties` event over the existing `/events` socket only to sessions that
  may read that page. A field you are typing into is never overwritten: it says
  "Someone else changed this to …", Enter keeps yours, Esc takes theirs.
- **`status` is an ordinary property in a vault** (an Obsidian vault or a
  repository with files of its own): any value, editable in the panel and in base
  cells, typed like other keys. Sotai's page status reads only `draft`,
  `published` and `archived` from it; anything else counts as `published`. Search:
  `status:todo` (any value other than those three) matches the front matter
  `status`; the public site never matches it. Native Sotai spaces are unchanged.

- **"Sync now" for editors.** Anyone who can edit a space can sync it with Git from the space menu or the quick switcher; taking the Git version, connecting Git and the other space settings stay with space admins.

### Removed

- Google sign-in, "Connect with GitHub", Slack and Teams link previews, and the
  first-run setup page.

### Added

- Error reporting can attach a recording of recent actions to a report (Sentry
  Session Replay). Everything is masked: all text, form fields and images are
  replaced by placeholders, board drawings and embedded frames are not recorded,
  and no request bodies or headers are captured. The report dialog has a box
  "Attach a recording of recent actions (text hidden)", ticked by default and
  explained under "What is recorded?"; unticked, nothing is attached. `SENTRY_REPLAY=0`
  turns recording off, `SENTRY_REPLAY_ON_ERROR` (default 1) sets the share of
  visits with an error whose last minute is sent, and `SENTRY_REPLAY_SESSION_RATE`
  (default 0) the share of whole visits recorded. Click trails keep only an
  element's CSS path, never its text.

### Changed

- A tab left open across an update no longer reloads in a loop when a lazily loaded
  part of the app (the graph, the space settings, the board editor) is gone from
  the server. The page reloads at most once per missing file per minute; if the
  file is still missing, an error screen says "Part of the app could not be loaded.
  Reload the page." with Retry and, with error reporting on, "Report a problem",
  and the error is reported once.
- An open tab that is behind the server now shows "A new version of Sotai is
  available." with a Reload button, instead of failing later on a missing file.
- With error reporting on, "Found an issue?" in a board's help dialog opens
  Sotai's own "Report a problem" dialog instead of Excalidraw's GitHub issues, and
  Excalidraw's blog and YouTube links are hidden. The error screens have a
  "Report a problem" button that attaches the crash to the report. With no
  `SENTRY_DSN` the issue link is hidden too.

## [0.4.0] - 2026-10-16

A graph of how your pages link, Obsidian canvases and bases, and a few tools for
working together. The space opens as a graph (across spaces, with the page tree
as dashed lines) and every page has a local graph panel. Obsidian canvases open
as pages, Obsidian bases run as live tables, cards and lists whose cells you can
edit, and a canvas converts to a Folio board. A page gets a shared countdown
timer, the properties panel works on every page kind, Folio links are indexed as
page links, and a link pasted into Slack or Microsoft Teams unfurls into a card.
Folio AI and MCP now build forms, tables and bases (the MCP server has 40 tools,
and a `get_graph` tool reads the link graph). Optional error reporting with a
"Report a problem" dialog is off by default. Indexing no longer blocks the
server. The interface now speaks English and Ukrainian only (the Russian
interface is removed). Adds migrations 045 to 048.

### Added

- **A reload no longer loses a form you were building or filling in.** The form
  editor keeps a local draft of everything on screen (title, description, submit
  text, fields with help text and "required", order, fields not saved yet) and
  offers it back after a reload with "Restore" / "Discard"; closing the editor with
  unsaved changes asks whether to keep editing, close and keep the draft, or discard
  it, and closing the tab warns. A person filling in a form (signed in, through a
  share link, or an embedded form) gets their answers back after a reload with a
  "Clear" link, and they are removed once the response is sent. Drafts live in the
  browser only, per user and per form; file contents and sensitive field types are
  never stored.
- **Optional error reporting and a "Report a problem" dialog (off by default).**
  Set `SENTRY_DSN` to the DSN of a Sentry project of your own and the server and
  the browser report unhandled errors and 5xx answers (a sample of traces too:
  `SENTRY_TRACES_SAMPLE_RATE`, default 0.1), and the user menu gets "Report a
  problem": a message, an optional screenshot (picked or pasted), the page path
  without its query, the page id and kind, the release and the browser, tied to
  the last error the person ran into. Nothing goes to the Folio authors. No page
  content, search words, request bodies, cookies, `Authorization` headers or query
  strings are sent (a share token in a path becomes `[token]`); the user is the
  internal id only; there is no Session Replay; expected 4xx answers are not
  reported. With no DSN nothing is loaded and nothing is contacted. Builds given
  `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` and `FOLIO_RELEASE` upload
  source maps and delete them from the output. Details:
  [docs/INSTALL.md](docs/INSTALL.md#optional-error-reporting-off-by-default).
- **Graph view across spaces and with the tree structure.** A page of another
  space that you may open appears in the graph, labelled "space / title" in its
  own colour, and opens in its own space. A "Tree structure" toggle (on by
  default) adds the page tree's parent → child lines, dashed, so a nested space
  is not a cloud of dots; in the local graph the parent, the children and the
  siblings (two steps away) are neighbours too. The graph API takes `tree=1`.
- **A clearer local graph panel.** A visible Depth label with a hint on each
  button (direct links, through one page, through two pages), a header that
  collapses the section (remembered for every page), and an empty state that
  says how to get links.
- **Canvases in an Obsidian vault follow renames, like notes.** In a
  light-footprint space (an Obsidian vault, a notes repository) the `.canvas`
  file used to be left alone, so a file card read "File not found" after a note
  was renamed or moved through Folio. The canvas is now rewritten in every space
  by the same rules as the wikilinks of notes: only the changed path strings are
  touched, every other byte stays, and the edit rides the rename's own commit.
- **Free names for canvases and bases.** As in Obsidian, the name of a canvas or
  a base is its file name. "Rename" in the page tree menu takes any valid file
  name, such as "My tasks" with a space or non-Latin letters (no `/ \ : * ? " < > |`,
  no leading or trailing dot, up to 200 bytes), keeps the `.canvas` / `.base`
  extension, moves the page's property sidecar along, rewrites links to the file
  (wikilinks, Markdown links, file cards of other canvases, vaults included) in
  one commit, and keeps the page id. A name already taken is refused with a clear
  error; a change of letter case is allowed. `POST /api/pages/:id/rename` now
  renames the file for these two kinds as well, and `POST /api/pages/:id/slug`
  takes a free name for them (other pages still take a lowercase slug).
- **The built-in assistant and MCP build every kind of page.** Folio AI in Agent
  mode, and any MCP client with a `write` token, can now create and change forms
  and the table their answers go to, change data table columns and views, and
  turn an Obsidian canvas into an editable board. Seven new tools (40 in all, 20
  of them read-only): `create_form`, `update_form` (the same steps as the form
  editor: a new field adds a column to the paired table, a removed field keeps
  its column and answers; a stale `etag` is refused), `folio_table_update_column`,
  `folio_table_delete_column`, `folio_table_save_view`, `folio_table_delete_view`
  and `convert_canvas_to_board`. `read_page` on a form returns its fields and
  etag. A `status` column created through MCP without options gets the status
  preset, as in the web app. The assistant has two new skills, for forms and for
  the syntax of bases, and its Ask mode hides exactly the tools that write.
- **MCP: tags, properties and bases.** Five new tools (the MCP server now has
  33 tools, 20 of them read-only). `list_tags(space, prefix?, limit?)` returns
  the space's tag tree with page counts, `list_properties(space)` the property
  keys in use with their type, page count and sample values; both count only
  pages the caller can open. `rename_tag(space, from, to)` renames a tag across
  the space like the web app (bodies, `tags:` / `labels:`, tables, boards and
  files; one commit authored by the token's owner), changes only pages the
  caller can edit and reports how many pages it changed and skipped.
  `set_page_properties(id, properties, etag?, merge?)` writes a page's
  properties for any page kind through the same code as the properties panel
  (a stale `etag` fails with the current etag, reserved table and form keys are
  refused, `merge: true` changes only the keys given). `save_base(space, yaml,
  path?, id?, etag?)` creates a `.base` or replaces one, refuses invalid YAML
  with the line number, and returns a preview of the first view.
- **Link previews in Slack and Microsoft Teams.** A Folio link pasted into a
  message unfurls into a card with the page's title, breadcrumb, opening text,
  headings, tags and last update (rows and columns for a data table), built with
  the Folio access of the person who shared it. People connect their own Folio
  account once from the chat app (Sign in with Slack or the Teams sign-in window,
  then Folio's own OAuth consent, read only); a page they cannot open gives a
  card with no title, and a restricted page shows its title only because the
  whole channel sees the card. Share links and public-site pages unfurl without
  connecting. New settings `FOLIO_SLACK_*` and `FOLIO_TEAMS_*`; a new
  Administration → Chat integrations page with the Slack manifest and the Teams
  app package; "Chat apps" in API tokens to disconnect. Database migration 045.
  See [docs/CHAT-PREVIEWS.md](docs/CHAT-PREVIEWS.md).
- **Obsidian Bases (`.base`).** A base from an Obsidian vault opens as a page:
  a saved query over the pages of its space that you may open, shown as a table,
  cards (cover from an `image:` property) or a list, with group by, sort,
  limit, column summaries (the built-in ones and your own formulas), display
  names, and the base's and the view's filters combined with `and` / `or` /
  `not`. Formulas and filters run in a safe evaluator of our own (no `eval`):
  arithmetic, comparisons, date arithmetic with durations, lists, objects,
  regular expressions, `this`, and the usual string, number, date, list, link,
  file and object functions; `html()`, `image()`, `icon()` and plugin functions
  are not supported (a formula column shows "formula not supported", a filter
  using one is ignored with a warning), and `kanban` and `map` views fall back to
  a table with a notice. Access is applied in SQL, as in search and the graph, so
  a page you cannot open is never a row; a query looks at up to 5,000 candidate
  pages and shows 200 rows at a time. An Edit toggle changes a cell in place: it
  edits that page's property (only pages you can edit, only note properties,
  never `file.*` or `formula.*`, never a Folio key holding a foreign value). A
  visual editor ("Configure") edits views, filters, formulas and display names
  and has a raw YAML tab; saving keeps unchanged blocks and views byte for byte,
  comments and unknown keys included, in one commit by you. Create one with
  "+ → New base" or the quick switcher's "New base", or turn a search into a base
  with "Save as base…". `base` code blocks in documents render the same view
  (read-only, with `this` meaning the document); share links and public sites
  show a note instead. A base exports to Markdown as its YAML in a `base` fence,
  and `kind:base` works in search. New REST routes
  `GET /api/pages/:id/base`, `GET /api/pages/:id/base/source`,
  `PUT /api/pages/:id/base` and `POST /api/spaces/:space/base/preview`, and a
  read-only MCP tool `query_base`; `read_page` on a base returns its YAML and `fetch` renders its rows
  as a table. Database migration 047. Not yet: `kanban` and `map` views, editing
  cells inside an embedded block, attachments as rows, `![[x.base]]` embeds, and
  a base across spaces.
- **Graph view.** A "Graph" row under Tags in the sidebar opens the space as a
  graph: pages are nodes, links are edges, and tags, attachments and unresolved
  links can be added. A "Local graph" section at the top of a document's
  right-hand panel shows the page and its neighbours 1 to 3 links away (out, in
  or both) and opens full size. Hover highlights neighbours, click opens the
  page, nodes drag, the canvas zooms and pans, and on a touch screen the first
  tap selects. A compact settings panel, remembered per space, has filters in the
  search grammar, colour groups (top folder, page kind, tag or your own query),
  display options and the four layout forces. The graph is built on the server
  from the page index in a few queries (5,000 pages in about 150 ms) with page
  access applied in SQL: a page you cannot open is never a node, a ghost or an
  edge. Above 10,000 readable pages the most recently changed 10,000 are shown.
  New REST routes `GET /api/spaces/:space/graph` and
  `GET /api/pages/:id/graph`, and a read-only MCP tool `get_graph` (the MCP
  server now has 27 tools); the built-in AI assistant can use it too. The
  renderer is a small canvas with `d3-force`, loaded only when a graph is opened.
- **Shared page timer.** A timer icon in the header of every page (and of a folder
  listing): 1, 3, 5, 10 minutes or a custom time up to 3 hours, a live `mm:ss`
  countdown, pause / resume / +1 min / reset. It belongs to the page: everyone who
  has it open sees the same countdown and reaches zero together, with a soft chime
  (generated in the browser) and a "Time is up" toast; a muted-speaker icon and a
  hint appear while the browser still blocks sound. Editors on the page control it,
  everyone else who can read the page watches. The state lives in server memory (not
  in the page, Git or the audit log) and travels over the existing `/events` socket,
  only to people who can read the page. `GET`/`POST /api/pages/:id/timer`. Single
  server process, like the live editing rooms. No migration.
- **Obsidian canvases (`.canvas`, JSON Canvas 1.0) open as pages.** A canvas is
  shown as it is, read-only — Folio never writes the file while showing or
  indexing it: an infinite canvas with pan, zoom and fit, text cards rendered as
  Markdown (Obsidian syntax included), note cards with the note's start or the
  `#heading` / `#^block` they are narrowed to, images, audio and video, web page
  cards with their URL, groups with labels and background images, Obsidian's
  colours in light and dark, and curved connections with arrows, labels and
  colours. A card pointing at a page you may not open shows only "No access".
  Text cards are searchable, their `#tags` tag the canvas, file cards and links
  in text cards appear in backlinks and unresolved links, and MCP `read_page`
  returns an `outline` of the canvas. **Convert to Folio board** makes a new,
  editable whiteboard from a canvas in one commit, showing first what the board
  cannot keep; the canvas stays. Renaming or moving a page a canvas points at
  updates the canvas in any space, an Obsidian vault included. Migration `046_page_kind_canvas.sql`.
- **Properties on data tables, forms, boards and files.** The properties panel
  now appears on every page kind except folders, as a thin row above the page
  ("Properties (N)" at the top left). A data table or a form keeps its properties
  in its own front matter, next to the keys that define it (schema, views,
  fields): those stay hidden and byte-for-byte untouched, and a table or form
  save keeps the properties. A board, a PDF or an Office file keeps them in a
  sidecar YAML file, `.folio/<path>.props.yaml`, created by the first property,
  deleted with the last, committed on its own with every save, and moved, trashed
  and restored together with its page; a sidecar changed in git is picked up on
  the next scan. Tags and properties of all of them work in search (`tag:`,
  `prop:`), in the tag tree and rename, and in MCP `get_page_metadata`.

### Fixed

- **Select, status, member and link questions in a form are real controls now.** They
  used to show up as plain text boxes. A form (its own page, an embedded `::form{id}`,
  a share link, a public site) now offers the options of the table column: a radio
  group up to 6 choices and a dropdown above that, checkboxes or a searchable list for
  multiple choice, status with its colours, a searchable member picker (only for
  signed-in members; anonymous respondents never see the member list, and the question
  is left out for them) and a URL with an optional label for links. The server
  rejects an answer that is not among the options, a list for a single-choice column,
  an unknown member and a link that is not http(s)/mailto. Saved drafts keep multiple
  answers and drop options that no longer exist. The Folio AI `folio-forms` skill
  describes it.
- **A collaborator's cursor name tag no longer loses its first letters inside a list
  item** (it inherited the list's hanging indent).
- **Graph, bases and the "New base" dialog, after a visual check.** The space graph
  no longer draws every label into an unreadable mass: labels fade in with the zoom
  like Obsidian's (the top hubs at the fitted overview, more as you zoom in, none
  over another; a hovered or selected node and its neighbours stay labelled), and
  "Text fade threshold" still sets when they all appear. Folders are named by the
  title of their page (`Tech / Prompts`) in the graph legend and in the `file.folder`
  column of a base, instead of their slugs; filters and sorting still compare the path.
  The base editor lists columns, sort, group and summaries by their plain names
  (Name, Folder, Tags, Modified, …, or the base's `displayName`) with the raw key as
  a muted hint. "New base" opens at once, and on a phone the graph's counts no longer
  sit under the zoom buttons.

- **Links Folio writes itself are page links.** The URL "Copy link" gives
  (`https://<host>/s/<space>/p/<id>`), a pasted page address, `/s/<space>/p/<id>`
  as the assistant and MCP write it, the space home `/s/<space>` and a folder
  route were indexed as external links, so a space linked this way showed its
  pages and no links in the graph, and backlinks, orphans, unresolved links,
  bases and `get_backlinks` missed them. They now resolve to the page by id, in
  any space, on the instance's own host (`PUBLIC_URL`) or root-relative; an
  unknown id is an unresolved link; other hosts, share links and public-site
  addresses stay external. Every document is indexed again on the next start.
- **Indexing no longer blocks the server.** Some Markdown constructs (a large
  table, a long list or quote, a paragraph with thousands of links, one large
  HTML block) took far more than linear time to index, and a single big
  document could hold the server for minutes, so health checks failed while it
  started. Big documents are now indexed in chunks with pauses between them; a
  space of 3,000 pages with 1–2 MB documents is indexed while the server keeps
  answering within a fraction of a second.

### Changed

- **A browser that asks for Russian gets Ukrainian.** Folio's interface languages
  are English and Ukrainian; a saved `ru` interface choice from an older database
  becomes `uk` (migration `048`), and any other unknown browser language still
  falls back to English.
- **Reading mode is read-only for properties.** In Reading mode the properties
  are shown as text and chips for everyone; adding, editing and removing them
  happens in Live and Source.

## [0.3.0] - 2026-10-15

Your Obsidian vault or `docs/` folder becomes a team wiki in the browser, and
the files stay untouched. A vault connects with a light footprint (no `id` is
written, `git status` stays clean) and Folio reads Obsidian markup: wikilinks
and embeds, callouts, `%%comments%%`, block ids, tags and formulas, with a
properties panel and types, a tag tree with rename, one search grammar with
operators and saved searches, an index of space files, and a page index with
metadata, unresolved links and orphans (the MCP server now has 26 tools).
Also in this release: a "Site & PDF" settings page backed by a `.folio/`
folder, SEO for public sites (per-page `<head>`, `robots.txt`, `sitemap.xml`),
six docs-as-code fixes found by testing real documentation repositories, and
fixes from a test on real Obsidian vaults. Obsidian markup is read, not
written; Dataview, Canvas and plugins are not supported.

### Added

- **A "Site & PDF" settings page and a `.folio/` folder in the repository.**
  A space administrator opens the space menu, chooses "Site & PDF settings…" and
  gets one page, `/s/<space>/settings`, with three tabs: Site (title, tagline,
  description, language, social image, favicon and logo, next to a summary of
  the publication), Site appearance (a stylesheet with a live preview) and PDF
  (header, footer and print stylesheet, with a "Test PDF" button). What a space
  looks like outside the app is kept in the repository, in a `.folio/` folder at
  the root of the space's content (`docs/.folio/` for a space with a root path):
  `site.json`, `site.css`, `export.css`, `pdf-header.html`, `pdf-footer.html`
  and `assets/` for the logo, favicon, social image and fonts. Git is an equal
  editor: each file shows its path and an "Open in repository" link, every save
  is one commit (`settings: update .folio/site.css`) that contains only the
  files you saved, never other people's unsaved page edits, and if a file was
  changed in the repository after the page was opened, the save is refused and
  the page shows the difference so you can take the repository's version or
  keep yours. Who can see the site and where (visibility, subdomain, domain,
  downloads, Folio AI) stays in the database and in the publishing dialog. The
  "Powered by Folio" footer of a public site is not configurable.
- **SEO for public sites.** Every public page now gets its own `<head>` from
  the server, so crawlers and link previews see it without running scripts:
  the title (page title, then site title), a description (the page's front
  matter `description`, else the site's, else an excerpt), Open Graph tags, a
  canonical link, the language, the site's favicon, and `noindex` for a page
  with `unlisted: true` in its front matter. A page that is not on the site
  answers with a real 404. Folio serves `robots.txt` and `sitemap.xml` for each
  host: a site's own host gets that site's sitemap, and the main host keeps
  crawlers out of `/s/`, `/share/` and `/api/` and lists the sitemaps of sites
  served at `/public/<space>` (`/public/<space>/sitemap.xml`). The publishing
  dialog has a switch, "Allow search engines to index this site" (on by default;
  off means `noindex` on every page, `Disallow: /` and no sitemap), and a
  "Primary address" choice (automatic, address on this Folio, subdomain or
  custom domain) that decides which address is canonical and goes into the
  sitemap. In the public demo every site is `noindex`. Adds migration 040.
- **A stylesheet for the public site.** `.folio/site.css` restyles a public site
  and never the app itself. Folio sanitizes it before serving it: comments and
  `@import` are removed, `url()` keeps only `data:` images and fonts and files
  from `.folio/assets/` (anything else becomes `none`), and a file over 256 KB
  is not applied at all. The settings page shows the same warnings while you
  type. `.folio-site` and `[data-folio-site-part="header"]` (also `sidebar`,
  `main`, `footer` and `page`) are stable selectors. The logo from `site.json`
  appears in the header of the site, and the site title replaces the space
  name. There is no JavaScript and no third-party snippet.
- **Obsidian vaults connect without a single change to your files.** A
  repository (or the chosen folder) that holds `.obsidian/` is detected when you
  create the space, and the space is created with a light footprint even when it
  is the whole repository: Folio adds no `id` to any file, keeps its metadata in
  a dotfile (`.<slug>.folio`), and `git status` stays clean after the scan. The
  "Light footprint" switch can also be turned on by hand. What the scan skips is
  now a per-space list: `.obsidian/`, `.trash/` and `.git/` are always skipped,
  and a space administrator adds more (a name, a `prefix*` pattern, a trailing
  `/` for folders only) in the space menu under "Indexing & files…", or with
  `PATCH /api/spaces/:space/scan-settings`; changing the list rescans the space
  and never touches the files on disk. Wikilinks (`[[Note]]`, `[[Note|alias]]`,
  `[[Note#Heading]]`, `[[Note#^block]]`, `![[Note]]` and `![[image.png]]`) are
  indexed with Obsidian's shortest-path rules, so they show up in backlinks and
  in the broken-link count, and renaming or moving a page rewrites them in their
  own form. Code blocks and inline code are never indexed or rewritten. Adds migration 041.
- **A richer page index.** Each page is parsed once, when the space is scanned
  and when the page is saved, and the index now holds its headings (with the
  same anchors as the outline), `^block-id`s, tags (`#tag` in the text outside
  code, and `tags:` in the front matter, with `labels:` read as a synonym), the
  whole front matter as properties, and every link of every kind: Markdown
  links, images, wikilinks, embeds, HTML `<a>` and `<img>`, and reference-style
  links, each with its heading or block fragment and whether that fragment
  exists. Links are resolved in a second step over the whole space, so a page
  that appears later brings the links that point to it back to life, and a
  deleted page leaves its links as unresolved instead of erasing them. New
  reads, all filtered by the reader's rights in the query itself (counts and
  lists never include a page the reader cannot open):
  `GET /api/pages/:id/meta` (outline, tags, properties, links);
  `GET /api/pages/:id/backlinks`, now one entry per link with its syntax,
  fragment, line and the line of text around it; `GET /api/spaces/:space/tags`;
  `GET /api/spaces/:space/unresolved-links`; and `GET /api/spaces/:space/orphans`
  (pages nothing links to). HTML and reference-style links are indexed but not
  rewritten when a page is renamed or moved. Adds migration 042.
- **Three more MCP tools, 26 in all.** `get_page_metadata` returns a page's
  outline, tags, properties and links, `list_unresolved_links` lists a space's
  links that point nowhere, and `list_orphans` lists the pages nothing links to.
  All three respect the token owner's access rights.
- **Obsidian markup is shown, never written.** Wikilinks (`[[Note]]`,
  `[[Note|alias]]`, `[[Note#Heading]]`, `[[Note#^block]]`) are links, a dashed one
  offers "Create page" when its target is missing; `![[image.png|300]]` is an
  image; `![[Note]]` and `![[Note#Heading]]` embed the note (the reader's access is
  checked on the server, depth up to 3, cycles cut) through
  `GET /api/pages/:id/embed`; callouts of any type with fold and title; `%%comments%%`
  are hidden; `^block-id` is an anchor; `#tag` is a chip; formulas are drawn with
  KaTeX. Reading and Live agree, PDF/DOCX and search get the same text, and the
  files are never rewritten. Dataview, Canvas, Bases and plugins are not supported.
- **Space files are indexed as files** (migration 043). Attachments and `assets/`
  stay out of the tree and search, but links to them resolve by Obsidian's rules
  (from the root, or by name with the nearest folder) and a missing file shows up
  among unresolved links. `GET /api/spaces/:space/files`.
- **A properties panel.** Property types (`text`, `number`, `checkbox`, `date`,
  `datetime`, `list`, `tags`, `aliases`) live in `.folio/properties.json`, with
  `.obsidian/types.json` as a read-only fallback. Saving rewrites only the front
  matter block. A Folio key with a foreign value is shown as such and never
  overwritten; `labels:` is read, `tags:` is written.
- **Tags and search.** A tag tree in the sidebar with bulk rename
  (`POST /api/spaces/:space/tags/rename`), and one search grammar everywhere (UI,
  REST, MCP): `"phrase"`, `-word`, `tag:`, `in:folder/`, `kind:`, `status:`,
  `prop:key=value`; saved searches (up to 50 per person, migration 044).

### Changed

- **The PDF header and footer moved from the dialog to the settings page.** The
  "PDF header & footer" dialog is gone; the PDF tab of the new page edits the
  header, the footer and the print stylesheet, which now live in `.folio/`
  (`pdf-header.html`, `pdf-footer.html`, `export.css`). Images in a template are
  files in `.folio/assets/` referred to by name (`<img src="logo.png">`) and
  are embedded when the PDF is made, so printing makes no network requests.
  Settings saved earlier (the `export` section of `<slug>.folio` and
  `<slug>.export.css`) are still read, and the first save of the PDF tab moves
  them into `.folio/` in one commit, with embedded pictures becoming files in
  `.folio/assets/`.

- **The public demo can publish.** In demo mode (`FOLIO_DEMO_MODE=1`) a demo
  account that administers a space can now change its visibility and publish
  settings, so visitors can try "Publish as website". A subdomain or a custom
  domain is refused (400) so that nobody can point a host at a shared demo, and
  Ask Folio AI on a public site stays off. The demo seed publishes the Folio
  Handbook at `/public/folio-handbook`.

- **The MCP server now offers 26 tools (it was 23).** The three new ones are
  `get_page_metadata`, `list_unresolved_links` and `list_orphans`, and the
  `instructions` the server sends to clients mention them. A client that lists
  tools shows 26, so a connection check that expects 23 needs updating.

- **The first start after upgrading re-reads every document.** The page index
  has a new version, so the scan re-parses all documents once even when their
  files have not changed. The server starts listening before that scan, but
  a very large space can keep it from answering for a few minutes, and
  until it has passed over a space the new page metadata, tags and unresolved
  links for it are incomplete. The `links` table is now a view over the new
  `page_links` table, with the same columns for anything that still reads it.

### Fixed

- **Obsidian vaults, fixes from a test on real vaults.** A `labels:` key is no
  longer removed or merged into `tags:` by the properties panel or a tag rename.
  A space created from a non-empty repository at its root now uses the light
  footprint by default, so connecting it writes no `id:` into the files.
  Images and files resolved by name now work through share links and for
  `![[file.pdf]]`. DOCX export embeds images next to text and JPEG, GIF, BMP and
  WebP, and PDF and DOCX honour `|200` widths; anything that cannot be embedded
  shows as `[image: name]`. Note embeds after text, wikilinks with a code alias,
  callouts with a non-breaking space and block embeds of a callout render
  correctly. Mixed line endings are kept per line after an edit.

- **"Page not found" and "no access" are different screens.** A page or space
  that does not exist shows 404 with no "Request access" button. A page or
  space that exists but you cannot open shows "No access": a "Request access"
  button when you have no role in the space, or a note to ask the page owner
  when the page itself is restricted to specific people. Anonymous visitors
  never see the button.
- **Public site layout.** Search and "Ask AI" moved into the header, like the
  main app; "Space home" is back above the page tree; "Sign in" and "Powered
  by Folio" (now linking to foliowiki.online) sit at the bottom of the left
  column, and the footer under the content is gone.
- **Another tool's `id:` no longer merges spaces.** Two connected documentation
  folders whose files carry the same front matter `id` (Docusaurus and Jest use
  `id: intro`) used to trade pages: the space scanned last took them over, and an
  edit in one landed in the other's file. A file's `id` now counts only when no
  live page already holds it; a duplicate gets an id of its own in the index and
  its file is left untouched. A file carried from one space to another outside
  Folio still takes its id along.
- **Front matter values Folio did not write are never removed.** Saving a page
  no longer drops a value under a key Folio also uses when Folio could not have
  written it, such as MkDocs' `status: deprecated`. Clearing a status, order,
  icon or cover that Folio set still works.
- **Opening a page writes nothing.** Merely viewing a page used to rewrite its
  file and commit it: the executable bit was lost, CRLF line endings became LF,
  a missing final newline was added, and a `# Title` line ending in CRLF was not
  recognised as the heading, which renamed the file. Nothing changes until
  someone edits the page, and an edit keeps the file mode, CRLF and a missing
  final newline.
- **No inserted or duplicate H1 in a docs folder.** In a space that is a
  sub-folder of a repository, the editor no longer adds `# <file name>` to a page
  that has no heading, and a page with a blank line above its `# Heading` no
  longer gets a second one. A page without an H1 is titled by its front matter
  `title:` (Hugo, Docusaurus, Jekyll) and only then by its file name.
- **Links with `%20` and links without an extension open.**
  `[x](guide/Getting%20Started.md)` and `[x](../getting-started)` open the page
  instead of "Page not found" or a file download, on public sites too, and
  backlinks and broken-link counts agree with what opens. A link without an
  extension that matches no page (`LICENSE`, `Makefile`) still opens the raw
  file.
- **The scan reports skipped `.mdx` and `.markdown` files.** MDX is still not
  supported, but a folder of `.mdx` files no longer connects as an empty space
  in silence: each scan logs how many such files it skipped.

## [0.2.0] - 2026-10-14

Folio can now publish a space as a public website, pay for Folio AI with a key
shared by an instance or a space, and let visitors of a public site ask Folio
AI about it. Spaces that live in a product repository stay tidy: front matter
from other tools is kept, ids stay out of the files, images can live in the
repository, and moving a page keeps its links working. Also in this release:
OAuth 2.1 so that claude.ai, Claude Desktop and ChatGPT connect to `/mcp`,
`search` and `fetch` tools, assistant analytics, replacing a file page with a
new version, "Connect with GitHub", install kits for ten platforms and a
public-demo mode.

Upgrading from 0.1.0: back up first (see `docs/INSTALL.md`). Migrations 031 to
039 are applied automatically at startup. They add tables, columns, indexes and
triggers, widen two check constraints (the source of a saved git credential and
the visibility of a space) and create one system user, "Public visitor", the
identity behind Ask Folio AI on public sites; it has no password, cannot sign
in and is hidden from lists of people. Nothing is removed. Every new setting is
optional, and an unset one keeps its default or leaves its feature off:
`PUBLIC_SITES_DOMAIN`, `PUBLIC_EXPORT_PER_MINUTE`,
`PUBLIC_ASSISTANT_RUNS_PER_HOUR`, `PUBLIC_ASSISTANT_SPACE_RUNS_PER_HOUR`,
`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `TRUST_PROXY`, `FOLIO_OG_*`,
`FOLIO_POSTHOG_KEY` and `FOLIO_DEMO_*`. A space that is not public behaves
exactly as before.

### Added

- **Publish a space as a public website.** A space or instance administrator
  opens the space menu, chooses "Publish as website" and sets who can read the
  space to "public": anyone on the internet then reads it without an account,
  as a read-only site with the page tree, search inside the space, documents,
  data tables (live, read-only), whiteboards as pictures, forms (view only) and
  PDF and Office files. The site is served at `<PUBLIC_URL>/public/<space>` as
  soon as the space is public; at `<label>.<PUBLIC_SITES_DOMAIN>` when the
  operator sets `PUBLIC_SITES_DOMAIN` (wildcard DNS and a wildcard certificate
  on the reverse proxy) and the administrator picks a label; and at a custom
  domain such as `docs.example.com` (a CNAME to the instance and a proxy route
  for that host). The administrator can also let visitors download a page as
  Markdown, PDF or DOCX (`PUBLIC_EXPORT_PER_MINUTE` caps PDF and DOCX per
  address, default 6). Pages with their own access restrictions, the `.agent`
  folder and templates are never published (a restriction is not inherited by
  child pages, so lock each page that must stay closed), and visitors are not
  sent the names or cursors of the people editing. People who are signed in
  read a public space exactly as they read a space open to the whole instance.
  The publishing settings live in the database, not in Git, and only a browser
  session can change them: not an API token, and not the public demo. The
  access matrix and the spaces list show the new visibility, and switching a
  space to public asks for confirmation. Folio does not generate `robots.txt`
  or a sitemap for these sites yet. Adds migration 038. See `docs/INSTALL.md`
  and `docs/LIMITATIONS.md`.
- **Shared Folio AI key.** Folio AI no longer needs a key per person. An
  instance administrator can set one Cursor key for the whole instance (the
  "Shared key" tab of the Assistant analytics page) and a space administrator
  can set one for a single space (space menu, "Folio AI key"); whoever owns the
  key pays. A run uses the first key that exists, in this order: the person's
  own key, the key of the space the question is asked in, the key of the
  instance, then `CURSOR_API_KEY` from the environment. An instance
  administrator can also turn personal keys off so that everyone uses the
  shared key: a stored personal key is then ignored and the form for adding one
  is hidden. The assistant settings show whose key is in use. Shared keys are
  stored encrypted with `FOLIO_SECRET` and are never sent back to the browser
  after they are saved (only the key's name, the Cursor account, who set it and
  when); every change is written to the audit log, and the public demo cannot
  change them. Adds migration 037. Cursor remains the only provider.
- **Ask Folio AI on a public site.** In the publishing settings a space
  administrator can switch on "Allow visitors to ask Folio AI about this space"
  (off by default). Visitors then get an "Ask AI about this space" button and
  need no account. The assistant runs in Ask mode only, answers from the public
  pages of that one space, cannot change anything, cannot read page history,
  and is told it is talking to an anonymous visitor. It uses the key of the
  space, else the key of the instance, else `CURSOR_API_KEY` (a visitor has no
  personal key), so the owner of the key pays; with no key the panel says Folio
  AI is not set up for the site. A conversation belongs to the browser that
  started it (a random token whose hash is stored), and nobody else can
  continue or read it. Questions are rate limited per address
  (`PUBLIC_ASSISTANT_RUNS_PER_HOUR`, default 20 an hour across all public
  sites) and per site (`PUBLIC_ASSISTANT_SPACE_RUNS_PER_HOUR`, default 200 an
  hour); the counters live in the memory of the server process. Public
  conversations appear in the assistant analytics as "Public visitor". The
  rules in the space's `.agent` folder still apply to these runs, so keep
  secrets out of them. Adds migration 039.
- **Front matter from other tools is kept.** Folio edits only its own keys
  (`id`, `order`, `status`, `icon`, `cover`) inside an existing front matter
  block. Keys written by Docusaurus, MkDocs, Hugo or Jekyll (`title`,
  `sidebar_position`, `slug`, `tags`, `description`, ...), comments, lists and
  quoting stay byte for byte through a scan, a save, a change of icon or order,
  a rename, a copy and a duplicate. A block that cannot be parsed is left
  exactly as it is.
- **A light footprint in a product repository.** A space bound to a folder of a
  repository (a root path such as `docs/`) no longer gets an `id` written into
  its files, neither on the first scan nor when a page is created or edited.
  Ids live in Folio's index and survive moves, renames, copies and restores
  from the trash, and the space's `.folio` metadata file goes into a dotfile
  inside that folder (`docs/.<slug>.folio`) instead of the repository root,
  where site generators ignore it. Spaces that already carry ids in their
  files, or a `<slug>.folio` in the root, keep working as they are, with no
  migration.
- **Images in the repository.** A space administrator can turn on "Store images
  in the repository" (space menu, "Image storage"). New pasted or dropped
  images are then saved in `assets/` of the space's folder (`docs/assets/` for
  a space with a root path), committed with the page and linked by a relative
  path (`../assets/diagram.png`), so they also show on GitHub. Off by default;
  images already in pages do not move.
- **Moving or renaming a page keeps its links working.** Relative links and
  images inside the moved page and its subtree are recalculated for the new
  location, and links to it from other pages are rewritten. The move and every
  rewrite are one commit (`docs: move <old> -> <new>`, `docs: rename ...` for a
  slug), and Undo restores the old place the same way. Only `[text](path)`
  links and images are rewritten, not HTML tags or reference-style links.
- **Make heading on a whiteboard.** Select a free text block that has a first
  line and a body, in Edit mode, and a "Make heading" button appears beside the
  selection: the first line becomes a larger heading of its own, grouped with
  the body, in one undo step. (Excalidraw has no bold inside a text element, so
  this is how a heading is made.) Text inside a shape or a sticky note is not
  offered it.
- **Connect with GitHub.** "Git access" can link a github.com account through
  a GitHub OAuth App instead of a pasted token: one click, GitHub's consent
  screen, and the token is saved for github.com (it replaces a token saved
  there earlier). It appears only when `GITHUB_CLIENT_ID` and
  `GITHUB_CLIENT_SECRET` are set, and is also offered in the "create space"
  and "connect git" dialogs. The token form now names the scopes it needs and
  links to the page where the token is created. See `docs/INSTALL.md`.
- **MCP tools declare their result shape.** All 23 tools now publish an
  `outputSchema` and return `structuredContent` next to the JSON text they
  always returned, so clients and catalogs that read structured output get
  typed results (lists are wrapped in an object: `{"spaces": [...]}`,
  `{"hits": [...]}`, ...; the text form is unchanged). Every tool parameter
  now has a description, including `limit`/`offset` of `folio_table_query`
  and the column fields of `folio_table_add_column`, `folio_table_create`
  and `create_page`. Tool names are unchanged. See `docs/MCP.md`.
- **Replace a file page with a new version.** A PDF, Word, Excel or PowerPoint
  page can now take a new file without becoming a new page: it keeps its
  link, its place in the tree, its icon, its access rules and its stars. Use
  "Replace with new version…" in the page's tree menu, the button in the
  page header (editors only), or drag a file from the desktop onto the open
  page and confirm. After a replace a toast offers "Undo". The new file may
  have a different type (a deck that is now a PDF): the file is renamed and
  every link to it from other pages is rewritten, the same way "Change slug"
  does. A file that is byte for byte the current one changes nothing. The
  usual checks apply (`.pdf`, `.docx`, `.xlsx`, `.pptx`, and the bytes must
  look like the claimed format), and share links cannot replace anything.
- **Version history for file pages, with restore.** Every replace is its own
  Git commit, and whatever was still waiting for the quiet-period commit is
  committed first, so the version you replaced is always in the history. The
  history panel of a file page lists the versions; each shows the file name
  and size it had then, a download of exactly that version and, for a PDF,
  a preview. "Restore this version" puts that file back (and its type) as one
  more commit, so nothing is rewritten and the version you restored over stays
  in the history. New endpoints: `POST /api/pages/:id/file` (replace) and
  `GET /api/pages/:id/history/:sha/file` (the file at a commit). The MCP
  tool for a page at a revision now answers for a file page with its path,
  extension and size; the bytes are not exposed over MCP. Search still finds
  file pages by title only.
- **Status tags.** A short coloured badge inside a sentence, like the status
  lozenge in Confluence: `:status[Done]{color=green}`. Six colours (grey, blue,
  green, yellow, red, purple); grey is the default and is also what a missing
  or unknown colour falls back to. The text is stored as typed and shown in
  capitals, so search, export and copy keep your own spelling. In Live edit the
  tag is one badge that the caret skips over; click it for a popover with a
  text field and the six colours, and insert one from the toolbar button, the
  selection bar or the `/` menu (with text selected it wraps the selection).
  Tags also work inside table cells. Outside Folio the source reads as plain
  `:status[Done]`. Search finds a tag by its text, never by its colour. The
  Confluence import turns status macros into these tags (both the rendered
  lozenge and the storage-format macro), PDF and DOCX export draw them as
  badges, and the assistant knows the syntax.
- **Underline is written `++text++`.** Underline used to be an HTML tag pair
  (`<ins>…</ins>`), and a pair like that could cross a `**` pair and produce
  text nothing could render. `++text++` is a delimiter pair like `~~` and
  `**`, so it nests with bold, italic, strike-through and highlight in any
  order and can never cross them. Exactly two plus signs: `C++` and `a + b`
  stay text. The toolbar button and the hotkey write it, paste and the
  Confluence import write it, and the assistant and MCP descriptions tell
  agents to use it. Existing `<ins>` and `<u>` on pages still render
  underlined, and the underline button reads them too (pressing it on such a
  span removes it). The conversion is also available as a function for anyone
  who wants to rewrite old pages in bulk: it is conservative, leaves any pair
  whose rewrite would not parse exactly as it was, and counts what it skipped.
- **Copy and cut in Live edit keep inline formatting.** Live edit folds the
  markers (`**`, `==`, `++`, link brackets) away, so copying the visible word
  used to put bare text on the clipboard. The selection is now mapped back to
  its Markdown source, and the clipboard gets two flavours: Markdown as plain
  text, and the rendered result as HTML, so Slack, Google Docs and mail keep
  the formatting. Pasting that HTML back into Folio (or HTML copied from
  Reading) converts highlights, status tags and strike-through to Folio's own
  Markdown.
- **Live edit lists look like Reading.** Bullets are drawn by depth (disc,
  circle, square), nested items indent one level at a time with a hanging
  indent, ordered numbers stay real text, and checklist items drop the dash in
  favour of the checkbox. Source mode is unchanged.
- **Emoji reactions on whiteboard shapes.** Select a shape in Edit mode and a
  small reaction button appears at the lower right corner of the selection
  frame; it opens a palette of eleven
  emoji (✅ ❌ 🔧 for yes, no and in progress, then 👍 ❤️ 😂 🎉 🤔 👀 🔥 👏), each
  with a name on hover. A reaction shows up as a chip with a count just below
  the shape; click the chip to add or remove yours, and point at it to see who
  reacted. Reactions are stored in their own shared map of the board's live
  document, one entry per shape, emoji and person, so two people reacting to the
  same shape at the same moment both keep their reaction, and they appear in
  every open tab at once. They do not touch the drawing: no scene edit, no undo
  step, nothing in the board's SVG file or in Git. People who may only view a
  board, and anyone in View mode, see the chips but cannot react.
- **Optional analytics hook for a demo you run (off by default).** Folio sends
  no telemetry: with no key set, the browser never loads an analytics library
  and the server never opens a connection to anyone. An operator who runs a
  public demo can set `FOLIO_POSTHOG_KEY` (and `FOLIO_POSTHOG_HOST`) to send
  anonymous events to a PostHog project of their own: the kind of page opened
  or edited, the space slug and the steps of connecting an AI app, never page
  text, titles, search words, names or e-mail addresses. Visitors are not
  identified and the visit id lives in the tab's session storage, not in a
  cookie; the browser's Do Not Track setting turns it off. See
  `docs/INSTALL.md`.
- **Link previews.** Links to the instance's front page now carry Open Graph
  and Twitter card tags, so LinkedIn, Slack, Telegram and the like show a title,
  a description and a 1200x630 picture. A plain installation gets neutral
  defaults and a Folio card; the public-demo mode has its own text and card.
  `FOLIO_OG_TITLE`, `FOLIO_OG_DESCRIPTION` and `FOLIO_OG_IMAGE` (a path under
  the site or an absolute address) override any of the three. Share links keep
  showing the shared page's own title and excerpt.
- **`search` and `fetch` MCP tools for ChatGPT deep research and company
  knowledge.** ChatGPT only accepts two read-only tools of exactly these
  names. `search(query)` returns `{results: [{id, title, url}]}` and
  `fetch(id)` returns `{id, title, text, url, metadata}` (the page as
  Markdown; a data table as a Markdown table, a board as its labels and
  connections, a PDF or Office file as a note). They apply the same access
  rules as `search_pages` and `read_page`: a page you may not see is "page not
  found", the same answer as for one that does not exist. The server now has
  23 tools.
- **`integrations/`: ready-made setups for AI tools.** Config files and
  instructions for connecting Folio over MCP: a Claude Code plugin (with a
  `folio-wiki` skill and a marketplace file, so `claude plugin marketplace add
  evergreen-it-dev/folio` works), Cursor (`mcp.json` and a rule), VS Code,
  Codex, Open WebUI, two importable n8n workflows (a new GitHub issue becomes a
  table row; a weekly summary page), steps for ChatGPT and Claude (OAuth), and a
  description of an onboarding setup. Placeholders only, no tokens.
- **OAuth 2.1 for MCP: connect Folio from claude.ai, Claude Desktop and
  ChatGPT.** `/mcp` now answers an unauthenticated request with `401` and a
  `WWW-Authenticate` header pointing at the protected-resource metadata, and
  Folio is its own authorization server: discovery documents
  (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`),
  dynamic client registration and Client ID Metadata Documents, authorization
  code with PKCE (S256 only), a consent screen on top of the normal sign-in
  (read, or read and write), one-hour access tokens with rotating 30-day
  refresh tokens, audience binding to `/mcp` (RFC 8707) and revocation
  (`/oauth/revoke`, and "Connected apps" under "API tokens"). Tokens act with
  the rights of the person who approved them; a `read` connection cannot run
  write tools; everything is stored as hashes. Personal access tokens work
  unchanged. Adds migration 034 (five tables).
- **MCP tool annotations and server instructions.** All 21 tools now declare
  `title`, `readOnlyHint`, `destructiveHint`, `idempotentHint` and
  `openWorldHint` explicitly, so clients can skip confirmation for reads and
  ask for it on replacing or deleting tools. The server also sends a short
  `instructions` text on `initialize`.
- **Install kits and a ready-made image.** A workflow publishes the image
  (`ghcr.io/evergreen-it-dev/folio`, amd64 and arm64), and `deploy/` carries
  kits for a plain Linux server (`install.sh`), Coolify, Railway, Render,
  DigitalOcean, Dokploy, CapRover, Easypanel, Portainer and Fly.io, plus a
  smoke check for a fresh installation (`deploy/smoke.mjs`). See
  `docs/INSTALL.md`.
- **Public-demo mode (for running your own demo).** Off unless
  `FOLIO_DEMO_MODE=1`; an ordinary instance never serves any of it. When on,
  the sign-in screen offers one-click demo accounts and a thin banner shows in
  the app. For everyone in that mode the features that could be abused on a
  shared instance are refused with 403: API tokens, the assistant and AI keys,
  git and Confluence endpoints that connect to a host the caller chooses,
  creating spaces, share links, invitations, changing name or username,
  changing a space's visibility or publishing it, and setting shared AI keys;
  uploads are capped (`FOLIO_DEMO_MAX_UPLOAD_MB`, default 5), and a demo
  account cannot change passwords. See `.env.dev.example`.
  Demo accounts may be space administrators (to edit a space's `.agent`
  rules) without being able to break the demo for others: deleting or
  renaming a space, members and roles, git sync, page permissions, emptying
  the trash and removing the `.agent` folder itself answer 403. `/mcp` and the
  OAuth credential endpoints are rate limited per address and size capped
  (`FOLIO_DEMO_MCP_RPM`, `FOLIO_DEMO_MCP_WRITES_PER_HOUR`).
- **`TRUST_PROXY`.** Behind nginx, Traefik or Caddy every visitor used to
  share the proxy's address, so the sign-in rate limit was one bucket for
  everybody. `TRUST_PROXY=true` takes the client address from
  `X-Forwarded-For`, but only from a proxy on a loopback or private address
  and only the entry that proxy appended. Off by default; a bare hop count is
  refused.
- **Assistant feedback and analytics.** Every saved assistant answer can be
  rated 👍 or 👎, the panel asks "Did the assistant solve your question?" after
  every third answer, and the assistant records questions it could not answer
  or was unsure about. Instance administrators get an "Assistant analytics"
  page (`/admin/assistant`) with the conversations, ratings, survey results and
  a "Questions without an answer" list, filtered by space, user and date.
  Opening someone's conversation is recorded in the audit log. Adds migration
  032.
- **Assistant analytics for space administrators.** A person who administers a
  space now sees the "Assistant analytics" entry in the account menu, limited
  to their own spaces: only conversations that ran in those spaces, and inside
  them only the messages of those runs. Counts, first question and dates are
  computed over that visible part, a filter by someone else's space is
  refused, and the page says how many messages are hidden. Instance
  administrators still see everything; a personal access token is still
  refused.
- **"Who opened this conversation".** The page of a conversation in the
  assistant analytics lists who opened it and when (the latest 50, then "and N
  earlier openings"), read from the audit log. Adds migration 033, a partial
  index only.
- **Paste a link over selected text.** Select some words and paste a single
  address: the words become a link to it instead of being replaced. Works in
  the page text and inside table cells. A selection that is already a link or
  an address, a selection inside code, or a clipboard holding anything other
  than one address is replaced as before.
- **Search in the space switcher.** Long space lists scroll inside the menu,
  while the action for creating a new space stays visible.
- Markdown tables have three labelled width modes: narrow, medium and full
  viewport. In narrow and full-width mode the highlighted right edge can be
  dragged to set an exact width. A full-width table may grow past the viewport
  and scroll horizontally inside its own container.
- **A welcome wizard for a fresh installation.** Instead of an empty screen
  with one button, someone who has no space yet gets three steps: what to
  create first (a document, a whiteboard or a data table), what Folio can do,
  and what the assistant is. Then the first space is created with the chosen
  page in it, and a first document opens ready to type in. "Skip" goes
  straight to that result. The tour can be reopened from the account menu.
- **Duplicate** in the page menu of the sidebar. The copy appears next to
  the original together with all of its child pages, is named
  "Title (copy)" and opens at once. Works for documents, whiteboards, data
  tables, forms and file pages; "Copy to…" remains for a copy in another
  place or another space.

### Changed

- **The assistant links the pages behind an unanswered question.** The "what
  is missing" text of a question it could not answer now names the gap briefly
  and links the pages the assistant actually read for it, so an administrator
  can jump straight to the page that should have held the answer. Pages it did
  not open are never linked.
- **The space administrator's note shows space names.** The line saying which
  conversations a space administrator sees now lists the names of their
  spaces instead of their short addresses.
- In "Questions without an answer" the person's own question is now the main
  line, with the assistant's restatement below it as "Assistant's wording";
  older reports that were saved without a run show only the restatement. The
  space filter and the space columns of the assistant analytics show space
  names instead of slugs.
- Interface languages are picked up from the bundle files that exist, so
  adding a language means adding files, not editing code. English is the
  fallback when the browser asks for a language there is no bundle for.
- Texts the server writes into content — the name of the first view of a new
  table, the heading of the link list on an imported whiteboard — follow the
  language of the person who triggers them.
- The assistant's instructions are in English; it answers and writes pages in
  the language it is addressed in.
- Code comments, tests, test data and server error messages are in English.
- In the share menu the checkbox under an existing link is always labelled
  "Include child pages": the tick alone says whether it is on.
- Share links can be listed, created, changed and revoked only from the
  browser. A personal access token, whatever its scope, is refused: the link
  holds an access key. Agents still read a page through a link they already
  have.
- A share link "with child pages" leaves out every page that has its own
  access restrictions, and everything below such a page. The set is checked on
  every visit, so restricting a page later also takes it out of links that
  already exist. A restricted page shared by a link of its own is still shared
  together with its unrestricted children.
- Raw files (`/files/…`) follow page access. A page file is served under the
  rules of that page; any other file is served to a signed-in user unless
  every page that references it is hidden from them, and to a share guest
  only when a page of the share references it. A file no page references
  stays open to the members of the space.
- Uploaded attachments and repository files in an unusual format are
  downloaded instead of being opened in the browser; SVG still opens, but
  without scripts or network access. Common raster images and PDF open as
  before. In particular, a link from a page to a `.html`, `.txt`, `.md`,
  `.json` or `.csv` file, or to a video or audio file, now downloads it
  instead of opening it in the tab.
- URL paths that are not in canonical form (`//`, `/./`, backslashes, an
  encoded `..`) now answer 403.
- Running outside Docker needs Node.js 22 (the image already uses it).
- The assistant checks the `space` and `pageId` sent with a request. A space
  the user cannot read answers `404 space not found`, exactly as a space that
  does not exist; an unknown or inaccessible page answers `404 page not
  found`; a `pageId` without `space` is `400`. Earlier an unknown page id was
  silently ignored. An instance admin who is not a member of a space can no
  longer start an assistant run in it.

### Fixed

- **Repository lists from GitHub and GitLab are complete, and say why they
  fail.** The "create space" dialog follows the provider's pagination (up to
  1,000 repositories over 10 pages, never leaving the original host), and a
  provider failure (invalid token, rate limit, SAML single sign-on required,
  forbidden, unreachable) shows a specific message instead of an empty list.
  Creating a space from a repository without naming a branch asks the remote
  for its real default branch instead of assuming one.
- **A link to a page that sorts later is no longer stored as broken.** The
  first scan of a space classified each page's links while it walked, so a link
  to a page further down the alphabet was recorded as broken and never counted
  as a backlink. Links are now indexed after the whole walk, and a rescan
  re-indexes unchanged pages that held broken links.
- **Formatting keeps its blanks outside the markers.** Every inline formatting
  button leaves a selection made only of blanks alone and keeps leading and
  trailing blanks outside the markers. Pairs are read with the CommonMark
  flanking rules, so an asterisk after a space is not an italic, and pressing
  the button on a broken pair such as `*word *` moves the markers onto the text
  (`*word* `).
- **Headings show plain text in the outline, notes and page title.**
  Highlights, status tags, emphasis, links and escapes are resolved, so the
  outline, the notes panel and a page's title (the first `#` heading) no longer
  show raw markers such as `==text=={.green}`. Heading anchors are unchanged,
  so saved links keep working.
- **A new sticky note opens its text field after Escape.** On a whiteboard,
  after pressing Escape the next new sticky note used to open the previous
  note's text (or nothing). The new note is now the only selection and opens
  for typing.
- **The built-in assistant no longer gets the MCP tools `search` and `fetch`.**
  They exist only because ChatGPT deep research accepts tools with exactly
  those names, and they duplicate `search_pages` and `read_page` (same access
  checks), so the model saw both reading tools twice, and a bare `fetch` looks like a
  web fetch to a model that has no way to open a URL. The assistant now sees
  the other 21 MCP tools in Agent mode and the read-only ones in Ask mode. The
  external `/mcp` endpoint is unchanged and still offers all 23 tools. The
  `pageMeta` test no longer depends on the environment variables of the
  shell that runs it.
- **`docker-compose.yml` passes every documented setting to the app.**
  `TRUST_PROXY`, `FOLIO_DEMO_MODE` and the other `FOLIO_DEMO_*` settings,
  `FOLIO_DEFAULT_REPO_URL` and the assistant deadlines
  (`CURSOR_AGENT_TIMEOUT_MS`, `CURSOR_AGENT_TIMEOUT_MS_AGENT`,
  `CURSOR_AGENT_IDLE_TIMEOUT_MS`) were read from `.env` by nobody, so under
  Compose they silently did nothing. They now reach the container; left empty
  they keep their built-in defaults. `.env.example` and `docs/INSTALL.md`
  describe them.
- **Reading: a loose list keeps its number and its text on one line.** A list
  with blank lines between items wraps each item in a paragraph, and with the
  marker inside the item the number sat alone on the line above the text.
  Markers now hang in a gutter of their own at every level, which also gives
  wrapped lines a hanging indent. Checklists and lists inside table cells keep
  their layout.
- **Confluence import no longer overwrites the space's home page.** Importing
  into an existing space with the default target wrote the imported root page
  over the space's own `index.md`; the tree never lists that file (the space
  home has its own row), so the imported page vanished from the tree and the
  old home was gone. The same happened for a chosen folder that already had a
  page of its own. The root now takes `index.md` only where nothing would be
  replaced or hidden, and otherwise goes into its own folder; importing the
  same tree again updates that folder in place.
- **Formatting inside a table cell is no longer erased on the first
  keystroke.** Cells draw nested formatting (bold inside underline, highlight
  inside bold) instead of showing raw tags and markers, and typing into a
  formatted cell no longer drops its underline and highlight.
- **Someone else's selection no longer hides your text.** When a collaborator
  selected a range, everyone else saw the selected lines turn into a blank gap
  after a few seconds of the collaborator being idle. The text itself was
  intact in the editor, the shared document and on the server; only its
  drawing was hidden by the fade that dims idle collaborators. Folio now draws
  remote selections itself, as a coloured mark that never touches the text's
  visibility, and the fade dims only the colour and the caret. Mixed versions
  keep working, since the presence data is unchanged.
- **The reaction button on a whiteboard no longer follows the pointer.** The
  button used to pop up at whatever shape the pointer crossed, which got in the
  way of drawing and selecting. It now belongs to the selection: select exactly
  one shape in Edit mode and it appears at the lower right corner of the
  selection frame; it stays hidden while you drag, resize, rotate, type or draw,
  and the palette closes when the selection goes away. In View mode, and for
  people who may only view the board, the chips are still shown but cannot be
  clicked.
- **Typed text can no longer be lost between Live edit and Reading.** One
  error raised while the browser saved a local copy of the page used to switch
  the editor's connection to the shared document off for good: from then on
  the editor kept text on screen that the document never received, and it was
  gone when you moved to Reading or reloaded. The connection between the
  editor and the shared text now never switches itself off: after every change
  it checks that both sides agree and repairs any difference, and when the
  editor closes it hands over whatever only it had. The local copy is reopened
  if its storage connection breaks, and it is deleted only after the server has
  confirmed it holds your edits (checked against the server's own state, not
  the socket's "synced" flag). If the server does not take your edits the
  header shows "Not saved", and closing the tab with unconfirmed edits asks
  first. A page you may only view (page access) now opens read-only instead of
  an editor whose typing was silently dropped.
- **The server keeps what a live page holds when a file write fails.** A failed
  write of a page file is retried with growing pauses and the room's snapshot
  stays in the database; the next open continues from the newer snapshot instead
  of the older file. Page files are written atomically (a temporary file, then a
  rename), and the temporary files are excluded from Git commits and cleaned up
  if a crash leaves one behind. Carriage returns (Windows line ends) are
  normalized wherever text enters a live page, which also stops two clients from
  rewriting the same span and doubling it. When the server itself replaces all
  of a live page's text (a file changed outside while the page was closed, an
  API or MCP body write, "Take the version from Git"), the replaced text is
  first saved in a backup table that is pruned by age. Adds migration 035.
- **A single `-` under a paragraph stays a dash.** Typing `-` on the line right
  after a paragraph used to turn the whole paragraph into a heading in the
  editor, because Markdown treats a line of dashes under text as an
  underline-style heading. The editor no longer recognises that form while you
  type; `#` headings, lists, quotes, bold and rules work as before, and Reading
  mode still renders underline-style headings in existing or imported text.
- The "Ask" and "Agent" mode labels in the assistant panel and on the first-run
  screen are now translated into Ukrainian instead of staying in English.
- Asking the same unanswered question twice inside one assistant run no longer
  creates a second report; the text of the first one is kept (or completed, if
  it was empty). The limit of three reports per run is unchanged.
- The "what is missing" text of an unanswered question in the assistant
  analytics is now rendered as Markdown (links open in a new tab; raw HTML and
  `javascript:` links are dropped) instead of showing the markup as text.
- **The trash page scrolls.** A long list of deleted items no longer runs
  past the bottom of the window with no way to reach the rest.
- **The sidebar page tree now updates by itself when someone else changes it.**
  A page created, renamed, moved, deleted or restored by another user, an API or
  MCP client, the assistant, an import or a Git sync used to stay invisible in an
  already open sidebar until the page was reloaded. It now appears within about a
  second. Only people who can read the space are told, and only that something
  changed; the list itself is fetched through the usual access checks, so
  restricted pages stay hidden. During a long import the tree refreshes at a
  relaxed pace instead of after every page.
- The personal "Undo" history of a deleted space no longer shows up in a new space
  created with the same name.
- Choosing "New space" in the Confluence import dialog now starts with an empty
  name field instead of the address of the current space.
- Text typed on the line right under a table no longer joins the table. The
  first character there — a letter or an emoji — used to become one more table
  row and turn the grid back into raw Markdown; a blank line now stays between
  the table and the new text.
- Emoji from the system emoji panel, dead keys and phone keyboards (anything
  typed through an input method) no longer break tables: in an empty cell the
  text was entered twice, and on the line under a table it turned the grid
  into raw Markdown. Enter, Tab, Escape and the arrow keys pressed while an
  input method is composing stay with it instead of moving between cells.
- A whiteboard box no longer looks empty in the picture of a board. When a
  board was created or updated by the assistant, or imported, the label of a
  box could be drawn underneath the box in the preview used by a document that
  embeds the board, by the version history and by the `.excalidraw.svg` file
  in Git, while the canvas itself was fine. The label is now always drawn
  directly above its box, and the stacking order the board was built in is
  kept once the board has been opened and saved. A board that already has the
  problem is corrected by its next save; the server does not rewrite a board's
  file just because the board was opened.
- The AI assistant starts again in the Docker image. After the Cursor SDK
  update, its native parts (built for glibc) could not be loaded by the
  Alpine-based image, so the first question failed with "Error loading shared
  library" on both x86-64 and ARM (Apple Silicon). The image now carries the
  compatibility layer they need, and the build checks that these parts load,
  so an image in which the assistant cannot start fails the build instead of
  failing for the first user.
- Opening an invitation while already signed in now offers a primary
  **Continue** action that accepts the invitation with the current account.
  Signing out remains available as a secondary action.
- A space typed at the edge of formatted text no longer breaks the
  formatting. With the caret right before a bold, italic, struck-through,
  highlighted or underlined phrase, or before a link, the space now goes in
  front of the hidden marker instead of after it, where it used to turn
  `**bold**` into plain text with the asterisks showing.
- The MCP server now reports the product version when a client connects,
  instead of a fixed `1.0.0`. The MCP documentation now matches the code: the
  `create_page` tool takes the text of a new document (REST creation does
  not), and the data table tools are split into three that read and five that
  need the `write` scope.
- A change pushed to Git (for example from an IDE) now reaches a page that is
  open in the editor right after the sync. Before, the open page did not know
  about it: the next keystroke or closing the tab wrote the old version over
  the file, and the change was silently lost. This holds for documents, data
  tables and whiteboards. Text typed a moment before the sync is merged with
  the change from Git instead of being dropped.
- When the same passage was changed in Folio and in Git, the conflict markers
  now show up in the document text and the page stays in the conflict state
  until it is resolved. A data table or whiteboard with a conflict is not
  overwritten until "Take the version from Git" is chosen.
- "Take the version from Git" on a whiteboard now really restores the
  version from Git: the open canvas switches to it, and closing the tab no
  longer writes the discarded version back to the repository.
- Two small fixes in the MCP server found while an agent used it. A document
  made with `create_page` from text that does not start with a heading now
  keeps the title you asked for (it used to be named after the file, for
  example "release-notes"): the heading is added above the text, and a
  leading heading you write yourself is kept and becomes the title. And
  `folio_table_insert` now stores an unticked checkbox as `false` in a column
  you did not fill, as adding a row by hand does, instead of `null`.

### Security

- The request log no longer records the query string of the Google and GitHub
  sign-in callbacks (it carries a one-time code), nor the guest token of a
  public-site Ask Folio AI conversation.
- **The assistant no longer has file or shell tools.** The Cursor agent runs
  without an operating-system sandbox, and its built-in read, search and shell
  tools were not confined to the conversation workspace, so they could open
  the Git repositories of spaces the person cannot read. A run now offers the
  model only Folio's own tools (the MCP tool set, the built-in tool that
  records unanswered questions, and `read_skill`, which returns the shipped
  working instructions by name); access control is therefore the one the
  tools apply to the signed-in person, not the file system's.
- Asking for a space or a page the caller has no role in at all now gets the
  same "space not found" / "page not found" as for one that does not exist,
  in the assistant and over MCP, so private space slugs and page ids cannot
  be probed. A caller with too low a role (a viewer asking to write) is still
  told so.
- Page search over MCP and in the assistant returns nothing for a disabled
  user, as every other read already did.
- Dependency updates close four high-severity advisories. `puppeteer-core` is
  now 25.x (used only to render PDFs with the system Chromium); its browser
  downloader no longer pulls in `extract-zip` (symlink path traversal, no fixed
  version) or `basic-ftp`. The `nanoid` copy bundled through the Mermaid import
  of whiteboards is raised to 5.1.11 or later. `npm audit` reports no known
  vulnerabilities. Running outside Docker now needs Node.js 22.12 or newer.
- A second round of dependency updates closes the seven advisories that were
  still open. `@modelcontextprotocol/sdk` is 1.31 or later (the OAuth client now
  binds stored credentials to the authorization server that issued them; Folio
  itself only uses the SDK's server side and in-process client, so nothing
  changes for it). `@fastify/busboy`, behind multipart uploads, is 3.2.2 (CRLF
  injection through the filename in `Content-Disposition`), `source-map-js` is
  1.2.2, and the Express copy of `proxy-addr` that the SDK brings in is 2.0.8.
  The development-only `shell-quote` (via `concurrently`) is raised with an
  override, and so is `katex` (via Mermaid, 0.18.2 or later). `sprintf-js` has
  no fixed version; it was only reachable through the command-line tool of
  `js-yaml` 3 (inside `gray-matter`), which Folio never runs, so an override now
  gives that tool a dependency-free `argparse` and the package is gone from the
  lock file. `npm audit --omit=dev` reports no known vulnerabilities. A reminder
  for operators: `TRUST_PROXY` takes address lists as written, so write IPv4
  proxies in plain form (`10.0.0.0/8`), not as a short IPv4-mapped IPv6 prefix.
- "Copy to…" and "Duplicate" no longer carry over what the person copying
  cannot open. Before, an editor (or a viewer who could edit another space)
  could copy a page together with its children and read, in the copy, a child
  hidden from them by page access, with its files; copying the root page of a
  space into another space also took the `.agent` folder along. Now a page
  hidden from the person copying is left out together with everything below it
  and the files only such pages use, the `.agent` folder is not copied unless
  the person administers the space, and dot files and folders are never
  copied. The copy of a page that has its own access rules is private to the
  person who made it; sharing it again is a deliberate step.
- A page restricted by page access that was deleted and then restored from the
  trash used to come back open to everyone in the space, and so did restricted
  pages inside a restored folder or a restored space. The trash now keeps who
  could open each restricted page and puts that back together with the page, in
  the same step that makes it visible, narrowed to people who are still members
  of the space. An administrator who was never let into a restricted page no
  longer sees its title or path in the trash. Items that were already in the
  trash before the fix carry no record of their access and are restored as
  before.
- Raw files of a space can no longer be read around page access, and a share
  link to one page no longer opens other files of its space (other pages'
  Markdown and tables, repository internals). Hidden paths (anything starting
  with a dot, such as `.git`), metadata files and symbolic links are never
  served.
- A share link "with child pages" no longer publishes pages that the person
  who made the link cannot read themselves.
- Share-link management is closed to API tokens, so a read-only token can no
  longer obtain the address of an edit link.
- Uploaded attachments are served by their detected content type rather than
  the type the uploader claimed. Verified raster images and PDF are shown
  inline, SVG inline under a policy that blocks scripts and network access,
  other known file types as downloads, anything else as an opaque download;
  every response carries `X-Content-Type-Options: nosniff`. Responses a
  browser has already cached keep their earlier headers until the cache
  expires.
- Files served straight from a space's git repository (`/files/…`) get the
  same safe headers as uploaded attachments: the type comes from the content,
  SVG opens under a policy that blocks scripts and network access, and HTML,
  XML, scripts and unknown types are downloads. Anyone who could commit a file
  to a space used to be able to run a script in a visitor's session this way.
- The assistant no longer loads the `.agent` rules of a space the user cannot
  read. Rules restricted by page access are skipped for people they are hidden
  from. Rules of a space remain part of every member's run, as documented.
  Turns an earlier conversation already contains are not rewritten.
- PDF and DOCX export no longer lets page content or an SVG make the server's
  rendering browser request external or internal addresses. The page is
  rendered with scripts off, every request except inline data blocked, a
  content policy inside the document and a dead network proxy. Remote images
  in a PDF remain possible only where the operator explicitly allows them;
  that setting never applies to SVG rendering for DOCX.
- Updated dependencies with known advisories: Fastify, the Cursor SDK (which
  also drops an old `undici`), `undici`, `fast-uri`, `hono`, `qs`,
  `ip-address`, `brace-expansion` and `dompurify`.
- Upgraded `@fastify/static` to 10.x, which closes a route-guard bypass through
  encoded separators, a path traversal and a bypass through non-canonical URL
  paths.

## [0.1.0] - 2026-09-29

The first public release.

### Included

- Documents in Markdown with three editor modes, callouts, page links,
  mentions, image attachments, light and dark themes.
- Visual editor for Mermaid diagrams: build on a canvas, nine templates.
- Excalidraw whiteboards stored as editable SVG files.
- Data tables with typed columns, saved views, filters and sorting.
- Forms that write answers into a data table, optionally without an account.
- Real-time collaborative editing of documents, tables and whiteboards.
- Git in both directions: empty spaces, cloning a repository, connecting one
  later, conflict list, page history, "take the version from Git" with a
  backup branch.
- Access management: roles per space, private and open spaces, the access
  matrix, page-level access, audit log, invitations, access requests, public
  share links, optional sign-in with Google.
- Preview of PDF, Word, Excel and PowerPoint files as pages.
- MCP endpoint with 21 tools and personal access tokens.
- AI assistant with Ask and Agent modes, customized per space through the
  `.agent` folder. Bring your own subscription: Cursor today.
- Offline mode: write, edit and create pages and whiteboards without a
  connection.
- Import from Confluence, including whiteboards.
- Export to Markdown, PDF, DOCX and YAML, and a zip of a whole space.
- Full-text search, backlinks, trash with restore, notifications.
- Interface in English and Ukrainian.
- One-command installation with Docker Compose, with optional automatic HTTPS.
