# Board test retarget

Topic: `effect-folio-foldkit-frontend`

Baseline: `8910a537`. Scope: test setup only.

`useOptionalSessionUser` now reads the root session projection at
`web/src/app/collabIdentity.ts:82`. Production supplies that projection at
`web/src/app/fk/root/ReactIsland.tsx:166`. The board tests mounted the component
with a query client but omitted the session provider.

## Setup ledger

| Test path | Old setup | Shipped owner and retained assertions |
|---|---|---|
| `web/src/diagrams/BoardCanvas.test.tsx` | Mount BoardCanvas inside QueryClientProvider alone. | Add the shared FixedSession fixture, which renders SessionProjectionProvider with a signed-in projection. Keep all mode, export, library, chrome, sticky-note and offline assertions unchanged. |
| `web/src/diagrams/BoardCanvas.remoteSync.test.tsx` | Mount BoardCanvas inside QueryClientProvider alone. | Add the same projection. Keep all remote capture, self-echo, version barrier and local-write assertions unchanged. |

Both files retain every test and assertion. All 94 expectation lines in the
first file and all seven in the second match the baseline exactly. The raw
receipt records their hashes. No assertion needs a mechanism replacement.
The stale App.tsx setup comment now names the current production owner.

The fixed projection is a component fixture. It does not establish login,
retirement, authorization, socket or native-canvas acceptance. Existing room
and Excalidraw mocks keep their original roles. No auth hook is mocked.

## Verification

One worker runs both files with file parallelism disabled.

```sh
gtimeout --kill-after=5s 90s ./node_modules/.bin/vitest run web/src/diagrams/BoardCanvas.test.tsx web/src/diagrams/BoardCanvas.remoteSync.test.tsx --maxWorkers=1 --no-file-parallelism --testTimeout=5000
gtimeout --kill-after=5s 120s npm run typecheck
```

| Run | PASS | Failed | Exit |
|---|---:|---:|---:|
| Before retarget | 1 | 33 | 1 |
| After retarget | 34 | 0 | 0 |
| Full typecheck | — | 0 | 0 |

The baseline differs from Terra's 32-failure receipt: this run has 33 failures.
Both files fail at the missing session boundary before retargeting. Every
case passes with the shipped projection. No product fix is needed.

The [raw receipt](receipts/board-retarget-8910a537.tar.gz) keeps both runs,
exit codes, the typecheck and the assertion-preservation record. No Docker,
browser, product build or canvas-editing gate runs in this retarget.
