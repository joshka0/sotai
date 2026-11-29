> [!abstract] Answer
> Give Foldkit one application, one route table, and one session owner.
> Mount one React provider tree and portal retained views into slots owned by Foldkit.
> Transfer root and routing first. Transfer session ownership next, then replace the shell in small slices.

**What changed**

- This design traces the root, providers, route state, sockets, shell, and installed Foldkit APIs. [verified]
- The island boundary covers application and header slots. Existing CodeMirror widget roots stay unchanged until stage 5. [agreed]
- The offline engine needs a stronger stop contract before session teardown can claim quiescence. [inference]

**Why it matters**

- A React root per island would lose shared contexts unless each root recreated or mirrored them. [inference]
- URL changes, identity changes, and resource cleanup need one order across both renderers. [inference]

**The catch**

- This is source-based design evidence. No compiler, test, browser, server, container, or proof ran. [verified]
- Durable offline account ownership is excluded from stage 3. The coordinator will ask the operator to track it separately. [agreed]

**Next**

- The coordinator records this consensus and gives Terra the 3A1 draft failure list.
- Freeze the stage 3 failure list before implementation. Give independent authors the source contracts and that list.

## Evidence and scope

- Date: 2026-10-29. Model: `gpt-6-astra`, effort `max`, verified through Herdr process information. [verified]
- Pane: `w19X:p3`, label `foldkit-stage3-astra`. No subagents ran. [verified]
- Product source: `05b8fec0d4be4f38ff17aa5fc4d67f9691087131`, branch `foldkit-frontend`. [verified]
- During review, HEAD advanced to `2fe0bd144abaebe8ab6e25595b35db035bf2aaba`. Only trash pagination source changed in that commit. [verified]
- Cited product files were unchanged by that commit. This design does not review its pagination change. [verified]
- Consensus used product source at `2fe0bd1`. HEAD later advanced to `67d58c5` with independent checks and documentation changes. [verified]
- Those new checks were not run or reviewed by this design task. [verified]
- Root: `<workspace>`.
- Repository citations below are relative to that root. Installed-package citations refer to this checkout's `node_modules`.
- `[verified]` means inspected source or command output. It does not mean runtime acceptance.
- `[inference]` means a conclusion from source. `[proposal]` means planned behavior or structure.
- `[agreed]` means design consensus with the coordinator. It does not mean implementation or operator acceptance.
- No repository files, commits, dependencies, or worktrees were created or changed by this task. [verified]
- Another agent began editing acceptance tests during this read. Those edits remain untouched. [verified]
- The first design was blind. The consensus round then read the supplied `stage3-claude.md`. [verified]
- ADR 0018 is newer than the original stage table. SpaceHome and FolderView now belong to stage 3. [verified]
- Sources: `docs/adr/0018-foldkit-frontend.md:44`, `docs/HANDOFF.md:92`.
- The agreed plan is `2026-10-29-1031-effect-folio-foldkit-consensus.md:42` in the supplied summary folder.
- The earlier design is the supplied `design.md:123`, `design.md:237`, and `design.md:328`.
- The current brief and ADR supersede earlier proposals about keeping React engines indefinitely. [verified]
- Server contracts, authorization, content formats, and Yjs ownership stay unchanged. Source: `docs/adr/0018-foldkit-frontend.md:8`. [proposal]

## Consensus on 2026-10-29

| Coordinator point | Answer | Agreed scope |
|---|---|---|
| 1. Route parameters | AGREE | Foldkit has the only application route table. Retained views receive typed parameters; remove React Routes, Route, and Outlet. |
| 2. Split 3A | AGREE | 3A1 transfers root/routing. AuthProvider and its current React auth cache remain authoritative. 3A2 transfers session ownership. |
| 3. Editor roots | AGREE | Keep existing CodeMirror React roots and MemoryRouters through stage 3. Their hosting belongs to stage 5. |
| 4. Offline scope | AGREE | Stop-and-wait belongs to 3A2. Durable per-user storage ownership is a separate item and an explicit stage 3 exclusion. |
| 5. Remaining slices | AGREE | 3B through 3F retain the sequence below. |

- The single-tree claim concerns application islands. Existing editor-private roots are a named exception, not new application hosts. [agreed]
- A child reporter observes unchanged AuthProvider. Foldkit receives a read-only projection; it does not fetch, refresh, or set sessions. [agreed]
- 3A1 keeps NotificationsHost and OfflineRuntime as their existing owners. 3A2 transfers those global lifetimes with session ownership. [agreed]
- DOM elements belong in the bridge registry, never the Schema Model or a schema-encoded Port message. [agreed]
- The draft failure list is `stage3a1-failures.md` beside this design. Terra owns its freeze and repository commit. [agreed]

## Ownership after stage 3

| Concern | Stage 3 owner | Retained boundary |
|---|---|---|
| Route matching, redirects, browser history | Foldkit root | React receives a location projection and sends navigation requests. |
| Session, memberships, login gate, logout | Foldkit session submodel from 3A2 | In 3A1, AuthProvider and the existing React auth cache remain authoritative. |
| Shell layout, header, sidebar | Foldkit shell submodel by stage completion | Unported dialogs and feature controls use React slots. |
| Import report and trash | Foldkit route submodels | Their React hosts and embedded child runtimes disappear. |
| SpaceHome and FolderView | Foldkit route submodels | `PageContent`, `FolderActions`, and access dialogs use the same React boundary. |
| Shared server cache during migration | Existing shared QueryClient in 3A1; one client per identity generation from 3A2 | Both renderers use the same keys through a narrow Effect service. |
| Private event connection | NotificationsHost in 3A1; one Foldkit subscription from 3A2 | Existing timer, property, comment, and query invalidation functions remain consumers. |
| Assistant runs | One persistent React assistant subtree | Its stream and adoption poll remain inside that feature until its port. |
| Collaborative documents | Existing page/editor/table/board islands | Y.Doc, IndexedDB persistence, awareness, and room sockets retain their existing owner. |

- These are proposed owners, not claims that the current source already implements them. [proposal]
- The shared QueryClient is one cache. Foldkit models hold view snapshots, not a second independently refreshed cache. [proposal]
- Auth leaves that cache in 3A2, together with every auth-cache reader and writer. 3A1 has no Foldkit auth request. [agreed]

## One React island mechanism

### Choose a Mount-owned React root with portals

