# Stage 3B native shell withdrawal fix binding

Topic: `effect-folio-foldkit-frontend`

Reviewed product: `a7a94286008fd0691fbbe48484819b739d96f6fd`.
Native withdrawal fix: `5cece6f9af2d0864a5a3ebfb0b67147aa169a592`.
Previous accepted binding: `020a8b6504b75dabfadd6f716661df03efe37eea`.
F01 was found at `2e9f89a7a0869cd11c2e9c8a88e1208432f57949`.

## Review result

The native frame now participates in synchronous retirement. Source review
and the bridge/DOM diagnostic close F01 at that boundary. The full application
and browser acceptance remain separate. No model property, bound, fairness
assumption, witness, or mutant changed.

The [initial Stage 3B review](stage3b-review.md) covers the 38 product paths.
The withdrawal fix changes three covered product files: `root/bridge.ts`,
`root/program.tsx`, and `root/view.tsx`. The later `a7a94286` changes
`root/ReactIsland.tsx` and `root/islandRoute.tsx` to defer imports. This review
traces all five files and the installed DOM-property and hidden-style behavior
they require. Test support is audited separately below.

Forty existing source anchors stay unchanged. Five moved anchors now point
to the current code. Six added anchors record frame ownership, its lease,
the document-title guards, and deferred imports. All 51 sites are bound;
no TODO remains.
`stage3b-fix-binding-audit.json` records each moved and added site.

## Frame ownership and withdrawal

| Source | Binding result |
|---|---|
| `web/src/app/fk/root/view.tsx:83` | `NativeShellFrame` acquires `bridge.attachShellFrame` with its captured generation and shell lifetime. The finalizer releases that lease. |
| `web/src/app/fk/root/view.tsx:158` | The native frame starts with `Hidden(true)`. A late mount cannot expose its private children before the owner accepts it. |
| `web/src/app/fk/root/bridge.ts:177` | Reveal requires a matching authenticated publication, generation, shell lifetime, and current shell. |
| `web/src/app/fk/root/bridge.ts:186` | Frame registration hides a replaced element and assigns a new lease. A stale finalizer cannot hide or clear the current lease on a reused element. |
| `web/src/app/fk/root/bridge.ts:269` | Retirement hides the matching frame synchronously and drops its handle before React target withdrawal. A stale generation cannot overwrite the current retirement marker. |
| `web/src/app/fk/root/bridge.ts:338` | Root disposal hides any owned native frame before clearing the bridge. |

The new frame is a native DOM owner, not a second application React root.
It maps to the existing private-output withdrawal and stale-release rules.
Retirement does not await a queued Foldkit update or a Mount finalizer before
hiding the frame. Retention, persistence recovery, widget release, offline
join, auth reread, and next-principal admission are unchanged.

The installed Foldkit `Hidden` attribute sets the DOM `hidden` property.
Its `propsModule` writes that property only when its virtual value or ownership
changes. An unchanged virtual `Hidden(true)` therefore preserves both an
active frame revealed by its owner and a retired frame hidden by withdrawal.
The installed Tailwind preflight uses `display: none !important` for hidden
elements, so the frame's `flex` utility does not override it. These dependency
files and the product lockfile are hashed in the diagnostic manifest.

## Document title

`root/program.tsx:51` resets the title to the brand in the synchronous
withdrawal callback, only for the current generation. `root/view.tsx:177`
also returns the brand for a model whose session generation has retired.
A queued view using that retired model cannot restore its private page title.
These two sites are source-reviewed; the bridge fixture does not instantiate
the full application program or its document-title pipeline.

## Diagnostic and unchanged failure condition

Command: `node --import tsx tla/session-teardown/diagnostics/stage3b-fix/native-withdrawal.mjs`.

The diagnostic uses the real bridge, session methods, and Foldkit DOM-property
updater. Its DOM fixture follows the fixed view: it starts hidden and calls
the same `attachShellFrame` owner used by the shipped Mount. It verifies that
the frame becomes visible before retirement, so hiding cannot pass vacuously.
It also applies the installed hidden CSS rule and a flex utility to the fixture.

