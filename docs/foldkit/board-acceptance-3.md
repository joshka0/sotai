# Board acceptance, batch 3

Date: 2026-10-30. Independent test author: Sol.
Contract and product pin: `82fbcf5f`, with the changes after `fee75d34`.

## Result

- **125 PASS, 2 product RED** across 14 files.
- New acceptance: **95 PASS, 2 RED**. Retained fixture retarget: **30 PASS**.
- Full typecheck and browser-harness typecheck: **exit 0**.
- Seven browser cases are registered. All are **NOT RUN** until a Docker slot.
- No product file changed. No Docker, build, browser, device, or formal gate ran.

## Product failures

### Frame title font is absent from the SVG

`frameFont.acceptance.runtime.test.ts:37` fails under BRD-173/271. A frame-only export contains **Frame title**, but its font CSS is empty. The failed assertion requires an embedded font for that visible title.

At the pin, `native/exportJob.ts:10` collects fonts only from source text elements. `native/exportScene.ts:49` adds a Helvetica frame label afterward. The export therefore does not collect that label's font. The actual export job, font selector, and SVG renderer run in this test. jsdom graphics, font installation, and compression are environment fixtures.

The result is **0 PASS, 1 RED, exit 1**. The generated SVG is `frame-only-export.svg` in the evidence archive. This proves missing embedded font data; it does not measure browser fallback appearance. The coordinator received the failure. The assertion remains failing.

### Initial fit does not follow layout settling

`cameraMount.acceptance.runtime.test.ts:66` fails under BRD-155. A 1000×1000 scene first opens in an 800×200 canvas at zoom 0.184. Before user input, canvas height grows to 600 and the ResizeObserver fires. Zoom stays 0.184 instead of refitting to 0.552.

The paired case with a user pan passes and keeps the user's viewport. At the pin, the canvas initializes its viewport once; resize only schedules another draw. This independently confirms the gap already recorded in Terra's checkpoint. The assertion remains failing.

## Pinned evidence

Terra continues to commit in the shared worktree. `fixtures/board-82fbcf5f.vitest.config.ts` reads product TypeScript and JSON from the immutable Git object. Tests and test fixtures stay live. The loader also resolves product paths from the pin if the working-tree module moved.

Each run records loaded product hashes in `pinned-loads-*.json`. The receipt verifies those hashes against Git. Package inputs matched the pin. Normal `npm run typecheck` checks the current working tree; it is not a frozen compiler snapshot. Its scope is recorded separately.

## Failure mapping

| Contract | Independent coverage | Result and limit |
|---|---|---|
| BRD-019/022/037/171/270 | Editable SVG round trip through the actual server decoder; Unicode, image bytes, IDs, bindings, and opaque data survive. | PASS locally. Browser reopening remains NOT RUN. |
| BRD-120/121/158/173 | Rotated rounded SVG frame clipping, inherited clipping for bound labels, and frame title output. Native hit testing rejects clipped geometry. | PASS for DOM and input geometry. Pixel fidelity remains NOT RUN. |
| BRD-173/271 | Frame-only export must embed the font required by its visible title. | Product RED. |
| BRD-174/175/179 | White export background, 2x PNG surface, no source mutation, temporary canvas release. | PASS. PNG encoding and drawing APIs use fixtures. |
| BRD-176/178/180 | Actual Mount download path checks MIME, page-path filename, failure/retry, timeout, supersession, and withdrawal. | PASS. Browser downloads remain NOT RUN. |
| BRD-152/153/154/156/162 | Existing viewport suite retains all assertions. Native Mount checks zoom, Fit, Reset, and final viewport flush. | PASS for the tested fixed-layout cases. |
| BRD-155 | Initial fit must follow layout settling before user input and preserve a viewport after user input. | Before-input case RED; after-input case PASS. |
| BRD-036/050/093/157 | Camera pan and anchored zoom, clamping, invalid coordinates, View-mode controls, camera-adjusted awareness. | PASS. Browser/device pixel ratios remain NOT RUN. |
| BRD-101/105/110/111/233/244 | Portable text creation, whole-text edits, Unicode, line normalization, stale-write conflict, protected labels, undo/redo, and peer convergence. | PASS. Native text overlay, IME, caret, and composition are not claimed. |
| BRD-049/051/052/053/054/055 | Real awareness wire, same-account tabs, self exclusion, malformed coordinates, leave/retirement clearing, trailing timer cancellation. | PASS. Laser trails and physical input devices remain outside this checkpoint. |
| BRD-043/124/125/126/161 | Late image arrival, decode failure, shared files, cache isolation, callback withdrawal, export-image timeout, and byte release. | PASS with controlled image decode events. |
| BRD-081/112/116/163/164 | Line geometry and bound-arrow creation; reciprocal target references commit and undo together. | PASS. Full line/arrow editing parity is not claimed. |
| BRD-091/095/096/122/126 | Image input admission, multiple-file refusal, bytes/digest, camera-adjusted placement, raster resize, atomic image/file write, replication, and undo. | PASS locally. Picker and resize browser cases remain NOT RUN. |
| BRD-064/068/125/180/273 | Late export, PNG encoding, image decode, image import, and font completions are fenced or time out. | PASS for these producers. No teardown proof or full session-retention claim. |
| BRD-272 | Font readiness blocks admission; stale and retired requests cannot reopen it. | PASS. Local checks do not certify rendered font appearance. |
| BRD-148/178 | Export failure uses every supported UI language and permits retry. | PASS. |

