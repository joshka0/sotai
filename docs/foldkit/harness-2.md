# Foldkit browser harness corrections

Topic: `effect-folio-foldkit-frontend`

This change corrects seven harness cases from the
[first full gate run](gates-2.md). It marks the eighth case **NOT RUN** with a
reason and retains its original assertions. It changes test code only.
The earlier raw failures and archive remain unchanged.

## Assertion and setup mapping

| Findings | Old check or setup | Corrected check or setup | Preserved behavior |
|---|---|---|---|
| G2-01 | Another user's job must return 403 and show forbidden text. | Require 404 and **Not found.** `server/confluenceImportRoutes.ts:54` hides a job from callers other than its owner or an instance admin. | Owner/admin receive the same stored job; another user learns nothing; anonymous requests return 401; private rows stay absent. |
| G2-02 | After logout and another login, the report must show forbidden text. | Require **Not found.**, matching the same intentional 404 contract. | The old poll is retired, its late response is ignored, the URL stays intact and the later user sees no old rows. |
| G2-03 | Visit literal `/d/Guides`. | Read the created folder's stored path from the real space tree, selected by its returned ID. Require folder kind and title before use. | Direct page/folder navigation, query/hash retention, reload, heading, child listing and exact page destination. |
| G2-04 | A folder click must navigate to literal `/d/Guides`. | Require the exact stored folder path from the same fixture. | The folder opens from the empty-root listing and keeps its heading and shell. |
| G2-05 | Dispatch an unregistered navigation event with invented ID 9001. | Observe the application's real retained router and call its `push` with the same URL and state. No product module or export is added. | The editor opens, one history entry is added, search/hash survive, one-shot state clears by replacement and reload shows the page. |
| G2-08/09 | Close/block only sockets whose path equals `/collab`. | Match `/collab/<pageId>`, wait for a real open room, close it, observe CLOSED and require a blocked reconnect. Require an actual storage failure and an unsaved server marker before retirement. | Memory-only Retry saves the exact edit; Discard names one page, supports Cancel, requires confirmation and does not save the discarded marker. |
| G2-10 | A single DOM removal exception is assumed to reject the tracked widget release. | Register **NOT RUN** until the browser fixture proves rejection of that release. Keep the original body and all Reload assertions. | No acceptance is claimed for an unproved failed-release state. |

The intentional 404 is an authorization policy, not a response tolerated as an
alternative. The test now requires exactly 404. Generic child-program 403
handling remains covered by its existing runtime checks.

## Fixture boundaries

`root-observation.ts` already observes the real React provider tree. It now
also captures the retained router's navigator from that application root.
The one-shot state case uses the shipped navigator, which submits a
lifetime-stamped bridge request. It replaces the invented global event ID.
All original history, state, URL and editor assertions remain.

`session-memory-fixture.ts` owns the storage and room fault setup. It records
real socket state, rejected reconnect attempts and observed storage failures.
Each memory scenario saves `session-memory-<action>-prerequisites.json` before
sign-out. The real server read must show that the new marker is still unsaved.
The existing post-Retry and post-Discard server checks remain unchanged.

## Widget execution status

The first run proves that the widget host exists. It does not prove that the
tracked unmount Promise rejects. React's production renderer routes commit
errors through `onUncaughtError`; a DOM removal exception does not guarantee a
synchronous throw from `root.unmount()`.

The case remains registered with the same name and body through `Gate.notRun`.
The driver records **NOT RUN** and the reason in JSON, Markdown and console
output. It does not call the retained body. It records the same status if phase
setup fails or the invocation budget expires before the case. The all-PASS
exit rule remains: a selected **NOT RUN** case prevents exit 0.

The condition for another attempt is explicit: establish a browser fixture
that proves rejection of the tracked widget release. The product must then
offer Reload only after sign-out and retention settle. This change adds no
product hook and makes no claim about that untested recovery path.

## Verification and limits

Both `npm run typecheck` and the browser-module `tsrs` check exit 0 after these
edits. Each check has a 90-second outer deadline. The
[machine receipt](harness-2.receipt.json) records exact commands, exit codes,
source hashes and output.

No Vitest file changes. These files define real-server Playwright gate cases
and their fixtures. The corrected browser cases are **not rerun** in this
authoring task. A combined gate run must verify the corrected setup with
Terra's separate product fixes. No new browser PASS is claimed here.
