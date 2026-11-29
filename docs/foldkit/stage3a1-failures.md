# Foldkit stage 3A1 failure list

Status: Frozen before implementation, 2026-10-29.
Topic: [[effect-folio-foldkit-frontend]]
Date: 2026-10-29.
Source baseline: `2fe0bd144abaebe8ab6e25595b35db035bf2aaba`, branch `foldkit-frontend`.

## Contract and authorship

- This list covers root and routing takeover. It does not claim that any proposed change passes acceptance.
- Terra owns the product implementation and the committed failure contract.
- A fresh-context author derives acceptance checks from this list, current behavior, and the cited contracts.
- The product author must not write or weaken the tests that gate the implementation.
- The draft preceded all stage 3A1 product code and acceptance tests.
- `[verified]` marks source evidence. `[contract]` marks required acceptance. `[inference]` marks an unexecuted risk.
- Repository paths below are relative to `<workspace>`.
- Consensus source: `docs/foldkit/stage3-design.md`, section **Consensus on 2026-10-29**.

## Scope

| Included in 3A1 | Retained or deferred |
|---|---|
| One Foldkit application root and one application route table. | The React shell and all unported route content remain React. |
| One Mount-owned application React tree with portals. | Existing CodeMirror widget roots and their MemoryRouters remain until stage 5. |
| Controlled low-level Router; typed parameters; navigation requests through Ports. | No React Routes, Route, or Outlet in application route assembly. |
| Native report and trash as submodels; old React hosts removed. | Their existing behavior and API contracts remain authoritative. |
| Read-only auth projection for those native children. | AuthProvider and existing React auth-cache readers/writers remain unchanged in ownership. |
| Preserve shared providers, route lifetimes, navigation state, and metadata. | Full session transfer, generation-stamped transport cleanup, and client replacement belong to 3A2. |
| Preserve one instance of each existing global host. | NotificationsHost, AssistantHost, and OfflineRuntime retain their existing lifetimes in 3A1. |
| Route/provider regression checks for SpaceHome and FolderView as islands. | Their native ports and complete SH/FV acceptance belong to 3E. |

- Durable per-user ownership of offline records is excluded from stage 3. The coordinator tracks that policy separately. [contract]
- Offline stop-and-wait belongs to 3A2. Its URL replacement must still use the sole URL owner in 3A1. [contract]
- Exclusions do not excuse regressions caused by the new root or routing boundary. [contract]

## Route inventory

- The independent author covers every row. A passing page route is not evidence for a public, invite, or admin route. [contract]
- Priority follows AppRoutes: share prefix, invite prefix, host-site mode, main-host public prefix, then private routes. [verified]
- Sources: `web/src/app/App.tsx:103`, `web/src/app/public/PublicSiteRoutes.tsx:28`.

