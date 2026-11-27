# Gate changelog

## 2026-10-23 amendment follow-up

- Apply contract amendment `3bbc444`. Remove the four parked scenarios for
  canvas creation, vault route inventory, folder operations and startup work.
- Check 11 removed baseline routes and canvas kind handling. Use the actual
  credential id when the removed create route still works.
- Define B9 folders as parent pages with a PDF child and a relative image.
  Keep duplicate/copy checks on single file pages.
- Keep the 20-minute content cap. Set the regression cap to 60 minutes and
  record the selected cap in both result formats.
- Rewrite only offline-ids case 16. Create a board offline after the editor
  has loaded online. Keep all other existing-gate cases unchanged.
- Verify changed items through focused invocations on product `6c440d7`,
  after initial checks at `5ab6421`.
  Keep first failures and setup refusals. R2 retains the reporter-path fix
  from `dfba1d7` and requires both final receipts.
- Verify board-id case 16 PASS. Keep unchanged case 03 RED. R2 writes both
  receipts and records three failed assertions with no runtime errors.
  Final focused invocations have zero harness errors. Remove owned services,
  synthetic data, the client build, dependency link and edit scratch.

## 2026-10-23

- Add `gate:content-layer23` from the frozen layers 2 and 3 failure list.
  Use real HTTP, MCP, Yjs, private Postgres/Redis and MinIO. Repeat B1–B7
  with the local backend.
- Import retained layer 1 cases. Keep their canonical body, snapshot,
  revision, history, permission, writer and timer assertions. Remove mirror
  assertions only in the new runner's Postgres profile.
- Add runtime filesystem and Git observations with positive controls.
  Add a real S3 upload fault and a deferred Postgres commit fault.
- Run the existing regression gates with S3 settings forwarded to their
  child servers. Require zero full-suite baseline failures. Retain the
  source, fixture and configuration diff for independent review.
- Remove the mirror from the page-write TLA+ model. Keep rule numbers and
  all non-mirror properties. Retain six instances and 18 mutants.
- Fix interrupted command teardown. Wait for child exit and output preservation.
  A real sign-in interruption control verifies all nine tracked outputs.
- Route the runtime receipt through the shared reporter's artifact directory.
  Classify a missing receipt as a harness error. Quote recorded shell arguments.
- Record child Compose ownership. Remove remaining labeled containers,
  volumes and networks after interruption. Keep all cleanup steps active
  when one fails. Verify the cleanup with an injected orphan network.
- Preserve other gates' outputs while each content runner updates its own report.
- Keep the pending code-binding guard unchanged and RED. Record exact
  evidence and unresolved contracts in GATE-REPORT.md and MODEL-REPORT.md.
