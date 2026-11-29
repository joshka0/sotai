# Foldkit stage 3A2 independent acceptance

Topic: `effect-folio-foldkit-frontend`

Product baseline: `8392cc7`. Retarget commit: `29234de`.
The independent author changed test, browser-check and report files only.

Local results do not establish browser, server or built-container acceptance.
The original local receipt records 12 registered browser cases as **NOT RUN**.
The [first full gate run](gates-2.md) now records nine PASS and three harness
prerequisite failures. Memory recovery and failed-widget Reload remain unverified.
The board's second-read 401 prerequisite passes. No raw failure is relabeled PASS.

## Check owners

| Key | Owning test or gate | Evidence boundary |
|---|---|---|
| S | `web/src/app/fk/session/acceptance.story.test.ts` | Shipped session reducer and Commands. Checking, guest, malformed response, refresh ordering, identity change, logout, failed sign-out, retry and discard eligibility. |
| I | `web/src/app/fk/root/invite.acceptance.story.test.ts` | Shipped root update. Focus admission retains the just-accepted user's destination; stale identity, visit or route cannot navigate. |
| J | `web/src/app/fk/session/resources.acceptance.test.tsx` | Shipped resources, cache, offline work, root barrier and actual deferred React root. Delayed island, events, subscription and UI tasks must all join. |
| N | `web/src/app/fk/session/network.acceptance.test.ts` | Shipped HTTP request, unauthorized stream and events socket. Request-start stamps, malformed signals/frames, public exceptions, old/current 4401 and close acknowledgement. |
| C | `web/src/app/fk/session/cache.acceptance.test.tsx` | Real embed view and both mention indexes, plus editor page index. A late old response cannot fill or notify a replacement cache slot. |
| M | `web/src/app/offline/retirement.acceptance.test.ts` | Real volatile recovery, Yjs memory persistence and offline stores. Cross-tab identity, safe refusal, uncertain write, selected discard, older durable copy, two views and blocked read. |
| A | `web/src/app/offline/actions.retirement.acceptance.test.ts` | Actual offline-aware create, discard and retry functions. Retirement joins held fetch, delete and put operations. A possibly committed create cannot publish to the new client. |
| O | `web/src/app/offline/syncEngine.retirement.acceptance.test.ts` | Real sync engine with held server creation and storage startup. Stop joins the active run, clears queued work, retains a possibly committed creation and protects the new client. |
| P | `web/src/app/offline/persistence.retirement.acceptance.test.ts` | Real persistence wrapper against a failed-close database boundary. Exact edits remain available until retry confirms storage and close. |
| R | `web/src/app/fk/root/recovery.acceptance.test.tsx` | Real ReactIsland and confirmation dialog. Each installed language exposes only safe actions. Cancel, page count, changed selection, remount discard and failed Reload retention are checked. |
| L | [Retarget receipt](stage3a2-retarget.receipt.json) | 307 retained local cases. Root, report, trash, auth, awareness, notification, timer, outline, sync and Sentry assertions retain their meaning. |
| D | Existing `propertiesLive.test.tsx`, `treeLive.test.ts`, `collabOffline.test.ts`, and `table-draft-rescue.dom.test.ts` | 53 additional existing cases. One obsolete persistence fake is corrected without changing its assertions. |
| B | `e2e/onboarding/session-acceptance.ts` | First browser run: nine PASS; three harness prerequisite failures. See the [gate receipt](gates-2.md). |
| E | Existing root/onboarding, authz-http, authz-sockets and offline gates | Onboarding exits 1; HTTP authorization exits 0 with 3,253 agreed cases. Socket and offline gates are not run here. See the [gate receipt](gates-2.md). |
| T | `tla/session-teardown/` | Separate source-bound safety and liveness checks, owned by Astra. This author did not run or change them. |
| F | `web/src/app/import/MarkdownImportDialog.retirement.test.tsx` | Actual dialog, session-work registration, stamped 401, cancellation, join and navigation. Added after main merge at `30f0b8a`. |
| U | `web/src/editor/uploads.retirement.test.ts` | Actual attachment requests, response-body fencing and rich-paste sequencing. Added after main merge at `30f0b8a`. |

