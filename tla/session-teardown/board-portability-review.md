# Board portability follow-up binding

Reviewed product: `fb0d969383b87ff1d1d46a099d0f76160aa77246`.
React-hook extraction: `bdd7a909b004af8f36f5b276f144ac9f1468b7ab`.
Helper pin change: `835cf7bf118c9cb7b157736d0227d7eb382ff948`.
Initial board room review: `61e87e347081dc7a9cfd8c77b784a277f96a69bf`.
Last accepted source binding: `a7a94286008fd0691fbbe48484819b739d96f6fd`.

## Result

These follow-up changes landed during the initial board rebind. They keep
the existing teardown properties. The helper package pins change without
changing any session dependency. The React hooks move out of two persistent
registries, while the registries, snapshots, listeners, and unsubscribe
functions remain. No mapped product counterexample was found.

The [initial board review](board-room-review.md) covers the first six paths.
This review covers two revised package files and eight hook or consumer
paths. The later selection extraction below adds one new path. Together the
reviews cover all fifteen changed product paths from the last accepted binding. The original 51 anchors and both board-room anchors stay
unchanged. One new anchor binds the extracted React subscription adapter.
All 54 source sites are bound, with no TODO.

## Every follow-up path

| Path | Change and binding result |
|---|---|
| `package.json` | Pins common, element, and math to `0.18.0-7f66e1f`; removes the direct fractional-indexing package. The current product has no direct import of these helpers. |
| `package-lock.json` | Resolves the revised three helpers, removes fractional-indexing and tinycolor2, and adds optional development dependency `@emnapi/wasi-threads` 1.2.3. The existing session and board runtime entries remain unchanged. |
| `web/src/app/offline/dirtyDocs.ts` | Removes only the React import and `useDirtyDocs` wrapper. Persistence, write tracking, registry state, stable snapshot, and listener disposal are unchanged. |
| `web/src/app/offline/localPages.ts` | Removes only the React import and two hook wrappers. Page storage, ID handoff, stable snapshots, and listeners are unchanged. |
| `web/src/app/offline/react.ts` | Holds the same three `useSyncExternalStore` wrappers. They call the same subscriptions and stable snapshot getters. |
| `web/src/app/fk/shell/HeaderProjection.tsx` | Retargets only the `useIsLocalPage` import. Its generation and route checks are unchanged. |
| `web/src/app/header/ConnectivityIndicator.tsx` | Retargets only the two registry hook imports. Retry, discard, and sync actions are unchanged. |
| `web/src/app/routes/PageContent.tsx` | Separates the local-page hook import from the existing handoff import. The board owner and callback behavior are unchanged. |
| `web/src/app/sidebar/PageTree.tsx` | Retargets only the local-pages hook import. Its current query and tree owner remain. |
| `web/src/app/sidebar/TreeRow.tsx` | Retargets only the local-page hook import. Creation, discard, and manual retry paths are unchanged. |

The revised lockfile keeps identical entries for React 19.2.8, React DOM
19.2.8, Foldkit 0.168.0, Yjs 13.6.32, y-websocket 2.1.0, y-indexeddb 9.0.12,
React Query 5.101.4, Excalidraw 0.18.1, and Pele 1.7.0. The helper format
and arrow-binding compatibility checks belong to the board acceptance work;
this review does not claim them as session evidence.

## Subscription identity and release

`offline/react.ts:5` calls `useSyncExternalStore` with
`subscribeLocalPages`, `listLocalPages`, and `listLocalPages`.
The no-argument getter returns the existing cached snapshot
(`localPages.ts:94`); it does not build a new array on each read.
The earlier wrapper returned that same snapshot directly.

`useDirtyDocs` passes `listDirtyDocs`, which returns the same cached
snapshot (`dirtyDocs.ts:83`). `useIsLocalPage` keeps the same boolean getter
and the same false server snapshot. Both registry subscription functions
still add the listener and return a function that removes it.

The wrapper module creates no store, request, timer, provider, document,
or independent lifetime. React still owns subscription cleanup within the
same private island. No persistence registry is replaced or cleared as a
side effect of this extraction. `PendingEditsSurviveTeardown`, readiness,
closure retries, and the admission barrier retain the original mapping.

The room's late-ready cancellation, provider disposal order, and private
Y.Doc finalization remain as reviewed at `61e87e34`. The room helper still
has only its retained React caller. This checkpoint does not certify a
later native canvas Mount.

## Pure selection extraction

Commit `0eccb7a659b70d527a20c7502cf622e546721863` changes three paths:

- `web/src/diagrams/boardSelection.ts` receives the selection-state type and pure `selectionIsIdle` predicate.
- `web/src/diagrams/reactionsModel.ts` imports that predicate and type instead of defining them.
- `web/src/diagrams/boardHeading.ts` imports the same predicate directly from the new pure module.

The function body is byte-identical after the type-name substitution from
`ReactionSelectionState` to `SelectionState`. It creates no resource,
callback, request, timer, or store. The two consumers keep the same call.
No new session boundary or named owner is needed. All 54 existing source
anchors remain unchanged. This review establishes the unchanged teardown
mapping; the selection decision itself belongs to board feature validation.

## Drawing dependency pin

Commit `fb0d969383b87ff1d1d46a099d0f76160aa77246` changes only the two
package files. It adds a direct Rough.js 4.6.4 dependency. That version and
its transitive package contents were already locked. All changed non-root
lockfile entries differ only by removal of `dev: true`; no resolved version,
integrity, or dependency map changes. This adds no product caller or resource
owner. The current source mapping and all 54 anchors remain unchanged.

## Binding and evidence

New anchor: `OFFLINE_REACT_SUBSCRIPTION_SITE` at
`web/src/app/offline/react.ts:5`. The source guard requires this anchor in
addition to every earlier site. Product coverage and test exclusions stay
unchanged. No model, property, fairness assumption, bound, witness, or
mutant changes. The complete gate remains five models, 27 invariants,
four temporal properties, ten witnesses, and 42 mutants with one worker.

The initial full baseline passed every model obligation and exited 2 for
source drift. The intermediate source-only check also returned 2 when these
follow-up edits appeared; that result was not treated as acceptance. The
final receipt under `receipts/board-room-rebind/` records the synchronized
run against this committed checkpoint and all exact inputs.

This is source and bounded formal evidence. It does not execute a browser,
IndexedDB race, application build, or board rendering/geometry acceptance.
The previous model limits remain unchanged. No product or test file is
changed by this verification task.
