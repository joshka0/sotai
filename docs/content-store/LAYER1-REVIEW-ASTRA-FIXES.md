# Layer 1 final repairs: cross-family review

Target: `git diff 90f827a 1539fd4` on `feat/content-store`. Date: 2026-10-24.
Reviewer: astra. Review commit: none (uncommitted, as the brief requires).

**Verdict: 2 open findings (both P2). No new P1.**
FR1–FR5 and FR7–FR10 have a source repair and a regression test. FR9's
repair is too broad and turns one derived writer into a failure after its
structural change committed. The form title repair re-serializes frontmatter
and changes own property values.

The worktree moved during the review (`HEAD` reached `f4f0a89` and layer 2+3
files appeared). Every read below uses `git show 1539fd4:<path>`. I edited no
product code and no test.

## Limits

- Source review with caller tracing. No test, gate, model check, browser,
  container or `npm test` ran.
- `npm run typecheck` exited 0. The worktree advanced before the run
  finished, so I do not use it as a clean gate for `1539fd4`.
- Failing scenarios below follow from source or from a Node probe of
  `gray-matter`. They are not new runtime reproductions.
- FR6 is deferred by the brief and is not scored.

## Finding status

| Item | Status | Evidence (target lines) |
| --- | --- | --- |
| FR1 closed doc rename | Fixed | `server/content/rename.ts:8-11`, `server/collab.ts:1959-2005`, `server/content/pageContent.ts:144-151` |
| FR2 live doc/table rename | Fixed | `server/collab.ts:2066-2077`, `server/content/rename.ts:14-17` |
| FR3 room opens during replace | Fixed | `server/content/liveSnapshot.ts:7-26`, `server/content/pageContent.ts:144-158` |
| FR4 first table open | Fixed | `server/content/roomSnapshot.ts:69-99`, `server/collab.ts:983-999`, `1633-1648`, `1884-1886` |
| FR5 pre-lock derived writes | Fixed for the listed owners | `server/storage.ts:3089-3118`, `3207-3263`, `3306-3326`, `3361-3400`, `server/content/derivedWrites.ts:149-190`, `server/tables/columns.ts:60-88` |
| FR7 offline-ID editor handoff | Fixed | `web/src/app/offline/sessionIdentity.ts:1-12`, `web/src/editor/collab.ts:128,218`, `web/src/editor/index.tsx:304-305`, `web/src/editor/CodeMirrorHost.tsx:97-101` |
| FR8 quiet-version timer | Fixed | `server/content/versions.ts:28-77`, `server/content/pageContent.ts:157` |
| FR9 deleted/missing vs no-op | Partly fixed; new defect | `server/content/pageContent.ts:135-142`; see FR-A |
| FR10 retained test coverage | Fixed as coverage | `server/collabTablesRestore.test.ts:114-155`, `server/spaceTitleIndependence.test.ts`, `server/gitRemoteRetained.test.ts` |
| New: form rename re-serializes own properties | Open P2 | `server/content/rename.ts:20-28`; see FR-B |

## FR1. Closed document title rename

Fixed. `renameDocDirect` now delegates to `editDocBodyWith`
(`rename.ts:8-11`). That function locks the row, merges the locked snapshot,
applies `replaceFirstH1` to the CRDT text, and returns body, `ydoc` and
`version` together (`collab.ts:1971-2001`). `writePageContent` commits them
with `rev + 1` (`pageContent.ts:144-151`). A reopen reads the new snapshot
(`roomSnapshot.ts:82-86`).

The old failing sequence (rename a closed document, reopen, type, flush,
get the old title back) can no longer occur: the committed `ydoc` holds the
new H1.

Test: `contentFinalWrites.test.ts:57` renames, reopens and flushes. It would
fail on `90f827a` because the old `renameDocDirect` never wrote `ydoc`.
It is barrier-free and synchronous; no timing.

## FR2. Live title rename

Fixed. `applyH1Rename` now calls the synchronous content writers
(`collab.ts:2066-2077`): a doc through `editDocBodyWith`, a table through
`updateTableDoc`. Both write body, `ydoc`, `rev` and an explicit version
before they return. They publish the committed snapshot after COMMIT
(`pageContent.ts:153-161`). The debounced 800 ms flush is no longer the only
persistence path.

Test: `contentFinalWrites.test.ts:68` checks body, `rev + 1` and
`listPageVersions()[0].rev` immediately after the rename returns, for a doc
and a table. It fails on `90f827a` (the old helper only mutated the room and
the index). No timing use.

## FR3. Room opens while a replacement runs

Fixed. Two changes close the ordering the finding describes:

- `writePageContent` merges the room found under the row lock into the
  working snapshot before `apply` (`pageContent.ts:144`,
  `liveSnapshot.ts:7-18`). A room that seeded before the lock participates.
