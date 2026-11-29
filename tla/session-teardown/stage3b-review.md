# Stage 3B session teardown source review

Topic: `effect-folio-foldkit-frontend`

Reviewed product: `2e9f89a7a0869cd11c2e9c8a88e1208432f57949`.
Product range: `f31b6910` through `2e9f89a7`.
Last accepted binding: `020a8b6504b75dabfadd6f716661df03efe37eea`.
Historical result at `2e9f89a7`: **blocked by F01**.
The [fix review](stage3b-fix-review.md) records resolution at `5cece6f9`.
The counterexample and conclusions below describe the original failing source.

## F01: native header survives synchronous session retirement

Severity: **P1**. The Stage 3B shell leaves private native header content in
the DOM after the current session has retired. The affected content includes
page and ancestor titles, space names, a rename draft, and presence names in
the trigger's title and accessibility label. This violates the withdrawal
step in `SessionTeardown.Retire` and `PrivateIslandsAreCurrent`.

The design requires removal of visible slots when retirement starts:
`docs/foldkit/stage3-design.md:327`. Stage 3B preserves that contract and names
the private-shell retirement failure as S3B-09 at
`docs/foldkit/stage3b-failures.md:33`.

| Step | Actual source behavior |
|---|---|
| 1. Render an authenticated page | `root/view.tsx:149` renders the native shell frame. `shell/headerView.ts:40` renders private breadcrumbs. `shell/presenceView.ts:21` puts names in the native presence trigger. |
| 2. Receive logout or a current unauthorized result | `session/unauthorized.ts:45` marks the active session retired, then invokes its withdrawal callback. `root/program.tsx` connects that callback through `SessionResources.retireNow`. |
| 3. Withdraw the generation | `session/resources.ts:130` clears tracked caches and calls the bridge. `root/bridge.ts:239` aborts route scopes, cancels resize, clears shell leases, and clears React slot targets through `flushSync`. |
| 4. Inspect native output before the next Foldkit update | The shell frame is neither registered as `nativeTarget` nor hidden by withdrawal. Its native header remains connected and has no hidden or inert ancestor. Clearing React portals does not remove that header. |
| 5. Process the later session message | `root/update.ts:191` clears shell state when the session projection changes. A later native render can remove the shell. That later step does not satisfy synchronous withdrawal. |

The existing `NativeSlot` mount at `root/view.tsx:61` owns native report and
trash content. It is used only for a non-`None` child at line 121. The space
shell at line 149 has no corresponding frame registration or withdrawal
hook. `attachShellSlot` registers React portal targets, not the native parent
frame or header. A normal page therefore has no `nativeTarget` for the
bridge's existing `endNative` call to hide.

The open presence panel has a separate route-abort handler at
`shell/presenceMount.ts:32`; that handler hides the panel. It does not hide
the presence trigger in the native header. This finding concerns the native
frame and header, not a claim that every Stage 3B cleanup path fails.

## Counterexample evidence

The diagnostic in `counterexamples/stage3b/native-withdrawal.mjs` calls the
real `IslandBridge` and session methods against a DOM fixture with the
ownership layout from the product view. Source hashes pin the five files
used by the finding to the reviewed product commit. It does not run the
Foldkit render queue or measure browser paint.

Command: `node --import tsx tla/session-teardown/counterexamples/stage3b/native-withdrawal.mjs`.

| Observation after `retireSession` | Result |
|---|---|
| Retirement accepted | `true` |
| Original session still current | `false` |
| React slot targets cleared | `true` |
| Native header still connected | `true` |
| Native header hidden or inert | `false` |
| Page title and presence names retained | `true` |
| Diagnostic exit | `1`, with `counterexample: true` |

`Stage3BWithdrawal.tla` extends the unchanged safety model. Its source-trace
action copies `Retire` and changes only the visible-island assignment: the
native header remains. It checks the existing `PrivateIslandsAreCurrent`
invariant without altering that invariant or the positive contract.

| Diagnostic configuration | Distinct states | TLC exit | Result |
|---|---:|---:|---|
| `RequiredWithdrawal.cfg` | 2 | 0 | Original contract clears the old private output. |
| `ObservedWithdrawal.cfg` | 2 | 12 | Source-trace action leaves generation 1 visible while `LiveGeneration` is empty. |

This is an implementation-binding counterexample. The five existing positive
models still represent the required contract. Their pass cannot certify code
which omits its withdrawal step. The diagnostic is not an added positive
model or a replacement for the existing 42 mutants.

The product owner must give the native shell frame a synchronous, generation-
and lease-aware withdrawal path, including its header text and accessibility
attributes. Late mounting or cleanup must not expose an old frame or hide a
replacement. Then an independent runtime check must exercise logout and 401
while native title, rename, and presence content are present. No product fix
or model weakening was made by this task.

