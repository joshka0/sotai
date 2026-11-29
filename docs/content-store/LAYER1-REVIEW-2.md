# Content store layer 1: second review

Review target: `4d1ee40` on `feat/content-store`. Code fixes: `74388dd`.
Verify binding: `5741621`. Gate merge: `e24bd97`.

**17 findings remain open: 14 original findings are partly fixed, and 3
additional defects are identified below. Seven original findings are fixed.**
The report's statement that findings 1–16 are fixed is not supported by the
target code. Findings 17–19 remain deferred by the coordinator. This review
does not reopen them or count them.

## Scope and checks

You can reproduce the source review with `git diff bcfeeaf 4d1ee40` and
`git show 4d1ee40:<path>`. All source line numbers below refer to `4d1ee40`.
The original findings are in `docs/content-store/LAYER1-REVIEW.md`.

The contract is ADR 0007 and its amendments, protocol rules 1–22, the
content-store failure list and its amendment, and the layer 1 briefs and
replies. The implementer's “Fix round 1” section is a claim inventory, not
verification evidence. The review checks the production paths, the changed
assertions, the deleted-test inventory, the module split, and the sync guard.
Files under `e2e/` were not reviewed as implementation fixes.

The checkout had advanced to `8b32412`. I read the requested target through
Git. I did not credit the later tag-index fix in `22fc8fa` or the later sync
binding. `npm run typecheck` passed, exit 0, on **`8b32412`**, using `tsrs`
for both projects. This does not establish that `4d1ee40` typechecks.
No gates, tests, model checker, or containers were run. Test names below
identify assertions inspected in source; they do not mean those tests ran.
No product code, tests, or existing gate artifacts were changed.

## Verdict for each original finding

