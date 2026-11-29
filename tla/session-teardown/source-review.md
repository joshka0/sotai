# Session teardown source review

Topic: `effect-folio-foldkit-frontend`

Reviewed product commit: `fb0d969383b87ff1d1d46a099d0f76160aa77246`.
Previous binding: `a7a94286008fd0691fbbe48484819b739d96f6fd`.
The [board room review](board-room-review.md) maps the six later changed
product paths. It adds two owner anchors and keeps all 51 earlier anchors.
The [board portability review](board-portability-review.md) follows the
revised helper pins and eight hook/consumer paths. It adds one React
subscription anchor and keeps all 53 earlier anchors.
The same follow-up review records the later pure selection extraction at
`0eccb7a6`; it changes no lifetime or asynchronous step.
The [Stage 3B fix review](stage3b-fix-review.md) closes F01 at the source and
bridge/DOM boundary. The [earlier failure](stage3b-review.md) remains recorded
at its original product commit.
Initial safety binding: `4383594e4a7548cf777efbf2be4a40227b755d43`.
Model extension commit: `9e48963`.

All 54 source sites are bound with no TODO. Five Stage 3B sites moved and
six new sites bind native frame, title, and deferred-island ownership. The original review
below covers the liveness extension and its owners. The [main merge review](merge-review.md)
covers all 31 drifted paths since the previous binding, one moved site, and
six new sites. The [gate RED review](gate-reds-review.md) covers the later
Settings focus and language-choice fixes. Their four changed files leave all
45 anchors unchanged. The models remain bounded contracts, not an executable
translation of TypeScript.

## Review outcome

The earlier description omitted progress, rejected close recovery, module
caches, deferred widget roots, offline UI work, remounts, and invite races.
The extension makes those steps explicit. No mapped product violation was
found in this source review. The final gate receipt is separate evidence.
No product code or product test was changed by this task.

| Change group | Review result |
|---|---|
| `4f22813`, `be884f1`, `01e821f` | Persistence recovery keeps a document or snapshot; failed retirement offers recovery; release joins persistence closures. |
| `44df996`, `43a076d` | Replacement roots retain the previous release; rejected offline stops and dirty writes can retry. |
| `52b1054` | Release observations time out without completing physical work; storage retention gates widget Reload. |
| `2c009e3`, `0a0a4aa` | Memory-only sync/discard paths add retention outcomes; their internal algorithms remain outside these models. |
| `8392cc7` | Product and documentation head for the first liveness binding. |
| `2c760cc`, `874b402`, `30f0b8a` | Main merge, Markdown import retirement, and attachment retirement. The six added sites use the existing generation and work-join rules. |
| `4e5d2bb4`, `8f7a3b31`, `020a8b65` | Settings focus restoration and language-choice guards; the final head also contains test-harness changes. Private island ownership, observer generation guards, and teardown barriers remain unchanged. |

The design and failure list are the contract. Git history and direct source
reads establish the action mapping. Fleet messages 81258+1 and 81788+1
identify the initial-load and remount failures. No subagent was used.

## Session and admission

- `web/src/app/api.ts:153` captures a request's original identity and revision before asynchronous work.
- `web/src/app/fk/session/unauthorized.ts:40` rejects retired, replaced, and absent identities. `signalUnauthorized` withdraws before sending the event.
- `web/src/app/fk/session/update.ts:16` increments request sequence and enters `Retiring`; old request results cannot replace that phase.
- `web/src/app/fk/root/bridge.ts:269` ends native scopes and publishes retirement through `flushSync`. The React route slot remains available for the failure portal.
- `web/src/app/fk/session/update.ts:96` starts an authoritative auth read after sign-out settlement. Sign-out rejection does not create a guest.
- `web/src/app/fk/root/program.tsx` records retirement before publishing the next model. Admission clears module caches, creates a new client, and reserves its island.

