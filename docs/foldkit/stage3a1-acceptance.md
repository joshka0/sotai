# Foldkit stage 3A1 acceptance

Independent author: `foldkit-tests`. Product author: Terra.
Contract: [stage 3A1 failures](stage3a1-failures.md), including S3A1-61.
Design: [stage 3 design](stage3-design.md).

## Result

- Product revision: `8edb35e21b0bbe69db1349eb1c3c4d9e59f603a1`.
- Local result: 231 PASS, 0 RED, exit 0 (60 report, 80 trash, 91 root tests).
- `npm run typecheck`: exit 0. The command uses tsrs.
- Separate tsrs check of the new browser modules: exit 0.
- Browser registration: 50 new scenarios, all under `A5` in `gate:onboarding`.
- Browser execution: exit 1. Raw runner totals: 175 PASS, 7 RED, 10 HARNESS_ERROR.
- Independent review: 175 PASS, 3 product RED instances (two defects), 14 harness errors.
- New root phase: 41 PASS and 9 harness errors across its 50 scenarios.
- Onboarding cleanup completed. Its containers, data and build were removed by its runner.
- `npm run gate:authz-http`: exit 0. 3,253 cases agree, zero mismatches, 771 not run.
- Both gate Compose projects have no containers or volumes. Data and build paths are absent.
- No product code or dependency changed. The gates created their own build and server resources.
- No push or merge ran. The compact receipt records source and test hashes.

The local result alone does not accept browser history, portal layout, connection counts, or production startup.
The browser result below records which real-server scenarios passed and which could not establish their contract.

## Test boundaries

The 13 existing report/trash files retain all 140 tests and their assertion meanings.
Their shared steps now import the shipped feature `update`, `view`, and `subscriptions`.
They execute the shipped Commands and API adapters. Only `sotai_fetch` supplies network responses.
No polling or focus stream is copied into a test runtime.

The removed inbound ports are replaced by a test ingress for the feature Message schema.
Trash output observers capture the real Command's toast and invalidation payloads through its effect interface.
Those observers establish the payload contract. They do not establish React toast rendering or QueryClient behavior.
The new root runtime tests call the shipped `startApplication`, with the real bridge, providers, child lifting, and lifetimes.
They stub only `sotai_fetch`. The new browser provider/connection case checks the actual shared cache and host boundary.

Scene checks use the shipped root view's body. They acknowledge the real Mount requests without executing React.
Route scenes assert exact published route and location inputs. They do not add a route display solely for tests.
Native link scenes assert `href` and exact lifted Commands. Playwright checks actual URL changes.
Story checks cover reporter ordering, subject/admin changes, route generations, and stale completion rejection.
No `Navigation.changedUrl`, Scene routing option, or test-only product export is used.

## Check files

| Key | Check |
|---|---|
| R | [Route scenes](../../web/src/app/fk/root/routes.scene.test.ts): every route-inventory branch; encoded, Unicode, malformed, case, slash and host inputs. |
| N | [Navigation scenes](../../web/src/app/fk/root/navigation.scene.test.ts): native hrefs, lifted Commands, document URLs, push/replace/Back state. |
| A | [Auth scenes](../../web/src/app/fk/root/auth.scene.test.ts): alias auth gate; open dialog removal on withdrawal. |
| L | [Locale scenes](../../web/src/app/fk/root/locale.scene.test.ts): each build language reaches an existing child without replacing its slot. |
| S | [Root stories](../../web/src/app/fk/root/session.story.test.ts): admission, reporter ordering, child init, A/B/A, metadata and retired completions. |
| B | [Bridge runtime](../../web/src/app/fk/root/bridge.runtime.test.ts): stale slot release/publication, immediate hide, dialog cleanup, abort and disposal. |
| P | [Application runtime](../../web/src/app/fk/root/program.runtime.test.ts): real auth admission, held report/trash reads, navigation, focus, re-entry and disposal. |
| W | [Withdrawal runtime](../../web/src/app/fk/root/withdrawal.runtime.test.ts): real guest transition during held report/trash fetches; no crash or late rows. |
| I | [Report checks](import-report-acceptance.md): all 60 existing scene, story and runtime tests. |
| T | [Trash checks](trash-page-acceptance.md): all 80 existing scene, story and runtime tests. |
| E | [Browser route/history/provider cases](../../e2e/onboarding/root-acceptance.ts). **Executed; see gate findings below**. |
| ER | [Browser route/host/lifetime regressions](../../e2e/onboarding/root-regressions.ts). **Executed; see gate findings below**. |
| EC | [Browser startup/settings/lazy cases](../../e2e/onboarding/root-context-acceptance.ts). **Executed; see gate findings below**. |
| EL | [Browser locale cases](../../e2e/onboarding/root-locale-acceptance.ts). **Executed; see gate findings below**. |