| Original | Verdict | Check and result |
|---|---|---|
| 1 | **Fixed** | `server/collab.ts:2112` consumes `dirty` before the await and loops if another edit arrives. `contentWriter.test.ts:78`, “a save must not clear an edit that arrived while it waited,” pauses after body computation and adds a second edit. This addresses the reported lost-edit window. See new finding N1 for a separate consequence of serialization. |
| 2 | **Partly fixed** | `writeState` retries instead of resolving after failure. It still does not keep the served room loaded. See F2. |
| 3 | **Partly fixed** | `roomSnapshot.ts:35` adds a lock and merges snapshots. Offline create now supplies its snapshot in the create transaction. A first open of an ordinary page can still merge an independent stale seed. See F3. |
| 4 | **Partly fixed** | `persistTableDoc` and `persistBoardDoc` merge the locked snapshot; normal closed writes build replacement snapshots. A payload-free board write keeps an old snapshot. See F4. |
| 5 | **Partly fixed** | Live table and board APIs call `flushDocExplicit`. Its failure path still resolves and consumes the version request. See F5. |
| 6 | **Fixed** | `server/collab.ts:282` and `:292` return `false` from both structured exception handlers. `contentWriter.test.ts:192`, “a table flush reports false when its transaction fails,” checks the result. The owner now schedules a retry. API acknowledgement remains a separate defect under F5. |
| 7 | **Fixed** | The reported doc/link-rewrite publication now uses `afterCommit` in `editDocBodyWith` (`server/collab.ts:2257`), and the other new doc/board restore helpers follow it. `contentFixL1.test.ts:138`, “the room keeps the old text inside the transaction and takes the new text after it,” checks both sides of COMMIT. The original rename/backlink rollback window is closed. |
| 8 | **Partly fixed** | Closed table patches, canvas transforms, tag transforms, and slug backlink rewrites now derive inside the locked callback. The move rebase loop still supplies a precomputed replacement. See F8. |
| 9 | **Partly fixed** | Folder and cross-space moves now call `moveContentPaths` in the authorization transaction. They still require directory renames and scans. See F9. |
| 10 | **Partly fixed** | Folder and space deletes now fence text rows and insert versions. Folder/space restores still select their membership from files and can take the wrong deleted rows. See F10. |
| 11 | **Partly fixed** | Generated create bodies and leaf copies now seed rows directly; a copied text body comes from its source row. A subtree copy still enumerates and copies the mirror first. See F11. |
| 12 | **Fixed** | `server/confluenceImport.ts:2844` sends an existing board through `restoreBoardBody`; `:3002` sends an existing doc through `restoreDocBody`. New bodies go through `indexNewTextPages` in the admission transaction. Source tracing confirms the re-import no longer relies on a scan to replace an existing content row; the called helpers insert explicit versions and publish to live rooms. No new Confluence re-import runtime result was established in this review. |
| 13 | **Fixed** | `server/trash/restoreText.ts:66` locks the root; `:109` locks the descendant set. `:102` includes the original parent directory, and `:118` derives each child's kind from its own path. `contentFixL1.test.ts:253`, “a child table under notes/plan comes back as a table at notes/plan-restored,” checks the nested mixed-kind case. |
| 14 | **Fixed** | `server/trash/restoreText.ts:94` restores saved sidecars and reindexes the root and each descendant from the restored row. `content/derivedWrites.ts:73`–`:120` rebuilds presentation and property fields by kind. `contentFixL1.test.ts:277`, “a board keeps its saved property sidecar and its icon in the index,” checks the concrete reported loss. |
| 15 | **Partly fixed** | Doc, board, and form helpers write whole historical bodies unconditionally. Table restore still rebuilds from parsed structure and current metadata; base restore still skips an equal body. Some restored index metadata remains current. See F15. |
| 16 | **Fixed** | `server/collab.ts:2428` treats a payload-free historical board as an empty scene and resets the existing CRDT. `contentFixL1.test.ts:323`, “restoring the first, empty version removes every live element,” checks exact body restoration and a reopened empty room. |
| 20 | **Partly fixed** | Six table restore cases now cover cells, order, columns, deleted/inserted rows, and views, with committed-row checks before a later flush. The new board case still does not check that the committed body contains the restored scene. See F20. |
| 21 | **Partly fixed** | Old-snapshot CRLF coverage is back (`contentSafety.test.ts:203`). The retry case adds a real constraint but removes it before the normal save starts. See F21. |
| 22 | **Partly fixed** | The report now lists the retained timeout, waits, and many removed Git assertions. Several assertions are stronger, but some replacements still accept pre-operation state. The claimed production table/form reindex is absent at the target. See F22. |
| 23 | **Partly fixed** | `gitNativeRetained.test.ts` restores useful icon/cover, order, snapshot, restart, template, and metadata cases. Tests for other retained modules remain deleted. See F23. |
| 24 | **Partly fixed** | All five specifically named missing files are now covered. The binding is `74388dd`, and the covered diff through `4d1ee40` is empty. The pending guard is limited to `server/` and `db/`. Important helpers moved out by the split are still outside coverage. See F24. |

## Open P1 findings

### N1. New: a structural transaction can wait forever for a flush

Locations: `server/collab.ts:2128`–`:2136`, `:2633`–`:2634`;
`server/content/pageContent.ts:130`; `server/authorization/store.ts:83`–`:84`;
`server/db/pool.ts:83`–`:90`.

The new serialization branch awaits the existing `inFlight` promise. A
structural rename holds its row locks until the outer authorization commit.
Its backlink rewrite then calls `flushDoc` before that commit.

Failing interleaving:

1. Rename A. Its authorization transaction locks live backlink page B and
   stages B's rewritten body.
2. While the rename awaits index work, B's debounce timer fires in its own
   context. This sets `inFlight`, opens another transaction, and waits for
   B's row lock.
3. The rename calls `flushDoc(B)`. The new branch awaits that `inFlight`.
4. The flush needs the rename's COMMIT; the rename needs the flush to finish.

The request and authorization tail remain blocked. PostgreSQL cannot detect
the whole cycle because one edge is a JavaScript promise wait. This defect
was introduced by the save serialization fix. A typecheck does not check it.

### F2. The last-disconnect retry loses the served room identity

Locations: `server/collab.ts:2164`–`:2178`;
`node_modules/y-websocket/bin/utils.cjs:223`–`:228` in the installed dependency.

The dependency calls `writeState`, then deletes `docs[pageId]` immediately.
Only `doc.destroy()` waits for the returned promise. The fix's comment says
that deletion waits, but the actual dependency does not. `writeState` also
removes the writer registration before it retries.