Every new isolated check protects a failure named before product implementation.
It uses the shipped decision, resource or IO boundary. No product-only export,
flag or injection hook was added. Browser fault injection uses browser APIs.
The session and event fixtures for retained feature tests do not prove root
composition. The runtime resource and shipped-root cases own that claim.

## Failure mapping

This table maps every frozen item to its primary checks. Some items need more
than one evidence level. E, B and T entries are kept separate from local PASS.
A local check does not establish real network, selection, layout or storage
behavior. The first browser run must classify a fault-injection setup failure
before treating it as product RED.

| Item | Checks and exclusions |
|---|---|
| S3A2-01 | S; B held auth boot |
| S3A2-02 | S; B held auth boot |
| S3A2-03 | S, L; E login and onboarding screens |
| S3A2-04 | S boot, decode and retry |
| S3A2-05 | S boot, decode and retry |
| S3A2-06 | S; B held auth boot |
| S3A2-07 | B login/logout/user switch; E root login URL regression |
| S3A2-08 | S, L; E login and onboarding screens |
| S3A2-09 | S boot, decode and retry |
| S3A2-10 | L public redirect; E root public/share/invite and SSO cases |
| S3A2-11 | L public redirect; E root public/share/invite and SSO cases |
| S3A2-12 | B login/logout/user switch; E root login URL regression |
| S3A2-13 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-14 | L public redirect; E root public/share/invite and SSO cases |
| S3A2-15 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-16 | B one auth read; L projection fixtures; source inventory |
| S3A2-17 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-18 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-19 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-20 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-21 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-22 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-23 | I invite completion race; B invite sign-out; E guest invite registration Signed-in acceptance is **excluded**: main removed the server route in `907d5e7`. |
| S3A2-24 | S logout; B invite sign-out |
| S3A2-25 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-26 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-27 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-28 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-29 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-30 | S profile and role continuity; L retained views; E existing onboarding and authz gates |
| S3A2-31 | N request/socket stamping; L assistant stream and export |
| S3A2-32 | N request/socket stamping; L assistant stream and export |
| S3A2-33 | N request/socket stamping; L assistant stream and export |
| S3A2-34 | N request/socket stamping; L assistant stream and export |
| S3A2-35 | N request/socket stamping; L assistant stream and export |
| S3A2-36 | N request/socket stamping; L assistant stream and export |
| S3A2-37 | N request/socket stamping; L assistant stream and export |
| S3A2-38 | N request/socket stamping; L assistant stream and export |
| S3A2-39 | N request/socket stamping; L assistant stream and export |
| S3A2-40 | B private board 401; L board endpoints; E existing share gate |
| S3A2-41 | N public/invite/403 exceptions; E share and socket authorization gates |
| S3A2-42 | N request/socket stamping; L assistant stream and export |
| S3A2-43 | N request/socket stamping; L assistant stream and export |
| S3A2-44 | N request/socket stamping; L assistant stream and export |
| S3A2-45 | S session transitions; J resource join; L root runtime; T teardown safety |
| S3A2-46 | S session transitions; J resource join; L root runtime; T teardown safety |
| S3A2-47 | S session transitions; J resource join; L root runtime; T teardown safety |
| S3A2-48 | J captured client and offline work; B held old read and user switch |
| S3A2-49 | J captured client and offline work; B held old read and user switch |
| S3A2-50 | S session transitions; J resource join; L root runtime; T teardown safety |
| S3A2-51 | S session transitions; J resource join; L root runtime; T teardown safety |
| S3A2-52 | S session transitions; J resource join; L root runtime; T teardown safety |
| S3A2-53 | S failed sign-out; B failed sign-out re-read |
| S3A2-54 | J captured client and offline work; B held old read and user switch |
| S3A2-55 | S failed sign-out; B failed sign-out re-read |
| S3A2-56 | S session transitions; J resource join; L root runtime; T teardown safety |
| S3A2-57 | L root branch stories; E public/share/invite root cases |
| S3A2-58 | L root branch stories; E public/share/invite root cases |
| S3A2-59 | O delayed server creation; cancellation preserves pending record |
| S3A2-60 | M durable discard preservation; P failed persistence close |
| S3A2-61 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-62 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-63 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-64 | N malformed frame matrix; L timer/tree/event consumers |
| S3A2-65 | N malformed frame matrix; L timer/tree/event consumers |
| S3A2-66 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-67 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-68 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-69 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-70 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-71 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-72 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-73 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-74 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-75 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-76 | L events UI, tree and timer; D property/tree contracts; N socket shutdown; B one events connection |
| S3A2-77 | O engine stop/start; L existing sync and flush; D offline persistence; J resource joins; T offline order |
| S3A2-78 | L timer/header events; E existing offline gate announcements |
| S3A2-79 | O engine stop/start; L existing sync and flush; D offline persistence; J resource joins; T offline order |
| S3A2-80 | O engine stop/start; L existing sync and flush; D offline persistence; J resource joins; T offline order |
| S3A2-81 | O engine stop/start; L existing sync and flush; D offline persistence; J resource joins; T offline order |
| S3A2-82 | O engine stop/start; L existing sync and flush; D offline persistence; J resource joins; T offline order |
| S3A2-83 | O engine stop/start; L existing sync and flush; D offline persistence; J resource joins; T offline order |
| S3A2-84 | P persistence close; L headless flush/open editor; D offline session; T handoff |
| S3A2-85 | P persistence close; L headless flush/open editor; D offline session; T handoff |
| S3A2-86 | O engine stop/start; L existing sync and flush; D offline persistence; J resource joins; T offline order |
| S3A2-87 | O engine stop/start; L existing sync and flush; D offline persistence; J resource joins; T offline order |
| S3A2-88 | L sync retry key, parent order and ID handoff; O delayed commit |
| S3A2-89 | L sync retry key, parent order and ID handoff; O delayed commit |
| S3A2-90 | L sync retry key, parent order and ID handoff; O delayed commit |
| S3A2-91 | L sync retry key, parent order and ID handoff; O delayed commit |
| S3A2-92 | P persistence close; L headless flush/open editor; D offline session; T handoff |
| S3A2-93 | P persistence close; L headless flush/open editor; D offline session; T handoff |
| S3A2-94 | P persistence close; L headless flush/open editor; D offline session; T handoff |
| S3A2-95 | O engine stop/start; L existing sync and flush; D offline persistence; J resource joins; T offline order |
| S3A2-96 | O engine stop/start; L existing sync and flush; D offline persistence; J resource joins; T offline order |
| S3A2-97 | O engine stop/start; L existing sync and flush; D offline persistence; J resource joins; T offline order |
| S3A2-98 | **Excluded**: per-user durable offline ownership and migration are a separate design. Current active-run retirement is covered by O/J/T. |
| S3A2-99 | **Excluded**: no new write, receipt, idempotency or optimistic-sync protocol. L retains the existing retry-key and server-ack assertions. |
| S3A2-100 | Receipt, assertion replacement ledger, local/runtime boundary notes; B and E pending real-server execution; T separate formal receipt |
| S3A2-101 | Receipt, assertion replacement ledger, local/runtime boundary notes; B and E pending real-server execution; T separate formal receipt |
| S3A2-102 | Receipt, assertion replacement ledger, local/runtime boundary notes; B and E pending real-server execution; T separate formal receipt |
| S3A2-103 | Receipt, assertion replacement ledger, local/runtime boundary notes; B and E pending real-server execution; T separate formal receipt |
| S3A2-104 | Receipt, assertion replacement ledger, local/runtime boundary notes; B and E pending real-server execution; T separate formal receipt |
| S3A2-105 | Receipt, assertion replacement ledger, local/runtime boundary notes; B and E pending real-server execution; T separate formal receipt |
| S3A2-106 | Receipt, assertion replacement ledger, local/runtime boundary notes; B and E pending real-server execution; T separate formal receipt |
| S3A2-107 | Receipt, assertion replacement ledger, local/runtime boundary notes; B and E pending real-server execution; T separate formal receipt |
| S3A2-108 | C embed/title/mention caches; J late wikilinks and live outline |
| S3A2-109 | C embed/title/mention caches; J late wikilinks and live outline |
| S3A2-110 | C embed/title/mention caches; J late wikilinks and live outline |
| S3A2-111 | J actual deferred widget root and live outline ownership; T release order |
| S3A2-112 | J actual deferred widget root and live outline ownership; T release order |
| S3A2-113 | S same-user profile; L real document/board awareness; E collaborative table browser gate |
| S3A2-114 | A actual create/discard/retry; J joined offline UI tasks; O stopped engine; T offline work barrier |
| S3A2-115 | A actual create/discard/retry; J joined offline UI tasks; O stopped engine; T offline work barrier |
| S3A2-116 | A actual create/discard/retry; J joined offline UI tasks; O stopped engine; T offline work barrier |
| S3A2-117 | S previous-root retry; J root release barrier and all-settled join; T remount order |
| S3A2-118 | I invite completion race; B invite sign-out; E guest invite registration |
| S3A2-119 | D table draft rescue; J deferred roots |
| S3A2-120 | J retired route scopes; C stale metadata; T old callback fence; E markdown/PDF window actions remain browser-dependent |
| S3A2-121 | R recovery actions; S serial retry/discard gates; B pending socket close and widget Reload; T liveness |
| S3A2-122 | P failed close preserves exact Yjs edit through retry |
| S3A2-123 | R recovery actions; S serial retry/discard gates; B pending socket close and widget Reload; T liveness |
| S3A2-124 | S previous-root retry; J root release barrier and all-settled join; T remount order |
| S3A2-125 | S previous-root retry; J root release barrier and all-settled join; T remount order |
| S3A2-126 | J real deferred widget release; R Reload screen; B injected widget unmount failure; T release failure |
| S3A2-127 | R recovery actions; S serial retry/discard gates; B pending socket close and widget Reload; T liveness |
| S3A2-128 | R recovery actions; S serial retry/discard gates; B pending socket close and widget Reload; T liveness |
| S3A2-129 | R recovery actions; S serial retry/discard gates; B pending socket close and widget Reload; T liveness |
| S3A2-130 | M storage loss, principal check and safe refusal; R volatile screen; B memory-only Retry |
| S3A2-131 | M storage loss, principal check and safe refusal; R volatile screen; B memory-only Retry |
| S3A2-132 | M storage loss, principal check and safe refusal; R volatile screen; B memory-only Retry |
| S3A2-133 | M storage loss, principal check and safe refusal; R volatile screen; B memory-only Retry Server-side identity preconditions for a cookie change after the check are **excluded** and belong to offline ownership. |
| S3A2-134 | M selected discard and older durable preservation; R count, cancel, changed selection and confirm; B real discard |
| S3A2-135 | M selected discard and older durable preservation; R count, cancel, changed selection and confirm; B real discard |
| S3A2-136 | M two memory views, merge, acknowledge and repeated destroy |
| S3A2-137 | M selected discard and older durable preservation; R count, cancel, changed selection and confirm; B real discard |
| S3A2-138 | M unconfirmed server write; R uncertain screen forbids Discard; N close acknowledgement |
| S3A2-139 | M two memory views, merge, acknowledge and repeated destroy |
| S3A2-140 | M blocked durable read closes late handle without transaction |
| S3A2-141 | F current success, late 201/401 after session retirement, request join and dialog unmount |
| S3A2-142 | U delayed body, retired attachment success/failure, no later request, no document change or old error; rich paste after session/editor retirement |
| S3A2-143 | F and U current stamped 401 and late 401 across identity replacement |

