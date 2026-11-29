# Native board acceptance, batch 2

Contract: `docs/foldkit/board-failures.md` at checkpoint `fee75d34`.
Product through `d60b5f02`. Independent author: Sol. Date: 2026-10-30.

## Result

- **43 PASS, 0 RED** across five new test files. Each Vitest run exited 0.
- Full `npm run typecheck`: exit 0. Browser harness typecheck: exit 0.
- Seven browser scenarios are registered under **Foldkit native board acceptance**. All are **NOT RUN** until a Docker slot.
- No product file changed. No assertion from an existing test changed.
- No Docker, build, browser execution, device test, or formal gate ran.

## Failure mapping

The mapping covers the requested checkpoint features. A partial row does not close the full failure item.

| Failure item | Independent check | Result and limit |
|---|---|---|
| BRD-001, BRD-002, BRD-235 | Root runtime mounts the native canvas, changes the Foldkit tool, and commits through the real editor and Yjs history. | PASS for the preview. The normal board route still uses React. |
| BRD-163, BRD-164 | Story tests cover all three shape tools and matching pointer ownership. Root runtime creates a diamond, undoes it, and redoes it. A move reaches the real history owner. | PASS for shape creation and movement. Resize, text input, other insertion, groups, and frames remain outside this batch. |
| BRD-170 | Story tests reject undo in view-only and unavailable permission states. | PASS for admission. Full input and dialog shortcut coverage remains open. |
| BRD-232, BRD-239, BRD-247 | A peer transaction changes a locally moved element. Actual root Undo preserves it and displays a polite status notice. Scene tests check each `UI_LANGUAGES` locale. | PASS locally. Real two-client browser conflict scenario is NOT RUN. |
| BRD-255 | Node test moves a legacy bound arrow with a label through an explicit provider. It verifies provider use, bindings, and unchanged input. | PASS without browser DOM. |
| BRD-256 | Two providers measure the same glyph and font independently. Nested operations restore the previous provider after failure. The idle provider resumes afterward. Mount abort closes the editor and clears its surface. | PASS for provider and glyph-cache isolation plus Mount withdrawal. No heap-retention measurement. |
| BRD-257 | NaN, infinity, negative width, and a thrown measurement leave the source unchanged. The actual editor emits no Yjs update or history step on measurement failure. | PASS. |
| BRD-258 | A held page-role request admits no room or Edit control. A viewer response keeps mutation controls absent. Story and scene tests cover checking and failed permission states. | PASS locally. Browser viewer cases are NOT RUN. |
| BRD-259 | Wrong page ID, permission attempt, session generation, route lifetime, and board attempt cannot update the active board. | PASS through root update and story checks. |
| BRD-059, BRD-261 | Creation and move gestures are canceled on handoff. A real root Mount releases capture and blocks writes during the role request. Editing needs a new explicit Edit action. A denied handoff stays read-only. | PASS with real Yjs and fixture room transport. Server ID creation and acknowledgement are not proved. |
| BRD-265 | Mount after assignment waits for local-page removal, then opens only the assigned room. Failed local handoff opens no obsolete room. | PASS. |
| BRD-268 | The production timer does not fail at 29,999 ms. It fails once at 30,000 ms and removes its pending-start listener. The scene exposes Retry and requests attempt 2. | PASS with a controlled clock. No 30-second wall-clock sleep. |
| BRD-234, BRD-235, BRD-236 | Root runtime checks the requested native route, one fixture room, no Excalidraw DOM, synchronous 401 withdrawal, route departure, and rejection of late pointer input. Stories reject late logout callbacks. | PASS locally. Browser private routing and socket-close cases are NOT RUN. |
| BRD-264 | Production root resolves the lazy native Mount and reaches ready/editing. Browser opening and server reload scenarios are registered. | PASS with renderer fixtures. Unmocked browser package initialization remains NOT RUN. |
| BRD-203, BRD-207 | Browser cases use desktop 1440×900 and iPad width 1024×768. | NOT RUN. These are Chromium viewport cases, not iPad Safari, touch, or Pencil certification. |
| BRD-260, BRD-266, BRD-267, BRD-269 | These concern permission refresh and offline-engine ownership beyond the requested gesture and timeout checks. | Not claimed by this batch. The room fixture does not prove offline-engine startup or React-free dependency closure. |

