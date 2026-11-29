# Independent trash page acceptance

The contract is [the trash failure list](trash-page-failures.md),
`shared/contracts.ts`, and the deleted React page and seven tests at `main`.
The initial trash implementation is `a9963bc`. The verified product commit
is `2fe0bd144abaebe8ab6e25595b35db035bf2aaba`.

## Results

| Check | Result |
|---|---|
| Trash Vitest, eight files | **80 PASS / 0 RED / 0 skipped**, exit 0. |
| Import-report regression suite | **60 PASS / 0 RED**, exit 0 after sharing network helpers. |
| `npm run typecheck` | Exit 0 with the pinned `tsrs`. |
| Browser module `tsrs` and `tsx` import | Both exit 0. These checks do not execute browser scenarios. |
| Added browser scenarios | **26 not run**. Another task gate holds Docker during the preflights. |

No product code changes are part of this test commit. Runtime tests stub
fetch only. The tests use the production commands, update, views, service,
request adapter, ports, and subscriptions.

Preflight observes the `sotai-tasks-gate-12159-27830540`,
`sotai-tasks-gate-52525-9c216f19`, and `sotai-tasks-gate-79766-670452a0`
Postgres and Redis containers during this work. No Docker gate starts here.
No real-server, visual, full-suite, formal, or release acceptance is claimed.

## Failing-first result

The first complete eight-file run reports **76 PASS / 1 RED**, exit 1.
TR-09 fails because an empty page at offset 100 with total 80 shows
`101–80 of 80`. The original React page has the same formula.

The terminal failure is:

```text
TR-09 an empty final page never shows an inverted range after concurrent deletion
Expected element matching text "101–80 of 80" not to exist but it does.
```

Terra changes the product in `2fe0bd1`. The TR-09 assertion stays unchanged
and passes. The final test set also includes three later acceptance checks.
The failing-first result is a recorded terminal observation, not an archived
Vitest JSON receipt. The final run has a hashed JSON receipt.

## Test boundaries

| File | Contract |
|---|---|
| `trash/page/acceptance.steps.ts` | One trash fixture and step library; exact command resolution and dialog lifecycle steps. |
| `trash/page/list.scene.test.ts` | List states, rows, filters, page boundaries, focus refresh, and navigation. |
| `trash/page/actions.scene.test.ts` | Restore, confirmation, busy controls, errors, invalidation, and retention. |
| `trash/page/stale.story.test.ts` | Old list and settings generations cannot change a later model. |
| `trash/page/list.runtime.test.ts` | Real requests, decoding, query encoding, focus streams, stale responses, and cancellation. |
| `trash/page/actions.runtime.test.ts` | Restore toasts, encoded ids, duplicate prevention, settings drafts, and stale mutation results. |
| `trash/page/delete.runtime.test.ts` | DELETE command effects, decoded results, errors, and refresh ports. |
| `trash/page/locale.*.test.ts` | Labels, dates, and errors for every build language; inbound locale changes. |
| `fk/network.steps.ts` | The two generic response helpers shared with import-report tests. |
| `e2e/onboarding/trash-acceptance.ts` | Real-server policy, host integration, native dialogs, URL changes, layout, and write-response loss. |

The paths in the first nine rows are under `web/src/app/`.
The existing onboarding gate owns the trash browser screen through E3.
`e2e/onboarding/cases.ts` registers the new phase. The existing
`e2e/authz-sockets/trash.gate.ts` retains server policy cases T1–T3.

jsdom has no native dialog `show`, `showModal`, or `close` methods. No dialog
methods are stubbed. DELETE effect checks use a minimal Foldkit runtime
that starts the production command. Scene owns its UI dispatch; Playwright
owns native confirmation, focus, and dismissal.

Foldkit 0.168 Scene names retain whitespace. Its nested select labels include
option text. Scene locators use whitespace-tolerant role names and a select
inside its visible label. Runtime and browser checks use normal accessible names.
Closed native dialog nodes remain rendered; Scene checks that the named
confirmation disappears and acknowledges the ended resource mount.

## Failure-list coverage

Browser entries below describe authored scenarios. They have no execution receipt.

