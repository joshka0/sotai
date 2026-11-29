# Foldkit stage 3A2 failure contract

Topic: `effect-folio-foldkit-frontend`

Status: frozen before stage 3A2 product code and independent acceptance tests.
This list is a contract for the implementation and its independent checks. It
is not evidence that the implementation passes. The source inventory is based
on commit `308e53f`; Sol is retargeting stage 3A1 tests in the shared worktree.

Stage 3A2 transfers session ownership, authenticated event handling, and
offline activity startup to Foldkit. It retains the Better Auth client, the
`/api/auth/state` contract, and React feature views. A separate author derives
the checks. The product author does not write or weaken those checks.

Durable offline records do not contain a user ID. Per-user ownership,
migration, and recovery policy are a separate operator-tracked item. This slice
must stop and await an active old run. It must not claim that stopping the run
assigns existing pending records to a user. See
[the stage 3 design](stage3-design.md#separate-item-pending-offline-work-across-accounts).

## Session boot and the gate

| ID | Failure to detect |
|---|---|
| S3A2-01 | More than one owner requests or writes session state, including on public, share, and invite routes. |
| S3A2-02 | The checking state exposes private content, starts private work, or treats an unknown session as a confirmed guest. |
| S3A2-03 | A confirmed guest cannot see the existing login, first-account, demo, SSO, and retry choices. |
| S3A2-04 | A failed or malformed session response is accepted as a user or silently treated as a successful guest response. |
| S3A2-05 | A connection error cannot be retried, or an old retry result replaces a newer session result. |
| S3A2-06 | Concurrent boot, focus, login, or explicit refresh requests admit an older response after a newer one. |
| S3A2-07 | A successful email login or first-account creation leaves the gate closed or starts a second auth query. |
| S3A2-08 | A failed login or failed first-account creation admits private content or loses the existing error state. |
| S3A2-09 | Demo accounts, reset information, or Microsoft and bootstrap availability no longer match the session response. |
| S3A2-10 | A Better Auth redirect or SSO error loses the landed path, query, hash, or existing error cleanup. |
| S3A2-11 | A guest's published-space probe redirects a private space, loses query or hash, or ignores `signin`. |
| S3A2-12 | Successful sign-in leaves `signin` in the URL, removes unrelated URL state, or adds an unwanted history entry. |
| S3A2-13 | A session refresh changes the page or restarts its draft when the confirmed principal is unchanged. |
| S3A2-14 | Public, share, or invite content becomes gated on authentication or mounts private hosts merely because a user is signed in. |
| S3A2-15 | The existing stars prefetch, analytics setup, profile-language reconciliation, or Sentry configuration stops following confirmed session data. |

- The current owner and guest gate are in `web/src/app/auth/AuthProvider.tsx:83`. [verified]
- `AuthState` is an interface at `shared/contracts.ts:1198`; it is not an existing Zod object schema. [verified]
- Keep its fields and the existing server contract authoritative at the new decode boundary. [contract]

## Session projection and cache readers

| ID | Failure to detect |
|---|---|
| S3A2-16 | React still owns a session query, listener, sign-out action, or auth-cache writer after takeover. |
| S3A2-17 | An authenticated island receives a stale user, admin flag, membership, logout action, or logout-pending state. |
| S3A2-18 | A space-role change leaves authorization controls using the previous membership or broadens server authorization. |
| S3A2-19 | `SentryHost` makes a separate auth request, keeps the previous user ID, or stops configuring public-route reporting. |
| S3A2-20 | A share collaborator loses the distinction between an unresolved user, an anonymous guest, and a confirmed user. |
| S3A2-21 | Document, board, or table collaboration publishes the wrong awareness identity when session data resolves or changes. |
| S3A2-22 | Demo banner, agent note, or API token dialog reads an abandoned disabled auth-cache query. |
| S3A2-23 | Accepting an invite as a new user fails to refresh the root session and choose the existing destination. Signed-in acceptance is excluded: main removed its server route in `907d5e7`, and the existing client shows the resulting error. |
| S3A2-24 | Signing out on an invite page bypasses session retirement, or a failed sign-out fabricates a guest. |
| S3A2-25 | A confirmed hint dismissal does not update the current user, or an old dismissal changes a later user's hints. |
| S3A2-26 | A profile or username save fails to refresh the session, or an old save result changes a newer identity. |
| S3A2-27 | Creating a space leaves memberships stale, loses its navigation, or lets an old completion navigate a later session. |
| S3A2-28 | Two producers race to update the same shared query key with incompatible decoded and raw response shapes. |
| S3A2-29 | A same-user profile refresh destroys a page, assistant draft, or query cache without an identity retirement. |
| S3A2-30 | A retired identity's Sentry user, private toast, dialog, header, presence, or assistant text remains visible to the next user. |
| S3A2-118 | A focus refresh admits the newly invited user before the invite response and loses its destination, or a late invite response navigates a different or later session. |
| S3A2-119 | Forced retirement while a CodeMirror table cell is being edited loses its draft before it reaches Yjs, or a late rescue changes a later session. |

- The direct auth-cache readers and writers are listed in the file inventory below. [verified]
- `web/src/app/collabIdentity.ts:109` currently returns `undefined`, `null`, or a user. [verified]
- Public capability errors must not invalidate a separately authenticated session. [contract]

## Generation-stamped unauthorized signals

| ID | Failure to detect |
|---|---|
| S3A2-31 | An authenticated request stamps its 401 with the generation current at response time instead of request start. |
| S3A2-32 | A retry, delayed response body, or abort causes a request to lose or replace its original generation. |
| S3A2-33 | A late 401 from an old principal retires, refetches, or redirects the current principal. |
| S3A2-34 | A current private 401 fails to trigger one authoritative session recheck and retirement. |
| S3A2-35 | Repeated current 401s start competing retirement flows, sign-outs, or replacement clients. |
| S3A2-36 | An untagged, malformed, or retired-generation signal is accepted as a current private 401. |
| S3A2-37 | `api.request` stamps only some authenticated calls or lets a public share/invite failure eject a private session. |
| S3A2-38 | An assistant stream 401 is not stamped at stream start, or an anonymous Ask stream ejects a private session. |
| S3A2-39 | A page export 401 is not stamped at request start and can retire a later session. |
| S3A2-40 | A private board load 401 is not stamped at request start, or a revoked share link ejects a private session. |
| S3A2-41 | A 403, a share-token 401/404, or a page-room 4403 is treated as global logout. |
| S3A2-42 | An `/events` close with code 4401 is ignored, stamped with a later generation, or reconnects forever as retired. |
| S3A2-43 | A boot-time public auth failure or unauthenticated request causes a recursive unauthorized loop. |
| S3A2-44 | A listener from the React auth owner remains active beside the Foldkit listener. |

- Current emitters are `web/src/app/api.ts:262`, `assistant/stream.ts:121`,
  `export/pageExport.ts:195`, and `web/src/diagrams/BoardCanvas.tsx:774`. [verified]
- Check every emitter and every public exception. Do not infer coverage from `api.request` alone. [contract]

## Retirement and new identity admission

| ID | Failure to detect |
|---|---|
| S3A2-45 | Logout, a current 401, or a confirmed different principal leaves old private slots visible or interactive. |
| S3A2-46 | A retirement signal from an older generation withdraws a newer session or closes its native dialog. |
| S3A2-47 | Private subscriptions, request scopes, report polling, trash work, assistant streams, or shell activity survive retirement. |
| S3A2-48 | A late old read, mutation result, toast, navigation, header, presence, or dialog callback changes the new session. |
| S3A2-49 | The old QueryClient is not canceled and cleared, or a late callback looks up and writes the replacement client. |
| S3A2-50 | Replacing a QueryClient prop without retiring the keyed provider subtree leaves old observers or private state alive. |
| S3A2-51 | The new principal mounts before old React islands and mutable-resource producers acknowledge teardown. |
| S3A2-52 | A delayed Mount release or old cleanup removes a new slot, listener, timer, or provider. |
| S3A2-53 | A failed sign-out is reported as a confirmed guest, or the application skips an authoritative session reread. |
| S3A2-54 | Logout and an overlapping 401 or identity refresh admit a new user before the old retirement completes. |
| S3A2-55 | Logout followed by login to the same account reuses an old generation or admits an old callback. |
| S3A2-56 | An old session response, teardown acknowledgement, or sign-out completion overwrites a newer transition. |
| S3A2-57 | Leaving a private branch stops public access, or returning remounts private work before session admission. |
| S3A2-58 | A public island sees private Auth or assistant context, or a public-to-private transition bypasses the gate. |
| S3A2-59 | A canceled client mutation is reported as rolled back even though the server may have committed it. |
| S3A2-60 | A retirement clears durable Yjs state or pending offline records as a cache-reset shortcut. |
| S3A2-117 | Disposing and remounting the root during logout lets the replacement read or admit a session before the requested sign-out settles. |
| S3A2-120 | A pending Markdown link resolution or PDF preview opens a window or navigates after its originating view or session retires. |
| S3A2-121 | A storage or deferred-widget release fails and leaves the gate silently retiring forever, or recovery admits another principal before old work is closed and pending edits are retained. |
| S3A2-122 | An IndexedDB close fails and retry loses the old document or its unconfirmed edits before storage confirms the retained copy. |
| S3A2-123 | A failed retirement lacks a visible English or Ukrainian recovery action, starts normal sign-out before release succeeds, or runs overlapping retries. |
| S3A2-124 | One failed release skips another pending cleanup, or retry admits an identity while old work can still mutate state. |
| S3A2-125 | A failed release followed by root disposal or remount loses the retry path, requested sign-out, or the admission barrier. |
| S3A2-126 | Retrying a failed deferred widget-root unmount loses its owner, removes a later root, or reports release before unmount succeeds. |
| S3A2-127 | A pending storage or socket close leaves the gate silently loading, or a retry overlaps the old close or admits a replacement before it settles. |
| S3A2-128 | A failed widget-root unmount offers Reload before storage retention and other releasable work have settled, or reports an unconfirmed unmount as successful. |
| S3A2-129 | Reload after a failed logout loses the requested sign-out, reloads before sign-out settles, or treats its failure as a confirmed guest. |
| S3A2-130 | A memory-only Yjs copy is treated as retained before IndexedDB stores it or the server acknowledges its edits. |
| S3A2-131 | Offline page or dirty-record writes fall back to memory, but retirement admits a new identity or offers Reload before IndexedDB stores them or the server acknowledges them. |
| S3A2-132 | Memory-only pending work is not first offered a server sync, or failed storage and sync are hidden instead of showing Retry and explaining that unsynced changes exist only in this tab. |
| S3A2-133 | After the tab detects a changed or missing identity, recovery automatically sends the old session’s pending work with the replacement cookie. |
| S3A2-134 | Discard and sign out is offered before storage and server recovery have failed, lacks a localized confirmation with the number of affected pages, or discards an IndexedDB-durable record. |
| S3A2-135 | Canceling discard loses unsynced records, or confirming it discards more than the selected memory-only records or fails to finish sign-out. |
| S3A2-136 | A confirmed server sync clears a memory-only document, but its later destroy recreates the discarded memory copy. |
| S3A2-137 | Retrying, syncing, or discarding a memory-only change loses an older IndexedDB copy, omits an affected page from the count, or admits a session before the old storage handles close. |
| S3A2-138 | An unconfirmed recovery write or socket can still complete after Discard is offered, or a recovery socket broadcasts the old document to another tab. |
| S3A2-139 | Two views of one page use memory-only persistence, but one view overwrites or clears the other view’s unconfirmed changes during retirement. |
| S3A2-140 | Reading a durable copy for server recovery hangs retirement after IndexedDB is blocked, or a late database open performs work after recovery has stopped. |
| S3A2-141 | A Markdown import request survives its session or dialog, navigates after retirement, or lets a stale 401 retire a later identity. |
| S3A2-142 | An attachment upload or rich-paste sequence starts another request, changes the document, or shows an old error after its editor session retires. |
| S3A2-143 | A current private Markdown import or attachment 401 fails to notify the session owner, or an old 401 withdraws a replacement identity. |

- The intended order is in [the stage 3 design](stage3-design.md#3a2-401-logout-and-identity-change-order). [contract]
- React Mount cleanup is asynchronous. A queued cleanup message alone is not proof of quiescence. [verified]
- A server-checked identity precondition for a cookie change that races a recovery request is excluded from 3A2. It belongs to [pending offline work across accounts](stage3-design.md#separate-item-pending-offline-work-across-accounts). [decision]

## One `/events` subscription

| ID | Failure to detect |
|---|---|
| S3A2-61 | More than one `/events` socket or reconnect loop runs for one authenticated private application lifetime. |
| S3A2-62 | A private route, page, space, query, or hash change unnecessarily closes and reopens the socket. |
| S3A2-63 | A guest, public/share/invite branch, retired identity, or disposed root keeps a private `/events` socket. |
| S3A2-64 | An initial connection duplicates the feed load, or no owner loads the feed on a private native route. |
| S3A2-65 | A reconnect fails to refresh notifications, active trees, timers, properties, bases, or comments. |
| S3A2-66 | A disconnect creates duplicate retry timers, loses the existing retry delays, or keeps retrying after retirement. |
| S3A2-67 | A delayed old socket `open`, `message`, `close`, or reconnect timer changes a later identity's state. |
| S3A2-68 | Invalid JSON, unknown frames, missing fields, or a ping crashes the runtime or is accepted as a valid update. |
| S3A2-69 | A notification is lost, duplicated by ID, increments the wrong unread count, or replaces a newer feed. |
| S3A2-70 | A tree event loses per-space jitter/coalescing, refreshes the wrong client, or duplicates a pending refresh. |
| S3A2-71 | Old tree cleanup cancels a newer client's refresh, or an old timer invalidates the new client's cache. |
| S3A2-72 | A timer frame regresses its revision, changes an unloaded timer, or loses reconnect and focus refreshes. |
| S3A2-73 | A property frame overwrites an in-flight save, loses the deferred refresh, or refreshes the wrong page or base. |
| S3A2-74 | An old property-save completion uses the module's later `lastClient` and changes the new session's cache. |
| S3A2-75 | A comment refresh misses the feed or open threads, or exposes a notification without the existing access checks. |
| S3A2-76 | Socket teardown fails to remove listeners, pending refreshes, and reconnect timers before new identity admission. |

- Current socket and dispatch owners are `web/src/app/notifications/socket.ts:36` and `NotificationsHost.tsx:29`. [verified]
- Deferred property work uses a module-level client in `web/src/app/properties/propertiesLive.ts:39`. [verified]
- Decode frame shapes at the boundary. Keep the shared notification contract authoritative. [contract]

## Offline activity and stop-and-wait

| ID | Failure to detect |
|---|---|
| S3A2-77 | Connectivity or sync starts more than once, starts for a guest/public route, or changes the existing space-shell scope. |
| S3A2-78 | Moving the owner drops offline/online/synced announcements, the header status, or board-editor warm-up. |
| S3A2-79 | A sync run reads a later session's mutable QueryClient instead of the client captured at run start. |
| S3A2-80 | Stop returns before the active run and its owned callbacks have stopped or settled. |
| S3A2-81 | A startup readiness promise, retry interval, connectivity callback, or queued `again` starts work after stop. |
| S3A2-82 | A repeated stop, stop during startup, or stop with no run leaks a timer or prevents a later valid start. |
| S3A2-83 | An old run's completion clears, restarts, or publishes status for a new run. |
| S3A2-84 | A request, retry sleep, persistence wait, room handoff, or headless flush continues past acknowledged shutdown. |
| S3A2-85 | Aborting a run closes neither its headless WebSocket nor its Y.Doc, acknowledgement tracker, timers, or persistence handle. |
| S3A2-86 | A late old request reports connectivity, shows a sync toast, changes a route, or invalidates a new client's cache. |
| S3A2-87 | A new principal starts its active offline engine before the old engine's stop acknowledgement. |
| S3A2-88 | A page creation response is treated as absent merely because cancellation raced with a server commit. |
| S3A2-89 | An interrupted creation loses its pending local page or changes the existing retry-key behavior. |
| S3A2-90 | A child is synced before its parent is assigned, or a parent remap leaves the child with a stale parent. |
| S3A2-91 | A local-to-server ID handoff changes the cache or URL before the open room acknowledges the new identity. |
| S3A2-92 | An interrupted ID handoff deletes the only durable copy, dirty marker, or local page before its existing acknowledgement rule. |
| S3A2-93 | A headless flush clears pending edits on connect, timeout, disconnect, read-only access, or an unconfirmed server state vector. |
| S3A2-94 | The engine opens a headless flush for an already open editor session. |
| S3A2-95 | An offline or transient failure is treated as a permanent refusal, or a permanent refusal retries without the existing user action. |
| S3A2-96 | Stop clears durable local pages or dirty documents merely because a session changed. |
| S3A2-97 | A stopped run causes a new user to receive an old run's cache, navigation, status, or callbacks. |
| S3A2-98 | The implementation claims stored pending records are isolated per user, or adds an unapproved ownership migration. |
| S3A2-99 | The takeover adds a new write, receipt, idempotency, or optimistic sync protocol. |

- `web/src/app/offline/syncEngine.ts:66` holds the current client and active run globally. [verified]
- `startSyncEngine` currently stops listeners and its interval without awaiting `inFlight`. [verified]
- A server write may already have committed. Cancellation is not proof of rollback. [contract]
- The existing unowned-record gap remains even when active-run teardown is correct. [verified/inference]

## Offline UI work across retirement

| ID | Failure to detect |
|---|---|
| S3A2-114 | An offline create finishes after retirement and starts the replacement session's sync engine or publishes into its client. |
| S3A2-115 | A confirmed local-page discard continues changing its registry or stored documents after replacement-session admission. |
| S3A2-116 | A manual retry completes after retirement and starts work in a replacement session. |

- The retirement barrier must join in-flight offline UI work as well as the
  engine. A canceled create may have committed on the server; its outcome is
  not a rollback. This does not add ownership to durable offline records. [contract]

## Volatile caches and deferred widget roots

| ID | Failure to detect |
|---|---|
| S3A2-108 | A new session reads a previous user's embedded page body from the module cache for the same URL. |
| S3A2-109 | A new session reads old private page titles, link targets, or mentionable users from a markdown or editor index. |
| S3A2-110 | A request started by the old session finishes after retirement and fills, deletes, or notifies the new session's cache entry for the same key. |
| S3A2-111 | A replacement session starts before the deferred React roots inside an old CodeMirror widget have unmounted. |
| S3A2-112 | An old widget's deferred cleanup removes a later widget root, or an old live-document publisher changes the new session's outline. |
| S3A2-113 | A confirmed same-user name or username change leaves document, board, or table awareness stale, or recreates the live document and draft to update it. |

- `web/src/markdown/EmbedView.tsx`, `wikilinks.ts`, `sotaiLinkIndex.ts`, and
  `mentionIndex.ts` keep data outside the QueryClient. [verified]
- `web/src/editor/page-index.ts`, `mention-index.ts`, `link-preview.tsx`,
  and `web/src/app/liveDocText.ts` also hold session data in memory. [verified]
- `web/src/sessionCaches.ts` registers these caches for retirement.
  `web/src/editor/live-doc-publisher.ts` owns the debounced publisher. [contract]
- `web/src/editor/react-host.ts` defers widget-root unmount with a timer.
  Waiting for the parent React cleanup alone does not wait for that timer. [verified]
- This slice joins the existing widget cleanup. Moving those roots remains
  stage 5 work; durable offline ownership remains excluded. [contract]

## Evidence and acceptance

| ID | Failure to detect |
|---|---|
| S3A2-100 | Tests exercise a copied session, socket, navigation, or offline implementation instead of the shipped composition. |
| S3A2-101 | A scene asserts real browser URL, React teardown, socket closure, or IndexedDB cleanup without observing it. |
| S3A2-102 | The checker never delays old requests, logout, socket events, persistence, and room acknowledgements across a new login. |
| S3A2-103 | The checker does not cover both same-user refresh and different-user retirement, including sign-out failure. |
| S3A2-104 | A browser check does not observe private visibility, real URLs, connection counts, and the identity transition. |
| S3A2-105 | A model-checking result is reported without binding the modeled lifecycle to the implemented source. |
| S3A2-106 | An existing test is weakened, an environment stop is reported as product failure, or an unrun case is reported as passing. |
| S3A2-107 | A receipt omits the tested source and build, exact command and exit code, artifacts, or owned-resource cleanup. |

- Use source-bound TLA+ checks for retirement, delayed results, resource release,
  new-user admission, and offline handoff ordering. The model does not replace
  real browser or server evidence. [contract]
- Independent acceptance must cover this list and preserve the existing report,
  trash, auth, offline, and notification contracts. [contract]
- Run `npm run typecheck`, affected tests, and `npm run build` on the tested
  source. Run Docker gates only when no other gate holds Docker. [contract]

## Stage 3A2 file inventory

This is the implementation inventory at `308e53f`, not a claim that the files
have already changed. The new paths are a proposed module layout. A later
implementer may consolidate them, but must retain each responsibility. Before
editing, repeat the auth-reader, emitter, and caller searches. Add any new
affected path to the implementation report. Independent authors own the
acceptance and formal-check files.

### Planned new product modules

| Path | Responsibility |
|---|---|
| `web/src/app/fk/session/model.ts` | Session states, identity generation, and retirement state. |
| `web/src/app/fk/session/message.ts` | Typed session, refresh, logout, and teardown messages. |
| `web/src/app/fk/session/update.ts` | Session transitions and generation checks. |
| `web/src/app/fk/session/command.ts` | Auth state, sign-out, and session side effects. |
| `web/src/app/fk/session/subscriptions.ts` | Generation-stamped unauthorized signal subscription. |
| `web/src/app/fk/session/unauthorized.ts` | Shared origin-generation signal contract for authenticated emitters. |
| `web/src/app/fk/session/resources.ts` | Identity-scoped QueryClient and retirement acknowledgement. |
| `web/src/app/fk/session/privateSubscriptions.ts` | Join native-page subscriptions at retirement. |
| `web/src/app/offline/sessionWork.ts` | Retire and join offline UI work by its originating client. |
| `web/src/app/offline/discardPage.ts` | Join a local-page discard and its stored-document cleanup. |
| `web/src/app/fk/session/projection.tsx` | Supply retained React views with the current root session. |
| `web/src/app/invites/api.ts` | Keep public invite calls separate from session retirement. |
| `web/src/diagrams/SaveStateChip.tsx` | Retain the board save indicator after its cohesive move. |
| `web/src/sessionCaches.ts` | Clear volatile feature caches at identity changes. |
| `web/src/editor/live-doc-publisher.ts` | Bind outline publication to the originating session. |
| `web/src/app/fk/api/session.ts` | Session response decoder and Better Auth boundary. |
| `web/src/app/fk/events/subscriptions.ts` | One session-scoped `/events` subscription. |
| `web/src/app/fk/events/command.ts`, `web/src/app/notifications/events.ts` | Deliver decoded events to existing cache consumers. |
| `web/src/app/fk/offline/resource.ts` | Space-shell activity startup and awaited stop. |

### Existing product files to change

| Path | Takeover responsibility |
|---|---|
| `web/src/app/fk/root/model.ts` | Replace the 3A1 session projection with session state and generation. |
| `web/src/app/fk/root/message.ts` | Lift session, event, and teardown messages. |
| `web/src/app/fk/root/update.ts` | Order retirement, admission, and native child lifetimes. |
| `web/src/app/fk/root/commands.ts` | Guard root effects and navigation across retirement. |
| `web/src/app/fk/root/subscriptions.ts` | Compose session and `/events` subscriptions. |
| `web/src/app/fk/root/program.tsx` | Provide session, client, event, and offline resources. |
| `web/src/app/fk/root/services.ts` | Bind identity-scoped resources at the root. |
| `web/src/app/fk/root/bridge.ts` | Replace reporter ownership with generation-aware island teardown. |
| `web/src/app/fk/root/ReactIsland.tsx` | Supply a keyed client and value-only auth projection. |
| `web/src/app/fk/root/islandRoute.tsx` | Render the session gate and retained route views. |
| `web/src/app/fk/root/view.tsx` | Hide retired private slots and acknowledge island release. |
| `web/src/app/fk/root/navigation.ts` | Fence pending navigation at identity retirement. |
| `web/src/app/fk/uiEffects.ts` | Bind toast and invalidation effects to the captured generation. |
| `web/src/app/auth/AuthProvider.tsx` | Remove the query, listener, and sign-out owner; retain value-only context and gate behavior. |
| `web/src/app/api.ts` | Stamp authenticated request failures at request start. |
| `web/src/app/assistant/stream.ts` | Stamp private stream failures and preserve anonymous behavior. |
| `web/src/app/export/pageExport.ts` | Stamp private export failures. |
| `web/src/diagrams/BoardCanvas.tsx` | Stamp private board failures without changing share-link behavior. |
| `web/src/sentry/SentryHost.tsx` | Consume root session metadata and clear the retired user. |
| `web/src/app/collabIdentity.ts` | Replace the auth query with the three-state root projection. |
| `web/src/app/DemoBanner.tsx` | Replace the disabled auth-cache reader. |
| `web/src/app/AgentDemoNote.tsx` | Replace the disabled auth-cache reader. |
| `web/src/app/tokens/ApiTokensModal.tsx` | Replace the disabled auth-cache reader. |
| `web/src/app/invites/AcceptInviteView.tsx` | Send accepted identity, refresh, and logout results to the root. |
| `web/src/app/onboarding/Hint.tsx` | Send the confirmed preference result to the root. |
| `web/src/app/auth/SettingsDialog.tsx` | Request a generation-aware session refresh after profile changes. |
| `web/src/app/sidebar/CreateSpaceDialog.tsx` | Request a generation-aware membership refresh. |
| `web/src/app/notifications/NotificationsHost.tsx` | Remove the old `/events` owner and retain feed behavior. |
| `web/src/app/notifications/socket.ts` | Transfer socket lifetime and 4401 handling without a second reconnect loop. |
| `web/src/app/notifications/useNotifications.ts` | Keep one feed owner and the shared cache update rules. |
| `web/src/app/sidebar/treeLive.ts` | Scope pending tree refreshes and cleanup to the retiring client. |
| `web/src/app/properties/propertiesLive.ts` | Scope deferred saves, client references, and base refresh cleanup. |
| `web/src/app/properties/usePageProperties.ts` | Bind save completion to its originating identity lifetime. |
| `web/src/app/offline/syncEngine.ts` | Capture each run's client and lifetime; abort and await owned work. |
| `web/src/app/offline/connectivity.ts` | Transfer probe ownership and fence late probe completion. |
| `web/src/app/offline/OfflineRuntime.tsx` | Remove activity ownership while retaining visible announcements and warm-up. |
| `web/src/app/Shell.tsx` | Preserve the existing authenticated space-shell activity scope. |
| `web/src/app/offline/createPage.ts` | Bind sync requests and late creation callbacks to the active run. |
| `web/src/app/offline/localPages.ts` | Refuse a new local create after its session is retired. |
| `web/src/app/sidebar/TreeRow.tsx` | Join confirmed local-page discards to the originating client. |
| `web/src/app/sidebar/treeReveal.ts`, `web/src/bases/NewBaseDialog.tsx` | Retire pending tree reveal requests and guard late base creation. |
| `web/src/app/offline/events.ts` | Retire in-memory local-to-server ID handoff hints. |
| `web/src/editor/react-host.ts` | Join deferred widget-root release before new admission. |
| `web/src/editor/link-preview.tsx`, `page-index.ts`, `mention-index.ts` | Clear session data and refuse old completions. |
| `web/src/markdown/EmbedView.tsx`, `sotaiLinkIndex.ts`, `mentionIndex.ts`, `wikilinks.ts` | Clear session data and refuse old completions. |
| `web/src/app/liveDocText.ts`, `web/src/editor/index.tsx` | Guard live outline publication and clear retired text. |
| `web/src/app/header/ConnectivityIndicator.tsx` | Route manual retry and sync to the active run. |
| `web/src/app/ui/Toast.tsx` | Clear or retire private toasts and their pending callbacks. |
| `docs/HANDOFF.md` | Record the implemented ownership and remaining verification. |
| `CHANGELOG.md` | Record the takeover and durable offline ownership exclusion. |

### Boundary files to inspect before deciding whether they need edits

| Path | Boundary to preserve |
|---|---|
| `shared/contracts.ts`, `shared/notifications.ts` | Existing auth, user, and event contracts; no server contract change is planned. |
| `web/src/app/auth/LoginScreen.tsx`, `web/src/app/auth/FirstAccountForm.tsx` | Better Auth actions, redirects, and root refresh callback. |
| `web/src/app/auth/authClient.ts`, `web/src/app/auth/UserMenu.tsx` | Existing client and logout callers. |
| `web/src/app/auth/roles.ts` | Existing role fallback and membership behavior. |
| `web/src/app/assistant/AssistantHost.tsx`, `web/src/app/assistant/runState.tsx` | Private run lifetime, callbacks, and teardown. |
| `web/src/app/NodeAccessDialog.tsx`, `web/src/app/admin/RemoveUserDialog.tsx`, `web/src/app/admin/access/AccessAdmin.tsx` | Authenticated user and administrator projections. |
| `web/src/app/header/Header.tsx`, `web/src/app/sidebar/Sidebar.tsx`, `web/src/app/switcher/QuickSwitcher.tsx` | Space-role consumers in the retained shell. |
| `web/src/app/onboarding/NoSpace.tsx`, `web/src/app/onboarding/Onboarding.tsx`, `web/src/app/templates/useTemplates.ts` | Logout, pending state, and user-dependent onboarding. |
| `web/src/app/routes/FormDefinitionEditor.tsx`, `web/src/app/routes/FormPageView.tsx`, `web/src/app/routes/NoAccess.tsx`, `web/src/app/routes/OAuthConsent.tsx` | Optional identity, access state, and consent. |
| `web/src/app/routes/PageContent.tsx`, `web/src/app/settings/SpaceSettingsPage.tsx` | Role projections in retained page and settings views. |
| `web/src/app/fk/root/routes.ts`, `web/src/app/fk/root/metadata.tsx`, `web/src/app/public/PublicSiteView.tsx`, `web/src/app/share/SharedPageView.tsx` | Public route selection, metadata, and share behavior. |
| `web/src/app/timer/pageTimerStore.ts`, `web/src/app/comments/commentsKey.ts` | Event dispatch consumers and shared query keys. |
| `web/src/app/fk/api/spacePages.ts`, `web/src/app/fk/api/trash.ts`, `web/src/app/onboarding/importReport/importJobs.ts` | Decoded reads, request generations, and shared-key compatibility. |
| `web/src/app/offline/events.ts`, `web/src/app/offline/ydocPersistence.ts`, `web/src/app/collabAck.ts` | Open-room handoff, persistence, and server acknowledgement. |
| `web/src/editor/collab.ts`, `web/src/diagrams/boardCollab.ts`, `web/src/tables/collab/useTableCollab.ts` | Optional identity, open-session cleanup, and awareness. |
| `web/src/app/offline/localPages.ts`, `web/src/app/offline/dirtyDocs.ts` | Existing durable record contract; per-user ownership changes are excluded. |
| `web/src/analytics/index.ts`, `web/src/i18n/index.ts`, `web/src/sentry/index.ts` | Existing analytics, profile-language, and reporting effects. |

`web/src/app/api.ts` is 55,296 bytes and `web/src/diagrams/BoardCanvas.tsx`
is 98,184 bytes at `308e53f`. Both exceed the token-limit hook. A growing edit
needs a permitted cohesive move. Do not split oversized React callers without
authorization or bypass the hook. If the move cascades, report the affected
groups and importers to the coordinator.

### Existing checks to review and retarget if their setup changes

| Area | Existing paths |
|---|---|
| Session and projection | `web/src/app/auth/AuthProvider.publicRedirect.test.tsx`, `LoginScreen.demo.test.tsx`, `SettingsDialog.test.tsx`, `UserMenu.assistantAnalytics.test.tsx`, `UsernameField.test.tsx`, `roles.test.ts` in `web/src/app/auth/`; `web/src/app/collabIdentity.test.ts`; `web/src/sentry/sentry.test.tsx`. |
| Invite and auth emitters | `web/src/app/invites/AcceptInviteView.test.tsx`, `web/src/app/api.test.ts`, `web/src/app/assistant/stream.test.ts`, `web/src/app/export/pageExport.test.ts`, `web/src/diagrams/BoardCanvas.test.tsx`, `BoardCanvas.remoteSync.test.tsx`, `BoardCanvas.viewport.test.tsx` in `web/src/diagrams/`. |
| Offline activity | `web/src/app/offline/connectivity.test.ts`, `createPage.test.ts`, `syncEngine.test.ts`, `syncEngine.flush.test.ts`, `ydocPersistence.guard.test.ts`, `treeMerge.test.ts`, `warmUp.test.ts` in `web/src/app/offline/`; `web/src/editor/idAssignment.dom.test.tsx`. |
| Events and identity | `web/src/app/sidebar/treeLive.test.ts`, `PageTree.live.test.tsx` in `web/src/app/sidebar/`; `web/src/app/properties/propertiesLive.test.tsx`; `web/src/app/header/NotificationsBell.test.tsx`, `PageTimer.test.tsx` in `web/src/app/header/`; `web/src/diagrams/boardCollab.test.tsx`; `web/src/editor/collab.test.tsx`. |
| Native pages | `web/src/app/onboarding/importReport/acceptance.steps.ts`, `runtime.test.ts` in that directory; `web/src/app/trash/page/acceptance.steps.ts`, `list.runtime.test.ts` in that directory. Sol is retargeting the full 3A1 suites separately. |

New independent acceptance and TLA+ files have not been named yet. Their
author records their exact paths, source binding, and test-to-failure mapping.
Existing gate entry points include `npm run gate:onboarding`, `gate:theme`,
`gate:offline-ids`, `gate:user-removal`, `gate:authz-http`, `gate:authz-sockets`,
`gate:page-comments`, and `e2e/auth/run.sh`. Inspect each gate's prerequisites
and artifact paths before running it.

[[effect-folio-foldkit-frontend]]