Type X, lose Postgres during save, and disconnect the last client. The old
document retries in a closure but is no longer the served room. After
Postgres recovers, let a REST replace commit before that retry. The replace
cannot merge or tombstone X because it cannot find the old room. The old
retry can then merge X back into the replacement. A reconnect can also open
a second room that does not receive the first room's later commit.

`contentWriter.test.ts:130` calls `writeState` directly. It proves eventual
save of the supplied object, but bypasses the dependency's deletion and
reopen behavior. Rule 14's loaded-room guarantee remains unproved and broken.

### F3. The first-open race still splits the body and snapshot

Locations: `server/collab.ts:2073`–`:2077`;
`server/content/roomSnapshot.ts:35`–`:47`;
`server/content/pageContent.ts:197`–`:208`.

An ordinary create can still have `ydoc = NULL`. Start a REST write while
the page is closed: `editDocBody` selects its non-live storage path
(`server/collab.ts:2271`–`:2272`), then pauses before the content lock. Open
the page, read its body A, and pause before storing the newly seeded
document. Let that already-started REST write commit B and snapshot B.
The opener then merges its independent
seed A into snapshot B. No operation in B tombstoned that independent seed.
The row body remains B while its snapshot contains A and B; the opening room
also retains A because the stored merged document is not applied back to it.
A later open or flush can expose or persist the removed text.

The lock prevents an overwrite, but cannot make independent seed histories
equivalent. `contentFixL1.test.ts:65` first calls `writeDocBody`, so its
“older” snapshot shares history with the newer one. That test misses the
null-snapshot branch above. The offline-create atomic seed fixes one entry
path, not ordinary first open.

### F4. A payload-free board replace keeps its previous scene snapshot

Locations: `server/storage.ts:3403`–`:3421`, with
`server/collab.ts:1976`–`:1985` and
`server/content/pageContent.ts:138`.

Start with a closed board containing a committed scene and snapshot. Call
the retained `writeBoardSvg(id, blankSvg, true)` path with an SVG that has no
scene payload. `boardSnapshotForSvg` returns `undefined`. The content writer
therefore preserves the old snapshot while committing the blank body and
its version. On open, `bindBoardState` loads that old scene and has no new
payload to reconcile (`server/collab.ts:1806`, `:1834`). The old elements
return; a flush can write them back into the body.

The separate version-restore helper handles blank scenes correctly. The
normal force writer still breaks the same body/snapshot invariant. The
decode-error branch also deliberately keeps the prior snapshot after a
body change.

### F5. An explicit structured save can acknowledge a failed commit

Locations: `server/collab.ts:2112`–`:2120`, `:2543`–`:2545`,
`:1496`–`:1503`, `:2027`–`:2029`.

Make Postgres reject a live table or board content UPDATE. The API changes
the room, requests an explicit flush, and awaits it. `persistDoc` now
correctly returns `false`, but `runSave` schedules a retry and **returns
successfully**. The API resolves with no committed body or explicit version.
Stop the process after that response and the acknowledged write is lost.

The failure also consumes `explicitVersion`: the retry gets `version =
false`, so recovery can save the body without the API write's explicit
version. The single boolean can also combine overlapping explicit requests
into one version. The new synchronous-success tests exercise neither failure
nor overlapping requests. A room mutation is broadcast before this failed
save, so clients can see a change that was never committed.

### F8. Move rebasing still computes a replacement before locking

Location: `server/collab.ts:2730`–`:2734`.

Move a page whose outgoing relative links need rebasing. The move reads
source B and computes `rebased`. Before `editDocBody` acquires B's row lock,
let a REST PUT on B commit an unrelated new paragraph. The move then sends
its precomputed body as a full replace and removes the acknowledged
paragraph. The row lock serializes the replacement, but does not protect
the read that produced it.

The slug backlink path now passes a transform at `:2628`–`:2633`; the move
rebase path must provide the same guarantee. The new closed-table race test
does not cover this path.

### F9. Folder and cross-space moves still require directory renames

Locations: `server/authorization/resources.ts:189`–`:194`, `:230`–`:233`.