| Item | Primary independent checks | Browser-only evidence still pending |
|---|---|---|
| TR-01 | Runtime 401 notification; request abort; ignored ports and focus listeners after disposal. | Anonymous route protection, session expiry, logout, late restore response, and another user. React owns auth and host replacement. |
| TR-02 | Scene hides restricted titles and paths, even when response fields contain them. | Signed-in viewer scope, restore refusal, and private metadata hidden from another instance admin. Server policy owns visibility. |
| TR-03 | Scene loading/error/empty states; runtime HTTP/network errors and failed filter changes clear old rows. | Real server refusal and expired session. |
| TR-04 | Story generations; held list/settings responses; restore completion after a filter change; disposal aborts work. | Late mutation completion across route unmount, logout, and a new user. |
| TR-05 | Runtime list/item/settings/restore/delete/empty field types, missing fields, empty/invalid JSON, and extra fields. | No browser is needed for the decoder contract. |
| TR-06 | A real focus subscription refreshes once, blocks overlap, and keeps offset and filters. | Session-expiry browser case enters through the same focus event. |
| TR-07 | Initial encoded query; date/kind/space changes; offset reset; exact load and navigation commands. | Real URL update, unrelated parameter retention, browser Back, and selected space. |
| TR-08 | Held older response cannot replace newer rows; space options include spaces absent from the page. | Real server response and URL history. |
| TR-09 | First/last page range and disabled states; exact offsets; concurrent-deletion empty page. RED before `2fe0bd1`, now PASS. | No server is needed for the rendered boundary calculation. |
| TR-10 | Title, kind cells, space/path, deleter, date, children, restricted placeholder, and unknown deleter. | Real stored rows appear in the browser scenarios. |
| TR-11 | Build-language scenes, locale-specific dates, and errors after an inbound locale change. | Light/dark desktop/phone axe/layout checks; native focus return and table overflow. |
| TR-12 | Back href and exact navigation command; real toast-port href; restricted toast has no link. | Real URL history, restore destination href, and space destination. |
| TR-13 | Exact selected restore command; encoded id; all restore controls disabled while pending; one POST; localized failure permits retry. | Native restore action and server mutation. |
| TR-14 | Trash reload command; tree/space invalidation arguments; runtime ports; actual returned path and page link. | Conflict restore refreshes the cached tree; restored space refreshes the space list. |
| TR-15 | Normal, renamed-path, and restored-space toast text and destinations. | Real conflict allocation and restored-space result. |
| TR-16 | Restricted-success message contains no private path and has no href or label. | Server scope case guards private metadata; current server policy can omit unreadable rows entirely. |
| TR-17 | No mutation before dialog resolution; correct item/space commands; cancel sends no write; busy confirm is disabled. | Cancel, Escape, backdrop, one pending purge, and scoped empty with server readback. |
| TR-18 | Destructive class, item-specific warning, busy state, and enabled cancel. | Native dialog focus, focus return, and keyboard dismissal. |
| TR-19 | Delete/empty success reloads; empty uses server removed count; both failure paths close and report errors. | Actual purge/empty, server row removal, and scope preservation. |
| TR-20 | Non-admin controls/settings request absent; fetched value; draft survives late read and failure; nullable integer PUT; stale settings ignored. | Server refuses non-admin retention writes. |
| TR-21 | Restore duplicate prevention; route disposal interrupts commands. | Empty-response-loss scenario commits the first DELETE, adds another trash item, and checks that retry cannot remove it. No new write protocol is added. |

## Legacy test ownership

| Deleted React test | New owner |
|---|---|
| Item fields and unknown deleter | TR-10 list scene. |
| Restore path and page link | TR-13 action scene; TR-12/14 normal restore runtime. |
| Actual conflict path | TR-15 conflict runtime; real-server conflict scenario. |
| Permanent-delete confirmation | TR-17/18 action scenes; native browser dismissal and purge scenarios. |
| Restricted title/path and no restore link | TR-02 scene and TR-16 runtime. |
| Kind filter | TR-07 list scene and runtime query check. |
| Empty trash | TR-03 empty scene. |

## Verification commands and receipts

The focused command produces the raw JSON receipt:

```sh
npx vitest run web/src/app/trash/page/list.scene.test.ts web/src/app/trash/page/actions.scene.test.ts web/src/app/trash/page/stale.story.test.ts web/src/app/trash/page/list.runtime.test.ts web/src/app/trash/page/actions.runtime.test.ts web/src/app/trash/page/delete.runtime.test.ts web/src/app/trash/page/locale.scene.test.ts web/src/app/trash/page/locale.runtime.test.ts --reporter=default --reporter=json --outputFile=artifacts/foldkit-trash-acceptance/results.json
npm run typecheck
```

The [committed receipt](trash-page-acceptance.receipt.json) records the tested
source, test hashes, commands, exit codes, totals, and raw receipt hash.
The ignored raw receipt remains at
`artifacts/foldkit-trash-acceptance/results.json` in the task worktree.

The browser command is **not run**:

```sh
npm run gate:onboarding -- --only=E3,X3,X4
```

That selection also includes existing onboarding cases. The gate records
screenshots, HTTP receipts, axe/layout results, and `results.json` under
`e2e/onboarding/artifacts/<run>/`.

## Stage 3A1 boundary

The root now hosts this feature as a Submodel. The step library uses the shipped feature update, view and subscriptions.
The original assertions remain. The [stage 3A1 acceptance map](stage3a1-acceptance.md) and its receipt record the new run and real root lifetime checks.
Earlier results above describe their stated pre-root revisions.
The real-server trash phase ran: 19 PASS, three product RED instances and four harness errors. Its raw result remains failed. See the stage 3A1 receipt for the gate artifacts and review.
The [browser correction report](browser-harness-fixes.md) records the four corrected trash scenarios. Their browser rerun waits for a new Docker slot.
