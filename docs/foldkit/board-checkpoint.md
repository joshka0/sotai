# Native board checkpoint

Topic: `effect-folio-foldkit-frontend`

The stage starts at `153950ec` on 2026-10-29 at 23:52:00 +02:00.
The failure contract is [board-failures.md](board-failures.md). The checkpoint
is defined in [ADR 0023](../adr/0023-foldkit-checkpoint-and-lock-in.md).

## Accounting

Record each stage commit by subject, local time, and cumulative agent hours.
The time is taken just before the commit; Git records the final commit time
and hash. Cumulative hours sum the working agent's assignment spans, including checks
and waits, rounded to two decimals. They are not CPU time. The first span ran
from 23:52:00 to 00:00:35; the next started at 00:01:36 on 2026-10-30.
The next span started at 00:43:51 and ended at 01:02:33. The following span
started at 01:06:55 and ended at 01:22:23. The next span started at
01:24:29 and ended at 02:20:23. The current span started at 02:24:12.
Record time from other agents separately
when their receipts arrive. Do not treat a green
compiler or an existing unit suite as independent board acceptance.

| Commit subject | Local time (+02:00) | Cumulative agent hours | Checks |
|---|---|---:|---|
| `1c848813` Pin native board dependencies | 2026-10-29 23:56:12 | 0.07 | Full typecheck 0; build 0; 53 existing tests pass with one worker. |
| `61e87e34` Extract board room lifecycle | 2026-10-30 00:00:31 | 0.14 | Full typecheck 0; build 0; 33 existing tests pass with one worker. |
| `869a9822` Record legacy board binding mismatch | 2026-10-30 00:04:40 | 0.19 | Full typecheck 0; build 0; local helper probe 0. |
| `835cf7bf` Pin helpers with legacy bindings | 2026-10-30 00:10:10 | 0.28 | Full typecheck 0; build 0; 82 existing tests pass with one worker. |
| `bdd7a909` Separate offline stores from React hooks | 2026-10-30 00:13:47 | 0.34 | Full typecheck 0; build 0; 40 existing tests pass with one worker. |
| `0eccb7a6` Extract board selection action rule | 2026-10-30 00:17:34 | 0.40 | Full typecheck 0; build 0; 53 existing tests pass with one worker. |
| `427739c0` Record native board route failures | 2026-10-30 00:20:10 | 0.45 | Full typecheck 0; build 0. |
| `fb0d9693` Pin board canvas drawing dependency | 2026-10-30 00:21:32 | 0.47 | Full typecheck 0; build 0; 29 existing tests pass with one worker. |
| `638fb06a` Add native board preview | 2026-10-30 00:40:23 | 0.79 | Full typecheck 0; build 0; 78 existing tests pass with one worker; disposable browser probe 0. |
| `0804c0b4` Record field-level board undo policy | 2026-10-30 00:45:14 | 0.81 | Full typecheck 0; build 0. |
| `61db6297` Split board load state | 2026-10-30 00:46:52 | 0.84 | Full typecheck 0; build 0; existing BoardCanvas suites exit 1: missing session projection. |
| `af70b909` Split editor chrome controls | 2026-10-30 00:47:51 | 0.86 | Full typecheck 0; build 0; 70 existing tests pass with one worker. |
| `ef8c5af6` Separate connectivity hook from store | 2026-10-30 00:48:37 | 0.87 | Full typecheck 0; build 0; 55 existing tests pass with one worker; React-free fetch bundle probe 0. |
| `87654378` Extract portable scene preparation | 2026-10-30 00:51:39 | 0.92 | Full typecheck 0; build 0; 33 existing tests and disposable browser smoke pass. |
| `9ea02370` Add portable field history | 2026-10-30 00:54:09 | 0.96 | Full typecheck 0; build 0; 50 existing Yjs tests pass; local history probe 0. |
| `4e93ea80` Record undo of shared creation | 2026-10-30 00:56:29 | 1.00 | Full typecheck 0; build 0; two-document diagnostic exposed BRD-245. |
| `c41811a0` Record coalesced field-history ambiguity | 2026-10-30 00:59:06 | 1.04 | Full typecheck 0; build 0; source sync 2; two-document diagnostics 0. |
| `a5495675` Close field history on retirement | 2026-10-30 01:00:53 | 1.07 | Full typecheck 0; build 0. |
| `0638d848` Correct checkpoint receipt | 2026-10-30 01:02:33 | 1.10 | Full typecheck 0; build 0. |
| `afaf17e5` Record element-level board undo decision | 2026-10-30 01:06:15 | — | Coordinator decision; checks not reported. |
| `ee125b6e` Record element-level undo failures | 2026-10-30 01:08:56 | 1.13 | Full typecheck 0; build 0. |
| `646a72bb` Record undo gesture failures | 2026-10-30 01:10:32 | 1.16 | Full typecheck 0; build 0. |
| `b1379f0c` Track element-level board history | 2026-10-30 01:13:48 | 1.21 | Full typecheck 0; build 0; 50 existing Yjs tests pass; local two-document probes 0. |
| `5504d021` Add portable arrow binding | 2026-10-30 01:15:26 | 1.24 | Full typecheck 0; build 0; 30 existing tests and a local binding probe pass. |
| `d0b566ac` Add portable board shape construction | 2026-10-30 01:19:24 | 1.31 | Full typecheck 0; build 0; 38 existing tests and a local shape probe pass. |
| `8910a537` Record board text metrics failures | 2026-10-30 01:22:23 | 1.36 | Full typecheck 0; build 0; local metrics probes 0; source sync 2. |
| `862d8c25` Retarget board component fixtures to the root session projection | 2026-10-30 01:27:28 | — | Sol owns this commit; agent time is not reported here. |
| `069e7d8d` Record native board edit permission failures | 2026-10-30 01:29:41 | 1.45 | Full typecheck 0; build 0. |
| `8600a73c` Resolve native board page permissions | 2026-10-30 01:32:09 | 1.49 | Full typecheck 0; build 0; 69 existing route and page tests pass. |
| `3373adeb` Record binding reciprocity failures | 2026-10-30 01:35:19 | 1.54 | Product typecheck 0; unchanged build 0; binding acceptance 2 failures of 19. |
| `ee7e27d1` Fix arrow binding reciprocity | 2026-10-30 01:39:03 | 1.60 | Product typecheck 0; build 0; independent binding acceptance 19 pass. |
| `4d519d5c` Record board helper initialization failure | 2026-10-30 01:40:17 | 1.62 | Product typecheck 0; unchanged build 0; Node import-order probe. |
| `40de462a` Scope board text metrics | 2026-10-30 01:40:42 | 1.63 | Product typecheck 0; unchanged build 0; nested provider and cache probe 0. |
| `e40ca436` Add independent portable board history and binding acceptance | 2026-10-30 01:42:16 | — | Sol reports 80 portable and 34 retained tests pass; full typecheck 0. |
| `bd0ce47b` Move a bound board shape | 2026-10-30 01:44:00 | 1.69 | Full typecheck 0; build 0; 24 binding tests pass; local arrow-label probe. |
| `dddb0f5e` Model native board editing state | 2026-10-30 01:45:00 | 1.70 | Full typecheck 0; build 0. |
| `d87b4c27` Insert a board shape in scene order | 2026-10-30 01:47:15 | 1.74 | Full typecheck 0; build 0; local index probe 0. |
| `626ee9b9` Fence the native board canvas port | 2026-10-30 01:49:31 | 1.78 | Full typecheck 0; build 0; 8 existing bridge and withdrawal tests pass. |
| `1a839962` Connect board edits to session history | 2026-10-30 01:50:56 | 1.80 | Full typecheck 0; build 0; local peer-conflict probe 0. |
| `cd7277bb` Dispatch native board editing actions | 2026-10-30 01:53:01 | 1.84 | Full typecheck 0; build 0; 66 existing route tests pass. |
| `ab146c0f` Handle native board pointer input | 2026-10-30 01:55:09 | 1.87 | Full typecheck 0; build 0; browser wiring pending. |
| `0a2ee9e9` Mount the native board editor | 2026-10-30 01:58:01 | 1.92 | Full typecheck 0; build 0; disposable preview and withdrawal probe 0. |
| `f9b40c6e` Expose native board editing controls | 2026-10-30 02:02:10 | 1.99 | Full typecheck 0; build 0; 34 binding, history, and localization tests pass; disposable edit probe 0. |
| `9994d33b` Record native board handoff races | 2026-10-30 02:03:30 | 2.01 | Documentation only; the preceding full typecheck and build exited 0. |
| `9c1ae0f3` Refresh native board local permissions | 2026-10-30 02:06:11 | 2.05 | Full typecheck 0; build 0; 20 existing root and retirement tests pass. |
| `b8463b01` Record native board offline engine failure | 2026-10-30 02:11:13 | 2.14 | Documentation only; the current full typecheck and build exited 0. |
| `7e8b7219` Connect native board offline handoff | 2026-10-30 02:16:59 | 2.23 | Full typecheck 0; build 0; 35 offline, 3 retirement, and 56 route tests pass; disposable observations exit 0. |
| `6e3903a2` Record native board checkpoint 5 | 2026-10-30 02:17:50 | 2.25 | Documentation only; full typecheck and build at `7e8b7219` exit 0; source sync exits 2. |
| `94e40399` Record stalled board handoff failure | 2026-10-30 02:19:02 | 2.27 | Documentation only; full typecheck and build at `7e8b7219` exit 0. |
| `d60b5f02` Bound a stalled board handoff | 2026-10-30 02:19:53 | 2.28 | Full typecheck 0; build 0; independent timeout acceptance remains open. |
| `fee75d34` Record board handoff checkpoint | 2026-10-30 02:20:23 | 2.29 | Documentation only; typecheck and build at `d60b5f02` exit 0; source sync exits 2. |
| `371818a5` Record native offline engine dependency | 2026-10-30 02:25:08 | 2.31 | Documentation only; typecheck and build at `d60b5f02` exit 0. |
| `173038ce` Separate offline sync hooks | 2026-10-30 02:28:26 | 2.36 | Full typecheck 0; build 0; 19 sync tests pass; React-free module probes and local handoff observation 0. |
| `ea338587` Record embedded export payload failure | 2026-10-30 02:31:23 | 2.41 | Documentation only; typecheck and build at `173038ce` exit 0. |
| `49249723` Encode native board export payload | 2026-10-30 02:35:26 | 2.48 | Full typecheck 0; build 0; 70 related tests pass; server and browser payload observations 0. |
| `b5ed6865` Record native board checkpoint 6 | 2026-10-30 02:36:11 | 2.49 | Documentation only; typecheck and build at `49249723` exit 0; source sync exits 2. |
| `fc3aff2c` Test native board editing and handoff boundaries | 2026-10-30 02:39:11 | — | Sol reports 43 independent local tests pass and full typecheck 0. |
| `52f63e7c` Record board font rendering failures | 2026-10-30 02:43:41 | 2.61 | Full typecheck 0; build 0. |
| `dec3caf0` Prepare on-demand board fonts | 2026-10-30 02:50:59 | 2.74 | Full typecheck 0; build 0; source-copy comparison and local browser observation 0. |
| `c8785a9e` Load native board fonts before editing | 2026-10-30 02:57:08 | 2.84 | Full typecheck 0; build 0; 44 existing tests pass; disposable browser observation 0. |
| `cdcf33c5` Render board scenes as SVG | 2026-10-30 03:05:34 | 2.98 | Full typecheck 0; build 0; 71 related tests pass; local SVG comparisons 0. |
| `b1cdafa7` Record stalled board font work | 2026-10-30 03:12:03 | 3.09 | Full typecheck 0; build 0. |
| `b948b38b` Cancel stalled board font work | 2026-10-30 03:15:25 | 3.14 | Full typecheck 0; build 0; 21 existing tests pass; cancellation and browser observations 0. |
| `7b7f755b` Render board scenes as 2x PNG | 2026-10-30 03:16:01 | 3.15 | Full typecheck 0; build 0; 71 related tests pass; local PNG comparison 0. |
| `8b6d5ed2` Download native board SVG and PNG | 2026-10-30 03:26:43 | 3.33 | Full typecheck 0; build 0; 88 existing tests pass; disposable download and prior-editor observations 0. |
| `2a48719c` Clip native board frame children | 2026-10-30 03:29:52 | 3.38 | Full typecheck 0; build 0; 43 existing tests pass; frame and PNG observations 0. |
| `caec0063` Show native board frame titles | 2026-10-30 03:34:05 | 3.45 | Full typecheck 0; build 0; 21 existing tests pass; frame-title observation 0. |
| `68d3dea2` Record native renderer type dependency | 2026-10-30 03:36:26 | 3.49 | Documentation only; typecheck and build at `caec0063` exit 0; isolated type probe exposes BRD-274. |
| `09e9fae9` Clip bound labels in board SVG | 2026-10-30 03:38:21 | 3.53 | Full typecheck 0; build 0; 51 existing tests pass; SVG frame-label observation 0. |
| `f9a13862` Share board scene insertion ordering | 2026-10-30 03:42:17 | 3.59 | Full typecheck 0; build 0; 63 existing tests pass with one worker. |
| `e75aea2f` Construct portable board images | 2026-10-30 03:43:41 | 3.61 | Full typecheck 0; build 0; 48 related tests pass; image-construction observation 0. |
| `188c32fa` Commit board image and file together | 2026-10-30 03:46:41 | 3.66 | Full typecheck 0; build 0; 63 existing tests pass; local two-document image observation 0. |
| `725082dd` Model pending board image imports | 2026-10-30 03:49:14 | 3.71 | Full typecheck 0; build 0; 36 existing tests pass; image-state observation 0. |
| `7f05f2bd` Prepare pasted board images | 2026-10-30 03:51:48 | 3.75 | Full typecheck 0; build 0; 56 existing tests pass; local image-input observation 0. |
| `8452cf36` Record image import limits | 2026-10-30 03:54:39 | 3.80 | Documentation only; typecheck and build at `7f05f2bd` exit 0. |
| `72cddd80` Paste images into native boards | 2026-10-30 03:56:23 | 3.83 | Full typecheck 0; build 0; 66 existing tests pass; disposable paste, View, rejection, and retirement observations 0. |
| `24220157` Add native board image picker | 2026-10-30 03:59:01 | 3.87 | Full typecheck 0; build 0; 37 existing tests pass; picker and retirement observations 0. |
| `b073ca7e` Resize large board images before import | 2026-10-30 04:02:32 | 3.93 | Full typecheck 0; build 0; 51 existing tests pass; resize and retirement observations 0. |
| `0d6db72b` Construct board lines and bound arrows | 2026-10-30 04:05:29 | 3.98 | Full typecheck 0; build 0; 43 existing tests pass; Node and browser construction observations 0. |
| `1971e556` Draw native board lines and arrows | 2026-10-30 04:08:40 | 4.03 | Full typecheck 0; build 0; 61 existing tests pass; disposable arrow interaction observation 0. |
| `fd15ab02` Construct portable board text | 2026-10-30 04:11:21 | 4.08 | Full typecheck 0; build 0; 61 existing tests pass; Node text observation 0. |
| `398ba1ed` Restore native board viewport | 2026-10-30 04:13:18 | 4.11 | Full typecheck 0; build 0; 63 existing tests pass; disposable viewport observation 0. |
| `be3f8603` Add portable board camera geometry | 2026-10-30 04:14:43 | 4.13 | Full typecheck 0; build 0; 49 existing tests pass; Node camera observation 0. |
| `deab9733` Pan and zoom the native board | 2026-10-30 04:16:21 | 4.16 | Full typecheck 0; build 0; 78 existing tests pass; disposable camera observation 0. |
| `6f17084f` Add native board zoom and fit controls | 2026-10-30 04:19:18 | 4.21 | Full typecheck 0; build 0; 83 existing tests pass and 3 stale message-sequence tests fail; disposable control observation 0. |
| `7ec70d93` Edit portable board text | 2026-10-30 04:21:11 | 4.24 | Full typecheck 0; build 0; 74 existing tests pass; Node text edit observation 0. |
| `f9f0d005` Separate board presence helpers | 2026-10-30 04:25:48 | 4.32 | Full typecheck 0; build 0; 38 existing tests pass; viewport fixture diagnosis 22 pass with a temporary mock. |
| `b6e037d2` Reject invalid board cursor coordinates | 2026-10-30 04:28:06 | 4.36 | Full typecheck 0; build 0; 38 existing tests pass; Node presence observation 0. |
| `e505b234` Show native board peer cursors | 2026-10-30 04:31:02 | 4.40 | Full typecheck 0; build 0; 30 existing tests pass and 3 stale message-sequence tests fail; two-tab presence observation 0. |
| `82fbcf5f` Separate native board image cache | 2026-10-30 04:35:04 | 4.47 | Full typecheck 0; build 0; 40 tests pass and 3 stale message-sequence tests fail; disposable image-picker observation 0. |
| `fbe44845` Settle the native board initial fit | 2026-10-30 04:36:29 | 4.49 | Full typecheck 0; build 0; 60 tests pass and 3 stale message-sequence tests fail; fit and late-scene observations 0. |
| `872c0007` Move native board images and free text | 2026-10-30 04:38:26 | 4.53 | Full typecheck 0; build 0; 57 existing tests pass; Node and disposable image-move observations 0. |
| `c15fba41` Move unbound board lines and strokes | 2026-10-30 04:41:33 | 4.58 | Full typecheck 0; build 0; 57 existing tests pass; Node and disposable line-move observations 0. |
| `454f6936` Record board selection no-op failure | 2026-10-30 04:42:36 | 4.60 | Full typecheck 0; build 0; disposable frame-click observation exposes BRD-277. |
| `19634239` Keep board selection as a no-op | 2026-10-30 04:45:07 | 4.64 | Product and node typechecks 0; build 0; 54 existing tests pass; disposable frame-click observation 0. Full typecheck 2 in uncommitted acceptance files. |
| `b714e003` Construct portable freehand strokes | 2026-10-30 04:51:30 | 4.75 | Full typecheck 0; build 0; 52 existing tests pass; portable stroke observation 0; source sync 2. |
| `c2c04d12` Separate the native board Mount | 2026-10-30 04:56:00 | 4.82 | Full typecheck 0; build 0; 28 root board tests pass; source sync 2. |
| `5a1d89c4` Record generated export font failure | 2026-10-30 05:00:30 | 4.90 | Full typecheck 0; build 0; independent frame-only font test reproduces BRD-271 and BRD-278. |
| `a320c136` Embed drawn board export fonts | 2026-10-30 05:02:40 | 4.93 | Full typecheck 0; build 0; 28 provisional acceptance tests pass; disposable SVG and PNG observation 0; source sync 2. |
| `c46617aa` Cancel native board gestures with Escape | 2026-10-30 05:08:40 | 5.03 | Full typecheck 0; build 0; 33 tests pass and 3 stale camera-message expectations fail; disposable Escape observation 0; source sync 2. |
| `5b26639a` Record board export glyph coverage failure | 2026-10-30 05:14:00 | 5.12 | Full typecheck 0; reuses the unchanged product build at `c46617aa` (0); font cmap observation 0. |
| `63466b08` Embed Ukrainian frame title glyphs | 2026-10-30 05:15:30 | 5.14 | Full typecheck 0; build 0; 28 provisional tests pass; Ukrainian SVG and PNG observation 0; source sync 2. |
| `424d85b4` Record board refit duration failure | 2026-10-30 05:23:15 | 5.27 | Full typecheck 0; build 0; immediate resize cases pass; delayed resize observation fails. |
| `90f076de` Refit native board until camera input | 2026-10-30 05:25:00 | 5.30 | Full typecheck 0; build 0; 72 focused tests pass; delayed resize and user-pan observation 0; source sync 2. |
| `575a6b41` Record remaining native board boundaries | 2026-10-30 05:26:15 | 5.32 | Documentation only; product typecheck and build at `90f076de` exit 0; source sync 2. |
| `21923d50` Test pinned board exports camera and presence | 2026-10-30 | Separate author | Sol's pinned receipt reports 125 passing tests and two product failures at `82fbcf5f`; seven browser cases remain unrun. |
| `ee4aa3ad` Record board boundary decisions | 2026-10-30 05:31:15 | 5.35 | Full typecheck 0; documentation only, so the product build at `90f076de` is unchanged. |
| `195bcc8d` Draft standalone board renderer issue | 2026-10-30 05:32:42 | 5.38 | Documentation only; full typecheck at `ee4aa3ad` and unchanged product build at `90f076de` exit 0. |
| `eb8f78c9` Pin export fonts and subsetter | 2026-10-30 05:36:23 | 5.44 | Full typecheck 0; build 0; Socket Firewall accepted all four packages; a local subset probe exits 0. |
| `fd8d9617` Order board mode preparation | 2026-10-30 05:40:33 | 5.51 | Full typecheck 0; build 0; 48 focused tests pass; disposable View race observation 0; source sync 2. |
| `b287b4f2` Record accepted board write failures | 2026-10-30 05:44:11 | 5.57 | Documentation only; full typecheck and product build at `fd8d9617` exit 0. |
| `58087146` Prepare retryable board writes | 2026-10-30 05:45:56 | 5.60 | Full typecheck 0; build 0; 43 focused tests pass. Source sync remains stale. |
| `471ca88c` Retain accepted board gestures | 2026-10-30 05:57:36 | 5.79 | Full typecheck 0; build 0; 71 focused tests pass; View, navigation, and public-route observations exit 0. Source sync 2. |
| `d12113ba` Retain prepared board images | 2026-10-30 06:01:00 | 5.85 | Full typecheck 0; build 0; 79 focused tests pass; three disposable image observations exit 0. Source sync 2. |
| `c563e7e7` Record failed board write recovery cases | 2026-10-30 06:04:30 | 5.91 | Documentation only; typecheck and product build at `d12113ba` exit 0. |
| `3be23f2a` Pause retired board room connections | 2026-10-30 06:08:33 | 5.97 | Full typecheck 0; build 0; 36 focused tests pass. Source sync 2; `collabOffline.ts` and `native/acceptedWrites.ts` are among the drifted paths. An independent handoff-race case is still needed. |
| `52ef0827` Recover failed memory-only board writes | 2026-10-30 06:12:00 | 6.03 | Full typecheck 0; build 0; 51 focused tests pass. A synthetic memory-only recovery diagnostic exits 0. Source sync 2. |
| `4b0b38c3` Index board export glyph coverage | 2026-10-30 06:16:30 | 6.11 | Full typecheck 0; build 0. A glyph selection diagnostic exits 0. Source sync 2. Export does not yet use the index. |
| `2cfc6bc7` Prepare export font subsets | 2026-10-30 06:19:12 | 6.15 | Full typecheck 0; build 0; source sync 2. The new loader is not wired or browser-verified. |
| `07ebd839` Prepare scoped export typography | 2026-10-30 06:21:57 | 6.20 | Full typecheck 0; build 0; 16 focused tests pass; source sync 2. Fallback faces and notices were not wired to downloads at that point. |
| `af91de69` Wire Unicode board export | 2026-10-30 06:29:00 | 6.32 | Full typecheck 0; build 0; 33 focused tests pass; two disposable browser observations exit 0. Source sync 2. |
| `9a7b3ad4` Wire native freehand input | 2026-10-30 06:32:44 | 6.38 | Full typecheck 0; build 0; 80 focused tests pass. The corrected disposable browser observation exits 0; source sync 2. |
| `8e8f9a90` Record accepted-input retention failure | 2026-10-30 06:34:12 | 6.40 | Documentation only; full typecheck and build at `9a7b3ad4` exit 0. |
| `260fb66e` Preserve durable board during input discard | 2026-10-30 06:37:35 | 6.46 | Full typecheck 0; build 0; 51 focused tests pass. A disposable IndexedDB observation exits 0; source sync 2. |
| `16980fba` Record board element-list failures | 2026-10-30 06:40:45 | 6.51 | Documentation only; full typecheck and build at `260fb66e` exit 0. |
| `1f5c7d99` Extract native board canvas drawing | 2026-10-30 06:47:34 | 6.62 | Move only; staged product typecheck 0; build 0; source sync 2. |
| `00acf6d8` Add native board element list | 2026-10-30 06:49:11 | 6.65 | Full typecheck 0; build 0; 40 existing tests pass; disposable browser observation 0; source sync 2. |
| `145c1a20` Record keyboard move failures | 2026-10-30 06:51:12 | 6.69 | Documentation only; full typecheck and build at `00acf6d8` exit 0. |
| `3df0f657` Move selected board elements with the keyboard | 2026-10-30 06:54:32 | 6.74 | Full typecheck 0; build 0; 73 existing tests pass; disposable browser observation 0; source sync 2. |
| `7cb4e0af` Record history ordering failure | 2026-10-30 06:58:20 | 6.80 | Documentation only; typecheck and build at `3df0f657` exit 0. The first browser observation used the wrong Undo button. |
| `46008657` Order board history after accepted input | 2026-10-30 07:07:30 | 6.96 | Product and node typechecks 0; build 0; browser observations 0; source sync 2. Full typecheck and seven-suite run exit 2 and 1 for fixtures listed below. |
| `4efbce31` Record native board pinch failure | 2026-10-30 07:10:21 | 7.00 | Documentation only; product and node typechecks and build at `46008657` exit 0. Disposable touch observation exits 1. |
| `23e75a7c` Extract native board text metrics | 2026-10-30 07:14:19 | 7.07 | Move only; staged product and node typechecks 0; build 0; source sync 2. |
| `1ef5ce34` Handle native board pinch and touch pan | 2026-10-30 07:16:28 | 7.11 | Product and node typechecks 0; build 0; three disposable touch observations 0; source sync 2. Five-suite Vitest run exits 1 for the accepted-token fixture; 40 cases pass. |
| `62762d36` Record multi-image import failures | 2026-10-30 07:18:45 | 7.14 | Documentation only; product and node typechecks and build at `1ef5ce34` exit 0. |
| `e75d0e30` Import board images as an atomic batch | 2026-10-30 07:25:12 | 7.25 | Product and node typechecks 0; build 0; disposable browser observations 0; source sync 2. Five-suite Vitest exits 1: 39 pass and four image fixtures need retargeting. |
| `76517e03` Align board identity boundary with stage 3A2 | 2026-10-30 07:27:16 | 7.29 | Documentation only; product and node typechecks and build at `e75d0e30` exit 0. |
| `84e989fd` Record text draft retention failures | 2026-10-30 07:30:09 | 7.33 | Documentation only; product and node typechecks and build at `e75d0e30` exit 0. |
| `65ec5e49` Stage accepted native board text | 2026-10-30 07:33:44 | 7.39 | Product and node typechecks 0; build 0; 33 existing tests and a direct draft probe pass; source sync 2. |
| `3c2ee7a1` Extract native board room startup | 2026-10-30 07:36:26 | 7.43 | Move only; product and node typechecks 0; build 0; four handoff tests pass; source sync 2. |
| `a54dccb5` Create native board text drafts | 2026-10-30 07:43:19 | 7.54 | Product and node typechecks 0; build 0; 36 focused tests and six disposable browser observations pass; source sync 2. Full typecheck exits 2 on fixtures listed below. |
| `40be31c2` Record native board deletion failures | 2026-10-30 07:45:03 | 7.57 | Documentation only; product and node typechecks and build at `a54dccb5` exit 0. |
| `b882888a` Construct portable board deletion | 2026-10-30 07:46:25 | 7.59 | Product and node typechecks 0; build 0; 75 focused tests and a portable deletion observation pass; source sync 2. |
| `7537661d` Extract native canvas commands | 2026-10-30 07:47:35 | 7.61 | Move only; product and node typechecks 0; build 0; 24 camera and export tests pass; source sync 2. |
| `39d18c40` Delete selected native board elements | 2026-10-30 07:49:56 | 7.65 | Product and node typechecks 0; build 0; three disposable browser observations pass. Four-suite Vitest exits 1: 50 pass, one Mount fixture needs a resolver. Source sync 2. |
| `b0fff8ac` Record frame creation failures | 2026-10-30 07:51:16 | 7.67 | Documentation only; product and node typechecks and build at `39d18c40` exit 0. |
| `9c5fa57c` Construct portable board frames | 2026-10-30 07:52:50 | 7.70 | Product and node typechecks 0; build 0; 53 existing tests and a frame observation pass; source sync 2. |
| `ffbc8bdf` Create frames on the native board | 2026-10-30 07:55:09 | 7.74 | Product and node typechecks 0; build 0; 38 existing tests, portable and two disposable browser observations pass; source sync 2. |
| `9cf2955d` Record frame and group movement failures | 2026-10-30 07:56:42 | 7.77 | Documentation only; product and node typechecks and build at `ffbc8bdf` exit 0. |
| `3f371640` Move native board frames and groups | 2026-10-30 07:59:26 | 7.81 | Product and node typechecks 0; build 0; 42 existing tests, a portable probe and a disposable browser observation pass; source sync 2. |
| `318f349e` Record keyboard creation failures | 2026-10-30 08:00:51 | 7.84 | Documentation only; product and node typechecks and build at `3f371640` exit 0. |
| `ca074914` Create native board elements by keyboard | 2026-10-30 08:03:13 | 7.88 | Product and node typechecks 0; build 0; 50 existing tests and three disposable browser observations pass; source sync 2. |
| `5da2f0be` Record frame membership movement failures | 2026-10-30 08:04:44 | 7.90 | Documentation only; product and node typechecks and build at `ca074914` exit 0. |
| `9d927993` Move elements between board frames | 2026-10-30 08:10:36 | 8.00 | Product and node typechecks 0; build 0; 42 existing tests, two portable and three browser observations pass; source sync 2. |
| `8f657032` Record reaction retirement failures | 2026-10-30 08:13:16 | 8.04 | Documentation only; product and node typechecks and build at `9d927993` exit 0. |
| `0bc8186f` Extract native canvas drawing | 2026-10-30 08:15:17 | 8.08 | Product and node typechecks 0; build 0; 35 existing tests and a browser observation pass; source sync 2. |
| `4131d512` Add native board reactions | 2026-10-30 08:19:31 | 8.15 | Product and node typechecks 0; build 0; 46 existing tests and two browser observations pass; source sync 2. |
| `002f102e` Record connection indicator failures | 2026-10-30 08:21:15 | 8.18 | Documentation only; product and node typechecks and build at `4131d512` exit 0. |
| `8f7f721f` Record loaded-board disconnection failure | 2026-10-30 08:24:29 | 8.23 | Documentation only; browser observation found BRD-314; product checks and build at `4131d512` exit 0. |
| `bc5c63e3` Keep loaded boards available offline | 2026-10-30 08:25:42 | 8.25 | Product and node typechecks 0; build 0; 22 existing tests and a browser observation pass; source sync 2. |
| `667a46a1` Record board mode restoration failures | 2026-10-30 08:26:50 | 8.27 | Documentation only; product and node typechecks and build at `bc5c63e3` exit 0. |
| `796fefe2` Restore native board mode preference | 2026-10-30 08:28:53 | 8.31 | Product and node typechecks 0; build 0; 28 existing tests and a browser observation pass; full typecheck and source sync 2. |
| `5098ce32` Record keyboard connection failures | 2026-10-30 08:31:18 | 8.35 | Documentation only; product and node typechecks and build at `796fefe2` exit 0. |
| `3fa8dc2d` Construct keyboard board connections | 2026-10-30 08:32:43 | 8.37 | Product and node typechecks 0; build 0; 43 existing tests and a portable observation pass; source sync 2. |
| `19236072` Extract native reaction action | 2026-10-30 08:34:16 | 8.40 | Product and node typechecks 0; build 0; 37 existing tests and a browser observation pass; source sync 2. |
| `4873ab41` Connect native board elements by keyboard | 2026-10-30 08:38:48 | 8.48 | Product and node typechecks 0; build 0; 33 existing tests and three browser observations pass; full typecheck and source sync 2. |
| `68649e6a` Record native board shortcut failures | 2026-10-30 08:40:44 | 8.52 | Documentation only; product and node typechecks and build at `4873ab41` exit 0. |
| `28bbc1ef` Restore native board tool shortcuts | 2026-10-30 08:42:58 | 8.56 | Product and node typechecks 0; build 0; 28 existing tests and a browser observation pass; source sync 2. |
| `9796aed8` Record board duplication failures | 2026-10-30 08:44:40 | 8.59 | Documentation only; product and node typechecks and build at `28bbc1ef` exit 0. |
| `bedf689a` Clone portable board elements | 2026-10-30 08:46:17 | 8.62 | Product and node typechecks 0; build 0; 47 existing tests and a portable observation pass; source sync 2. |
| `10180877` Extract board selection actions | 2026-10-30 08:49:28 | 8.67 | Product and node typechecks 0; build 0; 31 existing tests and two browser observations pass; source sync 2. |
| `81c5bf38` Duplicate board selections | 2026-10-30 08:51:12 | 8.70 | Product and node typechecks 0; build 0; 44 existing tests and a portable observation pass; source sync 2. |
| `483fb6be` Duplicate native board selections | 2026-10-30 08:56:56 | 8.80 | Product and node typechecks 0; build 0; 42 existing tests and three disposable browser observations pass; source sync 2. |
| `5f50808f` Record frame duplicate stacking failure | 2026-10-30 08:58:11 | 8.82 | Documentation only; product and node typechecks and build at `483fb6be` exit 0. A portable observation exposes BRD-319. |
| `5b2c0959` Keep duplicated frame children in frame order | 2026-10-30 09:00:28 | 8.86 | Product and node typechecks 0; build 0; 44 existing tests, portable peer/undo checks, and a disposable browser observation pass; source sync 2. |
| `42f3b84d` Record native board link failures | 2026-10-30 09:44:03 | 9.59 | Documentation only; product and node typechecks and build at `5b2c0959` exit 0. |
| `f64e6e92` Open links from native board elements | 2026-10-30 09:49:52 | 9.69 | Product and node typechecks 0; build 0; 16 existing tests and portable URL and disposable browser observations pass; source sync 2. |
| `cf7805b7` Record native board hand input failures | 2026-10-30 09:51:27 | 9.72 | Documentation only; product and node typechecks and build at `f64e6e92` exit 0. |
| `8aecd06d` Extract native link interception | 2026-10-30 09:53:06 | 9.75 | Product and node typechecks 0; build 0; six root tests pass; the handler body is unchanged; source sync 2. |
| `3891f880` Pan the native board with the hand tool | 2026-10-30 09:58:48 | 9.85 | Product and node typechecks 0; build 0; 42 existing tests and desktop and emulated-touch browser observations pass; source sync 2. |
| `98627d84` Record native eraser failures | 2026-10-30 10:01:44 | 9.90 | Documentation only; product and node typechecks and build at `3891f880` exit 0. |
| `8ff0622d` Delete board elements as one operation | 2026-10-30 10:03:50 | 9.94 | Product and node typechecks 0; build 0; 35 existing tests and a two-document portable observation pass; source sync 2. |
| `b6202a94` Resolve portable eraser targets | 2026-10-30 10:09:28 | 10.03 | Product and node typechecks 0; build 0; 35 existing tests and a two-document portable observation pass; source sync 2. |
| `b113f718` Sample visible eraser strokes | 2026-10-30 10:12:19 | 10.08 | Product and node typechecks 0; build 0; 33 existing tests and a portable segment observation pass; source sync 2. |
| `da62e7f9` Collect eraser stroke hits | 2026-10-30 10:15:53 | 10.14 | Product and node typechecks 0; build 0; 33 existing tests and a local hit observation pass; source sync 2. |
| `199cee5a` Prepare native board erasure writes | 2026-10-30 10:17:26 | 10.17 | Product and node typechecks 0; build 0; 35 existing tests and a prepared-write observation pass; source sync 2. |
| `6f7f418f` Erase native board elements | 2026-10-30 10:32:11 | 10.42 | Product and node typechecks 0; build 0; 42 existing tests and six disposable browser observations pass; source sync 2. |
| `b2989615` Record native sticky-note insertion failures | 2026-10-30 10:34:44 | 10.46 | Documentation only; product and node typechecks and build at `6f7f418f` exit 0. |
| `62be9547` Make sticky-note construction React-free | 2026-10-30 10:38:28 | 10.52 | Product and node typechecks 0; build 0; 39 existing tests, constructor and bundle observations 0; source sync 2. |
| `2023d6bb` Insert portable sticky notes | 2026-10-30 10:41:19 | 10.57 | Product and node typechecks 0; build 0; 41 existing tests and two-document observation 0; source sync 2. |
| `aaec151b` Prepare native sticky-note writes | 2026-10-30 10:43:07 | 10.60 | Product and node typechecks 0; build 0; 44 existing tests and prepared-write observation 0; source sync 2. |
| `bbe27c4f` Separate sticky palette and canvas viewport helpers | 2026-10-30 10:49:11 | 10.70 | Product and node typechecks 0; build 0; 55 tests pass, 6 stale fixture failures; palette bundle and portable observations 0; source sync 2. |
| `e2ebe36b` Admit native sticky-note actions | 2026-10-30 10:56:09 | 10.82 | Product and node typechecks 0; build 0; 18 canvas tests and ordered-write observation 0; source sync 2. |
| `56e9e4fe` Show native sticky-note palette | 2026-10-30 11:03:55 | 10.95 | Product and node typechecks 0; build 0; browser observations 0; 12 root tests pass, 1 stale Mount fixture fails; source sync 2. |
| `5489077c` Record native tool-toggle failures | 2026-10-30 11:06:37 | 11.00 | Documentation only; product and node typechecks and build at `56e9e4fe` exit 0. |
| `50de3e9e` Restore native tool toggles | 2026-10-30 11:10:20 | 11.06 | Product and node typechecks 0; build 0; 18 existing tests and model and browser observations 0; source sync 2. |
| `32c40110` Record same-origin board-link failures | 2026-10-30 11:11:42 | 11.08 | Documentation only; product and node typechecks and build at `50de3e9e` exit 0. |
| `434e51ac` Separate document-route classification | 2026-10-30 11:15:40 | 11.15 | Product and node typechecks 0; build 0; 17 existing navigation tests and route observation 0; source sync 2. |
| `95ca0153` Navigate local board app links | 2026-10-30 11:19:35 | 11.22 | Product and node typechecks 0; build 0; 17 existing tests and two browser observations 0; source sync 2. |
| `00d1959b` Record native heading failures | 2026-10-30 11:22:41 | 11.27 | Documentation only; product and node typechecks and build at `95ca0153` exit 0; 25 existing heading tests pass. |
| `b2aabdc3` Separate portable heading planning | 2026-10-30 11:25:10 | 11.31 | Product and node typechecks 0; build 0; source comparison and local observation 0; 20 stale test imports fail; source sync 2. |
| `d9f79219` Record heading stacking failures | 2026-10-30 11:28:24 | 11.36 | Documentation only; product and node typechecks and build at `b2aabdc3` exit 0. |
| `c5ce2202` Split board headings portably | 2026-10-30 11:32:41 | 11.43 | Product and node typechecks 0; build 0; 51 existing tests and a two-document observation pass; source sync 2. |
| `33dd4c2b` Prepare native heading writes | 2026-10-30 11:34:34 | 11.46 | Product and node typechecks 0; build 0; 51 existing tests and a prepared-write observation pass; source sync 2. |
| `02024e9d` Record inapplicable retirement action failures | 2026-10-30 11:35:30 | 11.48 | Documentation only; product and node typechecks and build at `33dd4c2b` exit 0. |
| `161c91b1` Record stale board-action retirement finding | 2026-10-30 11:38:29 | 11.53 | Documentation only; product and node typechecks and build at `33dd4c2b` exit 0; disposable retirement observation 0. |
| `6cfeedd6` Record canvas link control failures | 2026-10-30 11:40:35 | 11.57 | Documentation only; product and node typechecks and build at `33dd4c2b` exit 0. |
| `54be160a` Separate board link activation | 2026-10-30 11:43:23 | 11.62 | Product and node typechecks 0; build 0; 17 root tests and a disposable browser observation pass; source sync 2. |
| `e9fc5fab` Add native canvas link controls | 2026-10-30 11:53:10 | 11.78 | Product and node typechecks 0; build 0; 9 camera tests and English and Ukrainian browser observations pass; full typecheck 2; source sync 2. |
| `73ebcab9` Record board element-link focus failures | 2026-10-30 11:54:30 | 11.80 | Documentation only; product and node typechecks and build at `e9fc5fab` exit 0. |
| `3c6f3469` Calculate board element focus | 2026-10-30 11:58:24 | 11.87 | Product and node typechecks 0; build 0; 26 existing tests and portable focus observation pass; source sync 2. |
| `ce317093` Separate board link guard | 2026-10-30 12:01:15 | 11.92 | Move only; product and node typechecks 0; build 0; 28 guard comparisons pass; source sync 2. |
| `48be552c` Separate native board mode settlement | 2026-10-30 12:02:51 | 11.95 | Move only; product and node typechecks 0; build 0; body comparison and tool-toggle observation pass; source sync 2. |
| `ae3f4645` Record board element-link notice failures | 2026-10-30 12:06:46 | 12.02 | Documentation only; product and node typechecks and build at `48be552c` exit 0. |
| `ab4b603c` Record linked board layout focus failure | 2026-10-30 12:14:24 | 12.15 | Documentation only; product and node typechecks and build for the pending focus work exit 0; a disposable browser observation reproduces the layout race. |
| `b4f466e1` Focus linked board elements | 2026-10-30 12:19:27 | 12.23 | Product and node typechecks 0; build 0; 26 camera tests and English and Ukrainian browser observations pass; full typecheck 2; source sync 2. |
| `c32c6f02` Record clipped board-link failures | 2026-10-30 12:22:00 | 12.27 | Documentation only; product and node typechecks and build at `b4f466e1` exit 0; a disposable browser observation reproduces the missing control. |
| `938d109c` Place links within visible board clips | 2026-10-30 12:28:07 | 12.37 | Product and node typechecks 0; build 0; 9 camera tests and disposable geometry and browser observations pass; full typecheck 2; source sync 2. |
| `c53f393e` Record rotated-frame rendering mismatch | 2026-10-30 12:32:44 | 12.45 | Documentation only; product and node typechecks and build at `938d109c` exit 0; disposable React, native, and SVG comparisons expose the mismatch. |
| `bff70475` Record peer laser-trail failures | 2026-10-30 12:34:59 | 12.49 | Documentation only; product and node typechecks and build at `938d109c` exit 0. |
| `1c102699` Pin React-free laser strokes | 2026-10-30 12:37:09 | 12.53 | Socket Firewall install 0; product and node typechecks 0; build 0. |
| `70ff1b68` Record laser animation cost failure | 2026-10-30 12:43:29 | 12.64 | Documentation only; product and node typechecks and build for the pending laser work exit 0. |
| `4f8117d6` Draw peer laser trails | 2026-10-30 12:52:02 | 12.78 | Product and node typechecks 0; build 0; 18 existing tests and a disposable browser observation pass; full typecheck 2; source sync 2. |
| `13ad1c0b` Record local laser input failures | 2026-10-30 12:53:51 | 12.81 | Documentation only; product and node typechecks and build at `4f8117d6` exit 0. |
| `5f7d2b81` Separate board completion updates | 2026-10-30 12:57:39 | 12.87 | Move only; product and node typechecks 0; build 0; 3 existing permission cases and 13 reducer comparisons pass; source sync 2. |
| `fd5c8284` Separate canvas message forwarding | 2026-10-30 13:02:50 | 12.96 | Refactor only; product and node typechecks 0; build 0; the peer-laser browser observation passes; source sync 2. |

