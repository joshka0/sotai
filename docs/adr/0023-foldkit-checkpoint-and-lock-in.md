# ADR 0023: Foldkit checkpoint and lock-in limits

Date: 2026-10-29. Status: accepted by the operator. Topic: `effect-folio-foldkit-frontend`. Amends ADR 0018.

## Context

- ADR 0018 replaces the React frontend with Foldkit, in stages, with zero React at the end.
- Stages 0 to 3B are on branch `foldkit-frontend`: the Foldkit root, routing, session teardown, the native shell frame, and the import report and trash pages. Every other view runs as a React island.
- Independent scene, story and browser tests caught real defects before release, and the TLA+ session model caught a private-data leak in the native header. This is the benefit the operator wants.
- The risks are also real. Foldkit is pre-1.0 with one main maintainer. Foldkit Plus and Foldworks are weeks old, and the published Foldworks release does not install with Foldkit 0.168. There is no Foldkit whiteboard and no Yjs-based editor. Folio's hard features (CodeMirror with Yjs, the board canvas, the data grid) are imperative engines that Foldkit only hosts.
- The island bridge caused much of the stage 3 effort (teardown ordering, slow imports, the board loading defect).

## Options

1. Continue the full migration without a stop condition.
2. Stop and return to React.
3. Continue to a measured checkpoint, with rules that keep the cost of leaving low.

## Decision

Option 3.

1. Ports go feature by feature. Each port deletes its island. No new island kinds are added.
2. Domain rules live in plain TypeScript and Effect modules. `update` functions stay pure. Views are the only Foldkit-specific layer.
3. Engines stay framework-free: CodeMirror with Yjs, and the board canvas (framework-free canvas, research in progress), each inside a Foldkit Mount.
4. Foldkit and its packages are pinned to exact versions, with one upgrade owner. Gaps are fixed upstream where possible.
5. Checkpoint: after one heavy feature is ported end to end (the board, with its canvas; or the data table if the board research blocks), the operator decides to continue or stop, from these measurements:
   - defects found by independent tests and gates per stage, and defects that reached the operator;
   - agent time and commits from start to green gates, compared with stages 1 and 2;
   - Vitest import and run time, and the production main chunk size;
   - how much of the feature's logic sits in portable modules versus Foldkit views.

6. Direction (operator, 2026-10-29): Folio builds its frontend around Foldkit. Macro (macro-inc) is the end-state reference for product and UX, within the wiki-depth scope decided on 2026-10-28 (page comments, tasks, team memory, agent automations; not email, chat or native apps). A port may improve UI and UX toward that reference instead of copying the React screen. Each visible change is written as a failure-list item first, so the independent tests describe the new behavior, and it is listed in the stage report for the operator.

7. Branch policy (operator, 2026-10-29): the Foldkit work is a spike on branch `foldkit-frontend`, kept separate from the React app on `main`. It does not merge into `main` while it is a spike, and it owes `main` no screen parity. `main` is merged into the spike only when the spike needs a change from it. If the checkpoint passes, Folio's frontend continues from the spike branch.

## Consequences

- If the operator stops at the checkpoint, the fallback is React with effect-tca-style reducers and tests. The pure domain modules, the engines and the test failure lists carry over. Foldkit views are rewritten.
- The editor decision (CodeMirror with Yjs in a Mount, or `foldkit-richtext` with a storage migration) and the whiteboard decision come before their stages, as separate operator choices.
- The board loading defect after stage 3A2 is fixed before the board port starts.

## Measurements: quick switcher calibration, 2026-11-02

This port is a calibration, not the checkpoint in item 5. The board and the data table stay unmeasured.

- Size: 22 units. 746 React lines became 616 Foldkit lines, plus about 50 palette lines and about 60 wiring lines.
- Defects: independent tests found 4 and the implementer found 1. The real gate found 1 more (SW-28), which the fixture tests missed.
- Defects that reached the operator: 0.
- Time: 1.6 hours wall time to green fixture tests at `efc8475e`, and 3.1 hours to all 8 switcher cases green on the real stack at `a95d616e`. Wall time includes gate queues and failed runs.
- Tests: 1,737 test lines, 2.8 times the product lines. Test author tokens: about 975,000, including two rounds of stale locators from the merge of `main`.
- Portable logic: all 6 switcher files import Foldkit, so none of the 616 lines is portable as written.
- Not measured: Vitest import and run time, and main chunk change. React stays in the bundle until the last stage.

## Measurements: data grid calibration, 2026-11-03

This slice replaces `react-datasheet-grid` and the cell editors on a preview route. Panels, the column editor, the row panel, export, paste preview and the context menu are not ported, and the ordinary route stays on React.

- Size: about 1,240 React lines became 1,015 Foldkit lines, plus 22 stylesheet lines and 25 wiring lines.
- Time: about 1.4 hours wall time from the decision to green at `2e322aaa`, and about 1.9 agent hours including the independent test author.
- Tests: 122 Vitest and 41 real-browser cases, 1,855 test lines including fixtures, about 350,000 test author tokens.
- Defects: 7 found by Vitest cases and 4 by the real gate, all before the operator saw the work. 4 more gate failures were test faults.
- Performance on 10,000 rows and 20 columns, at load 14 to 33 on 16 CPUs: key move median 3.5 ms and maximum 4.2 ms of script time, scroll frame median 3.4 ms and maximum 3.9 ms, edit commit 29.5 ms.
- Chunks: the preview loads none of the 226 chunks that the ordinary table route loads beyond the baseline.
- Main chunk: 638.30 kB before the grid and 696.16 kB after it, because the preview sits in the main chunk with Yjs.
- Not run: a real IME session (GR-35), a remote insert above in a browser (GR-57), and a direct check that the Y.Doc is destroyed (GR-68).

## Measurements: table stage, 2026-11-03

The ordinary, share and public table routes now reach the native page. `react-datasheet-grid` and the React table UI are removed. This is the checkpoint measurement item 5 asks for, on the data table.

- Size: 7,308 non-test lines in `web/src/tables` became 5,788 lines across that folder, `web/src/app/table` and the host.
- Time: about 4.9 hours wall time from the decision to the green table phase, with gate queues and repeated gate runs. About 4 agent hours, an estimate.
- Tests: 3,772 test lines for the page and its gate cases. 55 real-browser cases pass, and 7 are not run.
- Defects before the operator saw the work: 18, of which 16 are in the table page, 1 in the kit menu and 1 in the shell presence list. Independent tests and gates found them.
- Performance on 10,000 rows and 20 columns, at load about 12 on 16 CPUs: key move median 5.1 ms, scroll frame median 5.0 ms, of script time.
- Main chunk: 640.38 kB. The table loads on demand as a 173.21 kB chunk.
- Portable logic: `core.ts`, `patch.ts`, `export.ts`, `collab/ydoc.ts`, and the view and column helpers stayed free of the framework. The page itself imports Foldkit.