The content rows now move in the right transaction. The same operation then
renames the whole source directory, renames a page's children directory,
and scans the mirror. For a folder with text pages, make the source or
destination mirror parent read-only while Postgres is healthy. The rename
fails and the requested move fails, despite the authoritative rows being
writable. A missing or lagging directory causes the same dependency.

Rule 16 explicitly excludes directory rename for this transition. Calling
the old disk work “binary files and sidecars only” does not limit
`fs.rename(source, target)` to those files. This is the remaining structural
write path from original finding 9, not deferred mirror findings 17–19.

### F10. Folder/space restore still depends on files and takes unrelated trash rows

Locations: `server/trash/service.ts:348`–`:368`, `:510`–`:515`;
`server/content/pageContent.ts:317`–`:334`, `:352`–`:365`.

Deletion fencing is fixed. Restore still scans restored files and skips any
content row without an indexed file (`pageContent.ts:319`). Delete a folder
while its newest child has not reached the mirror, then restore it. The
child's authoritative deleted row survives, but no file is scanned for it,
so it is not restored. The file still decides subtree membership. Neither
the source-row queries nor the transfer loop takes explicit `FOR UPDATE`
locks as the text-page restore does.

The new space helper also selects **every** deleted row for the old slug,
not rows from the space trash item. Create A at `note.md`, write it once,
and trash it separately. Create B at `note.md`, write it once, then delete
the space. Both deleted rows can have the same rev. Restore the space:
both rows map to B's scanned destination id. The transfer deletes A's row
even though A's separate trash item remains. If the two revs are equal,
both inserts request the same destination version; `ON CONFLICT DO NOTHING`
keeps the first version while the second body overwrites the row. The
version and body then disagree. Depending on row order, B can also receive
A's old body. Restoring A's separate trash item now fails because its
content row was consumed. This wrong-batch transfer is introduced by the fix.

### F11. Subtree copy still enumerates and copies the mirror

Locations: `server/storage.ts:3971`, `:3978`–`:3996`, `:4120`–`:4128`.

Leaf copies now read their bodies from source rows and catch a failed mirror
write. Subtree copy still starts with `fs.cp`, walks the copied directory,
and only then looks up authoritative bodies for files it found.

Create a child row while its mirror write is pending, and copy its parent
with children. The missing file is never walked, so the committed child is
omitted. Alternatively, copy a parent with an existing child directory into
a read-only destination: `fs.cp` rejects before the child rows are built.
The new read-only test at `contentFixL1.test.ts:243` passes
`includeChildren = false`, so it bypasses this branch. A source-body lookup
does not fix file-based subtree membership or the mandatory copy operation.

### F15. Version restore still does not restore every whole version

Locations: `server/content/restoreVersion.ts:23`–`:26`;
`server/tables/core.ts:156`–`:167`;
`server/content/derivedWrites.ts:151`, `:183`–`:185`;
`server/storage.ts:2551`, `:3451`–`:3452`;
`server/collab.ts:2460`–`:2463`.

Two original cases remain:

- Restore the currently committed base version. `writeBaseRaw` skips when
  the body is equal, so neither a new rev nor an explicit version is made.
- Give a table's old version `tags: [old]`, an old icon, and an old order.
  Change those properties, then restore the old version. The restore parses
  `TableDoc`, but `composeTableFile` preserves the **current** whole row's own
  properties and the current entry's icon/order. The historical whole body
  is not restored, for either the live or closed path.

The new whole-body helpers also leave some presentation fields stale. For
example, change a board's title/icon, then restore an older board version.
`restoreBoardBody` commits the historical header but updates only
`pages_index.updated_at`; the returned page metadata still has the later
title/icon. Form restore similarly calls a title/text-only index patch.
The existing `reindexTextPageFromRow` helper is used for trash restoration,
not these version restores.

The new frontmatter-only regression test at `contentFixL1.test.ts:300`
covers a doc body field. It does not cover table whole-file metadata, base
no-op restore, or the restored presentation fields.

## Open P2 findings

### N2. New: closing an unedited doc commits another revision

Locations: `server/collab.ts:2167`–`:2170`, `:327`–`:341`.