| `5abe7df7` Draw the local laser | 2026-10-30 13:16:04 | 13.18 | Product and node typechecks 0; build 0; 18 existing tests and a disposable browser observation pass; full typecheck 2; source sync 2. |

| `bc123db2` Record scene-file export failures | 2026-10-30 13:16:39 | 13.19 | Documentation only; product and node typechecks and build at `5abe7df7` exit 0. |

| `67a63a83` Record export ordering failure | 2026-10-30 13:17:38 | 13.21 | Documentation only; product and node typechecks and build at `5abe7df7` exit 0. |

| `bfbc1439` Record scene replacement sync failure | 2026-10-30 13:30:19 | 13.42 | Documentation only; product and node typechecks and build at `5abe7df7` exit 0. |

| `d331be43` Export editable board scene files | 2026-10-30 13:30:47 | 13.43 | Product and node typechecks 0; build 0; 32 existing tests and disposable browser and guard observations pass; full typecheck 2; source sync 2. |

| `545aa7fa` Record native board dark-theme failures | 2026-10-30 13:36:34 | 13.53 | Documentation only; product and node typechecks and build at `d331be43` exit 0. |

| `22bf214d` Separate the React theme hook | 2026-10-30 13:40:17 | 13.59 | Move only; product and node typechecks 0; build 0; 8 theme tests and a source comparison pass; source sync 2. |

