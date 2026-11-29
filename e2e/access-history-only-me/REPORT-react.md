# Independent acceptance: React baseline

Contract: `3598fbb69bcb274b9dc4f2c50ba7aa2f2c261096`, extended by the owner's timestamp cases in
`69dadf5fce7229ab4a375ab2af9d0fa135f17b17`. Code under test: `3598fbb6`, a descendant of
the legacy React line. No feature implementation was added by this test author.

Each case has its own test. Cases spanning HTTP and rendering have an additional boundary test with the same
case ID. H20 and O12 are explicit todos until both builds have run. H19 and O11 use Playwright against the real
app, with real HTTP, PostgreSQL, screenshots and axe color-contrast checks. No browser routes are mocked.

## Results

Files were run serially, with one Playwright worker:

- `NodeAccessDialog.history.test.tsx`: 17 failed, 2 passed, 1 todo.
- `FolderActions.onlyMe.test.tsx`: 8 failed, 1 passed, 1 todo.
- `accessHistoryOnlyMe.test.ts`: 6 failed, 6 passed against real PostgreSQL.
- `dialogs.spec.ts`: both blocked before feature assertions by unresolved HeroUI Pro browser imports.

| Case | Result and reason |
| --- | --- |
| H01 | Red: no Access history button. |
| H02 | Green: no history for editor, viewer, guest or admin with `can.audit: false`. |
| H03 | Green: no history on folder/page dialogs. |
| H04 | Red: no collapsed Access history toggle. |
| H05 | Red: no Access history toggle to open the ordered list. |
| H06 | Red: no Access history toggle to inspect the restriction sentence. |
| H07 | Red: no Access history toggle to inspect role words and distinct actions. |
| H08 | Red UI: missing toggle. Red HTTP: missing `people`. |
| H09 | Red UI: missing toggle. Red HTTP: missing `people` after a real user removal. |
| H10 | Red UI: missing toggle. Red HTTP: missing `people` for checking email filtering. |
| H11 | Red: no Access history toggle to inspect token attribution. |
| H12 | Red: no Access history toggle to inspect the recorded administrator read. |
| H13 | Red: no Access history toggle to inspect missing-target fallbacks. |
| H14 | Red: no Access history toggle to inspect less common entry kinds. |
| H15 | Red: no Access history toggle to check pagination. |
| H16 | Red: no Access history toggle to trigger the failed audit request. |
| H17 | Red: no Access history toggle to check refresh after an administrator's change. |
| H18 | Red: missing named, keyboard-operable toggle and expanded state. |
| H19 | Blocked: browser app cannot render; licensed HeroUI Pro imports do not resolve. |
| H20 | Todo: cross-build comparison follows the React baseline. |
| H21 | Red UI: missing toggle. Red HTTP: audit entries lack `time`. |
| H22 | Red: event times are absent, so normalized actual times are NaN instead of the log's event times. |
| H23 | Green: removing time leaves exactly the kernel audit for the same reader and space. |
| H24 | Red: kernel entries lack times; recorded administrator read retains its own time. |
| H25 | Green: denied readers receive empty entries and no names, counts or times. |
| O01 | Red: no Only me switch. |
| O02 | Red: the audience/administrator-read explanation is missing. |
| O03 | Red UI: missing switch. Green HTTP: restricted creation gives its creator Manager. |
| O04 | Green HTTP: viewer tree/search hide the restricted folder and its child; manager retains them. |
| O05 | Green: ordinary creation omits `restricted` and closes on success. |
| O06 | Red UI: missing switch. Green HTTP: token refusal creates no folder or log write. |
| O07 | Red: missing switch prevents the reset-on-reopen check. |
| O08 | Red: missing switch prevents keyboard toggle and restricted Enter submission. |
| O09 | Red: missing switch prevents restricted create and mounted-tree refresh. |
| O10 | Red UI: missing switch. Green HTTP: writable-folder guest can create their restricted child. |
| O11 | Blocked: browser app cannot render; licensed HeroUI Pro imports do not resolve. |
| O12 | Todo: cross-build comparison follows the React baseline. |

The unit/HTTP red reasons are expected missing UI/route fields. The browser failures are prerequisites, not
accepted feature reds. Nothing here claims release acceptance, browser readability, or container verification.

## Interpretation and limits

- H20/O12 require both builds; no passing comparison is invented for the React-only stage.
- H17 uses an instance administrator who manages the space. A space manager who is not an instance
  administrator changes a space grant without an audit entry under rule 140; expecting an entry for that
  operation would contradict the contract's stated limit.
- H14 uses the actual wire kinds: space creation, deletion, moved grants, invitation, and a grant expanded
  from a batch. The kernel does not emit an `AdminBatch` audit row. H22 separately exercises the batch event
  and compares every expanded row with the single batch timestamp.
- Search indexes pages rather than folders. O04 creates a child through the real HTTP page route and checks
  the search endpoint used by the quick switcher; it does not claim to open the quick switcher in a browser.
- O09 mounts a tree query consumer to check invalidation without reload; visual sidebar rendering is not
  covered by that unit test.
- H13/H14 do not impose exact fallback prose where the contract leaves it open. They require nonempty
  meaningful rows and reject IDs and raw JSON.
- Times accept ISO strings or millisecond numbers; the contract does not choose an encoding. Display tests
  require both date and clock time without prescribing locale punctuation.

## Commands

Use dedicated, disposable databases; the HTTP fixture isolates and drops its own schema. The browser
fixture creates neutral accounts/spaces in its database and never resets an existing database.

```sh
npx vitest run web/src/app/NodeAccessDialog.history.test.tsx
npx vitest run web/src/app/FolderActions.onlyMe.test.tsx
DATABASE_URL=postgres://postgres@127.0.0.1:5432/folio_access_acceptance_p1 npx vitest run server/authorization/accessHistoryOnlyMe.test.ts
DATABASE_URL=postgres://postgres@127.0.0.1:5432/folio_access_browser_p1 npx playwright test --config e2e/access-history-only-me/playwright.config.ts
npx tsrs -p tsconfig.node.json --noEmit
npx tsrs -p tsconfig.json --noEmit
npx tsrs -p e2e/access-history-only-me/tsconfig.json --noEmit
```

Node typecheck passes. Web typecheck has pre-existing HeroUI Pro import/type errors; no error names either new
React test. Browser artifacts are ignored under `artifacts/`; the browser log names missing
`@heroui-pro/react/native-select`, `data-grid`, `chat-list-view`, `chain-of-thought`, and other licensed modules.