These owners map the original `Retire`, `Release`, `ReadAuth`, `Admit`, and
callback actions. Withdrawal is atomic only under the existing assumption
that its synchronous callbacks return normally. Runtime DOM visibility is
not established by the model.

## Physical release and observed failure

- `web/src/app/fk/session/resources.ts:148` keeps a physical `Release` with running, failed, or done status.
- `web/src/app/fk/session/resources.ts:36` observes that work with a 15,000 ms timer. Timeout rejects the observer without aborting or replacing the work.
- `release()` returns the existing running observation or completed work. Only a failed physical release starts another attempt.
- `web/src/app/fk/session/update.ts:87` exposes failure and accepts a retry only for the current failed retirement.
- `web/src/app/fk/root/ReactIsland.tsx:94` renders an alert and recovery action outside the private provider subtree. English and Ukrainian text is registered in `app/i18n/session/`.

`CompleteRelease` represents physical settlement. `ObserveResult` and
`ObserveTimeout` represent the separately delivered result. `Retry` rejoins
running work. The model permits a visible failed state while physical work
remains pending; that state never permits admission.

The source joins island release, widget results, other activity, editor
closures, dirty writes, persistence closures, and retention. `allSettled`
keeps one failure from skipping other cleanup. The new recovery upload can
add work before the final result; it stays inside the same release promise.
Its transfer and acknowledgement logic is outside the model.

## Readiness, persistence, and document ownership

- `web/src/app/collabOffline.ts:267` awaits initial loading before the editor becomes ready. Disposal joins this readiness promise.
- `web/src/app/offline/ydocPersistence.ts:256` waits for `whenLoaded` before storing a snapshot or closing the current IndexedDB handle.
- `persistYDoc.watchLoading` resolves readiness from current-instance sync or database-open failure. The installed y-indexeddb source suppresses `synced` after `_destroyed`.
- `web/src/app/offline/ydocPersistence.ts:199` writes the snapshot with a read-write transaction and closes the recovery handle.
- `web/src/app/offline/ydocPersistence.ts:46` retains failed closure records and retries them explicitly. A pending close remains single-flight.
- `web/src/app/collabOffline.ts:119` joins all closure tasks and calls the editor document finalizer only after they succeed.
- `web/src/app/offline/syncEngine.ts:292` destroys the headless Y.Doc in a nested `finally`, including rejected persistence closure.
- `readPersistedState`, `copyPersistedState`, and `seedLocalPage` use the same nested finalizer rule.
- The editor and board callers now let `OfflineSession.dispose()` own document destruction. Share sessions without that owner still destroy their documents directly.
- `web/src/diagrams/boardRoom.ts:35` now owns board room creation and close. `boardCollab.ts:122` retains the React effect owner. The [board review](board-room-review.md) traces readiness cancellation and the unchanged storage join.

The modeled pending edit is neither acknowledged nor explicitly discarded.
For its IndexedDB close path, rejection keeps the editor document or a
recoverable snapshot. Successful closure confirms retention before admission.
The snapshot represents bytes in the current tab, not durable browser-crash
recovery. Serialization is assumed to return normally.

The newer `accepted` path can acknowledge a snapshot through server recovery
or explicit user discard. Those decisions, Yjs content, multiple snapshots,
and the memory-only recovery protocol are not represented by `CloseSettles`.
This binding does not certify S3A2-130 through S3A2-140.

## Deferred widgets and module caches

- `web/src/editor/react-host.ts:32` schedules unmount with a timer and records its promise. It retains a rejected promise.
- `web/src/app/fk/session/resources.ts:168` waits after island release; parent cleanup alone cannot satisfy the barrier.
- A failed unmount stays failed. The model never retries that React root or calls it released.
- `web/src/app/fk/session/resources.ts:73` confirms closures, dirty writes, and retained copies before Reload.
- `releaseSession` preserves requested logout before returning widget failure. The UI checks retention again before calling `location.reload()`.