| Route or branch | Required result |
|---|---|
| `/share/:token` | SharedPageView outside AuthProvider. |
| `/share/:token/p/:pageId` | The requested child under the same share capability. |
| `/invite/:token` | AcceptInviteView outside the private gate, with its existing optional session lookup. |
| Host-site `/` and `/p/:id` | The public site from the server-supplied host slug. |
| Host-site `/public/:space/*` | Current same-space redirect with query/hash behavior preserved. |
| Host-site `/s/:space` and `/s/:space/p/:id` | Current same-space public redirect; a different space returns home. |
| Other host-site paths | Existing home replacement redirect. |
| Main-host `/public/:space` and `/public/:space/p/:id` | PublicSiteLoader/PublicSiteView without a private login wall. |
| Main-host `/public` and unmatched public suffix | Existing PublicNotPublic result. |
| Unmatched `/share/` or `/invite/` suffix | Stay outside the private gate; preserve the current unmatched result. |
| Private `/` | Existing remembered-space, first-space, onboarding, NoSpace, loading, or error result. |
| `/import/:jobId` | Auth-gated native report submodel for that job. |
| `/s/:space` | Existing React shell and SpaceHome island. The space-root address stays unchanged. |
| `/s/:space/p/:id` | Existing React shell and correct PageView/PageContent island. |
| `/s/:space/d/*` | Existing React shell and full-path FolderView island, including the empty-tail case. |
| `/s/:space/graph` | Existing lazy GraphPage under the React shell. |
| `/s/:space/settings` | Existing lazy SpaceSettingsPage under the React shell. |
| `/admin/access` | Existing AccessAdmin, with current client/server guards, outside the space shell. |
| `/admin/assistant` | Existing AssistantAnalytics outside the space shell. |
| `/trash` | Auth-gated native trash submodel, with server-scoped permissions. |
| `/login` | The current guest gate while unauthenticated; replace with `/` after authentication. |
| `/oauth/consent` | Existing OAuthConsent, with signed request query intact. |
| `/admin/users` | Auth-gated replacement to `/admin/access?tab=people`. |
| `/admin/spaces` | Auth-gated replacement to `/admin/access?tab=spaces`. |
| Other private paths | Existing NotFound, after the auth gate. |

## Startup and route selection

| ID | Failure to detect |
|---|---|
| S3A1-01 | Startup mounts duplicate application roots/providers, leaves stale React-owned DOM, or shows a blank app after a normal cold load. |
| S3A1-02 | A direct deep link first visits `/`, redirects before auth permits the route, loses its search/hash, or loads the wrong route. |
| S3A1-03 | Any route-inventory row has the wrong renderer, parameters, shell placement, or redirect target. |
| S3A1-04 | Share/invite/public/host precedence changes. A public visitor sees a private login wall, shell, assistant, notification host, or private data. |
| S3A1-05 | Root redirects ignore the valid remembered space, choose a forbidden remembered space, or lose onboarding/NoSpace/loading/error behavior. |
| S3A1-06 | A route alias pushes instead of replacing, drops the required tab query, loops, or becomes reachable before its existing auth gate. |
| S3A1-07 | Encoded or Unicode parameters, literal case, trailing slashes, or empty folder tails change the selected resource or crash parsing. |
| S3A1-08 | Theme/i18n initialization, stale-chunk handling, or analytics handoff cleanup is omitted, duplicated, or runs in the wrong startup order. |

- Route source: `web/src/app/App.tsx:109`, `:143`; root choice: `web/src/app/routes/RootRedirect.tsx:27`. [verified]
- Startup source: `web/src/main.tsx:13`. [verified]
- Foldkit `restString` requires a nonempty tail. Source: `node_modules/foldkit/dist/route/parser.d.ts:159`. [verified]
- React Router defaults to case-insensitive matching and decodes path segments. Foldkit's literal parser does not do those steps. [verified]
- Sources: `node_modules/react-router/dist/development/chunk-HHGH3NKS.js:774`, `:844`; `node_modules/foldkit/dist/route/parser.js:22`.
- Freeze malformed-path expectations from the current app. Do not invent a nicer public error page inside this slice. [contract]

## URL ownership and navigation

| ID | Failure to detect |
|---|---|
| S3A1-09 | React application route tables remain active, or a BrowserRouter/second history listener competes with Foldkit. |
| S3A1-10 | One ordinary link click produces two history entries, a full reload, two route loads, or navigation to another target. |
| S3A1-11 | A modified click, middle click, download, external link, non-self target, or prevented event gains unintended SPA navigation. |
| S3A1-12 | A valid same-origin file/API/auth document URL is swallowed by the SPA route matcher and becomes NotFound. |
| S3A1-13 | Programmatic push, replace, or Back navigation changes the address without updating the view, or updates the view without matching history. |
| S3A1-14 | Browser Back/Forward, direct reload, or consecutive same-path entries lose the current route, history state, or entry identity. |
| S3A1-15 | Search-param updates replace the pathname, drop unrelated query values unexpectedly, or leave tab/row selection using a stale location. |
| S3A1-16 | Navigation state for `startEditing` or `sotaiConfigureBase` is lost, targets another page, or is not cleared with replacement semantics. |
| S3A1-17 | Native-to-React, React-to-native, or private-to-public navigation leaves both destinations mounted or preserves the wrong public/private branch. |
| S3A1-18 | Hash/row navigation loses existing scroll or selection behavior, or routine search/hash changes destroy an active editor/table unnecessarily. |
| S3A1-19 | SSO error cleanup, sign-in cleanup, published-space guest redirects, or OAuth/SSO document redirects bypass or break the agreed URL boundary. |
| S3A1-20 | Offline page-ID replacement breaks room acknowledgement order, changes query/hash, adds a history entry, or leaves the old page route active. |

