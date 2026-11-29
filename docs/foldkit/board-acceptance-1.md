# Portable board acceptance: checkpoint 1

Topic: `effect-folio-foldkit-frontend`

Final result: **80 new PASS**, plus **34 retained PASS**. Full typecheck exits 0.
The final portable run tests `ee7e27d1`. Both independent product findings are
fixed by Terra in that commit; all original failure assertions remain.

This checkpoint covers the committed portable history, straight-arrow binding,
and rectangle, diamond and ellipse construction modules. It does not accept
native canvas editing. The retained React board remains the active editor.

The contract is [the board failure list](board-failures.md), including the
2026-10-30 whole-element undo decision. A peer write to any field makes that
element ineligible for local undo or redo. The result must identify skipped
IDs. User-facing skip notices remain pending canvas wiring.

## Independent check boundaries

| Owner | Scope |
|---|---|
| `web/src/diagrams/boardHistory.acceptance.test.ts` | Whole-element create, move, resize, text, style and delete replay. One explicit gesture, successive gestures, redo invalidation, version growth, tombstones, unchanged non-element roots and disposal. |
| `web/src/diagrams/boardHistory.concurrent.acceptance.test.ts` | Two real Y.Docs exchange state-vector updates. Later peer edits, whole-text skips, independent elements, creation, redo conflicts, coalesced identical/ABA writes, assistant-origin writes and peer edits within a gesture. |
| `web/src/diagrams/boardHistory.relationships.acceptance.test.ts` | Bound text, either arrow endpoint, frame members, transitive relationships, removed relationships and partial redo. Related conflicts protect the connected group while unrelated elements still replay. |
| `web/src/diagrams/boardBinding.acceptance.test.ts` | Real published helper, without DOM. Bind, rebind and unbind either endpoint; reciprocal references, unchanged opposite endpoint, legacy focus/gap fields, source immutability, versions, invalid input and a bound label. |
| `web/src/diagrams/boardBinding.history.acceptance.test.ts` | Binding output enters the existing Yjs writer atomically. Both clients retain valid reciprocal references through undo, redo and a peer conflict. |
| `web/src/diagrams/boardShapes.acceptance.test.ts` | Three shape types, four drag directions, fractional/negative coordinates, exact selected style, finite geometry, overflow refusal, independent IDs and finite initial zero size. |
| [Retarget ledger](board-retarget.md) | All 34 retained BoardCanvas cases keep their assertions. They continue to guard the active React board. |

These isolated checks guard APIs that the native canvas does not yet expose.
The existing React board tests do not call the new portable APIs. Real Yjs
updates expose intervening writes that a final-value comparison would miss.
No production export, test flag, injected implementation or hook is added.

Fixture elements use the installed public element constructors and explicit
legacy `elementId`/`focus`/`gap` fields. Expected geometry and relations are
stated independently. The fixtures do not use the new shape or binding module
to manufacture their own expected output. These scenes are not a substitute
for the required prior-editor, Confluence and assistant compatibility corpus.

## Failure map for this checkpoint

| Contract items | Evidence and boundary |
|---|---|
| BRD-020, BRD-022, BRD-023, BRD-026 | Portable IDs, retained fields/style and tombstones. Full scene/import/export round trip remains pending. |
| BRD-021, BRD-036 | History changes only the existing element root. Scene fields, files and reactions remain unchanged. |
| BRD-030, BRD-033 | Binding rejects duplicate IDs and invalid versions atomically. A free endpoint stays unchanged. Import parsing and unchanged canvas loads remain pending. |
| BRD-081, BRD-088, BRD-153 | Shape construction. Tool selection, pointer gesture cancellation and the other element constructors remain pending. |
| BRD-105, BRD-112, BRD-114 | Binding and label preservation at the portable API. Live text editing, target deletion and rendering remain pending. |
| BRD-116 | Existing Yjs writer commits a bound pair together; two documents converge. Server/SVG persistence remains pending. |
| BRD-163 | The portable engine undoes/redoes whole element values. Native commands and every gesture type remain pending. |
| BRD-164 | Explicit gesture coalescing and a bound pair use one history step. Native gesture boundaries remain pending. |
| BRD-165, BRD-166, BRD-239, BRD-240, BRD-241, BRD-249 | Peer and assistant writes stay foreign. A peer conflict leaves unrelated elements eligible for replay. |
| BRD-167, BRD-232, BRD-233, BRD-244 | The operator's whole-element policy. No character or field merge overwrites a later writer. |
| BRD-168 | Tombstones and newer versions survive replay; related element groups stay together. Full reconciliation with prior clients remains pending. |
| BRD-169, BRD-243, BRD-254 | New edits invalidate redo. Another document or disposed history has no replayable entries. Root session integration remains pending. |
| BRD-242 | Later peer writes block redo, including connected groups. |
| BRD-245 | Undo cannot hide a local creation after a peer edits it. |
| BRD-246, BRD-248 | A peer's identical write or coalesced change-and-restore remains an intervening write. |
| BRD-250 | Bound-label, arrow and frame conflicts propagate only through their connected entries in the current gesture. |
| BRD-251 | A fully conflicted undo or redo consumes one action. It never replays an older gesture in the same action. |
| BRD-252 | A peer write inside a gesture becomes the earliest safe state for the later local change. |
| BRD-253 | Successive local gestures on the same unchanged element remain independently undoable. |
| BRD-225 | The portable APIs execute in Node without browser DOM. Runtime dependency/bundle closure is a separate gate. |
| BRD-228, BRD-229, BRD-230 | Straight-arrow legacy binding fields, points, opposite bindings and arrowheads survive the tested operations. Target transforms and elbow/fidelity corpus checks remain pending. |
| BRD-255 | The tested bound-label endpoint operation runs without DOM. Explicit measurement-provider, reflow and cache coverage remain pending. |
| BRD-262, BRD-263 | Independent reciprocal-reference regressions cover both endpoint directions. See the defect receipt below. |