`WidgetTimer` can succeed or fail. The Reload branch requires retained data
and settled non-widget cleanup. Reload ends the modeled old tab; it is not
an in-tab admission. The precise logout/reload path remains source-reviewed,
not modeled by the two-root companion.

`web/src/sessionCaches.ts:7` calls the registered module clearers.
The source clears both retirement and admission boundaries. QueryClient
clearing alone does not touch these modules.

| Cache | Completion and ownership review |
|---|---|
| EmbedView | `web/src/markdown/EmbedView.tsx:67`; original promise identity guards fill and deletion; its clearer removes cache and in-flight slots. |
| wikilinks | `web/src/markdown/wikilinks.ts:145`; original request identity guards fill and deletion; its clearer removes both maps. |
| folioLinkIndex | `web/src/markdown/folioLinkIndex.ts:122`; success, failure, deletion, and notification all check the original promise. |
| mentionIndex | `web/src/markdown/mentionIndex.ts:121`; loading callbacks check the captured cache slot. |
| page-index | `web/src/editor/page-index.ts:67`; refresh callbacks check the captured cache slot. |
| liveDocText | `web/src/app/liveDocText.ts:61`; cleanup checks page and owner. `web/src/editor/live-doc-publisher.ts:10` also checks captured session revision before publication. |

`VolatileCaches` uses one same-key slot for each named module. The source
review maps promise, object, owner-symbol, and revision guards to that slot
identity. It does not prove cache payload decoding or every concurrent key.
Editor mention and preview indexes, tree reveal, and assigned-ID caches
remain under the original source coverage, not separate new model instances.

## Offline work and other resources

- `web/src/app/offline/sessionWork.ts:30` aborts and awaits tasks held by the original client.
- `web/src/app/offline/createPage.ts:60`, `web/src/app/offline/discardPage.ts:6`, and `web/src/app/offline/syncEngine.ts:380` all use `withSessionWork`.
- Create checks its signal before publication; manual retry captures its engine; discard stays tracked through registry and document work.
- `web/src/app/offline/syncEngine.ts:408` aborts the engine, removes restart sources, and joins readiness, active work, and dirty writes.
- `web/src/app/offline/syncEngine.ts:347` refuses retired engines and queued restarts.
- `web/src/app/offline/syncEngine.ts:112` retains an interrupted local record and waits for the existing handoff contract.
- `web/src/app/fk/session/privateSubscriptions.ts:29` waits for private stream lease finalizers.
- `web/src/app/fk/events/subscriptions.ts:18` unsubscribes, cancels, and waits for socket closure before releasing its owner.

These paths map `StartWork`, `WorkSettles`, the four abstract workers, and
the original offline model. Cancellation is not a server acknowledgement.
No new per-user durable ownership or server identity precondition is proved.

## Root replacement and invite refresh

- `web/src/app/fk/root/ReactIsland.tsx:149` records the request synchronously before the queued Logout message.
- Root disposal captures this latch and publishes the previous-release barrier before disposing the runtime.
- `web/src/app/fk/root/releaseBarrier.ts:8` retains failed work and joins repeated calls while it runs.
- `web/src/app/fk/api/session.ts:70` waits for that barrier before fetching auth. Cleanup failure reaches `PreviousReleaseFailed` and its recovery action.
- `RootRemount` checks one logout and one replacement. Its progress assumption includes cleanup and sign-out settlement.
- `web/src/app/fk/root/bridge.ts:18` requires the originating route. Guest invite results may match only the immediate successor with the accepted user ID.
- `web/src/app/fk/root/commands.ts:50` checks the same origin again immediately before navigation.

`InviteRefresh` covers the guest-acceptance race. It includes a later
same-user generation, another user, a changed route, and delayed navigation.
It does not execute the invitation API or cover all authenticated invite UI.

## Evidence limits

