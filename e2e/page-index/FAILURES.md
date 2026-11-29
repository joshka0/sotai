# Page index: failure list

This list is the contract for the end-to-end gate of ADR 0025 and its
runtime contract (`docs/adr/0026-page-index-runtime.md`). An independent
author turns each item into a test against the real server and Postgres.
Each test ends with a report, its trace and the command that reproduces it.

Accepted decisions (2026-10-29) that the tests rely on: REST and MCP saves
wait for the index; a save whose index does not finish within its deadline
answers 200 with `indexPending: true`; the retry columns `index_attempts`,
`index_retry_at` and `index_failed_rev` exist on `page_content`.

## Terms

"The index of page P matches its content" means all of these, read through
the public API:

- the title in the page tree, in search results and in
  `GET /api/pages/:id/meta` is the title of the latest committed body;
- a search for a word that only the latest body holds finds P, and a search
  for a word that only an earlier body held does not;
- the headings, blocks, tags, front matter properties and outgoing links in
  `GET /api/pages/:id/meta` are those of the latest body;
- each outgoing link's `kind`, `targetPageId` and `targetPath` name what the
  link names now, and `fragmentResolved` is true only if the target now has
  that heading or block id (`null` for a target the reader cannot see);
- backlinks of each target list P exactly when P's latest body links to it;
- the index-only fields (order and icon of base, PDF and Office pages) keep
  the last value their setters wrote.

"`updatedAt`" is the content modification time. Over the saves of one page
it never decreases, and once P is clean it equals
`page_content.updated_at` (read with `psql`). Wall-clock bounds hold only
while the database clock does not move back.

"Clean" means `indexed_rev = rev` in `page_content` and no stale link row.

"Converges" means: within 90 seconds after the last write, or after the last
blocking lock is released, with no further request that writes, the index
matches the content. Poll; do not sleep a fixed time.

"psql" means `docker exec <db> psql`. "Lock R" means: in a psql session,
`BEGIN;` then `SELECT ... FOR UPDATE` on row R, and keep the transaction
open. "Release" means `ROLLBACK` in that session.

"Block indexing for P" means: lock the `pages_index` row of a page that P
links to. P's index writer then cannot take `KEY SHARE NOWAIT` on it.

## Concurrent saves of one page

1. Two REST `PUT` saves of one page start together with different bodies.
   After both succeed, the index matches the body that committed last (read
   the page body to learn which). Repeat 50 times. (F1, F2.)
2. A collab edit flushes while a REST `PUT` of the same page runs. The index
   converges. (F1.)
3. A property save and a body save of one document run together. The front
   matter properties and the title come from the same committed body. (F2.)
4. During a burst of saves of one page, poll `GET /api/pages/:id/meta`. No
   response pairs the title of one body with the headings, tags or front
   matter of another. (F0, R7.)
5. During a burst of saves of one page, read the title with sequential reads
   (each read starts after the previous response ends). Once a read shows a
   later save's title, no later read shows an earlier one. (F1.)

## Pool and locks

6. Start 30 concurrent property saves of one document, mixed with 30 body
   saves of it. Every request finishes within 30 seconds, and a read of
   another page answers within 5 seconds during the burst. (F5, R6.)
7. Repeat item 6 for a board (sidecar properties) and a data table (embedded
   properties).
8. Rename page A while 20 saves of A and of B (B links to A, A links to B)
   run. The rename succeeds; no request fails with a deadlock error; the
   server log has no `deadlock detected`. (F6, R5.)
9. Rename cycle (R5 cycle 1). B links to A, and the rename of A rewrites B.
   1. Lock B's `pages_index` row in psql.
   2. Save B. Checkpoint: `pg_locks` shows B's index writer holding B's
      content row and waiting for B's `pages_index` row.
   3. Within 1 second (the save's index deadline is 2 seconds), start the
      rename of A. Checkpoint: `pg_locks` shows the rename holding
      A's `pages_index` row `FOR UPDATE` and waiting for B's content row.
   4. Release the psql lock.
   Required: B's index writer fails its `KEY SHARE NOWAIT` on A at least
   once and rolls back (the Postgres log shows `could not obtain lock on row
   in relation "pages_index"`); the rename and the save both succeed (the save
   answers 200 with `indexPending: true`, or 200 with the index already
   current, when the writer's retry within its deadline finds A's new path);
   no deadlock error; B's index converges to its content and to A's new path.
10. Delete cycle (R5 cycle 2). B links to A.
    1. Lock B's `page_links` rows in psql.
    2. Trash A. Checkpoint: `pg_locks` shows the delete holding A's
       `pages_index` row and waiting for B's link rows.
    3. Save B. Required: B's save answers 200 with `indexPending: true`
       while the delete holds A's row (its writer's `NOWAIT` failed).
    4. Release the psql lock.
    Required: both succeed; no deadlock error; B's link to A converges to
    unresolved.
11. Move a folder holding pages that link to each other while their editors
    flush. No deadlock error. (F6.)

## Link resolution

12. B links to A with `[[A#Heading]]`. Change the heading in A. Without a
    save of B, B's link converges to `fragmentResolved = false`; restore the
    heading and it converges to `true`. Repeat with a block id `#^id`.
    (F4, R2.)
