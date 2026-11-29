# Review: content layers 2 and 3 (cross-family review and R3)

- Target: branch `feat/content-store`, commit `9b9627d`
- Change set: `git diff 1539fd4 9b9627d`
- Reviewer scope: read-only. I wrote no product code and no test.
- Ground truth read first: ADR 0007 and its 2026-10-23 amendment,
  `e2e/content-layer23/FAILURE-LIST.md`, `tla/page-write-order/PROTOCOL.md`,
  `e2e/content-layer23/no-disk.ts`.
- Claims read, not trusted: `docs/content-store/LAYER23-REPORT.md`,
  `docs/content-store/LAYER23-TEST-CHANGES.md`.
- Run: `npm run typecheck` (pass, exit 0). Per the brief I did not run
  `npm test`, a gate, or a container, and I did not run `check.sh`.

## Verdict

- **R3: FAIL.** Two test deletions are not covered by the removed-module
  exception. Both are test-integrity violations, not product bugs: the
  behavior they test still exists and still works.
- **Product code: no blocking finding.** B5, B6, B4, B9, T2, N1 to N5 hold in
  the source I read. FR-A, FR-B and the form focus timer are fixed and
  guarded. I found one user-visible stale artifact (the assistant system
  prompt) and stale documentation/dead names, listed below.

Open findings: 5.

---

## Part 1: R3, test integrity

Scope: 30 deleted test files, 2 renamed test files, 6 added test files and
102 modified test files/helpers.

Across all test paths in the diff:

- No `describe.skip`, `it.skip`, `it.only` or `todo` was added.
- No timeout was raised. No `timeout:` value was added or changed.
- No `vi.mock` or `vi.spyOn` was added to an existing test. Two new test
  files mock a module (`localAssetPublication`, `contentReviewFollowups`);
  one new file uses fake animation frames (`FormRenderer.focus`). All are
  the controlled pauses the report describes.
- Every removed `timeout:` value is inside a deleted file (a Git production
  module or a deleted test).

### Deleted test files

| File | Change | Allowed | Reason |
|---|---|---|---|
| `server/bootScan.test.ts` | deleted | yes | `server/bootScan.ts` deleted; the `/api/admin/boot-scan` route is gone. |
| `server/canvasPages.test.ts` | deleted | yes | `server/canvasPages/**` deleted; canvas kind removed. |
| `server/canvasToBoard.test.ts` | deleted | yes | `server/canvasToBoard.ts` deleted; operator removed the conversion. |
| `server/foreignIdCollision.test.ts` | deleted | yes | `server/pageScan.ts` deleted (external-file identity came from the disk scan). |
| `server/gitHostHooks.test.ts` | deleted | yes | `server/gitProcess.ts` and `server/git.ts` deleted. |
| `server/gitMerge.test.ts` | deleted | yes | `server/git.ts` merge machinery deleted. |
| `server/gitProviders.test.ts` | deleted | yes | `server/gitProviders.ts` deleted. |
| `server/gitRemoteRetained.test.ts` | deleted | yes | Git remote helpers in `server/git.ts` deleted; N4 removes the routes. |
| `server/gitTree.test.ts` | deleted | yes | `server/gitTree.ts` deleted. This is the old R2 baseline failure. |
| `server/lightFootprint.test.ts` | deleted | yes | light-footprint space code removed from `server/storage.ts` (ADR amendment). |
| `server/obsidianCorpus.test.ts` | deleted | yes | `server/pageScan.ts` and the vault corpus import deleted. |
| `server/obsidianVault.test.ts` | deleted | yes | `server/scanIgnore.ts` and vault startup deleted. |
| `server/scanEventLoop.test.ts` | deleted | yes | `server/pageScan.ts` deleted. |
| `server/scanSettingsRoute.test.ts` | deleted | yes | scan-settings routes and `server/scanIgnore.ts` deleted. |
| `server/spaceImportProgress.test.ts` | deleted | yes | `server/spaceImportProgress.ts` deleted. |
| `server/spacesRepoUrl.test.ts` | deleted | yes | `createSpaceFromRepo` and repo URL validation removed; `POST /api/spaces` no longer takes `repoUrl`. |
| `server/trash/backfill.test.ts` | deleted | yes | `server/trash/backfill.ts` deleted. |
| `server/userGitCredentials.test.ts` | deleted | yes | `server/userGitCredentials.ts` deleted. The retained host normalizer is covered through `server/userConfluenceCredentials.test.ts`. |
| `shared/canvas/geometry.test.ts` | deleted | yes | `shared/canvas/geometry.ts` deleted. |
| `shared/canvas/parse.test.ts` | deleted | yes | `shared/canvas/parse.ts` deleted. |
| `shared/canvas/text.test.ts` | deleted | yes | `shared/canvas/text.ts` deleted. |
| `web/src/app/git/GitCredentialForm.test.tsx` | deleted | yes | `GitCredentialForm.tsx` deleted. |
| `web/src/app/git/GitCredentialsSettings.test.tsx` | deleted | yes | `GitCredentialsSettings.tsx` deleted; Confluence credentials moved to `web/src/app/import/`. |
| `web/src/app/sidebar/ConnectGitDialog.test.tsx` | deleted | yes | `ConnectGitDialog.tsx` deleted. |
| `web/src/app/sidebar/CreateSpaceDialog.test.tsx` | deleted | yes | I read the base file: every case tests the Git tab, vault detection, light footprint or `rootPath`. The native create dialog stays, and `SpaceSwitcher.test.tsx` still covers "New space". |
| `web/src/app/sidebar/ScanSettingsDialog.test.tsx` | deleted | yes | `ScanSettingsDialog.tsx` and scan ignore removed. |
| `web/src/app/sidebar/gitBranches.test.ts` | deleted | yes | `web/src/app/sidebar/gitBranches.ts` deleted. |
| `web/src/app/sidebar/gitRepos.test.ts` | deleted | yes | `web/src/app/sidebar/gitRepos.ts` deleted. |
| `web/src/canvas/renderModel.test.ts` | deleted | yes | `web/src/canvas/renderModel.ts` deleted. |
| `server/gitNativeRetained.test.ts` | deleted | **no** | See finding 1. Its own header says it holds retained, non-Git cases; every test uses row/content APIs that still exist. |