Fixtures and named steps live in one [root steps file](../../web/src/app/fk/root/acceptance.steps.ts).
The report and trash retain their own steps files. They share only the existing network response helpers.
[Browser observation](../../e2e/onboarding/root-observation.ts) counts actual provider contexts through React's renderer hook.
It does not replace a provider. It counts application roots with a QueryClient provider, so retained editor widget roots are excluded.
The `/events` case separately observes real WebSocket opens and closes.

## Failure map

A browser row names authored scenarios or an existing gate that must run against this revision.
A listed gate is **not** a passing result. Some rows need more than one browser gate.

| Failure | Evidence and remaining browser boundary |
|---|---|
| S3A1-01 | P boots the shipped application; E counts one provider set/root and follows a native link without reload. |
| S3A1-02 | R preserves location inputs; P keeps the cold deep link; E reloads page/folder links and completes login at the original URL. |
| S3A1-03 | R covers every inventory branch. E/ER cover retained views, public/share/invite fallthroughs, admin aliases and real host boot metadata. |
| S3A1-04 | R freezes exact raw prefixes and host precedence. E/ER check public pages with and without sessions, no private sidebar and no `/events`. |
| S3A1-05 | E checks valid and forbidden remembered spaces and NoSpace. Existing onboarding first-run cases own empty-instance choices; root loading/error still need that gate. |
| S3A1-06 | A requires a positive projection before exact replacement Commands. E checks guest login and alias query/history semantics. |
| S3A1-07 | R covers dynamic case, encoded separators, Unicode, malformed escapes, empty folder tails, trailing slashes and exact branch prefixes. Real resource selection is E/ER. |
| S3A1-08 | EC holds the real theme request and checks cleanup before private work. Existing analytics/stale-chunk tests and `main.tsx` order are separate startup evidence. |
| S3A1-09 | E checks one application root/provider set and one history entry. Source audit finds no application BrowserRouter/Routes/Route/Outlet; editor-local roots are retained. |
| S3A1-10 | N checks hrefs and exact child/root navigation Commands. E checks one history entry, no reload, Back/Forward and one visible destination. |
| S3A1-11 | E checks a modified native link in a real new tab. Middle-click, prevented-event, download and non-self-target browser variants remain explicit browser work; Scene cannot dispatch browser defaults. |
| S3A1-12 | N distinguishes file/API/auth/OAuth document URLs. ER follows a real API document link and checks its JSON response. |
| S3A1-13 | N preserves exact push/replace/Go requests. E checks actual navigation and history state; ER checks the state-bearing root event. |
| S3A1-14 | E checks Back/Forward and consecutive same-path entries with distinct keys. Direct reload is checked on a retained page. |
| S3A1-15 | E checks preserved query values and same-path history. T retains URL filter cases. Settings tabs/table row selection also require their retained feature browser gates. |
| S3A1-16 | N preserves both state fields. ER exercises one-shot `startEditing` and replacement cleanup. Existing Base configure tests retain the second consumer; its real-browser dialog remains required. |
| S3A1-17 | E traverses native/React/public boundaries and checks that the previous destination disappears. S rejects stale private publications after a public branch exit. |
| S3A1-18 | S preserves same-path child lifetime. E preserves hash/query; ER opens the editor through one-shot state. Full table row/scroll behavior needs the built browser feature gate. |
| S3A1-19 | E checks SSO error cleanup and sign-in cleanup without losing the target query/hash. Existing onboarding/auth gates own real OAuth/SSO provider redirects and guest publication probes. |
| S3A1-20 | Browser-only: `gate:offline-ids` owns room acknowledgement and URL/cache replacement. N checks replace/preserve-state Command arguments, not offline engine order. Gate not run. |
| S3A1-21 | P runs the real provider tree. E counts contexts; EC opens settings over an editor; ER opens Properties, retained admin routes and an assistant draft. |
| S3A1-22 | E observes one application root, QueryClient, auth and settings context, unchanged client identity and one `/events` socket through React/native navigation. |
| S3A1-23 | R checks all parameters. E/ER open real page, folder, empty-tail, graph, settings, share, invite, public and native routes. Nested editor/Outline consumers need the retained browser feature gates too. |
| S3A1-24 | S preserves routine same-path lifetimes; ER preserves an assistant draft through same-space, cross-space, home and native navigation. Active transport continuity needs the assistant browser case described below. |
| S3A1-25 | B rejects old publication/release; P re-enters a native route; L/EL deliver later locale inputs. Scene does not render React portal contents. |
| S3A1-26 | L checks every build language. EC changes actual theme/width over an editor; EL changes each built language and checks editor identity and the native trash heading. |
| S3A1-27 | ER checks current header/Properties availability and metadata across private/native/public routes. Multi-user presence remains a real socket/browser boundary. |
| S3A1-28 | A removes an open native confirmation; B closes its actual open element. EC checks retained settings Escape/focus. Existing trash Playwright cases own Cancel/Escape/backdrop/busy-dialog focus. |
| S3A1-29 | EC withholds a real lazy route chunk and checks bounded recovery with Retry. Scene cannot prove lazy module execution or browser reload limits. |
| S3A1-30 | S rejects old title/language publications. ER checks public/private title; EL checks document language through a retained/native transition. `gate:theme` owns full public metadata regressions. |
| S3A1-31 | S checks admission without starting auth Commands. P/W use the actual AuthProvider and request adapter. Source audit keeps auth actions/cache writes under the retained React owner. |
| S3A1-32 | P visibly waits for auth; W returns to login. E tests a real login round trip. Existing onboarding gate owns first-account/demo/connection/retry screens. |
| S3A1-33 | S rejects unknown/public/retired reporters. P holds the real auth response and asserts zero private requests before admission. |
| S3A1-34 | A removes the open dialog; B hides and aborts synchronously; W withdraws the real reporter during held fetches. Browser busy-dialog timing also uses existing trash Playwright cases. |
| S3A1-35 | S replaces subject/admin state and ignores old reporter withdrawal. I/T retain disposal and permission checks; cross-account server behavior uses existing report/trash browser scenarios. |
| S3A1-36 | S rejects stale reporter publication/withdrawal and old branch events. B rejects stale native slot registration/release. |
| S3A1-37 | I/T retain actual 401/403 adapter and unauthorized-event assertions. W checks the real auth owner withdraws children; real expired sessions remain in the existing browser cases. |
| S3A1-38 | E/ER open public/share/invite branches with and without a session. S refuses private admission on a public branch. Server capability errors still belong to public/share/auth gates. |
| S3A1-39 | W rejects late private rows after a guest transition. S rejects retired results. Existing trash/report and user-removal browser gates own logout/login as another user and shared-cache clearing. |
| S3A1-40 | E observes stable providers/client and no `/events` close/reopen through private navigation. ER keeps the assistant draft. |
| S3A1-41 | P calls the shipped root, not a copied feature runtime. Source audit confirms the old hosts/programs are absent from the route path. |
| S3A1-42 | N checks lifted child view/navigation. S checks exact report/trash init Commands, subject, admin, search, locale and dialog ID. P exercises real resources. |
| S3A1-43 | I executes the shipped poll subscription, checks no overlap and settlement. P retires real active reads; ER has real-server held-read scenarios. |
| S3A1-44 | T executes the shipped focus subscription and checks URL filters/offset. P checks focus after leaving trash makes no request. E checks same-path history inputs. |
| S3A1-45 | T retains all toast/link/invalidation/list-refresh payload assertions. N checks native lifting. E checks single navigation; existing trash Playwright cases own actual toast/cache refresh. |
| S3A1-46 | S rejects old report/trash lifetime results. P exercises A/B/A with held reads; W rejects late data after withdrawal. ER holds real server reads across navigation. |
| S3A1-47 | All 140 existing I/T tests remain. Existing real-server report/trash scenarios stay registered and unweakened. |
| S3A1-48 | E counts actual `/events` opens, active connections and close on public exit. No socket or provider is mocked in that case. |
| S3A1-49 | ER creates a server page after native navigation and checks the sidebar tree event. Timer/property/comment delivery requires existing page-comments and retained feature gates. No HTTP result substitutes for browser event delivery. |
| S3A1-50 | E proves provider/client continuity; ER proves an assistant draft survives route changes. Active stream continuity is browser-only and remains unproved here; the Bedrock API gate cannot establish it. |
| S3A1-51 | Browser-only: OfflineRuntime remains shell-owned. `gate:offline-ids` must check startup/cleanup against this root. Durable offline ownership and stop-and-wait remain excluded/deferred as stated in the contract. |
| S3A1-52 | Browser-only: `gate:theme` and `gate:authz-sockets` cover retained editor/table/board/public/share paths. Per-feature live connection counts across the new root still need browser observation; no local PASS is claimed for them. |
| S3A1-53 | Browser-only: retained editor widget roots and MemoryRouters require actual click/reveal/link regression under the new document listener. Existing isolated editor checks do not prove that integration; it remains unproved here. |
| S3A1-54 | E counts providers; EC/EL cover settings/theme/locale; T checks toast payloads and existing trash browser cases check rendering. Sentry/report-problem/new-version deployments require their enabled real-browser configuration; not proved by a disabled host. |
| S3A1-55 | B tests delayed props and stale slot/native releases. S rejects old metadata and child lifetimes. These use actual bridge behavior. |
| S3A1-56 | P/W dispose the shipped application and reject late data; B aborts scopes and closes dialogs. ER checks route disposal in the built browser; root portal layout/focus still requires gate execution. |
| S3A1-57 | E/ER/EC/EL run only against the production server build, including real host boot metadata and lazy assets. The production gate executed after GO. Its result has product and harness failures; no blanket production acceptance is claimed. |
| S3A1-58 | This map separates Scene, Story, runtime, source audit and unrun browser evidence. Browser-only rows stay unaccepted until their gates run. |
| S3A1-59 | All 140 prior tests remain. Only boundary wiring changed. Product REDs and the harness correction are recorded below; no skipped assertion replaces them. |
| S3A1-60 | The receipt records revision, file/artifact hashes, exact commands, exits and cleanup. The browser runner already archives sources, screenshots and results for later execution. |
| S3A1-61 | P/W retire real in-flight report/trash reads during navigation/auth withdrawal without crash. S checks ignored Retired completions; ER adds held real-server reads. Root disposal and feature request abort checks remain. |

