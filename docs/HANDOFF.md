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

## Public CI and the R5 ratchet (2026-11-29)

`.github/workflows/ci.yml` runs on a self-hosted runner: `npm ci`, typecheck, lint, `npm run check:theme-r5`,
`node scripts/test-gate/vitest-gate.mjs web/ shared/` and build. The image workflow publishes `ghcr.io/joshka0/sotai`.

- `e2e/theme/r5.ts` holds the R5 scanner (the theme gate's `scan.ts` calls it). `scripts/check-theme-r5.ts` runs
  its positive controls and compares the findings with `e2e/theme/r5-baseline.json` by file and value. A new raw
  colour fails; a fixed one fails until `npm run check:theme-r5 -- --update` shrinks the baseline. `--update`
  cannot add an entry. The strict gate (`npm run gate:theme -- --regressions --only=R5`) still fails on all of them.
- Open: the 56 baselined entries at `dbcb71ee`: board palettes, presence and sticky-note colours that belong in the
  fixed content palette, white export backgrounds, the sandboxed OpenUI answer frame's own colours
  (`web/src/app/ui/openui/frameStyles.ts`), two `text-white` in the header, a text-input shadow, and colours in
  acceptance steps and board harnesses. Each needs either a token or an entry in the contract's content palette.
- Open: `switcher-search.scene.test.ts` SW-25 expects a "Take the tour" switcher action that the guided tours
  removed; it is in `scripts/test-gate/vitest-baseline.txt`.

## Old markers stay in stored text (2026-11-18)

The owner decided not to rewrite stored data. Seven reviews of the start-up rewrite kept finding new faults, including
a lost save and room snapshots that restored old markers.

- `server/index.ts` no longer calls `migrateStoredMarkers`. The module and its tests remain only because formal checks
  name them. Remove them when those checks are rebound.
- Readers accept old table, form, board and table-attribute markers. A save that rebuilds a table, form or board
  file emits the new ones and does not carry the old kind key across. A property save keeps the old key, and a property
  of that name is refused there. The same key beside `sotai:` is an ordinary property. Old selectors in `site.css` and `export.css` are rewritten
  when served, and the stored sheet stays as it is.
- `rehypeLegacyMarkerClasses` adds the current class beside each old class in the reading and print pipelines.
- Rollback: a release from before the rename cannot read a table, form or board that this build rebuilt. Take a backup
  before the deploy.
- The contract is `docs/design/sotai-rename-FAILURE-LIST.md`, LR1 to LR15.

## Guided tours (2026-11-17)

ADR 0050. One guided tour for people and agents, run by the root for every signed-in person.

- `web/src/app/fk/agentSurface/tours.pure.ts` checks a plan across screens: each step on its own screen's policy and
  dry-run model, in order. A step moves only on the person's own message on its screen.
- `web/src/app/fk/root/tourHost.ts` holds the tour of the session, starts and ends it, and announces its steps.
- `web/src/app/fk/root/tourCatalogue.pure.ts` drafts the six built-in tours from the sidebar's read view. The Tours
  page is `/s/<space>/tours` (`toursView.ts`). A space home offers the welcome tour once (hint `welcome-tour`,
  migration 083).
- The ring is the `sotai-tour-spotlight` element (`spotlight.ts`): it follows its control every frame and dims the
  page around it. All motion takes its timing from `web/src/theme/motion.css`; reduced motion sets it to 0.
- `e2e/welcome-tour/record.mjs` records the welcome tour on the built app from fresh accounts, with and without
  reduced motion. The Vite dev server reloads pages while it optimizes dependencies, so record the built app.
- Open: "Work offline" runs only while the person is offline or changes wait, because the connection status shows
  only then.

## Entra delegated admission (2026-11-16)

Identity resolution verifies Entra delegated signatures before queue entry.
The resolved identity retains its grant and verified local key in private weak
maps. Admission requires the same raw token and identity, then repeats jose's
signature and claim checks with that local key and the current configuration.
The account lookup uses the active write client. Kernel revocation stays in
`stillActive`. Discovery and JWKS never run in this recheck; discovery has a
five-second timeout that includes its response body.

The issue #17 reproduction is `e2e/jwks-lock/repro.ts`; its independent
acceptance contract is `docs/design/entra-delegated-admission-FAILURE-LIST.md`.
Quail's five `server/auth/entraDelegatedAdmission.*.test.ts` files cover J01-J17.
Their three fixtures live under `e2e/jwks-lock/`; test lock probes stay outside
the frozen production advisory inventory.
The parent owns source rebinding for expected-principal writes and MCP transfer.

## Session teardown verification (2026-11-16)

The author packet is `tla/session-teardown/review-model-b3160856.md`.
The retained TLA extension covers board work, selected recovery discard and
ordered closure joins. Reported board conflicts account for accepted gesture
work. Each failure permits two discard attempts, with fresh join observations
after a rejected barrier. The full gate also plants a page-agent response bug
against the existing regression. It requires exactly eight stale-response
assertion failures after all 16 positive cases pass.
The second cross-family review is CLEAN. The operator approved the source freeze.
The marker names merged head `a41e2c6ba3`; 88 required anchors include both board
conflict reports and the busy latch that permits another discard after rejection.
The fresh full gate, native source mutant, lint and typecheck all pass with exit 0.
Source sync is not product acceptance.

## Page-agent response leases (2026-11-16)

Ordinary agent calls and write-only secret fills check their captured session
generation and screen lifetime after settlement. A retired call returns an
unavailable refusal before it projects a view. Current calls return the settled
view. The regression covers session replacement, screen re-entry and withdrawal
through the combined page API and WebMCP. Run
`npm test -- web/src/app/fk/agentSurface/pageAgent.regression.test.ts`.
The await audit is `docs/foldkit/page-agent-response-failures.md`.

## Stage-choice lifetime guards (2026-11-16)

Sidebar and settings Keep/Revert messages pass through their screen's existing
lease gate before they change an agent host. Revert retains that admitted lease
when it restores form values. The root regression covers session replacement,
route re-entry, a stale sidebar generation alone, and current choices.
Run `npm test -- web/src/app/fk/root/stageChoice.regression.test.ts`.
Agent panel controls capture their rendered generation. Keyboard undo captures
the generation at keydown. Host actions reject a retired generation before
undo, redo or tour cancellation. The shipped-root runtime regression is
`web/src/app/fk/root/agentControls.regression.runtime.test.ts`.
The teardown author owns the separate TLA+ source rebind.

## Entra delegated MCP uploads (2026-11-16)

Migration `081_entra_delegated_upload.sql` adds `entraDelegated` to the upload
session credential CHECK. PAT and OAuth kinds remain accepted. The identity
resolver and transfer caller already retain this kind under ADR 0029.
`server/assetTransfer/credential.test.ts` verifies a signed Entra fixture token
through the real resolver and `beginUpload`, then reads the stored binding.

## Email-proof write fence (2026-11-16)

Email-proof refresh, tenant binding and pinned provenance use the ADR 0014
enabled-user fence. A disabled owner receives no new generation, tenant or
proof. The authorization queue precedes the user fence and account lock.
`establishSyncTenants` leaves account locking to that writer.

The database regression and native fence-removal check live under
`tla/user-removal-fence/`. The email-proof TLA projection supplements the
unchanged original model. `review-email-proofs.md` records commands and
limits. The parent owns the final source rebind after second formal review.

## Anti-slop lint gate (2026-11-15)

`npm run lint` checks the whole repository with the vendored anti-slop
Oxlint rules, including the Effect group. The gate compares counts for each
file and rule with `oxlint-baseline.json`. New findings fail. After you fix
findings, run `node tools/oxlint/baseline.mjs --update` to record the lower
counts. Existing findings are recorded without product changes. CI runs
the lint gate beside the type check.

## Space list scaling (2026-11-15)

`GET /api/spaces` uses `authorization/pageCounts.ts` to count all member
spaces with one page lookup and one grouped query. It keeps the ID-based
`readablePageIds` rule, including `.agent` administration and credential
scope. Guest responses keep their existing metadata shape. No count survives
the request. The kernel and its proofs are unchanged.

The regression counts kernel calls on three spaces. The differential in
`e2e/space-list-scaling/` compares with the unchanged per-space function for
users, tokens, links, revocation and index-key drift. The same directory
holds the reproducible HTTP timing and CPU-profile harness. No visibility
policy change is part of this fix.


## Artifact test runners (2026-11-15)

Vitest excludes `e2e/artifact-page/`, whose Playwright cases run through
`npm run gate:artifact-page`. The gate's runbook uses Compose service YAML
for its retained database identities and `fetch()` for the browser API.
The Sotai codemod and its K8 assertion stay unchanged.


## HTML artifacts (2026-11-14)

ADR 0045's dated addendum records the approved same-instance first version.
`GET /a/:id` uses the normal signed-in identity and page viewer check. Its
header CSP creates an opaque origin and blocks network requests. All route
responses keep the security headers and omit `Set-Cookie`. The shared DOM
viewer in `web/src/app/ui/artifactFrame.ts` adds the iframe sandbox, an outside
label, last editor, Stop and confirmed links. It returns no data to scripts.

Migration 078 adds the `artifact` binary page kind, the disabled-by-default
instance setting, version authors and the private `html_artifact_blobs` table.
Deferred database triggers delete blobs after their last content/version
reference goes. Public assets cannot look them up. An administrator enables execution at
`PUT /api/admin/html-artifacts` with a cookie session. Existing file upload,
replace, version restore and trash paths keep private Postgres blob references. Metadata,
search, MCP and exports never render its body. Imports do not create the kind.
The interface note is `docs/adr/0045-html-artifacts-interface.md`.

Trash restore now moves every page kind's old versions to the new page id in
the same transaction. Migration 079 reports existing orphan versions before
removal and requires operator approval of a nonzero count and fingerprint.
It adds an owning foreign key so versions cannot outlive their content row.
See the interface note for the exact migration approval command. No live
orphan cleanup ran during this work.

The blob lifecycle has a frozen Quint packet in `quint/artifact-gc/`.
Its model separates upsert, reference changes, collector locks and commit.
The PostgreSQL replay calls real storage functions and installed triggers.
Native plants challenge history checks, writer and collector locking, and restored history.
Writers retain FK KEY SHARE locks until commit. The model checks restore/rewrite row contention in a separate scenario.
The writer replay requires GC to wait on the upsert before reference insertion.
Tag `artifact-gc-frozen-1` freezes model `22a9da622` and proof packet `5916889dae`.
The integration keeps all 11 bound source hashes unchanged. This is a source check, not a proof rerun.
See `quint/artifact-gc/README.md` for bounds and `RUN.md` for the disposable-database command.

Branch `artifact-integration` combines main `47f4200b7`, implementation `87291ffc4`,
browser gate `44e95c9e2` and the frozen proof tag. The merges completed without conflicts.
The tsrs typecheck, web build and 35 focused history, download, replacement and trash tests pass.
The tests use a fresh disposable database; no live orphan cleanup ran.
The gate author records 26 passing cases and 24 detected plants on `87291ffc4`.
Browser acceptance on this integration waits for CPU GO. The React port remains pending.
A separate registrable domain remains required before public launch; the
same-site implementation cannot promise AF12 CPU or memory isolation.
New labels have English values in every interface bundle until translated.

## Sotai rename validation (2026-11-14)

Task `sotai-main` stays on `lfs/sotai-main`. GitLab main `5cb6e62b4`
is merged at `fba727dc6`; the rename source is `3ce29816`. The merge
conflicts were in this document and the changelog. Both branches' content
was retained. No MR is authorized by the current instruction.

The codemod has named path/token allowances, `--audit` and
`--audit-details`. It prefixes external MCP tools, including sharing,
tasks, attachment transfer and compact search/fetch. Old names have no
aliases. Current gate callers use the new names. Npm gate names, REST
paths and case IDs stay unchanged. Seven affected ADRs retain their old
text and add a dated tool-name note. Generic browser fetch/search prose
gets no tool-name note. Saved test receipts retain their recorded bytes.
The chart retains `eq .component "folio"` for the live Deployment selector.

The latest main adds the OpenUI frame. Its virtual module, bundle name,
plugin, tests and browser gate selectors now use Sotai. Producers and
consumers use `virtual:sotai-openui-frame`. Migration 077 remains free
on the fetched main. No previously shipped SQL migration changed.

The marker rewrite described here no longer runs at start; see "Old markers
stay in stored text". It changed HTML class tokens and data attribute names,
and kept other attribute values, Markdown prose and code examples. Deleted text pages remain
in `page_content`; `trash_files` holds asset references. Historical
assistant tool names remain data, not executable tool calls.

Both local and session settings move before app startup. A failed key
write keeps its source and does not block other keys. IndexedDB keeps
`folio-offline`, owner-stamped `folio-y2:` and unowned `folio-y-*` names.
Owner checks stay active; unowned data does not load automatically.
Independent tests replaced the old unowned K7 fixture and removed only
the retired `FOLIO_ACCESS_CONTACT` case. Live demo/secret checks remain.

In the Linux dev workspace on Node 24.22.2, all 114 rename tests pass in 13 files,
including the PostgreSQL migration, notify, reader, appearance and
old-client tests. The new-main prompt/print targets pass 63 tests. Node,
state-machine and sharing `tsrs` checks pass. The web typecheck could not
run there: a licensed UI package (since removed) was not installed. Seven Python codemod checks pass.
The second apply makes no change; the grouped audit has zero unexplained hits.

The full baseline gate exited 1: three old search/fetch caller fixtures
and one TablePageView hoisted-mock failure. Commit `67656d861` fixes the
callers by extending the codemod's MCP contexts. No runtime code or test
assertion changed. Its focused baseline rerun passes 78 tests with one
known baseline failure and no new failures. The wrapped TablePageView
cause is a missing import from that licensed package; the gate and baseline
were not weakened. No complete green full baseline is claimed after the
caller-only fixes.

The renamed instructions exceeded the existing 2,048-character limit.
The wording now uses 1,910 characters and the same tool
names. The existing initialize test passes. `gate:share-node` exits 0
with 101 passing cases and 2 existing TODOs.

The report is `docs/design/sotai-rename-report.md`. Test containers
are removed.

Mac validation on 2026-11-15 includes the replacement Open Graph cards and
their theme-based renderer. The theme fixture captures its signup user
and declares that principal on HTTP writes and its presence socket.
The principal admission checks remain active.

The licensed `npm run typecheck` (`tsrs`) and web build pass. The real-app
`gate:theme -- --only T2,T3,T5` passes all 60 cases. Its small T3 run
passes all eight cases first. The gate removes its private services and
build output after the run.

The full suite at `797e1fc95`, with `--maxWorkers 2`, has 9,469 passed,
33 failed and four skipped tests. Every failure also fails on the checked
pre-rename base. Issue #12 lists the exact cases and base evidence. That
run's baseline adds the previously omitted CLI argument-refusal timeout
and reports zero new failures. All seven earlier full-run-only failures
pass unchanged in this run. Machine load remains variable, so their
original per-case causes are not proved.

The follow-up at `5291cf7fe` fixes the CLI timeout at its cause. Invalid
arguments previously loaded the backfill write graph, including jsdom,
before parsing. Writer imports now load inside the async backfill function;
pool cleanup imports follow successful argument and environment validation.
Signatures, parsing and the `finally` call to `closePool` stay unchanged.
The refusal case and all 41 existing backfill/template cases pass. The CLI
baseline entry is removed; the comparator stays unchanged. Issue #12 keeps
the other 32 verified base failures open. The independent full-suite check
of this follow-up is recorded separately.

Temporary Git fixtures now ignore global and system Git configuration.
The React C7 trace showed an inherited pre-commit hook taking more than
its five-second case limit. C7 passes after fixture-local isolation; host
hooks stay unchanged. The audit covers both Python rename fixtures and
the content-store legacy Git fixture. All seven Python cases pass. Main
follow-up typecheck, build and the eight-case T3 theme smoke also pass.
No timeout, retry, skip or assertion change is included.

React's matching fixes pass the licensed final full-suite baseline gate:
8,051 passed, 28 known failures, four skipped and zero new failures. C7,
CLI refusal and K8 pass. All 28 failures are listed in issue #12. The
import-time theme assertion also predates the rename; issue #9 and the
unchanged React base initializer establish that limit.

The extra content-store I3 check stops at a setup 401 when an archived-server
cookie is used after swapping to the current server. Issue #13 tracks the
session fixture; no authentication change is included.

The independent main follow-up full run finds one new SS-34 failure. Its
settings test waits for an enabled switch, a condition already true before
the pending render. Both the follow-up and base pass five quiet file runs.
Holding animation frames reproduces the early assertion on both refs;
releasing the same queued frames restores the correct checked value.
SS-34 now checks enabled and checked together in its existing wait. All
assertions and the deadline stay unchanged. A planted optimistic update
without rollback still fails the checked-value assertion. The ten-file
settings runtime audit finds no other already-satisfied wait of this kind.
No product code or known-failure baseline changes.

The next full run passes SS-34 but finds PG timing failures. Storage's
unfinished setup continues after its hook times out. A later setup creates
a new schema but migrates through the earlier cached app pool. The saved
evidence has one partial schema and seven empty schemas. A controlled
re-entry before migration 057 reproduces the duplicate `page_ocr.attempts`
column on the earlier schema. Each setup now owns a migration pool with
an explicit schema search path and closes it in `finally`. The app pool
and all deadlines stay unchanged. The re-entry witness passes; restoring
the cached binding makes it fail again.

All three affected PG files pass three quiet runs each before this fixture
fix. The fixed helper also passes 101 existing checks across those files,
the migration replay and preferences. The helper-family audit finds no
other schema allocator that migrates a cached app pool. The eight saved
leftover schemas are removed. These checks do not prove the initial
full-run latency cause; machine load and connection delays remain separate
from the measured schema-binding bug. The next full gate uses a quiet
service turn.

The parser has executable tests but no formal proof. No live migration or
deployment has run.

## Print document sanitizing

AF21. `buildPrintDocument` (`server/export/print.ts`) renders the markdown,
inlines the space's images and board SVGs, then runs the whole body through
`sanitizePrintHtml` (`server/export/printSanitize.ts`): rehype-raw parses it,
hast-util-sanitize applies an allowlist (the GitHub default plus the export's
extra HTML tags, an SVG drawing set, and presentational attributes), and a
second pass keeps `data:` only as an image (`<img src>`, SVG `<image href>`).
Links keep http, https, mailto, fragment and relative hrefs; forms, buttons,
frames, objects, `<base>`, `<meta>`, MathML and SVG animation do not survive.
Ids are not prefixed (no script runs, and SVG markers and footnotes point at
them). Both print routes send `printContentSecurityPolicy` (no script, images
and fonts from `data:` only, remote images too when
`EXPORT_ALLOW_REMOTE_ASSETS=1`) and `nosniff`; the PDF path keeps its own
locked page policy and JavaScript off. Chromium runs a `javascript:` form
action despite `form-action 'none'`, so the sanitizer is required, not the
CSP alone. The regex `stripExecutable` is gone. The independent AF21 gate
(failure list PR1-PR6) owns acceptance.
Access-history/Only-me browser contrast checks now wait for finite dialog/ancestor animations before axe;
see [the animation verification](../e2e/access-history-only-me/ANIMATION-CHECK.md). The Mac O11 fade-in
measurement was a test timing fault; the H19 Add people overflow assertion remains unchanged.

## Rule 140 in the share-node and HTTP authorization gates

INTENT rule 140 (`spec-frozen-10`, `kernel-proven-8`, revision 16) audits every Restrict, Unrestrict, Grant and
Revoke by a person on a folder or page. Two older gates expected the answer of before it; an independent author
brought them in line, with no product change:

- `gate:share-node` A35 now requires exactly one Person entry for a non-administrator's grant (it required none),
  keeps every token check, and checks that a viewer, an editor, an outsider and a manager of the page alone read no
  Person entry. Planted server mutants (entry missing, entry duplicated, audit shown to a viewer) each turn A35 red.
- `gate:authz-http` compares each space audit entry without its `time` with the kernel's, in kernel order, and checks
  apart that every entry has an ISO time and that `people`, when present, names only people the entries name.
  CONTRACT.md, README and FAILURE-LIST (items 34 to 37) name `kernel-proven-8`, revision 16. Self-check mutants
  `person-change-unaudited`, `audit-every-reader` and `audit-person-duplicate` are caught. The stub now calls the
  `kernel/<module>:<def>` names that Bend 2.0.39 emits; before that every self-check mode failed in setup.

Fixed since (owner decision 2026-11-13: the audit follows the kernel's order, not recorded time): seed 20261020,
sequence 3 step 16 failed because the audit route sorted kernel entries by recorded time. A CreateSpace and a later
admin batch Revoke share kernel tick 25; the gate sets the clock back between them, so the Revoke got the earlier
time and was listed out of kernel order. `mergeByTime` (`server/authorization/auditTimes.ts`) now keeps kernel
entries in kernel order and merges recorded administrator reads in by time: a read goes before the next kernel
entry whose time is not later than its own. Each entry still carries its recorded `time`, so with a clock step back
two neighbouring times can disagree with the order shown.

Left red on purpose:

- `gate:authz-http --self-check`, mode `mutant:batch-partial`: the shared case generator makes no refused batch
  with an allowed change at the default seed, so the fault never shows. Coverage gap in `e2e/authz/generate.ts`.
- `gate:authz-http`, seed 20261020, sequence 3 step 16: the audit route sorts kernel entries by recorded time
  (`byTime`, `server/authorization/auditTimes.ts`). A CreateSpace and a later admin batch Revoke share kernel tick
  25; the gate sets the clock back to the start of the tick between them, so the Revoke gets the earlier time and the
  answer lists CreateSpace first, out of kernel order. Any backward step of the server clock between two events of
  one space does the same. Owner decision: keep kernel order among kernel entries, or accept the reorder.
  Since the generator inserts partly refused batches (below), the read back after them shows the same reorder six
  more times: 7 of 3744 cases, all `audit` with the kernel's entries in another order (sequence 0 step 29,
  sequence 3 steps 16, 17, 20, 24 and 25, sequence 7 step 28). The server fix of the audit order repairs all seven.

## Partly refused batches in the shared case generator

The `batch-partial` self-check mutant of `gate:authz-http` (a server that applies the allowed changes of a refused
batch, rule 110) was not caught: at seed 20261020 every refused batch was refused whole, because the generator's
"valid" batch target falls back to id 1 when no space is live. HTTP failure list item 38 names the gap. On about one
step in five that has a live space and an active admin, `e2e/authz/generate.ts` now inserts one batch of that admin
with one to three changes that are allowed alone and one or two planted refusals; a draw is kept only when the oracle
refuses exactly those and accepts the rest alone. It draws from its own random stream and changes nothing, so every
earlier case is unchanged and the new ones are inserted: `gate:authz` 10742 to 10840 cases, `gate:authz-http` 3622 to
3744 (24 batches and their read back). Self-check: `batch-partial` 74/3744 mismatches, every other mode as before.
On the server every inserted batch agrees with the kernel.

## Linked Microsoft accounts in the Entra sync

A Microsoft link (`/link-social`) binds an Entra object id to a password
account that is not a kernel `SyncedUser`. The sync treats it as a local
account (ADR 0028): `known.ts` reads the bound non-synced oids into
`Known.linked` in the planner's transaction; `plan.ts` plans no join for them,
keeps them out of `setMembers` and reports each once as
`{kind: 'convert', target: oid, reason: 'linked_local_account'}`. In
`apply.ts`, `resolve` leaves out a member bound to a non-synced account, and a
join that finds its oid bound to one changes nothing; both return the oid as
`linked`, which `run.ts` reports with the same reason. That covers a link made
between the plan and the apply. The SCIM path has no such stall: its members
are SCIM ids from `syncedUsers()`, and a bad id fails only that request. The
TLA+ model (`tla/entra-sync`) models linked accounts as excluded, per ADR 0028.
It tracks synced-user status separately from Microsoft bindings and excludes
linked locals during planning and member resolution. Links skip the first-sign-in
membership step (ADR 0043).
## Interactive Ask AI answers

ADR 0048, gate `npm run gate:assistant-openui` (failure list G01-G17 in
`e2e/assistant-openui/`, written by an independent author). An answer may hold
```` ```openui ```` blocks of OpenUI Lang (`@openuidev/lang-core`, pinned
1.1.0). `shared/assistantAnswerSegments.ts` splits an answer;
`shared/assistantOpenui.ts` holds the catalogue (Answer, Heading, Text, Table,
BarChart, Choice, PageLink), limits and bridge schemas. The server adds the
prompt section (`server/assistant/openuiPrompt.ts`) only with
`ASSISTANT_INTERACTIVE_ANSWERS` on and never for a public-site run.
`web/src/app/ui/openui/answerFrame.ts` is the only code that frames a program:
a `srcdoc` frame with `sandbox="allow-scripts"` and a meta CSP, whose one
script is our renderer (`frame/renderer.ts`), bundled by
`web/vite-plugins/openuiFrame.ts` into the virtual module
`virtual:sotai-openui-frame` and loaded lazily. The bridge has `ready`,
`resize`, `openLink` and `failed`; no method returns data. React draws the
label, Stop and the link confirmation (`AssistantAnswerUi.tsx`); only the
signed-in panel and the admin conversation view pass `interactive`. When the
ADR 0045 artifact origin ships, the frame moves onto its shim. Open: the
model's accuracy at writing programs is not measured yet.

## Independent Access history and Only me acceptance

The independent tests cover the H01-H25/O01-O12 contract on React and the Foldkit native runtimes.
See [the main report](../e2e/access-history-only-me/REPORT-main.md) and
[the React baseline](../e2e/access-history-only-me/REPORT-react.md) for commands and individual red reasons.
At `b2de1c40`, native history has 19 passes and H20 fails on the different English date/time format
from React. Native Only me has 10 passes including O12 parity; the HTTP suite has 12 passes.
H24 was red at `18f0cff2` and passes after the implementer's merged-time sorting fix. H19/O11 remain
blocked by the missing licensed CSS import. React `1a587b87` passes 20 history, 10 Only me and 12 HTTP checks;
its H20/O12 observations supply the native comparison reference.
The test author changed no feature implementation. H10's administrator fixture and H22's event-time oracle
were corrected against the contract after independent review.

## Entra group memberships at first sign-in

ADR 0043 (extends ADR 0028). After a plain first Microsoft sign-in commits (a
synced user this request created: no invitation, not a link, not a later
sign-in), `server/auth/http.ts` `forward` calls
`server/entraSync/signinGroups.ts`, beside the sign-in email proof and under
its own 3-second budget. The step reads the run generation, then Graph
`transitiveMemberOf` (no retry, outside every transaction and lock), and adds
the person to each live synced group among the answer, one authorization
transaction per group, as kernel actor `Sync`, audited
`group.member_added` with `{actor: 'sync', via: 'signin'}`. It only adds, and
it stops when a newer run started, Graph fails or the kernel or database
refuses; the sign-in response does not change. It runs only when Entra is
configured, `ENTRA_SYNC_INTERVAL_MINUTES` is above 0 and the identity comes
from the sync tenant (the first of `ENTRA_TENANT_ID`). The independent gate
(`gate:entra`, failure list C1-C14) owns acceptance. The verify-entra-sync
source guard binds the new code; its older bindings in `apply.ts` and `run.ts`
are stale since f9cf6c44 and wait for a rebind.

## My tasks over MCP

`sotai_list_my_tasks` (`server/mcp/taskReads.ts`) lists the caller's open tasks by
the due-reminder rule: `dueDateOf`, `isOpen` and `assignedUsernames` from
`server/taskReminders/rules.ts`. The pure unit `server/tasks/myTasks.pure.ts`
filters, sorts and cuts the list. The page ACL is `visiblePagesSql`, as in
search, without templates. `taskRuleSettings()` reads the time zone and done
states whether reminders run or not. Gate tests come from the failure list in
the merge request; they are not written yet.

## Collaborative update refusal

ADR 0034 adds wire type `4` for numbered checkpoints and `READ_ONLY` refusal.
The server sends refusal before viewer sync, after live demotion and when it
rejects an update. One dispatcher handles each control request once.

Refused edits remain in the owner's dirty record and Yjs copy. The refusal
reason survives reload and appears in the existing offline panel. The editor
shows the full reason in the save indicator. When storage fails, the notice
states that work remains in the tab and asks you to keep the tab open. This
also applies to asynchronous local-copy load and open errors.

The independent gate lives in `e2e/viewer-refusal`. Its README names coverage
limits. VF-11 has partial coverage from EF01 held storage operations on main.
The coordinator owns the new formal ordering check. No ADR 0034 formal receipt
is claimed here. The two builds keep their existing session and retirement
lifetimes. Main keeps its EF01 acknowledgement kernel and flush actor; only
matching accepted checkpoints supply captured clock and deletion evidence.

## Folder access outside a space

ADR 0038 adds a `guest` space-list entry for a signed-in person with a readable
folder or page but no space role. Read routes keep their node filters. The
space list omits guest counts and settings; space actions keep their role
gates. Folder and page Access dialogs submit an exact email to `sotai_share_node`.
Unknown and unverified emails return the same error.

A guest reads `/files/:space/*` only for a readable page or a file such a page
references. An instance admin keeps the people search in the Access dialog;
the email field is for a manager who is not an instance admin.

Checked in the Linux workbench on 2026-11-10, Foldkit build only:

- Typecheck passes for `tsconfig.state-machines-pure.json`, `tsconfig.node.json`
  and `tsconfig.sharing-pure.json`. `tsconfig.json` (the web project) fails
  with 46 errors, all in 11 files that imported a licensed UI package (since
  removed) that the workbench did not have. No changed file has an error.
- `npm run gate:authz -- --jobs 1` passes 10,843 cases.
- `npm run gate:share-node` passes 82 cases, with the 2 existing todo cases.
- `server/routes.test.ts`, `server/auth/session.test.ts` and
  `server/authorization/guestSpaces.pure.test.ts` pass, 16 tests. The earlier
  5,000 ms timeout of one routes case did not recur in three runs.
- The tests next to the changed files pass in 40 files, 539 tests. 11 runtime
  suites of the space home and the sidebar do not load here, for the same
  missing package.
- An HTTP probe against a server of this checkout showed the server half of
  F1-F3, F5-F8, F10, F12-F15 and the file rule. It is not an acceptance run.

Not done then: `npm run build`, a real-browser check and the container check,
for the same missing package. The F4, F9, F11 and F14 screens are checked by
reading the code and by unit tests only. F1-F15 acceptance belongs to the independent test author.

### Guest view (B1-B12)

ADR 0038 "Guest view" adds `GET /api/spaces/:space/my-access`
(`server/authorization/myAccess.ts`, projection `guestEntries` in
`server/authorization/guestSpaces.pure.ts`). The Foldkit build uses it for a
guest only: a notice on space home (`spaceHome/page/guestView.ts`), role
labels and New page on top-level sidebar entries (`sidebar/page/rowView.ts`),
and a New page dialog fixed to its folder. The query key
`['tree', space, 'my-access']` refreshes with the tree. Strings live in the
`guestAccess` interface bundle, in all twelve languages.
`GET /api/nodes/:id/grants` returns `people` (names; email for an instance
admin), so a manager who is not an instance admin sees names in the Access
dialog (B11).

Checked in the Linux workbench on 2026-11-11, Foldkit build:

- `tsconfig.node.json` passes. `tsconfig.json` has the same 46 missing-package
  errors as the base and none in a changed file.
- `npm run gate:authz` passes 10,843 cases; `npm run gate:share-node` passes
  82 cases with 2 todo, against a private database.
- New tests: `guestSpaces.pure.test.ts` (projection),
  `sidebar/page/guest.test.ts`, `spaceHome/page/guest.test.ts` and B11 in
  `header/native/access.test.ts`. The sidebar, space home, folder, root and
  i18n suites match the base: the same 13 runtime files fail to load for the
  missing package, and every test that loads passes.
- An HTTP probe through the share-node harness showed the guest entries, roles,
  `canCreate`, the equal 404 of an unknown and an unreadable space, the guest
  token 404, revocation and the grant names. It is not an acceptance run.

Not done then: build, browser and container checks (missing package). The B1-B12
acceptance gate (`test/guest-ux`) belongs to the independent test author.

## Integration checks

ADR 0042 (draft, preflight part): a missing external permission is visible,
not only a log line. `server/integrationHealth/checks.pure.ts` decides the
verdict of one Graph answer; `store.ts` keeps the last outcome per tenant in
process memory. The startup email-proof refresh and each directory sync
record the `GET /domains` read. `GET /api/admin/integration-health` (cookie,
instance admin) reads memory only. `npm run check:integrations` is the deploy
check and needs no database or Redis, only the server environment. A check
does not affect `/api/health`.

On `main` the interface is Foldkit: `web/src/app/admin/integrationHealth/`
draws the **Integration checks** section, which the React Access page hosts
below **Entra sync** through `IntegrationChecksHost` (a Foldkit runtime in a
host element, like `NativeTableHost`) until that page is ported. The native
sharing dialog (`header/native/access*`) reads the checks for an instance
admin only and shows the hint while `emailSharing` is false. Strings are in
`web/src/app/i18n/integrationHealth/`. Failure contract:
`docs/adr/0042-integration-health-failure-list.md`. Open: independent tests
for H01 to H28; the deploy pre-sync Job does not call the check yet; browser
check of the section and the hint on the Mac. `npm run gate:share-node` A40
still expects the `sotai_share_node` output keys without the optional `notice`
(H23); the gate's owner updates that case.

## Sharing by email or username

ADR 0036 adds external MCP `sotai_share_node` and `POST /api/nodes/share` for an
exact folder/page id or space-relative path and 1 to 100 person selectors.
Email matching is exact and case-insensitive; username matching is exact
and case-sensitive. Each entry uses the state after the previous entry.
Missing people return `no such user`; lost sharing authority returns
`forbidden`. The operation does not list users or create accounts.

The D5/D6 fix resolves email from `account_email_proofs` only. Microsoft
sign-in and Entra sync collect exact mail/UPN and domain evidence from the
account's own stored tenant. Graph proof expires after 24 hours. A share
request makes no Graph call. Password accounts need retained pinned-invite
admission or the approved FirstSignIn/accepted-invite backfill. Genesis
accounts without that history keep username/id sharing. Unverified and
unknown emails both return `no such user`. Migration 074 stores proofs and
invalidates them on identity changes. Refresh generations reject older
completions after a newer failure. Microsoft proof publication runs in a new
transaction after authTransaction commits; its Graph work has a three-second
budget and cannot fail the successful sign-in.

D5/D6 runtime receipts remain in the sharing gate artifacts. A71 now runs
`e2e/email-trust` against the native pure unit: the Claude-proved 33-law
packet at `051860e9` is pinned by frozen/proven hashes, and each run rechecks
the proof before 4,063 generated/boundary comparisons. The 24-hour strict-age
scratch mutant is caught; the unchanged native unit then passes again.
Both verified-email heads include the empty-domain refusal fix. The binding
folds raw matched Graph values, lowercases only Graph user ids and requires
non-negative integer milliseconds. The 49 closed controls remain available.
See `e2e/email-trust/VERIFICATION.md` for build receipts and exact commands.
The stronger BendTT check could not build because Lean v4.34.0 is absent;
the plain proof gate passes. No original authorization model file changes.

A71's concurrent refresh Quint/TLC model, native replay and stale-completion
mutant remain separate obligations; the pure binding does not prove that
protocol. The native interface and ordering are in
`authz/email-trust/INTENT.md`. Shell provenance remains an E2E boundary.

Tokens need current Share and their owner's identical manager grant
decision. They grant to User or Group only; Revoke can clean up an existing
foreign-Agent grant under rule 81. The space audit includes each accepted
Token Grant/Revoke with `<owner> via token <name>`. The common command writer
retains the non-secret token name. The owner resolves to Former member
after removal. Only sharing writes add a token-aware `.agent` guard;
read-route guards and token read behavior stay unchanged. Assistant tool
sets exclude `sotai_share_node`.

The cross-family proof lane proved all 101 laws. The operator approved
`spec-frozen-9` and `kernel-proven-7`; the differential gate uses that pin.
Sharing intent rules are 132 to 136, after the separate redemption rules.
The independent Bend 2.0.39 harness port passes 10,843 comparisons on each
build. The operator maps A44 and A52 to those separate passing differential
receipts at the same tested revision. The independent sharing suite keeps
its TODO declarations; those obligations are covered by `gate:authz`.
The base feature passed typecheck, build and 53 independent sharing tests.
A container smoke of an earlier React-UI build passed; the main container was not built.

### Folder creator restrict and content audit (ADR 0047, rules 137 to 140)

The kernel is at `spec-frozen-10` and `kernel-proven-8`: 105 laws, all proved by another model family than the
spec author. The gate pin in `e2e/authz/gate.ts` is `kernel-proven-8`. `authz/REVISION-16.md` lists the changed
definitions and laws; `docs/design/folder-creator-restrict-kernel-amendment.md` is the accepted packet.

- The person who created a folder may restrict it while it is not restricted, has no live folder or page
  directly below it, and they can create in its current parent. Rule 22 then makes them its manager. Tokens and
  agents cannot. The record of the creator gives no access.
- Every restrict, unrestrict, grant and revoke by a person on a folder or page is in the audit of its space
  (`GET /api/nodes/<space id>/audit`), also changes from before this release. Readers are the managers of the
  space. A grant on the space itself by a person who is not an admin, and publish, are not recorded.
- `POST /api/folders` takes `restricted: true`: it creates the folder and restricts it as the caller in one
  authorization transaction, so the folder is never readable through its parent. A token's request fails whole.
- State is replayed from the log in each server process. Replace all replicas together: an old and a new
  evaluator must not serve one instance.

State on 2026-11-12: the native evaluator is ported; `npm run gate:authz-rule137` had 116 of 118
parts green on an earlier React-UI build. The two red parts are a text probe that predates the formal files (K15) and the
gate generator's coverage (K12); the case author owns both. `gate:authz` has not run against `kernel-proven-8` yet.

Interface (failure list `docs/design/access-history-and-only-me-FAILURE-LIST.md`; an independent author writes
its tests):

- The space's Access dialog has an "Access history" section for people with the audit right: closed at first,
  newest first, 20 entries and then the rest on request. The audit route adds `time` to each entry from the
  authorization log (`server/authorization/auditTimes.ts`) and `people` for names; the entries are otherwise the
  kernel's. Names of folders and pages come from the reader's own tree.
- The New folder dialog has an "Only me" switch that sends `restricted: true`.
- Faults that the Mac browser checks found, all fixed in shared files: the pure sentence file is
  `web/src/app/historyLine.ts` (a file `accessHistory.ts` beside `AccessHistory.tsx` breaks the build on a
  case-insensitive disk); `ui/ComboBox.tsx` drops the input change that HeroUI sends after a pick (it carries the
  option id, and callers took it for typing); `ui/Modal.tsx` removes HeroUI's -3px body side margin; `.kit-switch`
  in `theme/kit.css` draws the off track in the control border color; the Access dialog rows wrap at phone width.
- On this build both are Foldkit views (`web/src/app/header/native/access*.ts`, `web/src/app/folder/page/`); no
  React was added.

Open:

- The browser check in light and dark is not done.
- The Teams section and team areas of ADR 0047 are not built.

## Expected-principal writes

ADR 0021 (`docs/adr/0021-expected-principal-writes.md`) defines expected-principal admission.

Cookie-authenticated writes require `X-Sotai-Expected-Principal: user:<id>`.
The server compares it with the resolved actor before admission. `/collab`
and `/events` use `expectedPrincipal` in the URL and retain it on reconnect.
A mismatch refuses HTTP with code `EXPECTED_PRINCIPAL_MISMATCH` (409) or
WebSocket close 4409. The browser closes its write gate, unmounts the private
UI. React offers **Reload** and never replaces that document's principal.
Foldkit waits for its generation release barrier before admitting a new generation.
Its current Guest login has an anonymous credential-exchange capability;
retired application callbacks stay closed. Yjs cross-tab sync goes through
the server; its direct BroadcastChannel path is disabled.

On React, **Sign out** in this tab closes the old principal's write gate, then
loads the start page (`reloadSignedOut`). The reload drops every in-memory
session, editor and offline worker of that user; unsynced memory-only edits are
lost. Another tab, a changed cookie or a server refusal shows **Reload**. See
EP-87 and the 2026-11-09 amendment in ADR 0021. Foldkit keeps its existing
generation release barrier; ADR 0021 records the 2026-11-08 choice.

A 401 on a write declared by a signed-in user retires its active principal before
the caller receives the error. A fresh session for the same user cannot reopen
the retired generation or document. The original HTTP refusal stays intact, and queued offline work keeps its
owner and recovery copy. Anonymous sign-in failures remain normal login errors.
The auth-state query refetches on window focus to detect another tab's user
change. Other queries keep the global focus-refetch default disabled.

Offline Create, Retry and Discard also check the document's admission.
Local pages and dirty documents carry their creating user. Metadata and Yjs
keys contain both user and page. Flushes send the stored owner. Another user's
work stays on the device and appears only as a retained-work notice. Legacy
unstamped records and `folio-y-` databases stay unowned and never sync or load
automatically. The version-two metadata stores leave the old stores intact.

Each request keeps its initiating credential through queue waits. Common
transaction admission rechecks that credential before domain allocation.
Nested helpers receive the explicit Db client; `withTransaction` never nests.
Later transactions check again. A valid
transaction can finish after revocation, but a new session for the same user
cannot rescue an old request. Expired contexts cannot reuse a released client.
Read-only SQL uses PostgreSQL READ ONLY. Publication requires confirmed COMMIT.

Both socket upgrades require the exact public Origin before identity lookup.
A pending-session watcher covers preparation until live registration. Socket
activation runs outside request credential context so accepted updates can
still persist after sign-out. First-use OAuth registration locks and rechecks
the original client, consent and access token before allocating an agent.

See [ADR 0021](adr/0021-expected-principal-writes.md) and the independent
[failure contract](expected-principal-failures.md). The independent author
owns the new acceptance checks and expected-principal temporal model.

## State-machine fixes

Collaborative acknowledgement confirms deletions from server deletion sets.
A sync step-1 reply cannot confirm a deletion. BroadcastChannel frames supply
no server evidence. Deferred evidence must belong to the same connection
generation. The decision state lives in `web/src/app/collabAck.pure.ts`.

One flush actor owns the offline copy of a dirty document
(`web/src/app/offline/flushActor.pure.ts`, shell `flushActor.ts`, wiring
`flushDirtyDoc.ts`). Local edits, server frames and the IndexedDB clear are
messages handled in order, so an edit made during the clear is written again
before the page is marked clean. `collabOffline.ts` still clears a copy on
session close without the actor.

The models, replays and code plants live in `quint/state-machines/`. The
regression is `e2e/state-machines/ef01.mjs`. Each other
Implicit or Partial group has a failure contract and a parked design in
`docs/state-machines/EFxx-failures.md`.

## Reading comment marks

Reading marks exclude Markdown image alt text from visible source occurrences.
The locator prepares hidden ranges once per measurement. It reuses phrase
matches across threads and walks hidden ranges in order. The independent
locator and DOM suites pass alongside the image/entity regression cases.

## Shared links and save errors

A new Shared links list response closes the revoke confirmation. Failed list
responses also close it. A revoke already in progress stays busy until it ends.

The settings save bar puts the error last in all twelve language bundles.
The error keeps its own punctuation, so a full stop does not appear twice.

## Request retries

The shared browser request core retries GET only. It keeps the 400, 1000 and
2500 millisecond delays and the offline check. Writes use one attempt.
A lost write response throws `WriteOutcomeUnknownError` from
`web/src/app/api-transport.ts`. The existing error display explains that the
server may have applied the change. English and Ukrainian have this text.
The request core does not reload the page. An HTTP error keeps `ApiError`.

When online page creation loses its response, it now shows this error instead
of creating a possible local duplicate. Creation while already offline still
uses the local queue. Queued pages keep their retry keys, and collaborative
saves keep their websocket acknowledgement flow.
See [the retry report](WRITE-RETRY-REPORT.md) and
[ADR 0020](adr/0020-read-only-request-retry.md) for checks and limits.

## Release source verification

The release source `0386796` combines content ingest, Bedrock layer 3 and
page comments. Content ingest uses migration `061_content_ingest.sql` and
ADR 0019; page comments uses migration `060_page_comments.sql` and ADR 0017.
The [release source review](../tla/release-0386796-source-review.md) maps the
five formal checks to this merge. Its page-write section records each
covered file and follows the new and moved writers. Native release receipts
are recorded separately from the bounded model checks.

## Assistant runtime

The instance selects one assistant runtime: Off, Cursor, Amazon Bedrock or the
external agent service (`GET|PUT /api/admin/assistant/runtime`, the **Runtime**
tab of `/admin/assistant`, which does not offer `agent`). Every instance, new or
migrated, starts Off; an administrator must select a runtime.
`server/assistant/runtime.ts` is the one execution boundary; Cursor, Bedrock and
`agent` are adapters behind it, and all use the neutral MCP tool handle in
`tools.ts` and the shared context in `context.ts`.
The `agent` adapter (`agentRuntime.ts`, ADR 0030) posts the turn to
`AGENT_SERVICE_URL` with a run grant (`server/auth/runGrant.ts`) and maps the
NDJSON events to the progress callbacks. The service calls `/mcp` with the
grant, and `grantedRuns.ts` serves that call from the run's own tool handle.
The React panel does not send under `agent`: `runtimeReady` knows Cursor and
Bedrock only, and the React UI freeze keeps it so. Use the Foldkit port or the
API. Cursor and Bedrock stay until the freeze ends (ADR 0030, Removal).
The gate is `e2e/agent-runtime`. Rows S02 and S03 stay red until that removal.
Rows G07 and G08 are red because of defects in the frozen checks, not in the
product: G07 subscribes with a session that disabling the user deleted, and G08
starts a run without selecting `agent`. No real agent service has been called.
The `verify-assistant-runtime` model is not yet bound to this code.
Task due reminders (ADR 0031, `server/taskReminders/`) also need
`AGENT_SERVICE_URL`: a scanner every 5 minutes fills the outbox
`task_reminders` under an advisory lock, and a worker every 30 seconds claims,
checks again and posts `task_due` events to the service with an event token.
The gate is `e2e/task-reminders`. The agent-hub TLA+ model
(`tla/reminder-delivery`) is not yet bound to this code.
Bedrock (layer 3) answers signed-in Ask, signed-in Agent and public Ask
through `ConverseStream`, the AWS default credential chain and the model
`eu.anthropic.claude-haiku-5-5`, with the same tool set as Cursor for the same
user, mode and space. No real AWS account has been called.
Every tool call runs in its run's `RunWrites` (`server/db/runWrites.ts`): its
COMMITs and autocommit statements start, and an autocommit statement
commits, only while the run is not aborted, and the run ends (terminal event, settlement, removal from the registry) only
after the statements already started have settled. A write that blocks past
Stop, Off, user removal or a deadline rolls back instead of landing late.
Each tool statement is bounded by `ASSISTANT_TOOL_WRITE_TIMEOUT_MS` (default
30 s, statement and lock timeout), and Stop answers 503 after 6 s like Off.
That 503 bounds the answer only: the run still ends after its writes settle.
The shared reads answer for their viewer: a public site sees no front matter
(no properties, body tags only), space page counts count readable pages, and a
link to a hidden page is listed and drawn like a link to nothing.
The gates select a runtime in their fixtures before assistant cases.
Every provider and tool step starts through `raceAbort` (`runtimeErrors.ts`):
the abort check and the call happen in one synchronous step, so nothing starts
after Stop, Off, user removal or a deadline. A cancelled Cursor run settles
only after its provider request is closed. A run whose owner is disabled ends
with a content-free terminal status (ADR 0014 amendment 1, `runStore.ts`).
The runtime policy cache moves only to a newer revision (`runtimePolicy.ts`).
A run is quiesced when its provider adapter has returned: it aborts its own
signal in the same tick (`endSteps` in `runTerminal.ts`), so a tool callback
that the SDK delivers late is refused. It is settled only after its terminal
row is stored, or its terminal save failed, and its terminal event is emitted
(`RunState.settled`). Terminal writes carry a statement timeout
(`ASSISTANT_TERMINAL_WRITE_TIMEOUT_MS`, default 5 s). Only a confirmed row
update counts as stored. A timeout, any other error, or an update that matched
no `running` row ends the run as a storage failure: it leaves the registry,
and restart recovery closes a row that stays `running`. A runtime change aborts every unsettled run of another runtime. The PUT
answer and Stop wait for those runs to settle (`runDrain.ts`).
The runtime boundary (`runtime.ts`) drops progress and activity callbacks after
the execution has returned or aborted, and `dbPersistProgress` changes only
running rows. Admission waits until runs of another runtime are quiesced, not until they are settled
(503 `ASSISTANT_SHUTDOWN_INCOMPLETE` after the shutdown window). The Cursor
key check and model list check the cached policy in the same step as the call.
The Bedrock client ignores configured endpoint URLs, and admission refuses an
`endpoint_url` in the AWS shared configuration.
Registration (`prepareRun`) aborts a run before any provider step unless its
admitted revision is the cached one and no run of another runtime is still
unquiesced.
See [ADR 0016](adr/0016-assistant-runtime.md) and
[the Bedrock report](ASSISTANT-BEDROCK-REPORT.md) for verification status and
open items.

## Onboarding

The first-run screen is for an instance administrator when no space exists.
It offers Confluence import, a blank space and one starter template. Users
with readable spaces land on a space home. Other users can ask their admin
for access or sign out. Invite acceptance starts with the System theme.

Import jobs and reports live in Postgres. A failed page has a report entry;
other pages continue. Interrupted jobs keep their saved results. The import
report is a Foldkit route submodel. Foldkit owns authentication. The report
decodes job responses with Effect Schema and checks reports against the shared
Zod schema. See
[ADR 0018](adr/0018-foldkit-frontend.md). The independent report tests pass
60 cases at `fd78ae2`. A later poll error keeps the loaded report beside the
alert; access refusals clear private report data. See
[the acceptance map](foldkit/import-report-acceptance.md). The added browser
cases have no run receipt; the original preflight found another Docker gate. Source-bound concurrency
verification, the full suite, theme gate and visible-browser comparison remain
open for this change. Hints use
server-side user preferences. The guided tours replaced the Driver.js tour:
see "Guided tours" above.
The onboarding content gate passes 92 cases. Both full test configurations,
the theme and user-removal gates, and container smoke pass. R3 has an
independent coordinator PASS; its raw automated result is retained.
See [ADR 0015](adr/0015-onboarding-and-import-reports.md)
and [the onboarding report](ONBOARDING-REPORT.md) for verification status.

## Foldkit routes

Foldkit owns the application root, route table and browser navigation. One
React tree supplies retained views through portal slots and projects the
Foldkit session into the existing providers. Import report and trash are root
submodels. Trash uses an Effect service for reads and writes. The old React
trash page and its tests are removed; the
[trash failure list](foldkit/trash-page-failures.md) maps their behavior to
independent acceptance cases. The independent trash suite passes 80 cases at
`2fe0bd1`; typecheck passes. TR-09 first catches an inverted empty-page range,
then passes after the product fix. See [the acceptance map](foldkit/trash-page-acceptance.md).
The 26 trash browser scenarios pass in the first full onboarding run.
The folder route `/s/:space/d/*` is native Foldkit (`web/src/app/folder/page`);
its failure list is the [folder view list](foldkit/folder-view-failures.md).
The space home `/s/:space` is native Foldkit too (`web/src/app/spaceHome/page`). It draws the
root listing and the panel, and the island draws only the root page. Its failure list is the
[space home list](foldkit/space-home-failures.md). Foldkit owns session reads, the single
private `/events` subscription, and offline activity. A retired session
withdraws its views, cancels its requests, and waits for its resource cleanup
before another identity is admitted. Pending offline records still have no
per-user owner; that separate design remains open. A failed or stalled release
keeps the gate closed and offers Retry. If storage and server recovery fail,
memory-only changes can be discarded after confirmation. A failed widget-root
unmount offers Reload after retention succeeds. Independent stage 3A2 local
acceptance passes 71 new cases and 53 existing contract cases. The retained-test
retarget passes 307 cases. Repository and browser-module typechecks pass.
The twelve session browser scenarios run: nine pass and three have harness
prerequisite failures. Memory recovery and failed-widget Reload remain unverified.
See the [acceptance map](foldkit/stage3a2-acceptance.md),
[ADR 0018](adr/0018-foldkit-frontend.md) and the
[stage 3 design](foldkit/stage3-design.md).
After the main merge at `30f0b8a`, import-job fixtures match the new reason-code
and counts contract. The focused independent suite passes 139 cases, including
53 new report and ingest-retirement cases. Both typechecks pass. The two new
report browser cases pass in the full gate. See the
[merge acceptance receipt](foldkit/main-merge-acceptance.md).
The full onboarding gate exits 1 at `5275445`: 196 PASS, two product failures
and eight harness failures. Settings loses focus after Escape, and switching
to Ukrainian returns to English. The HTTP authorization gate exits 0 at
`771bc69`: 3,253 agree, zero mismatches and 771 not run. Both private Docker
projects are removed. The [gate receipt](foldkit/gates-2.md) keeps every failure,
artifact and exclusion. This run makes no fix.

Stage 3B moves the space frame, header, breadcrumbs, sidebar controls and
presence display to Foldkit. Page and feature controls remain in the shared
React tree. At `0f469788`, the product-only typecheck and build pass. The full
typecheck needs the old shell tests retargeted. The independent stage 3B
checks and browser and built-container evidence remain open. The session
teardown source sync reports stale bindings after the shell changes. See the
[stage 3B failure contract](foldkit/stage3b-failures.md).

## Instance theme

`THEME_FILE` selects a strict JSON theme at startup. The server validates
assets and contrast before it listens. The default brand is Sotai. UI chrome
uses semantic tokens; content palettes remain fixed. Brand names, images,
fonts, metadata and document exports use the instance theme.

Typechecking, all 5,300 executed tests and all 276 theme cases pass.
Two pre-existing tests remain skipped. Review regressions R2, R4 and R5 pass.
The initial report retains the earlier R1 and R3 records.
Test services and data are removed. See
[THEMES.md](THEMES.md) and [THEME-REPORT.md](THEME-REPORT.md).

## Instance theme acceptance gate

`npm run gate:theme` runs the independent theme gate with generated neutral
and test-brand files. It drives the built app in Chromium in both modes.
`-- --regressions` runs R1 through R5. The runtime file format, token names,
fixed content palette and screen list are in
[the theme contract](../e2e/theme/CONTRACT.md).

The first-run scene opens `/` as the bootstrap admin before any space exists.
T1 and T2 use the saved first-run samples. T3 also checks the first-run logo.
The text-page header supplies the other T3 and V3 logo observations.
The gate no longer depends on `/welcome`.

The complete pre-theme run has 11 passing cases and 217 RED results, with
zero harness errors. One C2 timestamp comparison was corrected and rerun.
Content colours and content exports stay unchanged.
On that baseline, the server ignores the theme file. The explicit-dark table case reproduces
the `.dark` selector mismatch. This gate changes no product code.
See [the gate report](../e2e/theme/GATE-REPORT.md) for commands, evidence,
regression results and limits.
## User removal

The admin **Remove user** action and SCIM DELETE use one transaction for
personal-data erasure, a retained Former member row, kernel access removal and
audit. Personal writers take a shared lock on the enabled owner. Removal takes
an exclusive lock, then cancels live assistant runs after commit. Timers resolve
starter names from retained users. The default combined acceptance gate passes
all 79 cases, including all 52 concurrent-write cases.
The proven Sync deletion branch is mirrored in the TypeScript port. The
differential and HTTP gates, full suites, bound model and Docker smoke pass.
The coordinator's independent R3 review passes. See [USER-REMOVAL-REPORT.md](USER-REMOVAL-REPORT.md)
and [ADR 0014](adr/0014-user-removal-write-fence.md).

## User removal acceptance gate

`npm run gate:user-removal` runs the independent gate for ADR 0012.
It uses the built app, Chromium, Postgres, a signed local OIDC issuer,
real credentials and a live collaborative peer. The contract classifies
31 user foreign-key columns and checks 26 personal-data predicates.
`-- --regressions` runs the four existing gates, the full suite and a test
strength check. W1–W4 cover concurrent personal writes and live runs.
Read [the contract](../e2e/user-removal/CONTRACT.md) and
[the gate report](../e2e/user-removal/GATE-REPORT.md) for results and limits.

## OCR acceptance gate

`npm run gate:ocr` runs the independent PDF OCR acceptance gate on private
Postgres, Redis and MinIO. `-- --regressions` runs R1 through R5.
The gate generates and validates its fixtures. It imports no product module.
See [the wire contract](../e2e/ocr/CONTRACT.md) and
[the gate report](../e2e/ocr/GATE-REPORT.md).
The pre-OCR baseline failed all 20 content cases at the missing `ocrStatus`
field. The implementation passes all 20 cases, including faults and access
checks. See [OCR-REPORT.md](OCR-REPORT.md) for current verification and limits.

## Kubernetes

The operator proof remains running on OrbStack at `http://localhost:8080`.
The app, Postgres, Redis and MinIO are Ready. Browser creation, collaboration,
attachments, structured pages, trash restore and post-pod-replacement readback
passed in the approved localhost fallback. HTTPS passes curl certificate
validation, but headless browsers cannot reach its hostname. The private port-forward
supervisor reconnects after its child exits. After the approved OrbStack restart,
`sophia` first remained stopped (exit 137), then was observed running. This
task did not restart it.

The Helm chart runs one app replica with `Recreate`. It supports local or S3
assets, an annotated ServiceAccount, and bundled or external Postgres and Redis.
External connection URLs and optional static S3 keys come from Secrets.
Release examples use image digests. OrbStack builds can use an explicit tag.
The data PVC remains in both modes for assistant state.

OrbStack passed the local and S3 deployment smoke. A replacement app pod served
the same page and file after restart. See [K8S-REPORT.md](K8S-REPORT.md) for
commands, cleanup and limits. EKS was rendered, not deployed.

## Deploy packaging

The image has no Git executable. Chromium remains for PDF export. Compose and
platform kits persist local assets under `/app/data/assets` and configure
Postgres and Redis. Compose also passes the S3 variables read by `server/assets.ts`.
The S3 client uses path-style URLs only with a custom endpoint. AWS endpoints
use SDK addressing and the default credential chain when static keys are absent.
Railway still needs virtual-host addressing for its custom endpoint; its kit
keeps local assets. No cloud deployment is claimed.

The deployment smoke checks sign-up, page text, binary uploads and downloads,
PDF export and a real WebSocket frame. See [DEPLOY-REPORT.md](DEPLOY-REPORT.md)
for commands, results, sign-in item 14 and cleanup.

The production image installs `npm ci --omit=dev`, so `dependencies` holds only
what the server loads at run time; web libraries (Effect and Foldkit included)
go in `devDependencies`, which the `build` stage installs. A package the server
imports must be a direct dependency, not reached through another one
(`unist-util-visit`, `y-protocols`, the `micromark-util-*` helpers that
`shared/underline.ts` and `shared/ofm/tree.ts` import). The production install
adds `--legacy-peer-deps` (Dockerfile, stage `production-packages`): Better
Auth's optional peers (`vitest`, `react`, `react-dom`) are devDependencies of
the root, so npm marks them `devOptional` and `--omit=dev` alone would install
them and `vite` and `rolldown` with them. The flag also skips any required
peer, so a server package's required peer must be a direct dependency. Still in
the production tree: the `sentry` CLI, because `@sentry/node` 11 depends on
`@sentry/bundler-plugins`, which depends on it; the server never loads either.

## Binary uploads

A binary matrix of 20 generated fixtures was tested on OrbStack.
All attachment bytes and seven accepted PDF/Office file-page cases round-trip.
PDF previews render, and a background worker extracts PDF text for search
and MCP. Office files and standalone images have no text extraction. Chrome
cannot preview the HEIC fixture. File-page download names now have one
extension. SVG bytes retain scripts; the response CSP blocks the tested script.

## Content ingest

[ADR 0019](adr/0019-content-ingest-upload-contract-and-mcp-transfer.md)
records the design; [the content ingest report](CONTENT-INGEST-REPORT.md)
records the verification.

- `server/assetPublish.ts` publishes every new attachment: REST upload, MCP
  transfer and Markdown import. Check current authority before you call it,
  inside an authorization transaction.
- The editor keeps one pending item per file in a CodeMirror state field
  (`web/src/editor/attachments.ts`). Only the final Markdown reaches Yjs. An
  item on the H1 title line is inserted below the title.
- The MCP transfer lives in `server/assetTransfer/`. Its limits and lock
  order are the literals in `limits.ts`; `tla/mcp-transfer/` binds to them.
  Change a limit only with the model.
- Markdown import lives in `server/markdownImport/`, with its own bounded zip
  reader. Input is held in memory, one input per process (`capacity.ts`),
  reserved before any part is read; one import runs per instance. The
  destination is the space root or a folder where the user can create pages
  (`destination.ts`). A page commits with its attachments in one
  transaction, after the kernel admits CreatePage. The job follows its root
  folder by id.
- `setSpaceAssetMode` takes the authorization queue, so a publication that
  reads the mode in its transaction keeps that mode until its commit.

## Content store

Postgres holds every text body, property text, snapshot and revision. The asset
store holds binary page versions and attachments by SHA-256. No page disk tree,
Git synchronization, scan, vault import, light-footprint mode or canvas kind
remains. `/a/<sha>/<filename>` stays a capability URL. Purge retains blobs.

Explicit writes commit versions before they return. Structural writes use one
authorization transaction and lock each content row. Trash restores fresh node
ids from rows. The local editor keeps its session and selection at id assignment.

See [the layer 2+3 report](content-store/LAYER23-REPORT.md) for evidence and
pending acceptance checks. Do not treat a source checkpoint as release approval.

## Authorization spec revision 13 (awaiting review and proof)

The Bend model permits Entra Sync to delete synced users through the same
last-active-admin guard as admin deletion (intent rule 91). Four new open
laws cover progress, protected targets, equivalent cleanup and finality;
six new closed cases exercise the behavior. Proof repairs and native evaluator
updates are separate work. Revision 12 adds a universal deletion frame:
unaffected facts survive and only user/owned-agent tombstones may be added.
Rules 92-94 clarify first-sign-in provenance, native removal auditing, and
deactivation versus deletion from Entra. Revision 13 adds a law preserving
each user's SyncedUser flag outside their own admission/deletion and a
closed case covering admin promotion and sync membership updates. See
[REVISION-13.md](../authz/REVISION-13.md).

## Authorization layer 2 (in progress)

`server/authorization/` connects the evaluator to HTTP and SCIM. Migration 051
stores the log, bindings and retry answers. Text-content transactions commit PostgreSQL before room publication. Startup replays the log. Every authorization
transaction takes advisory lock `(590161, 0)` and reloads a cache that is
behind `authorization_revision` (ADR 0019); deployments still run one
replica. Old ACL rows grant no rights. Snapshot caches and loops preserve
decisions. The unchanged 5,000-page graph suite passes.

Tokens use kernel agents and ceilings. Only `DELETE /api/share-links/:id`
accepts MCP OAuth on REST. Revoke checks ownership and Share authority; viewer
ceilings fail. Share creation rejects unknown fields, including `mode`.
SCIM requires `FOLIO_SCIM_TOKEN`. User deletion disables the retained row and
writes a tombstone.

Pages and folders have separate ids. Index/README are ordinary pages.
Directories below pages are transparent in policy. Copies inherit destination
access. Fresh restored nodes keep source restrictions and grants through the
kernel. Node dialogs manage access and viewer links. Forms keep paired-table
policy; MCP hides unreadable ids.

Offline creates send `retryKey` and receive server ids. The client remaps local
stores, references, dirty records, caches and URL. An open editor confirms its
new room before cache identities change and keeps its mode. The coordinator
reports 16/17 browser cases pass; item 16 waits for content import. This agent
has no local browser proof.

Git import and external file moves are removed. Content reads use Postgres and immutable blobs.

Do not release before integration gates pass. Independent scale, restore and
socket gates are pending. See `authz/LAYER2-REPORT.md` for full-suite failures.
Pure module splits are committed as `bd78477`.

## What Sotai is

A team wiki whose content lives in Postgres and an asset store. People write in the browser, together
and in real time; AI agents read and write the same pages through MCP; a space
can be published as a read-only website. One server process, PostgreSQL, Redis,
and an asset store.

## Frontend direction

The UI roadmap is a set of outcomes, not a framework choice:

- retire the remaining React islands, each port deleting its island
  ([ADR 0030](adr/0030-commit-to-the-foldkit-port.md) gives the order);
- unify the web app on one Effect v4 frontend architecture, with domain logic,
  codecs and engines framework-free so the view layer can change without
  touching them ([ADR 0023](adr/0023-foldkit-checkpoint-and-lock-in.md));
- complete native whiteboard parity, so the framework-free canvas
  (`web/src/diagrams/native/`) replaces the React board;
- expand the guided tours ([ADR 0050](adr/0050-guided-tours.md)).

The UI kits (`web/src/app/fk/kit/`, `web/src/app/ui/`) are internal and not a
public API.

## How it is put together

| Part | What it does |
|---|---|
| `server/` | Fastify: REST API, authentication and access, real-time collaboration, MCP, the assistant runtime, import and export |
| `web/` | TypeScript + Effect v4 web app: a Foldkit (TEA) shell and thin views over framework-free engines (CodeMirror 6 editor with Yjs, data tables, the native board canvas, offline storage); legacy React 19 islands (page content, the Excalidraw board, some dialogs) are being retired |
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
do not change. See [OCR-REPORT.md](OCR-REPORT.md).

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

**Public-demo mode** (`server/demo.ts`, `FOLIO_DEMO_MODE=1`) is inert unless
switched on (for a shared demo instance with one login and a periodic data reset): `GET /api/auth/state` then carries the demo accounts (to
signed-out visitors only) and the reset interval, the sign-in screen shows
account cards and the app a banner. For everyone in that mode, tokens, the
assistant and AI keys, endpoints that reach a host the caller picks (git,
Confluence import), space creation, share links, invitations, name changes,
changing a space's visibility or publishing settings and setting shared AI keys
answer 403, and uploads are capped. Demo accounts may be space administrators for editing `.agent`, but delete/rename space, members and roles, git sync, page permissions, trash purge and removing `.agent` itself answer 403 (`server/demo.ts`); `/mcp` and the OAuth credential endpoints are rate and size limited (`server/demoLimits.ts`, `FOLIO_DEMO_MCP_RPM`, `FOLIO_DEMO_MCP_WRITES_PER_HOUR`). **`TRUST_PROXY`** (`server/trustProxy.ts`,
off by default) lets `request.ip` come from `X-Forwarded-For`, but only from a
proxy on a loopback or private address; without it the sign-in rate limit is
one bucket for all visitors behind a proxy.

**Link previews** (`server/pageMeta.ts`): link-preview bots read the raw HTML
and never run the app's JavaScript, so `index.html` is rewritten per request
(`/`, `/index.html` and the SPA fallback) with `description`, `og:*`,
`twitter:*` and the page title. A plain instance gets neutral defaults and
`/og/og-sotai.png`; demo mode gets its own text and `/og/og-demo.png`;
`FOLIO_OG_TITLE`, `FOLIO_OG_DESCRIPTION` and `FOLIO_OG_IMAGE` override each.
Every value reaches an HTML attribute and is escaped. Share links
(`server/shareMeta.ts`) run on top and replace title, description and URL with
the shared page's own.

**Optional analytics** (`server/analytics.ts`, `web/src/analytics/`) is off
unless `FOLIO_POSTHOG_KEY` is set, and then it is the operator's own PostHog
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
  email, or `FOLIO_BOOTSTRAP_ADMIN_EMAIL` once).
- `server/auth/liveConnections.ts`: closes sockets (code 4401) when a session
  ends or a user is disabled.

`FOLIO_SECRET` (32 characters or more) also signs cookies and encrypts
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
  personal access token (`folio_pat_…`) or an OAuth access token
  (`folio_oat_…`, refresh `folio_ort_…`); code in `server/mcpRoutes.ts`. The authorization server is Better Auth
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
  with `FOLIO_SECRET`, the API never returns one (only the key's name, the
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
  Compose (`TRUST_PROXY` and `FOLIO_DEMO_*` were like that). A new setting goes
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
create the first account (set `FOLIO_BOOTSTRAP_ADMIN_EMAIL`), a space and a page, and open the page in two tabs.
If the change touched publishing, make a space public and open
`<PUBLIC_URL>/public/<space>` in a private window: the tree, a page, search and
a data table must work, and a locked page must answer "not found".
If the change touched the Dockerfile, migrations or environment variables,
check it in the built container, not only on the development machine.