### Renamed test files

| File | Change | Allowed | Reason |
|---|---|---|---|
| `shared/ofm/scan.test.ts` -> `shared/ofm/tokenize.test.ts` | rename, 81% similarity | yes | `scan.ts` -> `tokenize.ts`, `scanOfm` -> `tokenizeOfm`. I diffed the test: the change is the function/type name and `describe` labels only; all 36 assertions match one for one. |
| `web/src/app/git/ConfluenceCredentialsSection.test.tsx` -> `web/src/app/import/ConfluenceCredentialsSection.test.tsx` | rename, 100% | yes | The component moved unchanged. |

### Added test files

| File | Coverage |
|---|---|
| `server/content/blobVersions.test.ts` | Explicit binary versions, restore bytes, copy/rename size and title, ZIP property text. |
| `server/content/localAssetPublication.test.ts` | Local blob publication is atomic. Controlled pause on `fs.writeFile`, removes its own blob. |
| `server/content/removedKinds.test.ts` | Migration 055 rejects `canvas` in `pages_index`, `trash_items` and `page_links`. |
| `server/content/structureRows.test.ts` | Folder move relinks, page/attachment path collision, failed purge keeps its trash and content rows. |
| `server/contentReviewFollowups.test.ts` | FR-A (rename and move) and FR-B. Controlled pause before the derived write; real PostgreSQL. |
| `web/src/forms/FormRenderer.focus.test.tsx` | Focus frame cancelled on unmount; one frame after repeated submissions. Controlled animation frames. |

The mocks in the first, second, fifth and sixth files are the only mocks
added by the diff, and each is documented in `LAYER23-TEST-CHANGES.md`.
`server/export/docxImages.test.ts` *removes* an old storage mock and uses real
row/blob fixtures. No existing test gained a mock.

### Modified test files

Files whose assertions changed. I checked each removed and added line.