| `35646370` Follow the board canvas theme | 2026-10-30 13:44:59 | 13.67 | Product and node typechecks 0; build 0; 27 existing tests and native and prior-editor browser observations pass; full typecheck 2; source sync 2. |

| `cd827d1c` Record reaction edge failures | 2026-10-30 13:50:00 | 13.75 | Documentation only; product and node typechecks and build at `35646370` exit 0; a disposable browser observation finds a clipped button. |

| `16d39519` Place reaction controls inside the canvas | 2026-10-30 13:55:15 | 13.84 | Product and node typechecks 0; build 0; 46 existing tests, browser and geometry observations pass; full typecheck 2; source sync 2. |

| `38164368` Record new-board hint failures | 2026-10-30 13:57:20 | 13.87 | Documentation only; product and node typechecks and build at `16d39519` exit 0; an empty-room browser observation finds no hint. |

| `df3ceb7a` Restore the new-board hint | 2026-10-30 14:02:10 | 13.95 | Product and node typechecks 0; build 0; 18 focused tests and browser and message-order observations pass. Full typecheck 2; one combined suite run has four fixture failures; source sync 2. |

| `e53ae7a5` Record board transform failures | 2026-10-30 14:05:40 | 14.01 | Documentation only; product and node typechecks and build at `df3ceb7a` exit 0. |

| `c7759423` Record production board chunk boundary failure | 2026-10-30 14:08:10 | 14.05 | Documentation only; product and node typechecks and build at `df3ceb7a` exit 0; the production manifest reaches React and ReactDOM from the canvas. |

| `0cd74c0f` Separate native board shared chunks | 2026-10-30 14:22:20 | 14.29 | Product and node typechecks 0; build 0; 29 focused tests and three disposable browser observations pass; full typecheck 2; source sync 2. |

| `1adc071a` Record native board warm-up gap | 2026-10-30 14:25:10 | 14.34 | Documentation only; product and node typechecks and build at `0cd74c0f` exit 0; the production manifest observation finds no native canvas in the warm-up set. |

| `17d39a96` Move native board toolbar view | 2026-10-30 14:31:20 | 14.44 | Move only; product and node typechecks 0; build 0; six root acceptance tests and a disposable browser observation pass; source sync 2. |

| `ec35c31f` Record native board help failures | 2026-10-30 14:32:28 | 14.46 | Documentation only; product and node typechecks, build, and six root acceptance tests at `17d39a96` exit 0. |

| `ac09df87` Add native board help | 2026-10-30 14:47:18 | 14.71 | Product and node typechecks 0; build 0; six root runtime tests and the disposable browser observation pass; full typecheck 2; scene fixture run 1; source sync 2. |

| `962c847d` Record board stage blockers | 2026-10-30 14:48:58 | 14.74 | Documentation only; product and node typechecks, build, six runtime cases, and browser observation at `ac09df87` exit 0; full typecheck 2; source sync 2. |

| `60b5f563` Record operator answers | 2026-10-30 14:54:03 | 14.74 | Coordinator documentation; the operator resolves the stage-end decisions. |

| `8c456422` Record board stage-end failures | 2026-10-30 14:57:59 | 14.79 | Documentation only; product and node typechecks 0 and build 0; the new failure cases precede implementation. |
| `a28177ae` Report retired board conflicts | 2026-10-30 15:12 | 14.94 | Product and node typechecks 0; build 0. The combined retirement and root run exited 1 with 35 passes and one 5-second root timeout; that case passed alone (0). Local observations covered a peer deletion, retryable image failures, stale notices and withdrawal before paint (0). Source sync 2: bound paths include `ReactIsland.tsx`, `nativeBoard.ts`, `retirementWork.ts`, `native/canvas.ts`, `native/editor.ts`, and `native/model.ts`; Astra rebinds at stage end. |
| `81f45e25` Rotate frames consistently | 2026-10-30 15:18 | 15.04 | Product and node typechecks 0; build 0; export acceptance 0 (7 cases). A disposable browser showed the frame and title at 45 degrees in canvas, SVG and PNG and withdrew the board on identity change (0). The first observation used one path for screenshot and PNG, so its screenshot replaced its PNG; the rerun saved separate files. The final PNG and screen end in `1793366286227` in the feature evidence folder. Source sync 2; drift includes `boardFrame.ts` and `native/{eraserInput,exportScene,frameClip,frameTitles,interaction,paintCanvas,pngExport}.ts`. |
| `f5a6ba82` Extract portable scene restoration | 2026-10-30 15:25 | 15.16 | Product and node typechecks 0; build 0. The pinned editor's MIT-attributed restore logic is split into portable element, scene, and library modules. A synthetic legacy-line and library observation passed (0); the modules are not wired into the page yet. Sol's independent comparison against real boards remains open. Source sync 2; drift includes `boardRestore/{restoreElement,restoreElements,restoreLibrary}.ts`. |
| `00c7dd1b` Restore existing board scenes | 2026-10-30 15:33 | 15.29 | Product and node typechecks 0; build 0; focused runtime and export suites 0 (13 cases). A disposable browser opened and moved an old element with missing group and index fields while preserving unknown data (0). A separate observation found that undo skips a legacy element with no version; that remains open for the next failure case and fix. Source sync 2; drift includes `boardScene.ts` and `native/editor.ts`. |
| `5cb8a13f` Record legacy version undo case | 2026-10-30 15:34 | 15.31 | Documentation only; the preceding product and node typechecks and build remain 0. BRD-358 records the observed legacy undo failure before the fix. |
| `3bc0d4f7` Undo legacy elements without a version | 2026-10-30 15:36 | 15.34 | Product and node typechecks 0; build 0; history suites 0 (37 cases). Observations for absent and null versions showed undo, redo, and a later peer edit retained on skipped undo (0). Independent acceptance remains open. Source sync 2; drift includes `boardHistory.ts`. |
| `c60d237e` Record SVG background payload case | 2026-10-30 15:37 | 15.36 | Documentation only; the preceding product and node typechecks and build remain 0. BRD-359 records that the SVG payload loses a nonwhite board background before the fix. |
| `fd29c98b` Preserve SVG editable background | 2026-10-30 15:40 | 15.42 | Product and node typechecks 0; build 0; export suite 0 (7 cases). A disposable browser decoded an SVG with the stored nonwhite background and confirmed that its visible background stays white (0). Source sync 2; drift includes `native/canvasCommands.ts`. |
| `737d207b` Validate scene imports before replacement | 2026-10-30 15:46 | 15.52 | Product and node typechecks 0; build 0. Synthetic observations preserved unknown fields and background, accepted an empty scene and a missing legacy ID, and rejected duplicate IDs and an unsupported element (0). All 57 bundled library items passed the local scene parser observation (0). The parser is not wired to the route; Sol's independent corpus comparison remains open. Source sync 2; drift includes `boardSceneImport.ts`. |
| `f8aff565` Group board background in history | 2026-10-30 15:51 | 15.60 | Product and node typechecks 0; build 0; history suites 0 (37 cases). A local observation grouped a background change with an element edit and kept a later peer background on undo (0). Scene replacement wiring and independent acceptance remain open. Source sync 2; drift includes `boardHistory.ts` and `native/editor.ts`. |
| Accept empty scenes with tombstones | 2026-10-30 15:54 | 15.66 | Product and node typechecks 0; build 0. A local observation changed from rejection to acceptance for a scene containing only a deletion tombstone (0). Independent acceptance remains open. |

## Package pins

The registry returned the initial publication times on 2026-10-29 and the
remaining times on 2026-10-30. All are older than the eight-day cutoff.
Socket Firewall accepted the installs.

| Package | Exact version | Published (UTC) |
|---|---|---|
| `@excalidraw/element` | `0.18.0-7f66e1f` | 2025-11-13 19:49:01 |
| `@excalidraw/common` | `0.18.0-7f66e1f` | 2025-11-13 19:48:55 |
| `@excalidraw/math` | `0.18.0-7f66e1f` | 2025-11-13 19:48:57 |
| `@excalidraw/laser-pointer` | `1.3.1` | 2024-01-11 15:45:18 |
| `pele` | `1.7.0` | 2026-10-19 18:21:25 |
| `roughjs` | `4.6.4` | 2023-09-27 01:06:43 |
| `@expo-google-fonts/noto-sans` | `0.4.2` | 2025-09-12 16:41:40 |
| `@expo-google-fonts/noto-sans-arabic` | `0.4.3` | 2025-09-18 15:27:17 |
| `@expo-google-fonts/noto-emoji` | `0.4.8` | 2026-10-06 11:44:08 |
| `hb-subset-wasm` | `0.4.0` | 2026-04-07 00:11:21 |

The Excalidraw packages have no React peer or runtime dependency in their
package metadata. This is not proof of canvas fidelity or browser behavior.
The large Excalidraw utilities entry is not installed for the board. npm
warns that it does not recognize the configured `min-release-age`, so the
publication times were checked against the cutoff directly.

The Noto and subsetter publication times were checked on 2026-10-30. Each
font package includes its OFL 1.1 license. The selected Noto Emoji regular
face has no color-font tables. These pins do not yet add export behavior.

## Baseline and evidence

Before native board code, the dependency-pin build produced main chunk
`assets/index-Bsu-EPw9.js`: 519,929 bytes, or 162,003 bytes with Python
`gzip.compress(..., compresslevel=9, mtime=0)`. This is one build after the
pins and type adjustments, not a runtime transfer measurement. The command
was `npm run build`; the entry path came from `web/dist/assets/manifest.json`.

The existing heading and reaction suites ran once with one Vitest worker:
53 tests passed in 836 ms reported duration, including 213 ms import time.
The command was `gtimeout --kill-after=5s 90s ./node_modules/.bin/vitest run
web/src/diagrams/boardHeading.test.ts web/src/diagrams/reactionsModel.test.ts
--maxWorkers=1 --no-file-parallelism`. The machine was shared with release
gates. These figures are not a speed comparison. Compare equivalent checks at
the checkpoint.
The final report must also account for independent defects, operator-found
defects, portable logic, and feature coverage as specified in the failure
contract. The React board stays in service until the native board passes the
local coverage requirement.


## Current progress and next work

The existing React board now uses the extracted `boardRoom.ts` lifecycle.
The existing selection-action rule is now in the portable `boardSelection.ts`.
The temporary private path `/s/:space/p/:id/native-board` opens a native
canvas. It supports View and Edit modes, selection, three shape tools, and
undo and redo. It loads metadata through the root and uses the existing room
and persistence lifecycle. It stops and clears on route or identity withdrawal.
The ordinary page path still opens the React board. The temporary route carries
the required removal label.

`boardScene.ts` prepares the canvas scene without DOM or Foldkit imports.
`boardBinding.ts` binds or unbinds an arrow endpoint on a copied scene.
`boardShapes.ts` constructs rectangles, diamonds, and ellipses from drag points.
`boardMove.ts` moves an ungrouped, unframed shape and updates bound arrows.
`boardTextMetrics.ts` scopes measurements and clears the used glyph caches.
The canvas uses these modules for shape creation and movement. The Foldkit
model owns the active tool, selection, gesture, and history status.
`boardHistory.ts` tracks local gestures on the existing element Y.Map.
It returns applied and skipped element IDs and keeps related elements in the
same gesture together when one conflicts. It uses a local-origin Y.Map
observer and a gesture stack, not Yjs UndoManager. Undo and redo show a
localized notice when they skip a peer-edited element. Sol reports 80
independent portable tests passing in `e40ca436`; those do not accept the
native canvas. The local handoff starts the offline engine and checks the
server role before further editing. A preview waiting over 30 seconds for an
earlier handoff offers Retry. Independent acceptance for that wait remains open.
Other scene, selection, binding, and tool
operations are not built. Preview fidelity, offline recovery, pan and zoom,
sharing, export, accessibility, and device support are not accepted. The
native preview must not replace the React board until the failure contract has
independent coverage.

`offline/localPages.ts`, `offline/dirtyDocs.ts`, and `offline/syncEngine.ts`
do not import React. React consumers use `offline/react.ts` and
`offline/reactSync.ts`. A one-run esbuild
production browser bundle of `boardRoom.ts` reports no React or ReactDOM bytes.
A production esbuild browser bundle of the native canvas also reports no
React or ReactDOM bytes. A later one-run esbuild browser bundle of
`fk/offline/lifetime.ts` also reports no React or ReactDOM inputs.
These probes used `write: false`; they do not prove
the final Vite chunk graph.

Astra rebound the extracted room in `7c61ac4f`, the offline hook split in
`a1136572`, the selection extraction in `9faaf2c1`, and the Rough.js pin in
`094dc5dd`. Source sync exits 2 against `fb0d9693` for:

- `web/src/app/fk/offline/resource.ts`;
- `web/src/app/fk/root/boardCanvasMount.ts`, `boardExportView.ts`, `boardPermission.ts`, `bridge.ts`, `islandRoute.tsx`,
  `model.ts`, `nativeBoard.ts`, `routes.ts`, `update.ts`, and `view.tsx`;
- `web/src/app/fk/shell/route.ts` and `web/src/app/header/ConnectivityIndicator.tsx`;
- `web/src/app/i18n/native-board/en.json`, `uk.json`, and `web/src/app/i18n/register.ts`;
- `web/src/app/offline/OfflineRuntime.tsx`, `connectivity.ts`, `events.ts`,
  `reactConnectivity.ts`, `reactSync.ts`, and `syncEngine.ts`;
- `web/src/app/routes/PageContent.tsx` and `fetchPage.ts`;
- `web/src/diagrams/BoardCanvas.tsx`, `BoardEditor.tsx`, `boardBinding.ts`,
  `boardCamera.ts`, `boardCollab.ts`, `boardExportPayload.ts`, `boardFontSelection.ts`, `boardFrame.ts`, `boardFreeDraw.ts`, `boardHistory.ts`, `boardImage.ts`,
  `boardInsert.ts`, `boardLinear.ts`, `boardMove.ts`, `boardPalette.ts`, `boardPresence.ts`, `boardScene.ts`, `boardShapes.ts`,
  `boardText.ts`, `boardTextMetrics.ts`, `native/abortable.ts`, `native/boardCompression.ts`, `native/cameraInput.ts`, `native/canvas.ts`, `native/editor.ts`,
  `native/exportControl.ts`, `native/exportImages.ts`, `native/exportJob.ts`, `native/exportLabel.ts`,
  `native/exportScene.ts`, `native/fontGate.ts`, `native/frameClip.ts`, `native/frameTitles.ts`,
  `native/fonts.ts`, `native/fonts/manifest.json`, `native/imageCache.ts`, `native/imageInput.ts`, `native/interaction.ts`, `native/model.ts`,
  `native/pngExport.ts`, `native/port.ts`, `native/presenceDraw.ts`, `native/presenceInput.ts`, `native/svgContext.ts`,
  `native/svgEmbeddable.ts`, `native/svgExport.ts`, `native/svgImage.ts`, `native/svgShapes.ts`,
  `native/svgText.ts`, `useBoardLoadState.ts`, and `useBoardPointerPublisher.ts`;
- the 231 font files under `web/src/diagrams/native/fonts/assets/`; their
  exact paths are in `web/src/diagrams/native/fonts/manifest.json`;
- `web/src/diagrams/board.acceptance.steps.ts`,
  `web/src/diagrams/native/batch3.acceptance.steps.ts`, and
  `web/src/app/fk/root/board.acceptance.steps.ts` are test support, but the sync
  script reports them as source drift;
- `web/src/editor/EditorChromeControls.tsx` and `index.tsx`.

The model needs a source review and rebind. Exit 2 is not a model-check
failure or proof that retirement passes the new code.

The approved move-only splits moved board load state and editor chrome into
separate modules. The connectivity extraction from stash
`b15a1b5cc921e0639f88664faf11ead5c6317058` is applied after those splits;
the stash is retained as a backup. A one-run esbuild browser bundle reports no
React or ReactDOM inputs in `fetchPage.ts`. This is not a Vite chunk check.

The existing `BoardCanvas.test.tsx` and `BoardCanvas.remoteSync.test.tsx`
suites exit 1 because their render setup lacks `SessionProjectionProvider`.
The first failure in each suite is `Session projection is unavailable`; the
unmodified component already called that projection before this split. The
combined run reports 32 failures and two passes. A temporary diagnostic mock of
`useOptionalSessionUser` made all 34 pass; it did not modify either test file.
Production supplies the projection in `ReactIsland`. Sol retargeted both
fixtures in `862d8c25`. The retargeted suites pass all 34 tests.

## Arrow binding compatibility finding

The installed Excalidraw 0.18 editor uses `focus` and `gap` for straight-arrow
bindings. The initial helper snapshot `0.18.0-17d8904` expects `fixedPoint`
and `mode`, and substitutes a near-center point when none is present. A local
call to `updateBoundPoint` with an old binding and the same arrow with an
explicit non-center fixed point produced different endpoints. The probe does
not prove a mapping between the formats.

Snapshot `0.18.0-7f66e1f` declares the legacy binding fields and bundles
without React in an in-memory production esbuild probe. Socket Firewall
accepted the revised exact pins. `Scene` validation accesses `window`; a Node
probe of `Scene` with validation skipped bound and unbound one straight arrow.
A Node probe of a bound arrow with a text label failed in `updateBoundElements`
because the default text metrics provider creates a DOM canvas. The documented
`setCustomTextMetricsProvider` allowed the same probe to run with dummy metrics.
That setter is shared by the module, so its lifetime and glyph caches need a
session-safe design. Dummy metrics do not prove text or export fidelity. Check
the corpus against the old editor and server operations before claiming parity.
The newer fractional-indexing and `tinycolor2` dependencies were no longer
needed and were removed.

The pinned packages also have a circular module dependency. In a Node ESM
probe, importing `@excalidraw/common` first fails while reading the SVG MIME
type; importing `@excalidraw/element` first succeeds. The native canvas
imports the element package first. A production browser check is still needed
for the final bundle graph.

## Undo and whole-element values

The board's `elements` Y.Map stores one flat JSON value per element. A
local Node probe created two Y.Docs. The local user changed `x` from 0 to
10; a peer then changed the same value's text from `A` to `AB`. With
`Y.UndoManager` tracking the local origin, undo left `{ x: 10, text: 'AB' }`.
With `ignoreRemoteMapChanges: true`, undo restored `{ x: 0, text: 'A' }`.
Neither result met the earlier field-level rule. In a separate local probe,
Yjs UndoManager skipped a fully conflicted latest step and undid the preceding
step in the same call. BRD-251 requires one gesture per action. The new
element-level history uses its own gesture stack.

The flat snapshots can also omit the text operation's intent. Start with `X`.
The local user inserts `A` before it. A peer inserts another `A` either before
or after that first `A`, then replaces the second `A` with `B`. Both histories
produce the snapshots `X`, `AX`, `AAX`, `ABX`. If the peer replaced the
local `A`, retaining the peer's edits gives `ABX` after local undo. If the
peer replaced its own `A`, removing the local `A` gives `BX`. The earlier
character-level requirement needed that distinction. A consumer of only these
flat snapshots cannot infer which edit occurred.

On 2026-10-30 the operator chose field-level local-origin Yjs undo. A later
remote change to the same field survives undo; no character-level merge is
required. This supersedes the character-provenance requirement.

A later two-document probe exposed a field-level ambiguity. The local user
changed `x` from 0 to 10. A peer changed it from 10 to 20 and back to 10.
The two peer writes arrived in one Yjs update. The draft field-history adapter
saw `x` unchanged and undo wrote 0, overwriting the peer's final value.
Yjs had garbage-collected the intermediate flat element value. Two peer edits
to another field can produce the same final element and version instead, yet
in that case the local `x` must be undone. A second probe fixed the client IDs
and final element metadata. Yjs encoded both histories as the same 61-byte
update. A projection of the surviving data cannot distinguish the cases.

The draft adapter is preserved in stash
`ca2ae311a38537cf6c5e47fa16387f1aa67302dd`; it is not connected or committed.
The field-level rule required a shared representation or a narrower policy.
ADR 0024 keeps the existing board data format without migration. On
2026-10-30 the operator chose element-level undo and redo: skip an element
changed since by another writer and tell the user. The field-history adapter
and its stash are superseded. The operator
also approved move-only splits of `BoardCanvas.tsx` and `editor/index.tsx` to
apply the saved connectivity extraction. Bend proof is deferred for this stage;
board logic remains portable. Astra will rebind TLA at the end of the stage.

