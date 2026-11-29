# Page index source review at `5a56945`

Reviewed source: `5a569451118ce0c79c87d5f45c8eb1f247478286` (main, 2026-10-29).
This review binds `Protocol = "main"` (`IndexMain.tla`, `IndexRename.tla`) to
the code. Each row
names a code boundary and the model step that stands for it.

## Index writers and model steps

| Code boundary | Model step |
| --- | --- |
| `writePageContent` (`server/content/pageContent.ts:124`): `withTransaction`, `SELECT ... FOR UPDATE`, apply callback, `UPDATE page_content`, COMMIT | `WStart`, `WLockC`, `WCommit` |
| Property saves: the apply callbacks of `rewriteDocFrontmatter`, `rewriteTableFormFrontmatter` and `updateSidecarText` (`server/properties.ts:497`, `:521`, `:545`) call `readDeclaredTypes` (`server/propertyTypes.ts:40`, `server/spaceAppearance.ts:68`) and `storage.requireEntry` (`server/storage.ts:413`) through `query()` | `WPoolRead`: `query()` (`server/db/pool.ts:91`) uses only the authorization or personal transaction client; `withTransaction` (`server/db/pool.ts:126`) does not bind its client, so the call takes a second pool connection while the row lock is held |
| Pool: `new Pool({ connectionString, options })` (`server/db/pool.ts:31`) | `PoolSize`. pg-pool 3.14.0 defaults `max` to 10 and sets no `connectionTimeoutMillis`: a waiter waits forever |
| Collab flush: `persistDoc` commits, then `reindexAfterFlush` (`server/collab.ts:296`, `server/content/indexStamps.ts:22`) | `MRead` onward with `WKind = "flush"`. The catch logs and returns (`indexStamps.ts:24`) |
| `reindexTextPageFromRow` (`server/content/derivedWrites.ts:45`): `readCommittedBody` without a lock (`:48`), autocommit stamp of title, order, status, icon, cover, `updated_at`, search text (`:59`), then `reindexSavedPage` (`:92`) | `MRead` (body and front matter from one read), `MStamp`, then phase 1 and 2 |
| REST and room-body writes: `writeDocBodyIfChanged` (`server/storage.ts:1241`), `editDocBodyWith` and `editDocContentWith` (`server/collab.ts:1796`, `:1848`) call `stampIconCover` and `patchEntryContent` with the body they wrote | `WKind = "rest"`: `MReadFm`, `MStamp` with the caller's body |
| `patchEntryContent` (`server/content/derivedWrites.ts:236`): front matter from a later `readCommittedBody` (`:238`), title and search text from the caller's body (`:241`) | `MReadFm` reads `fm` after the commit; `MStamp` writes `r` |
| `rewriteDocFrontmatter` stamps order, status, icon, cover autocommit (`server/storage.ts:1186`) before `patchEntryContent` | Part of `MStamp` |
| `indexPageMeta` (`server/indexV2/pageMeta.ts:57`): one transaction, `FOR NO KEY UPDATE` on `pages_index`, DELETE and INSERT of own headings, blocks, tags, links (kinds provisional), front matter | `MP1Begin`, `MP1LockI`, `MP1LockL`, `MP1Commit` |
| `reindexSavedPage` (`server/indexV2/store.ts:364`): phase 1, then `resolveLinks(space, {sourceIds: [p], targetIds: [p]})`; errors are logged (`:368`) | `MResRead`, `MResLock`, `MResWrite`; `Fail` |
| `resolveLinks` (`server/indexV2/store.ts:230`): SELECT link rows, SELECT pages and files, `UPDATE page_links` (`:309`), fragment `UPDATE` over own rows and rows `INTO` the page from any space (`:325`), `pg_notify` through `query()` (`:356`) | One resolution statement: snapshot first (`MResRead`), rows locked in one physical order (`PhysOrder`), write. Outside a transaction every statement autocommits |
| Rename and move: `moveContentPaths` (`server/content/moveContent.ts:13`) locks content rows and updates `pages_index`; `rewriteLinksAfterMove` (`server/content/relink.ts:18`) rewrites link sources with `editDocBodyWith` inside the authorization transaction, whose `patchEntryContent` and `indexPageMeta` reuse that client; then `resolveSpaceLinks` inside it (`relink.ts:57`) | `MvLockCa`, `MvLockIa`, `MvLockCs`, `MvLockIs`, `MvLockLs`, `MvResLock`, `MvCommit` |
| Trash: `trashRows` (`server/trash/storeRows.ts:16`) locks every content row, then deletes `pages_index` rows; `trashFolder` (`server/trash/folders.ts:11`) and the page delete (`server/storage.ts:1862`) run `resolveSpaceLinks` inside the transaction | Same lock shape as the rename (content rows, then index and link rows, then the space-wide resolution). Not a separate model actor |
| Snapshot-only writes: `storeClientSnapshot` and `initRoomSnapshot` (`server/content/roomSnapshot.ts:47`, `:90`) write `ydoc` and `updated_at = now()` without bumping `rev` | No step: they change no index input. The design keeps `updated_at` for them (writer inventory) |
| Authorization transaction (`server/authorization/store.ts:113`): in-process tail plus `pg_advisory_xact_lock` | One structural actor at a time (`Mover`) |
| Binary pages: `uploadFilePage`, `replaceBinaryContent` (`server/content/binaryPages.ts:18`, `:46`) and `refreshBinaryIndex` (`server/ocr/store.ts:69`) write title, size and OCR search text under the content lock in the authorization transaction | Outside the race: one transaction. Binary properties follow `stampSidecarWrite` (`server/content/indexStamps.ts:16`) and `reindexSavedPage`, the `prop` writer's index path |