| File | Change | Allowed | Reason |
|---|---|---|---|
| `server/appLinks.test.ts` | `fs.readFile(absPath)` -> `readCommittedBody`; the rescan half of one case becomes `reindexTextPageFromRow`. Same expectations. | yes | No disk reader exists. The case still proves app links rebuild from the stored body. |
| `server/assetMode.test.ts` | Disk asserts -> `readStoredFile`. The `rootPath` case is removed; the repo-mode case no longer sets `rootPath`. | yes | `rootPath` and light-footprint spaces are removed; the retained cases check the same URLs, paths and bytes. |
| `server/bases/bases.test.ts`, `basesEditing.test.ts` | file read -> `readStoredText`; same byte expectations. | yes | Fixture only. |
| `server/collabBoards.test.ts` | `absPath` reads -> `readCommittedBody`/entry id. `RECONCILE: a file element is ignored (rule 17)` removed. Two cases renamed (file -> body). | yes | The removed case tests the removed file source. The retained stale-copy case still proves rule 17 from the committed snapshot. |
| `server/collabTables.test.ts` | file -> row; `fs.stat().mtimeMs` dropped; SEATBELT file case removed; the new assert compares the content row before and after. | yes | No file mtime exists; the seatbelt's rule-17 proof remains. |
| `server/contentFixL1.test.ts` | Two mirror/read-only-directory cases removed; copy assertions kept on rows. | yes | Mirror tests. |
| `server/contentSafety.test.ts` | Four mirror/Git cases removed. | yes | Mirror, atomic temp files, Git staging, reopened room from a file. |
| `server/createPageStem.test.ts` | file read -> `readStoredText`. | yes | Fixture only. |
| `server/demoCapabilities.test.ts` | Adds `it.each(REMOVED_ROUTES)` with exact 404 for demo and real admin. | yes | Strengthens N4; five removed routes. |
| `server/export/spaceSettings.test.ts` | Three legacy `.folio` file cases removed. Retained cases compare `space_settings` rows and `getSpaceInfo`. | yes | Legacy file removed; the rename case now compares the whole space row plus the settings response. |
| `server/fileAccessCases/cases2_1.ts` | Symlink-inside-repository case removed (3 asserts). | yes | There is no directory to traverse. |
| `server/freeNameRename.test.ts` | Canvas rename case removed; base case keeps path, id, sidecar and link assertions (canvas paths -> base). | yes | Canvas kind removed; the base case is the same scenario. |
| `server/frontmatterPreserve.test.ts` | Scan cases removed; body/copy/edit byte assertions moved to `readStoredText`; one extra `toBe(raw)` belonged to the removed unparseable-frontmatter scan case. | yes | No scan and no mirror. Retained cases still assert exact bytes for copy, rename, body write and mixed EOL. |
| `server/indexV2.test.ts` | Old-parser rescan case removed; the dead-link/body case reads the row. | yes | Scan re-parse is gone. |
| `server/links.test.ts` | `scanSpace` reindex case removed. | yes | Scan. |
| `server/mcpCases/cases2_0.ts` | Tool count 38 -> 37; `convert_canvas_to_board` removed from the annotation list; instructions must name Postgres. | yes | The tool is removed. |
| `server/movePageLinks.test.ts` | `fs.access` -> `readStoredFile` (bytes asserted); `git rev-parse HEAD` removed. | yes | No file tree and no Git; the byte assert is stronger than existence. |
| `server/officePages.test.ts` | Disk/scans -> `binaryPage`; rescan-title case removed; order/icon case renamed and re-seeded through a content write. | yes | Scan-only case; the retained cases keep title, id, size and bytes. |
| `server/offlineCreate.test.ts` | `absPath` -> `readCommittedBody`; garbage-file listing -> `listEntries`. | yes | Same assertions on the content store. |
| `server/openRoundTrip.test.ts` | File mode and `git status` asserts removed; CRLF/no-final-newline/body and "no rename" asserts kept on rows. | yes | A row has no mode and there is no Git. |
| `server/pdfPages.test.ts` | Disk/scans -> `binaryPage`/`readStoredFile`; case renamed. | yes | Same title, id and bytes. |
| `server/properties.test.ts` | File read -> row read; `mtime` -> row equality. | yes | Same body and rev expectations. |
| `server/propertiesLive.test.ts` | Disk-change + scan signal replaced by a properties PUT; burst built through `textPage`. | yes | Same `/events` assertions (one frame, no page id in a burst). |
| `server/propertiesVaultStatus.test.ts` | Three vault cases removed; three native/search/public cases retain their assertions. | yes | Vault removed. |
| `server/propertyTypes.test.ts` | `.obsidian/types.json` default cases removed; Folio settings file case keeps the exact JSON bytes. | yes | Vault default removed. |
| `server/routes.test.ts` | Remote/repo case removed (Git). The unreadable-space admin case removed. | **no** | See finding 2 for the second case. |
| `server/spaceAppearance.test.ts` | Legacy migration and symlink cases removed; retained cases assert settings rows and errors. | yes | Legacy files and symlinks are gone. |
| `server/spaceFiles.test.ts` | Two scan cases removed; route/resolve/file-listing cases use `treeFile`. | yes | Scan. |
| `server/spaceTitleIndependence.test.ts` | file read -> `metadata()` row read. | yes | Fixture only. |
| `server/storage.test.ts` | Seven scan cases removed; copy/duplicate/title/table/subtree cases seeded through `textPage` with the same assertions. | yes | Scan and disk tree removed. |
| `server/tagLifecycle.test.ts` | Three space shapes -> one native; vault/light cases removed; the rootPath and "no id in a light file" asserts went with them; the board sidecar assert stays. | yes | The two removed shapes are the removed features. |
| `server/trash/cases/access.ts` | `pathExists` -> content-row existence before/after purge; old row also checked. | yes | No trash files. |
| `server/trash/cases/lifecycle.ts` | `getRepoDir` emptiness -> `listEntries` empty; payload `fullRepo` -> page ids. | yes | Same post-condition without a directory. |
| `server/trash/restoreAccessInTrash.test.ts` | Trash file existence -> `deleted` flag on the content row. | yes | Rule 18. |
| `server/treeSignal.test.ts` | Disk-appearance case removed; other cases use content fixtures. | yes | Scan. |
| `web/src/app/admin/access/AccessAdmin.test.tsx` | Git-backed space case replaced by settings link + ZIP href. | yes | Git metadata is gone; the ZIP assertion stays. |
| `web/src/app/api.test.ts` | `getConfig` -> `listSpaces`. | yes | `/api/config` removed. |
| `web/src/app/files/replaceFile.dom.test.tsx` | Restore URL uses numeric revisions. | yes | API change; same user flow. |
| `web/src/app/header/HistoryPanel.file.test.tsx` | Numeric revisions in iframe/download/restore URLs. | yes | API change. |
| `web/src/app/onboarding/Onboarding.test.tsx` | 6 -> 5 feature items; "Connect Git" case removed. | yes | The Git item is gone. |
| `web/src/app/settings/SpaceSettingsPage.test.tsx` | Repo badges/links cases replaced by "Changed elsewhere" with the same diff/etag checks. | yes | `RepoFileBadge` deleted. |
| `web/src/app/settings/appearanceLogic.test.ts` | `repoFileUrl` case removed. | yes | The module is gone. |
| `web/src/app/sidebar/ChangeSlugDialog.test.tsx` | canvas -> base in every path and message. | yes | Canvas removed. |
| `web/src/app/sidebar/ImageStorageDialog.test.tsx` | Help-text assertion updated to the new copy. | yes | The old text named GitHub. |
| `web/src/app/sidebar/treeReveal.test.tsx` | Canvas fixture and icon assertion removed. | yes | Canvas removed. |
| `web/src/editor/index.dom.test.tsx` | Light-footprint prop and case removed. | yes | Light footprint removed. |

