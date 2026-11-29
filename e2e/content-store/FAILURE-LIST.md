# Content store layer 1 failure list

This list states what must fail for the content store layer 1 gate
(`npm run gate:content-store`). It was written before the gate code and
before the layer 1 code, on 2026-10-22.

Sources: ADR 0007 (`docs/adr/0007-content-in-postgres-and-s3.md`, amendment
2026-10-22) and the write protocol `tla/page-write-order/PROTOCOL.md`
(rules 1 to 22). Each item names the rule it checks. Where this list and
the protocol differ, the protocol wins: report the difference.

The coordinator fixes the thresholds below. Do not change them to make a
run pass.

| Threshold | Value |
|---|---|
| Mirror converges after the last commit (quiet page) | 5 s |
| Version timer | 90 s after the last committed collab flush; the gate accepts 88 s to 100 s |
| Flush retry backoff | base 2 s, cap 60 s, no attempt limit |
| Postgres outage in F1 | 300 s |
| Run budget | 20 minutes |

## Setup

- One real server process (rule 21), its own Postgres 17 and Redis 7
  containers, and a fresh data directory. The gate never calls server
  functions in-process. It drives HTTP routes, the collab WebSocket
  (Yjs clients such as the browser uses) and MCP tools, as a user does.
- The gate may read Postgres directly (`page_content`, `page_versions`,
  `ydoc_state`, the node table and the authorization event log) and the
  mirror files under the data directory. It writes to them only where an
  item says so (out-of-band writes, faults).
- Faults are real: stop and start the Postgres container, `chmod` the
  mirror directory, `kill -9` the server process. No test-only fault hooks
  in product code.
- Users: a space manager, an editor, a viewer, and an outsider with no
  grant.
- Every item runs for each text kind it names. "All kinds" means `doc`,
  `board`, `table`, `form` and `base`. `canvas` is read-only: it enters
  through import (I1) and must read back unchanged.
- The run ends with `e2e/content-store/report.md` (each item, pass or
  fail, the evidence) and the command that reproduces it.

## Failures the gate must catch

### Postgres holds the body

| Id | Failure |
|---|---|
| B1 | All kinds: after a create and a write through the kind's own route, `GET` of the page, the `page_content.body` row and (after 5 s quiet) the mirror file are not the same text, byte for byte. (rules 9, 19) |
| B2 | All kinds: the gate overwrites the mirror file with other text. Then `GET` returns the file text, or the next write through any route (collab, PUT, MCP `sotai_update_page`, a property edit, a rename relink) builds its body from the file text. After 5 s quiet, the file does not hold the row's body again. (rules 5, 9; ADR "a caller that has moved reads only Postgres") |
| B3 | `doc`: a property edit (`PUT /api/pages/:id/properties`, and the `status`, `icon`, `cover` fields) does not change the frontmatter in `page_content.body`, changes the text below the frontmatter, or does not bump `rev`. (rule 19) |
| B4 | All kinds: a body commit changes `body`, `ydoc_state` (kinds with a room) and `rev` in different transactions. The gate checks that the three rows carry the same `xmin` after each write, and that `rev` grows by exactly 1 per commit. (rule 3) |

### Concurrent writers on one page

| Id | Failure |
|---|---|
| W1 | `doc`, `table`, `board`: two collab clients type into one page for 20 s while a third client writes through MCP `sotai_update_page` and the property route every 2 s. Text that a client typed after the last replace that it saw is missing from the final committed body, or appears twice. (rules 1, 2, 5) |
| W2 | `doc`: a client types text, and before the 800 ms flush a REST PUT replaces the body. After quiet, the committed body is not the PUT body plus only the text typed after the PUT's commit reached the client. (rule 13) |
| W3 | `doc`: as W2, with MCP `sotai_update_page` instead of PUT. (rule 13) |
| W4 | `doc`: as W2, with a restore of an earlier version instead of PUT. (rules 8, 13) |
| W5 | `doc`, `table`, `board`: after W2, W3 or W4, every client closes, the room unloads, and a new client opens the page. Text that the replace removed comes back, or any line appears twice. (rule 17) |
| W6 | `form`, `base`: two concurrent REST writes to one page. The committed body is neither of the two bodies, or `rev` grows by other than 2. (rules 1, 3) |

### Deleted pages stay deleted

