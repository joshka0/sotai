# React rerun against the implemented feature

Implementation: `1a587b87` fetched from the implementer's React branch and merged locally into the test branch.
Test corrections: `5a1fd0ba`. The original red baseline remains in REPORT-react.md.

All three files pass: history 20/20, Only me 10/10, real-Postgres HTTP 12/12. H24 passes against the stable
merged-time implementation. Files were run one at a time. The H20/O12 run records observations for the native
build to compare; recording by itself does not establish cross-build parity.

```sh
ACCESS_PARITY_RECORD=/tmp/folio-access-parity-react npx vitest run web/src/app/NodeAccessDialog.history.test.tsx
ACCESS_PARITY_RECORD=/tmp/folio-access-parity-react npx vitest run web/src/app/FolderActions.onlyMe.test.tsx
DATABASE_URL=postgres://postgres@127.0.0.1:5432/folio_access_acceptance_p1 npx vitest run server/authorization/accessHistoryOnlyMe.test.ts
```

H20 records ordered history rows and expanded state for restriction, grant and unrestriction. O12 records the
switch's default state and its actual restricted-create request. On the other build, set
`ACCESS_PARITY_REFERENCE=/tmp/folio-access-parity-react` while running the corresponding native files. The
parity cases skip when neither mode is configured, rather than passing a comparison that never occurred.

The previously attempted browser cases remain blocked by the licensed component/CSS dependencies. They were
not rerun against unchanged prerequisites. No browser readability or complete acceptance is claimed. Web
and browser-harness typechecks were repeated: no new-test errors; the web project retains its licensed-module
errors. H20/O12 assess these representative cross-build observations together with the identical case sets;
they do not prove that every possible UI state on both builds is equivalent.

The subsequent native comparison is recorded in REPORT-main.md: O12 passes; H20 detects different English
date/time presentation between the builds.