## Canvas helper probe

A disposable headless Chrome page drew one newly constructed rectangle with
the pinned element package's `renderElement` and `roughjs` 4.6.4. The probe
counted 8,502 opaque pixels and exited 0. It used an in-memory bundle and
closed the browser. This is only a helper smoke probe; it did not open Sotai,
load persisted boards, check fidelity, or test private-session withdrawal.

## Disposable browser observation

A headless Chrome run loaded the built application with an in-memory Yjs
room, intercepted HTTP and WebSocket responses, and a new browser profile.
The fixture contained one red rectangle and no live data. The preview drew
the rectangle, opened one room, and closed it when a session refresh changed
the fixture user to a guest. The canvas was absent or hidden afterward. The
final run reported no page errors. The first run exposed an incomplete stars
fixture; the final fixture returned the expected spaces and pages arrays.

Command, from this worktree: `gtimeout --kill-after=5s 55s node
--input-type=module < ~/vaults/fleet-memory/features/effect-folio-native-board-probe-2026-10-30.mjs`.
A second preview probe at 01:57:24 overwrote the earlier screenshot at
`~/vaults/fleet-memory/features/effect-folio-native-board-preview-2026-10-30.png`.
The earlier image is not available. The path now holds the second probe image.
That probe also observed one room close and a hidden or absent canvas after
identity withdrawal, with no page errors.
This observation is not the independent acceptance gate and covers only one
shape and one identity-withdrawal path. The existing suite ran as
`gtimeout --kill-after=5s 180s ./node_modules/.bin/vitest run
web/src/app/fk/root/routes.scene.test.ts
web/src/app/fk/root/navigation.scene.test.ts
web/src/app/fk/root/shell-retirement.acceptance.runtime.test.tsx
web/src/app/routes/PageContent.fetchPage.test.ts
web/src/diagrams/boardCollab.test.tsx web/src/i18n/keys.test.ts
--maxWorkers=1 --no-file-parallelism`: exit 0, six files, 78 tests.

An edit observation used a separate in-memory server, a bound arrow with text,
and a new browser profile. It moved a shape and its arrow, drew a rectangle,
applied a peer edit, observed the skipped-undo notice, and withdrew the board
after an identity change. One socket opened and closed; no page errors were
reported. The first run stopped because the probe found two Undo buttons; the
second selected the board toolbar and exited 0. The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-edit-2026-10-30.png`.
The command was `gtimeout --kill-after=5s 75s node --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-edit-probe-2026-10-30.mjs`.
This observation is not the independent acceptance gate.

## Local handoff observation

A disposable browser seeded one local board in a new IndexedDB profile. It
created a shape before the mocked page-create response. No room opened before
that response. When the response arrived, edit controls closed during the role
check. The mocked role was viewer. The room then received the local shape.
The mock accepts updates regardless of role; this does not prove server-side
authorization or acknowledgement. The first run found that the native route
did not start the offline engine. After the fix, a mock handshake omitted the
server's state request; the corrected observation exited 0 with no page errors.
The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-handoff-2026-10-30.png`.
The command was `gtimeout --kill-after=5s 110s node --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-handoff-probe-2026-10-30.mjs`.
It does not cover mounting in the middle of the handoff.
The final build repeats that observation with a separate screenshot at
`~/vaults/fleet-memory/features/effect-folio-native-board-handoff-final-2026-10-30.png`.

The server-board edit observation also exited 0 after the handoff changes.
Its first repeat missed the shape because the probe used canvas coordinates
from before the toolbar changed its size. The corrected probe waited for the
toolbar and resize. Its screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-edit-after-handoff-2026-10-30.png`.
The diagnostic screenshot from the missed click is also retained.

## Offline engine observation

The React hooks subscribe to the same sync status and pending-page stores.
The engine no longer imports the hooks. The existing sync-engine, flush,
retirement, and offline-create suites passed 19 tests with one worker.
The command was `gtimeout --kill-after=5s 150s ./node_modules/.bin/vitest run
web/src/app/offline/syncEngine.test.ts web/src/app/offline/syncEngine.flush.test.ts
web/src/app/offline/syncEngine.retirement.acceptance.test.ts
web/src/app/offline/createPage.test.ts --maxWorkers=1 --no-file-parallelism`.

The local handoff observation ran again with a new browser profile and
in-memory server. It exited 0. Its command was `gtimeout --kill-after=5s
110s node --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-handoff-board6-2026-10-30.mjs`.
The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-handoff-board6-2026-10-30.png`.

## Embedded export payload observation

The portable export snapshot keeps live elements and referenced image files.
It fails when a live image lacks its file. The encoder writes Excalidraw's
compressed UTF-8 scene wrapper; the browser adapter uses `CompressionStream`.
Neither module is connected to a download yet.

A Node observation decoded a Unicode scene, bound arrow, and image data with
the server's existing decoder. A separate headless Chrome observation used
the browser compressor and the same decoder. It also observed that an already
aborted signal stops compression. Both exited 0. These observations do not
prove the prior editor can open an SVG or that export rendering is faithful.
Commands, from this worktree:

```sh
gtimeout --kill-after=5s 30s node --import tsx --input-type=module < ~/vaults/fleet-memory/features/effect-folio-board-payload-probe-2026-10-30.mjs
gtimeout --kill-after=5s 60s node --import tsx --input-type=module < ~/vaults/fleet-memory/features/effect-folio-board-payload-browser-probe-2026-10-30.mjs
```

## Board font preparation

The native font loader selects the font subsets used by board text and loads
them from Sotai. It can inline the loaded fonts in an SVG. The font assets and
licenses come from Excalidraw 0.18.1 and the font authors. The loader is not
yet connected to the canvas or downloads. The 231 copied font files match the
installed source files by SHA-256.
The first commit attempt was stopped by the token-limit hook because the
generated manifest lacked its `linguist-generated` attribute. The manifest
and vendored assets are now marked in `.gitattributes`.

A local Vite build of the loader emitted the fonts as separate assets. Its
module graph contained no React. A disposable headless Chrome page loaded a
Latin, Ukrainian, and Chinese sample through intercepted local asset routes.
It requested three font files, loaded the three faces, and produced three
inline font declarations. A pre-aborted load raised `AbortError`. This is a
loader observation, not export-fidelity or independent browser acceptance.

## Native canvas font observation

The preview loads scene fonts before drawing or editing, and cancels a pending
load when the board closes. A 30-second limit fails the preview if a font or
its code cannot load. Export can inline the same loaded font bytes on demand.

The 44 existing native canvas, text metrics, root board, and localization
tests passed with one worker. The command was `gtimeout --kill-after=5s 120s
./node_modules/.bin/vitest run web/src/diagrams/native/canvas.acceptance.runtime.test.ts
web/src/diagrams/boardTextMetrics.acceptance.test.ts
web/src/app/fk/root/board.acceptance.runtime.test.tsx
web/src/app/fk/root/board.acceptance.scene.test.ts
web/src/app/fk/root/board.acceptance.story.test.ts web/src/i18n/keys.test.ts
--maxWorkers=1 --no-file-parallelism`.

A disposable Chrome session opened a board with a bound arrow label, moved
the shape, created a shape, observed a skipped undo, and withdrew the board
after identity change. Its screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-fonts-2026-10-30.png`.
The command was `gtimeout --kill-after=5s 80s node --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-fonts-observe-2026-10-30.mjs`.
The observation does not establish export fidelity or target-device support.

## SVG renderer observation

The native renderer emits vector shapes, text, images, frame clips, and the
scene metadata markers. It rejects unavailable images and invalid colors. It
is not yet connected to downloads. Its Vite entry graph contains no React or
ReactDOM modules. The 71 related existing Y.Doc, ordering, filename, and
localization tests passed with one worker; they do not cover the renderer.

Three disposable Chrome comparisons drew the same sample scenes with the
prior and native renderers. They covered shapes, a rotated rectangle, a
frame, bound labels, multiline and right-to-left text, and cropped and flipped
images. The dimensions and path counts matched in the samples. A frame child
was clipped in the native SVG but extended outside the frame in the prior
SVG. The prior renderer writes its clip attribute in the SVG namespace; the
observed browser did not apply that clip. The contract requires clipping.
The comparisons used placeholder scene metadata and omitted inline fonts; they
do not establish editable round trips or corpus fidelity.

Screenshots and SVGs are in `~/vaults/fleet-memory/features/` with the
`effect-folio-board-svg-`, `effect-folio-board-svg-image-`, and
`effect-folio-board-svg-label-` prefixes. Run the corresponding scripts
`effect-folio-board-svg-observe-2026-10-30.mjs`,
`effect-folio-board-svg-image-observe-2026-10-30.mjs`, and
`effect-folio-board-svg-label-observe-2026-10-30.mjs` with
`gtimeout --kill-after=5s 120s node --input-type=module < <script>`. They use
new output paths on each run and keep the previous artifacts.

## Font cancellation observation

The font loader now races the dynamic import, asset read, and font decode
against cancellation. A local observation of a promise that never settles
returned `AbortError` after cancellation; a completed promise returned its
value, and a late rejection did not escape. The command was
`gtimeout --kill-after=5s 30s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-abortable-observe-2026-10-30.mjs`.

The existing native canvas, text metrics, and root runtime tests passed 21
tests with one worker. The disposable board edit observation passed with one
socket opened and closed, and no page errors. Its screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-font-abort-2026-10-30.png`.
Two earlier attempts timed out while moving the fixture shape. One used two
animation frames after the toolbar appeared; the passing attempt also waited
for a diagnostic screenshot. The cause of that nondeterminism is not proven.
These observations do not replace independent cancellation acceptance.

## PNG renderer observation

The native renderer draws a white-background PNG at 2x with decoded images,
bound labels, and frame clipping. Image loads and PNG encoding stop waiting on
cancellation or timeout. The renderer is not yet connected to downloads. Its
Vite entry graph contains no React or ReactDOM modules. The 71 related existing
tests passed with one worker; they do not cover the PNG renderer.

The prior `BoardCanvas` passes `exportScale: 2` to `exportToBlob`, but the
installed Excalidraw 0.18.1 wrapper uses scale 1 when no `getDimensions`
callback or maximum size is supplied. A local sample produced 450 by 260
pixels through that call and 900 by 520 through the native renderer. With an
explicit 2x dimensions callback, the prior renderer also produced 900 by 520.
The two sample images showed the same shapes, bound label, cropped and flipped
image, and frame clip. This is not a corpus or target-device fidelity check.

The comparison script is
`~/vaults/fleet-memory/features/effect-folio-board-png-observe-2026-10-30.mjs`.
Run it from this worktree
with `gtimeout --kill-after=5s 120s node --input-type=module < <script>`. It
writes a screenshot to a new path on each run.

## Download observation

The native preview now downloads SVG and PNG from a snapshot of the board.
SVG embeds the scene and selected font subsets. PNG uses the 2x renderer.
Export runs on demand and is canceled on route or session withdrawal. The
ordinary page still uses the React board.

The full typecheck and build exited 0. Eight existing suites passed 88 tests
with one worker: the native canvas and root board acceptance suites, text
metrics, filenames, Y.Doc, and localization. These suites do not cover the
new export controls.

A disposable Chrome board produced `board.svg` and `board.png`. The server
decoder read three elements from the SVG, the installed prior editor opened
the same SVG as three editable elements, and the PNG was 710 by 240 pixels
with a valid PNG signature. The SVG contained embedded font declarations.
One socket opened and closed on identity withdrawal. The sample artifacts are
`~/vaults/fleet-memory/features/effect-folio-native-board-download-1793323406612.svg`,
`~/vaults/fleet-memory/features/effect-folio-native-board-export-1793323406612.png`,
and `~/vaults/fleet-memory/features/effect-folio-native-board-download-1793323406612.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-download-observe-2026-10-30.mjs`
for the download and `gtimeout --kill-after=5s 120s node --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-download-editor-observe-2026-10-30.mjs`
for the prior-editor read. The fixture uses intercepted network traffic and
synthetic data. It is not the independent export-fidelity acceptance.

A second disposable run held the PNG module request until after identity
withdrawal, then released it. It observed no download and one closed socket.
The guest public-site probe returned the fixture's expected 404. The first
version of the fixture returned an invalid success response and caused a
public-site render error; that was corrected before the second run. Its
screenshot is `~/vaults/fleet-memory/features/effect-folio-native-board-download-1793323522863.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-download-retire-observe-2026-10-30.mjs`.
This checks one delayed module, not every export cancellation point.

## Frame clipping observation

The native preview clips a child at its frame and ignores pointer hits on the
clipped portion. It also clips a bound label with its container. PNG export
uses the same frame clip. Frame editing remains open.

A disposable board put a red rectangle across the edge of a frame. Before the
change, the sampled pixel outside the frame was red; after the change it was
white. Dragging outside the frame did not select the child, while dragging its
visible part reached the preview's unsupported-move notice. The screenshots
are `~/vaults/fleet-memory/features/effect-folio-native-board-download-1793323663324.png`
and `~/vaults/fleet-memory/features/effect-folio-native-board-download-1793323773507.png`.
Run `gtimeout --kill-after=5s 90s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-frame-hit-observe-2026-10-30.mjs`.
The existing canvas, root, binding, and text-metrics suites passed 43 tests.
The PNG comparison still produced 900 by 520 pixels for both samples. These
observations do not establish all frame geometry or device behavior.

## Frame title observation

The preview loads the required Assistant font subset on demand and draws
frame names above the frame. A title can be hit as part of the frame; moving
or renaming a frame is not yet supported. A disposable browser showed the
title and reached the unsupported-move notice by dragging it. Its screenshot
is `~/vaults/fleet-memory/features/effect-folio-native-board-download-1793324028115.png`.
Run `gtimeout --kill-after=5s 90s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-frame-title-observe-2026-10-30.mjs`.
The first title probe expected the wrong notice and timed out. A later probe
used the resized canvas height rather than the original fitted viewport;
using the original viewport for its coordinates made the observation pass.
The 21 existing canvas, root, and text-metrics tests passed with one worker;
they do not cover frame-title display.

## Renderer declaration dependency

The pinned `@excalidraw/element` runtime has no React dependency, but its
`renderElement.d.ts` imports its canvas state and renderer configuration
from `@excalidraw/excalidraw`. Some native modules also import those types
directly. With that package absent, an isolated `tsrs` probe with
`skipLibCheck` and `preserveSymlinks` accepted the number `42` for both
renderer arguments. With the package present, the compiler rejected both.
Removing the React package without resolving this would silently weaken the
renderer boundary. BRD-274 records the failure. The package remains installed
while the other board features are built. This probe does not establish which
upstream type packaging fix is available.

## SVG frame-label observation

A bound text element may have no frame ID while its container belongs to a
frame. The SVG renderer now finds that frame through the container. A local
SVG observation reported no clip on the label before the change and a clip
after it. The screenshots are
`~/vaults/fleet-memory/features/effect-folio-board-svg-frame-label-comparison-2026-10-30-1793324260045.png`
and `~/vaults/fleet-memory/features/effect-folio-board-svg-frame-label-comparison-2026-10-30-1793324286698.png`.
Run `gtimeout --kill-after=5s 120s node --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-svg-frame-label-observe-2026-10-30.mjs`.
The first fixture attempt looked for the original ID after the prior editor
regenerated IDs and failed before rendering; the corrected fixture used the
returned IDs. The related Y.Doc, text-metrics and filename suites passed 51
tests. They do not cover SVG rendering.

## Image construction observation

The portable image constructor validates image metadata, creates an element
with the supplied file ID and aspect ratio, and appends it in scene order.
The browser must still decode and hash the file, and commit the element and
file together under the current session. Image insertion is not yet wired.

A local browser observation constructed an image beside an existing shape,
kept the input scene unchanged, and rejected a malformed data URL. The related
shape and Y.Doc suites passed 48 tests. Run `gtimeout --kill-after=5s 90s
node --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-image-model-observe-2026-10-30.mjs`.
This does not prove image decoding, collaboration, or retirement behavior.

## Image transaction observation

The editor can commit a prepared image element and immutable file in one
local-origin Yjs transaction. It rejects the operation in View mode or after
the editor closes. Undo and redo change the element without deleting the
shared file. The browser input and the root permission fence are not wired.

A local two-document observation saw one transaction, the same image and
file on a peer, undo and redo, and no change from View or inactive calls.
Run `gtimeout --kill-after=5s 100s node --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-image-write-observe-2026-10-30.mjs`.
The native canvas, history, and Y.Doc suites passed 63 tests. The fixture
does not decode a real image or establish independent acceptance.

## Image state observation

The board model tracks one image import by token. A View request waits for
the import result, and an old token cannot finish the current import. A
permission downgrade still closes editing. No browser input is attached yet.
The native canvas and root board suites passed 36 existing tests with one
worker. A local state observation exercised the queued View request and a
stale completion. Run `gtimeout --kill-after=5s 30s node --import tsx
--input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-image-state-observe-2026-10-30.mjs`.
This is not independent image acceptance.

## Image input observation

The image input adapter reads one pasted or dropped file, computes its SHA-1
ID, decodes its dimensions, and stages it for a session-checked commit. It
clears the staged image on cancellation or retirement. At that checkpoint it
rejected more than one file and files above 4 MiB. The adapter was not wired
to the preview at that checkpoint.

A disposable Chrome observation pasted a generated 4 by 2 PNG. Its file ID
matched a separate browser SHA-1 calculation. A canceled second read and a
retired third read produced no ready result. Run `gtimeout --kill-after=5s
100s node --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-image-input-observe-2026-10-30.mjs`.
The existing shape, Y.Doc, and canvas suites passed 56 tests; they do not
cover the new adapter.

## Image paste observation

The native preview accepts a single image pasted onto or dropped on its
canvas. It stages the decoded file, then uses the root board port to check
the current generation, permission, and token before committing the file and
element together. It shows progress and a failure message. A View request
waits until the accepted import settles. Multiple files are rejected with an
explanation. BRD-275, BRD-276, and image editing remain open.

A disposable Chrome board pasted an 80 by 40 PNG, saw the image and its file
on a Yjs peer, and undid and redid the insertion. Its file ID matched the
SHA-1 of the bytes. A second observation held the digest until after identity
retirement and saw no image or file written; the socket closed. A third held
the digest while View was requested and saw the image saved before View. A
fourth saw both size and multiple-file messages without a scene change. The
PNG screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-image-1793325363113.png`.
The retirement, View, and limit screenshots use the corresponding
`effect-folio-native-board-image-retire-`, `effect-folio-native-board-image-view-`,
and `effect-folio-native-board-image-limit-` prefixes in the same folder.
Run the corresponding `*-observe-2026-10-30.mjs` scripts with
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module < <script>`.
The guest public-site mock returns an expected 404. These are synthetic
observations, not independent browser or device acceptance. The canvas, root,
Y.Doc, and localization suites passed 66 existing tests with one worker.

## Image picker observation

The native preview offers an image picker in Edit mode. It uses the same
staging, permission fence, and Yjs transaction as paste and drop. A local
Chrome run opened the browser file chooser, selected an 80 by 40 PNG, saw it
on a Yjs peer, and undid and redid the insertion. Its screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-image-picker-1793325498107.png`.
A second run opened the chooser, retired the identity, and supplied the file
to the old chooser. It saw no image or file written and one closed socket.
Its screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-image-picker-retire-1793325517882.png`.
Run the corresponding `*-observe-2026-10-30.mjs` scripts with
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module < <script>`.
The five existing canvas, root, and localization suites passed 37 tests.
These observations do not establish Safari, iPad, or independent acceptance.

## Large image observation

The input adapter resizes PNG, JPEG, and WebP images to at most 1440 pixels
on the longest side before applying the 4 MiB stored-file limit. It keeps the
SHA-1 ID of the original file, as the prior editor does. Other formats are
kept unchanged and must fit the limit. Multi-file import and full image
fidelity remain open; BRD-275 and BRD-276 are not closed.

A disposable Chrome board first rejected a generated 7,361,511-byte JPEG.
After the change, it saved a 1440 by 1440 JPEG of 386,459 bytes, with the
original file's SHA-1 ID. The before and after screenshots are
`~/vaults/fleet-memory/features/effect-folio-native-board-image-large-before-1793325601850.png`
and `~/vaults/fleet-memory/features/effect-folio-native-board-image-large-after-1793325675736.png`.
A second run held image encoding until identity retirement and saw no file or
element written after release. Its screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-image-resize-retire-1793325699448.png`.
Run the corresponding `*-observe-2026-10-30.mjs` scripts with
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module < <script>`.
The existing canvas, root, Y.Doc, and localization suites passed 51 tests.
These samples do not establish image quality, all formats, or target devices.

## Line and arrow construction observation

The portable constructor creates a line or straight arrow in scene order. An
arrow finds eligible endpoints and uses the existing legacy binding helper,
which updates the target references. It ignores portions clipped by a frame.
The native drawing controls now use this constructor.

A local sample bound an arrow between two rectangles with legacy `focus` and
`gap` fields and reciprocal references. It also created a vertical line,
rejected a zero-length gesture as unchanged, and kept the input scene
unchanged. The binding, binding-history, and shape suites passed 43 existing
tests. Run `gtimeout --kill-after=5s 100s node --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-linear-observe-2026-10-30.mjs`.
The same two-end construction ran in Node without DOM globals. These are
not independent arrow interaction or mixed-writer acceptance.

## Line and arrow interaction observation

The native toolbar selects the line and arrow drawing tools. The canvas
shows the gesture and commits the result as one local Yjs transaction.
In a disposable browser session, a straight arrow between two rectangles
reached a peer with both legacy bindings and reciprocal references. Undo
removed the arrow and its references; redo restored them. Retirement closed
the observed collaboration socket. The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-arrow-1793326001871.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-arrow-observe-2026-10-30.mjs`.
The existing canvas, root, binding, history, and localization suites passed
61 tests. This sample does not establish mixed-writer undo, endpoint editing,
elbow routing, or other line styles. Independent interaction acceptance is
still pending.