| Id | Failure |
|---|---|
| D1 | `doc`: a client keeps typing for 5 s after another user deletes the page. The page answers other than 404 to `GET`, appears in the tree, or its `page_content.body` changes after the delete commit. After 5 s quiet, a file exists at the page's live path. (rules 4, 9, 11) |
| D2 | All kinds: a PUT, MCP `sotai_update_page` or property edit of a deleted page answers other than 404, or changes the row. (rule 4) |
| D3 | `doc`: text flushed just before the delete is missing after a restore from trash. The gate overwrites the trash file with other text before the restore: the restored body is not the row's body. (rule 18) |
| D4 | A deleted page gets a timer version. (rule 7) |

### Versions and history

| Id | Failure |
|---|---|
| V1 | All kinds that allow the action: a REST PUT, an MCP `sotai_update_page`, a rename, a move, a restore of a version and a restore from trash each do not add exactly one `page_versions` row whose `rev` and body equal the committed row, with the same `xmin` as the content commit. (rule 6) |
| V2 | `doc`: a client types, then stops. No timer version exists 90 s (88 s to 100 s) after the last committed flush, or one exists earlier than 88 s, or its body is not the final committed body. (rule 7) |
| V3 | `doc`: a client types a burst every 60 s for 4 minutes. A timer version is written before 88 s after the last burst's flush commit. (rule 7: the deadline restarts at each commit) |
| V4 | Two `page_versions` rows exist for one page and one `rev`. (rule 7) |
| V5 | `GET /api/pages/:id/history` does not list the page's versions from `page_versions`, newest first, or lists a Git commit. Reading one version does not return its body. (ADR layer 1) |
| V6 | A user who cannot read the page gets other than 404 from the history list, a version read or a restore, including for versions written before the page became restricted. A user who can read but not edit the page restores a version, or the restore changes the row. (ADR context: history leaks) |

### Structural writes

| Id | Failure |
|---|---|
| S1 | A page with 10 descendants over 3 levels is moved, then renamed. A descendant's `rev` does not grow, its node path is not the new path, or its body changes. After 5 s quiet, a mirror file of any of the 11 pages exists at an old path, or is missing at the new path. (rule 16) |
| S2 | During S1, a client types into a descendant. The typed text is missing from the descendant's row, or after 5 s quiet its mirror file is not at the new path with the text. (rules 9, 11, 16) |
| S3 | Page B links to page A by name, and a client has B open with typed text not yet flushed. A rename of A does not rewrite the link in B's committed body, or loses the typed text. (rules 5, 13) |
| S4 | A move, rename, delete or restore from trash does not commit its authorization event, node row, `rev` and version in one transaction (same `xmin`), or commits one without the others. (rule 15) |
| S5 | 20 concurrent structural writes on overlapping subtrees, with collab typing on the moved pages, deadlock, time out, or leave a node path and a mirror path that differ after 5 s quiet. (rules 12, 16) |

### Failures and restarts

| Id | Failure |
|---|---|
| F1 | `doc`: a client types while the gate stops Postgres for 300 s. The room unloads, the client loses text, or after Postgres returns the committed body lacks any typed text within 70 s. (rule 14: no attempt limit) |
| F2 | The gate makes the mirror directory read-only. A write through any route answers other than 2xx, or does not commit its row. After the gate restores the permissions, the mirror file does not equal the row within 5 s plus one backoff step. (rules 9, 10) |
| F3 | The gate makes the mirror directory read-only, commits writes to 20 pages, kills the server with `kill -9`, restores the permissions and starts the server. When the server first answers an HTTP request, a mirror file differs from its row. (rule 20) |
| F4 | `doc`: 200 writes through mixed routes, each body tagged with its sequence number. While they run, the gate polls the mirror file every 10 ms. It sees a sequence number lower than one it saw before, or a partial file. (rules 9, 10) |

### Import and Git removal

| Id | Failure |
|---|---|
| I1 | The server starts on a data directory in the old format (files, no `page_content` rows) that holds every kind, `canvas` included, with frontmatter. A text page has no row, its body differs from the file text, or it has other than one version. A file edit made on disk after the import changes the row. (ADR: one-time import) |
| I2 | A one-time import of a Git repository creates a page without its authorization event, or creates a page whose body differs from the file at the imported commit. After the import, anything pushes to, or fetches from, the remote. (ADR: Git import is a one-time copy) |
| I3 | A Git sync, fetch or history route still answers other than 404: `POST /api/spaces/:space/sync`, `POST /api/spaces/:space/connect-git`, `POST /api/spaces/:space/git/reset-to-remote`, `GET /api/pages/:id/history/:sha`, `POST /api/pages/:id/restore/:sha`. A new space gets a `.git` directory. The server starts a `git` process during the run, except during I2. (ADR layer 1: Git sync, fetch and history removed) |