The remaining 54 modified test files/helpers changed only imports, fixtures
or removed fields, with no assertion line changed. I checked each for removed
`expect`/`it` lines; none has one. They are:
`server/adminPatGuard.test.ts`, `server/assistant/analytics.test.ts`,
`server/assistant/toolAccess.test.ts` (two tool-name arrays lose
`convert_canvas_to_board`, allowed), `server/bases/bases.testApp.ts`,
`server/confluenceImportCases/cases6_0.ts`, `server/contentWriter.test.ts`,
`server/copyAccess.testApp.ts`, `server/deletePageKeepsChildren.test.ts`,
`server/demo*.test.ts`, `server/demoMcpLimits.test.ts`,
`server/demoPublishing.test.ts`, `server/embed.test.ts`,
`server/embed.testApp.ts`, `server/embedPublicSite.test.ts`,
`server/export/docxImages.test.ts`, `server/export/shareLinks.test.ts`,
`server/export/spaceZip.test.ts`, `server/fileAccess.test.ts`,
`server/fileAccessCases/cases1_0.ts`, `server/fileAccessCases/cases2_0.ts`,
`server/fileAccessCases/fixture2.ts`, `server/fixture.ts`,
`server/forms/serviceCases/cases1_2.ts`, `server/graph.test.ts`,
`server/mcpBuilders.test.ts`, `server/mcpBuilders/fixture.ts`,
`server/mcpTagsProperties/fixture.ts`, `server/moveRebase.test.ts`,
`server/moveRenameKeepsChildren.test.ts`, `server/offlineCreate.testApp.ts`,
`server/ofmSearch.test.ts`, `server/propertiesNonDoc/fixture.ts`,
`server/publicSeo.test.ts`, `server/publicSitesCases/fixture1.ts`,
`server/search.test.ts`, `server/shareCollab.test.ts`,
`server/slugRename.test.ts`, `server/storageBoardTitle.test.ts`,
`server/storageFrontmatter.test.ts`, `server/tables/pageRoutesGaps.test.ts`,
`server/tagsCases/cases1_0.ts`, `server/tagsCases/cases1_1.ts`,
`server/tagsCases/fixture1.ts`, `server/trash/cases/fixture.ts`,
`server/trash/restoreAccess.testApp.ts`, `server/treeSignalDelivery.test.ts`.

