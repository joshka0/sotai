# Foldkit stage 3B test retarget

Topic: `effect-folio-foldkit-frontend`

Product baseline: `2e9f89a7`. This change touches tests and fixtures only.
All original tests remain. The 59 failing root scenes now use the new shell
publication shape. All 72 root scenes pass.

## Setup and assertion ledger

| Paths under `web/src/app/` | Former owner or setup | Current owner and preserved assertions |
|---|---|---|
| `fk/root/acceptance.steps.ts` | Island inputs omit shell state. | Add `model.shell`. Keep every route, locale, navigation, child and publication assertion. |
| `fk/root/auth.scene.test.ts` | Expected session publications omit the shell reset sequences. | Include the new presence and rename reset fields. Keep exact release, observer, replacement navigation, dialog removal and private-row assertions. |
| `fk/root/bridge.runtime.test.ts` | Snapshot equality predates shell targets. | Assert all new targets are null as well as every former snapshot field. Keep stale release and publication guards. |
| `Shell.headerButtons.test.tsx` | Removed React Shell and Header own metadata and actions. | Use the shipped publisher, native header, root update, bridge and retained ReactIslands. Keep all five repeated-page and exact action-count regressions. |
| `share/ShareButton.boardRepro.test.tsx` | Removed React Shell drives ShareButton and Menu. | Use the same native fixture with retained actions. Keep all loading, single-panel, late-data, page-remount and unrelated-update assertions. |
| `header/Breadcrumbs.nav.test.tsx` | Removed React Breadcrumbs owns context and navigation. | Use HeaderProjection, native header and shipped ResolveAncestor/Navigate commands. Keep directory resolve, paired-page title, 404 fallback, localized 403 and unchanged-route assertions. |
| `header/Breadcrumbs.layout.test.tsx` | Removed React Breadcrumbs produces the flex frame. | Inspect the native breadcrumb DOM. Keep every flex basis, shrink, clipping, ancestor and accessible-home assertion. This remains a CSS contract check; browser geometry is separate. |
| `header/Breadcrumbs.test.ts` | Removed Breadcrumbs exports humanize and rename decision. | Import native humanize. Drive StartRename, EditRename and CommitRename in the shipped shell reducer. Keep every exact result for trimmed, unchanged, blank and internal-whitespace drafts. |
| `header/PagePresence.test.tsx` | Removed React presence component renders into an empty container. | Use the native trigger, panel, root update and close command. Replace empty container HTML with no trigger and no person text; the native runtime requires an inert host. Keep badge, people, username, local label, accessible summary, hover, delayed close and focus assertions. |
| `files/replaceFile.dom.test.tsx` | Removed Header owns file controls. | Render retained DesktopPageActions and MobilePageActions. Keep permissions, supported file types, ordinary-page exclusion, upload, Undo, tree refresh, drop and cancellation assertions. |
| `public/PublicSiteRoutes.test.tsx` | IslandRoute takes route only. | Supply empty shell state and targets without enabling a private shell. Keep all host/path public routing, query, stable view and layout assertions. |
| `routes/PageContent.noAccess.test.tsx` | Mock targets removed Shell metadata export. | Target the current pageMetadata publisher. Keep the separate 404 and two 403 results. |

`fk/shell/retarget.steps.tsx` is a test adapter. It mounts the shipped native
header and presence views, executes the shipped root update and commands,
and shares the existing React provider tree with retained feature islands.
Its no-op session observer and retirement service do not prove session
teardown. Stage 3B acceptance checks the complete root separately.
No compatibility path or hook is added to product code.

The product commits delete React owners, not these test files. The seven
broken owner imports above are all mapped to their shipped replacements.
The retarget baseline has 101 items, including additions 99–101.
The later [acceptance map](stage3b-acceptance.md) includes all 104 current items.

## Fixture diagnosis and bounded runs

One mixed 90-second run exits 124 after 14 checks. The remaining root files
pass alone, each with a 27.27-second import and millisecond test bodies.
No standalone test hangs. This is a mixed-run import budget, not a pending
product retirement, close or join.

The first header run has five PASS and three fixture failures. The fixture
reads before native publication. Adding a publication wait reveals two
nested-act failures: an outer async `act` waits for an inner `renderWith`,
which waits for a React commit that the outer callback prevents.
A disposable probe confirms deferred commit until the callback returns.
The fixture removes the redundant outer `act`; every original assertion
remains. The final header run has eight PASS and zero failures.
The probe is retained as an ignored `.probe.tsx` artifact, outside test discovery.

## Verification

Final unique result: **126 PASS, zero failed tests**. The count includes all
72 original root scenes. `npm run typecheck` exits 0. Each test run uses
`--maxWorkers=1 --testTimeout=5000` and an outer deadline of 45–90 seconds.
The type check has a 120-second outer deadline.

The [machine receipt](stage3b-retarget.receipt.json) records file-set results,
exit codes, earlier fixture failures, the one budget timeout and log hashes.
The [raw log archive](receipts/stage3b-retarget-2e9f89a7.tar.gz) keeps all
outputs and the diagnostic probe. No Docker or browser run occurs here.
Astra's TLA files remain outside this commit.


## Native-frame withdrawal fixture

At `5cece6f9`, withdrawal belongs to `NativeShellFrame`. The only production
`headerView` call is inside that frame in `fk/root/view.tsx:169`.
The acceptance fixture had rendered the header without that owner.

| Old setup/assertion | New setup/assertion |
|---|---|
| `mountHeaderSurface` renders `headerView` alone; the private breadcrumb must become hidden synchronously on withdrawal. | `mountNativeRoot` executes the complete production native view and frame mount. The exact private-breadcrumb visibility assertion is unchanged. |
| Full-root jsdom lacks `matchMedia`; sidebar stars use an obsolete response shape. | Add only the missing media environment API and the current `{ spaces: [], pages: [] }` fixture. Real root logout, 401 and replacement assertions use shipped owners. |

The full-root retirement and deferred-island cases now execute. All four pass.
No product path bypasses the native frame. Delayed old mounts, frame release
and all eleven shell-slot releases cannot change a live replacement.