- `publishSnapshot` looks the room up again after COMMIT
  (`pageContent.ts:155`, `liveSnapshot.ts:22-26`). A room created after the
  merge gets the committed update.

The restore writers no longer capture `roomDoc` before the lock
(`restoreRoom.ts:25-95`); they use this shared path.

I traced both interleavings:
- Room completes initialization before the writer locks: its state is merged.
- Room is created or still blocked in `initRoomSnapshot` when the writer
  locks: the writer sees an empty doc and skips the merge, and the post-commit
  publication fills the room. The blocked initializer then applies the same
  snapshot, which is idempotent. `ensureDocSeeded` removes a room whose seed
  fails, so a published snapshot cannot land in an abandoned room.
- Room initializes after COMMIT: it reads the committed row.

Tests: `contentFinalWrites.test.ts:78`, `:142`, `:154` pause before the write,
open and edit the room, then release. They check doc, table and board room
state against the committed body. All three fail on `90f827a`. The pauses are
real barriers, not sleeps.

## FR4. First table open

Fixed. `initRoomSnapshot` takes the row lock and, in that one transaction,
either adopts the committed `ydoc` or seeds from the locked body and stores
that one history (`roomSnapshot.ts:77-99`). Doc, table and board binding all
use it (`collab.ts:983-993`, `1633-1641`, `1884-1886`). The separate snapshot
load and the `reconcile*` helpers are gone, so a failed snapshot read cannot
be mistaken for "no snapshot".

`tableRoots`/`boardRoots` allocate no structs before seeding, so
`mergeLiveSnapshot`'s empty-state check is not fooled by root allocation.

Test: `contentFinalOpen.test.ts:18` holds a real row lock, starts
`bindState`, waits for a real lock wait (`pg_stat_activity`), commits a
changed table body inside the lock holder, then releases. It checks the room
and the stored snapshot against the committed table. It fails on `90f827a`
with two independent seeds.

The test waits by polling for the database lock (100 ms interval, 15 s
deadline), not by a fixed sleep. Outcome is deterministic when the lock
exists; it is the only new test that waits on an external state rather than a
barrier.

Residual behavior change, not a finding: a table whose Postgres body does not
parse and whose `ydoc` is NULL now fails to open (`collab.ts:985-987` throws)
instead of opening in "raw file" mode. Only a corrupt row or a direct database
write reaches this, and the committed row is the source of truth.

## FR5. Pre-lock derived writes

Fixed for the owners the finding lists:

- Document PUT: icon and cover are resolved from `currentFolioKeys(row.body)`
  under the lock (`storage.ts:3103-3109`).
- Closed table/form title: `renameTableFile` goes through `updateTableDoc`
  (`rename.ts:14-17`, `derivedWrites.ts:161-190`); `renameFormDirect` rewrites
  from the locked body (`rename.ts:20-26`).
- Column type change: `updateColumn` derives the conversion from the merged,
  locked table and applies a patch to that state
  (`columns.ts:60-88`).
- Icon/order helpers read order/icon from `row.body`: `setBoardIcon`
  (`storage.ts:3207-3213`), `setTableOrder`/`setTableIcon` (`3228-3250`),
  `setFormOrder`/`setFormIcon` (`3249-3268`), `writeBoardSvg`
  (`3314-3328`), `setBoardTitle` (`3434-3442`), `composeTableFile`
  (`3361-3364`), `writeFormDoc` (`3494-3500`), `healFormTablePath`
  (`3538-3543`).

Tests: `contentFinalWrites.test.ts:90` (concurrent icon), `:100` (table/form
content), `:116` (cell value). Each pauses before the second writer's lock.
All three fail on `90f827a` for the stated reason (the first writer writes a
value it read before the lock). No timing.

I found no remaining pre-lock derivation in the listed owners. The new
`composeTableFile` ignores `entry.explicitOrder`/`entry.icon` whenever a
locked body is supplied; the remaining callers pass one
(`derivedWrites.ts:178-179`, `tablePersist.ts:94,188`,
`tables/core.ts:146`, `storage.ts:3394`).

## FR7. Offline-ID editor handoff

Fixed.

- `usePageSessionKey` keeps the previous dependency key when `pageId` changes
  through an assignment (`sessionIdentity.ts:5-11`; the assignment map is set
  in `events.ts:32` before listeners run).
- `useCollabSession`'s effect now keys on `sessionKey`
  (`collab.ts:128,218`), so it does not tear the session down while
  `attachOfflineSession` renames the provider room
  (`collabOffline.ts:212-229`).
