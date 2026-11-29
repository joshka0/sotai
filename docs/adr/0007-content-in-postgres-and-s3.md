# ADR 0007: Store page content in Postgres and S3, not Git

- Date: 2026-10-20
- Status: accepted
- Topic: effect-folio-auth

## Context

Each space is one Git repository under `data/repos/<slug>/`. The files in it
are the source of truth for page content. Postgres holds a rebuildable index,
the Yjs snapshot of each page, and the authorization event log (ADR 0001).

Authorization works per page. Git does not:

- A sync pushes the whole repository, hidden pages included, to the space's
  `repo_url` (`server/gitSync.ts`). Any space editor can start a sync.
- Git history keeps every earlier version of a page, including content from
  before the page became restricted.
- A clone of the remote gives a reader every page of the space.

Some pages must stay hidden from most users. Git cannot hold them safely.

## Options

1. **Postgres for page content, S3 for binary files.** Remove Git.
2. **Postgres and S3, plus an admin-only Git export** of pages that every
   member may read.
3. **Keep Git, but never push restricted pages.** The disk and the history
   still hold them.

## Choice

Option 1. The operator chose Postgres and S3 on 2026-10-20 and left the
details to the coordinator.

- Option 3 does not close the leak through history, clones and the disk.
- Option 2 keeps a second content path for a need nobody has stated. The
  admin zip export already gives a copy of a space: it is for instance
  admins only, and it refuses a space that holds a page the caller cannot
  read.
- One store lets one Postgres transaction cover the content write, the new
  version and the authorization event.

Server operators are trusted. The application does not encrypt page bodies.
Postgres and S3 use their usual encryption at rest.

## Consequences

- Postgres holds the body of every text page (documents, boards, tables,
  forms, canvases) and an append-only version table. History and restore
  read the version table.
- S3 holds binary file pages (PDF, Office) and uploaded assets, keyed by
  SHA-256, through the existing asset backend in `server/assets.ts`. Objects
  stay private. The server sends them only after the kernel permits the
  page that holds them.
- A write uploads its binary blob to S3 first, then commits one Postgres
  transaction with the content, the version and the authorization event.
  A blob without a committed row is unreachable.
- The node table from layer 2 holds the page tree. A Git path is no longer
  needed. The layer 2 rule "write files first, commit Postgres last, report
  files with no node at start" (operator, 2026-10-20) no longer applies
  after this change.
- Removed: Git sync with a remote, Git history, external Git moves, the
  space scan from disk, and the Git provider and credential modules.
- Lost: clone, edit and push, and opening a space as an Obsidian vault.
- Git import becomes a one-time copy: the server reads a repository once and
  creates each page through the kernel. Nothing syncs back.
- Existing local spaces need the same one-time import. The repository runs
  only locally, so no other migration is planned.
- The amendment below replaces the first layer plan.

## Amendment 2026-10-22

The operator started this work before authorization layer 2 merges.
`feat/content-store` merged `feat/authz-wire` (`daa1ab1`). The operator
answered four plan questions on 2026-10-22.

- Text kinds are `doc`, `board`, `table`, `form`, `canvas` and `base`.
  The first list above did not name `base`.
- About 25 modules read or write page files outside `server/storage.ts`.
  No content seam comes first. Callers move to Postgres one by one.
- During layer 1, files and Postgres are both live. This is a parallel
  path. The operator waived the no-parallel-paths rule for this move.
  Rules for the transition:
  - Postgres is the source of truth for the body of a text page.
  - Every text write commits Postgres first. The file is a mirror,
    written after the commit, for callers that have not moved yet.
  - A caller that has moved reads only Postgres.
  - Every text writer, and every read that builds a write, moves in the
    first layer 1 step. Only pure readers move one by one. A writer that
    reads the mirror loses updates while the mirror lags (TLA+ mutant
    `mcp-reads-mirror`).
  - Layer 3 removes the mirror.
