# Content store layer 1: final review

Target: `90f827a9fef728aa4a777207686cf4aa9604f977` on `feat/content-store`.
Base: `cb2f852`. Date: 2026-10-24.

**Changes required: 10 findings, seven P1 and three P2.**
The offline-ID handoff can interrupt typing. The current artifacts contain a
passing rerun, so they cannot establish which interleaving caused the reported failure.

## Evidence and limits

- This is a source review of `git diff cb2f852 90f827a`, with caller and dependency tracing.
- ADR 0007, protocol rules 1–22, the failure-list amendment, and the coordinator's briefs are the contract.
- Layer 1 mirror rules still apply. The next-layer deletions in the protocol do not waive them here.
- I read earlier reviews only after the independent pass. The status audit below uses their original scenarios.
- `npm run typecheck` passed, exit 0. Both projects used `tsrs`.
- No tests, gates, model checker, browser session, or containers ran. Named tests were read, not executed.
- Failing interleavings below follow from source. They are not new runtime reproductions.
- Existing `e2e/` artifacts were read only. No product code or tests changed. This review is uncommitted.
- The coordinator's deferred directory, scan-membership, subtree-copy, canvas-kind, and three mirror-only findings are excluded.

## P1 findings

### FR1. A closed document's title rename leaves its old snapshot authoritative on reopen

Locations: `server/storage.ts:3419`, `server/content/pageContent.ts:138`,
`server/routes.ts:765`, `server/collab.ts:2039`.

`renameDocDirect` changes the body and inserts a version, but supplies no new
`ydoc`. The central writer therefore retains the old snapshot.

Failing sequence:

1. Write `# Old\n\nBody\n` to a document and open it once, so it has a committed snapshot.
2. Close its room. Use `POST /api/pages/:id/rename` with title `New`.
3. The row and explicit version contain `# New`; the snapshot still contains `# Old`.
4. Reopen the page. `bindState` loads the old snapshot and shows the old title.
5. Type another character. The flush serializes the old title back into `page_content.body`.

This breaks rules 2, 3 and 17. It needs no concurrent writer or mirror fault.
Changing the slug afterward does not repair the snapshot.
Apply the title change to the locked CRDT history and commit that snapshot with the body.

Earlier status: new uncovered writer; earlier F3 fixed a different first-open race.

### FR2. A live title rename returns without committing its body or an explicit version

Locations: `server/collab.ts:2301`, `server/collab.ts:2313`,
`server/collab.ts:2325`, `server/routes.ts:765`, `server/routes.ts:773`.

`applyH1Rename` changes the live document or table and patches the index.
It never calls the content writer or an explicit flush. Its update listener schedules an ordinary 800 ms flush.

Failing sequence:

1. Open a table, then rename its title through `POST /api/pages/:id/rename`.
2. The route returns 200 with the new title before the debounce expires.
3. The content row and version history still contain the old title.
4. Stop the process in this window. The acknowledged rename is lost.

Without a crash, the eventual collab flush still lacks an explicit version.
A document with a custom slug has the same path without an automatic slug move.
The table title path makes the failure independent of automatic renaming.
Rules 3 and 6 require synchronous content and version persistence for this rename.

Earlier status: new uncovered caller of the live room; the repaired structured edit API does not cover this helper.

### FR3. A replace can miss a room that opens after its initial room lookup

Locations: `server/collab.ts:2192`, `server/storage.ts:3093`,
`server/storage.ts:3101`, `server/collab.ts:2036`, `server/content/restoreRoom.ts:29`.

The replace chooses its live/non-live branch before awaited database work.
The non-live writer neither checks again under the row lock nor publishes its committed snapshot to a newly opened room.
The restore helpers likewise capture `roomDoc` before acquiring the content lock.

Failing interleaving:

1. A document has a committed snapshot containing `A`, but no open room.
2. PUT `B` sees no room and enters `storage.writeDocBody`; pause before its locked write.
3. A WebSocket opens the page, loads the committed `A` snapshot, and completes its handshake.
4. PUT acquires the lock, commits `B`, and returns 200 through the non-live branch.
5. The connected client still sees `A`. No committed `B` update is published to that room.

An ordinary room flush merges `B` into the stored snapshot but does not send that merged state back to the room.
The room can therefore remain stale after the successful replace, contrary to rule 13.
Coordinate room opening with the locked write and its publication; an early `docs.get` is not a fence.