- Existing native anchors have both href and OnClick navigation. Source: `web/src/app/onboarding/importReport/view.ts:24`. [verified]
- Root link handling also listens on the document. Source: `node_modules/foldkit/dist/runtime/browserListeners.js:23`. [verified]
- The takeover must choose one handler for ordinary native links. Modifier behavior remains browser acceptance. [contract]
- Foldkit URL helpers write empty history state. Source: `node_modules/foldkit/dist/navigation/index.js:4`. [verified]
- Consumers: `web/src/app/routes/PageContent.tsx:63`, `web/src/bases/BasePageView.tsx:72`. [verified]
- Direct SPA writers: `web/src/app/auth/LoginScreen.tsx:34`, `web/src/app/offline/syncEngine.ts:152`. [verified]
- Offline acknowledgement precedes the cache and URL switch. Source: `web/src/app/offline/syncEngine.ts:134`. [verified]
- Signed query values must remain unchanged where the existing flow passes them through. Do not log capabilities in acceptance artifacts. [contract]

## React provider and parameter boundary

| ID | Failure to detect |
|---|---|
| S3A1-21 | An application island or its dialog lacks QueryClient, Router, Auth, settings, i18n, toast, or required assistant context. |
| S3A1-22 | An application island starts another QueryClient or provider host, causing cache divergence, duplicate requests, toasts, or connections. |
| S3A1-23 | A retained `useParams`/Outlet assumption supplies an empty or stale space, page, folder, token, or job parameter after React route removal. |
| S3A1-24 | Same-space, cross-space, home/page, or public home/page navigation remounts a persistent feature and loses its current draft or run. |
| S3A1-25 | Later Foldkit inputs never reach an already mounted portal, or a delayed update replaces newer route/locale inputs. |
| S3A1-26 | Changing theme, language, or width does not reach every application island, duplicates global effects, or destroys unsaved content. |
| S3A1-27 | Header information, presence, or the Properties target stops reaching the existing React shell or survives from a previous page. |
| S3A1-28 | Portal placement breaks modal focus, Escape, backdrop behavior, stacking, keyboard use, or the main scroll container. |
| S3A1-29 | A lazy route failure removes the whole app, bypasses the existing error/retry UI, or turns stale-chunk recovery into a reload loop. |
| S3A1-30 | React and Foldkit fight over title or public metadata, or a stale island cleanup restores the previous page's title/language. |
| S3A1-62 | Closing Settings with Escape, the close button, or the backdrop does not return focus to the User menu trigger, or session teardown tries to focus a removed trigger. |
| S3A1-63 | A profile read started before a language choice, or before the profile reflects its pending or failed write, overwrites the choice. A new session loses its own profile language. |

