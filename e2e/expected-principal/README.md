# Independent expected-principal acceptance

Status: PENDING OPERATOR REVIEW. No push, merge or deployment is authorized.
Read `docs/expected-principal-acceptance.md` for the contract mapping and evidence.

## Runtime checks

Run `bash e2e/expected-principal/run-acceptance.sh 3d85ebc103d95196c560fb312fa2d2e37e8bcfe2`.
The immutable loader reads product modules from that commit. Tests remain in the working tree.
Each server file uses a fresh disposable PostgreSQL 17 container. The trap removes its container and volume.
The script uses one Vitest worker. Each test has a five-second limit.
Server startup has a separate 180-second process limit and 60-second hook limit.
Each file writes its own JSON, log and exit receipt under `artifacts/expected-principal-tests/`.
A process timeout without a fresh JSON report is incomplete evidence. Never reuse an older report.

For one server file, set `EXPECTED_PRINCIPAL_PRODUCT_REF`, `EXPECTED_PRINCIPAL_RUN_LABEL`, and `EXPECTED_PRINCIPAL_RUN_TIMEOUT=180`.
Then run `bash e2e/expected-principal/run-local.sh --config e2e/expected-principal/acceptance.vitest.config.ts <file>`.

Run `bash e2e/expected-principal/runtime-mutants.sh <commit>` for seven client/shared mutations.
The loader applies one mutation to the committed module in memory. It never changes product files.
The separate `skip-socket-admission` mutation uses the PostgreSQL runner and the collab resolved-revocation case.

## Browser cases

Run `./node_modules/.bin/playwright test --config e2e/expected-principal/playwright.config.ts --list` to inspect registration.
All 13 cases remain NOT RUN until the coordinator grants a Docker slot.
When you have that slot, omit `--list`. The fixture starts and removes the real disposable server stack.
The runner retains screenshots, traces and JSON. It does not use the operator's signed-in browser.

## Other checks

Run `npm run typecheck` and `./node_modules/.bin/tsrs -p e2e/expected-principal/tsconfig.json --noEmit`.
Run `./node_modules/.bin/tsx e2e/expected-principal/audit-fetch.ts <commit>` for direct-write transport coverage.
Run `bash tla/expected-principal-writes/check.sh` for the source-bound model and mutants.
The existing fence and page-write-order models have separate owners and receipts.
