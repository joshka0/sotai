# Independent acceptance: Foldkit main

Final code under test: `b2de1c4011297aa182ddbc0417871b4cb57dde70`, merged locally into the test branch.
The first native run used `18f0cff2f2eefa30354a7e659d1406ab0cfdb9f7`. Contract: H01-H25 and O01-O12,
including the timestamp amendment `69dadf5f`. The React baseline report is retained beside this report.

## Results

- Native header runtime: 19 passed; H20 failed a real comparison with the implemented React build.
- Native folder runtime: 10 passed, including O12 compared with React.
- Real-Postgres HTTP: 12 passed, including H24 after the implementation fix.
- Real browser H19/O11: both blocked before feature assertions by the unresolved
  `@heroui-pro/react/css` import. The screenshots show Vite's error overlay, not either feature.

H01-H18 and H21 pass their rendering checks. H08-H10 and H21-H23/H25 pass the HTTP checks.
O01-O10 pass all applicable rendering/HTTP checks, including O04's real tree/search ACL boundary.

### H24: failure verified, then fixed by the implementer

The test opens restricted content through an administrator who has no ordinary access, verifies that its read
was recorded, and then creates another restricted folder before reading the space audit. The audit returns
the older `AdminRead` ahead of the newer kernel event. Its own recorded time is preserved, but the merged list's
times are not newest first. This is an expected acceptance failure under H24, not a missing route field or a
fixture failure. On `b2de1c40`, the unchanged H24 assertion passes: the implementer merged and sorted
the two entry sources by time. No implementation fix was made by the independent test author.

### H20: genuine cross-build presentation difference

Both builds received the same three audit entries, people, targets and times. The test records the React
rows, then compares the native rows in a sequential run. Entry text/order and expanded state match, but
React renders the English timestamp as `1/2/2030, 5:04:05 AM`; Foldkit renders
`02/01/2030, 05:04:05`. H20 fails on that presentation difference. O12 compares the initial switch state
and actual restricted-create request from the two builds and passes. No prescribed date format was invented:
the assertion is that the builds show the same observation.

### Test corrections

Two corrections were independently checked against the failure list after the implementer raised them:

- H10 now gives the instance administrator Manager on the space before checking emails. An instance admin
  without that role must receive an empty audit under H02/H25.
- H22 now attributes each row to the event that added it to the kernel's ungated `spaceEvents`, rather than
  the event that first made it visible to a particular reader. Otherwise a space creation could be incorrectly
  dated to the later manager grant. H23 separately compares the complete gated kernel audit for the reader.

The native variants use the existing Foldkit runtime, shipped observers/commands and QueryStore, following
`header/native/access.test.ts` and `folder/page/writes.runtime.test.ts`. The jsdom dialog shim is the repository's
existing shim. HTTP responses are boundary fixtures, not replacements for a formatter or update function.

Native selector differences: history's named section and Show/Hide toggle; the switch's accessible name
includes its explanation; newly created folder rows are buttons. Assertions accept equivalent English action
words (for example, limiting access or opening to the space), because the contract does not prescribe sentences.

## Open coverage and interpretation

H19/O11 require the licensed CSS dependency before their real-browser checks can run. H20/O12 now execute
against observations recorded from the implemented React branch `1a587b87`; the pre-feature baseline is not
used as the parity reference. Both native case sets have the same contract assertions as React, adapted only
to the harness and selectors. The parity observations are representative, not a proof of all possible UI states. The broader limits and interpretations in REPORT-react.md
still apply. There is no claim of complete acceptance, a build, or container verification.

## Commands (run one test file at a time)

```sh
ACCESS_PARITY_REFERENCE=/tmp/folio-access-parity-react npx vitest run web/src/app/header/native/accessHistory.acceptance.runtime.test.ts
ACCESS_PARITY_REFERENCE=/tmp/folio-access-parity-react npx vitest run web/src/app/folder/page/onlyMe.acceptance.runtime.test.ts
DATABASE_URL=postgres://postgres@127.0.0.1:5432/folio_access_acceptance_p1 npx vitest run server/authorization/accessHistoryOnlyMe.test.ts
DATABASE_URL=postgres://postgres@127.0.0.1:5432/folio_access_browser_p1 npx playwright test --config e2e/access-history-only-me/playwright.config.ts
npx tsrs -p tsconfig.node.json --noEmit
npx tsrs -p tsconfig.json --noEmit
npx tsrs -p e2e/access-history-only-me/tsconfig.json --noEmit
```

First record the React observations with the commands in REPORT-react-implemented.md. Without either
`ACCESS_PARITY_RECORD` or `ACCESS_PARITY_REFERENCE`, H20/O12 skip with an explicit prerequisite rather than
pretending to compare builds. Node and browser-harness typechecks pass. Web typecheck retains pre-existing licensed component import errors;
none names either new native test. Browser artifacts are ignored under `artifacts/`.