- The editor is keyed by `session.doc.guid` (`index.tsx:305`), and the view
  no longer depends on the `services` object (`CodeMirrorHost.tsx:97`); page
  context is applied through `servicesCompartment` (`:100-101`).

Test: `idAssignment.dom.test.tsx:44` creates a local page, pauses the
acknowledgement, types before and during the handoff, releases, swaps the
`pageId` prop, and types again. It asserts one document, the same view, the
same caret, focus and the complete text. It fails on `90f827a`: the old
dependency on `pageId` unmounted the editor and created a second doc.
The pause is the acknowledgement promise, not a timer.

The test mocks the websocket and ack transport but uses the real editor,
Yjs, offline handoff and IndexedDB fallback. It does not assert the provider
room name, which the finding does not require. Board offline handoff is a
separate path and is not part of FR7.

## FR8. Quiet-version timer

Fixed. `noteCommittedFlush` replaces a job that carries the committed `rev`
and cancels an earlier timer (`versions.ts:43-48`). `writeTimerVersion`
revalidates job identity and `rev` after it locks (`versions.ts:62-70`). A
failed job keeps its revision and retries with the 2 s/60 s cap
(`versions.ts:28-42`, `retryPolicy.ts`). The stale callback therefore cannot
version a newer flush early, and a failed attempt is not lost.

Tests: `contentFinalVersions.test.ts:43` fails the timer transaction, advances
past the retry, then recovers with no new edit and checks the version.
`:55` pauses the old timer on the row lock, commits a newer flush, and checks
that rev 3 is not versioned early and is versioned after the new quiet
period. Both use fake timers and explicit barriers; they fail on `90f827a`.

Verification observation (not a finding): `PageRoom.tla:148` now requires
`rowLock = "none"` for `TimerFires` and models a waiting timer as a stutter.
This is sound for the outcome given the identity/rev discard, but the model
no longer explores the exact early-version interleaving; only the SQL test
guards that check now. The verify skill states this limit.

## FR9. Deleted/missing versus no-op

Partly fixed; see FR-A. The direct writers now throw 404 on a deleted or
missing locked row (`pageContent.ts:135-142`), and the route maps that to
404. Test `contentFinalWrites.test.ts:128` deletes the page after the PUT
pre-read and checks 404 plus unchanged trashed content. It fails on
`90f827a` (200 with a no-op). `touchPageContent` now skips non-text kinds so a
binary page's property edit does not ask for a text row (`pageContent.ts:283-285`).

## FR10. Retained test coverage

Fixed as coverage, as the report states. These assertions pass on the
baseline by design; they restore checks the earlier rewrite dropped:

- `collabTablesRestore.test.ts:114-155`: unchanged row identities, no
  value-change events, all cell values, and a reordered column restore.
- `spaceTitleIndependence.test.ts:12`: root, live root and child title
  renames keep the space name and `.folio` bytes.
- `gitRemoteRetained.test.ts`: all seven deleted branch/default/askpass/URL
  cases, with native `git init` and a real dumb-HTTP fixture.

The added Git tests use 30 s timeouts. They are new tests, not a change to an
existing test.

Minor gap: `spaceTitleIndependence` calls the rename writers directly, not
the HTTP rename/slug route, so a `noteSpaceNameChange` regression on a root
*slug* rename would still evade it. The deleted cases covered the title
writer, which this test does cover.

## New findings

### FR-A (P2). The blanket 404 also breaks derived writes after their structural change commits

Location: `server/content/pageContent.ts:135-142`.
Callers: `server/collab.ts:2192-2218` (`rewriteLinksAfterMove`, doc sources)
and `server/collab.ts:2317` (`movePage` relink), reached by
`collab.renamePageSlug` (`server/routes.ts:785` for canvas/base) and
`server/filePages.ts:88` (`replaceFilePage`). Those routes do not hold the
authorization tail, so a structural delete of another page can run during the
relink.

Failing interleaving:

1. A page `S` links to a page that is being renamed or has its file extension
   changed. The route is outside an authorization transaction.
2. `rewriteLinksAfterMove` reads `S` through `storage.getEntry` and enters
   `editDocBodyWith(S, ...)`. `requireEntry` succeeds.
3. A concurrent `deletePage(S)` commits, or marks the content row trashed
   first. `writePageContent` now sees `deleted` and throws `notFound`.
4. The exception leaves `rewriteLinksAfterMove`, then `renamePageSlug` or
   `replaceFilePage`, after the path change already committed. The client
   receives 404 for a rename that happened, and the remaining backlinks are
   not rewritten.

Wrong result: a successful structural change is reported as failed, and the
link set is left partly stale.

Before the change, `writePageContent` returned `deleted` and `editDocBodyWith`
returned the stale meta without writing, so the sweep continued. The canvas
branch catches the error (`collab.ts:2250-2263`); the doc branch does not.