## Every drifted product path

All paths are relative to the repository root. The review checks the session
contract. It does not certify every Stage 3B UI behavior or all 101 failure
cases. The baseline source-sync log lists these 38 product paths and one
concurrent test helper, audited separately below.

| Path | Source review and binding result |
|---|---|
| `web/src/app/Shell.tsx` | Removes the React frame and its local header/presence/search state. Ownership moves to the root shell model, native view, scoped subscriptions, and retained islands. Moving the header out of this tree exposes F01. |
| `web/src/app/api-pageChanges.ts` | Extracts `requestPageChange`; captures the original stamp and checks abort/current state before notification. Existing delayed-callback rule remains. |
| `web/src/app/api.ts` | Imports that wrapper and removes its local copy. GET-only retry and request guards remain. `GENERATION_CAPTURE_SITE` moves from line 159 to 153. |
| `web/src/app/fk/root/ReactIsland.tsx` | Projects shell state and targets through the same application tree. Shell messages capture generation and route lifetime. Generation-keyed providers and the island lease remain. Two representative anchors move. |
| `web/src/app/fk/root/bridge.ts` | Adds per-slot leases, route guards, abort signals, and resize cancellation. Old slot cleanup cannot clear a replacement lease. Withdrawal clears React targets but omits the native frame: F01. Invite matching is unchanged apart from line movement. |
| `web/src/app/fk/root/islandRoute.tsx` | Replaces the removed React `Shell` with retained `ReactIslands` on the same five space-route kinds. Public and non-space routes do not gain that shell. |
| `web/src/app/fk/root/model.ts` | Adds serializable shell state to the root model. No query client, DOM node, Y.Doc, or second session owner enters it. |
| `web/src/app/fk/root/program.tsx` | Adds focus, resize cancellation, remembered-space, and width/collapse persistence. Remembered-space publication checks the current session. Retirement and admission barriers remain, but their bridge withdrawal is incomplete under F01. |
| `web/src/app/fk/root/subscriptions.ts` | Adds shell events through the existing `scopedStream` and `resources.subscriptions` lease. Retirement aborts the stream and joins its release before admission. |
| `web/src/app/fk/root/update.ts` | Captures generation and route lifetime on shell messages; clears private shell data when the session projection changes. Rename, ancestor resolution, and delayed presence close use the existing route-abort wrapper. Queued state clearing cannot repair F01's earlier interval. |
| `web/src/app/fk/root/view.tsx` | Retains one application React root and adds named portal mounts. The native shell frame has no native withdrawal registration. It renders the private header outside the React targets: F01. |
| `web/src/app/fk/shell/HeaderProjection.tsx` | Reads the existing client and auth projection; publishes metadata through a route-stamped callback. It creates no independent session or query client. |
| `web/src/app/fk/shell/ReactIslands.tsx` | Portals retained controls through the application providers. Page-specific controls require the current route. OfflineRuntime remains a consumer under the existing owner. Native header text is outside this subtree: F01. |
| `web/src/app/fk/shell/breadcrumbs.ts` | Moves pure ancestor/path presentation helpers. It owns no request, cache, or teardown resource. |
| `web/src/app/fk/shell/commands.ts` | Captures generation, route lifetime, and rename sequence. Checks current state before and after requests, before navigation, toast, and invalidation. The close timer returns a stamped message. |
| `web/src/app/fk/shell/focus.ts` | Moves focus before hiding or changing the old shell. It adds no async producer or admission path and does not itself hide the native frame. |
| `web/src/app/fk/shell/headerView.ts` | Renders private space names, ancestors, title, and rename draft as native nodes. These nodes remain outside synchronous React withdrawal: F01. |
| `web/src/app/fk/shell/model.ts` | Owns shell UI data and sequence guards. Root integration clears it on session replacement. Within-route rename and presence ordering is outside the current teardown model. |
| `web/src/app/fk/shell/pageMetadata.tsx` | Moves the page publication context. Cleanup and later publications use the captured route callback supplied by the island. |
| `web/src/app/fk/shell/presenceMount.ts` | Checks generation and route scope before positioning. Abort hides the open panel and removes DOM listeners and the observer. This cleanup does not include the separate native trigger. |
| `web/src/app/fk/shell/presenceView.ts` | Renders native presence count, names, and accessibility labels. The trigger is part of F01; the separate panel has the abort hook described above. |
| `web/src/app/fk/shell/resize.ts` | Checks the current shell and route; cancels drag listeners and restores body styles on retirement, navigation, or cleanup. Lease-guarded registration prevents old cleanup from replacing current cancellation. |
| `web/src/app/fk/shell/route.ts` | Pure route classification limits the shell to space home, page, folder, graph, and space settings. |
| `web/src/app/fk/shell/storage.ts` | Persists width and collapse preferences with guarded storage access. These device preferences are not private data caches or admission acknowledgements. |
| `web/src/app/fk/shell/subscriptions.ts` | Keyboard and search events capture instance, generation, route lifetime, and pathname. The current-session check rejects events immediately after retirement. The root joins their stream lease. |
| `web/src/app/graph/GraphPage.tsx` | Updates only the metadata hook import to the new context owner. |
| `web/src/app/header/Breadcrumbs.tsx` | Removes the React breadcrumb owner. Pure helpers, queries, rename/navigation commands, and rendering move to the native shell modules. The new rendering shares F01. |
| `web/src/app/header/Header.tsx` | Removes the React header frame. Feature controls remain in HeaderActions and existing components; frame and metadata move to the native shell. The new frame shares F01. |
| `web/src/app/header/HeaderActions.tsx` | Retains the existing feature controls and per-page keys. New shell slots provide the existing providers and route lifetime. It does not create an application root. |
| `web/src/app/header/PagePresence.tsx` | Removes the React presence owner. Native projection, stamped delayed close, and route-scoped panel handling replace it. The native trigger shares F01. |
| `web/src/app/header/SearchBox.tsx` | Removes the React trigger. The native trigger emits a stamped shell message; the retained QuickSwitcher stays in the existing private tree. |
| `web/src/app/page-meta/PageIconPicker.tsx` | Adds route-signal checks before writes and before success/error/toast callbacks. Requests still use the original-session API transport. |
| `web/src/app/presence.ts` | Separates unmount cleanup from data publication. Both use the current context's captured route callback; no new awareness or room owner. |
| `web/src/app/routes/FolderView.tsx` | Updates only the metadata hook import to the new context owner. |
| `web/src/app/routes/PageContent.tsx` | Updates only the metadata hook import; page/editor and storage ownership are unchanged. |
| `web/src/app/sidebar/RecentChangesButton.tsx` | Imports the page-change event from its extracted module. Event identity and current-stamp publication remain. |
| `web/src/app/sidebar/Sidebar.tsx` | Removes width, backdrop, aside, and resize ownership. Navigation, dialogs, Markdown import, and user controls remain under the existing private island. |
| `web/src/app/sidebar/SidebarResizeHandle.tsx` | Removes the React drag owner. Native resize cleanup explicitly cancels active drag work; no second resize owner remains. |