Fixtures now enter through `server/content/fixture.ts` (`textPage`,
`binaryPage`, `treeFile`, `setting`, `folder`), which writes real
`page_content`/`space_files`/`space_settings` rows. I read that helper: it
does not bypass the content store and it keeps the page id in the frontmatter.

### R3 findings

**Finding 1 (blocking). `server/gitNativeRetained.test.ts` is deleted
although it is not a test of a removed module.**

- File: `server/gitNativeRetained.test.ts` (199 lines, 8 tests) deleted in
  `9dc29e6`.
- Its own header (`1539fd4:server/gitNativeRetained.test.ts:1-13`) says:
  "the deleted `gitNative` suite also held tests of behaviour that still
  exists after ADR 0007. These are those cases again, at the row/version
  boundary". No test in the file runs `git` or touches a page file; they use
  `writeDocBody`, `collab.bindState`, `readPageContentRow`, `listPageVersions`,
  `setDocOrder`, `getTree`, `listTemplates`, `rewriteDocFrontmatter`.
- The report's table (`LAYER23-TEST-CHANGES.md:186`) gives the reason
  "git.ts and Git auto-commit operations". That reason is wrong.
- Coverage lost with no replacement in the tree (base-file line numbers,
  checked by name and by function):
  - `_templates/ is hidden from the tree but reachable via listTemplates`
    (line 160). No current test calls `listTemplates`; `storage.test.ts:517`
    only checks subtree exclusion.
  - `persists an explicit order to the row and index, and a repeat is a no-op`
    (line 98) for a doc. `frontmatterPreserve.test.ts:82,99` still calls
    `setDocOrder`, but only to assert the `order:` bytes and that a copy drops
    the order. The deleted assertions are the rev bump, the version row at
    that rev and the repeat no-op.
  - `the three-way resolveIconCoverOverride truth table` (line 89) and the
    live icon/cover set-clear-preserve case (line 60). The non-live case and
    table/binary icons are covered elsewhere; the live path is not.
  - `the room reopens from the committed snapshot and merges the client once`
    (line 121). `contentFinalOpen.test.ts` covers the table variant, not a
    doc.
- Failing scenario for the review rule: a future change to
  `listTemplates`, `setDocOrder` or the live icon/cover path can regress with
  the suite green. The file could have been kept as-is: every API it calls
  still exists with the same signature.

**Finding 2 (blocking). `server/routes.test.ts` loses a privacy assertion
for the admin space list.**

- File: `server/routes.test.ts`, base line 89:
  `it('a space the admin cannot read has no content metadata in the admin list')`.
  Deleted in `9dc29e6` with no replacement.
- The behavior still exists and is a stated invariant: "An instance
  administrator has no automatic access to private spaces"
  (`AGENTS.md`). `buildAdminSpacesList` still filters with
  `if (!await session.effectiveRole(user, s.slug)) continue;`
  (`server/adminSpaces.ts:38`).
- The other deleted case in the same hunk (`reports kind=remote ...`) is a
  Git case and is allowed. This one is not: it needs no page file and no Git.
- No unit test and no e2e gate checks `GET /api/admin/spaces` or
  `buildAdminSpacesList` filtering (`grep` over `e2e/authz*` and
  `e2e/content-layer23` finds no `/api/admin/spaces`).
- Failing scenario: a change makes the admin list include every space (for
  example, dropping the `effectiveRole` filter to show names in the admin
  UI). It leaks `visibility`, member names and emails, and `pageCount` for a
  space the admin cannot read, and the suite stays green.

