# Expected-principal acceptance results

Status: independent local acceptance complete. PENDING OPERATOR REVIEW. No push, merge or deployment is authorized.
The full item mapping is in `expected-principal-acceptance.md`.
The source review is in `expected-principal-acceptance-source-review.md`.

## Candidate checkpoints

| Source | Check | Pass | Fail | Exit |
|---|---|---:|---:|---:|
| `343ad711` | EP-79 read-only PostgreSQL cases | 5 | 0 | 0 |
| `c48b9dd5` | Board/table outer transactions, request refusal and rejected COMMIT | 8 | 0 | 0 |
| `c48b9dd5` | Failed COMMIT and deferred authorization-scope expiry | 5 | 0 | 0 |
| `c48b9dd5` | Pending socket cancellation, watcher overlap and accepted persistence | 9 | 0 | 0 |
| `08351ee9` | Same five completion tests, unchanged | 0 | 5 intended baseline REDs | 1 |
| Working tree after the above | Full `npm run typecheck` | Pass | 0 | 0 |
| Owned browser/model scripts | Extra `tsrs` project | Pass | 0 | 0 |

## Startup and fixture diagnosis

The combined read/room run at `343ad711` exits 124 without a fresh JSON report.
An old `server.json` was initially read in error. That report is rejected.
The corrected `common-read-room-checkpoint.json` states the timeout and rejected stale report.
No product result is claimed from it.

The short read-only diagnostic also exits 124 during bootstrap.
The later isolated run passes all five cases.
Vitest reports 61.78 seconds importing modules and 3.33 seconds in setup and tests.
The runner now separates 180-second server startup, 60-second hooks and five-second test limits.
Each file gets a unique log, JSON report and exit receipt.

The first room run has four board passes and four table setup errors.
The empty table fixture had no text column at `rooms.test.ts:53`.
The fixture now seeds the established table document before mounting its room.
The same eight cases then pass. No assertion changes.

The first socket preparation run passes eight cases.
The persistence case waits for client content without sending client sync-step1.
The fixture now sends that protocol frame after open.
All nine cases then pass. The revocation and persisted-content assertions are unchanged.

## Reproduction

Run `bash e2e/expected-principal/run-acceptance.sh <product-commit>` for the serial runtime set.
The runner prints each suite's exit code and retains separate reports.
It creates and removes one disposable PostgreSQL 17 container per server file.

Run `bash tla/expected-principal-writes/check.sh` for the new formal gate.
Run each existing model gate unchanged only after Astra's final source rebind.
Browser execution remains NOT RUN until the coordinator grants a Docker slot.

## First-use OAuth baseline

Contract EP-86 is `7be7e55b`; the product correction is `3d85ebc103d95196c560fb312fa2d2e37e8bcfe2`.
The unchanged five-case suite at `c48b9dd5` has four intended REDs and one valid control pass, exit 1.
Each revoked/replaced case adds one agent ID and one authorization event after revocation.
The domain counts remain unchanged. The common domain-write check does not prevent the earlier registration allocation.

The first scheduling fixture blocks the in-process queue and waits for a mocked transaction signal.
The resolver's registration call does not trigger that signal. Its bounded wait is a harness failure.
The diagnostic identifies `queued.promise` in the registration-queue fixture; it is not a product promise.
The final fixture holds the actual PostgreSQL advisory lock and observes the ungranted lock in `pg_locks`.
It joins every started request before the next case. This removes late-request contamination of the valid control.
No refusal, challenge, registration-count or domain-count assertion is removed.

The same five cases pass unchanged at `3d85ebc1`, exit 0. Refusals preserve HTTP 401 and the MCP challenge.
All four no-agent/no-authorization-event and no-domain-write checks pass. The matching first-use and repeat requests succeed.

## Existing-model handoff

