# Foldkit stage 3B independent acceptance

Topic: `effect-folio-foldkit-frontend`

Product baseline: `2e9f89a7`. Final product inputs: `a7a94286`, including
native-frame withdrawal `5cece6f9` and deferred route loading.
The independent author changes tests, fixtures and receipts only.

Local result: **145 new PASS**, plus **58 retained PASS**. All test runs
exit 0 after fixture corrections. Full typecheck and browser typecheck exit 0.
The earlier retarget has 126 PASS, including all 72 root scenes.

The 27 new real-server browser scenarios are **NOT RUN**. No Docker gate,
production build, browser layout or built-container result is claimed here.
Use `npm run gate:onboarding` after the coordinator assigns a gate slot.
The runner records each case, screenshots, geometry and request receipts.

## Check owners

| Key | File or group | Evidence boundary |
|---|---|---|
| F | `web/src/app/fk/shell/frame.acceptance.scene.test.ts` | 34 native view scenes. Shell routes, non-shell routes, frame structure, drawer, pathname/query distinction, width keys, permission gates, rename and presence. |
| L | `web/src/app/fk/shell/lifetime.acceptance.story.test.ts` | 16 shipped root stories. A–B–A, generation fences, same-user refresh, metadata, title, search and retirement. |
| K | `web/src/app/fk/shell/shortcuts.acceptance.runtime.test.ts` | 24 checks execute the real scoped event stream and root reducer. Real DOM targets and prevented events preserve shortcut priority. |
| W | `web/src/app/fk/shell/storage.acceptance.runtime.test.ts`, `resize.acceptance.runtime.test.ts` | 38 checks execute storage and drag mounts. Bounds, read/write failures, all stop paths, replacement and late input. Pointer events use a jsdom fixture; browser drag is separate. |
| C | `web/src/app/fk/shell/commands.acceptance.runtime.test.ts` | 12 checks execute real ancestor and rename commands against held fetches. Old success, 404 and 403 cannot navigate, invalidate or notify. Current rename updates its native visible title and shared invalidation. |
| N | `web/src/app/fk/shell/retirement.acceptance.runtime.test.ts` | 17 checks use the complete native view or actual bridge leases. Synchronous withdrawal, delayed mounts, all eleven slot replacements, frame leases, adjacent properties and rename focus. |
| R | `web/src/app/fk/root/shell-retirement.acceptance.runtime.test.tsx` | Four actual `startApplication` checks. Real session projection, React lease, native frame and publishers. Logout, 401, replacement and deferred island completion. Page data and held route modules are fixtures. |
| E | [Retarget ledger](stage3b-retarget.md) | 126 retained cases. Every former React-owner assertion has its new owner or an explicit equivalent assertion. |
| P | `presence.test.ts`, `lastSpace.test.ts`, `sidebar/sidebarWidth.test.ts` | 24 retained checks. Awareness reduction, ordering, malformed data, remembered access and stored bounds. |
| Q | `switcher/QuickSwitcher.test.tsx`, `properties/PropertiesPanel.test.tsx`, `import/MarkdownImportDialog.retirement.test.tsx`, `web/src/editor/uploads.retirement.test.ts` | 34 retained checks. Existing search, properties context, import cancellation and attachment response fences. |
| B | `e2e/onboarding/shell-acceptance.ts` | Ten registered cases. Four theme/viewport combinations, persistent width/collapse, phone drawer, actual editor shortcuts and three drag cancellation paths. **NOT RUN**. |
| H | `e2e/onboarding/shell-features-acceptance.ts` | Eight registered cases. Rename, desktop/phone history dialog, viewer permissions, real Markdown import, reading attachment viewport and viewer/share refusal. **NOT RUN**. |
| J | `e2e/onboarding/shell-lifetime-acceptance.ts` | Nine registered cases. Document/board/table presence, anonymous short-phone list, logout/401/replacement, route boundaries and built lazy chunks. **NOT RUN**. |
| A | Existing root/session onboarding and content-ingest browser cases | Existing composition, public routes, authorization, widgets and ingest checks remain registered. Earlier stage 3A receipts do not establish stage 3B behavior. |
| T | `tla/session-teardown/` | Astra owns source-bound concurrency evidence. This author neither edits nor claims its result. |

## Failure mapping