## Portable text construction observation

The text constructor uses the pinned element package with a scoped metrics
provider and the shared scene ordering rule. It rejects invalid geometry and
measurement failures without changing the input scene. A Node sample created
multiline Ukrainian, emoji, and Arabic text without DOM globals. Separate
metrics providers produced separate widths; an empty value made no element.
The existing text-metrics, shape, binding, and history suites passed 61 tests.
Run `gtimeout --kill-after=5s 60s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-text-observe-2026-10-30.mjs`.
The constructor is not yet connected to input. IME, bound text, live edits,
font loading, and independent acceptance remain open.

## Viewport restoration observation

The native board reads the existing per-page viewport after the canvas has
dimensions. It restores the viewport only if the saved value is valid and
shows board content. Otherwise it fits the scene. In a disposable browser,
the same rectangle appeared at the saved position, then at the fitted
position after an off-scene value was stored. The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-viewport-1793326385422.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-viewport-observe-2026-10-30.mjs`.
The existing viewport, fit, canvas, and root suites passed 63 tests. Native
pan, zoom, fit controls, persistence of changes, and independent acceptance
remain open.

## Board camera geometry observation

Portable pan and zoom calculations reject non-finite input and keep the
scene point under the zoom anchor fixed. Zoom is clamped to the existing
editor's 10% to 3000% range. A Node sample checked those cases without a
DOM and confirmed the input viewport was unchanged. Run
`gtimeout --kill-after=5s 60s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-camera-observe-2026-10-30.mjs`.
The existing fit and viewport suites passed 49 tests. The native canvas now uses these calculations for wheel input.

## Native board wheel observation

Wheel input pans the canvas; Control or Command plus wheel zooms around the
pointer. The last changed viewport is saved per page and flushed on close.
A disposable browser panned, zoomed around a visible pixel, reloaded at the
same position, and retired the session after another wheel event. The saved
viewport included the last pan; the shared scene did not change. The
screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-camera-1793326563591.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-camera-observe-2026-10-30.mjs`.
The existing viewport, fit, canvas, and root suites passed 78 tests. Touch,
pen, visible zoom and fit controls, and independent acceptance remain open.

## Native board camera controls observation

The native board shows the current zoom and provides zoom in, zoom out,
reset, and fit controls in View and Edit modes. A disposable browser used
all four actions, then retired the session and invoked a detached old
control. The viewport stayed unchanged after retirement, and the shared
scene did not change. The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-camera-controls-1793326738199.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-camera-controls-observe-2026-10-30.mjs`.
The synthetic public-site request after retirement returns an expected 404.
An earlier run used an invalid empty public-site fixture and logged a React
render error; the corrected fixture did not reproduce that error.

The seven focused suites exit 1: 83 tests pass and three in
`web/src/diagrams/native/canvas.acceptance.runtime.test.ts` fail. They compare
the entire emitted message list and now receive `CameraChanged` when the
initial viewport is projected, before their expected gesture or handoff
messages. The new message reports the visible zoom; it does not edit the
scene. Sol owns the test update and independent camera acceptance. Touch and
pen checks remain open.

## Portable text edit observation

The portable free-text edit preserves the element ID and style, uses the
scoped metrics provider, and rewraps fixed-width text with the pinned helper.
It rejects a stale element version and leaves the source unchanged. A Node
sample checked multiline Unicode, fixed-width wrapping, stale peer data,
invalid measurements, and unchanged input. Run
`gtimeout --kill-after=5s 60s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-text-edit-observe-2026-10-30.mjs`.
The existing text-metrics, history, binding, and shape suites passed 74 tests.
Bound labels, editing input, IME, fonts, retirement, and independent
acceptance remain open.

## Board presence extraction observation

Peer parsing and the existing pointer publisher now live outside the React
hook module. A separate React hook owns the unchanged publisher lifecycle.
An in-memory esbuild probe of the new module found no React inputs. This is not a final
production bundle probe.

Four existing suites exit 1: 40 tests pass and 20 cases in
`web/src/diagrams/BoardCanvas.viewport.test.tsx` fail. That file mounts
`BoardCanvas` without the session projection that the component requires.
A temporary diagnostic mock of `useOptionalSessionUser` made all 22 viewport
tests pass; it was removed after the run. Sol owns the fixture update. The
three native canvas message-sequence failures recorded above also remain open.

## Board presence input observation

Peer parsing ignores non-finite cursor coordinates while keeping the peer
and the existing defaults for older x/y-only records. A Node sample also
confirmed client ordering and cancellation of a pending pointer publication.
Run `gtimeout --kill-after=5s 60s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-presence-observe-2026-10-30.mjs`.
The existing board collaboration and React board suites passed 38 tests.
Native cursor interaction and independent presence acceptance remain open.

## Native peer cursor observation

The native canvas publishes pointer position and button state through the
existing throttled awareness field. It draws other clients' names and colors
at their scene positions. Leaving, losing visibility, handoff, and retirement
clear the local pointer; close cancels the trailing timer.

Two disposable tabs for the same account exchanged a cursor through a
synthetic awareness relay. The second tab used a different zoom, and its
cursor pixel matched the transformed scene point. Retiring the first tab
cleared that pixel; neither tab changed the shared scene. The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-presence-1793327443409.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-presence-observe-2026-10-30.mjs`.
Four existing suites exit 1: 30 tests pass and the same three native canvas
message-sequence tests need Sol's fixture update. The laser trail, touch and
pen cursors, real-server behavior, and independent acceptance remain open.

The observation also showed that the initial fit used a transient canvas
height before the loading row disappeared. BRD-155 already covers this; the
native fit needs to follow layout settling until the user takes control.

## Image cache extraction observation

The native canvas image-loading cache and its teardown moved to a separate
module without changing the data path. A disposable browser inserted an
80 by 40 PNG through the picker, displayed it, sent its file and element to
a peer, and undid and redid the insertion. The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-image-picker-1793327679799.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-image-picker-observe-2026-10-30.mjs`.
Three existing suites exit 1: 40 tests pass and the same three native canvas
message-sequence tests need Sol's fixture update.

## Initial fit settling observation

Before the fix, the red rectangle's center was at 335 pixels in a canvas
whose center was 349.5 pixels. The initial fit had used the canvas height
while the loading row was still visible. The browser observation exited 1;
its screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-fit-settle-1793327512673.png`.

The fit now follows canvas size changes for two seconds after the first fit.
Pointer or camera input stops that follow. If the first scene is empty, the
fit waits for content unless the user takes control first. A second browser
observation found the rectangle within one pixel of center after load and
resize, then showed that another resize did not undo a user pan. Its screenshot
is `~/vaults/fleet-memory/features/effect-folio-native-board-fit-settle-1793327765318.png`.
A late-scene observation also fitted newly received content; its screenshot
is `~/vaults/fleet-memory/features/effect-folio-native-board-late-scene-1793327771713.png`.
Run the corresponding `*-observe-2026-10-30.mjs` scripts with
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module < <script>`.
Four existing suites exit 1: 60 tests pass and the same three native canvas
message-sequence tests need Sol's fixture update. Independent fit acceptance
remains open.

## Image and free-text movement observation

The binding-aware move path now accepts ungrouped, unframed images, free
text, and other bindable elements. A Node sample moved an image with a bound
arrow and a free text element without mutating its input. Before the change
the same sample exited 1 because the image move was rejected. Run
`gtimeout --kill-after=5s 60s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-move-media-observe-2026-10-30.mjs`.

A disposable browser inserted and moved an image, observed the move on a
peer, and undid and redid it while keeping its file ID. The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-move-image-1793327890127.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-move-image-observe-2026-10-30.mjs`.
The existing binding, history, and text-metrics suites passed 57 tests.
Grouped, framed, linear, and freehand movement and independent acceptance
remain open.

## Line and stroke movement observation

The move path accepts ungrouped, unframed lines, unbound arrows, and
freehand strokes. It moves an arrow's bound label with it and retains the
stroke's points. It still rejects arrows bound to another element. A Node
sample checked those cases and input immutability. The sample exited 1 before
the change because the line move was rejected. Run
`gtimeout --kill-after=5s 60s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-move-linear-observe-2026-10-30.mjs`.

A disposable browser created and moved a line, then undid and redid the move
through a synthetic peer. The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-move-line-1793328076210.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-move-line-observe-2026-10-30.mjs`.
One first browser attempt timed out waiting for the peer move; its cause was
not captured. Nine later attempts passed. BRD-042 covers a missing final
scene update, and independent rapid-interaction acceptance remains open.
The existing binding, history, and text-metrics suites passed 57 tests.

## Selection without movement finding

A disposable browser clicked an existing frame border without dragging. The
canvas selected the frame but also showed the unsupported-move notice. The
observation exited 1; the screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-select-frame-1793328127336.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-select-frame-observe-2026-10-30.mjs`.
BRD-277 records that selecting without a move must not report an error or
change the scene.

## Selection without movement observation

A zero-distance move now leaves a valid selected element unchanged before
the preview checks whether it supports a drag. In the disposable browser,
clicking the frame produced no notice and no shared scene change. Dragging
it still reported the unsupported operation and left the scene unchanged.
The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-select-frame-1793328232080.png`.
The command is the frame-click observation above. Four existing binding,
history, and shape suites passed 54 tests. Independent BRD-277 acceptance
remains open.

The product-only web typecheck, node typecheck, and build exited 0. The full
`npm run typecheck` exited 2 while Sol was writing uncommitted
`native/export.acceptance.runtime.test.ts` and
`native/exportControl.acceptance.runtime.test.ts`: their fixture angle and
`this` annotations were incomplete. Those files were not changed here.


## Portable freehand observation

The portable stroke constructor preserves scene-relative points, pen pressure,
stacking order, and the source samples. It makes a visible dot for a tap and
rejects non-finite coordinates and invalid pressure. A Node observation also
constructed a 150,000-point stroke without a spread-argument limit. Run
`gtimeout --kill-after=5s 60s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-board-freedraw-observe-2026-10-30.mjs`.
The native input is not wired yet. Independent freehand acceptance remains open.

Full `npm run typecheck` and the build exited 0; three existing suites passed
52 tests. An initial Vitest command exited 1 because it named three nonexistent
files; the corrected command exited 0. Source sync exited 2 and now also lists
`boardFreeDraw.ts` and Sol's uncommitted `native/batch3.acceptance.steps.ts`.


## Board Mount split

The native board Mount moved from the root view to `boardCanvasMount.ts`. Its
lifecycle, lazy import, and session fences did not change. The root view now
has room for board controls. Full typecheck and build exited 0; three existing
root board suites passed 28 tests. Source sync exited 2 and now lists the new
Mount path.


## Generated export font finding

Sol's independent frame-only SVG check fails because the frame title is drawn
without an embedded font. Generated embed labels and legacy Helvetica text
also need an export font. BRD-278 records those cases and requires the editable
scene payload to remain unchanged. Run `gtimeout --kill-after=5s 90s
./node_modules/.bin/vitest run
web/src/diagrams/native/frameFont.acceptance.runtime.test.ts --maxWorkers=1
--no-file-parallelism`; the uncommitted test exited 1 before the fix.

An uncommitted freehand prototype lost a completed stroke when View followed
pointer-up in the same JavaScript turn. BRD-097 covers this race. The prototype
is held while the export fix is made; it must not ship until the completed
edit is retained. Run `gtimeout --kill-after=5s 100s node --import tsx
--input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-freedraw-mode-observe-2026-10-30.mjs`.


## Generated export font observation

Export now loads the scene's complete text and generated label inputs before
measurement. It then collects fonts from the measured export drawing and its
embed labels. The first fix used Assistant for frame titles. The later glyph coverage fix
uses bundled Liberation Sans for frame titles, legacy Helvetica, and generated
embed labels in the rendered output; the editable payload retains the
original scene.

Sol's frame-only test now passes. Five provisional export and font suites
passed 28 tests. Full typecheck and build exited 0. A disposable browser
downloaded SVG and PNG for a frame, a legacy text element, and an embed.
Every drawn family in that sample had an embedded font. Server decoding kept
the legacy font ID. The SVG is
`~/vaults/fleet-memory/features/effect-folio-native-board-export-fonts-fonts-1793329329032.svg`;
the PNG is
`~/vaults/fleet-memory/features/effect-folio-native-board-export-fonts-1793329329032.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-export-fonts-observe-2026-10-30.mjs`.
The full Unicode and fidelity corpus remains open. Source sync exited 2 for
the paths above; the modified export modules were already in that list.


## Keyboard cancellation observation

A disposable browser started a rectangle, pressed Escape, and released the
pointer. Before the fix, the canceled gesture still created a rectangle and
the observation exited 1. After the fix, it left the shared scene unchanged
and the next drag created a rectangle. The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-escape-1793329682128.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-escape-observe-2026-10-30.mjs`.
Full typecheck and build exited 0. Three of 36 focused tests still fail on the
previously recorded extra `CameraChanged` message; the other 33 passed. The
independent keyboard and device checks remain open. Source sync exited 2 for
the paths above.

## Standalone renderer type follow-up

On 2026-10-30, the newest age-qualified `@excalidraw/element` release was
`0.18.0-17d8904`, published 2026-10-19. Its published `renderElement.d.ts`
still imports `@excalidraw/excalidraw/types` and `scene/types`. The newer
`0.18.0-f0063e113` declaration does the same and was not old enough to install.
This does not resolve BRD-274. No package was installed for the check.

The uncommitted freehand prototype is saved at
`~/vaults/fleet-memory/features/effect-folio-board-freedraw-prototype-2026-10-30.patch`.
It must not ship until the View race is fixed. The same queued-action boundary
also needs an explicit retirement analysis: a completed edit must be retained
for the old session without admitting a new identity early. That retirement
race has not yet been reproduced.


## Export glyph coverage finding

Embedding a declared font does not prove that it contains every drawn glyph.
An inspection of the bundled font cmap tables found that Assistant lacks the
Ukrainian sample `т`. Liberation Sans contains that sample. The bundled set
contains no font for the Arabic sample `م` or the emoji sample `🧭`; Xiaolai
contains the CJK sample `文`. BRD-279 records the missing coverage. The
frame-only test checks a declared family, not glyph coverage. Run
`gtimeout --kill-after=5s 60s
<python-bin>
~/vaults/fleet-memory/features/effect-folio-board-font-coverage-observe-2026-10-30.py`.
The command exited 0.

The product files did not change after the successful build at `c46617aa`.
A redundant build was interrupted with exit 130 while the Mac was saturated;
this documentation commit uses the prior build result. A package metadata
query was also interrupted with exit 130. No font package was installed.


## Ukrainian frame title observation

Frame titles now use bundled Liberation Sans in SVG and PNG. Its cmap contains
every character in the observed Ukrainian title `Назва української дошки`. A
disposable browser exported that title, a legacy text element, and an embed;
each declared Liberation Sans and the SVG embedded it. The decoded scene kept
the legacy font ID. The SVG is
`~/vaults/fleet-memory/features/effect-folio-native-board-export-uk-frame-fonts-1793330107351.svg`;
the PNG is
`~/vaults/fleet-memory/features/effect-folio-native-board-export-uk-frame-1793330107351.png`.
Run `gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-export-uk-frame-observe-2026-10-30.mjs`.
Full typecheck and build exited 0. Five provisional export and font suites
passed 28 tests. This does not close BRD-279: Arabic, emoji, and wider Unicode
need font coverage and fallback design. Source sync exited 2.


## Refit duration finding

Sol's two immediate-resize cases pass on the current branch. A separate
disposable browser waited 2.6 seconds before resizing and found that the
initial fit no longer followed the canvas. The earlier fix had a two-second
limit and treated any pointer-down as camera input. BRD-280 records the rule:
resize refits until the user controls the camera. Run
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-fit-until-camera-observe-2026-10-30.mjs`.
The observation exited 1 before the new fix.

## Pending board input ordering finding

A disposable browser completed a rectangle and requested View in the same
JavaScript turn. The shared scene lost the rectangle. Run
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-view-race-observe-2026-10-30.mjs`.
The observation exited 1. A first pending-command attempt also exited 1. It
is saved at `~/vaults/fleet-memory/features/effect-folio-board-view-race-attempt-2026-10-30.patch`.
The canvas sends pointer events through a Foldkit inbound Port and its
subscription Stream; the View button dispatches directly. The direct event
can reach the model before the earlier pointer completion. The retirement
case still needs a separate accepted-write retention analysis.


## Refit until camera input observation

The native canvas keeps automatic fit active after initial layout until a
user changes the camera. It no longer stops after two seconds or on an
ordinary pointer-down. A saved usable viewport still takes precedence.

The disposable browser waited 2.6 seconds, resized, clicked the canvas, and
resized again. Both resizes kept the scene centered. A wheel pan then stayed
in place through another resize. The screenshot is
`~/vaults/fleet-memory/features/effect-folio-native-board-fit-until-camera-1793330680269.png`.
Run the refit duration command above; it now exits 0. Sol's two immediate
resize cases pass. Four focused suites passed 72 tests, including provisional
acceptance files. Full typecheck and build exited 0. Source sync exited 2 for
`native/canvas.ts` and the other paths listed above.


## Board boundary decisions

On 2026-10-30, the coordinator chose these options while the operator was
away. The failure contract records each choice before implementation. The
decision and consequences are in ADR 0025.

1. **Board input ordering and retirement.** A pointer completion travels
   through an inbound Port and subscription Stream. A toolbar action reaches
   the model directly and can overtake it. Mode preparation shares the input
   order, and retirement joins accepted writes to old-session retention.
   After the client detects a principal change, old-principal writes must not
   reach a later session or use the replacement cookie. A cookie change that
   races detection is excluded: it needs a server precondition, parked for
   the operator. Retiring server recovery stays enabled. Astra's model is
   requested at the stage end. BRD-067, BRD-097, and BRD-281 through BRD-285
   apply.
2. **Standalone renderer types.** The React-free element package's renderer
   declarations import types from the React package. Removing that package
   currently turns renderer arguments into unchecked `any`. Do not use a
   local unchecked alias. Draft the issue in
   `docs/foldkit/board-upstream-types.md`; do not file it. BRD-274 and
   BRD-286 through BRD-287 apply.
3. **Export glyph coverage.** The bundled fonts do not cover the observed
   Arabic and emoji glyphs. Use vetted OFL Noto fonts only during export,
   select by glyph coverage, and embed subsets with shaping dependencies in
   SVG and PNG. Use monochrome Noto Emoji. When no approved face contains a
   character, complete export and name it in a notice. Pin each font package
   through Socket Firewall and record its publication date. BRD-279 and
   BRD-288 through BRD-292 apply.

**STOPGAP:** Retain the `@excalidraw/excalidraw` entry in `package.json` for
the native renderer's imported type declarations. Remove it when a typed
standalone Excalidraw renderer release is available. The React BoardCanvas
island and its imports still leave at the native route switch.

The React board and labeled native preview remain in place. Text/IME, full
transforms, libraries, diagrams, accessibility, device checks,
and other failure items are not complete. The final route switch, bundle
probe, independent acceptance, and Astra's source rebind have not run.

The native canvas now stops new input during mode preparation. The preparation
acknowledgement follows earlier canvas input through the same inbound port.
The model waits for accepted scene actions before changing mode. A disposable
browser repeats the same-turn rectangle and View observation above; it exits 0
and saves `effect-folio-native-board-view-race-1793331617503.png` in the
fleet feature store. Five focused suites pass 48 tests. This does not yet
retain an accepted action across session or route retirement.

The native editor can now prepare a fixed scene and file write before it
commits. A retry uses the same element IDs and values. The normal editor
still commits immediately. Five focused suites pass 43 tests.

Completed canvas gestures are captured before their inbound messages are
delivered. The canvas prepares them in order. On withdrawal, it disconnects
the old provider before it applies the pending gestures, and the offline
closure gate waits for their writes and storage. A failed write keeps its
prepared values for retry. A disposable browser completed a rectangle and
navigated in the same turn. Before this change, its synthetic server held two
elements and the disk held none; the first destination fixture also produced
a page-render error. After this change, a clean private-route fixture and a
public-route fixture each held three elements on disk and two on the server.
The public fixture returns an expected 404. Run
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-retirement-race-observe-2026-10-30.mjs`
or the corresponding `effect-folio-native-board-session-retirement-observe`
script. The final private observation has no browser errors. These synthetic
checks do not prove a changed-cookie or persistence-failure scenario.

The same ordered queue now holds a prepared image and its file data. A
disposable browser starts a PNG paste, completes its preparation, and withdraws
before the queued input is handled. The old IndexedDB document contains one
image and its file; the synthetic server receives neither. Run
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-ready-image-retire-observe-2026-10-30.mjs`.
Separate observations keep View pending until an image is added and cancel an
image still being decoded on retirement. Seven focused suites pass 79 tests.
Conflict and memory-only recovery after a failed accepted write still need
verification. Independent teardown acceptance remains open.