Earlier status: the earlier F3 regression opens the room before starting the replace.
That fix does not cover the reverse ordering above.

### FR4. A first table open can commit a second, independent CRDT seed

Locations: `server/collab.ts:1072`, `server/collab.ts:1080`,
`server/collab.ts:1100`, `server/collab.ts:1105`,
`server/content/roomSnapshot.ts:45`, `server/content/tablePersist.ts:70`.

Table opening reads the snapshot and body separately, seeds outside the row lock,
then merges that seed into whatever snapshot exists when `storeSnapshot` obtains the lock.
The locked doc initializer added for F3 is not used for tables.

Failing interleaving:

1. Create a table with columns and a view. Its create row has `ydoc = NULL`.
2. Its first opening room reads that null snapshot. It remains unseeded while reading the body.
3. A table API patch sees `isLiveTable === false` and takes the closed-table writer.
4. The patch commits the body and its newly created snapshot.
5. The opener seeds from serialized table text with independent Yjs identities, then calls `storeSnapshot`.
6. That function merges both independent arrays and updates only `ydoc`, without updating body or revision.

The stored snapshot now has duplicate column/view identities. The body contains one copy.
The next table flush detects duplicate semantic ids and refuses persistence.
Ordinary persistence treats this refusal as finished, so later edits can remain unsaved and disappear on close.
The same reseeding risk exists when snapshot loading fails transiently and the following body read succeeds.

Read, seed or adopt, and store the initial structured state under one row lock.
Do not treat a failed snapshot load as proof that no snapshot exists.

Earlier status: residual F3 class on a different kind; N10's pending-column repair does not change table binding.

### FR5. Several derived writes still overwrite newer values read before the lock

Locations: `server/storage.ts:3095`, `server/storage.ts:3103`,
`server/collab.ts:2195`, `server/storage.ts:3473`, `server/storage.ts:3577`,
`server/tables/columns.ts:59`, `server/tables/columns.ts:71`, `server/tables/core.ts:59`.

The locked callback is not enough when its input already contains values derived from an earlier read.
Three remaining paths show the same rule 1/5 violation:

| Path | Failing interleaving | Wrong result |
|---|---|---|
| Document body PUT | A captures icon `star` with no icon override. B commits icon `sun`. A locks afterward. | A spreads the locked metadata, then overwrites it with captured `star`. A body-only edit reverts the icon. |
| Closed table or form title rename | A reads the full table/form. B commits a changed cell or form field. A writes its captured document with a new title. | The rename silently restores the old cell or field. |
| Table column type change | A reads text cell `"1"` and derives numeric value `1`. B commits cell `"2"`. A applies its prepared `rowValues`. | The type change writes `1`, losing B's value instead of converting the locked `"2"`. |

Table/form icon and order helpers also pass preserved metadata from pre-lock `entry` objects
(`server/storage.ts:3227`, `server/storage.ts:3238`, `server/storage.ts:3529`).
These are derived edits, not user-requested full-body replacements under rule 22.
Derive preserved fields and conversions from the locked working state, including pending live history where required.

Earlier status: earlier F8's relink/tag/closed-cell scenarios stay repaired. The wider class is not closed.

### FR6. A failed text create leaves a file that startup can import as a successful page

Locations: `server/storage.ts:2479`, `server/storage.ts:2487`,
`server/storage.ts:3618`, `server/content/import.ts:40`, `server/index.ts:289`.

`createPage` writes each file before `indexNewTextPages` inserts its authoritative row.
`createFormFromTable` uses the same ordering. Catching filesystem errors handles a read-only mirror,
but does not enforce Postgres-first publication.

Failing sequence:

1. Start a normal text create. Its file write succeeds.
2. A later index/content statement or COMMIT fails. The authorization transaction rolls back and the API reports failure.
3. The generated file remains; there is no rollback cleanup or committed content row.
4. Restart with Postgres healthy. The disk scan and `importFilesWithoutRow` can create a row from that file.
5. `admitImportedPages` admits it separately. A failed create now appears as an existing page.

Rules 9 and 15 require file output after the authoritative transaction commits.
Build the row from the generated text and let its after-COMMIT mirror write the file.
This finding concerns ordinary create publication, not the deferred subtree-copy enumeration or restore membership.

Earlier status: F11's generated-row and read-only-directory fixes are present; pre-COMMIT file publication remains.

### FR7. The offline-ID handoff can drop or relocate a keystroke during editor replacement

