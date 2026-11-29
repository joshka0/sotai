# Viewer refusal gate

This gate checks ADR 0034 (collaborative update refusal and confirmation)
against the real product. Its cases come from `FAILURE-LIST.md`; every test title
starts with its case id, for example `[VF-12]`. An independent author wrote the
tests from the ADR and the failure list. The implementer must not weaken them.

## Run

```
npm run gate:viewer-refusal
```

Needs Docker, a built `node_modules` (see the root README) and free ports 4896,
5496 and 6396. Change them with `VF_SERVER_PORT`, `VF_PG_PORT` and `VF_REDIS_PORT`.
The run takes PostgreSQL and Redis from a disposable Compose project, builds the
web client when its inputs changed, starts the real server in production mode, runs
all phases, writes the report and removes everything it started.

Run one phase or a few cases:

```
npm run gate:viewer-refusal -- --phase=server
npm run gate:viewer-refusal -- --phase=client 'VF-2[6-9]'
npm run gate:viewer-refusal -- --phase=browser VF-01
```

Arguments after the phase flag are regular expressions for case titles.
The exit code is 0 only when every selected case passes.

## Artifacts

- `report.md`: per-case table with the first failure line of each failing case.
- `artifacts/run.json`: source commit and branch, exit codes, ports, cases.
- `artifacts/server.log`: the server's output with tokens redacted.
- `artifacts/test-results/<case>/`: for each browser case, a Playwright trace,
  screenshots and, for a failure, a video. Open a trace with
  `npx playwright show-trace <path>/trace.zip`.

## Phases

| Phase | File | What it drives |
| --- | --- | --- |
| `server` | `server-*.gate.ts` | Real server, real WebSocket, real Postgres. The client only sends and records frames. The bytes come from the ADR table, not from product code. |
| `client` | `client-*.gate.ts` | The real `PrincipalWebsocketProvider`, `Y.Doc` and `trackServerAck` from `web/src/app` over a real WebSocket. A scripted server (`scripted.ts`) accepts, refuses, delays or repeats frames. |
| `browser` | `browser-*.spec.ts` | Built web client in Chromium, real server, real IndexedDB stores. |

The client phase detects the build from the source tree: with `web/src/app/fk/session/unauthorized.ts` (Foldkit) it installs the owner through the generation controller `installSession`; otherwise (React) through `observePrincipal`.

Each case makes its own space and users, so no case resets the server.

## Assumptions the cases make

The ADR fixes bytes and the English sentence, not component names.

- The sentence is "Changes not saved because you can only view this page. Your work is
  kept on this device." A case accepts it as visible text, or in the accessible name
  of the editor's status chip, or inside the offline panel, and matches the two halves
  `can only view this page` and `work is kept on this device`.
- `VF-54` finds the notice key by searching the `en.json` bundles for that sentence.
  It then checks every other language file beside it. It fails until the key exists.
- A client confirms through the existing `ServerAck` surface: `isConfirmed()`,
  `pendingSince()`, `whenConfirmed(ms)`, `subscribe()` and `dispose()`. The client
  cases do not need new names, but they call `whenConfirmed` to start a checkpoint.
- The browser reads the stores `owned-dirty`, `owned-pages`, `pages`, `dirty` of the
  `folio-offline` database and the databases `sotai-y2:[owner,page]`. It never
  reads a refusal field, because the ADR does not name one.

## Cases not covered here

| Case | Reason |
| --- | --- |
| `VF-09` | React has no controlled-retirement recovery (ADR 0021). Run it on Foldkit `main`. |
| `VF-11` | It needs a hold on the dirty-store read and on cleanup. No real boundary offers one without a test-only hook. |
| `VF-40` across builds | This directory checks one build. Run the `server` and `client` phases on the other build's checkout for the same bytes. |

`VF-22`, `VF-38` and `VF-49` pass on the old code: they guard behavior that the fix
must keep (denied rooms stay denied, remote edits and untouched viewer sessions
create no pending work). Every other case is red on the old code. Two cases
contain a guard part before their red assertion: `VF-45` (legacy records stay
untouched) and the insertion, replacement and delete-all variants of `VF-02`
(the old code already keeps those copies, but sends no refusal).

On Foldkit main, `VF-04` and `VF-35` also pass before the checkpoint change.
EF01 already tracks deletion intervals. These cases still guard retention and
reconnect behavior; they do not prove the new type-4 refusal.

## Built container

Run the same independent server cases against the built image:

```
gondr run -- docker build --secret id=heroui_auth_token,env=HEROUI_AUTH_TOKEN -t sotai:viewer-refusal-react .
python e2e/viewer-refusal/container-run.py sotai:viewer-refusal-react
```

On main, use the tag `sotai:viewer-refusal-main` in both commands. The runner
uses ports 4898, 5498 and 6398. It removes its disposable app, database, Redis
and network. It writes the image ID, exit codes and independent JSON report
to `runs/container-result.json` and `runs/container-server.json`.

## Full unit suite

After the gate ends, run the full existing unit suite with disposable services:

```
python e2e/viewer-refusal/unit-run.py
```

For a concurrent main checkout, use `--pg-port 5500 --redis-port 6400`. This
runs `npm test -- --testTimeout=30000 --hookTimeout=60000` with JSON reporting. It supplies its own
PostgreSQL and Redis, removes them, and writes `runs/full-unit-result.json`
and `runs/full-unit.json`. It refuses a worktree with `.env` or `data/`. It supplies the
public SCIM, local asset and URL fixture settings from the existing
expected-principal acceptance runner.

The committed summaries are `artifacts/unit-summary.json` and
`artifacts/container-summary.json`. Raw reports and traces stay with retained
run evidence.

## Search control on React

To compare the existing search suite, export the React baseline ref with
`git archive`, then link the current worktree's `node_modules` into the export.
Run `python e2e/viewer-refusal/search-control.py <export-directory> --base-ref <ref>`
from the React worktree, where `<ref>` is the exported ref (default `HEAD`). The control requires identical dependencies and search assertions.
It runs the base and head with 30-second tests and 60-second hooks. It writes
`runs/search-control.json`, `runs/search-base.json` and `runs/search-head.json`.