- Provider source: `web/src/app/App.tsx:70`; shell contexts: `web/src/app/Shell.tsx:190`. [verified]
- Low-level Router alone does not supply params. Source: `node_modules/react-router/dist/development/chunk-HHGH3NKS.js:7225`. [verified]
- Include nested application consumers such as `web/src/app/routes/PageContent.tsx:53` and `web/src/app/outline/OutlinePanel.tsx:131`. [contract]
- Mount inputs do not refresh on later renders. Source: `node_modules/foldkit/dist/mount/index.d.ts:211`. [verified]
- Foldkit application views own title metadata. Source: `node_modules/foldkit/dist/runtime/makeApplication.d.ts:52`. [verified]
- Existing title writers include `web/src/app/hooks.ts:70` and `web/src/app/public/PublicSiteView.tsx:60`. [verified]
- Preserve existing layout and error behavior, rather than expanding 3A1 into a visual redesign. [contract]

## Auth projection for native children

| ID | Failure to detect |
|---|---|
| S3A1-31 | Foldkit adds an auth fetch, sign-out owner, unauthorized listener, or auth-cache writer while AuthProvider still owns those actions. |
| S3A1-32 | AuthProvider's loading, login, first-account, demo, connection-error, or retry screen is hidden inside a provider-only target. |
| S3A1-33 | Report/trash renders private data or starts private work before a current positive auth projection permits that native child. |
| S3A1-34 | Reporter unmount, guest/error output, logout-pending state, or private-branch exit leaves a native page or confirmation dialog visible or interactive. |
| S3A1-35 | A different subject or admin status leaves the old native child state, permissions, timers, or pending result handler active. |
| S3A1-36 | An old reporter's delayed publication or withdrawal admits private content, clears a newer native child, or restores an old subject. |
| S3A1-37 | A native authenticated 401 stops reaching existing AuthProvider handling, or a 403 becomes global logout. |
| S3A1-38 | Public/share/invite islands gain an auth gate, lose optional signed-in identity, or a public capability error changes private auth state. |
| S3A1-39 | Explicit logout and subsequent login lose the existing shared-cache clearing behavior or let a retired native child repopulate its new route. |
| S3A1-40 | Navigation between private React/native routes remounts AuthProvider, restarts sign-in effects, loses the assistant run, or reopens `/events`. |

- AuthProvider returns its children only after its query supplies a user. Source: `web/src/app/auth/AuthProvider.tsx:136`. [verified]
- The reporter belongs under those children. It observes auth; it does not infer auth from the route or start another request. [contract]
- Preserve `loggingOut` handling from both native hosts. Sources: `web/src/app/onboarding/ImportReportHost.tsx:19`, `web/src/app/fk/FoldkitHost.tsx:46`. [contract]
- Preserve current guest probe and `signin` behavior. Source: `web/src/app/auth/AuthProvider.tsx:181`. [contract]
- Keep React auth-cache access unchanged in ownership until 3A2. Source: `web/src/app/invites/AcceptInviteView.tsx:38`. [contract]
- Full generation-stamped cleanup of retained React API work belongs to 3A2. This list claims no new durable offline isolation. [contract]
- The new native projection must nevertheless preserve the disposal guarantees of the hosts it replaces. [contract]
- A Port send returning success does not prove that DOM removal and resource cleanup completed. [inference]
- Sources: `node_modules/foldkit/dist/runtime/messageQueue.js:35`, `node_modules/foldkit/dist/mount/index.d.ts:143`.
- Test withdrawal during busy rendering and an open native dialog. Do not accept an untested timing assumption. [contract]

## Report and trash submodel conversion

| ID | Failure to detect |
|---|---|
| S3A1-41 | The root still starts a separate report/trash runtime, or a removed host remains on the shipped route path. |
| S3A1-42 | Direct native-route load omits child init, wrong-lifts a Message/Command, or loses required API resources, locale, search, or subject inputs. |
| S3A1-43 | Report polling continues after leave/logout, overlaps incorrectly, stops too early, or updates a different job/lifetime. |
| S3A1-44 | Trash search/filter/history input or focus refresh stops working, duplicates, or refreshes an inactive route. |
| S3A1-45 | Trash success loses its toast, link, cache invalidation, or list refresh; native navigation submits twice. |
| S3A1-46 | Leaving and re-entering the same job/trash route lets an old read, timer, mutation result, or error alter the new child. |
| S3A1-47 | Host removal changes report counts/errors/links, trash permissions/confirmations/pagination, or existing behavior owned by their independent failure lists. |
| S3A1-61 | Retiring an in-flight report or trash Command on navigation, logout, or unmount crashes the app, leaves its work running, or lets its result reach a later child. |

