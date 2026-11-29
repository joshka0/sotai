# Board room extraction source review

Reviewed product: `61e87e347081dc7a9cfd8c77b784a277f96a69bf`.
Dependency and geometry change: `1c848813cd5a91fd3ab92a37148696882e76a3d9`.
Previous binding: `a7a94286008fd0691fbbe48484819b739d96f6fd`.

## Result

All six covered product changes preserve the existing session teardown
mapping. No mapped counterexample was found. The room owner moves into
`boardRoom.ts`; the current React hook still acquires and closes it within
the same island lifetime. Two new source anchors bind that owner and caller.
All 51 earlier anchor lines remain unchanged. All 53 sites are bound, with
no TODO. No model action, invariant, temporal property, fairness assumption,
bound, witness, or mutant changes.

The unchanged full baseline passes all five models, ten witnesses, and
42 mutants, then exits 2 only for these six paths. The synchronized run
and exact inputs are retained under `receipts/board-room-rebind/`.

## Every changed product path

| Path | Change | Session teardown result |
|---|---|---|
| `package.json` | Pins four direct Excalidraw helper packages and Pele 1.7.0. | No session owner or teardown command changes. The current product has no direct import of the four new helper packages. |
| `package-lock.json` | Adds the four helper packages and tinycolor2. | The resolved Pele entry was already 1.7.0. React, React DOM, Foldkit, Yjs, y-websocket, y-indexeddb, React Query, and the existing Excalidraw runtime entries are byte-identical. |
| `web/src/diagrams/boardHeading.ts` | Checks that the conversion template is text, gives it an explicit type, and retains the source angle for both results. | A synchronous scene operation changes. It adds no callback, private cache, socket, persistence handle, or lifetime. Geometry correctness remains outside this model. |
| `web/src/diagrams/reactionsModel.ts` | Accepts a numeric angle in the bounds helper's type. | The emitted calculation is unchanged. No lifetime or asynchronous step changes. |
| `web/src/diagrams/boardCollab.ts` | Delegates room creation and close to `openBoardRoom`. | The same effect dependencies, identity and space refs, state publication, and cleanup owner remain. |
| `web/src/diagrams/boardRoom.ts` | Extracts the Y.Doc, provider, offline attachment, readiness callback, and close function. | The original ordering and ownership remain. Close gains an idempotence guard. |

The dependency pin adds `@excalidraw/common`, `@excalidraw/element`,
`@excalidraw/fractional-indexing`, and `@excalidraw/math` at
`0.18.0-17d8904`, with tinycolor2 1.6.0. It does not replace the existing
Excalidraw 0.18.1 runtime. This review checks the resolved source inputs;
it does not measure bundles, review licenses, or certify rendering behavior.

## Room ownership and readiness

`boardCollab.ts:122` is the only production call to `openBoardRoom` at the
reviewed commit. It passes the existing page ID, collaboration URL, share
params, identity ref, space ref, and state setter. The effect still depends
on page ID, collaboration URL, and share token. An empty page ID still
opens no room. The room's user getter still reads the current identity ref.

`boardRoom.ts:35` creates one document and one provider. The resync interval
remains 10,000 ms. A shared room connects directly and creates no offline
owner. A private room starts with `connect: false` and calls the same
`attachOfflineSession` implementation with kind `board`.

`boardRoom.ts:58` waits for `offline.ready` before publishing the private
session. Its callback checks `cancelled`. Close sets that flag before
storage or provider disposal, so readiness after close cannot publish the
old room. The hook clears its state immediately before invoking close.
Those two synchronous operations introduce no await or promise-job boundary;
the earlier inline code set cancellation immediately before clearing state.
The existing assumption that synchronous cleanup returns normally remains.

The unchanged offline owner checks `disposed` after both initial waits
(`collabOffline.ts:269` and `:275`) and cannot connect a disposed provider.
Its local-page load still needs the existing storage-settlement assumption.
The extraction adds no new timer or fairness assumption.

## Disposal, retention, and admission

The close function at `boardRoom.ts:66` is idempotent. Its first call:

1. Marks the room cancelled.
2. Calls `offline.dispose()` while the provider's acknowledgement state remains available.
3. Clears the cursor and destroys the provider.
4. Destroys the document directly only when no offline owner exists.

For a private room, document destruction stays with the offline owner.
`collabOffline.ts:302` joins readiness, `:332` and `:340` close retained
storage, and `:342` registers the closure's finalizer. `trackClosure` at
line 119 runs that finalizer only after every required task succeeds.
A rejected close retains the closure for retry; it does not destroy the
private document or satisfy admission. The persistence recovery code is
unchanged. Shared rooms keep their direct document destruction path.

A void room close is not a storage-completion acknowledgement. The existing
`SessionResources.release` first waits for React island release at line 167,
then widgets, other activity, offline closures at line 170, and persistence
closures at line 171. The delayed island acknowledgement at line 122 follows
effect cleanup. The extraction does not move admission before these joins.

The current route remains `PageView` / `PageContent` / `BoardEditor` /
`BoardCanvas` / `useBoardCollabSession`. `BoardEditor.tsx:56` retains its page
or share-token key. `ReactIsland.tsx:211` retains the generation-keyed query
provider and SessionLease. `SessionResources.retireNow` still withdraws
private output before asynchronous cleanup. Root remount, sign-out, invite,
cache, and next-principal admission paths do not change.

This commit contains the extracted room owner and its retained React caller.
It does not contain or certify the later native board canvas Mount.

## Model mapping

| Boundary | Existing obligations |
|---|---|
| Private React owner and withdrawal | `PrivateIslandsAreCurrent`; physical release remains inside the existing island barrier. |
| Close before late readiness | `ReadinessSettles` under the unchanged initial-load assumption; the old room callback is suppressed. |
| Private document owned by persistence closure | `CloseKeepsRecovery`, `PendingEditsSurviveTeardown`, `AdmissionAfterRetention`. |
| Storage joins after island cleanup | `CompletedReleaseJoinsCleanup`, `OfflineJoinedBeforeAdmission`, and `RetirementSettles`. |
| Single room close | An idempotent concrete close preserves the existing release protocol; it adds no admission or retry action. |
| Other callbacks, caches, offline UI, widgets, remounts and invite races | Their source owners and model obligations remain unchanged. |

New anchors:

- `BOARD_ROOM_LIFETIME_SITE`: `web/src/diagrams/boardRoom.ts:35`.
- `BOARD_ROOM_REACT_OWNER_SITE`: `web/src/diagrams/boardCollab.ts:122`.

`board-room-binding-audit.json` records both anchors and the unchanged
resolved session dependencies. The source guard retains every old binding,
its complete product coverage, and the approved test exclusions. It now
requires these two anchors as well.

## Evidence limits

This is a source review plus the existing bounded TLA gate. It does not run
a browser or a real storage race. It does not verify board geometry, Yjs
content, drawing tools, rendering, or all behaviors of a newly installed
library. The model's documented recovery, widget Reload, and browser
visibility limits remain. No product or application test file is edited.