Each numbered item has a check owner. Browser entries remain pending even
when a local projection passes. No numbered item is excluded from the 104-item
contract. Future transfers of React feature ownership are excluded from 3B:
3C owns navigation sections, 3D owns the tree, 3E owns listings, and stage 5
owns editor widget roots. Their current behavior remains in this gate.

| Item | Primary checks |
|---|---|
| S3B-01 | F; B one frame and controls; A one provider/event owner |
| S3B-02 | F route matrix; J all space routes |
| S3B-03 | F non-shell matrix; J share/trash/admin; A public/invite/OAuth |
| S3B-04 | L metadata reset; C old command results; R/J withdrawal; H dialog route cleanup |
| S3B-05 | L A–B–A; C held completions; N leases; R old publisher/logout/401 |
| S3B-06 | L A–B–A route lifetime; C stale completion |
| S3B-07 | L query/hash; B retained editor; H retained attachment prompt |
| S3B-08 | L same-user refresh; B same editor and collaboration socket |
| S3B-09 | R synchronous root retirement; N frame withdrawal; J real server; T join ordering |
| S3B-10 | F route frame count; B/J one owner and non-shell routes; E removed owners |
| S3B-11 | R shipped providers; B provider observation; H dialog/import context; Q properties |
| S3B-12 | B one events/collaboration connection; A session socket and offline gates; T |
| S3B-13 | F scroll structure; B real viewport geometry |
| S3B-14 | B four theme/viewport combinations and current title; H phone actions |
| S3B-15 | E breadcrumb flex contracts; B long ancestors/current title |
| S3B-16 | H history dialog bounds; J presence bounds; A settings portals |
| S3B-17 | B phone-to-desktop drawer/backdrop |
| S3B-18 | B sidebar classes; H fixed history dialog; A retained Menu browser checks |
| S3B-19 | B light/dark and width changes; J short phone height |
| S3B-20 | N adjacent stable target; B geometry; Q properties context |
| S3B-21 | Q standalone PropertiesPanel; E retained page properties; H real page context |
| S3B-22 | N every slot and frame replacement; B same editor; L same-path metadata |
| S3B-23 | W storage; F toggle; B collapse/reload and retained sidebar |
| S3B-24 | F transient drawer; W default collapse; B initial closed phone |
| S3B-25 | F toggle; K shortcut priority; B phone and editor toggles |
| S3B-26 | L pathname reset; F drawer close; B pathname navigation; A tree/star/search navigation |
| S3B-27 | L/F query/hash continuity; B open drawer query/hash |
| S3B-28 | F backdrop; B close and desktop breakpoint |
| S3B-29 | B phone frame geometry/drawer; J short-phone panel |
| S3B-30 | N rename focus; B usable main focus; A retained Settings focus; H history modal close |
| S3B-31 | L retained shell lifetime; B same sidebar node/reload; A tree expansion |
| S3B-32 | W blocked storage and invalid values |
| S3B-33 | W exact persistence; B reload width |
| S3B-34 | W missing, malformed, non-finite and clamped width matrix; P bounds |
| S3B-35 | W live clamped drag; F width keys; B actual pointer and geometry |
| S3B-36 | W out-of-handle drag; B actual outside pointer movement |
| S3B-37 | F keyboard/double-click; B keyboard and double-click |
| S3B-38 | F accessible bounds and ignored keys; N actual tabIndex; B localized role and focus |
| S3B-39 | F responsive classes; B hidden phone/collapsed handle |
| S3B-40 | W idle/repeated drag and all cleanup paths; B drag cancellation |
| S3B-41 | W every termination including retirement; B collapse/route/breakpoint; J session withdrawal |
| S3B-42 | W late pointer and replaced mount; N old frame leases; R identity replacement |
| S3B-43 | W blocked read/write and usable in-memory reducer |
| S3B-44 | K input/editor target matrix; B actual CodeMirror shortcut |
| S3B-45 | K prevented/editor/input matrix; B real editor bold |
| S3B-46 | K valid Meta/Ctrl and modifier rejection; B editor toggle |
| S3B-47 | K physical KeyT with changed typed character; B real editor Alt+T |
| S3B-48 | K capture/default/propagation and modifier matrix; B unchanged editor text |
| S3B-49 | K stopped subscriptions; R old publishers; B one search/events owner |
| S3B-50 | K public/retired/stop; J non-shell shortcuts and retirement |
| S3B-51 | F trigger; K open message; B actual empty QuickSwitcher |
| S3B-52 | K non-ASCII nested request; L search version; B actual dialog query |
| S3B-53 | L reopened empty query; K retired requests; R old identity callbacks; B dialog reset |
| S3B-54 | Q retained QuickSwitcher; B open/close/reset; A saved searches/recents |
| S3B-55 | K DOM priority; B search close; H history focus; A Settings focus |
| S3B-56 | L published metadata; E native breadcrumbs/actions; H real rename and ancestor; J route matrix |
| S3B-57 | L resolved home uses published page ID; A actual space home |
| S3B-58 | F local/synthetic/server slot gates; E no-page and file actions |
| S3B-59 | L table-to-file metadata; E file controls; A actual table browser scenarios |
| S3B-60 | L mismatched context; E paired page/tree labels; H actual ancestor |
| S3B-61 | E accessible home crumb; H home navigation; B truncated long title |
| S3B-62 | E resolve-directory and 404 fallback; H real folder |
| S3B-63 | E localized 403 and unchanged route; C late errors |
| S3B-64 | C held success/404/403 after route or identity retirement; L lifetime rejection |
| S3B-65 | F viewer/local/synthetic/file rename; H viewer and editor |
| S3B-66 | F empty/unchanged/Escape; N actual focus; H trimmed Enter and cancel; E trim decisions |
| S3B-67 | C current success and rollback/error; L optimistic sequence; H real rename/cache/title |
| S3B-68 | C old rename outcomes; L old sequence/title; R former publisher; A retained upload/session fences |
| S3B-69 | E exact action counts; B desktop/phone visible actions; H phone history |
| S3B-70 | F absent server slots; E no-page/local action tests |
| S3B-71 | F conditional timer mount setup; E action retarget; A retained timer behavior |
| S3B-72 | E file and action permission tests; H viewer/editor; A HTTP authorization gate |
| S3B-73 | E ten file replacement cases; F file rename exclusion; A file browser checks |
| S3B-74 | L table views and file transition; E retained ExportMenu input contract; A table export gate |
| S3B-75 | E share pending/error regressions; C current invalidation/error; H real server history/import; Q context |
| S3B-76 | B/J frame/control counts; A provider/events composition and retained notification tests |
| S3B-77 | R identity cleanup; L metadata reset; H history closes on page change |
| S3B-78 | N stable slot targets; E Share unrelated-update regression; H history and import retained across frame update |
| S3B-79 | P awareness; E native presence; J actual document/board/table peers |
| S3B-80 | P dedupe/local count; F indicator threshold; J duplicate signed-in tabs and anonymous tabs |
| S3B-81 | P malformed input, self-first/name ordering and anonymous keys; J anonymous tabs |
| S3B-82 | P initial/subscription race; L A–B–A publication and null cleanup; R old publisher; J page transition |
| S3B-83 | E native names/username/self summary; F count; J actual peer label |
| S3B-84 | E native hover/delayed close/focus; F click; J hover/pointer/focus/Escape |
| S3B-85 | J desktop and short-phone bounds/scroll; B viewport geometry |
| S3B-86 | L close sequence; N frame retirement; R old publisher; J route/resize/session panel cleanup |
| S3B-87 | P existing awareness publication; B one collaboration connection; J actual existing page presence |
| S3B-88 | L current/late title; R replacement; H real rename |
| S3B-89 | L title lifetime; C current rename; H shared/title result |
| S3B-90 | L public transition; J share/admin; A public metadata policies |
| S3B-91 | R synchronous title reset and replacement; J logout/401/user switch |
| S3B-92 | P stored space and blocked storage; B private route navigation |
| S3B-93 | P current-access resolution; A login/user-switch and remembered-space gate |
| S3B-94 | E retained sidebar consumers; H viewer/editor/import; A space/tree/star/tag/create browser cases |
| S3B-95 | N stable slot targets; B same providers/sidebar/editor; A tree and offline gates |
| S3B-96 | B actual editor identity and one collaboration socket; H reading attachment viewport; A settings/editor regression |
| S3B-97 | A existing session widget/private-root scenarios; editor widget rewrite is excluded from this slice; failed-widget browser prerequisite remains NOT RUN |
| S3B-98 | Q properties context; R actual providers; H history/import/attachments; A retained feature browser cases |
| S3B-99 | H real editor-gated Markdown import, space/destinations, preserved selection and actual report; Q dialog retirement |
| S3B-100 | H reading prompt persists across toggle/resize/query and sends to the current page; Q upload fencing |
| S3B-101 | H reading-to-editor viewport and viewer/share refusal; Q attachment response lifetime |
| S3B-102 | N unchanged synchronous assertion through production NativeShellFrame, delayed mounts and every slot lease; R logout/401/replacement; J synchronous observation; T |
| S3B-103 | R held unrelated module factories; J actual built script requests |
| S3B-104 | R localized loading and late route/identity module completions; J real built held Graph chunk |