## Failures found and reruns

1. At `308e53f`, `/S/Eng/P/Welcome/` selected NotFound. The old React route matcher selected Page.
   The failing assertion was retained. `5da2f37` fixed trailing-slash precedence.
2. The shipped root crashed when navigation retired a held import fetch: **All fibers interrupted without error**.
   The root runtime test observed this after real auth admission. `4b193d8` replaced interruption-only completion with an ignored Retired message.
3. That rerun reached an incorrect new harness assertion: it expected the caller-owned root container to disappear.
   The container was empty. The assertion now checks its children are removed. The caller still removes its own wrapper.
   This correction changes no existing report/trash assertion and does not weaken the held-read/crash check.
4. The route fix also changed raw prefix selection. Five probes failed for capitalized/encoded public prefixes and host precedence.
   The design explicitly requires the old exact prefix checks. `8edb35e` restored them.
   These five expectations were rerun unchanged.

The archives distinguish these observations. No browser failure is inferred from an unrun gate.

## Browser execution and limits

Run the new scenarios with:

```sh
npm run gate:onboarding -- --only=A5
```

This selection also runs existing `A5` cases. The new phase is **Foldkit root acceptance**.
The gate creates a disposable real server stack and builds the app. Its receipt and screenshots are under `e2e/onboarding/artifacts/<run>/`.
Do not run it while another gate holds Docker.
The first preflight found `sotai-removal-gate-94918-a510128f-*`.
The second preflight found `sotai-tasks-gate-7113-2ba98b10-*`.
Neither stack belongs to this author; neither was stopped or modified.
The latest check found no gate containers, but `web/dist` existed.
The runner refuses to replace an unowned build (`e2e/onboarding/run.ts:90`). It was left intact.
The coordinator then identified it as Terra's build and removed it.
Docker gates use the slot coordinator at `w76:p2Y`. The coordinator requested onboarding, then authz-http.
The coordinator then granted GO. Onboarding ran first; authz-http ran only after onboarding exited and its containers were gone.