**Report accuracy (folded into findings 1 and 2).**
`LAYER23-TEST-CHANGES.md` also lists four `server/contentSafety.test.ts`
titles that do not exist at the base, for example
`'the file is a mirror, never a source'` (line 128). The four cases actually
removed are mirror/Git cases with other titles. The removed cases are still
allowed, but the table does not describe the real diff. The same table does
not list the `routes.test.ts` unreadable-space case at all.

---

## Part 2: code review

### B5: a blob row before its bytes, or a row with no bytes

Checked: `server/assets.ts`, `server/content/binaryPages.ts`,
`server/content/assetFiles.ts`, `server/spaceAppearance.ts:475-496`,
`server/filePages.ts`, `server/content/fixture.ts`.

- Bytes are written first in every path I found, then the `assets` row, then
  the page/tree row, all in one transaction (`query` uses the ambient client,
  `server/db/pool.ts:47-50`).
- Local: `localPut` writes a unique `<sha>.<uuid>.pending` in the same
  directory and `fs.rename`s it to the final name (`server/assets.ts:34-40`).
  A reader never sees a partial final file; a failed write removes the temp.
- S3: `s3Put` completes before the `assets` insert (`server/assets.ts:126-132`).
  A failed put throws before any row.
- A rolled-back transaction leaves no `assets`, page, tree or version row.
  The blob is an orphan; `getAsset` also requires the row
  (`server/assets.ts:143-148`), so an orphan is not even readable by hash.
  This is within the accepted B5 orphan case and stricter than the ADR text.
- `server/content/localAssetPublication.test.ts` exercises the concurrent
  case with a real partial write.
- `server/content/structureRows.test.ts` "failed version purge keeps the
  trash row and reports failure" proves the purge is not half-done.

No finding.

### B6: a purge or replace that deletes a referenced blob

- No production code deletes from `assets` or the object store. `grep` for
  `DELETE FROM assets`, `DeleteObject`, `unlink` finds nothing.
- Purge: `server/trash/service.ts:95-100` deletes `page_versions` and the
  `trash_items` row; the cascade removes `trash_files` and `page_content`.
  Blobs and `assets` rows stay.
- Replace: `server/content/binaryPages.ts:43-67` updates
  `page_content.blob_sha256`, keeps the old version row's blob and inserts the
  new version's blob. A shared blob is never touched.
- `copyPage` shares the source blob (`server/storage.ts:2260-2268`); a purge
  of the copy cannot affect the source.
- Appearance assets: `applyPlan` deletes the `space_files` row only
  (`server/spaceAppearance.ts:477-485`).

No finding.

### B4: a binary read that bypasses the kernel

| Read | Guard |
|---|---|
| `GET /api/pages/:id/file` | `requirePageRole(...,'viewer')` then `readFilePageBytes` (`server/routes.ts:371-390`). |
| `GET /api/pages/:id/history/:rev/file` | `requirePageRole` then `readFileVersion`/`getAsset` (`server/routes.ts:762-773`). |
| `GET /files/:space/*` | Session: `requireSessionFileAccess` (`server/fileAccess.ts:272-293`) checks the page at the path first, then hidden-page references. Share: `shareMayReadFile`. Public: `publicMayReadFile`, both through `mayReadFromPageSet` (`server/fileAccess.ts:211-238`, unchanged logic). |
| `GET /a/<sha>/<filename>` | Public by design (ADR amendment). `getAsset` plus `serveHeaders` from the bytes (`server/assetRoute.ts:17-24`, `server/safeServe.ts`). |
| Export (ZIP, print, DOCX) | ZIP is instance-admin only and refuses a space with an unreadable page (`server/adminSpaces.ts:76-80`). Print/DOCX render only the markdown of an exported page set filtered by `readablePageIds` or the share set (`server/export/routes.ts:118-119`). |
| MCP | No tool returns file bytes: `read_page` answers a note for a file page (`server/mcp/pageReads.ts:95-102`). |

The read source changed from disk to `readStoredFile`; the authorization
calls around it did not. No finding.

Observation, not a failure: `mayReadFromPageSet` (`server/fileAccess.ts:216-220`)
lets a share/public caller read a *file-like page* that is not in the page
set but is unrestricted *and referenced by a page of the set*. That is the
documented rule and it is not changed by this diff. It also falls through to
the reference check, so a merely co-located PDF is not exposed.

### B9 and T2: structural writes over folders with binary pages

