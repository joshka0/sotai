# Foldkit expected-principal acceptance

The independent contract is the integrator's F01–F21 failure list and ADR 0021.
ADR 0025 R6 requires explicit database clients for transaction helpers.

The browser tests use Chromium, the source server, PostgreSQL, Redis, real
cookies, real WebSockets, IndexedDB and BroadcastChannel. The test shell loads
Vite's React preamble and disables hot reload, so planted faults cannot reload a running check.
It does not start the application until a case asks for
the production Foldkit root. Protocol cases call production browser modules.
F03 and F19 inject response delays and loss at `sotai_fetch`. F08 and F18 register
retained work through the production closure registry to hold the release gate.
F18 checks the pure session transition directly, then runs real HTTP focus refresh.
Its auxiliary sockets stay quiet so a socket refusal cannot satisfy the focus check.
F05–F07 and F20 exercise real sockets separately.

## Run

From the repository root, set `FOLDKIT_TEST_EVIDENCE` to an external directory.
Then run `node e2e/expected-principal-foldkit/run.mjs`.
The runner chooses free ports and uses Compose project `shrike`.
It creates `.env` from `.env.dev.example` with a random instance secret.
It refuses to replace an existing `.env`.
The runner stops its child processes and runs Compose `down -v` on exit.
After the run, remove the generated `.env` and the evidence directory's
`compose.override.yaml` with explicit shell commands.

For focused reruns, set `FOLDKIT_TEST_STAY=1`.
Read `ports.json`. Set `FOLDKIT_TEST_PORT` to its `web` port.
Set `DATABASE_URL` to the runner's PostgreSQL URL for F21's direct job-allocation check. Then invoke:

```sh
node_modules/.bin/playwright test --config e2e/expected-principal-foldkit/playwright.config.ts --grep 'F03 '
```

To stop a retained stack, create `stop-stack` inside its evidence directory.
Keep that runner alive until all tests against its server have finished.
Never change the product head while the source server is running.

For planted faults, set `FOLDKIT_TEST_MUTATE=1` when invoking `run.mjs`.
The mutation runner changes one named product fragment at a time.
It restores the exact original bytes in `finally` and records every result.
It refuses to restore over another writer's change.
Run `git diff` on product files after the mutation run.
A nonzero mutation exit counts as caught only when the report contains a
failing test. Inspect each failure; setup errors do not establish detection.

The existing server acceptance suites cover queue admission, credential
revocation, socket preparation and COMMIT acknowledgement with real PostgreSQL.
The two EP-71 cases now pass a required `Db` to each helper, inside the one
outer transaction. EP-80 uses the same explicit client for staged room content.
EP-84 requires staging before PostgreSQL rejects COMMIT. EP-11 checks the current SCIM group resource.
No product interface changes support these tests.
Use `--testTimeout=60000 --hookTimeout=60000 --maxWorkers=1` for server acceptance.
The first cold page fixture can exceed Vitest's default five-second bound.

## Evidence

Each browser run writes `browser.json`, traces, screenshots and an exit code.
Each mutation writes its exact source replacement, log, report and exit code.
The final task report maps every failure mode to its test and planted fault.
The report also lists uncovered subcases. A passing test is not proof of all
possible schedules, storage failures or browser versions.

Run `npm run typecheck` and
`node_modules/.bin/tsrs -p e2e/expected-principal-foldkit/tsconfig.json --noEmit`.
