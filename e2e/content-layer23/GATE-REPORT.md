# Content layers 2 and 3 gate report

The gate follows amendment `3bbc444`. Final focused checks run against product
`6c440d700aaba6f3035d4441ac2e29da3174f67d`. Earlier attempts use `5ab6421`.
No full content or full regression invocation was repeated. The changed content checks are RED for remaining
product behavior. T3 and the revised board-id case 16 pass. R1 is RED on
unchanged case 03.
R2 is RED on three native assertions. Its paired receipts record zero runtime
errors. The three final focused invocations have zero harness errors.

## Scope

The contract is [FAILURE-LIST.md](FAILURE-LIST.md), SHA-256
`dfa572d74455e8034da842053f86bc878d391f8185a13c20635138d3c1b98ee6`.
Product `5ab6421` was merged at `389396f`. When the branch advanced during
the first R2 run, product `6c440d7` was merged at `069beb0` before the final
checks. Each focused receipt records zero product-diff bytes. Direct edits stay in the gate directories. The
only changed existing gate is offline-ids case 16, as the amendment permits.
No product edit, delegation, package install or push took place. The executor
is `gpt-6.1-sol`, effort `high`.

The operator chose to remove canvas because boards cover its use case.
The amendment also defines the N4 inventory and B9 parent-page operations,
removes the unmeasured T3 startup-work clause, and gives regressions 60
minutes. These answers close the four executable parked scenarios. N3's
static reachability limit and R3's independent review remain separate limits.

## Gate changes

| Item | Implemented check |
|---|---|
| N1 | Drop the canvas creation scenario. Keep all five supported text kinds and the whole-invocation disk observer. |
| N3 | Also reject canvas kind handling and canvas reader/converter imports in reachable production code. |
| N4 | Derive 11 method/path pairs from `486e15c`; list them in README.md. Use an authenticated actor and existing space/page. If credential creation still succeeds, test deletion with that actual credential id. Independently reject light-footprint and nonempty root-path create fields. |
| B9 | Check file move, rename, duplicate, copy, delete and restore. Check parent-page move, rename, delete and restore with a PDF child and relative tree image. Retain exact bytes, links, restored copies and unchanged blob inventories. |
| T3 | Keep the real migration-table lock check. Any HTTP answer before unlock fails. Remove the startup-work scenario. |
| Budget | Content cap: 1,200,000 ms. Regression cap: 3,600,000 ms. Both reports and JSON receipts name the selected cap. Teardown follows it. |
| Offline ids 16 | Create a board offline. Check a fresh server id in the payload, tree navigation, URL and reopened board, with no device id. Load the board editor online before cutting the network. Other cases stay unchanged. |
| R2 | Retain `dfba1d7`'s reporter fix: write the runtime receipt under the shared reporter's allowed `e2e/content-store/artifacts/` directory. Require both receipts and zero allowed failures. A missing receipt is a harness error. |

## Focused commands and receipts

| Command | Evidence | Result |
|---|---|---|
| `npm run gate:content-layer23 -- --only N1,N3,N4,B9,T3` | [Initial amended content results](amendment-content-report.md), `artifacts/results-1792768031232-55418.json` | Exit 1; 1 PASS, 5 RED, 0 PARKED, 0 HARNESS_ERROR. 17,685 ms. Source `1f82809`. |
| `npm run gate:content-layer23 -- --only N4,B9` | [Revised fixture results](amendment-structure-report.md), `artifacts/results-1792768571832-30900.json` | Exit 1; 3 RED, 0 HARNESS_ERROR. 19,805 ms. Source `b2a80fc`. |
| `npm run gate:content-layer23 -- --only N1,N3,N4,B9,T3` | [Current-head content results](amendment-current-content-report.md), `artifacts/results-1792770140692-52103.json` | Exit 1; 1 PASS, 5 RED, 0 HARNESS_ERROR. 25,256 ms. Source `069beb0`, product `6c440d7`. |
| `npm run gate:content-layer23 -- --regressions --only R1 --match offline-ids` | [Current-head offline result](amendment-offline-report.md), `artifacts/results-1792770409982-91544.json` | Exit 1; R1 RED, 0 HARNESS_ERROR. Native cases: 16 PASS, case 03 FAIL; board case 16 PASS. 245,036 ms. Source `b683221`, product `6c440d7`. |
| `npm run gate:content-layer23 -- --regressions --only R2` | [Current-head R2 result](amendment-r2-report.md), `artifacts/results-1792770698606-55269.json` | Exit 1; R2 RED, 0 HARNESS_ERROR, 0 BUDGET. Three native assertions fail; runtime errors are empty. 1,163,375 ms. Source `b683221`, product `6c440d7`. |