The F01 failure condition is unchanged from the earlier diagnostic: retirement
succeeds, the original session is no longer current, React targets clear, and
an old connected native header remains unhidden with private title content.
At this fix, the native header has a hidden ancestor immediately after
retirement. Its hidden text can remain until physical disposal; no deletion
or early document destruction was introduced to satisfy the check.

Sixteen checks pass, including:

- Hidden initial frame and publication-gated reveal.
- An active visible frame before retirement.
- Synchronous withdrawal with no Foldkit render-queue step.
- Refusal of late old mounts and publications.
- Correct handling of unchanged virtual hidden properties.
- Old lease cleanup preserving the active successor.
- Stale withdrawal preserving the successor's retirement marker.
- Root disposal hiding its native frame.

The diagnostic does not run the full root, browser paint, focus behavior, or
the release/admission protocol. Its successor setup assumes the existing
release barrier has completed. Those limits are explicit in the script and
receipt. Independent full-root logout, 401, and replacement checks remain
necessary for application acceptance.

The historical DOM diagnostic remains pinned to the failing source. It is
not silently retargeted to the new owner. The original TLA counterexample is
also preserved: the bad withdrawal action still violates
`PrivateIslandsAreCurrent` with exit 12, while the required action passes
with exit 0. The fixed source now maps to the required action.

## Gate and coverage

The main gate retains all five models, 27 invariants, four temporal properties,
ten witnesses, and 42 mutants. The source marker advances only to the reviewed
product commit including `a7a94286`. Product coverage and previous test
exclusions remain unchanged. The exact `fk/shell/native-runtime.steps.ts`
helper is added to the support list after auditing its sole test importer.

This task changes only verification artifacts. Product files, Sol's tests,
working documentation, and temporary product configs remain untouched. The
receipt records the full gate, the diagnostic, both withdrawal controls,
input hashes, and cleanup. Passing these checks does not certify every
Stage 3B UI case, Yjs content, browser storage behavior, or the earlier
memory-only recovery and widget Reload exclusions.


## Deferred island imports

`a7a94286` changes only two covered product files. `ReactIsland.tsx:28`
creates stable lazy component types for AuthProvider and AssistantHost.
Its existing QueryClientProvider is still keyed by identity generation, and
SessionLease still surrounds the content above the nested Suspense boundary.
The fallback contains translated loading text, not private page data.

`islandRoute.tsx:9` defers the existing retained route modules. The route
switch, props, and private/public classification remain. The space fallback
uses the current content slot when available. Native frame retirement still
hides that slot's ancestor synchronously. Metadata, navigation, and shell
callbacks retain their generation and route lifetime checks.

AuthProvider still reads the root session projection. Retiring and failed
release phases render the gate and do not admit its private children. The
lazy module definitions do not add a session fetch, query client, React root,
or resource owner. A module download is not a teardown acknowledgement and
adds no fairness assumption. Resolution can only render through the surviving
React tree; the generation key and private projection remain its boundary.
The model continues to treat a later old callback as ineligible.
The retirement failure view remains in the eager root module, outside the
private Suspense branch. A pending private module download therefore does
not become a prerequisite for showing Retry or Reload.

These are source-reviewed ownership facts, not a new model of React's module
loader. This task does not measure import time or bundle size. Full-root
acceptance must cover delayed chunk success/failure during logout, 401, and
replacement, as well as provider context in the retained features.

## Concurrent test support

`web/src/app/fk/shell/native-runtime.steps.ts` imports the existing acceptance
fixtures and provides a test runtime. Its sole importer is
`web/src/app/fk/shell/retirement.acceptance.runtime.test.ts`. The helper joins
the exact support-file exclusion list. Product files remain strict and no
`*.steps.*` wildcard is added. Sol's test and fixture files are not edited.
