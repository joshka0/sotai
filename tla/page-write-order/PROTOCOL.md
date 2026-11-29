# Page write protocol

This is the write protocol that the TLA+ model in this directory checks:
`PageWriteOrder.tla` for one page, and `PageTree.tla` for a page with a
child. It applies to the text kinds of ADR 0007: `doc`, `board`, `table`,
`form` and `base` (see "Kinds" for what the model proves for
each). The combined layers 2 and 3 keep every non-mirror rule. ADR 0007,
amendment 2026-10-23, removes the mirror. Rule numbers stay fixed.

Status: mirror-free contract. The verify skill binds the checked model to
the production source and states the abstraction limits.

## Terms

- **Row**: the `page_content` row of one page. It holds the body, the
  revision `rev`, trash flag and collaborative snapshot `ydoc`. A snapshot
  changes only in a transaction that holds the lock on this row.
- **Lock the row**: `SELECT ... FROM page_content WHERE page_id = $1 FOR
  UPDATE`, at READ COMMITTED.
- **Write**: one Postgres transaction that changes the row.
- **Live room**: the collab room (`Y.Doc`) that this server process holds
  for the page.
- **Authz tail**: the process-wide queue of `authorizationTransaction`
  (`server/authorization/store.ts`).

## Rules

Each rule names the mutant in `mutants/` that removes it and the property
that then fails.

1. **Read under the lock.** Every write starts with lock the row. It reads
   the body, `rev`, `ydoc` and the trash flag from the locked row. It
   uses no value that it read before the lock. (The model checks this for
   the collab flush. It gives the other writers the locked values.)
   Without it: `read-before-lock`, `NoLostUpdate` fails.

2. **Merge, do not overwrite.** A collab flush merges the room's Yjs state
   into the locked `ydoc` (`Y.applyUpdate`). The new body is the
   serialization of the merged document. A full-body replace (REST PUT, the
   MCP `update_page` tool through `collab.editDocBody`, restore) applies
   its change as a diff to the locked `ydoc` (rule 13 adds the live
   room).
   Without it: `flush-overwrites`, `NoLostUpdate` fails.

3. **One transaction.** The body, `ydoc` and `rev = rev + 1` change in
   the same transaction. Every commit increments `rev`: body writes, move,
   rename, delete and restore.
   Without it: `snapshot-separate-tx`, `SnapshotMatchesBody` fails.

3a. **A snapshot-only store is flagged.** Restated 2026-10-30 (lead ruling;
    ADR 0025 round 5). When a room's save cannot commit, the room's state is
    stored as the snapshot alone, under the row lock, and the row is flagged
    `ydoc_ahead`: when `persistDoc` cannot look its page up (the room then
    retries), and when shutdown's budget runs out (the process then ends).
    The body and `rev` do not change. A write that stores a snapshot built
    with its body clears the flag; a write that keeps the locked snapshot
    keeps it. A room that opens on a flagged row is unsaved, so its save
    commits the stored edits. Only an unflagged row has a snapshot that
    matches its body; a flagged snapshot extends the body.
    Without it: `snapshot-only-unflagged`, `SnapshotMatchesBody` fails;
    `snapshot-write-keeps-flag` and `flagged-open-clean`, `AheadSaved` fails.

4. **Fence a deleted page under the lock.** A write that finds the trash
   flag set on the locked row writes nothing. The collab flush drops its
   state. REST and MCP return 404. Delete sets the flag on the same row,
   under the same lock. Its afterCommit closes the live room before the
   authz tail lets the next structural write in. A flush retry needs no
   other fence: it runs rules 1 to 4 again.
   Without it: `no-deleted-check`, `NoResurrection` fails.

5. **Derive a body from Postgres.** A write that builds its new body from the
   old body reads the old body from the locked row in the same transaction
   (and from the live room, rule 13). It never builds a write from an earlier response. This covers `rewriteLinksAfterMove`
   (`server/collab.ts`) and any MCP tool that patches a body: each link
   rewrite after a
   rename or move is a body write of the linking page under rules 1 to 6
   and 13, one transaction per page, after the move commits. So a caller
   that reads and writes a body moves to Postgres as one unit.
   The `relink-reads-mirror` mutant is removed: no file reader or mirror
   value exists in `Target` or `BodyObserved`. `read-before-lock` still
   checks stale reads in the collab flush. No `mcp-reads-mirror` config
   exists in the starting model; MCP remains a full-body replace.

6. **Explicit versions in the write.** A REST PUT, an MCP update, a rename, a
   move, a restore of a version and a restore from trash insert their
   `page_versions` row (`rev`, body) in the write transaction.
   Without it: `version-after-commit`, `ExplicitVersions` fails.

7. **Restart the 90 s timer at each commit.** Each committed collab flush
   sets the page's version deadline to now + 90 s, also when the timer is
   already armed. A keystroke does not start it. When it fires, one
   transaction reads the committed body and `rev`, and inserts a version
   unless one exists for that `rev` or the page is in the trash.
   Without it: `timer-armed-on-edit`, `VersionOfBody` fails;
   `timer-not-restarted`, `TimerWaitsQuiet` fails.

8. **A restore keeps the tombstones.** A restore of a version is a diff
   applied to the locked `ydoc` (rule 2). It never stores a new Yjs
   document built from the version text.
   Without it: `restore-resets-snapshot`, `RestoreHolds` fails.

9. Removed (ADR 0007, amendment 2026-10-23).