- The source guard checks commit drift, site presence, and coverage. It does not extract guards or execute TypeScript.
- The companion models are not a mechanically checked refinement of the original model.
- Scheduled JavaScript cleanup, timer execution, and message delivery require the weak fairness documented in the README.
- Readiness additionally needs initial-load settlement. Root progress needs cleanup and sign-out settlement.
- No property assumes that a person clicks Retry or that storage eventually succeeds.
- No product typecheck, build, browser gate, or product test was run by this formal-only task.
- Browser visibility, actual widget roots, IndexedDB contents, and S3A2-129 through S3A2-140 still need independent acceptance.


## Product-only drift comparison

The coordinator approved exclusions for `*.test.*`, `*.spec.*`,
`acceptance.steps.*`, `testSupport*` components, and `e2e/` directories.
The first final gate returned 2 while Sol changed 18 test paths. Its five
models, ten witnesses, and 42 mutants passed. These changes were source
drift within the old coverage rule, not a product counterexample.

The revised guard keeps all coverage roots and every other product path.
It compares tracked, staged, and untracked product changes against the
current reviewed commit. It rejects a source binding into an excluded test path.
The exclusion rule is documented in the README and verify skill.


A later test edit changed `root/scene.steps.ts`, outside the naming patterns.
Its only importers are the four root scene tests. The support audit also
identified `fk/network.steps.ts`, `root/testRoute.tsx`, and
`public/PublicSiteView.testSupport.tsx`; their importers are tests or these
support modules. The guard excludes these four exact paths. It keeps
`tables/fixtures.ts`, which supplies values to product components.


## Main merge binding

The [merge review](merge-review.md) records every drifted product path and the
six added sites. `GENERATION_CAPTURE_SITE` moved from `api.ts:198` to
`api.ts:159`. The other 38 earlier anchors remain at their original lines.
`shared/contentIngest.ts` and `shared/onboarding.ts` now join the coverage list
because the merged contracts reexport their definitions. No coverage root or
product path was removed. The test exclusion rule is unchanged.

The new import and upload calls use the originating query client to join
network work. Their response, body-read, retry, error, and UI continuations
retain the starting session or revision. The generic model represents these
as owned work and guarded delayed callbacks. It does not add a separate model
of ingest contents, file insertion positions, or server acknowledgement.


## Gate RED binding

The [gate RED review](gate-reds-review.md) traces `UserMenu`, `Menu`, root
profile observers, and i18n state against the existing bindings. The source
comparison reports only those four product files. All 45 anchors and their
31 owner files are unchanged from the previous reviewed product commit.
`gate-reds-binding-audit.json` records this comparison.

Settings focus uses an instance ref inside the existing private island.
Language persistence captures the original session and checks it after the
language switch and profile write. Root profile reconciliation retains its
generation and sequence guards. The added language-choice revision does not
change retirement or admission. Exact focus behavior and ordering between
language choices in one session remain outside these teardown models.


## Stage 3B review and fix

The [Stage 3B review](stage3b-review.md) found F01 at `2e9f89a7` after reviewing
all 38 product paths. Its source trace violates `PrivateIslandsAreCurrent`,
so that review did not advance the binding. The [fix review](stage3b-fix-review.md)
traces the native frame owner added by `5cece6f9`, promotes the five moved
anchors, and adds four native frame/title sites. The deferred-import review
at `a7a94286` adds two further sites. Sixteen bridge/DOM checks
pass with the original F01 condition unchanged. The preserved negative TLA
trace still catches the old missing-withdrawal action.

The concurrent `fk/shell/retarget.steps.tsx` helper imports acceptance fixtures
and has only test importers. It joins the exact test-support exclusion list.
No product path is excluded. The exact `fk/shell/native-runtime.steps.ts`
helper also has only a test importer and joins the support list. No broad
steps-file exclusion was added. The native-frame check is separate from
full-root and browser acceptance.