Astra's binding commit is `2ebabcb377e43bc4ae3bbbfea0c908f4bfc11e11`.
The committed synchronized receipts are `e952e4a8`. Both bind product `3d85ebc1`.
Astra's fence final passes two instances and catches 12 mutants, exit 0.
Its page-write final passes seven instances and catches 19 mutants, exit 0.
The strict coverage records contain 60 and 84 product paths.
All 15 fence and 35 page model-input hashes match their pre-rebind baselines.
These are the implementer's handoff results. The independent unchanged reruns are recorded separately below.

The immutable loader pins product TypeScript and JSON in `server`, `shared` and `web/src`.
The SQL migration tree and migration runner have no diff from `12257d89` to `3d85ebc1`.
Thus historical PostgreSQL baselines do not mix a later migration contract with older route code.

## Final runtime fixture correction

The first final route file has 45 passes and one harness failure.
The accepted MCP control records its audit asynchronously (`server/audit.ts:11`).
That accepted audit commits between the later refusal's count snapshots.
The fixture now waits for the exact accepted page's `page.created` audit before taking the refusal snapshot.
It retains the complete no-allocation, audit, job, history and response assertions.
The first report remains in `final-routes.json`; the corrected isolated rerun has a separate label.

The first 19-file final bundle has 205 passes and three harness failures, exit 1.
Besides the audit snapshot, the first UI fixture import takes 5003 milliseconds and hits the five-second case limit.
Its late mount then gives the next case two Reload buttons. The other three UI cases pass.
Fresh document/module imports now run in a 60-second setup hook. Every case retains its five-second bound and all assertions.
Only the two affected files need a corrected rerun; the other 17 files pass at the same immutable product source.

## New formal gate

The corrected design run passes all seven instances and catches all 34 named mutants with TLC exit 12 each.
The full gate then exits 2 only because the source binding is still pending.
The first attempt has two tooling faults: missing parentheses in the new socket formula and a missing new config value.
Neither is counted as a counterexample or caught mutant. Their raw logs remain in `tla-first-design-correction/`.
No invariant, semantic bound or mutant is removed.

After the independent runtime pass and source review, the new skill binds `3d85ebc103d95196c560fb312fa2d2e37e8bcfe2`.
A copy of every covered source file supplies the drift probe.
Changing the copied principal-header literal produces exit 2 and names `shared/expectedPrincipal.ts` as stale.
The product working tree is never changed. The final complete gate reads the actual source again.

The complete source-bound new gate passes seven instances and catches 34 mutants, exit 0.
Its 64 covered product files match `3d85ebc1`. The adapter reads wire and admission values from the TypeScript AST.
The source-copy drift probe exits 2; the actual-source full rerun exits 0.
This establishes bounded safety and source synchronization, not fairness or a deployment result.

## Effective final runtime set

Product: `3d85ebc103d95196c560fb312fa2d2e37e8bcfe2`.
All 208 unique cases pass across 19 file reports. All selected final file exits are 0; none are skipped.
Use `final-routes-settled.json` and `final-ui-fixture.json` for the two corrected files.
Use `final-<suite>.json` for the other 17 files.
The first bundle exit remains 1 in its historical receipt; it is not relabelled as a clean single run.
The unchanged final fence tests return 401 for both ended-session and removed-user admission, with no page allocation.
This closes the original EP-43 product RED at the reviewed candidate.

## Native mutations and static checks

All seven client/shared native mutations produce one expected assertion failure each; the mutation runner exits 0.
The socket-admission mutation also produces exactly one assertion failure, exit 1, with no passed selected case.
Its committed-source manifest records one changed product module. No startup or fixture timeout is counted as caught.
The unmodified selected socket case passes in the final runtime set.

Full `npm run typecheck` and the extra browser/model `tsrs` project both exit 0.
The direct transport AST audit reads `3d85ebc1`: nine write/dynamic calls and zero direct-fetch bypasses, exit 0.
This is a direct-call audit, not a whole-program data-flow proof.
Playwright lists 13 cases in three files, exit 0. All remain NOT RUN; no release stack or browser gate runs.
The implementer reports typecheck/build 0 for product `3d85ebc1`; the independent typecheck is repeated here.
The production build inputs are unchanged, so this test-only work does not rebuild that output.