When an accepted input fails before it is stored, the failed-retirement gate
counts that page even if an older board copy is already durable. After
confirmation, it discards the pending memory-only input, joins the old room's
closure, and discards the selected volatile records. A disposable browser
seeded an IndexedDB board, forced a failed new input, changed to a guest
identity, and confirmed discard. The gate closed and the seeded durable
element remained in IndexedDB. The synthetic public-space route returned its
expected 404 after sign-out. Run
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module < ~/vaults/fleet-memory/features/effect-folio-native-board-durable-discard-observe-2026-10-30.mjs`. The
recovery and collaboration suites passed 51 cases. Independent acceptance
remains open, including an IndexedDB session that loses storage after opening
and the server-side cookie-change race excluded from stage 3A2.

The export coverage index comes from each pinned font's cmap and, for the
existing board fonts, its declared Unicode ranges. Regenerate it with
`python3.12 scripts/generate-board-font-coverage.py`; this requires FontTools
and its WOFF2 decoder. The portable selector groups graphemes and identifies
approved Noto faces or unavailable characters. A local diagnostic selected
Arabic and monochrome emoji faces and identified an unsupported code point.
The index now feeds the SVG and PNG export path.

The export-only loader can fetch approved faces from the app origin, subset
their selected characters with HarfBuzz layout features, and install each
face for a synchronous render. Downloads subset the final rendered text and
remove the temporary faces after rendering.

SVG and PNG rendering use scoped export typography for font fallback and
unavailable characters. A disposable browser exported combining Latin,
Arabic, a monochrome compass, and an unsupported character. The missing
character appeared as a replacement glyph and the notice named `U+0378`;
the editable SVG payload kept the original text. No Noto or subsetter asset
loaded before export. The browser reported no page errors. The run command is
`gtimeout --kill-after=5s 120s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-unicode-ui-observe-2026-10-30.mjs`.
Its SVG, PNG, and screenshot end in `1793334531071` in the fleet feature
store. An inspection of a separate export found only the used characters in
the three Noto cmap tables. The existing focused suites pass 33 cases.
Independent Unicode, shaping, device, cancellation, and export-fidelity
acceptance remain open.

The native preview now records mouse and pen strokes, including coalesced
points and pressure changes at one location. A completed stroke joins the
same accepted-write queue as other gestures. The earlier observer reached the
View race but then exited 1 because it looked for Edit inside the closed
toolbar. A corrected copy observed a completed stroke survive same-turn View,
undo and redo, pen pressure, tool-change cancellation, and withdrawal of an
unfinished stroke. No page errors were reported. Run
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-freedraw-mode-fixed-observe-2026-10-30.mjs`.
The screenshot ends in `1793334727126`. Independent device, touch, and
retirement acceptance remain open.

The source sync receipt includes newly changed `web/src/app/collabOffline.ts`,
`web/src/diagrams/native/acceptedWrites.ts`, and
`web/src/diagrams/native/canvasRenderState.ts`. The recovery change also
drifts `web/src/app/fk/root/ReactIsland.tsx`,
`web/src/app/fk/session/resources.ts`,
`web/src/app/offline/retirementRecovery.ts`, and
`web/src/app/offline/retirementWork.ts`. The complete list is in
`~/vaults/fleet-memory/features/effect-folio-board-source-sync-2026-10-30.txt`.
The font coverage change adds `web/src/diagrams/boardExportGlyphs.ts` and
`web/src/diagrams/native/fonts/coverage.json` to that source drift. The
subset loader adds `web/src/diagrams/native/exportFonts.ts`. Scoped export
typography also changes `native/exportLabel.ts`, `native/exportScene.ts`,
`native/pngExport.ts`, `native/svgEmbeddable.ts`, `native/svgExport.ts`, and
`native/svgText.ts`, and adds `native/exportTypography.ts`.
The download wiring also changes `native/exportJob.ts`,
`native/exportControl.ts`, `native/canvas.ts`, `native/model.ts`,
`web/src/app/fk/root/view.tsx`, and both native-board locale bundles.
Freehand wiring also changes `boardFreeDraw.ts`, `native/interaction.ts`,
`native/acceptedWrites.ts`, and `native/editor.ts`.
The drawing split adds `native/paintCanvas.ts` and changes `native/canvas.ts`.
The metrics split adds `native/textMetrics.ts` and changes `native/canvas.ts`.
The element list adds `web/src/diagrams/boardElementList.ts` and
`web/src/app/fk/root/boardElementsView.ts` and changes the native model,
canvas, root view, and locale bundles. It lists live scene elements while
open. View-mode selection does not write the scene. A disposable browser
observation saw a peer rename, deletion, and session withdrawal; it reported
no page errors. The screenshot ends in `1793335735864`. Run
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-element-list-observe-2026-10-30.mjs`.
VoiceOver, NVDA, and independent acceptance remain open.
Keyboard arrows move a selected element by one unit; Shift moves it by ten.
The canvas accepts moves only in Edit mode with the selection tool active.
They enter the same ordered retirement queue as pointer gestures. A disposable
browser observed repeated moves followed by View, a browser shortcut and View
that did not move the scene, and a move retained in IndexedDB after session
withdrawal. The public-route fixture returned its expected 404. The screenshot
ends in `1793336061294`. Run
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-keyboard-observe-2026-10-30.mjs`.
Keyboard creation, connections, and device acceptance remain open. This adds
`native/keyboardInput.ts` and changes `native/acceptedWrites.ts`,
`native/model.ts`, `native/canvas.ts`, and `root/nativeBoard.ts` in the
source-sync drift.
The first same-turn Undo observation selected the shell's disabled Undo
control, so its failure was a fixture error. The corrected observation found
a product error at `7cb4e0af`: positions changed `41, 40, 41`, and Redo was
disabled. Undo had run before the accepted move. After the fix, positions
change `41, 42, 41`, and Redo is available. A separate observation checks a
completed pointer gesture followed by keyboard Undo. Both exit 0. Run
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-history-availability-observe-2026-10-30.mjs`
and the corresponding `effect-folio-native-board-pointer-undo-observe` script.
The synthetic public route returns its expected 404. A direct model probe also
confirmed that a late earlier completion cannot replace newer history state.
The change also drifts `native/port.ts` for Astra's end-of-stage rebind.

For the product check, a temporary config extended `tsconfig.json` and
excluded `web/src/**/*.test.ts`, `web/src/**/*.test.tsx`,
`web/src/**/*.spec.ts`, and `web/src/**/*.spec.tsx`; `tsrs` on that config
and on `tsconfig.node.json` each exited 0. Full `npm run typecheck` exits 2:
`board.acceptance.scene.test.ts` and `board.acceptance.story.test.ts` must add
the required history revision to their synthetic messages. The one-worker
seven-suite Vitest run exits 1 with 66 passes and seven failures: six cases
in those two files lack that revision, and `native/canvas.acceptance.runtime.test.ts`
must pass its captured accepted token instead of issuing a second create.
Sol owns those test changes.

At `46008657`, a disposable Chromium touch sequence starts two fingers over
the Rectangle tool, spreads them, and lifts both. It adds a rectangle and
does not change the zoom. BRD-303 records the cancellation boundary. Run
`gtimeout --kill-after=5s 100s node --import tsx --input-type=module <
~/vaults/fleet-memory/features/effect-folio-native-board-pinch-observe-2026-10-30.mjs`.
The pre-fix screenshot ends in `1793337012167`.

The native canvas now cancels the first drawing gesture when a second touch
starts a pinch. It clears touch ownership during mode preparation and
withdrawal. One finger pans in View mode; touch contacts do not interrupt an
active pen stroke. Disposable Chromium observations cover pinch and a later
touch draw, View panning, and pen pressure with two touch contacts. They exit
0 with no page errors. Run the `effect-folio-native-board-pinch-mode-observe`,
`effect-folio-native-board-touch-view-observe`, and
`effect-folio-native-board-pen-palm-corrected-observe` scripts in
`~/vaults/fleet-memory/features/` through `node --import tsx --input-type=module`.
The first pen observation used exact floating-point equality and failed in
the fixture; the corrected observer uses a tolerance. Real iPad and pen
acceptance remain open. The change drifts `native/cameraInput.ts`,
`native/interaction.ts`, `native/canvas.ts`, and `root/view.tsx`.

The native picker, paste, and drop now prepare image batches. The editor
writes all elements and new files in one Yjs transaction and keeps existing
file bytes and metadata. A disposable peer saw two distinct images and files
in one transaction; a bad second image left the scene unchanged. Separate
observations covered shared-file reuse, the multiple picker, one-step Undo
and Redo, View waiting for the batch, and a prepared batch retained in the
old IndexedDB document after navigation. Each exited 0. Run the
`effect-folio-native-board-multi-image-transaction-observe`,
`effect-folio-native-board-multi-image-reuse-observe`,
`effect-folio-native-board-multi-image-picker-observe`,
`effect-folio-native-board-image-batch-view-observe`, and
`effect-folio-native-board-ready-image-batch-retire-localized-observe`
scripts in `~/vaults/fleet-memory/features/` with `node --import tsx
--input-type=module` and a 100-second timeout. Independent batch and teardown
acceptance remain open. The image-input acceptance file still assumes a
single staged input and rejection of multiple files; four of its cases fail
until Sol retargets it. Full typecheck also lists that file along with the
two history-message fixtures above. The batch change drifts `boardImage.ts`,
`native/imageInput.ts`, `native/acceptedWrites.ts`, `native/editor.ts`,
`native/model.ts`, `native/port.ts`, `native/canvas.ts`, `root/nativeBoard.ts`,
and both native-board locale bundles.

The accepted-write queue can hold the latest text draft without committing it
before it is ready. Retirement loads the required font before preparing the
old session's write. The direct probe checks that the latest draft waits and
commits once. Its first Node invocation hit the pinned packages' known module
cycle; importing the element package first exited 0. A disposable browser
still opens and pinches the board with no page errors. Text input, IME,
failure recovery, and independent acceptance are not wired yet. This adds
`native/textFonts.ts` and changes `native/acceptedWrites.ts`,
`native/editor.ts`, `native/model.ts`, and `native/canvas.ts` in source drift.
The native canvas acceptance fixture should pass the accepted token to its
manual action; its current direct action models a second edit after the
pointer event. Sol owns that fixture.

The room-start split moves the existing local-page handoff and wait into
`native/roomStart.ts`. Four existing handoff acceptance cases pass. The new
file and `native/canvas.ts` remain in the source-sync drift for Astra.

The native text tool creates free text through the accepted-write queue. It
keeps the draft through font loading and mode preparation, and offers Retry
after a failure. Disposable Chromium observations cover multilingual text,
undo and redo, a font delay during View, a synthetic composition during View,
retirement into the old IndexedDB document, font failure and retry, and viewport
resize. Each exits 0. Run `effect-folio-native-board-text-basic-observe`,
`text-view-observe`, `text-ime-observe`, `text-retire-observe`,
`text-retry-observe`, and `text-resize-observe` in
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 100-second timeout. The first basic observation used the shell Undo
button selector and failed; the corrected board-toolbar selector passes.
Real IME and iPad input, existing-text editing, bound labels, and independent
acceptance remain open. The camera-mount fixture now also needs the required
`startText` callback in its direct `attachBoardInput` call; its runtime tests
still pass. This change adds `native/textInput.ts` and changes
`native/acceptedWrites.ts`, `native/canvas.ts`, `native/editor.ts`,
`native/interaction.ts`, `native/model.ts`, `native/port.ts`,
`root/boardExportView.ts`, `root/nativeBoard.ts`, `root/view.tsx`, and the
native-board locale bundles in source drift.

The portable deletion operation tombstones a selected element and its bound
text, repairs arrow references, and releases frame children. It keeps shared
files. The direct observation covers both ends bound to one shape, deletion
of an arrow, frame release, locked selection, and one-step undo and redo;
run `effect-folio-native-board-delete-portable-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. This operation is not wired to the canvas yet. The
new `boardDelete.ts` is in source-sync drift.

The canvas command split moves camera and export work to
`native/canvasCommands.ts`; the new file and `native/canvas.ts` remain in
the source-sync drift.

A native Delete control and Delete or Backspace on the canvas stage a selected
element deletion before the event returns. Disposable browser observations
cover the control, undo and redo, Delete followed by View, and Delete followed
by old-document retention. Each exits 0. Run
`effect-folio-native-board-delete-button-observe`, `delete-view-observe`, and
`delete-retire-observe` from `~/vaults/fleet-memory/features/` with
`node --import tsx --input-type=module` and a 100-second timeout. The
`boardExport.acceptance.scene.test.ts` scene harness needs a resolver for the
new `NativeBoardDelete` Mount; other root board scenes may need it too. Sol
owns test retargeting. The deletion wiring changes `boardDelete.ts`,
`native/acceptedWrites.ts`, `native/canvas.ts`, `native/editor.ts`,
`native/keyboardInput.ts`, `native/model.ts`, `native/port.ts`,
`root/boardDeleteMount.ts`, `root/nativeBoard.ts`, `root/view.tsx`, and the
native-board locale bundles in source-sync drift.

The portable frame operation captures complete groups, keeps bound text with
its container, preserves other element order, and prepares one transaction.
The direct observation checks these cases and undo and redo; run
`effect-folio-native-board-frame-portable-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. Canvas wiring and independent acceptance remain open.
The new `boardCreateFrame.ts` is in source-sync drift.

The native Frame gesture stages frame creation and membership as one accepted
write. It measures existing text under the active board's metrics provider.
Disposable Chromium observations check atomic peer membership, undo and redo,
and retirement into the old IndexedDB document; both exit 0. Run
`effect-folio-native-board-frame-create-observe` and `frame-retire-observe`
from `~/vaults/fleet-memory/features/` with `node --import tsx
--input-type=module` and a 100-second timeout. Frame naming, resize, movement,
and independent acceptance remain open. Source-sync drift includes
`boardCreateFrame.ts`, `native/acceptedWrites.ts`, `native/editor.ts`,
`native/model.ts`, `root/nativeBoard.ts`, `root/view.tsx`, and the native-board
locale bundles.

A frame move includes its children and bound labels; a group move includes its
members. Attached arrows are updated with session-scoped metrics. The portable
observation checks a frame, label, external arrow, group, and undo and redo;
the disposable browser checks keyboard movement and undo and redo for a frame
and child. Run `effect-folio-native-board-frame-move-portable-observe` and
`frame-move-observe` from `~/vaults/fleet-memory/features/` with
`node --import tsx --input-type=module` and timeouts of 60 and 100 seconds.
Moving an individual framed member, frame resize and naming, and independent
acceptance remain open. The five-suite run that included native canvas exits 1
for the previously recorded accepted-token fixture; 49 cases pass.
`boardMove.ts` is in source-sync drift.

With a drawing tool selected, Enter creates a centered shape, line, arrow, or
frame; Text opens the text editor with focus. The canvas describes these keys
to assistive technology. Disposable Chromium observations cover creation,
undo and redo, Enter in text, View ordering, and old-document retention. Run
`effect-folio-native-board-keyboard-create-observe`, `keyboard-view-observe`,
and `keyboard-retire-observe` from `~/vaults/fleet-memory/features/` with
`node --import tsx --input-type=module` and a 100-second timeout. Keyboard
connection, freehand input, real assistive-technology checks, and independent
acceptance remain open. Source-sync drift includes `native/acceptedWrites.ts`,
`native/canvas.ts`, `native/keyboardInput.ts`, `native/model.ts`,
`root/nativeBoard.ts`, `root/view.tsx`, and the native-board locale bundles.

A moved element stays in its frame while it overlaps, leaves when it no
longer overlaps, and enters the topmost frame under the drop point. Bound
labels and stacking move with it. The portable observation checks these
boundaries and undo and redo. Disposable Chromium checks a drag between frames,
old-document retirement, and frame movement after the change. Run
`effect-folio-native-board-frame-membership-observe`,
`frame-membership-browser-observe`, `frame-membership-retire-observe`, and
`frame-move-observe` from `~/vaults/fleet-memory/features/` with
`node --import tsx --input-type=module` and a 100-second timeout. Initial
browser attempts used coordinates before the shell layout settled; the final
probes measured the stable canvas. Independent group and device acceptance
remain open. Source-sync drift includes `boardFrameMembership.ts`,
`boardMove.ts`, `native/acceptedWrites.ts`, `native/editor.ts`,
`native/model.ts`, and `root/nativeBoard.ts`.

## Canvas drawing split

The canvas drawing routine and its fit state moved to `native/canvasDraw.ts`.
Its caller keeps the viewport and session lifecycle. Product and node
typechecks, the build, 35 camera, presence, and fit tests, and the disposable
frame movement observation pass. Source sync exits 2; `native/canvas.ts` and
`native/canvasDraw.ts` are in the drift list.

## Native reaction observation

The native board displays reaction chips from the existing Yjs map. Edit mode
adds and removes the current user's reaction without changing other users'
keys; View mode shows inert chips. Peer names use the IDs in awareness. The
picker closes on Escape and withdrawal. Accepted clicks join the same ordered
write queue as scene edits. A disposable Chromium observation checks peer and
self labels, add and remove, Escape, and View mode. Another checks that a click
followed by navigation is retained in the old IndexedDB document and is not
sent by the closed socket. Run `effect-folio-native-board-reaction-observe`
and `reaction-retire-observe` from `~/vaults/fleet-memory/features/` with
`node --import tsx --input-type=module` and a 100-second timeout. An initial
run found that i18next may be imported before initialization; registration
now waits for initialization and the 46-case rerun passes. Independent
acceptance remains open. Source sync exits 2 for `boardPresence.ts`,
`root/nativeBoard.ts`, and `native/{canvas,canvasDraw,editor,model,reactions}.ts`.

## Loaded-board disconnection finding

A disposable Chromium observation closed the board's socket after its first
sync. The provider cleared `synced` before the disconnect event, so the native
canvas marked the already loaded board failed and removed it. BRD-314 covers
this failure. The board must keep its loaded scene and show that the socket
is offline.

## Connection and offline observation

The native board shows the provider's connecting, live, or offline state. It
never calls a connection a saved edit. After the first sync, a disconnect no
longer resets scene readiness. The disposable Chromium observation closes the
fixture socket, sees the offline transition, creates an offline rectangle,
reads it from the old IndexedDB document, and confirms the indicator leaves
with the route. Run `effect-folio-native-board-connection-observe` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 75-second timeout. First opening a warmed server board while already
offline and independent acceptance remain open. Source sync exits 2 for
`root/boardExportView.ts`, the native-board locale bundles, and
`native/canvas.ts` and `native/model.ts`.

## Native board mode observation

A desktop board restores and stores its existing View or Edit preference. A
phone opens in View and does not change the desktop preference. Page
permission still prevents Edit, including when the stored preference is Edit.
The preference write is fenced by the current route and session. A disposable
Chromium observation covers these cases; run
`effect-folio-native-board-mode-observe` from `~/vaults/fleet-memory/features/`
with `node --import tsx --input-type=module` and a 90-second timeout. The
full typecheck still exits 2 for the previously recorded history, camera, and
image fixtures owned by Sol. Source sync exits 2 for `root/nativeBoard.ts` and
`native/model.ts`. Independent acceptance remains open.

## Portable board connection observation

A portable operation creates an arrow between two eligible elements and
updates both reciprocal references in one scene change. A two-document
observation checks the references, rejects a locked target, and checks undo
and redo. Its first comparator expected undo to remove the element; board
history correctly writes a tombstone, and the corrected observation passes.
Run `effect-folio-native-board-connect-portable-observe` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. Keyboard wiring and independent acceptance remain
open. Source sync exits 2 for `boardConnect.ts`.

## Native reaction action split

The reaction action moved from the canvas Mount to
`native/reactionAction.ts`. The same permission, ordering, and retirement
checks still apply. Product and node typechecks, the build, 37 existing tests,
and the reaction browser observation pass. Source sync exits 2 for
`native/canvas.ts` and `native/reactionAction.ts`.

## Keyboard board connection observation

The element list lets an editor select a source, choose a target, or cancel.
The controls move focus to the target and return it to the canvas on completion
or cancellation. The connection is queued with other accepted board writes.
Disposable Chromium observations check focus, reciprocal bindings, undo and
redo, View ordering, and retention in the old IndexedDB document after
navigation. Run `effect-folio-native-board-connect-observe`,
`connect-view-observe`, and `connect-retire-observe` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 100-second timeout. Independent accessibility and device acceptance
remain open. Sol's root scene fixtures may need a `NativeBoardConnect` Mount
resolver and element-list `connectable` fields. Full typecheck still exits 2
for the previously recorded history, camera, and image fixtures. Source sync
exits 2 for `boardElementList.ts`, `root/{boardConnectMount,boardElementsView,
nativeBoard,view}.ts`, the native-board locale bundles, and
`native/{canvas,editor,model,port}.ts`.

## Native board shortcut observation

The canvas accepts the existing letter and number shortcuts for the drawing
tools it exposes. Tool buttons publish those keys to assistive technology. A
disposable Chromium observation checks 11 mappings, text entry, an unhandled
browser shortcut, and View mode. Run `effect-folio-native-board-shortcut-observe`
from `~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 100-second timeout. Real keyboard and screen-reader acceptance remains
open. Source sync exits 2 for `boardToolShortcuts.ts`, `root/view.tsx`, and
`native/canvas.ts` and `native/keyboardInput.ts`.

## Portable board clone observation

The portable clone operation uses the pinned element package to create new
element and group IDs, repair internal bindings, detach external arrow ends,
and preserve shared image file IDs. A two-document observation covers a
frame, group, label, arrow, image, peer state, and undo and redo. Run
`effect-folio-native-board-clone-portable-observe` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. Selection, insertion, and independent acceptance
remain open. Source sync exits 2 for `boardClone.ts`.

## Native selection action split

Delete and connect action staging moved from the canvas Mount to
`native/selectionActions.ts` with the same permission and lifecycle checks.
Product and node typechecks, the build, 31 existing tests, and the delete and
keyboard connection browser observations pass. Source sync exits 2 for
`native/canvas.ts` and `native/selectionActions.ts`.

## Portable selection duplication observation

The portable selection operation copies a selected group or frame with its
bound labels and frame children. It preserves an existing frame association
when the copied group still overlaps that frame, and reuses image file IDs.
A two-document observation checks group and frame copies, peer state, and
undo and redo. Run `effect-folio-native-board-duplicate-portable-observe` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. Native controls, frame stacking acceptance, and
independent tests remain open. Source sync exits 2 for `boardDuplicate.ts`.