These are focused results. They do not replace the earlier 85-scenario full
content run at `486e15c`. The current content catalogue has 81 scenarios;
regressions have 10. See [the original full content results](content-report.md)
and [the original regression results](regression-report.md). The detailed
pre-amendment report remains in commit `5e531ff`.

## Current-head offline result

`npm run gate:content-layer23 -- --regressions --only R1 --match offline-ids`
completed on source `b683221`, product `6c440d7`: 16 native cases PASS, one
FAIL (case 03), zero skipped. **The rewritten board-id case 16 passes.**
The result JSON is fresh, and the native run records `cleanedUp: true`.
See [the outer result](amendment-offline-report.md), [all 17 native results](amendment-offline-native-report.md),
and `artifacts/amendment-offline-final/e2e/offline-ids/artifacts/`.
Trace and screenshot sets for cases 03 and 16 are retained in
`artifacts/amendment-offline-final-traces.tar.gz`.

Case 03 times out because the server body lacks the final character of the
marker typed after the create answer. It passed in the preceding complete
run on the same product head. This run does not establish its cause. The
gate author changes no assertion, threshold or product code for it. R1
therefore remains RED; passing case 16 does not turn R1 green.

## Product failures reached

- N1 records production filesystem operations under `data/repos`.
- N3 records retained Git, mirror and scan imports, disk paths and canvas kind
  handling. The raw receipt lists each module.
- N4 reaches all 11 baseline method/path pairs. Ten answer other than 404.
  Both removed space-create modes return 201. All three canvas routes return
  400 on an existing ordinary page, which proves that the routes still exist.
  Deleting the created credential returns 200.
- B9 single-file operations complete their byte checks, including duplicate,
  copy and restore. The final S3 blob check fails because the file has no
  MinIO blob.
- B9's parent fixture first reads both the PDF and image successfully. After
  the parent move, the PDF still returns exact bytes at its new path. The
  tree image returns 404. Rename, trash and restore are not reached after
  that first failure. This is a product RED, not proof that later stages pass.
- T3 passes. Startup reaches a real Postgres migration-table lock, gives no
  HTTP answer while blocked, and records all migrations before health succeeds.

The B9 first attempt uploaded the PDF directly under `assets/`. The current
scanner omitted it and returned `internal: file uploaded but not indexed`.
That first failure remains in `server-55418.txt`. The revised fixture uses
two public operations: upload at the root, then move under the parent. This
lets the B9 owner check reach the parent move; it does not erase the upload
failure or prove nested uploads work.

## Current-head R2 result

The full suite finishes on `6c440d7`. Both reporters write their receipts.
The runtime receipt is `{"reason":"failed","errors":[]}`. The strict suite
judge rejects three assertions, with no baseline exception. R2 is RED;
there is no reporter-path error or missing receipt.

| Native result | Count |
|---|---:|
| Files passed / failed / skipped | 436 / 3 / 2 |
| Tests passed / failed / skipped | 5,402 / 3 / 5 |
| Unhandled runtime errors | 0 |

| File | Failed assertion |
|---|---|
| `server/gitTree.test.ts` | TTL: `git ls-tree` reports a missing working directory after cache expiry. |
| `server/collabTables.test.ts` | SEATBELT (d): the file after `persistDoc` differs from the file captured before the unconfirmed partial snapshot. |
| `server/tagLifecycle.test.ts` | The kind/step table contains `doc / edited outside: search tag:ext`. |

The full messages are in `artifacts/suite-55269.json` and
`artifacts/amendment-r2-summary.json`. The copied runtime receipt is
`artifacts/amendment-r2-runtime-55269.json`; the original accepted reporter
path is `e2e/content-store/artifacts/layer23-suite-runtime-55269.json`.
The command log is `e2e/content-store/artifacts/layer23-suite-55269.txt`.
Vitest duration is 1,141.25 seconds; the outer invocation is 1,163,375 ms.
These are run receipts, not performance estimates. No assertion, skip or
threshold is changed for these failures. Product/fixture repairs and R3's
independent review remain outside this gate-author follow-up.

## First-failure and setup evidence

The first offline run at `1f82809` reached 15 passing cases, then case 16
failed because the board editor bundle had not loaded before going offline.
Case 17 lost its Playwright channel. The native runner wrote a zero-case
report, no complete new result JSON, and `cleanedUp: false`. Its signal cause
is unverified. The outer receipt stores RED, but that is incomplete harness
evidence and cannot establish 16/17 or zero harness errors.