### No regression

| Id | Failure |
|---|---|
| R1 | Any existing gate fails: `gate:authz`, `gate:authz-http`, `gate:authz-sockets`, `gate:authz-scale` (create p95 under 200 ms at 5,000 pages), `gate:offline-ids`, the sign-in gate and `gate:pele-export`. |
| R2 | `npm test` fails other than its baseline failures (`server/gitTree.test.ts` TTL, `server/obsidianVault.test.ts` light footprint; a test of a removed Git module may go with that module). |
| R3 | A test is deleted, skipped, or has an assertion removed or loosened, other than tests of the removed Git sync, fetch and history modules. A fixture that wrote page files directly now creates the pages through the API or the content store, with the same assertions. The reviewer checks this in the diff. |
| R4 | The verify skill `.claude/skills/verify-page-write-order/SKILL.md` fails: a value that it reads from the code (timer, backoff base and cap) differs from the model. |

## Not covered

- More than one server process (rule 21).
- S3 and binary file pages (layer 2).
- Order of text inside a `doc` (the model proves which items are live, not
  their order).

## Amendment 2026-10-22: coordinator answers

The gate author (`feat/content-gates`, `ec3c163`) and the layer 1
implementer (checkpoint A, `2beb8de`) parked these questions. These answers
do not change a threshold or remove an item.

| Topic | Answer |
|---|---|
| Schema names | `page_content` (`page_id`, `space_slug`, `path`, `body`, `rev`, `deleted`, `trash_path`, `ydoc`), `page_versions` (`page_id`, `rev`, `body`, `created_at`). The trash flag is `deleted`. The Yjs snapshot moves into `page_content.ydoc`, and the `ydoc_state` table goes. B4 then checks one row. |
| History wire shape | `GET /api/pages/:id/history` answers `{history: [{rev, createdAt}]}`, newest first. `GET /api/pages/:id/history/:rev` answers `{body}`. `POST /api/pages/:id/restore/:rev` restores. The `:sha` routes answer 404 (I3). |
| B1 | Compare the whole serialized source with the row and the mirror byte for byte. Compare `GET` through the public fields of each kind (a document's body and metadata, the base source route). |
| B2 | After an out-of-band edit of the mirror, the mirror holds the row's body again within 5 s of the next content commit of that page. A `GET` never returns the file text. |
| B2 relinks | Relink scenarios cover the kinds the relinker writes: `doc` and `canvas`. |
| W1 | Tables and boards use their structured writes (MCP `sotai_table_update`, the board routes), not `sotai_update_page`. Layer 1 does not extend `sotai_update_page`. |
| W5 | For `table` and `board`, the replace is a restore of an earlier version. A server restart is an allowed way to unload the room. |
| W6 | A base keeps its etag compare-and-swap. The second writer retries once after 409 with the new etag. Both writes commit, and `rev` grows by 2. |
| D3, V1, S4: restore identity | The authorization contract gives a page restored from trash fresh node ids. The restore moves the trashed row's `body` and `ydoc` to the new page id in its transaction, and removes the trashed row. The body still comes from the row, never from the trash file (rule 18). |
| I1 | "With frontmatter" means "with each kind's existing metadata format" (frontmatter, board SVG comment, base YAML, canvas JSON). |
| I1, I2 | Out of scope. Operator decision (2026-10-23): the app is greenfield, so there is no existing data to carry over. Remove the disk-file import (I1) and the Git import (I2) from the product and from the gate. A new space starts empty in Postgres. This replaces the earlier I2 answer (the operator CLI). |
| I3 | Drop the check "the server starts no `git` process": a process poll cannot prove absence. Keep the route checks and the `.git` check. Add one route check with a valid SHA. |
| R3 | The coordinator's reviewer judges assertion strength in the implementation diff. The gate checks only that no test file under `e2e/` other than `e2e/content-store/` changed. |
| R4 | The verify skill's pending-sync guard searches production code only (`server/`, `db/`). The implementer changes the guard when binding the sync commit at the end of part C. |
| Budget | Two invocations, each within 20 minutes: `gate:content-store` (B, W, D, V, S, F, I items) and `gate:content-store -- --regressions` (R items). |
| Start-up | The one-time import of files without a row (I1) and the re-mirror (F3) finish before the server answers its first HTTP request, also on a fresh database. A slow first start is accepted. |
| F1 | The server process keeps running while Postgres is down. A process exit during the outage fails F1. |