## Local result

The following 431-case result belongs to the original baseline above.
After main merge, [the supplemental acceptance](main-merge-acceptance.md)
records **139 PASS**, including 53 new cases and items S3A2-141–143, at
`30f0b8a`. Both typechecks exit 0. The two additional report browser cases
subsequently pass in the [first full gate run](gates-2.md).
The supplemental local receipt records the exact source for its stated results.

**71 new checks PASS**, zero product RED, across ten new test files.
**53 existing contract checks PASS** after the documented persistence fake correction.
Together with the 307 retained cases, the final applicable local results total
**431 PASS**. Counts include each test once. The repository and browser-module
`tsrs` checks both exit 0.

## Browser scenarios

The new phase creates its own disposable instance and fresh login token per
case. It does not sign out the shared fixture account's original token.
The existing gate owns context cleanup, service cleanup, HTTP evidence and
screenshots. The new cases save screenshots and the events connection counts.

- A held auth read exposes no private view, request or events connection.
- Login, logout and a second user preserve URL state and hide old private text.
- An expired server session withdraws the page after an authoritative refresh.
- One `/events` connection survives private navigation and closes on logout.
- A held real-server read cannot enter a later user's view.
- Invite sign-out retires the session and retains the public invite URL.
- A private board's later load gets a real 401 after server sign-out.
- Failed sign-out re-reads the server and admits a fresh same-account session.
- A delayed events close shows Retry and prevents early sign-out.
- Memory-only edits reach the server through Retry before sign-out.
- Discard names the page count, permits Cancel, and requires confirmation.
- A widget unmount fault offers Reload after retention and sign-out settle.