Items outside the committed feature range remain open. This includes sticky notes, reactions, libraries, Mermaid, full keyboard/IME accessibility, clipboard export, export corpus approval, and release-device certification. They are not silently marked passed or excluded from the board stage.

## File results

| File | PASS | RED |
|---|---:|---:|
| `boardCamera.acceptance.test.ts` | 14 | 0 |
| `boardText.acceptance.test.ts` | 11 | 0 |
| `boardInsertion.acceptance.test.ts` | 11 | 0 |
| `native/export.acceptance.runtime.test.ts` | 7 | 0 |
| `native/exportControl.acceptance.runtime.test.ts` | 8 | 0 |
| `native/fontGate.acceptance.runtime.test.ts` | 3 | 0 |
| `native/frameFont.acceptance.runtime.test.ts` | 0 | 1 |
| `native/imageCache.acceptance.runtime.test.ts` | 8 | 0 |
| `native/imageInput.acceptance.runtime.test.ts` | 7 | 0 |
| `native/presence.acceptance.runtime.test.ts` | 9 | 0 |
| `native/cameraMount.acceptance.runtime.test.ts` | 8 | 1 |
| `app/fk/root/boardExport.acceptance.scene.test.ts` | 9 | 0 |
| Retained `BoardCanvas.viewport.test.tsx` | 22 | 0 |
| Retained `native/canvas.acceptance.runtime.test.ts` | 8 | 0 |

All files above are under `web/src/diagrams/`, except the root scene file. The scene file contains five UI scenes and four root-update cases. Exact test names and commands are in the raw reports. Repeated runs do not increase these distinct counts.

## Retarget and run history

`board-retarget-3.md` records the old and new fixtures and assertions. The viewport suite gains the shipped session projection. Three native message lists gain the initial camera projection. No assertion is removed. The 38 viewport assertion lines remain identical.

Earlier failures were harness errors: fixture random seeds, missing brands, DOM `this` types, overlapping Image stubs, unresolved scene commands, helper initialization order, and the signed-zero comparator. The initial PNG fixture also had an invalid CRC. Its replacement passes all chunk CRC checks.

One 30-second insertion run exits **124** before emitting runner output or a case result. Its cause is unproved. The compiler was finishing at that time. The isolated arrow diagnosis then passes; the subsequent complete insertion file reports **11 PASS, exit 0**. The receipt classifies the unexplained runner timeout as environment evidence, not a product test failure. No product promise hang was found. The original log remains in the archive.

Each Vitest run uses one worker, serialized files, a 30- or 90-second process bound, and a 5,000 ms test timeout. The font and layout RED runs exit 1. Other final file groups exit 0. Full typecheck and browser-harness typecheck exit 0. The receipt lists every final command and the earlier nonzero runs.

## Browser registration

`e2e/onboarding/board-export-acceptance.ts` registers seven cases through `cases.ts`:

- Desktop and iPad-width picker, real raster resizing, arrow creation, and history.
- Desktop and iPad-width SVG/PNG download, editable payload, font/image corpus, rounded frame clip, white background, filename, and 2x raster checks.
- Desktop and iPad-width camera, real peer presence, and unchanged durable scene checks.
- A held real PNG callback completed after an expired server session must produce no download.

These use the existing Chromium harness at 1440×900 and 1024×768. They do not certify iPad Safari, Pencil, or touch. All are **NOT RUN**. The registered fixture PNG passes CRC validation. Registration executes no phase setup, server call, or browser case.

## Decisions made while the operator is AFK

