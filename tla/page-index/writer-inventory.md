# Page index writer inventory at `5a56945`

ADR 0025 R1 needs every writer of page content and every writer of a
`pages_index` column. This file lists them at `5a56945` and gives the phase 2
rule for each. Line numbers are at `5a56945`.

## Columns of `pages_index`

| Class | Columns | Owner in phase 2 |
| --- | --- | --- |
| Identity | `id`, `space_slug`, `path`, `kind`, `is_index` | Structural writers (create, move, rename, delete, restore, copy, binary replace), in the authorization transaction, under the content row lock |
| Authoritative, index-only | `sort_order` and `icon` of base, PDF and Office pages; `file_mtime` of PDF and Office pages | Their setters, under the content row lock. `indexPage` never writes them |
| Derived | `title`, `plain_text`, `tsv`, `updated_at`, `frontmatter`, `meta_version`; `sort_order`, `status`, `icon`, `cover` of doc, board, table and form pages; `file_size` of PDF and Office pages (from the asset row); own `page_headings`, `page_blocks`, `page_tags`, `page_links` rows | `indexPage` only, under R1 |

`updated_at` is the content modification time: `indexPage` copies
`page_content.updated_at`. Every write that bumps `rev` for a content change
stamps that column under the row lock as
`GREATEST(updated_at, clock_timestamp())`, so it never decreases. Today it is
`now()`, the transaction start time (`pageContent.ts:149`).

A new `pages_index` row (create, copy, restore, upload) gets its identity,
its authoritative fields and a placeholder `title` (the path stem; the column
is `NOT NULL`) in the transaction that creates the content row. `indexed_rev`
stays 0, so the page is dirty and `indexPage` fills the derived columns.

## Content writers

Every content commit bumps `page_content.rev`. The page is then dirty
(`indexed_rev < rev`) with no further code. The owner of the commit calls
`indexPage` after it (R4); the sweeper covers any owner that does not.

| Writer | Source | Index after commit today | Phase 2 |
| --- | --- | --- | --- |
| Collab flush, doc | `collab.ts:296` | `reindexAfterFlush` | schedule `indexPage`, do not await |
| Collab flush, table room | `tablePersist.ts:98` `persistTableDoc` | none | schedule `indexPage` |
| Collab flush, board room | `collab.ts:255` `persistBoardDoc` | none | schedule `indexPage` |
| Board scene by tool | `boardPersist.ts:38` | none | await `indexPage` (MCP) |
| `writeDocBodyIfChanged` | `storage.ts:1241` | `stampIconCover`, `patchEntryContent` | await `indexPage`; remove the stamps |
| `editDocBodyWith`, `editDocContentWith` | `collab.ts:1796`, `:1848` | `stampIconCover`, `patchEntryContent` | remove the stamps; the caller indexes |
| `rewriteDocFrontmatter` | `storage.ts:1186` | stamp order/status/icon/cover, `patchEntryContent` | remove the stamps |
| `rewriteTableFormFrontmatter` | `storage.ts:1221` | stamp `updated_at`, `reindexSavedPage` | remove the stamps |
| `updateSidecarText` (board, PDF, Office, base properties) | `propsSidecar.ts:20`, `properties.ts:561` | `stampSidecarWrite` | remove the stamps |
| `writeBaseRaw` | `storage.ts:1037` | stamp `updated_at` | remove the stamp |
| `writeBoardSvg` | `storage.ts:1298` | stamp `updated_at` | remove the stamp |
| `writeTableDoc` | `storage.ts:1345` | stamp title, search text | remove the stamp |
| `setBoardTitle` | `storage.ts:1381` | stamp title, `updated_at` | remove the stamp |
| `writeFormDoc` | `storage.ts:1447` | stamp title, search text | remove the stamp |
| `updateTableDoc` | `derivedWrites.ts:196` | stamp title, search text | remove the stamp |
| `restoreFormWhole`, `restoreBaseWhole`, room restores | `derivedWrites.ts:219`, `:231`; `restoreRoom.ts:45`, `:74`, `:100` | `reindexTextPageFromRow` | `indexPage` |
| Doc, board, table, form order and icon | `pageOrderIcon.ts:14`–`:139` | body write, then stamp (`:29`, `:43`, `:66`, `:89`, `:107`, `:118`, `:128`, `:139`) | remove the stamps |
| Tag rename | `tags/rename.ts:158` | `stampSidecarWrite` | remove the stamp |
| Table or form property save | `propertiesNonDoc/tablesForms.ts:71` | `file_mtime = NULL`, reindex | remove both |
| Link rewrites in a rename or move | `relink.ts:53`, `:88` | in-transaction index | none inside; the route indexes after the transaction |
| Create text pages | `newTextPages.ts:29` | `reindexTextPageFromRow`, `resolveLinks` | identity row only; then `indexPage` |
| Copy | `storage.ts:1617`, `indexRow.ts:16` | full upsert, `reindexTextPageFromRow`, `resolveSpaceLinks` | identity and authoritative fields; bump generations; `indexPage` |
| Trash restore | `restoreRows.ts:31`, `pageContent.ts:219` | identity, metadata, `reindexTextPageFromRow` | identity and authoritative fields; bump generations; `indexPage` |
| Move, rename | `moveContent.ts:23` | path, `title`, `updated_at` | path only; bump generations |
| Trash | `storeRows.ts:16`–`:23` | delete rows, `resolveSpaceLinks` | delete rows; bump generations |
| Binary upload | `binaryPages.ts:26` | full row | identity, `file_mtime`; `indexPage` |
| Binary replace | `binaryPages.ts:63` | path, kind, title, size, `refreshBinaryIndex` | identity, `file_mtime`; bump generations on a path change; `indexPage` |
| OCR finish | `ocr/store.ts:82` | `refreshBinaryIndex` under the content lock | under the content row lock: check the blob, write `page_ocr`, bump `rev` (no version, `updated_at` kept); `indexPage` after commit; remove `refreshBinaryIndex` |
| Import commit | `markdownImport/commit.ts` | through `createPage` | as create |

## Snapshot-only writers

These write the Yjs snapshot and `updated_at = now()` without bumping `rev`.
A clean page then gets a new content timestamp that nothing copies into the
index.

| Writer | Source | Phase 2 |
| --- | --- | --- |
| `storeClientSnapshot` | `content/roomSnapshot.ts:47` | write `ydoc` only; keep `updated_at`; take a `Db` when it joins an outer transaction |
| `initRoomSnapshot` | `content/roomSnapshot.ts:90` | write `ydoc` only; keep `updated_at`; take a `Db` |

## Index-only setters

| Setter | Source | Today | Phase 2 |
| --- | --- | --- | --- |
| `setBinaryPageOrder`, `setBinaryPageIcon` (PDF, Office, base) | `pageOrderIcon.ts:144`, `:153` | plain `UPDATE`, no lock | take the content row lock first, then `pages_index` `FOR NO KEY UPDATE` |

## Writers of `space_files` (bump the space generation)

`assetPublish.ts:132`, `storage.ts:1654` (copy), `spaceAppearance.ts:479` and
`:483`, `moveContent.ts:38`, `trash/storeRows.ts:22`, `trash/restoreRows.ts:50`.
`content/assetFiles.ts` changes the asset mode only and bumps nothing.

## Writers of `spaces` (create or bump the generation row)

Space creation `storage.ts:1050`, space restore `trash/service.ts:280`, space
deletion `storage.ts:1874`.