The browser run used test commit `29acafd` and product code from `8edb35e`.
The new browser modules typecheck and register. This first run found nine harness failures in the root phase.
They remain failed in the raw receipt. No test or product change ran during the gate.
The following proof remains outside the executed local suite: browser defaults beyond the modified-click case; active assistant streams; per-feature socket counts; widget click/reveal integration; enabled Sentry/report-problem/new-version hosts; full offline, public metadata, and multi-user feature gates.
These are explicit limits, not completed acceptance.

The local checks created no container or server. The authorized gate runs then created disposable stacks and server processes.
Onboarding removed its owned stack, data and build. Authz-http cleanup is recorded in the receipt.
No watcher or worktree was created. Scratch scripts/configurations were removed after the local checks.
Ignored gate evidence is retained beside the compact committed receipt.


## Gate findings

The immutable raw result is `e2e/onboarding/artifacts/1793276475790-76114/results.json`.
The review is `artifacts/foldkit-gates-findings.json`. It changes no raw status or assertion.
The runner labels Playwright assertion errors HARNESS_ERROR, while locator timeouts become RED.
The review uses the comparator, fixture, screenshot and shipped behavior to distinguish the cause.

| Classification | Instances | Finding |
|---|---:|---|
| Product RED | 1 | TR-21: the client retried an empty-trash DELETE after its first response was lost. The second write removed a newly deleted item. `trash-empty-response-loss.json` records two writes and no remaining item. |
| Product RED | 2 | Phone trash list in light and dark themes: axe reports `button-name` for the Empty trash control. Its visible text is hidden below `md`, with no accessible label. |
| Harness error | 1 | Report logout/poll case asks for User menu on a bare report. Neither the old React page nor the native page has it. Logout is not reached. |
| Harness error | 1 | Trash filter locator partially matches both Space and Type labels. The Type options include Space. |
| Harness error | 3 | Trash restore probes assume anchor roles, the original space slug, or the original page ID. The retained tree uses buttons; restore returns the new slug/ID. |
| Harness error | 2 | Root title probes write Markdown headed **Route heading**, then expect **Root route sentinel**. The actual page shows the fixture's heading. |
| Harness error | 1 | Signed-in invite branch shows its existing Continue/Sign out screen. The probe only accepts guest invitation words. |
| Harness error | 1 | The allegedly forbidden remembered space is published by the fixture and is readable by the invited viewer. |
| Harness error | 2 | Empty-folder and live-tree probes ask for links; the retained controls are buttons. The live-tree failure screenshot shows the new item. |
| Harness error | 3 | Settings/locale probes ask for Edit instead of Live edit. Locale cleanup also calls nonexistent PATCH `/api/me`, masking the original timeout. Preferences use `/api/me/preferences`. |

The two product defects were RED in that run. The 14 invalid probes did not establish their intended behavior.
The root gate did pass provider/client continuity, one `/events` connection, normal Back/Forward, public/host routing, held-read retirement, one-shot edit state, assistant draft continuity, and bounded lazy recovery.
The failed title, locale, settings, forbidden-space and button-role probes still need valid fixtures and a fresh browser run.
The existing runner saved screenshots, HTTP records, server/build logs, axe/layout output and sources. It emitted no Playwright trace.

## Browser test corrections

The [correction report](browser-harness-fixes.md) maps all 14 invalid scenario instances to their test-only corrections.
The original gate report was committed first as `63d258b`.
The correction retains all scenario registrations and each assertion's behavior.
The new local run has 231 PASS, zero failures and exit 0. Repository and browser-module typechecks exit 0.
The browser rerun is **NOT RUN**. The coordinator requires a new Docker slot.
Terra owns the product fixes. No revised browser PASS is inferred from their commits or local checks.

[[effect-folio-foldkit-frontend]]