10. Removed (ADR 0007, amendment 2026-10-23).

11. Removed (ADR 0007, amendment 2026-10-23).

12. **Lock order.** A structural write (move, rename, delete, restore from
    trash) joins the authz tail first, then locks rows. A body write locks
    only its row. No transaction waits for the authz tail while it holds a
    row lock. Inside the authz tail, the order of a structural write's row
    locks is free: the tail lets only one structural write run, and a body
    write locks one row. The tree model lets a delete lock its rows in either
    order and passes.
    This argument covers the page-row locks the model has. Artifact blob
    rows are outside it: ADR 0045 orders them after the page row for every
    writer, a source obligation checked by `artifactLockOrder.test.ts`
    (2026-11-17, JOS-53).
    Without it: `lock-order-inverted` (the delete locks the row first, the
    move still joins the tail first): TLC reports `Deadlock reached`.
    `tree-no-authz-tail` (move and delete lock the subtree without the
    tail, in opposite orders): `Deadlock reached`.

13. **A replace goes through the live room.** When a room is live, a REST
    PUT, MCP `update_page` or restore applies its diff to the locked `ydoc`
    merged with the room's current state, in the same process. So it also
    removes text that was typed into the room and not saved yet, as
    `applyMarkdownUpdate` does today. After the commit, the room applies the
    committed document. Text typed after that stays.
    Without it: `put-skips-room` and `mcp-skips-room`, `ReplaceHolds` fails.

14. **Retry a failed flush until it commits.** A flush whose transaction
    fails retries with capped backoff (base 2 s, max 60 s) for as long as it
    takes. The room stays loaded until a flush commits or the page is
    deleted. It never gives up and drops the text.
    Without it: `retry-gives-up` (today's limit of 8 attempts),
    `EditCommits` fails.

15. **The authorization event commits with the content.** A structural write
    inserts its authorization event in the same transaction as the node
    row, `rev` and version (ADR 0007, option 1). `AuthzWithContent` checks
    that every structural commit has its event in the same commit.
    Without it: `authz-event-second-tx` (event in a second transaction) and
    `authz-event-dropped` (no event), `AuthzWithContent` fails.

16. **A parent fences its subtree.** A move, rename or delete of a page that
    has descendants locks every row of the subtree, inside the authz tail
    (rule 12). One transaction changes every node path and increments the
    `rev` of every descendant. No directory exists to rename.
    Without the rev increment: `tree-child-rev-not-bumped`,
    `TreeRevFollowsPath` fails. Mirror jobs and file moves are removed
    (ADR 0007, amendment 2026-10-23).

17. **A room opens from `ydoc`.** A room that opens loads the
    committed `ydoc`, tombstones included. It is never seeded from the
    body text as a new Yjs document. So a
    room that opens after a REST PUT or a restore cannot bring back the text
    they removed (rules 8 and 13 hold for it too).
    Without it: `room-seeded-from-file`, `NoDuplicateText` fails: the new
    document's items merge with `ydoc` and every line appears twice.

18. **A restore from trash reads the row.** A delete keeps the body in the
    `page_content` row and sets the trash flag. A restore clears the flag
    and keeps that body. The trash-file output is removed (ADR 0007,
    amendment 2026-10-23).
    Without it: `untrash-reads-file`, `NoLostUpdate` fails. This historical
    mutant name now means a stale cached body instead of the locked row.
    It preserves the non-mirror lost-update check; no file state remains.

19. **The body is the whole file text.** `page_content.body` holds the full
    serialized file text, frontmatter included (`id`, `order`, `status`,
    `icon`, `cover` and user properties), in the format the file has today.
    The mirror write is removed (ADR 0007, amendment 2026-10-23).
    A property edit is a body write
    under rules 1 to 6 and 13. (Not modeled: the model's body stands for the
    whole text.)

## Kinds

- `doc`: a `Y.Text`. The model abstracts its text as the set of live
  items, each with a label. This is not exact: the model does not prove
  anything about the order of the text, and its replace diffs by label,
  while `applyMarkdownUpdate` deletes and inserts the whole text. The model
  proves which items are live and that no item comes back or appears twice.
- `table` and `board`: a structured `Y.Doc` (`persistTableDoc`,
  `persistBoardDoc` in `server/collab.ts`). Every retained rule from 1 to 19 applies.
  The model proves the item-level properties (`NoLostUpdate`,
  `ReplaceHolds`, `RestoreHolds`, `NoDuplicateText`) for the Yjs document, which is
  `ydoc`. The body is a serialization of that document. The model
  does not prove that the serialization keeps every item (for example, two
  cells merged into one row). The serializers must be functions of the
  merged document only.
- `form`, `base`: no Yjs document and no room. A write is a
  replace of the locked body. Rules 1, 3, 4, 6, 12, 15, 16, 18 and 19
  apply. The
  item-level properties do not apply.
- Rules 17 to 19 apply to every text kind.

## Outside the model

These rules hold by design. The model does not check them.

20. Removed (ADR 0007, amendment 2026-10-23).

21. **One replica.** Rules 12 and 13 use process-wide state. They hold
    only for one server process, as `authorizationTransaction` does today.

22. **REST PUT is last-writer-wins.** A REST PUT body replaces what its
    client sent (rule 13). Text that others typed after the client's GET is
    removed, as today. An `If-Match` on `rev` would stop this. The ADR does
    not ask for it.
