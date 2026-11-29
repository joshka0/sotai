# Board fixture retarget, batch 3

Product pin: `82fbcf5f`. Date: 2026-10-30. No product file changes.

The before run reports **7 PASS, 23 FAIL**, exit 1. The final retained-file run reports **30 PASS**, exit 0. An earlier combined run also contains an independent new insertion test; its signed-zero comparator needed correction separately.

| Test owner | Old fixture or assertion | New fixture or assertion | Meaning retained |
|---|---|---|---|
| `BoardCanvas.viewport.test.tsx`, 22 cases | A query provider supplies identity through the removed auth query. | Keep the fresh query provider; mount the shipped session projection with `FixedSession`. | Restore, fit, explicit fit, persistence, and cleanup assertions remain unchanged. All 38 assertion lines are identical. |
| `canvas.acceptance.runtime.test.ts`, pointer adapter | `['PointerDown', 'PointerMove', 'PointerUp']` | `['CameraChanged', 'PointerDown', 'PointerMove', 'PointerUp']` | Keep the complete pointer sequence and its order. Admit the new initial camera projection. |
| Same file, in-progress handoff | `['PointerDown', 'PageHandoff']` | `['CameraChanged', 'PointerDown', 'PageHandoff']` | Keep capture-before-handoff and no late PointerUp. Admit the initial camera projection. |
| Same file, mount after assignment | `['PageHandoff']` | `['PageHandoff', 'CameraChanged']` | Keep handoff before room admission. Require the camera projection after the assigned room opens. |
| New `boardInsertion.acceptance.test.ts`, arrow binding | Deep matching requires `focus: 0` under `Object.is`. The helper returns `-0` at one centered endpoint. | Keep target IDs, gap, and arrowhead checks. Check each endpoint with `focus === 0`. | Require exact numeric zero. JSON and the wire contract do not distinguish signed zero. |

No assertion was removed without a replacement. The native file retains all 33 assertion lines, with three message lists extended. `retarget-assertions.json` preserves the before/after lines and file hashes.

## Evidence

- Before: `artifacts/foldkit-board-tests-3/retarget-before.json`.
- After: `artifacts/foldkit-board-tests-3/retarget-complete.json`, exit 0.
- Comparator diagnosis: `artifacts/foldkit-board-tests-3/arrow-diagnostic.log`.
- Exact commands and final new-test results are in `board-acceptance-3.receipt.json`.
- The committed archive contains the raw logs and assertion ledger.