## Abstractions

- A rename does not bump the moved page's text revision in the model. The code
  bumps `page_content.rev` but leaves the body unchanged.
- The kind and fragment updates of one `resolveLinks` call are one statement in
  the model. The code runs them as two statements, which adds interleavings.
  The model therefore under-approximates the races of main.
- The link rows of one source page are one lock. Statements that lock rows of
  several sources lock them in one order (`PhysOrder`). SQL does not enforce
  that order, so the model under-approximates deadlocks between statements. A
  transaction with several statements can hold rows from an earlier statement.
- The main protocol does not model the foreign-key `KEY SHARE` waits of its
  resolution `UPDATE`s. The design protocol models them (`IndexDesign.tla`,
  `IndexDelete.tla`).
- Deletion, restore, copy and import are not separate actors. Their index
  writes follow the same shapes: an autocommit stamp (`upsertPagesIndexRow`,
  `server/content/indexRow.ts:7`; `restoreContentRow`,
  `server/content/pageContent.ts:219`), then `reindexTextPageFromRow`.

## Reviewer findings checked at main

| Finding | At main | Model evidence |
| --- | --- | --- |
| sol-index P1: pool stall through `notifyIndexResolved` in the index transaction | That path does not exist: no advisory lock, and `notifyIndexResolved` runs after phase 1 commits. The model shows only that a REST save and a flush do not stall a pool of 2 without the pooled apply read | `Main-pool-flush.cfg` passes. The same class reproduces at a new site: `findings/pool-stall.cfg` |
| sol-index P2: move and delete against the advisory-lock order | The advisory-lock cycle does not exist. A row-lock cycle exists: the rename's in-transaction index holds `b`'s link rows and its space resolution waits for `a`'s; a flush's resolution statement holds `a`'s and waits for `b`'s. Postgres aborts one | `findings/move-deadlock.cfg` |
| sol-index P2: cross-space fragment deadlock | The reverted cycle needed locks held from the replacement transaction; at main the resolution statements autocommit and hold no earlier lock. The model gives every statement one row order (`PhysOrder`); SQL does not enforce that order (sorting the `unnest` array does not order the locks of `UPDATE ... FROM`), and the model leaves out foreign-key waits of these statements. Two statements with opposite row orders can still deadlock; Postgres then aborts one | `Main-cross-space.cfg` passes |
| sol-index P2: binary property edits do not move `updated_at` | Does not reproduce: `stampSidecarWrite` stamps `updated_at` (`indexStamps.ts:17`) | Source only |
| sol-index P2: binary metadata failures have no retry | Reproduces: `reindexSavedPage` logs and returns, and nothing retries | `findings/abandoned.cfg` |
| sol-index: derived stamps outside one writer (copy, restore, binary title) | Reproduces as a class: every path stamps `pages_index` without a guard | `findings/stale-overwrite.cfg` |
| sol-tasks-final 1: old text gains a newer revision | The revision label is gone. The main form reproduces: one index row pairs text and front matter of different revisions, and it stays | `findings/wrong-pairing.cfg`, `findings/torn-read.cfg` |
| sol-tasks-final 2: metadata stamps bypass the guard | No guard exists. Stamps from an older save overwrite newer ones | `findings/stale-overwrite.cfg` |
| sol-tasks-final 3: link-resolution failure leaves the revision current | No revision exists. A failed resolution leaves provisional link kinds and fragments; nothing retries | `findings/abandoned.cfg` |
| sol-tasks-recheck 2: an older index overwrites a newer REST save | Reproduces | `findings/stale-overwrite.cfg` |
| sol-tasks-recheck 3: failed indexing is abandoned | Reproduces | `findings/abandoned.cfg` |

Two failures are new in this review: `findings/fragment-race.cfg` (a stale
fragment check from a statement snapshot) and `findings/move-lost-resolution.cfg`
(a resolution statement writes the old path back after a rename resolved it).