- Move/rename: `storage.relocatePage` (`server/storage.ts:2124-2140`) runs in
  `authorizationTransaction`, collects the whole subtree, then
  `moveContentPaths` and `moveTreeFiles` run with the ambient client
  (`server/content/moveContent.ts:13-41`; `withTransaction` reuses the
  transaction client, `server/db/pool.ts:83-98`). One commit; every
  `page_content` row is locked `FOR UPDATE`; `rev` and path change together;
  `blob_sha256` is not touched; the version row copies the blob and the new
  path. If the destination is occupied, the transaction throws and nothing
  moves.
- Delete: `trashRows` (`server/trash/storeRows.ts:8-24`) records the pages and
  the `space_files` rows for the subtree, sets `deleted` on each content row,
  moves the files into `trash_files`, then deletes `pages_index` rows. Folder
  nodes go through `server/trash/folders.ts`. All inside the authz tail.
- Restore: `restoreRows` (`server/trash/restoreRows.ts:18-48`) inserts fresh
  page rows with the saved `blob_sha256` and re-inserts `space_files`. Blobs
  are not copied or moved.
- Copy/duplicate: `server/storage.ts:2243-2285` shares the blob, locks the
  source row `FOR UPDATE`, and needs no blob write.
- T2: `e2e/content-layer23/no-disk.ts` T2 checks one `xmin` for every node and
  content row. The source supports that: `authorizationTransaction` +
  `withTransaction` reuse.
- Lock order: structural writers join the authz tail first and then lock
  rows; body writers lock one row and never wait for the tail
  (`server/content/pageContent.ts:17-21`). I found no new inversion.

No finding.

### N1 to N5: removed storage paths

- No production code reads, writes or creates `data/repos`. `grep` over
  `server/`, `db/`, `shared/` finds one stale comment only
  (`server/trash/service.ts:284`).
- No production `git` process. `execFile` exists only in test fixtures
  (`server/mcpBuilders/fixture.ts`, `server/tagsCases/common0.ts`,
  `server/mcpTagsProperties/fixture.ts`, `server/propertiesNonDoc/fixture.ts`).
  The old `server/index.ts:303` comment about `stopGitTreeCache` is stale.
- Canvas is not a `PageKind` (`shared/contracts.ts:18`), not a file kind
  (`server/content/pageKind.ts`), and migration 055 rejects it in `pages`,
  `trash_items` and `page_links`.
- Removed routes answer 404: `server/demoFixture.ts:155-161` lists the removed
  Git and scan routes; `e2e/content-layer23/no-disk.ts` N4 also probes the
  canvas and credential routes.
- Startup runs migrations before `app.listen` (`server/index.ts:150-266`).

See finding 3 and finding 4 for the stale artifacts I did find.

### Lost writes, deadlocks, a room published before COMMIT

- `writePageContent` locks the row, applies the change to the locked state,
  writes body/`ydoc`/`rev`/properties and the explicit version, then commits
  (`server/content/pageContent.ts:122-161`).
- Publication: `after()` runs after commit. Inside an authorization
  transaction it is registered with `afterCommit`; outside it runs after
  `withTransaction` returns (`server/content/pageContent.ts:150-159`).
  `publishSnapshot` applies to the live room after the commit
  (`server/content/liveSnapshot.ts:19-24`).
- Board/table flushes merge the room update into the locked snapshot
  (`server/collab.ts:1710-1745`, `server/content/tablePersist.ts:43-70`).
- FR-A's `editLinkedDoc` runs inside the rename/move transaction when called
  from `authorization/resources.ts:167-168`, and after the commit when called
  from `collab.renamePageSlug`/`movePage` (`server/collab.ts:2144-2184`).
  Either way it writes through `writePageContent`, so the commit/publication
  order holds.
- The board seatbelt now measures the live room (`boardSceneFromYDoc(ydoc)`)
  instead of the merged document (`server/collab.ts:1708`). This is
  stricter: an unseeded room with fewer elements than the committed body is
  refused. It cannot create a lost write; it can only postpone a flush.
- The deleted Git conflict-marker guard has no input after Git removal.

No finding.

### FR-A, FR-B and the form focus timer

- **FR-A.** `server/content/relink.ts:9-16`: `editDocBodyWith` throwing a 404
  from `requireEntry`/`writePageContent` is skipped only when
  `storage.getEntry(id)` is now empty, that is the page is gone. A live page
  that answers 404 still rethrows. `contentReviewFollowups.test.ts` pauses the
  first derived write, deletes that source, then asserts that the operation
  succeeds, the second backlink is rewritten and the trashed row is unchanged.
  For both `rename` and `move`. Confirmed.