Locations: `web/src/app/offline/syncEngine.ts:136`, `web/src/app/offline/syncEngine.ts:158`,
`web/src/app/collabOffline.ts:221`, `web/src/editor/collab.ts:194`,
`web/src/editor/collab.ts:216`, `web/src/editor/index.tsx:322`,
`web/src/editor/index.tsx:648`, `web/src/editor/index.tsx:689`,
`web/src/app/routes/PageContent.tsx:394`.

This is a pre-existing frontend path outside the diff, inspected for the explicit case-03 request.
The socket handoff preserves the old Y.Doc until acknowledgement.
The following URL/cache handoff does not preserve the editing session:

1. The create answers. The user types the `after` marker into the current source editor.
2. The old session connects under the server ID and receives an acknowledgement covering the marker's current prefix.
3. `emitLocalPageSynced` resolves. The sync engine replaces the URL and dispatches `popstate`.
4. The new `pageId` changes both `CodeMirrorHost`'s key and the `useCollabSession` effect dependency.
5. React destroys the old editor/provider/doc and sets the session to null while the new persistence session loads.
6. A final key delivered during that gap goes to no editable element. It never becomes a Yjs update.

If the key arrives after the new view mounts, its selection starts at the default position,
not the previous caret. The character can land in the title instead of at the marker's end.
The mount calls `focus`, but carries no selection state across the ID change.

This produces a missing final marker character that no flush retry or longer server polling can recover.
Keep the active editing session and selection across the ID assignment.
An acknowledgement of the prefix does not mean the user has stopped typing.

Evidence limit: the working `results.json` records case 03 as PASS at `2026-10-24T12:41:31.011Z`.
Its retained trace contains `GATEAFTERISZHM0`, not the report's failing `GATEAFTERTD4EW…` run.
The checked-in artifact also records PASS from an older run.
The source proves a product race consistent with the symptom; these artifacts cannot prove it caused that particular failed run.
Do not classify the reported failure as load-only or extend its timeout on this evidence.

Earlier status: original finding 1's server dirty-generation loss is fixed in `roomSaveOwner`.
That fix cannot prevent this separate editor-lifetime gap.

## P2 findings

### FR8. The quiet-version timer can lose a version or insert one before the new quiet period

Locations: `server/content/versions.ts:29`, `server/content/versions.ts:49`,
`server/content/pageContent.ts:146`, `server/index.ts:323`.

The timer deletes its deadline before attempting the database transaction.
It has no retry and no check that its deadline still belongs to the revision it locks.

- Missing version: flush revision 2, stop typing, then keep Postgres unavailable when the 90 s timer fires.
  The insert rejects. The process logs the unhandled rejection and stays up, but no timer remains.
  After recovery, revision 2 never gets a version unless another event happens to write one.
- Early version: a new flush holds the row lock when the old timer fires.
  The timer waits. The flush commits revision 3 and starts a new 90 s deadline.
  The waiting timer then locks revision 3 and versions it immediately.

These break rule 7's eventual version and restarted quiet-period guarantees.
Retry failed timer work and revalidate the current deadline/revision after obtaining the row lock.
This is separate from the repaired room-flush retry loop.

Earlier status: new timer finding.

### FR9. A non-live PUT can return 200 after deletion wins the row lock

Locations: `server/content/pageContent.ts:132`, `server/storage.ts:3107`,
`server/storage.ts:3330`, `server/storage.ts:3533`, `server/routes.ts:629`.

The content writer correctly returns `deleted` or `missing`, but several callers
collapse these results into the same successful return as a no-op.

Failing interleaving:

1. PUT a document with no open room. Permission and `requireEntry` checks succeed.
2. Delete that page before the PUT acquires its content lock.
3. `writePageContent` sees `deleted` and writes nothing.
4. `writeDocBodyIfChanged` returns the captured metadata; the route answers 200.

The client believes its replacement was saved, although the page is in trash and the body did not change.
The non-live board and form writers have the same result handling.
Rule 4 requires 404 for this losing writer. Preserve the distinction between no-op and deleted/missing results.

Earlier status: earlier F5 fixed explicit structured flush results, not these direct writer returns.

### FR10. Some retained test guarantees remain deleted or weaker than their replacements