## Removed owner map

| Removed React owner | Current test owner |
|---|---|
| `Shell.tsx` | F/L/K/W/N/R and the existing header/share regressions use the native root and retained islands. |
| `header/Header.tsx` | F/N native header; `Shell.headerButtons.test.tsx` and `files/replaceFile.dom.test.tsx` preserve retained action assertions. |
| `header/Breadcrumbs.tsx` | `header/Breadcrumbs{,.layout,.nav}.test.*` use the native view and commands; C/H add held completion and real-server rename coverage. |
| `header/SearchBox.tsx` | K owns scoped shortcuts and requests; B drives the retained `QuickSwitcher`; Q preserves its existing feature tests. |
| `header/PagePresence.tsx` | `header/PagePresence.test.tsx`, P, F/N and J cover native display and existing page publications. |
| `sidebar/SidebarResizeHandle.tsx` | F/W and B cover native separator, actual drag, persistence and termination. |

No deleted React test assertion is silently dropped. The only earlier
mechanism replacement is recorded in the [retarget ledger](stage3b-retarget.md).

## Native-frame retirement decision

The only production `headerView` call is `fk/root/view.tsx:169`.
It is inside the native shell at line 159. That shell mounts
`NativeShellFrame`, defined at line 83. The bridge owns its withdrawal.
The other call is the test adapter `fk/shell/retarget.steps.tsx:74`.
No production header path bypasses the frame.