- **FR-B.** `server/content/rename.ts:20-28` applies
  `writeFrontmatterKeys(row.body, new Map([['title', {set: title.trim()}]]))`
  to the locked row and returns a version. `contentReviewFollowups.test.ts`
  asserts the date, the quoted value and the inline comment survive.
  Confirmed.
- **Form focus.** `web/src/forms/FormRenderer.tsx:65-72,101-113` keeps the
  frame id, cancels it before a new request and on unmount, and queues one
  frame per invalid submit. `FormRenderer.focus.test.tsx` asserts 1 frame
  after a submit, 0 after unmount, 1 after two submits. Confirmed.

---

## Findings

| Id | Severity | Finding |
|---|---|---|
| 1 | blocking (R3) | `server/gitNativeRetained.test.ts` deleted although it tests retained, still-present behavior. Coverage for `listTemplates`, doc `setDocOrder`, live icon/cover and the doc first-bind snapshot is gone. Restore the file, or move each case to a current file with the same assertions. |
| 2 | blocking (R3) | `server/routes.test.ts` base line 89: the "admin cannot read a space" case is deleted, though `buildAdminSpacesList` still filters by `effectiveRole` and `AGENTS.md` states the invariant. No unit or e2e replacement. Restore it. |
| 3 | medium | `server/assistant/prompts/system.md:117-118` still says an Obsidian canvas is read-only and tells the model to call `convert_canvas_to_board`. The tool is gone (37 tools) and the kind cannot exist. The assistant will fail or hallucinate on that instruction. `mcp/pageReads.ts` and `search.ts` were cleaned in `e6a703f`; this file was missed. |
| 4 | low | Stale names and dead declarations from the removed modules remain; they are not N3 failures because the gate strips comments and only walks reachable `.ts`. Examples: `server/trash/service.ts:282-284` (files move first, `data/repos`, `registerReposOnBoot`), `server/storage.ts:83,568,582,1797,1806,2450` (`indexCanvasFile`, unused `ScanStats`/`ScanProgress`, "or a canvas" in a 400 message, `.git`), `server/propertyTypes.ts:8,42` (`.obsidian/types.json`, unused `OBSIDIAN_TYPES_FILE`; `readDeclaredTypes` now always answers `none`), `server/spaceFiles.ts:1-25` (the scan still "writes the table"), `server/index.ts:303` (`stopGitTreeCache`), `server/content/pagePath.ts:47`, `server/export/markdown.ts:337`, `server/fileAccess.ts:80`, `server/boardOrder.ts:16`, `server/boardSketch.ts:92`, `server/content/boardFile.ts:150`, `server/collab.ts:2351`, `server/testWait.ts:3`, `server/mcpBuilders/fixture.ts:4`. Also `server/safeServe.ts` `serveHeadersForPath` is now used only by its own test. |
| 5 | low | `tla/page-write-order/PROTOCOL.md:196-204` "Pending for the implementer" still lists rules 9-11, 16, 18, 19 and 20 as work to do, while the same document marks rules 9-11 and 20 "Removed" and the layer is implemented. Delete the section or mark it done, so the ground-truth protocol does not contradict itself. |

## What I checked, per part

- Part 1: every deleted `it`/`test` title, every removed and added
  `expect(` line, added skips/timeouts/mocks, the two renames, the six new
  files, the fixture helper, and the report's claim tables against the diff.
- Part 2: `server/assets.ts`, `server/content/{binaryPages,storedFiles,
  sendBytes,moveContent,pageContent,relink,derivedWrites,pagePath,rename}.ts`,
  `server/trash/{service,storeRows,restoreRows,restoreText,folders}.ts`,
  `server/fileAccess.ts`, `server/filePages.ts`, `server/routes.ts`,
  `server/export/{spaceZip,print,docxImages,routes}.ts`, `server/mcp/
  pageReads.ts`, `server/collab.ts` (persist, move, rename, room publish),
  `server/authorization/resources.ts`, `server/index.ts`, migrations 054 and
  055, and the new tests for B5/B6/B9/FR-A/FR-B/focus.
- Not run, by instruction: `npm test`, `gate:content-layer23`,
  `tla/page-write-order/check.sh`, containers. R4 is left to the gate. I read
  the protocol and the binding, and I checked that `server/content/relink.ts`
  (the file the FR-A fix touched) last changed at `532a128`, the sync commit
  named in the skill.
