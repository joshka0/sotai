# Source review: page index consistency at `4d850cc`

Reviewed source: `4d850ccb6473c76f1b145aa7c5aa8167bd666a2a` (branch
`index-consistency`, ADR 0025 phase 2). Previous sync commit:
`21c2431e4a294bc9742acec458c2b7fcc598e77f`.

## Snapshot-only stores (rule 3a)

The model checked at `21c2431` had `SnapshotMatchesBody == pgDoc = bodyDoc`.
The code breaks it on two paths:

1. `collab.ts:persistDoc`: `storage.getEntry` throws. The room's state is
   stored with `storeUnsavedRoom` (before this branch: `storeSnapshot`, the
   same snapshot-only merge, since the initial release). The save returns
   false and the room retries.
2. `shutdown.ts` step 3: the 10-s budget runs out while a closing room's
   save has not committed. `storeUnsavedRoom` stores its state; rooms then
   save nothing more and the process exits.

Sequence for path 2: a room is open; the user types `e`; shutdown closes
the sockets; the room's save does not commit in time; `storeUnsavedRoom`
locks the row, merges the room into `ydoc` and sets `ydoc_ahead = true`;
COMMIT; the process exits. The snapshot holds `e`; the body does not.

`roomSnapshot.ts:mergeSnapshot` takes the row lock, refuses a deleted page,
merges into the locked snapshot and leaves the body, `rev` and `updated_at`
unchanged. `writePageContent` clears the flag when the write stores a
snapshot built with its body (`ydocAhead = next.ydoc === undefined &&
current.ydocAhead`) and keeps it otherwise. `initRoomSnapshot` returns the
flag, and `bindState` then calls `roomSave.onUpdate()`, so the room's save
commits the stored edits. `restoreContentRow` copies the flag with the
snapshot. `snapshotBody.ts` builds a copy's body from a flagged snapshot.

The lead ruled to restate the invariant (ADR 0025 round 5, 2026-10-30).

| Model | Code |
| --- | --- |
| `ahead` | `page_content.ydoc_ahead` |
| `AheadStore` (`pgDoc' = Merge(pgDoc, roomDoc)`, flag set) | `storeUnsavedRoom` under the row lock |
| `LookupFail`: from `fpc = "lock"`, then retry | `persistDoc` lookup failure, before `writePageContent` |
| `ShutdownStore`: room closes, process ends; the version timer is kept | `shutdown.ts` step 3 |
| `RoomOpenLoad`: `dirty' = ahead` | `bindState` / `initRoomSnapshot` |
| `Commit(..., stores)`: clears the flag when it stores its own snapshot | `writePageContent` (`ydocAhead`) |

Properties:

- `SnapshotMatchesBody == ~ahead => pgDoc = bodyDoc`.
- `SnapshotExtendsBody` (new): the body's items and tombstones are in the
  snapshot.
- `AheadSaved` (new): a flagged page with an open room is saved, unless the
  room ends first (a shutdown). Each later open starts it again.
- `EditCommits` gains one outcome: the edit is held in a flagged snapshot.
  A shutdown with no later open leaves it there; `AheadSaved` covers the
  next open.

New mutants: `snapshot-only-unflagged` (`SnapshotMatchesBody`),
`snapshot-write-keeps-flag` and `flagged-open-clean` (`AheadSaved`). New
instance `MC-ahead.cfg`: a REST PUT, one reopen, two snapshot-only stores.
Every earlier instance keeps `AheadWrites = 0` and adds the two new
properties.

## Other covered changes

| Change | Model effect |
| --- | --- |
| `writePageContent(scope, ...)`: its own transaction, or the caller's authorization client; `apply` reads through that client | Same lock and commit order. Structural writes join the authorization transaction as before (`withTransaction` used to nest into it). Rule 12 holds. |
| `CONTENT_COMMIT` stamps `updated_at` and resets index retry state on every `rev` bump | No body, snapshot, version or lock change. |
| After its own COMMIT a write waits for or schedules the page index (`indexPage.ts`); inside the authorization transaction the index runs after the queue is released | The index locks `page_content` `FOR UPDATE` but writes no body, snapshot, `rev` or version, and never waits for the authorization queue while it holds the row. Outside this model; `tla/page-index/` checks it. |
| `markPageDeleted`, `createContentRow`, `deleteContentRow`, `restoreContentRow`, `moveContentPaths`, `trashRows` take the caller's `Db` | Same transaction as before. |
| Snapshot-only writes no longer set `updated_at` | No model variable. |
| `roomSaveOwner.ts`: `stopRoomSaves`, `closingRoomsSaved`, `unsavedClosingRooms` | Process shutdown: `ShutdownStore`. In one process, close and retry are unchanged. |
| `PUT /api/pages/:id` moves to `pagePutRoute.ts`; `editDocBody` to `content/docBodySave.ts` | Still `writeDocBodyIfChanged`, then `writePageContent` with `mergeLiveSnapshot` (rule 13) and the explicit version (rule 6). |
| `finishOcrJob` bumps `rev` with no version; `replaceBinaryContent` | Binary pages; `tla/pdf-ocr/` checks OCR. |
| `db/pool.ts`: `withTransaction` does not nest; checkout times out after 5 s | A failed write is `FlushFail` or a refused request. |

Coverage adds `pagePutRoute.ts`, `content/docBodySave.ts`,
`content/savedPage.ts`, `content/snapshotBody.ts`, `shutdown.ts`,
`indexV2/indexPage.ts` and migration 063, and drops the deleted
`content/indexStamps.ts`.