## Test files

| File | Cases | Exit |
|---|---:|---:|
| `web/src/app/fk/root/board.acceptance.story.test.ts` | 15 PASS | 0 |
| `web/src/app/fk/root/board.acceptance.scene.test.ts` | 7 PASS | 0 |
| `web/src/app/fk/root/board.acceptance.runtime.test.tsx` | 6 PASS | 0 |
| `web/src/diagrams/native/canvas.acceptance.runtime.test.ts` | 8 PASS | 0 |
| `web/src/diagrams/boardTextMetrics.acceptance.test.ts` | 7 PASS | 0 |

The runtime uses the production root, view, Mount, canvas adapter, editor, history, and Yjs writer. The room fixture uses real Yjs documents and disconnected `WebsocketProvider` instances. Only the room transport and absent jsdom browser APIs are fixtures. Canvas rendering is stubbed, so these checks do not prove pixels or export fidelity.

## Browser registration

`e2e/onboarding/board-native-acceptance.ts` registers seven cases through `cases.ts`:

- Desktop and iPad-width shape creation, server persistence, undo, redo, reload, and nonblank canvas checks.
- Desktop and iPad-width viewer admission and pointer-write refusal.
- Desktop and iPad-width route departure, expired session, old-canvas removal, and room closure.
- Two real clients: a peer moves the shape; Undo preserves it and announces the skip.

The fixtures create disposable boards through the real API. The observer decodes the server SVG payload. No browser test substitutes a successful page write or room acknowledgement. The next scheduled onboarding gate executes these registered cases under `A5`.

## Commands and evidence

Each Vitest command uses `gtimeout --kill-after=5s 90s`, `--maxWorkers=1`, and `--no-file-parallelism`. Test timeouts are 5,000 ms; the root runtime uses 10,000 ms. Exact commands, test names, source hashes, and exit codes are in `board-acceptance-2.receipt.json`.

- `npm run typecheck`: exit 0.
- `./node_modules/.bin/tsrs -p e2e/onboarding/tsconfig.json --noEmit`: exit 0.
- Registration-only import through `node --import tsx`: exit 0, seven cases, no phase setup executed.
- Node `v26.12.0`; Vitest `4.1.11`; tsrs `0.14.0-ts7.1.0-dev.20260929`; macOS `26.5.2`.
- All 19 scoped product files match checkpoint `fee75d34`; concurrent later product commits are recorded separately.
- Raw evidence: `artifacts/foldkit-board-tests-2/`.
- Committed evidence: `docs/foldkit/receipts/board-tests-2-fee75d34.tar.gz`.

Initial failed checks were harness errors: unsupported selector/type options, unresolved scene mounts, a hoisted mock import, an unscoped Undo selector, and an incomplete public-site response. The final checks keep the same assertions and pass. No product RED or hang remains from this batch.

| Earlier run log | PASS | FAIL | Exit | Classification |
|---|---:|---:|---:|---|
| `typecheck-initial.log`, `typecheck-2.log` | — | — | 2 each | Harness types and selectors |
| `portable-story-1.log` | 22 | 0 | 0 | Passed before final JSON receipt |
| `scene-canvas-1.log` | 0 | 7 | 1 | Harness; canvas collection also failed before executing tests |
| `scene-canvas-2.log` | 11 | 3 | 1 | Harness scene selectors and resolvers |
| `root-runtime-1.log` | 3 | 3 | 1 | Harness Undo scope and public-site fixture |
| `root-runtime-2.log` | 5 | 1 | 1 | Harness public-site fixture |

After review, the canvas file ran again with an explicit clear-surface assertion: 8 PASS, 0 FAIL, exit 0. These eight repeated cases do not increase the distinct total of 43.

## Cleanup and limits

Fixture providers, Yjs documents, pointer API stubs, root runtimes, and test DOM are released. No container or shared service data was created. Other agents' staged files remain untouched. The evidence archive remains for review.

The full board failure list remains open for native features outside this checkpoint. This receipt does not claim full editor parity, real-server acceptance, export fidelity, device acceptance, or an updated teardown proof.