- `foldkit-react` is not installed. `foldkit`, `@foldkit/ui`, and `effect` are 0.168.0, 0.168.0, and 4.0.0. [verified]
- The registry declares compatible peers for `foldkit-react@0.4.0`; no package source or runtime behavior was verified here. [verified]
- Source: [foldkit-react 0.4.0 metadata](https://registry.npmjs.org/foldkit-react/0.4.0). The brief supplies its age eligibility.
- Use the installed Mount API. This design requires no Plus package or install. [proposal]
- Do not claim that `foldkit-react` supplies provider inheritance merely because its peers match. [inference]

| Part | Proposed responsibility |
|---|---|
| `main.tsx` composition | Initialize theme, i18n, and the stale-chunk listener. Construct the bridge and one Foldkit application. |
| Application startup | Use `Runtime.embed(Runtime.makeApplication(...))` once to obtain typed Port handles. Foldkit owns `#root`. |
| Root Mount | Create one React root in an otherwise empty container. Unmount it when the application ends. |
| Slot Mount | Register an empty target element and a slot lifetime. Unregister that exact lifetime on release. |
| React provider tree | Render named components with `createPortal` into registered targets. Keep provider instances above all portals. |
| Bridge service | Hold DOM nodes, React handles, current inputs, and slot leases outside the serializable Model. |
| Foldkit Commands | Publish changed island inputs. Reject commands and events from retired identity or route generations. |

- `makeApplication` accepts routing, resources, and ports. Source: `node_modules/foldkit/dist/runtime/makeApplication.d.ts:14`. [verified]
- `embed` accepts applications as well as elements. Source: `node_modules/foldkit/dist/runtime/start.d.ts:73`. [verified]
- Here the host is the entry module, not React. There is no React-hosted Foldkit route after takeover. [proposal]
- `Runtime.run` supplies no host handle; outbound Port emission then does nothing. Source: `node_modules/foldkit/dist/port/port.d.ts:138`. [verified]
- Portals keep React context and React event ancestry. Source: [React createPortal documentation](https://react.dev/reference/react-dom/createPortal). [verified]
- Foldkit owns each target element. React owns its descendants. Neither renderer patches the other's descendants. [proposal]
- Keep portal target elements stable while their logical island stays mounted. Changing a target recreates its portal content. [proposal]
- Sources: React documentation above; `node_modules/foldkit/dist/mount/index.d.ts:31`.

### Updates and teardown are explicit

- Mount arguments are captured once. Later view renders do not refresh those arguments. [verified]
- Use a Command to publish new props to the bridge after the Model changes. [proposal]
- Keep a current bridge snapshot so slots registered after that Command receive the latest inputs. [proposal]
- Version snapshots and slots. A delayed registration or release cannot replace or remove a newer slot. [proposal]
- Initialize Port wiring before enabling island interaction. Use an explicit ready message to request the first complete snapshot. [proposal]
- Do not assume that an outbound event sent before listener registration is replayed. [proposal]
- Sources: `node_modules/foldkit/dist/mount/index.d.ts:211`, `node_modules/foldkit/dist/runtime/hostConnector.d.ts:11`.
- Construct React roots inside `Effect.acquireRelease`. Do not create a handle before registering its release. [proposal]
- Construct Mount definitions around the bridge instance supplied by the composition root. Their installed execute type permits Scope requirements only. [proposal/verified]
- Source: `node_modules/foldkit/dist/mount/index.d.ts:234`.
- Mount release runs asynchronously after DOM destruction. It is not a session-cleanup barrier. [verified]
- A session change removes private slots immediately. A separate completion message confirms React and resource teardown. [proposal]
- Sources: `node_modules/foldkit/dist/mount/index.d.ts:129`, `node_modules/foldkit/dist/mount/index.d.ts:143`.
- Keep React callbacks, ReactNode values, QueryClient, DOM nodes, and Y.Doc outside Foldkit schemas. [proposal]
- A serial island descriptor contains its kind, IDs, route data, identity generation, and route lifetime. [proposal]

### Provider map

| Current dependency | Current evidence | Proposed treatment |
|---|---|---|
| QueryClient | `web/src/app/App.tsx:39`, `web/src/app/App.tsx:72` | All portals share the existing client in 3A1. Identity-scoped replacement starts in 3A2. |
| Router | `web/src/app/App.tsx:75` | One controlled low-level `Router` with Foldkit location and a Port-backed navigator. No React route table. |
| Auth | `web/src/app/auth/AuthProvider.tsx:18`, `web/src/app/auth/AuthProvider.tsx:83` | Keep unchanged in 3A1 and observe through a child reporter. Replace with a value-only provider in 3A2. |
| Optional session identity | `web/src/app/collabIdentity.ts:82` | Retain its current React auth query in 3A1. Replace with the root projection in 3A2; preserve all three states. |
| i18n | `web/src/i18n/index.ts:65` | Use the existing initialized i18next instance for every portal. Foldkit subscribes to language changes. |
| Instance theme | `web/src/theme/index.ts:14`, `web/src/theme/index.ts:37` | Keep the existing theme store and CSS variables. Foldkit subscribes once. No per-island theme fetch. |
| Theme mode and width | `web/src/app/settings.tsx:50` | Initially retain one provider. Transfer its state and DOM effects together when native shell controls need them. |
| Sentry | `web/src/sentry/SentryHost.tsx:12` | Retain one SentryHost in 3A1. Move its auth effects to session Commands in 3A2; keep React boundaries. |
| Notifications | `web/src/app/notifications/useNotifications.ts:5` | There is no notification provider today. The feed uses a shared query key. Preserve that single data owner. |
| Toasts | `web/src/app/ui/Toast.tsx:21` | Keep one toast host, or port it as one submodel. Foldkit messages reach that host through the bridge. |
| Assistant | `web/src/app/assistant/AssistantHost.tsx:42` | Mount one authenticated assistant subtree above page portals. Sidebar actions use that same context. |
| Header/presence slots | `web/src/app/Shell.tsx:45`, `web/src/app/Shell.tsx:190` | Preserve providers and forward publications with the active route lifetime. |

- `SentryHost` shares the existing React auth query in 3A1. Remove that query when Foldkit becomes session owner in 3A2. [agreed]
- React errors use existing `ErrorBoundary` behavior. Foldkit runtime failures use its `crash` callback and the same reporting policy. [proposal]
- Keep `ReportProblemHost` and `NewVersionNotice` once in the application-level React subtree for the first slice. [proposal]
- Their later transfer must remove their old listeners in the same change. Sources: `reportProblem.tsx:24`, `NewVersionNotice.tsx:17`. [proposal]
- Those two paths are under `web/src/app/feedback/` and `web/src/app/ui/`, respectively.
- Public and share portals receive no authenticated-only context or private hosts, even when session inspection finds a user. [proposal]
- Their optional identity projection preserves signed-in share collaboration without granting private-route access. [proposal]

### React Router hooks

- Low-level `Router` only provides navigation and location contexts. It need not listen to history or match routes. [verified]
- Source: `node_modules/react-router/dist/development/chunk-HHGH3NKS.js:9894`.
- Keep `useNavigate`, `Link`, `useLocation`, and `useSearchParams` under this controlled provider. [proposal]
- Its `push`, `replace`, and `go` methods send typed requests to Foldkit. They never write history directly. [proposal]
- `createHref` returns a real URL. Modified clicks, new tabs, and copied links must still work. [proposal]
- React `Link` prevents default for an ordinary click. Foldkit's document listener ignores an already-prevented event. [verified]
- Sources: `node_modules/react-router/dist/development/chunk-7XGYIT3M.js:660`, `node_modules/foldkit/dist/runtime/browserListeners.js:23`.
- `useParams` does not work from `Router` alone. It reads the last matched route, not the location string. [verified]
- Source: `node_modules/react-router/dist/development/chunk-HHGH3NKS.js:7225`.
- Replace these calls with typed route props or the island's route-input context. Do not fabricate `UNSAFE_RouteContext`. [proposal]
- Include PageView, PageContent, SpaceHome, FolderView, GraphPage, SpaceSettingsPage, SharedPageView, AcceptInviteView, and OutlinePanel in that audit. [proposal]
- Sources include `web/src/app/routes/PageContent.tsx:53` and `web/src/app/outline/OutlinePanel.tsx:131`.
- Replace `Outlet` with explicit children or a child slot. Remove `Routes` and `Route` from application route assembly. [agreed]
- Existing data-driven navigation, such as GuestGate and RootRedirect, may still request navigation through the controlled Router in 3A1. [agreed]
- Such requests do not match routes or write history. Root aliases and public-host route selection belong to Foldkit. [agreed]
- Keep the selected React component lazy where it is lazy today. Sources: `web/src/app/App.tsx:33`, `web/src/app/Shell.tsx:194`. [proposal]
- Replace route-pattern copies in `useActivePageId`, `useActiveFolderPath`, and AssistantPanel with the root's parsed route. [proposal]
- Sources: `web/src/app/hooks.ts:84`, `web/src/app/assistant/AssistantPanel.tsx:5`.
- Review relative navigation before shipping. With no matched React routes, route-relative resolution has no route hierarchy. [inference]
- Current named call sites use absolute destinations or query-only updates; verify each retained caller rather than promising arbitrary compatibility. [proposal]
- Search-only updates must retain the current pathname. Source: `node_modules/react-router/dist/development/chunk-7XGYIT3M.js:732`. [verified]

### Existing editor roots stay until stage 5

- CodeMirror already has independent React roots and four MemoryRouter wrappers. They do not inherit the application provider tree. [verified]
- Sources: `web/src/editor/react-host.ts:12`, `web/src/editor/html-widget.tsx:54`, `web/src/editor/pagetree-widget.tsx:45`.
- Other wrappers are `web/src/editor/details-widget.tsx:141` and `web/src/editor/link-preview.tsx:206`. [verified]
- Keep those implementations and their current local contexts unchanged in stage 3. Their hosting moves in stage 5. [agreed]
- They are retained feature internals. They do not own the browser URL or introduce another application route table. [verified/inference]
- Do not claim that there is only one React root anywhere in the document. There is one new application island root. [agreed]
- Preserve deferred cleanup during React commits. Source: `web/src/editor/react-host.ts:1`. [agreed]
- The new Foldkit document link listener can still affect widget events. Browser regression checks remain necessary in 3A1. [inference]
- Keep the current widget click, source-reveal, preview, and navigation outcomes. Report a newly observed regression without widening the port silently. [agreed]

## Foldkit owns the complete URL

### Route inventory and precedence

| Priority or route | Root decision | Rendering after the first slice |
|---|---|---|
| `/share/:token`, `/share/:token/p/:pageId` | Select share mode before auth and host-site mode. | SharedPageView island. |
| `/invite/:token` | Select invite mode before auth and host-site mode. | AcceptInviteView island. |
| Host-site `/`, `/p/:id` | Use the server-provided host slug. | PublicSiteLoader/PublicSiteView island. |
| Host-site `/public/:space/*`, `/s/:space`, `/s/:space/p/:id` | Apply existing same-space redirects; preserve query/hash where current code does. | Root navigation Command. |
| Other host-site paths | Apply the existing home redirect. | Root navigation Command. |
| Main-host `/public/:space`, `/public/:space/p/:id` | Public policy, outside the private auth gate. | PublicSiteLoader/PublicSiteView island. |
| Main-host `/public` or unmatched public suffix | Existing public-not-public result. | PublicNotPublic island. |
| `/` | Load accessible spaces; choose valid remembered space, first space, onboarding, or NoSpace. | Root redirect or retained onboarding/NoSpace island. |
| `/import/:jobId` | Authenticated import report. | Native report submodel. |
| `/s/:space` | Authenticated shell and home. | React home island, then native home in 3E. |
| `/s/:space/p/:id` | Authenticated shell and page. | PageView/PageContent island. |
| `/s/:space/d/*` | Authenticated shell and folder. | React folder island, then native folder in 3E. |
| `/s/:space/graph` | Authenticated shell and graph. | Lazy GraphPage island. |
| `/s/:space/settings` | Authenticated shell and settings. | Lazy SpaceSettingsPage island. |
| `/admin/access`, `/admin/assistant` | Authenticated, outside the space shell. Existing feature guards still apply. | AccessAdmin and AssistantAnalytics islands. |
| `/trash` | Authenticated, server-scoped permissions. | Native trash submodel. |
| `/login` after authentication | Replace with `/`. | Root navigation Command. |
| `/oauth/consent` | Authenticated, preserve signed request query. | OAuthConsent island. |
| `/admin/users`, `/admin/spaces` | Replace with `/admin/access?tab=people` or `?tab=spaces`. | Root navigation Command. |
| Private catch-all | Existing NotFound result. | NotFound island. |

- Route table evidence: `web/src/app/App.tsx:103`, `web/src/app/App.tsx:143`, `web/src/app/public/PublicSiteRoutes.tsx:28`. [verified]
- Root-space choice evidence: `web/src/app/routes/RootRedirect.tsx:27`. [verified]
- Preserve unmatched share/invite prefix behavior outside the login gate. Do not let private catch-all handling claim those paths. [proposal]
- Existing share/invite trees have no fallback element. A new public error page would be a separate visible change. [verified]
- Sources: `web/src/app/App.tsx:109`, `web/src/app/App.tsx:121`.
- Preserve existing redirect URLs. Removing live bookmarks is not authorized by the no-new-compatibility rule. [proposal]
- Use a tagged route union and installed `Route` parsers. Keep raw search/hash alongside parsed route data. [proposal]
- `rest` and `restString` require a nonempty tail. Add an explicit empty-tail case for existing `d/*` behavior. [verified/proposal]
- Check encoded slash, Unicode, trailing slash, and empty wildcard behavior against the current browser before accepting parity. [proposal]
- Source: `node_modules/foldkit/dist/route/parser.d.ts:137`, `node_modules/foldkit/dist/route/parser.d.ts:159`.
- Foldkit's literal parser is case-sensitive and receives raw path segments. React Router decodes paths and defaults to case-insensitive matching. [verified]
- Sources: `node_modules/foldkit/dist/route/parser.js:22`, `:403`; `node_modules/react-router/dist/development/chunk-HHGH3NKS.js:774`, `:844`.
- Preserve current prefix-branch checks separately from route matching. Decode dynamic segments once and encode them when building URLs. [proposal]
- Preserve literal matching behavior within each branch. Library defaults must not silently redefine accepted bookmarks. [proposal]

### Navigation state is part of the contract

- `PageContent` reads `location.state.startEditing`, then clears it with replacement navigation. [verified]
- `BasePageView` reads and clears `sotaiConfigureBase`. A new Base sets that state. [verified]
- Sources: `web/src/app/routes/PageContent.tsx:63`, `web/src/bases/BasePageView.tsx:72`, `web/src/bases/NewBaseDialog.tsx:87`.
- `Navigation.pushUrl` and `replaceUrl` write an empty history state. They cannot preserve these behaviors unchanged. [verified]
- Source: `node_modules/foldkit/dist/navigation/index.js:4`.
- Define one application navigation Command with push, replace, and history-delta requests. [proposal]
- Its browser service writes URL plus validated application history state, then returns the observed location to the root. [proposal]
- Foldkit's configured `onUrlChange` handles browser Back/Forward. Its browser adapter also reads the corresponding history state. [proposal]
- Do not also synthesize a second navigation event for a successful push/replace result. One request causes one root transition. [proposal]
- Preserve supported state fields and their one-shot clearing. Avoid putting arbitrary component values into history or Ports. [proposal]
- `navigate(-1)` is used by conversation details. Source: `web/src/app/admin/assistant/ConversationView.tsx:161`. [verified]
- Full-page OAuth/SSO redirects and downloads remain browser operations, requested through the same navigation service where app code initiates them. [proposal]
- The external auth library may perform its own document redirect; it must not become a second SPA route owner. [proposal]
- Bring direct SPA history writes into the service: SSO error cleanup and offline page-ID replacement. [proposal]
- Sources: `web/src/app/auth/LoginScreen.tsx:34`, `web/src/app/offline/syncEngine.ts:152`.
- Preserve offline handoff order: room acknowledgement precedes cache identity change and route replacement. [proposal]
- Source: `web/src/app/offline/syncEngine.ts:134`.

### Links, metadata, and route lifetimes

- Native Foldkit anchors should use real hrefs and the root's delegated routing listener. [proposal]
- Remove report/trash link Commands that would duplicate that listener, or consume the event synchronously with tested modifier handling. [proposal]
- Prefer the first option. It uses the installed listener's target, download, modifier, and default-prevented checks. [proposal]
- Sources: `web/src/app/trash/page/view.ts:17`, `node_modules/foldkit/dist/html/index.js:89`, `node_modules/foldkit/dist/runtime/browserListeners.js:23`.
- Same-origin API/file URLs must load as documents or downloads. The SPA listener must not route them to NotFound. [proposal]
- Hash-only links need existing scroll behavior. A history write alone does not prove that scrolling occurs. [proposal]
- Page identity changes end page islands. Query/hash changes update inputs without destroying a live editor or table. [proposal]
- A local-to-server page-ID handoff uses its existing acknowledgement path before retiring the old page lifetime. [proposal]
- Public home/page changes keep the site island alive, preserving search and Ask drafts. [proposal]
- Source: `web/src/app/public/PublicSiteRoutes.tsx:47`.
- Foldkit application views own document title. React title setters must publish metadata instead of competing with the root. [proposal]
- Sources: `node_modules/foldkit/dist/runtime/makeApplication.d.ts:52`, `web/src/app/hooks.ts:70`, `web/src/app/public/PublicSiteView.tsx:60`.
- Include public title, canonical/OG policy, language, and stylesheet cleanup in that handoff. Preserve server-injected public metadata. [proposal]
- The public CSS resource can stay inside its island. Only one owner writes each document field. [proposal]
- Sources: `web/src/app/public/PublicSiteView.tsx:69`, `node_modules/foldkit/dist/runtime/documentMetadata.js:113`.

## Session and identity

### 3A1 retains the React auth owner

- Keep AuthProvider's query, unauthorized listener, logout mutation, analytics, profile-language effect, and guest gate unchanged. [agreed]
- Sources: `web/src/app/auth/AuthProvider.tsx:83`, `:106`, `:125`, `:151`.
- Keep the existing auth-cache consumers and writers in this slice. Replace them together in 3A2. [agreed]
- Add an authenticated child reporter. It reads `useAuth` and sends an inbound Foldkit Port message. [proposal]
- Include a private-branch lifetime, reporter lifetime, subject ID, admin status, and `loggingOut`. Send no credentials or callbacks. [proposal]
- Native report/trash mount only for an active private branch with a current positive projection and `loggingOut: false`. [proposal]
- Unknown auth, guest/error output, reporter unmount, and logout-pending state withdraw that projection. [proposal]
- A change of subject ends the old native child lifetime, even when the route remains unchanged. [proposal]
- The projection is not a second session owner. It cannot sign in, sign out, refetch auth, or manufacture a guest result. [agreed]
- Native API failures use the existing unauthorized event. AuthProvider remains its only auth-gate listener in 3A1. [agreed]
- Preserve the old hosts' logout and unmount disposal guarantees for native children. [agreed]
- Sources: `web/src/app/onboarding/ImportReportHost.tsx:19`, `web/src/app/fk/FoldkitHost.tsx:46`.
- Reporter cleanup and callbacks carry their lifetime. An old withdrawal cannot close a newer reporter's native route. [proposal]
- Keep the auth provider, reporter, assistant, and notification host stable across private routes, including report and trash. [proposal]
- Use a visible gate target for AuthProvider's loading, login, and error output. A hidden provider root must not hide these screens. [proposal]
- Public/share/invite targets are outside that gate. Leaving the private branch withdraws the native projection. [proposal]
- The bridge must retire native visibility and work when that projection ends; queuing a Port message alone is not teardown evidence. [proposal]
- Foldkit can defer message draining, and Mount cleanup is asynchronous. Test the two-renderer transition before accepting the split. [verified/proposal]
- Sources: `node_modules/foldkit/dist/runtime/messageQueue.js:35`, `node_modules/foldkit/dist/mount/index.d.ts:143`.
- If preserving the gate requires changing AuthProvider's behavior, stop that change and return the concrete boundary conflict to the coordinator. [agreed]

### 3A2 introduces one Foldkit session state machine

- Keep the existing Better Auth client and `/api/auth/state` contract. Do not introduce another auth package. [proposal]
- Model checking, guest, authenticated, retiring, and failed states explicitly. Public route selection remains independent of that gate. [proposal]
- Use one session request owner, including on public routes. Sentry already requests auth state there today. [proposal]
- Source: `web/src/sentry/SentryHost.tsx:7`.
- Preserve login, first-account, demo, SSO error, connection-error, and retry screens as React views with supplied state/actions. [proposal]
- A successful login asks the root to refresh session state. A retained login screen does not create an auth query. [proposal]
- Preserve the landed URL throughout login. Keep the published-space probe and `signin` opt-out. [proposal]
- Preserve query/hash when redirecting a guest to a public page. Remove `signin` after successful authentication. [proposal]
- Source: `web/src/app/auth/AuthProvider.tsx:170`.

| Remaining auth access today | Required takeover edit |
|---|---|
| `SentryHost.tsx:13`, `collabIdentity.ts:110` | Read the root session projection. Preserve the optional-session three-state result. |
| `DemoBanner.tsx:14`, `AgentDemoNote.tsx:14`, `tokens/ApiTokensModal.tsx:136` | Read supplied auth metadata; remove disabled auth-cache readers too. |
| `invites/AcceptInviteView.tsx:38`, `:58`, `:67`, `:74` | Root owns session refresh, accepted identity, and logout. Invite actions report typed results. |
| `onboarding/Hint.tsx:13` | Report the confirmed user preference result to the root. |
| `auth/SettingsDialog.tsx:144`, `:244` | Request root session refresh after profile changes. |
| `sidebar/CreateSpaceDialog.tsx:18` | Request root membership refresh after creation. |

- All table paths are under `web/src/app/`, except SentryHost under `web/src/sentry/`. [verified]
- Search for every `['auth', 'state']` reader and writer before landing 3A2. Do not leave a hidden second owner. [proposal]
- AuthContext contains the confirmed user, memberships, logout action, and loggingOut state. It performs no IO. [proposal]
- Same-user profile refresh need not destroy page drafts. A different principal or lost session must retire them. [proposal]

### 3A2: 401, logout, and identity change order

1. Receive an unauthorized signal, logout action, or confirmed different identity with its originating generation.
2. Reject stale signals. Mark the active private lifetime retired and remove its visible slots.
3. Stop private subscriptions, request scopes, assistant/page islands, and shell activity. Clear private submodels and header publications.
4. Cancel and clear the old QueryClient. Retire its callbacks and detach it permanently.
5. Wait for teardown completion where an old producer can still write or read mutable session resources.
6. Complete sign-out when requested, then re-read authoritative auth state. A failed sign-out must not invent a guest session.
7. Allocate a new client and identity generation before mounting another principal's islands.

- Key the React provider subtree by identity generation. Changing its QueryClient prop alone is not the disposal contract. [proposal]
- The order above is proposed. Existing explicit logout clears QueryClient on settlement. [proposal/verified]
- Source: `web/src/app/auth/AuthProvider.tsx:125`.
- `cancelQueries` cancels queries. `clear` removes query and mutation caches; it does not recall a committed server write. [verified/inference]
- Sources: `node_modules/@tanstack/query-core/src/queryClient.ts:276`, `node_modules/@tanstack/query-core/src/queryClient.ts:632`.
- Capture the QueryClient and generation when work starts. A late callback must never look up the replacement client's handle. [proposal]
- Drop late navigation, toast, header, presence, and mutation-result callbacks after their owner retires. [proposal]
- Reset private toast content too. Clearing only page data can leave a previous user's title in a toast. [proposal]
- A 403 stays a feature access refusal. A public/share-token failure must not eject an unrelated private session. [proposal]
- Existing public request code already avoids the global unauthorized event. Source: `web/src/app/api.ts:277`. [verified]
- Current unauthorized emitters are unversioned DOM events. Listener cleanup alone cannot distinguish an old request's late 401. [inference]
- Stamp authenticated request/stream signals with their starting generation. Cover every emitter, not only `api.request`. [proposal]
- Sources: `web/src/app/api.ts:262`, `web/src/app/assistant/stream.ts:121`, `web/src/app/export/pageExport.ts:195`.
- BoardCanvas also emits the event directly at `web/src/diagrams/BoardCanvas.tsx:206`. [verified]
- One root Subscription consumes those signals. Remove AuthProvider's old listener. [proposal]
- Do not clear durable Yjs or offline data as a cache-reset shortcut. Source: `docs/HANDOFF.md:702`. [proposal]

### Shared server reads while islands remain

- 3A1 keeps the existing shared client and its invalidation behavior. Identity-scoped client replacement starts in 3A2. [agreed]

- Keep existing shared keys for spaces, trees, pages, stars, node access, notifications, comments, properties, and tags. [proposal]
- Provide QueryClient through one Effect service for migrated consumers. Use QueryObserver subscriptions and the same invalidation methods. [proposal]
- QueryObserver can subscribe, fetch, maintain timers, and destroy itself on unsubscribe. [verified]
- Source: `node_modules/@tanstack/query-core/src/queryObserver.ts:95`.
- Preserve one polling owner per shared key. Do not add a Foldkit timer beside an active React poll. [proposal]
- Preserve cache invalidation from island writes. FolderActions currently invalidates the whole client after a successful write. [verified]
- Source: `web/src/app/FolderActions.tsx:32`.
- New `SpacePages` decoders remain the read boundary. Reuse them when the shared cache service fetches these endpoints. [proposal]
- Do not let a raw React fetch overwrite decoded shared data with an incompatible shape. Unify shared-key fetch options. [proposal]
- Sources: `web/src/app/fk/api/spacePages.ts:61`, `web/src/app/fk/api/spacePages.ts:75`.
- Keep explicit fresh reads where current mutations require them, such as choosing a creation parent and appending a new sibling. [proposal]
- These are deliberate mutation reads, not another background cache. Source: `web/src/app/sidebar/Sidebar.tsx:128`. [verified]

## Sockets and subscriptions

- 3A1 keeps NotificationsHost, AssistantHost, and OfflineRuntime mounted once at their existing route scopes. [agreed]
- 3A2 transfers `/events` and offline activity startup with the session owner. Remove each old owner in that same slice. [agreed]

| Concern | Transfer or retain | Scope and release |
|---|---|---|
| Browser URL listeners | Foldkit routing in 3A1 | Application lifetime. Remove BrowserRouter and direct SPA writers. |
| Unauthorized signals | Foldkit Subscription in 3A2 | One root listener; each event carries the request generation. |
| `/events` | Foldkit Subscription in 3A2 | One connection for an authenticated private application lifetime. Route changes keep it alive. |
| Event reconnect timers | Same subscription as `/events` | Abort clears the timer and closes the socket. Never add a second reconnect loop. |
| Notification feed | Shared cache initially; native notifications submodel by 3C | One loader, focus fallback, pagination, read state, and action owner. |
| Tree refresh scheduling | Existing shared cache functions through root Commands | Keep jitter/coalescing and clear pending timers on retirement. |
| Timer/property/comment frames | Existing feature stores through the event dispatcher | These consumers do not open another `/events` connection. |
| Connectivity and offline sync startup | Foldkit ManagedResource in 3A2 | Preserve current authenticated space-shell scope initially. Strengthen stop before claiming release. |
| Assistant run stream and adoption poll | Persistent React assistant island | Keep alive across private page/space routes. End on leaving the private branch or identity retirement. |
| Public Ask stream | PublicSiteView island | Preserve site-level lifetime across home/page navigation. End when that site lifetime ends. |
| Document/board/table `/collab` | Existing feature islands | One existing room owner per mounted page; no replacement global Y.Doc. |
| Offline headless flush sockets | Existing offline engine | Engine owns them. Keep its open-session exclusion and server-acknowledgement rules. |
| Shell shortcuts and search events | Foldkit Subscriptions in 3B | Space-shell lifetime. Remove React shell listeners in the same slice. |
| Resize drag listeners/cursor | Foldkit scoped Subscription or Mount in 3B | Only while dragging. Clear cursor and selection effects on cancel, logout, and unmount. |
| Theme/locale changes | One root Subscription per existing store | Supply view inputs and island projections. Do not recreate either singleton. |
| Release checks and report-problem events | Retain the single utility island in 3A1 | Transfer later with that feature; do not duplicate its timers/listeners. |

- `NotificationsHost` handles feed, tree, timer, properties, and comment refresh on one socket. [verified]
- Source: `web/src/app/notifications/NotificationsHost.tsx:29`.
- Reopen refreshes all those consumers. The first connection does not repeat the initial feed load. [verified]
- Sources: `web/src/app/notifications/NotificationsHost.tsx:39`, `web/src/app/notifications/socket.ts:13`.
- Notification reconnect delays are 1500, 3000, 5000, and 10000 milliseconds. Source: `notifications/socket.ts:22`. [verified]
- Decode known frame shapes. Ignore malformed/unknown frames without granting access or crashing the runtime. [proposal]
- Treat `/events` close 4401 as a session recheck signal. Do not reconnect indefinitely under a retired identity. [proposal]
- Sources: `server/notifications/socket.ts:69`, `server/auth/liveConnections.ts:14`.
- A page-room 4403 belongs to that page's access state, not automatically to global logout. [proposal]
- Source: `server/collab.ts:2180`.
- Use either a scoped connection Subscription or a ManagedResource plus reader, never two socket constructors. [proposal]
- A Subscription is sufficient for `/events`: existing consumers only receive frames. No Command needs to send on that socket. [inference]
- ManagedResource is appropriate for the shared client/activity bundle that Commands must access. [proposal]
- Its dependencies must include identity generation, not the current page ID. [proposal]
- Sources: `node_modules/foldkit/dist/subscription/subscription.d.ts:99`, `node_modules/foldkit/dist/managedResource/managedResource.d.ts:124`.

### Offline teardown belongs to 3A2

- `startSyncEngine` sets a module-global QueryClient. Its stop function removes listeners/timers and clears that pointer. [verified]
- It does not abort or await `inFlight`; `again` can schedule more work after that promise settles. [verified]
- Sources: `web/src/app/offline/syncEngine.ts:64`, `web/src/app/offline/syncEngine.ts:259`, `web/src/app/offline/syncEngine.ts:309`.
- A ManagedResource wrapper around this stop function would not establish session isolation. [inference]
- Give each run a captured lifetime, client, cancellation signal, and awaited shutdown. Remove the mutable cross-session client lookup. [proposal]
- Keep durable pending edits until existing acknowledgement rules permit removal. Cancellation does not mean successful synchronization. [proposal]
- This is an internal lifecycle change required by takeover, not a replacement sync protocol. [proposal]
- Durable records also lack a user ID: `LocalPage` and `DirtyDoc` are keyed by page identity. [verified]
- Sources: `web/src/app/offline/localPages.ts:27`, `web/src/app/offline/dirtyDocs.ts:19`.
- Stopping an active run therefore does not settle ownership of pending work after another user signs in. [inference]
- Do not add a data migration, erase records, or claim that replacing QueryClient solves that problem. [agreed]
- Durable per-user ownership is excluded from stage 3. The coordinator will ask the operator to track a separate design. [agreed]

## Import report, trash, SpaceHome, and FolderView

### Convert the existing native pages to submodels

- Keep their models, update logic, API services, and independent behavior cases. Replace their hosting boundary. [proposal]
- Remove `ImportReportHost`, `TrashHost`, `FoldkitHost`, and per-route `makeElement` startup from the shipped path. [proposal]
- Sources: `web/src/app/onboarding/importReport/program.ts:13`, `web/src/app/trash/page/program.ts:20`, `web/src/app/fk/FoldkitHost.tsx:32`.
- Compose views with `Submodel.defineView` and `h.submodel`; give each location a stable, unique slot ID. [proposal]
- Fold child updates with `Update.foldChild` or `foldChildAt`; lift subscriptions and managed resources with their installed helpers. [proposal]
- Sources: `node_modules/foldkit/dist/html/submodel.d.ts:61`, `node_modules/foldkit/dist/update/update.d.ts:293`.
- Additional sources: `node_modules/foldkit/dist/subscription/subscription.d.ts:222`, `node_modules/foldkit/dist/managedResource/managedResource.d.ts:130`.
- Root route, locale, search, and session messages replace the old inbound host Ports. [proposal]
- Child navigation, toast, and invalidation requests become parent OutMessages or shared service Commands. [proposal]
- Do not keep an in-process Port round-trip that exists only because the old host needed it. [proposal]
- Report polling runs only for the active report lifetime. Trash focus refresh runs only for the active trash lifetime. [proposal]
- Sources: `web/src/app/onboarding/importReport/subscriptions.ts:7`, `web/src/app/trash/page/subscriptions.ts:6`.
- A removed submodel does not automatically cancel every Command. Runtime disposal formerly stopped the whole child program. [inference]
- Preserve that guarantee with scoped read cancellation and parent lifetime tags on every lifted result. [proposal]
- Test leave/re-enter of the same route. A reset child counter alone can match a previous lifetime's late result. [proposal]
- Source: `node_modules/foldkit/dist/runtime/hostConnector.d.ts:36`; child composition does not dispose that root runtime.

### Absorb the home and folder failure contracts

| Failure group | Planned behavior and boundary |
|---|---|
| SH-01 to SH-04 | Resolve `index.md`; only its 404 starts tree fallback. Reuse root-home selection and synthetic-root handling. |
| SH-05 to SH-09 | Preserve access/error distinctions, malformed-response checks, optional metadata independence, and stale-lifetime rejection. |
| SH-10 | Mount `PageContent` with the resolved ID. Keep `/s/:space` in the address bar. |
| SH-11 to SH-13 | Reuse folder listing semantics; optional import report link cannot block the selected page or listing. |
| FV-01 to FV-07 | Share the tree cache, select the full folder path, publish correct metadata, and preserve navigation/access outcomes. |
| FV-08 to FV-11 | Preserve ordering, duplicate-title labels, all page-kind icons, root-only template filtering, and responsive theme behavior. |
| FV-12 to FV-18 | Keep FolderActions and dialogs as an island first. Preserve node authorization, parent IDs, confirmations, errors, and invalidation. |

- Ground truth: `docs/foldkit/space-home-failures.md:7`, `docs/foldkit/folder-view-failures.md:8`. [verified]
- Native listings must not copy permissions from the space role when current controls use node authorization. [proposal]
- Source: `web/src/app/FolderActions.tsx:17`.
- Reuse `findSpaceRootPage`, `getTopLevelNodes`, `excludeTemplatesFolder`, `findNodeByPath`, and `treeNodeDisplayTitle`. [proposal]
- Sources: `web/src/app/routes/SpaceHome.tsx:49`, `web/src/app/routes/FolderView.tsx:109`.
- A home-page content island must receive resolved page identity separately from URL params. The URL has no `:id` there. [proposal]
- Native folder headers publish no real page ID. They must not enable page star, history, or file actions. [proposal]
- Source: `web/src/app/header/Header.tsx:29`.
- A route-lifetime tag accompanies header/presence cleanup. An old island's null publication must not clear the new header. [proposal]

## Shipping slices inside stage 3

| Slice | Result that ships | Exit evidence |
|---|---|---|
| 3A1: root and routing | Foldkit owns all routes and URL writes. One application portal tree retains AuthProvider and existing global React hosts. Report/trash become submodels. | All-route browser traversal, provider/gate parity, native child disposal, history state, and no duplicate hosts. |
| 3A2: session and global lifetimes | Foldkit takes auth ownership, replaces auth-cache access, stamps identity generations, and owns `/events` plus offline activity startup. | Session teardown order, late callbacks, cache isolation, one connection, and offline stop-and-wait. Durable ownership is excluded. |
| 3B: shell frame | Native layout, header frame, breadcrumbs, sidebar frame, collapse/mobile drawer, resize, shortcuts, title and presence projections. | Desktop/phone layout, focus, keyboard, width persistence, one header action set, stable editor island. |
| 3C: navigation sections | Native space switcher, stars, tags, recents state, notification bell/feed, and shell triggers. Existing feature dialogs remain islands. | Stars rollback, unread state, access decisions, query invalidation, recents validation, tag search, cross-space behavior. |
| 3D: page tree | Native tree and rows, expand/reveal, active state, drag/reorder, create/upload/template actions, and refresh ownership. | Tree failure list, real cross-tab changes, offline merge, keyboard/drag behavior, server-denied actions. |
| 3E: home and folder | Native SpaceHome and FolderView with retained page renderer and FolderActions islands. | SH-01 to SH-13 and FV-01 to FV-18; old React route tests replaced through independent ownership. |
| 3F: close stage 3 | Remove obsolete root/shell code and temporary bridge paths; retain the one island boundary needed by later stages. | Combined relevant gates, type/build checks, browser review, cleanup receipts, and hand-off update. |

- Each slice leaves one shipping implementation for each part. No runtime flag chooses between old and new roots. [proposal]
- 3A1 is the smallest root takeover. It keeps auth and global React lifetimes intact. [agreed]
- 3A2 then transfers those lifetimes. Neither slice also ports the tree, header controls, or editor. [agreed]
- “All routes as islands” means all retained React routes. Re-wrapping report/trash would preserve the stopgaps that stage 3 removes. [proposal]
- The React shell in 3A1 is a renderer with explicit children and inputs. The shared React tree supplies its controlled Router and auth. [agreed]
- It does not mount another Router, AuthProvider, notification host, or assistant host. [agreed]
- 3B can retain page-specific history, share, export, timer, and access controls as islands. They are feature controls. [proposal]
- Header grouping, breadcrumbs, collapse/search controls, presence display, and action lifetime belong to the native shell. [proposal]
- Keep QuickSwitcher as a dialog island initially. Its shell trigger and recents owner move; search and saved-search logic can remain. [proposal]
- A complete native search-dialog port is a separate slice if the coordinator includes it. The app must retain every current action meanwhile. [proposal]
- Scope evidence: `web/src/app/switcher/QuickSwitcher.tsx:58`, `web/src/app/switcher/QuickSwitcher.tsx:103`.

### What 3A1 must contain before it can ship

1. Freeze `stage3a1-failures.md` and assign its independent acceptance author before product implementation.
2. Build the single application Mount/portal tree and controlled Router. Keep existing QueryClient, settings, toast, and utility hosts.
3. Transfer every route branch and alias, public-host selection, typed parameters, and state-bearing URL writes.
4. Keep AuthProvider unchanged. Add the read-only reporter, visible auth-gate target, and native child lifecycle binding.
5. Keep NotificationsHost, AssistantHost, and OfflineRuntime once, at their current scopes. Do not transfer their lifetimes yet.
6. Lift report and trash into the root. Remove their hosts, child runtimes, and duplicate link-dispatch paths.
7. Adapt application metadata and child/header slots. Keep existing editor-private roots and MemoryRouters unchanged.
8. Prove route/provider/gate parity in the browser. No new native feature or shell visual port belongs in this slice.

### What 3A2 adds

1. Transfer session state and every auth-cache reader/writer to Foldkit in one change.
2. Introduce generation-stamped unauthorized handling, resource retirement, and identity-scoped QueryClient replacement.
3. Transfer `/events` and offline activity startup. Remove their old React owners.
4. Give offline sync an awaited stop contract with a captured run lifetime and client.
5. Prove teardown, reconnect, late-result, and account-change behavior. State the durable offline ownership exclusion in release notes.

### Shell details that must survive

| Area | Required behavior | Evidence |
|---|---|---|
| Shortcuts | Cmd/Ctrl+K works in inputs; Cmd/Ctrl+B respects editors; Alt+T uses capture and `code`. | `web/src/app/Shell.tsx:103` |
| Drawer | Desktop collapse persists; phone drawer starts closed and closes on pathname navigation. | `web/src/app/Shell.tsx:66`, `:147` |
| Resize | Width 220–520, default 280; arrows step 16; Home/End and double-click remain. | `web/src/app/sidebar/sidebarWidth.ts:2`, `SidebarResizeHandle.tsx:66` |
| Layout | Keep the main scroller, min-size constraints, viewport-based dialogs, and header stacking. | `web/src/app/Shell.tsx:183`, `web/src/app/sidebar/Sidebar.tsx:223`, `web/src/app/header/Header.tsx:84` |
| Tree | Preserve root filters, local pages, per-space expansion, reveal-after-load, active folder, and move/reorder rules. | `web/src/app/sidebar/PageTree.tsx:50`, `:64`, `:114` |
| Tree refresh | Keep focus fallback, visible 30-second poll, and jittered event invalidation. | `web/src/app/sidebar/PageTree.tsx:27`, `web/src/app/sidebar/treeLive.ts:26` |
| Stars | Shared page/space state, optimistic change, rollback, and denied/deleted targets remain. | `web/src/app/stars.ts:43`, `web/src/app/sidebar/StarredSection.tsx:81` |
| Recents | Cross-space, deduplicated, capped at 15, validated before display. | `web/src/app/recents.ts:12`, `web/src/app/switcher/QuickSwitcher.tsx:103` |
| Tags | Keep per-space open/expanded state, hierarchy, rename permissions, and search-query formatting. | `web/src/app/sidebar/TagsSection.tsx:27`, `web/src/app/sidebar/Sidebar.tsx:491` |
| Header actions | Preserve page-kind/role gates and separate keys for desktop/mobile controls. | `web/src/app/header/Header.tsx:147` |
| Properties slot | Page controls retain the header target and React context across portal placement. | `web/src/app/Shell.tsx:76`, `web/src/app/header/Header.tsx:121` |

## Independent verification design

### Scenes and stories

- Foldkit 0.168 Scene accepts `update` and `view`. It has no `routing` option or `Navigation.changedUrl`. [verified]
- Source: `node_modules/foldkit/dist/test/scene.d.ts:488` and its exported definitions.
- Use accessible names, `inside`, `role`, exact Command instances, explicit result messages, and `Command.expectNone`. [proposal]
- Current local examples already follow that style: `web/src/app/onboarding/importReport/scene.test.ts:18`. [verified]
- Assert link hrefs. Test `onUrlRequest` messages separately through the root update. Do not fake a browser URL assertion. [proposal]
- For a button that requests navigation, click the button and resolve the exact navigation Command. [proposal]
- Account for Mounts with `Mount.resolve`, `Mount.expectExact`, and `Mount.expectEnded`. Scene does not execute React DOM. [proposal]
- Source: `node_modules/foldkit/dist/test/scene.d.ts:191`.
- Supply the real init output or an explicit boot message. `given(model)` alone does not execute init. [proposal]
- Freeze failure cases first. The implementer does not author the checks that gate these changes. [proposal]

| Case group | Scene/story evidence | Browser evidence still required |
|---|---|---|
| Route table | Exact parsed route, public/private selection, redirects, hrefs, state-bearing Command arguments. | Direct URL, reload, Back/Forward, real history state, hash/row links, host mode. |
| Provider boundary | Correct island descriptors and lifecycle messages. | Shared application contexts, retained widget regressions, lazy failures, modal focus, portals. |
| Auth projection in 3A1 | Unknown/withdrawn reports cannot admit native children; stale reporter messages are ignored. | Existing login/logout behavior; native report/trash disappear with the auth gate. |
| Identity in 3A2 | Late old-generation results ignored; private models cleared; teardown acknowledgement precedes new mount. | Real 401/logout/login-as-other, old callbacks, no private text flash, closed connections. |
| Event lifetime | One start per generation; route changes keep dependencies; reconnect maps to all invalidations. | Count `/events` connections and reconnects; check tree/timer/property/comment updates. |
| Native shell | Toggle/drawer/width state, accessible controls, role gates, active rows, search requests. | Shortcuts in CodeMirror, drag, focus restoration, scrolling, phone layout, theme. |
| Home/folder | All SH/FV transitions and view states; correct PageContent/FolderActions descriptors. | Existing editor/access actions and real authorization outcomes. |
| Child lifetime | Report/trash unmount, re-entry, polling, late response, and old mutation callbacks. | Actual abort, detached DOM, native dialog teardown, no duplicate navigation. |

### Proposed scene shape

- This is a design sketch, not a compiled test. The names belong to the proposed shell module. [proposal]
- Use a shell submodel scene so unrelated root Mounts do not hide the assertion under generic test helpers. [proposal]

```ts
scene(
  { update: Shell.update, view: Shell.view },
  given(shellWithOnePage),
  inside(
    role('navigation', { name: 'Pages' }),
    expect(role('link', { name: 'Guide' }))
      .toHaveAttr('href', '/s/acme/p/guide'),
  ),
  click(role('button', { name: 'Hide sidebar' })),
  Command.resolveAllExact([
    SaveSidebarCollapsed({ collapsed: true }),
    Message.SavedSidebarCollapsed(),
  ]),
  expect(role('button', { name: 'Show sidebar' })).toExist(),
  Command.expectNone(),
)
```

- A separate root story supplies the request for `/s/acme/p/guide` and checks `Navigate` with URL, mode, and state. [proposal]
- A real browser follows that link and checks the address, loaded page, and exactly one history entry. [proposal]
- Do not click a bare anchor in Scene and pretend that Foldkit's document-level routing listener ran there. [proposal]

### Existing gates and their limits

| Existing command | Takeover coverage | Limit |
|---|---|---|
| `npm run gate:onboarding` | Login/bootstrap/OIDC/invite paths, first-space routing, report, hints, desktop/phone behavior. | Add independent route/provider/lifetime cases; existing cases are not full shell acceptance. |
| `npm run gate:theme` | Built app, login, admin, public/share, text, table, board, title and theme behavior. | Does not prove all shell gestures or history ordering. |
| `npm run gate:offline-ids` | Built browser, offline creation, room handoff, cache/URL ID replacement. | Its README records a blocked canvas fixture and a weak dirty-remap case. |
| `npm run gate:user-removal` | Session invalidation, identity removal, browser cleanup and retained-data behavior. | Add takeover-specific late-callback and other-user login cases. |
| `npm run gate:page-comments` | Browser F09/F15/F24 plus real Yjs/comment behavior. | Other rows are HTTP/socket evidence, not shell rendering. |
| `npm run gate:authz-sockets` | Real collaboration/share revocation and trash policy behavior. | It does not exercise the browser `/events` owner. |
| `npm run gate:authz-http` | Server-filtered tree/page/access behavior used by the shell. | HTTP evidence only. |
| `npm run gate:assistant-bedrock` | Existing assistant API/stream and public-policy contract regressions. | Source uses HTTP/simulated provider probes, not browser panel navigation. |

- Gate commands exist at `package.json:18`. [verified]
- Coverage sources: `e2e/onboarding/README.md:12`, `e2e/theme/README.md:7`, `e2e/offline-ids/README.md:3`. [verified]
- Additional sources: `e2e/user-removal/README.md:6`, `e2e/page-comments/README.md:6`, `e2e/authz-sockets/README.md:3`. [verified]
- Assistant limit source: `e2e/assistant-bedrock/gate.ts:20`. [verified]
- Also retain `e2e/auth/run.sh`. There is no `gate:auth` npm script in this checkout. [verified]
- That gate checks HTTP and sockets, including sign-in rules. Source: `e2e/auth/README.md:3`. [verified]
- `gate:authz` proves evaluator agreement with Bend. It is not evidence that the shell mounted or hid a page. [verified]
- Source: `e2e/authz/README.md:3`.
- Content, OCR, export, and scale gates run if their inputs or paths change. They do not replace root browser acceptance. [proposal]
- Run `npm run typecheck`, targeted existing tests, and `npm run build` for each implementation slice. [proposal]
- Typecheck uses tsrs. Source: `package.json:15`. [verified]
- Run the combined relevant gates at stage completion, with exact source/build identity and cleanup receipts. [proposal]
- Schedule gates with their coordinator. Their runners refuse occupied ports and existing outputs; another gate currently owns shared resources. [proposal]
- Do not weaken a runner, delete another agent's output, or classify an environment stop as product RED. [proposal]

### Acceptance that must be added independently

- Open every route directly, then traverse React-to-native, native-to-React, public-to-private, and Back/Forward paths. [proposal]
- Check tab/row/search/hash state, one-shot Base configuration, SSO query cleanup, and offline ID replacement. [proposal]
- Visit share/invite/public pages without a cookie and with a cookie. No private shell, hosts, or data may appear there. [proposal]
- Keep an assistant stream active across space navigation; verify one subscription and unchanged draft. [proposal]
- Change theme and locale while a dialog, table, board, and CodeMirror widget are mounted. [proposal]
- Log out during an HTTP read, mutation, report poll, socket reconnect, and offline sync. Then sign in as another user. [proposal]
- Verify no old navigation, toast, header, cache write, reconnect, or private content appears. Keep server-write outcomes separate. [proposal]
- Exercise a rapid A/B/A page sequence with delayed release, then unmount the entire application. [proposal]
- Count live roots, slots, `/events` connections, feature sockets, timers, and listeners through actual instrumentation or browser observations. [proposal]
- Check 401 versus 403, malformed frames/responses, public API failures, and account revocation during background work. [proposal]
- Preserve screenshots, exact reproduction commands, browser errors, receipt totals, source hashes, and cleanup evidence. [proposal]
- Browser tests use independent assertions against the built app. Scene-only success is not acceptance for these cases. [proposal]

### Proof scope

- Use TLA+ for session retirement, late results, resource release, new-user admission, and offline handoff ordering. [proposal]
- Bind lifecycle constants and transition identifiers to source, and record the final sync commit in its verification skill. [proposal]
- Use Bend if new pure route/access-selection logic merits proof. Reusing library parsers does not require re-proving that library. [proposal]
- Keep existing Bend-backed authorization authoritative. No client proof grants access that the server denies. [proposal]
- No proof is claimed by this design. [verified]

## Risks and decisions for the coordinator

| Risk | Evidence | Recommended handling |
|---|---|---|
| Duplicate navigation | Native OnClick allows default/bubble; root routing also sees the link. | Remove duplicate handlers at report/trash conversion; browser-check single history entries. |
| Missing route state | Foldkit URL helpers discard state; PageContent/Base consume it. | One state-aware navigation Command owned by the root. |
| Missing application contexts | Separate application roots would lose providers. | One application tree with portals; preserve existing editor-private roots until stage 5. |
| Stale identity data | Auth cache has multiple writers; query callbacks can finish after logout. | Remove auth cache ownership; capture generations and retire the old client. |
| False cleanup claim | Mount finalizers are asynchronous; offline stop does not join the active run. | Explicit teardown acknowledgements and a real offline stop contract. |
| Duplicate data owners | Native shell and retained dialogs need the same tree/access state. | Keep one cache and shared-key fetch policy until those consumers are ported. |
| Editor loss on routine updates | New portal targets or keys recreate content. | Stable targets; remount by logical page lifetime, not every URL or locale change. |
| Metadata fights | React and Foldkit both write document title. | Root metadata owner with versioned island publications. |
| Misleading test coverage | Most server gates never render this root; Scene never renders React islands. | Independent built-browser takeover cases plus existing contract gates. |
| DevTools replay writes | Mounts and live engines can keep working while a historical view is installed. | Disable production DevTools; use Inspect mode during this mixed-renderer stage. |

- DevTools records Models, Messages, Command arguments, and Mount arguments. Source: `node_modules/foldkit/dist/runtime/devToolsConfig.d.ts:35`. [verified]
- Do not record share capabilities, private content, or auth material in production inspection history. [proposal]
- The design is not a rewrite of offline storage, authorization, or collaboration. Those boundaries need separate approval if they change. [proposal]

### Separate item: pending offline work across accounts

- The coordinator chose to exclude durable offline account ownership from stage 3. It is a pre-existing storage-policy gap. [agreed]
- The coordinator will ask the operator to track it separately. Stage 3 release notes must name the exclusion. [agreed]
- This settles migration scope, not the durable-data policy. No operator choice about record ownership is claimed here. [agreed]
- A later ownership design should preserve existing data and request an explicit recovery policy for records without a known author. [proposal]
- The current records contain no user ID. Source: `web/src/app/offline/localPages.ts:27`, `web/src/app/offline/dirtyDocs.ts:19`. [verified]
- Do not weaken existing checks or describe stage 3 as proof of cross-account isolation for durable offline work. [agreed]
- The active-run stop-and-wait contract remains required in 3A2. That contract does not migrate stored data. [agreed]

### Choices the coordinator can make within the brief

- Use the Mount/portal mechanism now. A Plus package evaluation is optional and does not block this design. [proposal]
- Use the controlled React context without a React matcher. Keep route params explicit. [proposal]
- Keep unported dialogs and feature controls as islands. Port their owners only in complete slices. [proposal]
- Preserve live redirect URLs, existing empty public fallthroughs, and existing user-visible behavior. New behavior needs its own decision. [proposal]
- Implement the agreed offline stop-and-wait interface in 3A2. It does not decide durable-data ownership. [agreed]

> [!info]- Sources consulted and limits
> - Read ADR 0018, the agreed plan, the earlier design, the SH/FV failure lists, and the relevant current source.
> - Read installed Foldkit Runtime, Route, Submodel, Update, Mount, ManagedResource, Port, Subscription, and Scene definitions and implementations.
> - Read installed React Router and TanStack Query implementation where the proposed boundary depends on their behavior.
> - Read gate commands and runner descriptions. No gate ran.
> - Fleet topic `effect-folio-foldkit-frontend` supplied orientation; current ADR and source control the design.
> - The harness-private memory search had no relevant Foldkit hit and supplied no design fact.
> - Used the `why` evidence separation locally. The brief forbids its normal subagent fan-out.
> - No issue-tracker or incident-history review was performed; this is a bounded migration design, not a defect-history investigation.
> - The current live package documentation is not treated as proof of uninstalled Plus behavior.
> - Consensus read the coordinator's blind design only after the first design and callback were complete.

[[effect-folio-foldkit-frontend]]