## Native selection duplication

The canvas keyboard shortcut and the selected-element toolbar duplicate through
the accepted-write queue. Three disposable browser observations cover frame
children, selection, undo and redo, an immediate View switch, and retirement
before the queued write. Run the `effect-folio-native-board-duplicate`,
`effect-folio-native-board-duplicate-view`, and
`effect-folio-native-board-duplicate-retire` observation scripts from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`.
Product and node typechecks, the build, and 42 existing tests exit 0. Full
typecheck remains blocked by the recorded Sol-owned fixtures. The root board
scene fixtures also need the `NativeBoardDuplicate` Mount resolver. Frame
stacking and independent duplication acceptance remain open. Source sync exits
2 against `fb0d9693`; its receipt lists the changed root, canvas, editor,
accepted-write, keyboard, model, port, selection-action, and translation paths.


## Frame duplicate stacking failure

A copied child of an existing frame receives an index after all existing
elements. A disposable portable observation placed an unrelated overlay after
the frame and confirmed that the child copy would draw above that overlay.
The frame and overlay had valid ordered indexes. BRD-319 records the expected
order before the fix.


## Frame duplicate stacking

A duplicate inside an existing frame now sorts before that frame and later
overlays. A disposable probe checks that the originals remain unchanged. The
existing portable two-document and browser observations pass. The source-sync
check exits 2 and lists `boardDuplicate.ts`.

An indexless legacy scene can require changes to existing elements to place a
copy before its frame. The operation refuses that scene when index repair
would change an original. Legacy frame duplication remains open; its repair
must preserve stacking and mixed-writer history.


## Native board links

The element list opens safe links in Edit and View. The link control checks
the current room and element at activation. A disposable browser observation
checks unsafe URLs, View mode, peer changes and deletion, and navigation away.
Run `effect-folio-native-board-link-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 100-second timeout. SVG export and the element list use the same URL
parser. The first observation found a stale control after a peer link change;
keying it by link fixed the repeat observation. Direct canvas link controls
and following element-to-element links on the same board remain open.

The root scene fixtures need the `NativeBoardLink` Mount resolver when they
render an element with a link. Source sync exits 2 and lists `boardLink.ts`,
`boardElementList.ts`, `root/boardElementsView.ts`, `root/boardLinkMount.ts`,
`root/view.tsx`, the native canvas, drawing, editor, model, port, SVG context,
and both translations. The complete drift receipt is in the feature folder.


## Native hand input

The hand tool and H shortcut pan in Edit. Space-drag and middle-button drag
pan in Edit and View without writing to the board scene. A desktop browser
observation covers the controls, browser and text shortcut scope, and
retirement during a drag. An emulated-touch observation covers one-finger
hand pan and a second touch canceling a drawing gesture for pinch zoom. Run
the `effect-folio-native-board-hand-observe-2026-10-30.mjs` and
`effect-folio-native-board-hand-touch-observe-2026-10-30.mjs` scripts from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 100-second timeout. Physical iPad and pen acceptance remains open.
Source sync exits 2 for the root view, translations, tool shortcuts, and the
native camera, canvas, interaction, keyboard, and model paths.


## Portable batch deletion

The deletion rule accepts several selected IDs and repairs labels, frames,
and arrow bindings in one result. The single-element entry uses the same
rule. A two-document observation checks locked selection, peer state, and
one-step undo and redo. Run
`effect-folio-native-board-batch-delete-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. Eraser target collection and controls remain open.
Source sync exits 2 and lists `boardDelete.ts`.


## Portable eraser target selection

The portable rule expands hits through groups, frame children, and bound
labels. Alt restoration removes the expanded targets. It refuses deletion
when an affected member is locked, and rechecks the current scene before
batch deletion. A two-document observation checks these rules with undo and
redo. Run `effect-folio-native-board-eraser-targets-observe-2026-10-30.mjs`
from `~/vaults/fleet-memory/features/` with `node --import tsx
--input-type=module` and a 60-second timeout. Pointer hit testing and controls
remain open. Source sync exits 2 and lists `boardEraser.ts`.


## Eraser stroke sampling

The portable sampler clips each segment to the visible canvas before it
samples the path. A disposable observation covers off-canvas movement,
spacing, empty and point segments, and an oversized request. Run
`effect-folio-native-board-eraser-path-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. Hit testing and native controls remain open. Source
sync exits 2 and lists `boardEraserPath.ts`.


## Eraser hit collection

The native input helper samples a clipped stroke, tests element geometry,
and applies frame clipping before it updates the portable target set. A local
observation covers a sparse stroke across two elements, Alt restoration, and a
child clipped by its frame. Run
`effect-folio-native-board-eraser-hit-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. Pointer and accepted-write wiring remain open. Source
sync exits 2 and lists `native/eraserInput.ts`.


## Prepared erasure writes

The board editor prepares an erasure from the current scene through the
existing conditional write and history path. A two-document observation
checks grouped deletion and undo and redo. Run
`effect-folio-native-board-eraser-write-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. Gesture admission and retirement wiring remain open.
Source sync exits 2 for `native/model.ts` and `native/editor.ts`.


## Native eraser input

The eraser tool and E and 0 shortcuts collect a stroke, restore hits under Alt,
and submit one deletion through the accepted-write queue. Five disposable
Chromium observations cover sparse strokes, Alt restoration, undo and redo,
Escape, and an immediate View switch. A sixth verifies that retirement retains
the completed stroke in the old IndexedDB document without sending it through
the closed socket. Run `effect-folio-native-board-eraser-observe-2026-10-30.mjs`
and `effect-folio-native-board-eraser-retire-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 100-second timeout. An initial diagnostic reused canvas coordinates
after layout moved; the corrected observations measure each gesture. Real
iPad, pen, and independent acceptance remain open.

Source sync exits 2 against `fb0d9693`. Its drift includes `root/view.tsx`,
the native-board locale bundles, `boardToolShortcuts.ts`, and
`native/{acceptedWrites,eraserInput,interaction,keyboardInput,model}.ts`.
The full receipt is in the feature folder.


## React-free sticky-note construction

The existing sticky-note helper now uses the standalone element constructor.
The React editor's converter calls the same constructor for this note shape;
their installed constructor sources and defaults match. A local observation
checks six colors, unique IDs, geometry, and the converter's zero-size
dimension rule. A bundle probe contains no React, ReactDOM, or React editor
inputs. The existing sticky-note and BoardCanvas suites pass. Native palette
wiring and text reopening remain open. Source sync exits 2 and lists
`boardStickyNotes.ts`.


## Portable sticky-note insertion

The insertion rule validates the palette color and scene point, creates a
note, and gives it a scene index without changing the existing elements. A
two-document observation checks all six colors, position, invalid input, peer
synchronization, and undo and redo. Run
`effect-folio-native-board-sticky-insert-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. The palette, text entry, and independent acceptance
remain open. Source sync exits 2 and lists `boardInsert.ts`.


## Prepared sticky-note writes

The editor prepares a sticky note through the conditional write and history
path. A two-document observation checks permission, selection, synchronization,
and undo and redo. Run `effect-folio-native-board-sticky-write-observe-2026-10-30.mjs`
from `~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. Palette admission and retirement wiring remain open.
Source sync exits 2 for `native/editor.ts` and `native/model.ts`.


## Sticky palette and legacy viewport split

The palette data and drag MIME moved to `boardStickyPalette.ts`; the native
shell can import it without loading the drawing engine. A bundle observation
contains only that module. Three legacy canvas viewport helpers moved to
`boardCanvasViewport.ts` with their bodies unchanged; a source comparison
confirms the move. The portable note observation still passes.

Sol must retarget `BoardCanvas.test.tsx` and `boardStickyNotes.test.ts` to
import `STICKY_NOTE_COLORS` and `StickyNoteColorId` from the new palette
module. The three-file run exits 1 with six failures from those stale imports
and 55 passing tests. `BoardCanvas.viewport.test.tsx` passes. Full typecheck
exits 2 for those imports and the previously recorded board scene, camera,
and image fixtures. Product and node typechecks and the build exit 0.

Source sync exits 2 and lists `BoardCanvas.tsx`, `StickyNotePalette.tsx`,
`boardCanvasViewport.ts`, `boardInsert.ts`, `boardStickyNotes.ts`,
`boardStickyPalette.ts`, and `native/editor.ts`.


## Sticky-note action admission

A current board lease can accept a palette action at the viewport center or a
drop point. The action captures the coordinates and joins the ordered write
queue. It rejects read-only boards, inactive sessions, invalid colors, and an
active canvas gesture. A two-document observation checks coordinates, write
order, peer state, and undo. Run
`effect-folio-native-board-sticky-action-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. The palette, drop listener, text entry, and
independent acceptance remain open. Full typecheck still exits 2 for the
recorded Sol-owned fixtures. Source sync exits 2 for `root/nativeBoard.ts` and
`native/{canvas,editor,model,port,selectionActions,stickyAction}.ts`.


## Native sticky-note palette

The preview shows the six existing colors in Edit. A click creates a note at
the viewport center; a desktop drag creates one at the drop point. Both use
the ordered write queue. Disposable Chromium observations cover English and
Ukrainian labels, click, drag, undo and redo, an immediate View switch, and
retirement after both click and drop. The retired notes remain in the old
IndexedDB document and do not reach the closed socket. Run the
`effect-folio-native-board-sticky-browser-observe`, `sticky-uk-observe`,
`sticky-retire-observe`, and `sticky-drop-retire-observe` scripts dated
2026-10-30 from `~/vaults/fleet-memory/features/` with `node --import tsx
--input-type=module` and a 120-second timeout. The browser receipt records
the synthetic screenshot `effect-folio-native-board-sticky-palette-observe-1793350847648.png`.

The preview does not yet select the inserted note or open its text editor.
Existing and bound-text editing, text conflict recovery, real devices, and
independent acceptance remain open. Sol must add a `NativeBoardSticky` Mount
resolver to root scene fixtures. The focused root run exits 1 with one scene
fixture missing that resolver and the previously recorded delete and duplicate
resolvers; 12 other tests pass. Full typecheck still exits 2 for the recorded
Sol-owned fixtures. Source sync exits 2 for `root/boardCanvasMount.ts`,
`root/boardStickyDrop.ts`, `root/boardStickyMount.ts`, `root/boardStickyView.ts`,
`root/view.tsx`, and the native-board locale bundles.


## Native tool toggles

The hand and eraser shortcuts restore the prior tool on a second press. The
toggle clears selection and does not act in View. A model observation and a
disposable Chromium observation check both tools, nested toggles, selection,
and View. The previous keyboard and text-scope observation also passes. Run
`effect-folio-native-board-tool-toggle-observe`,
`effect-folio-native-board-tool-toggle-browser-observe`, and
`effect-folio-native-board-shortcut-observe`, dated 2026-10-30, from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 120-second timeout. Independent acceptance remains open. Full typecheck
still exits 2 for the recorded Sol-owned fixtures. Source sync exits 2 for
`native/canvas.ts`, `native/keyboardInput.ts`, and `native/model.ts`.


## Full-document board links: parked

The root distinguishes app routes from document endpoints. That classification
moved to `root/documentRoute.ts` without changing the existing navigation
choice. The navigation suite and a local classification observation pass.
Source sync exits 2 for `root/documentRoute.ts` and `root/update.ts`.

A same-origin link to a document endpoint currently opens a new tab from the
native preview. The existing `LeaveDocument` command navigates immediately; it
does not wait for route-level accepted writes and volatile retention before a
full document unload. Matching the old editor's same-tab behavior safely
needs a navigation retention gate. Recommend waiting for retention, with
Retry and Cancel if it fails; an alternative is to keep opening these links
in a new tab as an explicit exclusion. This decision does not affect app-route
links.


## Same-origin board app links

A same-origin app link from the element list navigates the current tab through
the root, with its query and hash intact. The root checks the board generation,
lifetime, and attempt before it accepts the navigation. A disposable Chromium
observation checks the current-tab route, stale peer links, a prior accepted
note, and a retired link. The external-link observation still passes. Run
`effect-folio-native-board-local-link-observe` and
`effect-folio-native-board-link-observe`, dated 2026-10-30, from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 120-second timeout. Full-document links, direct canvas controls,
same-board element focusing, and independent acceptance remain open. Full
typecheck still exits 2 for the recorded Sol-owned fixtures. Source sync exits
2 for `root/boardLinkMount.ts`, `root/bridge.ts`, and `root/update.ts`.


## Portable heading planning

The text splitting, wrapping, and placement rules moved unchanged from
`boardHeading.ts` to `boardHeadingPlan.ts`. A byte comparison confirms the
move, and a local observation checks the split and geometry. The old 25-case
heading suite passed before the move. After it, five cases pass and 20 fail
because `boardHeading.test.ts` imports the moved functions from the old
module. Sol must retarget those imports. Product and node typechecks and the
build exit 0; full typecheck exits 2 for that file and the previously recorded
fixtures. Source sync exits 2 for `boardHeading.ts` and `boardHeadingPlan.ts`.
Native scene writes and controls remain open.


## Portable heading scene operation

The portable operation keeps the body ID, style, links, bindings, group, and
frame. It places the heading immediately before the body and updates attached
arrows with scoped text metrics. A two-document observation checks the split,
arrow geometry, peer state, and one-step undo and redo. Run
`effect-folio-native-board-heading-split-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. Independent acceptance and native controls remain open.

The operation declines a body without a fractional index. It cannot insert a
new index before an indexless body without changing other elements. The legacy
index migration remains parked with the frame-duplicate case. Source sync
exits 2 and lists `boardHeadingSplit.ts`. Full typecheck still exits 2 for the
recorded Sol-owned fixtures.


## Prepared heading writes

The native editor prepares the split as one conditional scene write. A local
observation checks read-only admission, a peer change between preparation and
commit, replication, and undo and redo. Run
`effect-folio-native-board-heading-write-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. The control and independent acceptance remain open.
Source sync exits 2 for `boardHeadingSplit.ts` and `native/{editor,model}.ts`.


## Inapplicable accepted actions at retirement: parked

A disposable in-memory observation stages a duplicate, deletes its target as a
peer, then retires the board. The retained task cannot prepare the duplicate.
The first close and two Retry attempts fail with the same error; the old room
stays open. The observation discards only its synthetic pending action to
close its own process. Run
`effect-folio-native-board-stale-retirement-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. This is a product liveness failure, BRD-328.

An active board already rejects an inapplicable action with a notice. After
retirement, the board and its notice are withdrawn. Recommend settling an
inapplicable action as a conflict, preserving the durable document, and
showing a generic conflict notice after admission without old-session content.
An alternative is an explicit confirmation before abandoning that action.
Both change the recovery interface and need a decision. Do not treat a failed
text draft or a failed persistence write as an inapplicable no-op.


## Board link activation

The element-list link activation moved unchanged into `openBoardLink.ts`. The
root navigation and bridge suites pass 17 tests. The disposable local-link
observation confirms stale-link rejection, same-tab app navigation, retained
prior work, full-document links, and retirement withdrawal. Run
`effect-folio-native-board-local-link-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 120-second timeout. Source sync exits 2 for `root/boardLinkMount.ts` and
`root/openBoardLink.ts`.


## Canvas link controls

The preview places keyboard-accessible link controls on visible canvas elements
in View and Edit. The control uses the same current-session and current-link
check as the element list. A removed focused control returns focus to the
canvas. The disposable Chromium observation checks unsafe URLs, keyboard
activation, View and Edit, peer updates, prior-write retention, and retirement.
A second observation checks Ukrainian labels. Run
`effect-folio-native-board-canvas-link-observe-2026-10-30.mjs` and
`effect-folio-native-board-canvas-link-uk-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 120-second timeout. The synthetic screenshot is
`effect-folio-native-board-canvas-link-1793353873577.png`.

The first stale-link observation clicked before peer receipt. Another clicked
the already refreshed link. The final probe waits for the exact peer frame,
restores the old control URL, and checks that activation is rejected. The
canvas control appears when its anchor is inside the viewport and its frame;
partly clipped anchors and same-board element focusing remain open. Full
typecheck exits 2: Sol must add `onLink` to the camera and canvas Mount
fixtures in addition to the previously listed retargets. Source sync exits 2
for `root/boardCanvasMount.ts` and `native/{canvas,canvasLinks,canvasOverlays}.ts`.


## Board element focus geometry

The portable focus calculation resolves an element ID before a group ID,
ignores deleted elements, and fits the live target without changing the scene.
An observation checks groups, rotation, a negative-coordinate line, missing
targets, and invalid inputs. Run
`effect-folio-native-board-element-focus-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. The 26 existing camera and fit tests pass. URL and
canvas wiring and independent acceptance remain open. Source sync exits 2 for
`boardElementFocus.ts`; full typecheck still exits 2 for the listed fixtures.


## Board link guard extraction

The current-element URL check moved from the canvas surface to `boardLink.ts`
without changing its conditions. A local comparison checks 28 inputs against
the prior guard. Run `effect-folio-native-board-link-current-observe-2026-10-30.mjs`
from `~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. Source sync exits 2 for `boardLink.ts` and
`native/canvas.ts`.


## Board mode settlement extraction

Mode settlement moved unchanged from the native model to `modeState.ts`. A
byte comparison checks the moved function, and the tool-toggle observation
still passes. Run `effect-folio-native-board-tool-toggle-observe-2026-10-30.mjs`
from `~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. Source sync exits 2 for `native/model.ts` and
`native/modeState.ts`.


## Same-board element focus

An element or group link focuses its target on open and when the same board
URL changes. A missing-target notice belongs to the current URL and clears
when that URL changes. Layout changes keep the target fitted until the user
pans or zooms. Focus does not change the shared scene or reopen the room.

The disposable English browser observation covers open, link activation,
Back, Forward, groups, missing targets, stale navigation, layout changes,
user pan, an active gesture, and withdrawal. The Ukrainian observation
checks the notice and link label. Run
`effect-folio-native-board-element-focus-browser-observe-2026-10-30.mjs` and
`effect-folio-native-board-element-focus-uk-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 150-second timeout. The notice observation checks that a delayed result
cannot clear an unrelated notice. The 26 existing camera and fit tests pass.
Independent acceptance, physical iPad input, and screen-reader checks remain
open. Canvas links with partly clipped anchors remain open.

The source-sync check exits 2. The focus work adds drift for
`root/{boardCanvasMount,nativeBoard,update}.ts`,
`app/i18n/native-board/{en,uk}.json`, `boardElementFocus.ts`, and
`native/{canvas,canvasDraw,editor,model,port}.ts`. Astra binds the model after
the board stage. Full typecheck remains blocked by the listed test fixtures.


## Clipped canvas links

Canvas link placement now uses the intersection of the element's axis-aligned
bounds, the viewport, and its rounded frame. The control is available when
that intersection is partly visible and is absent when the bounds miss the
clip. This calculation does not prove that every irregular element has drawn
pixels in its bounding intersection.

A disposable geometry observation samples 1,000 synthetic scenes, including
rotated frames. Three browser observations cover partial and fully clipped
frame members, a rotated frame, viewport clipping, keyboard activation,
stale links, and retirement. Run `effect-folio-native-board-link-anchor-observe-2026-10-30.mjs`, `effect-folio-native-board-clipped-link-observe-2026-10-30.mjs`,
`effect-folio-native-board-rotated-link-observe-2026-10-30.mjs`, and
`effect-folio-native-board-viewport-link-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 120-second timeout. The nine existing camera tests pass. Independent
acceptance remains open.

The rotated-frame screenshot shows a possible mismatch between the frame
outline and clip; that visual parity question remains open. Source sync exits 2
for `boardLinkAnchor.ts` and `native/canvasLinks.ts`.


## Stored frame angle mismatch

A synthetic board with a frame angle of pi/4 renders an axis-aligned outline
and clip in the current React canvas. The native canvas keeps the outline
axis-aligned but rotates its clip. The prior SVG rotates the outline by 45
degrees and writes the clip's angle as 0.785 degrees; the native SVG rotates
both by 45 degrees. Each observation starts with the same stored angle. The
first React comparison used a null icon in its synthetic page response and failed
schema validation before mounting. The corrected response omits the icon.

The behavior for stored nonzero frame angles needs a decision. A consistent
true rotation for canvas, hit testing, and export is recommended; it changes
the current canvas display for these frames. Reproducing the existing canvas
and SVG results would keep their mismatch. Preserving the stored data while
marking such frames unsupported is another option. No path is selected here.

The comparison artifacts are `effect-folio-react-board-rotated-frame-1793356240624.png`, `effect-folio-native-board-canvas-link-1793355947589.png`,
and `effect-folio-board-svg-rotated-frame-comparison-2026-10-30-1793356299588.png`
in `~/vaults/fleet-memory/features/`. Their observation scripts use disposable
in-memory boards. Independent acceptance remains open.


## Peer laser trails

Remote laser paths use the pinned React-free stroke generator. A separate SVG
layer animates fading without repeatedly repainting the board. It keeps peer
strokes separate, bounds retained points and paths, rejects coordinates that
the SVG renderer cannot represent, and clears on peer removal, handoff, and
session withdrawal. It never writes the trail into the Y.Doc. Local laser
input and independent acceptance remain open.