13. As item 12, with A and B saved concurrently many times. (F4.)
14. As item 12, with A and B in two spaces and an app link by A's id. A
    viewer who cannot read A gets `fragmentResolved = null`. (R2.)
15. Rename A, or move it to another folder, while B's editor flushes. B's
    link converges to A's new path without a save of B. (F7, R3.)
16. B's wikilink names a page that does not exist. Create it: B's link
    resolves without a save of B. Trash it: unresolved. Restore it: resolved
    again. (R3.)
17. B links by folder route into space S1, which does not exist yet. Create
    S1 and the folder's index page: B's link converges without a save of B.
    Delete S1: B's link converges to unresolved. Restore S1 from the trash:
    it comes back as `<S1>-restored`, a new space for links, so B's link to
    `S1` stays unresolved and a second link of B to `<S1>-restored`
    converges to resolved. (R3 absent, deleted and restored spaces. The same
    slug does not come back; that is future work in R3.)
18. Without a save of the source page, its link converges after each of: an
    import batch adds the target; an attachment is uploaded, moved and
    deleted; a space appearance asset that a page links to is replaced; a
    space is created and deleted. (R3 generation writers.)

## Deadline, failure and crash

19. Block indexing for P. A REST `PUT` of P and an MCP update of P each
    answer within 3 seconds with 200, the committed body and
    `indexPending: true`. A collab edit of P persists (read the body back)
    without waiting. Release: P converges without a further write. (R1.)
20. Crash with a committed claim (one replica). Block indexing for P; save P
    and confirm the body committed. Checkpoint: psql shows
    `index_retry_at > now()` for P (the sweeper's committed claim) and the
    sweeper's backend waiting or retrying. `SIGKILL` the server; release the
    lock; start the server. Required: P converges with no request that
    writes, after the lease expires (within 45 seconds plus the poll).
    (F3, R4.)
21. During a burst of saves, `SIGKILL` the server at a moment when psql shows
    at least one page with a claim (`index_retry_at > now()` and
    `indexed_rev < rev`); repeat until that holds. Start the server. Every
    saved page converges with no request that writes. (F3, R4.)
22. Kill the claim owner, two replicas. Block indexing for P and save P.
    Checkpoint: psql shows a claim on P and, through `pg_stat_activity`,
    which replica's backend holds it. `SIGKILL` that replica only and
    release the lock. Required: the other replica claims P again after the
    lease expires (psql shows a new `index_retry_at` token) and P converges
    with no request that writes. (R4 expiry.)
23. Failure midway through the index transaction. Lock one of P's
    `page_headings` rows in psql, then save P with new headings. Checkpoint:
    `pg_stat_activity` shows P's index writer waiting on that row, after it
    has started writing P's rows. Terminate that backend
    (`pg_terminate_backend`). Required: while the lock is held, no metadata
    response for P shows any part of the new body; after release, P
    converges with no request that writes. (F3, R1.)
24. Pause the Postgres container for 5 seconds while a save of P is blocked
    under "block indexing". Resume Postgres, then release the lock. P
    converges with no further write. (F3.)
25. Parse cap. Save a body the index cannot parse. Required, through psql:
    `index_attempts` reaches 3 and `index_failed_rev = rev`; then for 60
    seconds `index_attempts` and `index_retry_at` do not change. Other dirty
    pages converge meanwhile. A later valid save resets `index_attempts` to 0
    and P converges. Repeat 50 times with a valid save right after an invalid
    one: `index_failed_rev` never equals the valid revision. (R4 guards.)
26. Two server replicas on one database index and sweep the same pages while
    both receive saves. Every page converges; item 5 holds on each replica;
    no request waits more than 30 seconds. (R4.)
27. Run the migration on a database that holds trashed pages, pages whose
    bodies do not parse and live pages. Every live page that parses
    converges; the others do not delay it. (R4.)
28. Shutdown while 20 index runs wait on a psql lock: the server process
    exits within 15 seconds, and psql shows no session of it left. (Runtime
    contract, shutdown.)

## Other kinds and paths

29. A property save of a PDF, Office or board page moves `updatedAt`. (Holds
    at main; keep it holding.)
30. Opening a page in the editor (room snapshot initialization) and a client
    snapshot upload leave `updatedAt` and `page_content.updated_at`
    unchanged. (Snapshot-only writers.)
31. Restore an earlier version of a document, a table, a form and a base.
    Each index matches the restored body. (R1.)
32. Copy and trash-restore a page of every kind (doc, board, table, form,
    base, PDF, Office). The index matches the body, and the index-only order
    and icon and the sidecar properties survive. (R1 authoritative fields.)
33. OCR. Upload a PDF whose text holds the word `OLDMARKER`; when its OCR
    finishes, a search for `OLDMARKER` finds the page without a further
    write. Replace it with a PDF whose text holds `NEWMARKER` while the OCR
    of the old blob still runs, and let that OCR finish late (psql shows the
    old job finished). Required: `NEWMARKER` finds the page, `OLDMARKER` does
    not. (R1 OCR.)
34. Edit a table and a board through their rooms. Their titles and search
    text converge. (Writer inventory: today they are never indexed.)
35. Rename a page whose H1 changes, while comments are anchored in its text.
    The anchors stay attached after the automatic slug rename. (Retained
    `replaceYText` behavior; must not regress.)