- A page gets a new version row in two cases:
  - 90 s after the last committed collab flush of the page. A timer that
    starts at the edit misses the last body when flush retries take up to
    242 s (TLA+ mutant `timer-armed-on-edit`).
  - At once on a REST PUT, an MCP update, a rename, a move or a restore.
- Before code, a TLA+ model checks the order of page writes: collab
  flush, REST PUT, MCP update, move, delete and restore. A verify skill
  binds the model to the code by values read from the code. The model is
  `tla/page-write-order/` (`3c3aed4`). Layer 1 code follows its rules in
  `tla/page-write-order/PROTOCOL.md`.
- A REST PUT stays last-writer-wins against concurrent typing, as today.
- A REST PUT, an MCP update and a restore also reach the live room. Text
  that they remove does not come back from a later flush (protocol rule
  13). MCP `update_page` is a full replace, as a PUT is.
- A room whose save fails retries with capped backoff until the save
  commits. The room stays loaded until then. It never drops typed text
  (operator, 2026-10-22; protocol rule 14).
- The authorization event of a structural write exists in the same
  transaction as the content (protocol rule 15).
- A move or delete of a page with children locks every row of the
  subtree inside the authorization transaction. The same transaction
  increments the rev of every child and queues a mirror write for each.
  No code renames a directory (protocol rule 16).
- A room opens from the committed `ydoc_state` with its tombstones. It is
  never seeded from the file (protocol rule 17).
- A delete keeps the body in the `page_content` row, with the trash flag
  set. A restore from trash reads the row. The trash file is mirror
  output only (protocol rule 18).
- `page_content.body` holds the whole file text, frontmatter included,
  in today's file format. The mirror writes it unchanged. A property edit
  is a body write (protocol rule 19).
- A DeepSeek review of `3a1d8e2` and a MiniMax review of `2987b51` found
  these gaps; the model fixes are `3ea77cc` and `e24716c`.
- Planned work on branch `feat/content-store`, in layers that each keep
  the app working:
  1. Text bodies and versions in Postgres, history and restore on the
     version table, a one-time import of existing text files and of a Git
     repository, and Git sync, fetch and history removed.
  2. Binary file pages and assets in S3, served through the kernel.
  3. Remove the file mirror, the disk scan, the `data/repos` tree, the
     Git modules, light-footprint spaces and Obsidian vault support.

## Amendment 2026-10-23

The operator answered three questions on 2026-10-23.

- The app is greenfield. No existing data needs to move. The one-time
  import of text files and the one-time Git import are removed from the
  plan. A new space starts empty in Postgres. This replaces the two
  "one-time copy" and "one-time import" consequences above.
- Layers 2 and 3 are one layer. The mirror exists only so that unmoved
  callers keep working, and binary files need a home before the disk tree
  goes. The combined layer moves binary content to the asset store and
  removes the mirror, the disk scan, the `data/repos` tree, the Git
  modules, light-footprint spaces and Obsidian vault support. Protocol
  rules 9, 10, 11 and 20 and the mirror parts of rules 16, 18 and 19 go
  with the mirror.
- Uploaded attachments keep their capability URL `GET /a/<sha>/<filename>`
  with no session (round 8 tradeoff, `server/publicRoutes.ts`). Only the
  bytes move to the asset store. Binary file pages and the other files of
  the page tree stay behind the authorization kernel, as today. This
  replaces "The server sends them only after the kernel permits the page
  that holds them" for uploaded attachments.
- The canvas kind is removed. Canvas pages came only from files on disk
  (the Obsidian JSON canvas format). With the disk, the imports and the
  Obsidian vault gone, nothing could create one, and boards cover the use
  case (operator, 2026-10-23).
- The asset store never deletes a blob. A purge removes rows only. A blob
  that no row references is a storage cost, not a leak: it is reachable
  only by its hash. A collector for unreferenced blobs is later work, and
  it needs its own concurrency check against an upload of the same hash.

2026-11-14 Sotai rename: Current MCP tool names: `sotai_update_page`. Historical text above is unchanged.