The disposable browser observation sends synthetic awareness messages for two
peers. It checks fade, separate strokes, malformed coordinates, peer and
session withdrawal, unchanged scene data, and the absence of repeated board
repaints during fade. Run
`effect-folio-native-board-peer-laser-overlay-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 120-second timeout. The screenshot is
`effect-folio-native-board-peer-laser-1793357412819.png`. An earlier run's
expected public-space 404 after synthetic sign-out was classified separately.
The 18 existing presence and camera tests pass with one worker.

Source sync exits 2 and lists `package.json`, `package-lock.json`, and
`native/{canvas,canvasDraw,laserTrails}.ts`. Astra binds the model after the
board stage. The full typecheck remains blocked by the listed test fixtures.


## Board completion update split

Five completion cases moved unchanged from `native/model.ts` to
`native/updateCompletion.ts`. A byte comparison checks each moved case, and
13 reducer observations compare the result with the prior model. Three
existing permission cases pass; other cases in that file were not selected.
To repeat the comparison, copy the prior model from
`13ad1c0b:web/src/diagrams/native/model.ts` to
`web/src/diagrams/native/.model-before-split-20261030.ts`, run
`effect-folio-native-board-completion-split-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`,
and remove that temporary copy. Source sync exits 2 for
`native/model.ts` and `native/updateCompletion.ts`.


## Canvas message forwarding

Canvas callbacks now use one local message forwarder. The existing peer-laser
browser observation still passes, including session withdrawal and no scene
write. The change makes room in the canvas module for local laser input.
Source sync exits 2 for `native/canvas.ts`.


## Local laser input

The native board offers the laser in View and Edit, with a localized button
and the K shortcut. It draws a local red trail, publishes laser coordinates
and button state through awareness, and does not write to the scene. A second
touch, mode change, tool change, route exit, or session withdrawal cancels
the active trail and its pointer capture. The room observer wiring also moved
to `native/roomObservers.ts`.

A disposable Chromium observation exercises mouse, emulated touch and pen,
pinch and mode cancellation, coordinate and button awareness, trail fade,
scene non-mutation, and identity withdrawal. Run
`effect-folio-native-board-local-laser-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 120-second timeout. The passing screenshot is
`effect-folio-native-board-local-laser-1793358806949.png`. An earlier run
of the added coordinate assertion timed out; the rerun passed, and the cause
of that first timeout is not confirmed. Real iPad, pen, and assistive
technology acceptance and independent laser tests remain open.

The existing presence and camera suites pass 18 tests with one worker. The
product and Node typechecks and build exit 0. Full typecheck remains blocked
by the listed test fixtures. Source sync exits 2 and lists
`root/{boardLaserView.ts,view.tsx}`, `i18n/native-board/{en,uk}.json`,
`boardToolShortcuts.ts`, and
`native/{canvas,canvasDraw,interaction,keyboardInput,laserInput,laserTrails,model,roomObservers}.ts`;
Astra binds at the end of the stage.


## Existing scene replacement sync observation

The disposable prior-editor fixture opened the native scene file and showed
its frame, rectangle, arrow, image, and background. The server-side Y.Doc did
not receive the replacement before a later shape edit in that fixture. After
the drag, the imported elements and image reached the document. The prior
editor's scene-version barrier may explain the delay; this observation does
not establish the cause or whether every previous element is removed.

Run `effect-folio-react-board-scene-file-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 100-second timeout. Its input is the synthetic file
`effect-folio-native-board-scene-file-1793359327556.excalidraw`. The before
and after screenshots end in `1793359772856.png` and
`1793359772856-after-drag.png`. Native scene import remains open and must
sync the replacement without a second edit.


## Editable scene-file export

The native preview can download an `.excalidraw` scene without loading the
image-export fonts or renderer. The file keeps the board background, visible
elements, bindings, frames, image data, and unknown element fields. It omits
deleted elements and unused files. Export controls and the port reject a
snapshot while an accepted edit, image, text draft, gesture, or mode change
is pending. The existing session check runs immediately before the download.

A disposable Chromium observation checked the JSON, MIME type, filename,
unchanged Y.Doc, and requested assets. Run
`effect-folio-native-board-scene-file-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 120-second timeout. The resulting synthetic scene and screenshot end in
`1793359327556.excalidraw` and `1793359327556.png`. The prior editor opened
that file and a later rectangle drag reached its disposable server; the
separate unedited replacement sync gap is recorded above.

`effect-folio-native-board-scene-guard-observe-2026-10-30.mjs` checks busy
model states, a stale port action, a ready port action, and the retired
download fence. Run it with the same Node flags and a 60-second timeout. Its
first run hit the pinned packages' Node module-order issue; preloading the
element package let the observation run. The first Vitest run found the same
issue in a new product import. That import was removed, and the three focused
suites pass 32 tests with one worker. Product and Node typechecks and build
exit 0; full typecheck remains blocked by the listed fixtures. Source sync
exits 2 for `root/boardExportView.ts`, `i18n/native-board/{en,uk}.json`,
`boardExportPayload.ts`, `exportFilename.ts`, and
`native/{canvasCommands,exportControl,model,port}.ts`.


## React-free theme subscription

The existing color-scheme reader and subscription no longer import React.
The unchanged React hook moved to `diagrams/useScheme.ts`, and its two
product importers use that path directly. Eight existing color-scheme tests
pass, and a source comparison confirms the moved hook is unchanged. Product
and Node typechecks and the build exit 0. Source sync exits 2 for
`diagrams/{BoardCanvas.tsx,colorScheme.ts,useScheme.ts}` and
`theme/Brand.tsx`.

Before the native canvas change, a disposable Chromium observation set the
app to dark theme and found the canvas filter was `none`; the screenshot
`effect-folio-native-board-theme-before-1793360215940.png` shows the white
canvas. Run `effect-folio-native-board-theme-before-observe-2026-10-30.mjs`
from `~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 100-second timeout.


## Native canvas theme

The native canvas follows explicit and system light and dark themes through
the React-free subscription. It uses Excalidraw's canvas filter and its
raster-image compensation. The canvas redraws on a theme change and removes
the observer at retirement. SVG and PNG exports remain light.

A disposable Chromium observation checked explicit and system theme changes,
a raster image, a white PNG export, unchanged Y.Doc content, and no repaint
after identity withdrawal. Its light image pixel was `[200, 50, 50]`, the
dark pixel was `[180, 77, 77]`, and the dark background was `[18, 18, 18]`.
A second observation of the same image in the prior editor produced the same
dark pixel. Run `effect-folio-native-board-theme-after-observe-2026-10-30.mjs`
and `effect-folio-react-board-theme-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and 140- and 120-second timeouts. Screenshots end in
`theme-after-1793360581729.png` and `theme-react-1793360639630.png`; the
synthetic PNG export ends in `theme-export-1793360581729.png`.

The first native observation assumed the filtered pixel would be cyan; that
assumption ignored hue rotation. The rerun compared it with the browser's
actual filter result. The first prior-editor fixture supplied a null icon,
which the root schema rejects; the rerun omitted it. The four focused suites
pass 27 tests with one worker. Product and Node typechecks and build exit 0.
Source sync exits 2 for `native/{canvas,canvasDraw,canvasTheme,paintCanvas}.ts`.

## Reaction controls at the canvas edge

A disposable browser observation selects a rectangle and moves it partly
outside the canvas. The selected rectangle stays visible, but its reaction
button lies beyond the clipped overlay and cannot be reached. Run
`effect-folio-native-board-reaction-edge-before-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 120-second timeout. The screenshot ends in
`reaction-edge-before-1793360921379.png`. BRD-342 records the edge and frame
cases before the fix.

The native reaction button, chips, and picker now stay within the canvas
when their element is partly visible. Frame and viewport clips remove the
controls when the element is fully hidden. A removed focused control returns
focus to the canvas. The picker adapts to narrow canvases and scrolls when
needed. The measurement of all chip rows is grouped before their positions
are updated.

The disposable after-observation covers an edge, a partly clipped frame,
a fully clipped frame, keyboard activation and Escape, focus on removal, and
a narrow viewport. Run `effect-folio-native-board-reaction-edge-after-observe-2026-10-30.mjs`
from `~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 120-second timeout. The screenshot ends in
`reaction-edge-after-1793361212346.png`. Its first focus check exposed the
lost-focus issue and left its awareness timer running; the owned process was
stopped with exit 143, and the observation now cleans up on failure. The
existing reaction browser observation also passes.

The three-corner geometry observation checks 1,000 synthetic scenes per
corner, including rotated frame clips. Run
`effect-folio-native-board-reaction-anchor-observe-2026-10-30.mjs` with the
same Node flags and a 60-second timeout. It finds no escaped anchors or missed
sampled clips. The three focused suites pass 46 tests with one worker. Product
and Node typechecks and build exit 0. Source sync exits 2 and lists
`boardLinkAnchor.ts` and `native/reactions.ts`; Astra binds at stage end.

## Empty-board hint observation

A disposable, empty board reaches the native preview with edit permission,
but it does not show the existing new-board hint. Run
`effect-folio-native-board-hint-before-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 120-second timeout. The screenshot ends in
`hint-before-1793361423318.png`. BRD-343 records initial-scene, permission,
edit, and retirement cases before the fix.

The native preview now shows the localized hint after the first synced scene
is known to be empty and edit permission is available. The first element
change dismisses it for that mount, including when a later undo removes the
element. Reactions, background changes, and presence leave it in place. The
hint cannot be revived by a late initial-scene message.

The disposable English observation covers local and remote edits, undo,
reaction and background changes, viewer permission, a stored tombstone, and
canvas and room continuity. Run `effect-folio-native-board-hint-after-observe-2026-10-30.mjs`
from `~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 120-second timeout. The screenshot ends in
`hint-after-1793361692455.png`. The Ukrainian observation
`effect-folio-native-board-hint-uk-observe-2026-10-30.mjs` also checks
session withdrawal; its screenshot ends in `hint-uk-1793361608320.png`.
`effect-folio-native-board-hint-order-observe-2026-10-30.mjs` checks both
message orders and a duplicate initial message with a 60-second timeout.

The two focused canvas and presence suites pass 18 tests. A separate run
including `board.acceptance.story.test.ts` exits 1 with four stale fixture
failures: three omit `historyRevision`, and one expects a move without its
pointer used for frame membership. Sol owns those tests. Full typecheck
exits 2 for the existing test retarget list; the full output is in
`~/vaults/fleet-memory/features/effect-folio-board-hint-full-typecheck-2026-10-30.txt`. Product and Node
typechecks and build exit 0. Source sync exits 2 for
`root/{boardHintView.ts,view.tsx}`, `i18n/native-board/{en,uk}.json`, and
`native/{canvas,canvasDraw,model}.ts`.

## Transform helper observation

The pinned element package exports a scene transform helper. A synthetic
rectangle resize changed its dimensions and moved a bound arrow endpoint,
without mutating the input scene. Run
`effect-folio-native-board-transform-helper-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. This is a helper observation, not parity evidence.
BRD-344 and BRD-345 record handle, binding, conflict, undo, and retirement
cases before the native transform work.

## Production canvas dependency observation

The production manifest at `df3ceb7a` has a static path from
`src/diagrams/native/canvas.ts` to `index.html`, then to React and ReactDOM.
The shared imports include session-retirement work, the sticky palette, and
tool shortcuts. The earlier isolated bundle observations did not inspect this
Vite graph. Run `effect-folio-native-board-vite-graph-observe-2026-10-30.py`
from `~/vaults/fleet-memory/features/` with `python3 -I`. BRD-346 records the
production chunk boundary before a fix.

The build now puts the shared offline-session, retirement, palette, and
shortcut modules in shared chunks. The native canvas production graph has no
React, ReactDOM, or Excalidraw React editor modules, including its lazy
chunks. Each of the four shared modules has one instance reachable from both
the app and canvas. The app itself still uses React for its islands.

The first general split hid React inside a shared chunk, so chunk names alone
were not a sufficient check. A broad nonrecursive split removed React but
increased the app's static chunk set. A smaller group with a sharing threshold
of two emitted no shared chunk. The synthetic Rolldown observation at
`effect-folio-rolldown-share-count-observe-2026-10-30.mjs` showed that a lazy
consumer did not meet that threshold. Its first version allowed the constant
to be inlined; the recorded version uses shared mutable state. A threshold of
one produces the intended group.

To repeat the module inspection, copy
`~/vaults/fleet-memory/features/effect-folio-board-vite-probe-2026-10-30.ts`
to `web/.codex-board-vite-probe-20261030.ts`, run the Vite build with that
config, and remove the temporary config. Then run
`effect-folio-board-vite-module-graph-2026-10-30.py` and
`effect-folio-board-vite-seams-observe-2026-10-30.py` with `python3 -I`.
The module-aware probe reports 13 static and 19 static-plus-lazy canvas chunks,
no missing module records, and no React or React editor module.

The uncompressed app entry changed from 549,311 to 546,375 bytes; its
per-file gzip size changed from 169,759 to 168,530 bytes. The app's full
static manifest closure changed from 439,791 to 441,175 gzip bytes and from
33 to 35 files. These are one-build artifact counts, not measured network
transfer or load time. The command is
`python3 -I ~/vaults/fleet-memory/features/effect-folio-board-vite-size-observe-2026-10-30.py`.
The baseline and result are `effect-folio-board-vite-before-2026-10-30.json`
and `effect-folio-board-vite-after-2026-10-30.json` in the feature folder.

The native hint and editing, native PNG export, and prior React board each
passed a disposable browser observation under the split. The existing
offline-warmup and collaboration suites pass 29 tests with one worker.
Product and Node typechecks and the normal build exit 0. Full typecheck exits
2 for the recorded test fixtures. Source sync exits 2 for the earlier board
drift; `web/vite.config.ts` is not a bound site. Full app-route, transfer, and
device acceptance remain open.

## Offline warm-up observation

The current warm-up selects the React board entry. The production manifest at
`0cd74c0f` includes the native canvas, but `boardEditorFiles` does not select
it. Run `effect-folio-native-board-warmup-observe-2026-10-30.mjs` from
`~/vaults/fleet-memory/features/` with `node --import tsx --input-type=module`
and a 60-second timeout. This is a manifest observation, not an offline
browser acceptance run.

The native canvas font entry names 231 WOFF2 files totaling 13,046,156 bytes.
Of these, 209 Xiaolai subsets total 12,667,492 bytes; seven default Excalifont
subsets total 64,768 bytes. These are static file sizes from one build, not
measured transfers. Prefetching every font on startup would spend that cost
without regard to the board's text. Prefetching only previously used fonts or
the default font does not cover new offline text in every supported script.
Export-only Noto must remain on demand. BRD-347 records the required behavior;
the choice of coverage and transfer budget remains open.

## Scene and library restoration gap (parked)

The pinned React-free `@excalidraw/element` entry does not export scene or
library restoration. The installed `@excalidraw/excalidraw` package exports
them from its React entry, and its runtime package exports do not expose the
restoration subpath. The installed restoration source has 813 lines and
depends on private modules. The upstream
[utility entry](https://github.com/excalidraw/excalidraw/blob/master/packages/utils/src/index.ts)
exports drawing utilities, not restoration. The existing native preview
therefore does not yet import legacy scene files or libraries.

The recommended route is a published React-free restoration API, with
independent comparisons against the pinned editor. If the operator wants to
proceed before that release, a separately reviewed, licensed extraction of
the pinned restoration code is an option. Import also needs an agreed undo
rule for the board background: current history tracks element changes, while
scene replacement can change the background. Applying the same
unchanged-since rule to that field is the recommendation. The preview stays
in place until import and the other parity cases are complete.

## Toolbar view move

The native toolbar markup now lives in `boardToolsView.ts`. The move keeps the
same controls, attributes, messages, and Mount arguments. Six existing root
acceptance tests and the disposable tool-toggle browser observation pass.
Product and Node typechecks and build exit 0. Source sync exits 2 against
`fb0d9693`; this commit changes the covered sites `root/view.tsx` and
`root/boardToolsView.ts`. The complete drift list is in
`~/vaults/fleet-memory/features/effect-folio-board-tools-view-source-sync-2026-10-30.txt`.

## Native board help

The preview has localized help, the currently supported keyboard shortcuts,
and the existing documentation link. The question-mark key opens help from
the canvas. Escape closes it and returns focus to the help control. The issue
action uses the existing Sotai report host and appears only while reporting is
configured. The report host returns focus to its still-connected origin.
The board lease and route signal fence help actions during retirement.

Product and Node typechecks, the production build, and six existing root
runtime cases exit 0. The root runtime and Sentry replay suites passed 21
cases before the final shortcut-text refinement. The final disposable browser
observation exits 0 for English and Ukrainian, phone width, keyboard and
focus, report availability, report close, and retirement. It sends no report.
The synthetic public-space route returns an intentional 404 during retirement;
the observation records that response and the browser console message. Run
`effect-folio-native-board-help-observe-2026-10-30.mjs` from the feature
folder with `node --import tsx --input-type=module` and a 120-second timeout.

Full `npm run typecheck` exits 2 for the existing test retarget list. The
root scene file exits 1: three cases lack `historyRevision`, and three need
a resolver for `NativeBoardHelp`; one case passes. Sol owns these fixtures.
The output is in `effect-folio-board-help-scene-test-2026-10-30.txt`.

Source sync exits 2 against `fb0d9693`. This change touches covered sites
`app/feedback/reportProblem.tsx`, `app/fk/root/boardHelpMount.ts`,
`boardHelpView.ts`, and `view.tsx`, `app/i18n/native-board/en.json` and
`uk.json`, `diagrams/native/port.ts`, and `styles.css`. The full drift list is
in `~/vaults/fleet-memory/features/effect-folio-board-help-source-sync-2026-10-30.txt`.

## Stage handoff: blocked

The ordinary board route still uses the React editor. The native route remains
the labeled preview. Do not switch the route or delete the React island until
the remaining behavior and independent checks pass. The installed React
package remains as the approved renderer-type stopgap. The upstream issue
draft is `docs/foldkit/board-upstream-types.md`; no issue was filed.

The coordinator has these decisions to resolve together:

1. BRD-328: an accepted action may become inapplicable after a peer deletes
   its target. Retirement Retry then repeats the same failure. Recommend a
   generic conflict notice after admission, while retaining the old document.
   Another option requires confirmation before the action is abandoned. A
   failed text draft or persistence write must never count as an inapplicable
   action. See the retirement observation above.
2. Existing text editing needs a conflict policy for an accepted draft when a
   peer changes the same element. Recommend retaining both versions and
   requesting resolution without moving old-principal data to a new session.
3. Scene and library import need a React-free restoration boundary. Recommend
   a published typed API with independent comparisons against the prior editor.
   An approved licensed extraction of the pinned restoration code is another
   option. Scene replacement also needs a background-color undo rule; recommend
   the same unchanged-since guard as element history.
4. Offline warm-up needs a coverage and transfer budget. Full current canvas
   font coverage contains 13,046,156 uncompressed bytes in 231 assets. Caching
   only default or previously used subsets cannot cover new offline text in
   every supported script. These are static build sizes, not network transfers.
5. Browser clipboard writes cannot be canceled after the browser accepts the
   request. Choose how to handle permission prompts that finish after session
   withdrawal without exposing stale private content.
6. The prior canvas and SVG disagree on nonzero frame rotation. Recommend one
   coherent true-rotation rule, subject to the export-fidelity decision.
7. Full-document board links need a retention gate before navigation. Recommend
   retaining accepted work first, with Retry or Cancel on a retention failure.

Pele diagram conversion still lacks a public editable layout API in the pinned
package. The preview also lacks full selection, style, resize, image, frame,
library, import, clipboard, and diagram parity. These gaps block route takeover.
Independent tests, physical iPad and pen checks, VoiceOver and NVDA checks,
large-board measurements, final transfer measurements, and the end-of-stage
TLA rebind remain open. No broad acceptance is claimed.

Sol's fixture retarget list:

- `web/src/app/fk/root/board.acceptance.scene.test.ts` and
  `board.acceptance.story.test.ts`: add `historyRevision`; resolve current
  board Mounts, including `NativeBoardHelp`; update the move pointer input.
- `web/src/app/fk/root/boardExport.acceptance.scene.test.ts` and root scene
  helpers: resolve the current board Mounts and supply `connectable`.
- `web/src/diagrams/native/cameraMount.acceptance.runtime.test.ts` and
  `canvas.acceptance.runtime.test.ts`: supply `onLink` and `startText` where
  required; pass the accepted input token in the canvas fixture.
- `web/src/diagrams/native/imageInput.acceptance.runtime.test.ts`: use the
  current batch image inputs and preparation interface.
- `web/src/diagrams/BoardCanvas.test.tsx` and `boardStickyNotes.test.ts`:
  import palette exports from `boardStickyPalette.ts`.
- `web/src/diagrams/boardHeading.test.ts`: import moved planning exports
  directly from `boardHeadingPlan.ts`.

The full typecheck output and final source-sync output are in the feature
folder as `effect-folio-board-help-full-typecheck-2026-10-30.txt` and
`effect-folio-board-help-source-sync-2026-10-30.txt`. The source-sync exit 2
is drift, not a passed verification. Astra owns the end-of-stage rebind.

The BRD-284 boundary remains unchanged: after detection, no old-principal
write is sent. The pre-detection cookie race needs a server precondition and
is excluded from this stage. Retiring server recovery remains enabled.

## Operator answers: stage resumed

The operator resolved the stage-end decisions in `60b5f563`. BRD-349 through
BRD-357 record the new rules before implementation. Accepted actions that a
peer invalidates need a conflict notice and old-document retention. Text
conflicts keep the draft and peer version for a user choice. A clipboard
write already issued may finish; no new write starts after retirement.
Rotated frames use the same geometry in canvas and export. Full-document
links wait for retention and offer Retry or Cancel on failure.

The operator approved an MIT-attributed extraction of the pinned editor's
scene and library restoration. Latin, Cyrillic, and Arabic font subsets are
cached for offline use. Other scripts and emoji load online and report
missing glyphs offline. Editable pele diagrams move to a later stage. Finish
import, transforms, styles, clipboard, and route takeover before the ADR 0023
measurements. The renderer-type React package stopgap remains.

The coordinator asked for Sol's fixture handoff. The six scene failures and
full-typecheck retarget list were sent to `foldkit-tests-sol` (`w19X:p5`).
The product author does not edit those tests.