## Binding candidates and unchanged contract

`stage3b-binding-audit.json` records 40 unchanged anchors and five moved
candidates. The candidates are not promoted into the accepted bindings while
F01 remains. The source-sync marker remains at the last accepted product.
No coverage root or existing test exclusion was removed. No TODO was used to conceal
the property violation.

| Binding | Last accepted site | Reviewed candidate |
|---|---|---|
| `GENERATION_CAPTURE_SITE` | `api.ts:159` | `api.ts:153` |
| `ISLAND_WITHDRAW_AND_RELEASE_SITE` | `fk/root/bridge.ts:185` | `fk/root/bridge.ts:239`; blocked by F01 |
| `RETIREMENT_FAILURE_VIEW_SITE` | `fk/root/ReactIsland.tsx:78` | `fk/root/ReactIsland.tsx:92` |
| `ROOT_LOGOUT_LATCH_SITE` | `fk/root/ReactIsland.tsx:133` | `fk/root/ReactIsland.tsx:147` |
| `INVITE_MATCH_SITE` | `fk/root/bridge.ts:16` | `fk/root/bridge.ts:18` |

The original five models, bounds, 27 invariants, four temporal properties,
ten witnesses, and 42 mutants remain unchanged. This review does not claim a
new full shell-lifecycle model, source extraction proof, or complete browser
acceptance. The receipt separates the positive contract checks from the
source diagnostic, the negative TLA trace, and the stale source-sync result.


## Concurrent test helper

Sol added `web/src/app/fk/shell/retarget.steps.tsx` during this review. It is
outside the existing filename patterns. It imports `root/acceptance.steps`
and supplies test fixtures. Its five importers are
`Shell.headerButtons.test.tsx`, `Breadcrumbs.layout.test.tsx`,
`Breadcrumbs.nav.test.tsx`, `PagePresence.test.tsx`, and
`ShareButton.boardRepro.test.tsx`. The guard now excludes that exact helper
path under the approved product-only rule. The README and verify skill list
it explicitly. No broader `*.steps.*` exclusion was added, and F01 remains
independent of this test-only drift.