- Existing contracts remain authoritative: `docs/foldkit/import-report-failures.md` and `docs/foldkit/trash-page-failures.md`. [contract]
- Both contract files exist and were read for this draft. Their host-disposal requirements still apply after conversion. [verified]
- Child startup sources: `web/src/app/onboarding/importReport/program.ts:13`, `web/src/app/trash/page/program.ts:20`. [verified]
- Poll/focus sources: `web/src/app/onboarding/importReport/subscriptions.ts:7`, `web/src/app/trash/page/subscriptions.ts:6`. [verified]
- Trash host effects: `web/src/app/fk/FoldkitHost.tsx:60`. [verified]
- Native mutation cancellation does not prove the server rolled back a write. Check UI lifetime and server outcome separately. [contract]
- Existing report/trash acceptance may need boundary updates. An independent author must review replacement coverage before removing old checks. [contract]

## Retained global hosts and feature internals

| ID | Failure to detect |
|---|---|
| S3A1-48 | `/events` gains another owner, reconnect loop, or route-dependent connection. Public branches unexpectedly keep the private connection alive. |
| S3A1-49 | Reopen or event delivery stops refreshing notifications, tree, timers, properties, or comments because providers moved. |
| S3A1-50 | AssistantHost/AssistantRunProvider duplicates, remounts during private navigation, loses its panel/draft, or abandons its stream. |
| S3A1-51 | OfflineRuntime gains another startup owner, runs on a branch where it did not run, or loses existing space-shell startup/cleanup. |
| S3A1-52 | A retained editor, table, board, public Ask, or share collaboration feature gains a second connection or loses existing unmount cleanup. |
| S3A1-53 | Existing CodeMirror widgets change click/reveal/link behavior under Foldkit's new document listener, or their local roots are silently replaced. |
| S3A1-54 | Sentry, report-problem, new-version, toast, theme, or locale hosts duplicate or stop reacting after root takeover. |

- One `/events` owner already handles all listed consumers. Source: `web/src/app/notifications/NotificationsHost.tsx:29`. [verified]
- Assistant lifetime source: `web/src/app/assistant/AssistantHost.tsx:7`. [verified]
- Offline scope source: `web/src/app/Shell.tsx:202`, `web/src/app/offline/OfflineRuntime.tsx:31`. [verified]
- Existing widget-host source: `web/src/editor/react-host.ts:12`. [verified]
- Count only the new application root as singular. Existing editor-private roots are explicitly retained. [contract]
- Connection counts are per concern and active feature. They are not a claim that the whole app uses one WebSocket. [contract]

## Lifetime, build, and acceptance evidence

| ID | Failure to detect |
|---|---|
| S3A1-55 | A delayed slot registration, props update, or release acts on a newer slot with the same ID. |
| S3A1-56 | A route/root disposal leaves detached application portals, native dialogs, listeners, polling, or callbacks that can affect a later mount. |
| S3A1-57 | Browser state works only in development; the production build loses lazy modules, providers, route fallback, or public-host boot data. |
| S3A1-58 | Validation claims Scene or HTTP gates prove actual React mounting, browser history, focus, or session teardown without browser evidence. |
| S3A1-59 | Existing authoritative checks are deleted/weakened, an environment stop is called product RED, or an unexecuted case is called PASS. |
| S3A1-60 | A gate result lacks tested source/build identity, reproduction command, behavior artifacts, or owned-resource cleanup evidence. |