Open a doc and close the last client without editing it. The writer correctly
returns without a save because `dirty` is false. `writeState` then calls
`persistDoc` unconditionally. The doc branch does not compare the body and
snapshot or return `skip`; it increments the rev and resets the quiet-version
timer. Repeated read-only visits therefore create content revisions and
eventual history entries without content changes. A close after a successful
dirty flush also does a second save. The previous `writeState` only flushed
the dirty-aware writer.

### N3. New: the direct seed indexer treats a canvas as a board

Locations: `server/storage.ts:1437`–`:1468`, `:817`–`:832`,
`:4103`–`:4110`, `:4135`; `server/pageScan.ts:17`.

Copy a retained layer 1 `.canvas` page containing valid JSON. The copy now
sends that JSON to `indexNewTextPages`. `walkIndexesAsPage` returns
`canvas`, but the new indexer has no canvas branch and falls through to
`indexBoardText`. That function marks the entry as `board` and writes a
`folio-id` SVG comment into the JSON file because it has no board header.
Hold the asynchronous mirror write until the copy's synchronous scan
completes. That scan reads invalid JSON and builds an empty canvas index,
so copied text cards lose their derived search text and links. Before that
scan, the seed entry also has the wrong kind. If that header write
fails, the copy fails before inserting its content row. A valid canvas copy
did not previously go through the board writer. The ADR removes canvas in
the next layer; the kind and copy path still exist in this target.

### F20. The new board restore test can pass with the wrong committed scene

Location: `server/collabBoardsRestore.test.ts:54`–`:65`.

The table replacements now check restored data through `readFreshTableDoc`
before their later flush. The board case checks only that the latest version
matches the current row, and that the room has the expected ids. It never
decodes the committed row and compares its scene to the restored target.
After the later `persistDoc`, it again checks only room ids.

Consider a broken restore that changes the room but leaves the row at the
pre-restore scene with the extra element. That row already has a matching
explicit version from `editBoardScene`. All checks at lines 57–61 pass.
The test's later manual persist can repair the row, and the last assertion
still reads only the room. Thus the claimed synchronous committed-scene
guarantee is still not proved. The original negative file-ignore board case
does not supply that missing assertion.

### F21. The retry test can still execute no failed save

Locations: `server/contentSafety.test.ts:168`–`:181`;
`server/collab.ts:147` (`WRITE_DEBOUNCE_MS = 800`).

The test sets a rejecting constraint, opens a room with an existing snapshot,
adds an edit, waits 200 ms, and drops the constraint. With normal scheduling,
the 800 ms debounce has not fired yet. The assertion that the old body still
lacks the edit is expected even with retry entirely disabled. The first save
then runs after the constraint is gone and passes the final checks.

The new CRLF-snapshot case does fix that half of original finding 21.
`contentWriter.test.ts` also has a controlled failure test for close, but it
does not prove the ordinary open-room retry test's claim. Observe an actual
failed attempt before removing the failure condition.

### F22. Several replacement assertions still accept old state; the report overclaims reindexing

Locations: `server/propertiesNonDoc/sidecars.ts:135`–`:144`;
`server/freeNameRename.test.ts:121`–`:125`;
`server/moveRenameKeepsChildren.test.ts:68`–`:72`, `:104`–`:108`;
`server/tagLifecycle.test.ts:201`–`:202`;
`server/storage.ts:3152`–`:3169`;
`docs/content-store/LAYER1-REPORT.md:465`–`:468`.

The sidecar test says “exactly one new version,” but captures no pre-operation
rev or count. If a tag rename updates its sidecar and index while omitting
the content touch, the old row and old version still match and the test
passes. The canvas version replacement has the same missing before/after
check. In the descendant move tests, only the child content row is checked;
a stale grandchild content path/rev can pass while its index path changes.

The tag lifecycle test correctly removes its own repair call. At this
target, production `rewriteTableFormFrontmatter` does **not** add the claimed
property reindex: it only stamps `updated_at`. Add `ext` through that function
for a table or form, then query tags/properties: the committed body changes,
but the derived property index can remain old. The later `22fc8fa` addresses
this area and is outside this review target.

The exact foreign-frontmatter checks were restored in
`storageFrontmatter.test.ts`. Slug rename has a before/after version count.
The report now explicitly discloses the retained timeout and fixed waits.
Those are improvements. The removed rollback fault injection in
`deletePageKeepsChildren.test.ts` still has no equivalent atomicity assertion.
No new `.skip` or `.todo` was found in this fix round. The new
`contentWriter.test.ts:25` mock wraps `writePageContent` to pause/fail calls;
its close test bypasses the real last-disconnect path as described in F2.