Locations: `server/collabTablesRestore.test.ts:114`, `server/collabTablesRestore.test.ts:131`,
`server/gitNativeRetained.test.ts:176`.
Deleted-source locations at `cb2f852`: `server/collabTables.test.ts:554`,
`server/gitNativeCases/cases2_0.ts:18`, `server/gitNativeCases/cases2_0.ts:51`,
`server/gitNativeCases/cases7_0.ts:126`, `server/gitNativeCases/cases7_0.ts:144`.

- The old row-reorder case checked unchanged row object identities, no value-change events, and all specified cell values.
  Its restore replacement checks row order and one owner value. The identity and event assertions did not move.
- The old column case changed column order and name. The replacement changes only the name.
  The separate added-view case checks the original order but never exercises a reordered column restoration.
- The retained metadata test checks page frontmatter across a body write and slug rename.
  It does not replace the deleted live/non-live title-rename checks that preserve the space name and `.folio` contents.
- The deleted branch/default-branch/askpass cases in `cases2_0.ts` still have owners in
  `server/git.ts:339`, `server/git.ts:378`, and `server/gitCredentials.ts:86`.
  URL refusal tests remain, but do not replace these positive-result cases.

Concrete missed regressions: a restore that recreates all rows can pass the new order test while dropping
concurrent edits attached to the old row identities. A root-title rename that also calls `noteSpaceNameChange`
can pass the retained metadata test. Hard-coding `main` can pass URL refusal tests when the remote default is `master`.

Restore these checks or remove their obsolete production owners within the approved scope.
The coordinator permitted removal of Git sync/fetch/history tests, not every case grouped under `gitNative`.
Remote URL-validation and connect-helper deferrals do not describe the retained title-rename behavior.

Earlier status: residual parts of original F20/F23. The later committed-scene, retry, rollback and connect-helper corrections remain fixed.

## Audit of rewritten tests

This table evaluates the final assertions, including later amendments to the report's original list.
It does not endorse the report's recorded runtime results.

| Test family | Final replacement and assessment |
|---|---|
| `contentSafety`: file wins / changed file | Checks committed text and reopened room; poisoned file text is excluded. Positive row/room guarantee present. |
| `contentSafety`: failed mirror write | Requires successful persistence, committed typed text, and eventual mirror convergence. |
| `contentSafety`: retry | Observes a real failed-save log before removing the constraint, then checks body and snapshot. |
| `contentSafety`: CRLF | Checks non-live LF output and a separately stored CR snapshot normalized on open. |
| `collabTables`: five RECONCILE cases | Six restore cases check row and room before a test-supplied post-restore flush. Residual omissions are FR10. |
| `collabTables`: broken-file seatbelt | Checks a seeded room with three rows despite the poisoned mirror. |
| `collabBoards`: RECONCILE | Keeps file-is-ignored coverage and adds real restore with committed scene, live IDs and later-flush checks. |
| `collabBoards`: Git reset | Deleted with `reconcileLiveRoomsAfterReset`; ordinary scene-order checks remain. |
| `slugRename`, `freeNameRename` | Pre/post revision/version checks now replace existence-only assertions; whole canvas comparison remains. |
| `moveRenameKeepsChildren` | Checks child and grandchild content paths, revision increments and matching explicit versions. |
| `deletePageKeepsChildren` | Checks restored rows and versions; failure injection verifies parent/child transaction rollback. |
| `properties`, table/form properties | Whole committed text replaces immediate file reads. Product reindexing is present. |
| `propertiesNonDoc`, tag sidecars | Explicit revision/version comparisons are restored. Sidecar content checks remain. |
| `tagLifecycle`, tag cases | Product writers replace direct fixture writes; committed text and renamed tag checks remain. |
| `storage`, board titles, foreign frontmatter | Extracted tests keep title/scene checks and exact frontmatter values. |
| `offlineCreate` | Snapshot API moved. Settlement throws at its deadline; accepted creation requires the exact final filename. |
| `shareCollab` | Access/body and reopened-room checks remain. Git author assertions were removed with attribution. |
| `replaceFilePage` | Binary bytes/identity checks remain; Git history and restore assertions were removed. Binary history is next-layer work. |
| `spaceAppearance`, `propertyTypes`, `assetMode` | Settings/assets remain file-backed. Git commit checks were removed; content/API checks remain. |
| `lightFootprint`, `obsidianVault`, `movePageLinks` | Row/content checks replace Git state. The report lists the 20 s timeout and mirror waits. |
| `canvasPages`, MCP canvas conversion | Full expected canvas text and board row/version checks remain. Kind migration is deferred. |
| `trash` lifecycle/access | Fresh authorization IDs follow the amendment; bodies and snapshots retain their content identity. Purge checks its mirror prerequisite. |
| `gitNativeRetained`, `gitHostHooks` | Restored icon/order/snapshot/template/frontmatter cases and the failing-hook input. Remaining deleted cases are FR10. |