The first trace and screenshot set is retained in
`artifacts/amendment-offline-first-traces.tar.gz`. The native run receipt is
under `artifacts/amendment-offline-first/`. That folder's `results.json` is
stale from the earlier canvas run; it is not a result of the board run.
[The outer first-run report](amendment-offline-first-report.md) retains its
stored classification.

That run left its recorded server PID `88620` and synthetic data. A subsequent
N4/B9 invocation refused existing `data/`, with three setup HARNESS_ERRORs;
see [the refused setup report](amendment-structure-setup-report.md). The gate
author verified the PID in the native receipt and this checkout, stopped it,
and removed only this fixture's data. The parent had already removed the
owned Compose resources. The corrected N4/B9 invocation then completed.

The next offline attempt refused port 4891 before it started a fixture.
`local-procs` identified PID `30585` in sibling `feat-content-store`, pane
`content-layer1`. Its project owned ports 5490 and 6390 too. Nothing belonging
to that agent was stopped. See [the port refusal](amendment-offline-port-report.md).

The first complete offline run on `6c440d7` finished all 17 native cases:
16 passed, case 16 failed. Its fixture captured the preloaded online board's
URL before navigation to the new offline board finished. The captured
"device id" was therefore an existing server id, and its GET returned 200.
This is a fixture failure, not evidence that a real device id remains on the
server. The corrected case waits until the URL leaves the preloaded board
before it records the offline id. Other cases are unchanged. The complete
receipt is under `artifacts/amendment-offline-url-fixture/`; the outer record
is [the URL fixture report](amendment-offline-url-fixture-report.md).

The first R2 focus on `5ab6421` completed in 1,351.91 seconds. Both JSON
receipts were written; the old reporter-path defect did not recur. The suite
reported 441 files (3 failed, 436 passed, 2 skipped), 5,410 tests (3 failed,
5,402 passed, 5 skipped), and one unhandled error. The runtime receipt records
`CSS.escape` on an undefined object in `FormRenderer.tsx` under jsdom. The
assertions fail in Git-tree TTL, graph timing, and trash path-conflict
restore. This is R2 RED with zero wrapper harness errors. The paired receipt
is retained as `artifacts/amendment-r2-runtime-51005.json`, with full suite
JSON `artifacts/suite-51005.json` and [the first R2 report](amendment-r2-first-report.md).
The branch advanced during that run, so final checks use merged `6c440d7`.

## Verification limits

N3 follows literal imports from `server/index.ts` and `db/migrate.ts`.
Computed imports and extra production entry points need review. R3 needs the
independent assertion-strength review named in the contract. The product
merge carries a verify-skill code rebind to `cb8c36a`; no new R4 invocation
runs in this follow-up. The gate author did not edit those bindings.

The table V1 restore assertion stays unchanged. The amendment calls its
previous no-op result a product failure. This follow-up does not rerun T1 or
claim that the new product head fixes it.

## Type and scope checks

All three checks exit 0 on the merged product head:

```sh
npm run typecheck
node_modules/.bin/tsrs -p e2e/content-layer23/tsconfig.json --noEmit
node_modules/.bin/tsrs --ignoreConfig --noEmit --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution bundler --lib ES2022,DOM,DOM.Iterable --types node e2e/offline-ids/offline-ids.spec.ts
```

`git diff --check` passes. `artifacts/amendment-edit-boundary.json` records
byte-identical offline-spec text before case 16 and from case 17 onward,
against `5e531ff`. It also records zero direct product-diff bytes and no
gate-author non-merge commit that edits `server/`, `db/` or `shared/`.
No full regression invocation was repeated.

## Cleanup and remaining work

`artifacts/amendment-cleanup.json` records no owned Docker container, volume
or network, no active gate process, and no `data/` directory. A separate
Docker-label check covers both R2 fixture parent PIDs and this checkout path. The gate's
client build, temporary dependency symlink and edit script are removed.
The sibling dependency installation is untouched. No model scratch was made.
The earlier native-run cleanup failure and its manual cleanup stay in the
receipt. Other agents' services were left alone.

Required ignored evidence remains in this checkout on unmerged, unpushed
`feat/content-gates`. The final `wt done` output is retained in
`artifacts/amendment-wt-done.txt`. The worktree path is
`<workspace>`.

R3 review, N3's import-inventory limits and current R4 acceptance remain
unverified. The full content and full regression bundles were not repeated.
The focused checks prove the amended gate behavior and retain the product
and native-regression failures. They do not establish release acceptance.
