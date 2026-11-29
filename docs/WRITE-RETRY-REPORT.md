# Read-only automatic retry

## Contract and failure list

The operator selects GET-only automatic retry on 2026-10-29.
The brief authorizes the regression tests before the implementation.

- A lost PUT or DELETE response must cause one fetch, never a replay.
- POST, PATCH and multipart writes must also report an unknown outcome after a lost response.
- Anonymous writes must report the same unknown outcome.
- Retryable HTTP responses to writes must remain `ApiError`, with one fetch.
- A lost successful response body must not report a successful write.
- Empty successful write responses must remain valid.
- Every shipped language must explain that the server may have applied the change.
- Caller fallback text must not hide the unknown-outcome message.
- GET must retain delays of 400, 1000 and 2500 milliseconds.
- GET must stop retries when connectivity is offline.
- Cancelled reads must preserve their original error.

## Verification

| Check | Result | Exit |
|---|---|---|
| PUT/DELETE regression before the fix | Both send twice; both fail the one-fetch assertion | 1 |
| Full API regression file before the fix | 9 fail, 8 pass | 1 |
| `npx vitest run web/src/app/api.test.ts` after the fix | 17 pass | 0 |
| `npm run typecheck` | Both `tsrs` projects pass | 0 |
| API importers and related callers | 18 files, 170 tests pass | 0 |
| `npm run build` | Production bundle builds | 0 |
| `git diff --cached --check` | No whitespace errors after removing one trailing blank line | 0 |
| Global staged token-limit hook | All eleven files pass | 0 |

The failing-first command is:

```sh
npx vitest run web/src/app/api.test.ts -t 'lost (PUT|DELETE) response'
```

Both failures report:

```text
AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
```

The related-caller command is:

```sh
npx vitest run web/src/app/api.test.ts web/src/app/errorText.test.ts web/src/app/offline/createPage.test.ts web/src/app/offline/syncEngine.test.ts web/src/app/sidebar/PageTree.live.test.tsx web/src/app/assistant/stream.test.ts web/src/app/outline/OutlinePanel.localGraph.test.tsx web/src/app/export/pageExport.test.ts web/src/app/routes/PageContent.fetchPage.test.ts web/src/app/routes/FormDefinitionEditor.test.tsx web/src/app/routes/PageContent.noAccess.test.tsx web/src/app/public/PublicSiteView.test.tsx web/src/app/share/SharedPageView.test.tsx web/src/markdown/folioLinkIndex.test.ts web/src/app/routes/TablePageView.test.tsx web/src/app/offline/syncEngine.flush.test.ts web/src/app/collabAck.test.ts web/src/editor/collab.test.tsx
```

Import searches find eleven tests that import or mock the frontend API module.
The related run includes all eleven. It also includes seven caller suites.
The API tests use fake timers for delays and the real language bundles for error text.
No Docker gate, browser acceptance run, or independent review runs in this task.
The brief forbids Docker gates and delegation. These checks establish local source and test results only.

## Changes

- `web/src/app/api.ts:189` makes only GET eligible for automatic retry.
- `web/src/app/api-transport.ts:2` defines `WriteOutcomeUnknownError`, its `unknown` outcome, and its original cause.
- `web/src/app/api-transport.ts:17` sends one fetch and classifies lost write responses.
- `web/src/app/api.ts:236` also classifies a lost successful write response body.
- `web/src/app/api.ts:269` applies the same transport error to anonymous writes, without adding retries.
- `web/src/app/errorText.ts:163` resolves the typed error before caller fallback text.
- Request bundles provide English and Ukrainian text through the existing i18n registration.
- HTTP responses remain `ApiError`; the request core never reloads the page.
- No HEAD request exists in the frontend, so automatic retry stays GET-only.

The transport helpers move as one group. Their importers use the new module directly.
`api.ts` shrinks from 57,385 to 56,576 bytes. New source files stay below 20,000 bytes.
The oversized main language bundles do not grow.

## Caller audit

| Caller | Finding |
|---|---|
| Shared PUT and DELETE methods | No retry-dependent caller found. Failures reach existing catches. |
| Authorization and assistant runtime APIs | They use `request`; HTTP failures now surface after one write attempt. |
| `offline/createPage.ts:59` | A lost online create response now escapes as unknown outcome instead of creating a local twin. |
| `offline/createPage.ts:61` | Creation while already offline still uses the local queue. |
| `offline/syncEngine.ts:105` | Its POST sends `retryKey: page.id`; its explicit queue remains separate from HTTP retry. |
| `offline/syncEngine.ts:114` | Unknown outcomes remain pending; the queue retains its keyed retry behavior. |
| `app/collabAck.ts:83` and `editor/collab.ts:166` | Websocket state-vector acknowledgements do not use HTTP write retry. |
| `offline/syncEngine.ts:173` | Headless flush uses websocket acknowledgements, not PUT or DELETE replay. |
| `diagrams/BoardCanvas.tsx:1051` | Shared-board autosave has its own raw fetch and timer; this core change does not alter it. |
| `app/App.tsx:42` | React Query retry defaults apply to queries; mutations have no retry override. |

The online-create fallback change is source-traced, not browser-reproduced here.
Its existing component test mocks a raw `TypeError`, so that passing test does not prove the new integration behavior.
The transport cannot tell a rejected connection from a committed write with a lost response.
This task reports that consequence and adds no route exception or replacement queue.

## Evidence for the prior design

The prior `api.test.ts` comment names deployment proxy outages as the reason for retries.
Git blame attributes the retry loop to the imported `32b0997` boundary.
The operator's GET-only decision is recorded in fleet message `81236+1` and the supplied brief.
The ADR records the approved replacement contract.
No issue or error-tracker query is needed to choose the policy that this brief supplies.

## Limits and cleanup

The build reports its existing runtime `/theme.css` lookup and large-chunk warnings.
The lockfile install completes through Socket Firewall; no package file changes.
Build output and installed dependencies are temporary task outputs.
The assigned worktree and its unmerged branch remain for the launching agent.
This task does not push, merge, edit another checkout, or create another worktree.