The widget and board fault setups are compiled scenarios, not browser evidence.
Their first real run must confirm that the intended widget unmount and second
board load are reached. The gate must keep setup errors separate from product
failures. No new server identity precondition is assumed.

## Reproduction and limits

The commands and limits below describe the original local-test task.
The later [gate receipt](gates-2.md) records the first browser and HTTP runs.

Local test command pattern:

```sh
gtimeout 60s ./node_modules/.bin/vitest run <small-file-set> \
  --maxWorkers=1 --testTimeout=5000 --reporter=dot
npm run typecheck
./node_modules/.bin/tsrs -p e2e/onboarding/tsconfig.json --noEmit
```

`stage3a2-acceptance.receipt.json` records exact file sets, exit codes, counts
and source hashes. The coordinator's reserved-slot command is
`npm run gate:onboarding`. Existing gate run metadata records the exact image,
source revision, screenshots and cleanup result when that command runs.
The separate existing server gates remain necessary for authorization claims.

The product build inputs did not change. Terra's product build receipt remains
separate; this test-only task did not rebuild the image or application.
No Docker service, server, watcher, extra worktree or browser was started.
No live data, shared-service fixtures, credentials or process argument lists
were read or printed.

## Results to classify

The initial delayed-401 check expected an HTTP error after replacement.
The shipped request instead rejects with `AbortError` when its originating
session is obsolete. The corrected check asserts cancellation and proves that
the replacement principal remains installed with no withdrawal or 401 signal.
This is a test expectation correction, not a product change.

The existing offline same-page reopen test kept a by-name deletion assertion.
Its fake recorded deletion only in the removed extra `clearPersistedState` call.
The fake now records deletion when its held persistence `clear` resolves.
All original ordering, open-count and deletion assertions pass.

Remaining browser recovery, built-container and real IndexedDB recovery acceptance remain pending.
The simulated database checks do not certify browser-specific storage behavior.