The original acceptance fixture mounted `headerView` without that frame.
Its withdrawal RED therefore tested an incomplete owner. The retarget changes
setup to `makeView(...).body`, through `mountNativeRoot`. The private breadcrumb
visibility assertion is unchanged. It passes against `5cece6f9`.

The real-root tests add a jsdom `matchMedia` environment stub. They retain
production session resources, React leases, providers, bridge and native view.
A held read proves synchronous 401 withdrawal. A held sign-out proves logout
withdrawal before sign-out settles. A held replacement read proves old content
is gone before the next identity enters. Former publishers, logout and 401
cannot change the replacement. Native lease tests reject delayed old mounts.

## Fixture corrections and evidence limits

The early full-root probe timed out before a test body. Its awaited boundary
was the top-level `program` import. The unchanged existing program test also
exceeded its import deadline. No retirement, close or join was reached.
The archived probe records that limit; it does not establish a product hang.
After deferred island loading, root tests collect and execute. Their fixture
transforms required private providers before each timed body starts.

An early real-root fixture returned an obsolete stars shape. The sidebar
requires `spaces` and `pages` arrays. Correcting the response fixes setup.
The native runtime replaces its supplied container; queries use its wrapper.
The scene runner supports descendant selectors and serial mount occurrences.
Native runtime checks own adjacent properties, real tab focus and exact leases.

A successful rename can retain its old source metadata until shared data
refetches. The final command check asserts the native **New title** button and
shared invalidation. It does not require an immediate internal metadata rewrite.
The final gate asserts withdrawal, including hidden inert DOM. It does not
require the empty guest frame to be physically removed.

The [machine receipt](stage3b-acceptance.receipt.json) records file sets, counts,
exit codes, source hashes and all intermediate failures. The separate
[artifact manifest](stage3b-acceptance.artifacts.json) records each raw file hash. The compressed
[raw evidence](receipts/stage3b-acceptance-a7a94286.tar.gz) retains the probes.
No product file, formal model or shared build output belongs to this commit.
