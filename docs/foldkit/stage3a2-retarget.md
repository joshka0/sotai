# Foldkit stage 3A2 test retarget

Topic: `effect-folio-foldkit-frontend`

Product baseline: `8392cc7`. These edits change tests and test fixtures only.
The 26 paths from Terra's receipt are retained. No test was removed.
Two adjacent root scene imports changed because the shared fixture no longer
loads the complete React application for stories and adapter tests.

## Assertion replacements

| Tests | Old setup or assertion | Current setup or equivalent assertion |
|---|---|---|
| `assistant/stream.test.ts` | An unowned private 401 emits the unversioned event and rejects with status 401. | Install the originating session. Assert one stamped 401 signal and request cancellation with `AbortError`. Retirement now aborts the request's own session signal synchronously. Anonymous 401/404 keep their error status and emit nothing. |
| `export/pageExport.test.ts` | An unowned export emits unauthorized. | Install its originating session. Keep the ApiError and exactly one event assertions. |
| `fk/root/acceptance.steps.ts` | A React reporter admits or withdraws native work. | Send authoritative session `Read` and generation-stamped `Unauthorized`. Include `auth` in the published inputs. Construct the shipped view with its resources and instance. |
| `fk/root/session.story.test.ts` | Old branch/reporter publication order fences private work. | Stale read sequence and generation messages fence private work. Keep exact child contents, identities, lifetimes, filters, late-result/error/poll/navigation rejection and no-extra-work assertions. |
| `fk/root/session.story.test.ts` | A new subject or admin flag always replaces the native child. | A new subject withdraws the child, joins release, re-reads and admits a new generation. A same-user admin change updates authorization while retaining the existing report. This retains the authorization assertion under the new same-user continuity contract. |
| `fk/root/session.story.test.ts` | Exact old reporter Commands appear during admission and withdrawal. | Assert one report load, correct child state, no duplicate effects, immediate withdrawal, and release-gated replacement. The new session acceptance file separately checks exact session Commands. |
| `fk/root/auth.scene.test.ts` | React withdrawal closes the dialog without a pending session Command. | Generation-stamped withdrawal closes the same dialog and removes the same private rows. Resolve the new release with a failed close and assert all resulting publications. Alias navigation retains its exact destination, replacement mode and origin lifetime. Resolve observer Commands with their raw child message. |
| `fk/root/bridge.runtime.test.ts` | `withdraw(branch, reporter)` hides and aborts the native slot. | `withdrawIdentity(generation)` hides and aborts it. Keep late-slot rejection and old-release safety. Add the new `retiredGeneration` snapshot field. |
| `fk/root/navigation.scene.test.ts` | Document leave has no owner lifetime. | Stamp the current lifetime on the request and leave Command. All href, destination and state assertions remain. |
| `fk/root/program.runtime.test.ts`, `withdrawal.runtime.test.ts` | Dispatch an untagged unauthorized event; dispose without awaiting release. | Signal the captured installed session and await root disposal. Keep private-request abort, late-data rejection, login gate and empty-root assertions. |
| `header/NotificationsBell.test.tsx`, `PageTimer.test.tsx`, `sidebar/PageTree.live.test.tsx` | Mount the removed NotificationsHost. | Mount a test runner for the shipped `eventsStream`, feed observer, decoder and event application. Socket fakes acknowledge close. All badge, feed, timer, tree, coalescing and rename-focus assertions remain. |
| `offline/syncEngine.test.ts` | Global engine runs without an owner; retry has no client. | Start a client-owned engine before data arrives, pass the same client to retry, and await stop. Keep all creation, parent order, ID handoff, persistence, retry and connectivity assertions. |
| `offline/syncEngine.flush.test.ts` | Request a global run; advance through retry intervals. | Start the owned engine, let startup finish, then mark dirty and run once. Advance 20 seconds, below its 30-second retry interval. Keep exact clear/destroy counts, server text and dirty marker assertions. |
| `offline/ydocPersistence.guard.test.ts` | Persistence fake has no database handle or transaction completion. | Add the handle, transaction acknowledgement and close state used by the shipped persistence close. Keep all reopening and preserved-text assertions. |
| `onboarding/importReport/runtime.test.ts`, `trash/page/list.runtime.test.ts` | Unowned 401 emits unauthorized. | Install an originating session and remove it in cleanup. Keep exact status handling, event counts and fetch counts. |
| `outline/OutlinePanel.test.tsx` | Publish and clear live text without an owner. | Use one stable owner symbol. Keep live heading, notes, foreign-page and fallback assertions. |
| `sentry/sentry.test.tsx` | SentryHost owns auth reads and reporting. | Start the shipped root in a separate DOM wrapper and await its disposal. Keep disabled-reporting, single SDK init and ID-only user tagging assertions. Retained menu tests receive the session projection. |
| `auth/AuthProvider.publicRedirect.test.tsx` | AuthProvider owns the auth query. | Run shipped session Commands and provide its current projection. Keep public-probe counts, login, destination and query cleanup assertions. |
| `auth/SettingsDialog.test.tsx`, `UserMenu.assistantAnalytics.test.tsx` | AuthProvider owns profile reads. | Provide the same Command-driven session projection. Keep actual saved name/avatar and permission visibility assertions. |
| `auth/UsernameField.test.tsx` | Spy on `invalidateQueries(['auth', 'state'])`. | Spy on the session projection's root refresh request and assert exactly one request after the normalized save. Keep the PATCH endpoint/body assertion and every error, Escape, unchanged-value and unset assertion. |
| `invites/AcceptInviteView.test.tsx` | Read auth through the old query. | Provide the session projection and a schema-valid existing user with `createdAt`. Keep submit payload, validation and existing-session control assertions. Signed-in server acceptance remains excluded from 3A2. |
| `editor/collab.test.tsx` | Share identity uses a separate auth query. | Provide the session Command owner's checking/guest/user projection. Keep real awareness identity, anonymous fallback and offline connection assertions. |
| `diagrams/boardCollab.test.tsx` | Board identity uses the old AuthProvider mock. | Provide the current fixed session projection. Keep every board session, offline, dirty and ID-handoff assertion. |