## Deferred acceptance

| Area | Reason |
|---|---|
| Native tools, selection, text editing, gestures, View-mode guards and shortcuts, including BRD-170 | Terra has not wired canvas editing. Tests must exercise that owner when it exists. |
| BRD-247 and the notice part of BRD-232 | Portable history returns skipped IDs. The current-language skip notice is not connected yet. |
| BRD-256, BRD-257 | Text-metrics provider, cache retirement and failed measurement belong to the next committed metrics boundary. |
| BRD-258–261 | Page permission code lands during this task. This brief covers the three named portable modules; permission acceptance needs its native owner. |
| Remaining ownership, loading, offline, sharing, exports, images, libraries, reactions, devices and accessibility cases | The full native board is not complete. These remain in board-failures.md; no item is silently waived. |
| Real browser, WebSocket/server, persisted SVG, prior-editor corpus and formal source binding | These evidence levels have not run in this task. Two Y.Docs in Node do not establish them. |

A zero-sized finite shape is a valid constructor result. The future gesture
owner must cancel an unwanted incomplete drag. These checks do not claim that
the canvas should commit such a drag.

## Independent binding findings

The initial binding run finds two product defects at the shipped
`bindArrowEndpoint` boundary, which delegates to the package at
`web/src/diagrams/boardBinding.ts:32` in the original checkpoint.

| Finding | Observed result | Required result |
|---|---|---|
| BRD-262: rebind start from A to C | The arrow points to C, but A still lists the arrow in boundElements. | A loses only that arrow reference. Its bound label stays; C lists the arrow. |
| BRD-263: both ends bind A; unbind start | The end still binds A, but A no longer lists the arrow. | A keeps one reciprocal arrow reference until neither end binds it. |

The failure assertions remain. Terra fixes both findings in `ee7e27d1`. The
independent rerun passes both endpoint directions. This test author makes no
product change.

One draft assertion compares in-memory objects directly with JSON readback.
JSON canonicalizes negative zero and omits undefined properties. That harness
assertion now checks the serialized legacy binding, points, arrowheads and
unrelated imported payload directly. It does not relax either product RED.

## Reproduction

Use one worker and disable file parallelism. Each Vitest command has an outer
deadline and `--testTimeout=5000`. The raw receipt records the exact file sets,
exit codes, source hashes and intermediate results. Full typecheck uses tsrs.

No Docker, browser, build or device gate runs here. Test Y.Docs and history
observers are disposed after each case. The shared worktree and Terra's
in-progress product files are preserved.


## Bounded run receipt

| Run | PASS | Failed | Exit |
|---|---:|---:|---:|
| Retained board tests before retarget | 1 | 33 | 1 |
| Retained board tests after retarget | 34 | 0 | 0 |
| Initial portable history | 34 | 0 | 0 |
| Initial binding and shapes | 35 | 3 | 1 |
| Binding wire assertion corrected; two product REDs remain | 36 | 2 | 1 |
| Expanded history and Yjs binding composition | 39 | 0 | 0 |
| Final six portable files at ee7e27d1 | 80 | 0 | 0 |
| Final full typecheck | — | 0 | 0 |

The initial three binding failures contain two product defects and one JSON
comparison fixture error. The first acceptance typecheck exits 2 on a fixture
arrow union. Using the package's public isArrowElement guard fixes that setup;
all later full typechecks exit 0. No product RED is weakened or hidden.

The [machine receipt](board-acceptance-1.receipt.json) records exact commands,
source and test hashes, exits, and classifications. The [raw archive](receipts/board-tests-1-ee7e27d1.tar.gz)
keeps every run and the assertion-preservation record.