The changed-test diff search found no newly added skip or todo.
New test wrappers in the first-open/save tests pause or fail specific boundaries and call the real implementation afterward.
They do not replace production persistence with canned success. Their scenario limits still matter: FR3 and FR4 are not covered.
The fixed 300/400 ms mirror waits remain timing assumptions; they are listed in the report, not new unlisted findings.

## Deleted-test inventory

Paths below are under `server/`. Cases refer to the deleted `gitNativeCases/` directory.

| Deleted file(s) | Owner and disposition |
|---|---|
| `connectGit.test.ts` | `connectSpaceToRepo`, `addRemote` and `removeRemote` are now removed. |
| `syncEditorGate.test.ts` | Removed connect/reset routes. |
| `syncOpenRoom.test.ts`, `syncOpenRoomBoard.test.ts`, `syncOpenRoomTable.test.ts`, `syncOpenRoom.testApp.ts` | Removed Git sync/reset behavior and its fixture. |
| `gitNative.test.ts` | Suite wrapper; retained behavior was only partly moved, as FR10 describes. |
| `cases1_0.ts` | Mixed create/tree/template/scan/history cases. Templates moved; history removed; scan belongs to the deferred disk layer. |
| `cases1_1.ts` | Removed Git merge/sync behavior. |
| `cases1_2.ts` | Git conflict sync removed. Clone/bootstrap owners remain on the reported next-layer legacy path. |
| `cases1_3.ts` | Connect helpers and Git board-history owner removed. |
| `cases1_4.ts` | Git table-history owner removed; revision restore now has separate tests. |
| `cases2_0.ts` | Retained branch/default-branch/askpass functions lose positive cases; FR10. URL validation still has `spacesRepoUrl.test.ts`. |
| `cases3_0.ts`, `cases4_0.ts`, `cases5_0.ts` | Icon/cover/order families moved to `gitNativeRetained.test.ts`; external-file mutation is obsolete. |
| `cases6_0.ts` | Snapshot/restart cases moved; file reconciliation and snapshot deletion contracts changed. |
| `cases7_0.ts` | Metadata/title independence is not fully moved; FR10. Clone-specific cases belong to retained legacy owners. |
| `common0.ts`, `fixture1.ts`, `fixture2.ts`, `fixture3.ts`, `fixture4.ts`, `fixture5.ts`, `fixture6.ts`, `fixture7.ts` | Deleted suite helpers, not independent behavior. |
| `suite1.ts`, `suite2.ts`, `suite3.ts`, `suite4.ts`, `suite5.ts`, `suite6.ts`, `suite7.ts` | Deleted registration wrappers. |

The removed sync test within `treeSignalDelivery.test.ts` belongs to the removed sync module.
The removed MCP history cases belong to deleted `server/mcp/history.ts`.

## Earlier findings at this target

“Fixed” below means the reported source scenario has a repair. It is not new runtime acceptance.