The retained-feature session fixture executes the shipped reducer, API adapter
and Commands. Its no-op release fixture does not establish root teardown.
The root runtime, resource acceptance, and source-bound TLA checks own that claim.
The events fixture executes the shipped event stream and event application.
It does not claim a real server connection.

## Timeout diagnosis

The original root story batch hit its outer deadline. Filters for the first
story, admission, routine search, and even a nonexistent test also hit 30 seconds
before any test started. `DEBUG=vite:transform` showed imports still progressing
through `ReactIsland` and `AssistantMessageContent` to `chatMarkdown`.

The await was Vitest's test-module import. It was not a product release,
retirement, socket-close or persistence promise. The shared acceptance fixture
imported `makeView` from `fk/root/view.tsx`, which imported all retained routes.
The new `scene.steps.ts:6` owns that view construction. Story and adapter
fixtures no longer import it. The same first story then passed in 4 ms;
the complete 12-story file passed. No case is skipped in the final run.

## Verification

Commands use `--maxWorkers=1 --testTimeout=5000 --reporter=dot` and an outer
`gtimeout` per small file set. The receipt records the final run for each path.
Earlier RED fixtures and timeout diagnostics remain described above.
Docker and real-server browser gates are not run in this task.

Final local result: **307 PASS, zero RED**, across 27 test files.
`npm run typecheck` exits 0. These totals count each test once, using its
last applicable run. They include two adjacent root scene files.

A final auth-scene-only import recheck reached its 60-second outer deadline
before any test started (exit 124). Its preceding run passed all four cases.
This is retained as an import-time timeout, separate from the 307 case results.

## Additional acceptance-time fixture correction

`collabOffline.test.ts` retained a by-name deletion assertion, but only its
removed second `clearPersistedState` call recorded deletion in the fake.
The shipped `clearOnDisk` now waits for the current persistence's `clear`.
The fake records deletion when that clear Promise resolves. The original
same-page wait, open count, and by-name deletion assertions remain unchanged.
The first existing-contract run had 52 PASS and this one fixture RED (exit 1).
This correction is part of the separate stage 3A2 acceptance commit.

## Main merge fixture correction

At `30f0b8a`, main requires outcome reason codes, report counts and job metadata.
The [supplemental retarget](main-merge-acceptance.md) records each setup change.
Exact model equality now uses the shipped display projection; all original
display fields remain checked. The browser logout setup requests a root refresh
through focus. Its login, route, removed-row and later-user assertions remain.
No assertion is removed. The supplemental receipt records 139 PASS and both
typechecks at exit 0.