- Freeze product reads through Git; preserve the shared working tree and index.
- Apply BRD-271 to generated frame labels. Keep the missing-font assertion RED.
- Apply BRD-155 before user input. Keep the initial-fit assertion RED.
- Include image and linear creation because those commits are inside the specified range.
- Use numeric equality for centered binding focus. Signed zero has the same wire meaning.
- Keep native IME and unimplemented board features open. Do not infer them from portable text checks.
- Keep browser cases NOT RUN until a Docker slot. No permission question is pending.

## Evidence and cleanup

- Raw evidence: `artifacts/foldkit-board-tests-3/`.
- Commands, counts, classifications, and pin proof: `board-acceptance-3.receipt.json`.
- Committed archive: `receipts/board-tests-3-82fbcf5f.tar.gz`.
- Node `v26.12.0`; Vitest `4.1.11`; tsrs `0.14.0-ts7.1.0-dev.20260929`; macOS `26.5.2`.
- Fixtures release Yjs documents, providers, canvas surfaces, timers, object URLs, inputs, and temporary browser API stubs.
- No container, worktree, or shared service data was created. Other agents' files are preserved.

The board stage is not green: two product failures and real-server acceptance remain open at this pin.

## Verification addendum, 2026-10-30

Product pin: `575a6b4149401b3269e5e4d57d78ca7fd78836fc`. Test baseline: `21923d50`.

**127 PASS, 0 FAIL, 0 skipped** across the same 14 files. All five runs exit **0**.
The two previously failing files report **10 PASS**. The other files report **117 PASS**.
All 14 test files and `native/batch3.acceptance.steps.ts` remain byte-for-byte identical to the test baseline.
No assertion, test fixture, or product file changed for this verification.

| Run | Coverage | PASS | FAIL | Exit |
|---|---|---:|---:|---:|
| `fixes` | Unchanged `frameFont.acceptance.runtime.test.ts` and `cameraMount.acceptance.runtime.test.ts` | 10 | 0 | 0 |
| `portable` | Portable camera, text, and insertion | 36 | 0 | 0 |
| `render-images` | SVG/PNG export, font admission, image cache, and image input | 25 | 0 | 0 |
| `controls-presence` | Root export scenes, download controls, and peer presence | 26 | 0 | 0 |
| `retained` | Viewport suite and native canvas Mount | 30 | 0 | 0 |

BRD-173/271 now passes. The frame-only SVG contains its visible title and embeds the title's declared font.
Its embedded Liberation Sans bytes match the font asset at the product pin.
BRD-155 now passes in both orders. Layout settling refits zoom from 0.184 to 0.552 before user input.
After user input, layout settling preserves zoom 0.184.
These results close the two reported failures at `575a6b41`. The earlier `82fbcf5f` results remain historical evidence.

The temporary config uses the committed immutable loader with exactly two literal changes:

- Product source changes from `82fbcf5f` to `575a6b41`.
- Evidence output changes to `artifacts/foldkit-board-tests-3-verify-575a6b41/`.

Five loader manifests cover **222 distinct product modules**. Every loaded hash matches the product Git object.
Every run uses `--maxWorkers=1 --no-file-parallelism --testTimeout=5000` and `gtimeout --kill-after=5s 90s`.
No run times out. The temporary config is removed after verification; its exact text remains in `loader.config.txt`.
To reproduce, copy that snapshot to `docs/foldkit/fixtures/board-575a6b41.verify.config.ts` and use the commands in `receipt.json`.

Full `npm run typecheck` and browser `tsrs -p e2e/onboarding/tsconfig.json --noEmit` both exit **0**.
These compiler checks cover the live shared worktree. Product source reads during Vitest remain pinned.
The dependency tree remains live. Concurrent work adds four dependencies; existing declared dependency versions remain unchanged.
`receipt.json` records their names and the package file hashes. The embedded frame font has a separate Git hash check.
Graphics and font installation still use the existing jsdom fixtures. Browser font appearance is not certified.

Verification evidence:

- Raw logs, JSON results, exact commands, test hashes, source hashes, and exit codes: `artifacts/foldkit-board-tests-3-verify-575a6b41/`.
- Retained local archive: `artifacts/foldkit-board-tests-3-verify-575a6b41.tar.gz`.
- Archive SHA-256: `f8a6cd9fd8dc01ffc9e840d31dd72678091a1a3992ec65e54e6cbe9dd7c5e398`.
- Passing SVG SHA-256: `608060916dda1cc97cea1f5daa2e02ec7f1fc7f252c00a699065bb1c8278eb5a`.
- The original failed SVG and committed evidence archive remain intact.

Only this receipt addendum is committed. Seven browser cases remain **NOT RUN** until a Docker slot.
No Docker, build, real-browser, device, or formal gate runs. Later product commits are outside this verification.