| Earlier item | Current result |
|---|---|
| 1 | Dirty state is consumed before awaiting persistence and newer edits cause another pass. FR7 is a separate client race. |
| 2 / F2 | Close keeps the served room through retries and reinserts after both first and joined disconnects. |
| 3 / F3 | Doc initialization adopts the locked snapshot without independent reseeding or deleting published text. FR3/FR4 cover remaining boundaries. |
| 4 / F4 | Structured flushes merge locked history. Payload-free board replacement tombstones the old scene. |
| 5 / F5 | Explicit queue rejects failed/missing/deleted structured saves and has an owner during bind. FR2/FR9 cover other callers. |
| 6 | Structured persistence exceptions return failure. |
| 7 | Doc/link replacements publish through after-COMMIT callbacks inside authorization transactions. |
| 8 / F8 | Relinks and tag transforms use merged locked text, including valid empty text. FR5 records other pre-lock derivations. |
| 9 / F9 | Content rows join moves; excluded directory rename/scan remainder stays deferred. |
| 10 / F10 | Delete fences rows; restore selects the correct trash batch under locks. Excluded scanned-membership remainder stays deferred. |
| 11 / F11 | Leaf copy bodies use Postgres and generated creates seed rows directly. FR6 remains; subtree enumeration stays deferred. |
| 12 | Existing Confluence pages use whole-body restore; new rows join admission transactions. No import runtime proof added. |
| 13 | Text trash restore maps nested descendants and derives each kind from its own path. |
| 14 | Saved sidecars and presentation reindexing are restored. |
| 15 / F15 | Whole doc/table/board/form/base versions commit unconditionally. Table snapshot metadata includes historical `rowIds`. |
| 16 | Empty board version restore tombstones live elements. |
| 17–19 | Excluded by the final brief. |
| 20 / F20 | Positive row/room/later-flush checks are present; remaining identity/order coverage is FR10. |
| 21 / F21 | Retry test observes failure; CR snapshot check is restored. |
| 22 / F22 | Named revision/count/grandchild/rollback assertions and production property reindex remain restored. |
| 23 / F23 | Connect helpers removed and host-hook input restored. Other retained deleted cases remain in FR10. |
| 24 / F24 | Bound paths are unchanged since the sync commit; see binding audit below. |
| N1 | Transactional table writes use their own client and do not await a save blocked by that row lock. |
| N2 | Closing a clean registered room does not create an unnecessary revision. |
| N3 | Excluded canvas-kind migration. |
| N4 | Duplicate detection uses separate row, column and view namespaces. |
| N5 | Base restore preserves index-only icon/order. |
| N6 | Transactional patches use a separate merged doc, publish after COMMIT, and leave pending edits intact on rollback. |
| N7 / N9 | Doc initialization errors fail opening; abandoned rooms are removed and destroyed. Structured seeding remains FR4. |
| N8 | Offline-create settlement throws on timeout and requires the final named file. |
| N10 | `readTableWithPending` and `writeTableInTransaction` merge pending live history. The reported pre-existing Submitter column keeps its identity. |

## Coverage of the requested checks

| Check | Result |
|---|---|
| 1. Text write order | Central lock/update/version transaction is present. FR1, FR2, FR4, FR5 and FR9 prevent a clean verdict. |
| 2. Structural writes | Same-space moves lock/update descendant rows and versions under the authorization transaction. Text trash restore uses fresh IDs and locked source rows. FR6 remains for create publication. Deferred paths were not re-reported. |
| 3. Version restore | Doc, board, table, form and base always request a version, including equal bodies. Historical whole bodies and CRDT tombstones are retained. FR3 affects publication to a newly opened room. Canvas is excluded as instructed. |
| 4. Live rooms | Established-room body replacement uses committed snapshots; file text is not a room source. FR2–FR4 identify remaining lifecycle/write paths. |
| 5. Postgres outage | Pool idle errors are handled. Room saves retry without an attempt cap, with 2 s base and 60 s cap. Version-timer outage handling remains FR8. |
| 6. Rewritten tests | Audited above. Positive replacements exist; residual missing assertions are FR10. |
| 7. Deleted tests | Inventory above. Some retained owners still lack their deleted cases, FR10. |
| 8. Leftovers | Ordinary content auto-commit calls are gone. Clone/bootstrap helpers and listed export/disk readers remain. Create publication is FR6. |
| 9. Verify binding | `Sync commit: 654d640`; read-only diff of all 32 covered paths to TARGET is empty, exit 0. Pending guard searches only `server/` and `db/`. No model run was made. |

The binding script checks file drift, not semantic equivalence or runtime timer behavior.
Its prose still names old symbols and mirror properties removed from the current next-layer model.
The actual timer/backoff constants are `90_000`, `2_000` and `60_000`.
The protocol itself says mirror removal is pending for the implementer; a green drift check cannot certify layer 1 mirror semantics.

Remaining Git helpers have no ordinary text-write caller: `createSpaceFromRepo` still reaches clone/bootstrap commit helpers.
The report names that legacy path. `gitTree`, providers, credentials and process helpers remain for the next layer.
MCP help/output-schema text still names removed `page_history`/`page_at_sha` tools
(`server/mcp/metadata.ts:65`, `server/mcpOutputSchemas.ts:297`). These are cleanup observations, not extra findings.

The implementation report is cumulative: early sections still say files seed creates and the sync binding is pending.
Use its latest sections only as claims. No gate result in that report substitutes for the checks omitted from this review.