- Do not serialize Elements, ReactNode values, callbacks, QueryClient, or Y.Doc into Foldkit Model/Ports. Audit this boundary directly. [contract]
- Installed Mount cleanup is asynchronous. Source: `node_modules/foldkit/dist/mount/index.d.ts:143`. [verified]
- Identity and route lifetime checks belong at the new boundary even before the wider 3A2 session transfer. [contract]

## Verification ownership and commands

| Check | What it can establish for 3A1 | What it cannot establish |
|---|---|---|
| Story | Route selection, redirect/navigation Command arguments, auth projection, child lifetime rejection. | Browser history or actual resource teardown. |
| Scene | Native report/trash view wiring, hrefs, explicit navigation Commands, Mount requests and endings. | DOM inside a React portal. |
| Browser against built app | Route/provider matrix, real URL/state, login/public gates, private/native transitions, focus, connection lifetime. | Formal completeness of concurrent schedules. |
| `npm run typecheck` | Type compatibility through tsrs. | Behavior or browser execution. |
| Targeted existing tests | Existing feature/helper contracts and regressions. | Replacement acceptance for new hosting code. |
| `npm run build` | Production bundle creation. | Successful execution of that bundle. |

- Scene 0.168 has no `Navigation.changedUrl`. Assert hrefs and exact Commands; use Playwright for URLs. [contract]
- Source: `node_modules/foldkit/dist/test/scene.d.ts:488`. [verified]
- A bare anchor click in Scene does not run the document-level routing listener. Test the root URL-request message separately. [contract]
- Resolve real boot Commands, Mounts, and unmount acknowledgements. Do not hide pending work with broad test helpers. [contract]
- Use the real browser for the visible auth-gate transition. A synthetic SessionChanged message alone cannot prove integration. [contract]

| Existing command | Relevant coverage |
|---|---|
| `npm run gate:onboarding` | Built-browser first-run, sign-in/invite, root routing, import report, hints, and responsive behavior. |
| `npm run gate:theme` | Built login/admin/public/share/text/table/board views, title and theme behavior. |
| `npm run gate:offline-ids` | Real offline page creation and URL/cache/room ID replacement. |
| `npm run gate:user-removal` | Existing identity invalidation and browser behavior around user removal. |
| `npm run gate:page-comments` | Existing browser F09/F15/F24 and real comment/collaboration behavior. |
| `npm run gate:authz-http` | Server access behavior used by routes and dialogs; no browser-root proof. |
| `npm run gate:authz-sockets` | Real collaboration/share revocation; no browser `/events` ownership proof. |
| `e2e/auth/run.sh` | Existing HTTP/socket sign-in contract; no `gate:auth` npm script exists. |

- Sources: `package.json:18`, `e2e/onboarding/README.md:12`, `e2e/theme/README.md:7`, `e2e/auth/README.md:3`. [verified]
- Keep the Bedrock API/stream gate as a contract regression if the assistant transport changes; it is not panel-lifetime proof. [contract]
- The independent author adds takeover-specific browser cases for gaps in these gates. No existing gate alone covers the complete list. [contract]
- Inspect the exact gate prerequisites and occupied-resource owner before a run. Preserve another agent's work and gate artifacts. [contract]
- Do not run the full regression wrappers repeatedly when the selected runs already provide the required evidence. [contract]

## Draft freeze checklist

- Assign an acceptance owner independent of Terra.
- Map retained feature checks to these IDs and record which boundary checks need replacement.
- Freeze current malformed URL, relative navigation, and empty-public-fallthrough expectations.
- Record the accepted native visibility/teardown mechanism under unchanged AuthProvider.
- Confirm no editor-private root migration or durable offline schema change entered the 3A1 diff.
- Retain all route-inventory rows in acceptance coverage, including cold-load and cross-boundary navigation.
- Record the committed product revision and independent-check revision with each receipt.

[[effect-folio-foldkit-frontend]]