Fix direction: keep the terminal no-write result for derived/background
writers (a write option, as `collabFlush` is) or catch `notFound` per source
in both relink loops. The user-facing PUT/MCP writers should keep the 404.

### FR-B (P2). A form title rename re-serializes the whole frontmatter and changes own property values

Location: `server/content/rename.ts:20-28`.

`renameFormDirect` parses the locked body with `gray-matter` and writes it
back with `matter.stringify(parsed.content, { ...parsed.data, title })`. The
old path went through `writeFormDoc`, which uses `serializeFormFile` plus
`withTablePageFields(..., carryFrom = prev)` to keep every non-reserved key
byte for byte. `gray-matter` turns YAML dates into `Date` objects and
`stringify` writes them back as timestamps.

Probe against the repository's `gray-matter`:

```
input:  due: 2024-05-01
output: due: 2024-05-01T00:00:00.000Z
```

Failing sequence:

1. A form has an own property `due: 2024-05-01` in its frontmatter.
2. Rename the form through `POST /api/pages/:id/rename` (or undo the rename).
3. `renameFormDirect` writes the ISO timestamp back, and
   `reindexTextPageFromRow` indexes the changed value.
4. The source view, export and the file mirror now show a different value;
   comments and quoting in the frontmatter are also lost.

The old writer preserved the raw key. This is a body write that changes
values the user did not edit, which rule 19 does not allow. The new FR5 test
(`contentFinalWrites.test.ts:100`) only checks that concurrent prose survives;
it does not check own properties.

Fix direction: set only `title` in the locked body with
`writeFrontmatterKeys`, or reuse `writeFormDoc`'s `serializeFormFile` plus
`withTablePageFields(..., carryFrom = row.body)` from the locked row.

## New-defect checks

- **Deadlocks / lock order.** `writePageContent` locks only its row, except
  when it reuses an authorization transaction's client, where it does not
  wait for the tail. `initRoomSnapshot` and `writeTimerVersion` lock only the
  content row. No transaction waits for the authz tail while it holds a row
  lock. The new `applyH1Rename` write and the version timer add no second
  lock.
- **Lost writes.** The row lock covers the merge and the write. The room is
  merged under the lock and published after COMMIT. The version job
  revalidates identity after the lock. No lost update found in the change.
- **Acknowledged before COMMIT.** All new writers await
  `writePageContent`, which resolves after COMMIT (or registers an
  `afterCommit` action inside an authorization transaction). Publication,
  mirror scheduling and the version deadline all follow COMMIT.
- **Room published before COMMIT.** `publishSnapshot` runs in `after()` or in
  `afterCommit`, never inside the locked callback.
- **Wrong-row transfers.** `updateTableDoc`, `writeTableDoc`,
  `writeBoardSvg`, `editDocBodyWith` and the restores read and write the same
  page id under its lock. No cross-row transfer found.

## Deleted, skipped, loosened tests

- No test file was deleted (`git diff --diff-filter=D` is empty).
- No `skip`, `todo` or `.only` was added, and no existing timeout or matcher
  changed. `contentRoomSave.test.ts` only moves its pause point from
  `storeSnapshot` to `initRoomSnapshot`.
- The 30 s timeouts in `gitRemoteRetained.test.ts` are on new tests.
- The two new DB tests that poll (`contentFinalOpen`) and the two fake-timer
  tests are the only new tests that depend on an external schedule. The
  polling test waits for a real lock, and the fake-timer tests await explicit
  transaction barriers.

## Observations (not counted)

- `writeTableDoc` and `writeBoardSvg` no longer skip an identical body
  (`storage.ts:3387-3400`, `3306-3328`). Every identical non-live save now
  bumps `rev` and inserts a version. This is what lets an unchanged
  replacement clear a room opened during the write (FR3 tests at
  `contentFinalWrites.test.ts:142,154`), and rule 6 can justify the version,
  but it adds history entries that the old code skipped.
- The TLA `TimerFires` restriction above is a verification limit, not a
  product defect.
- The review's "files are the source of truth" documentation now conflicts
  with the layer 1 source of truth (Postgres) in
  `docs/HANDOFF.md`/`AGENTS.md`. Separate from this change set; cleanup for
  the layer 2+3 doc pass.

## Tests I read as likely to fail without their fix

`contentFinalWrites` FR1/FR2/FR3(3)/FR5(3)/FR9, `contentFinalOpen`,
`contentFinalVersions` (2), and `idAssignment.dom` all fail on `90f827a` by
the scenarios above. `spaceTitleIndependence` and `gitRemoteRetained`
restore coverage and do not claim a baseline failure. The `collabTablesRestore`
additions also restore coverage.