### F23. Deleted tests still have retained production owners

Locations: deleted `server/gitHostHooks.test.ts`, deleted
`server/connectGit.test.ts`, deleted `server/gitNativeCases/`;
retained `server/gitProcess.ts:19`–`:46`, `server/git.ts:56`,
and `server/storage.ts:2943`.

Most content-related `gitNative` coverage now has useful replacements in
`gitNativeRetained.test.ts`. The following deletions still lack a moved test
or a deleted owner:

- Host-hook isolation: `gitProcess.ts` and `commitAll` remain. A host global
  hook that rejects a commit is the concrete input the deleted test covered;
  a regression that omits the hook override has no replacement here.
- Repository connection: the HTTP route was removed, but
  `connectSpaceToRepo` remains dead production code. Its deleted test file
  was not replaced; the report merely defers the module.

Repository URL validation has existing coverage in
`server/spacesRepoUrl.test.ts:189`–`:195`; that retained check does not need
to be recreated in `gitNativeRetained.test.ts`.

Tests for deleted `gitSync.ts` and its removed sync/reset routes do match
removed modules. The fix round deletes no additional test files wholesale;
its restore and frontmatter test extractions have destination files.
The report's planned layer 2+3 cleanup does not meet the requested
deleted-test/retained-module check at this commit.

### F24. Sync coverage misses helpers extracted by this fix

Locations: `.claude/skills/verify-page-write-order/SKILL.md:209`–`:236`;
`tla/page-write-order/check.sh:116` onward;
`server/content/debouncedWriter.ts:15`, `server/content/offlineCreate.ts:40`.

The binding hash is correct for the target: a read-only `git diff
--name-only 74388dd 4d1ee40 -- <covered paths>` returned no changes. The
pending-sync code searches only `server` and `db`, as required. The five
omissions named in original finding 24 are now listed.

The split moved the debounce implementation, offline seed decoder, and room
normalization into `content/debouncedWriter.ts`, `content/offlineCreate.ts`,
and `content/roomText.ts`. None is in the coverage list. Change the debounce
helper so `flush()` returns without running pending work, or change offline
decoding to create a fresh seed instead of keeping client history: the
covered diff stays empty and the script can still report “in sync.” These
helpers control save completion and CRDT identity that the model promises.
The binding table also still points to moved retry constants in `collab.ts`
and calls implemented symbols “planned.” The file list needs to follow the
actual transition code, not just its former callers.

## Module split assessment

I compared the moved function bodies with `bcfeeaf`. These were unchanged,
apart from import qualification where needed: backup/prune, debounce writer,
connection-failure classification, filename helpers, path guards, orphan-temp
cleanup, room normalization, offline-state decode, Yjs-engine selection,
asset save/mode functions, the three Confluence helpers, and trash path
mapping/sidecar restoration. Asset routes retain their role/scope checks,
validation, response status, and storage-mode dispatch in `routesAssets.ts`.
The new imports do not add eager calls across the storage/collab cycles in
the inspected helpers. Typecheck found no unresolved call sites at HEAD.

`roomSnapshot.ts` and `derivedWrites.ts` contain semantic fixes, not just
moved code. Their changes are reviewed above. N1 and N2 arise from the new
save-owner behavior; N3 arises from the new direct-seed indexer. F10's new
space restore selector and F24's incomplete coverage are also consequences
of this round. Therefore “No behaviour changed” in the split report cannot
serve as a verification result for the combined commit.

The restore tests moved to dedicated files, the foreign-frontmatter test moved
with its assertions, and the board fixture is shared. Their move alone does
not weaken the checks. The remaining assertion gaps are identified by
scenario above.

## Result

Seven original findings are fixed by source inspection and the named
assertions. Fourteen remain partly fixed. Three additional defects remain
open. No original finding is wholly unchanged, so none receives a “not
fixed” verdict. The deferred findings are excluded. Runtime, failure recovery,
and model-to-code equivalence have not been established by this review's
allowed typecheck.