## Independent existing-model reruns

After receipt commit `e952e4a8`, Sol runs each existing verify gate once, unchanged, with one worker.
The independent removal-fence gate passes MC (384396 distinct states) and Recovery (88), and catches all 12 mutants, exit 0.
Its existing invariants, temporal properties, semantic bounds and fairness remain unchanged.
The independent input hashes match Astra's committed final receipt: 15 fence and 35 page files.
The independent page-write gate passes all seven instances and catches 19 mutants, exit 0.
All 15 fence and 35 page input hashes remain unchanged after both runs.
The machine receipt records both unchanged independent runs at `3d85ebc1`.


## Final result and retained evidence

| Check | Result | Exit |
|---|---|---:|
| Effective runtime set | 208 pass, zero fail or skipped, 19 files | 0 per selected final file |
| New source-bound model | Seven instances, 34 mutants, 64 source paths | 0 |
| Independent unchanged removal fence | Two instances, 12 mutants | 0 |
| Independent unchanged page-write order | Seven instances, 19 mutants | 0 |
| Native mutations | Seven client/shared plus one socket mutation caught | 0 runner; 1 expected per mutant |
| Copied-source drift | Actual changed header source rejected | 2 expected |
| Root and extra tsrs | Both pass | 0 |
| Direct transport audit | Nine calls, zero direct-fetch write bypasses | 0 |
| Playwright registration | 13 cases in three files; all NOT RUN | 0 list |

No current product RED remains in these checks. The source and branch remain PENDING OPERATOR REVIEW.
No push, merge, deployment or Docker release/browser gate is performed.
All disposable PostgreSQL containers and volumes are removed.
The three generated formal state directories and the owned temporary note are removed after logs are saved and open handles are absent.
The shared worktree remains for operator review; this author creates no worktree or pane.

The retained archive is `<archive>/expected-principal-tests-3d85ebc1.tgz`.
The tracked `docs/receipts/expected-principal-tests-3d85ebc1.json` records its absolute path, SHA-256 and counts.
The archive retains raw logs, JSON results, immutable module manifests, baseline REDs, mutation receipts and source-copy drift evidence.
The effective machine result is `expected-principal-tests/final-receipt.json` inside the archive.
Transient TLC state databases are excluded; their model inputs, full logs and counterexample traces are retained.

The final pre-commit check removes two trailing blank lines and relocates the browser-list JSON reporter outside the harness source directory.
Root/extra typechecks and 13-case registration pass again after that path-only harness correction.

## First Docker browser run

Source `2a50c1ea`, product `edb45b81`: the 13 browser cases ran with one worker. Nine passed, four failed, none skipped; exit 1. All owned containers and volumes were gone, and `data/` was absent after the run. Baseline traces and JSON are retained in `artifacts/expected-principal-gates-034a42ef/browser13-baseline/`.

The queued-session case reached the actual authorization queue, revoked its original session, installed a same-user replacement cookie and received HTTP 401 for its principal-stamped page write. The old private subtree remained. The wait at `credential.browser.ts:31` for **Reload** failed. This is a product RED; the request was refused correctly. The later zero-allocation assertion did not run in this browser case. Astra owns the client fix.

The coordinator approved these three setup fixes. No assertion was removed or weakened. Each corrected case is scheduled for one rerun.

| Case | Old setup | New setup | Evidence |
| --- | --- | --- | --- |
| EP-25/28 | A non-bubbling `visibilitychange` was sent to `document`. | Send it to `window`, where the pinned TanStack focus manager listens. | The trace has only the initial auth-state request; the expected refresh never ran. |
| EP-31 | Navigate immediately after clicking **Log in**. | Wait for the sign-in POST response, require status 200, then navigate. Keep both private-UI assertions. | The sign-in request was aborted by navigation; trace status -1. |
| EP-47/48/49/50/59/60 | Expect a CodeMirror editor while the page is in Reading mode. | Select **Source** before the existing editor and retained-work assertions. | The error snapshot shows **Reading** selected and no `.cm-content`. |
