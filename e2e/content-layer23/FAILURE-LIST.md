# Content store layers 2 and 3: failure list

This list is the contract for the combined layer (ADR 0007, amendment
2026-10-23). A separate gate author turns it into `gate:content-layer23`.
The implementer never edits the gate.

After this layer, Postgres holds every text body, the asset store holds
every binary blob, and the server reads and writes no page file on disk.
The asset store has two backends, `local` (`data/assets`) and `s3`
(`ASSET_BACKEND=s3`). The gate runs every item against `s3`, on a MinIO
container, unless an item names `local`.

Each item is a failure. The gate passes when none happens.

## No disk tree

| Id | Failure |
|---|---|
| N1 | The server reads or writes a file under `data/repos` during a run of the whole gate, or creates that directory. A fresh server on an empty data directory and an empty database creates spaces and pages of every kind, and none of them leaves a file outside `data/assets`. |
| N2 | A page body, tree listing, search result, backlink, tag list or export differs from what the API stored, after the gate deletes or edits any file the server could have written (proves no reader uses a file). |
| N3 | A production module under `server/` or `db/` still imports the mirror, the disk scan, a Git module (`git.ts`, `gitInit`, `gitTree`, `gitProviders`, `gitCredentials`, `gitProcess`, `gitMerge`), the light-footprint space code or the Obsidian vault code, or names `data/repos`. |
| N4 | A route of a removed feature answers other than 404: the Git provider and credential routes, the Obsidian vault routes, the light-footprint space settings. A space create request that asks for a light-footprint space or an Obsidian vault is accepted. |
| N5 | The server starts a `git` process, or a new space needs one. |

## Binary content

| Id | Failure |
|---|---|
| B1 | An uploaded file page (PDF, DOCX, XLSX, PPTX) returns bytes that differ from the upload, through the page route and through `/files/<space>/<path>`. |
| B2 | A file page replace (same or different extension) loses the earlier version: its history must list both, and a restore of the earlier one must return its bytes. A replace with a different extension leaves a link in another page that points at the old name. |
| B3 | A non-page file of the tree (an image or attachment that a document links by relative path) is missing, or differs from what was stored, when a document that links it is read, exported or shared. |
| B4 | A viewer who cannot read a file page, or the page that holds a tree file, gets its bytes through `/files/...`, a share token of another page, a public site of another space, an export, or MCP. |
| B5 | An upload whose Postgres commit fails leaves a page, a tree entry or a version that points at its blob. A blob upload that fails leaves any row. (The orphan blob itself is accepted: ADR 0007, amendment 2026-10-23.) |
| B6 | A purge of a page deletes a blob that another page, another version or an attachment URL still references. |
| B7 | An attachment URL `GET /a/<sha>/<filename>` stops working with no session, or its response headers stop coming from the bytes (`server/safeServe.ts`). |
| B8 | The `local` backend fails any of B1 to B7. (Run once with `ASSET_BACKEND=local`.) |
| B9 | A move, rename, delete, restore from trash, duplicate or copy of a file page or a folder that holds binary files loses or changes bytes, or moves a blob. |

## Text after the mirror

| Id | Failure |
|---|---|
| T1 | Any item of `e2e/content-store/FAILURE-LIST.md` that does not test the mirror, the imports or the disk fails again (B1, W, D, V, S, F1, I3). The gate author lists which items carry over. |
| T2 | A move or rename of a page with children takes more than one transaction, or a reader sees a mix of old and new paths. |
| T3 | The server answers its first HTTP request before migrations finish, or start-up does work in proportion to the number of pages. |

## No regression

| Id | Failure |
|---|---|
| R1 | Any existing gate fails: `gate:authz`, `gate:authz-http`, `gate:authz-sockets`, `gate:authz-scale` (create p95 under 200 ms at 5,000 pages), `gate:offline-ids`, the sign-in gate and `gate:pele-export`. |
| R2 | `npm test` fails other than its baseline failure (`server/gitTree.test.ts` TTL goes with the Git modules, so the baseline becomes zero). |
| R3 | A test is deleted, skipped, or has an assertion removed or loosened, other than tests of the removed modules (mirror, disk scan, Git modules, light-footprint spaces, Obsidian vault, imports). A test that wrote page files to build a fixture now creates the pages through the API or the content store, with the same assertions. The reviewer checks this in the diff. |
| R4 | `bash tla/page-write-order/check.sh` fails, or the verify skill binds a rule that the code no longer follows. |

## Budget

One gate invocation within 20 minutes, plus `-- --regressions` for the R items.

## Amendment 2026-10-23 (coordinator, after the first gate report `5e531ff`)

| Item | Answer |
|---|---|
| Canvas | Operator decision: remove the canvas kind. Nothing can create one once the disk, the imports and the Obsidian vault are gone, and boards cover the use case. Remove the canvas kind, its readers, the canvas-to-board conversion and their tests. N3 also fails when production code still handles the canvas kind; N4 also fails when a canvas route answers other than 404. N1 drops its canvas scenario. |
| Offline ids case 16 | The gate author rewrites the case to swap a board id instead of a canvas id, with the same assertions. This is the only edit allowed to an existing gate. |
| N4 | The gate author derives the removed-route inventory from the route table of the baseline `486e15c` (Git provider and credential, Obsidian vault, light-footprint space, canvas routes) and lists it in the README. |
| B9 | "Folder" means a page with children. Check move, rename, delete and restore from trash on a parent page whose subtree holds file pages and tree files. Check duplicate and copy on single file pages only. |
| T3 | Drop the clause "work in proportion to the number of pages": it has no metric. Keep the check that no HTTP answer comes before migrations finish. |
| Budget | The content invocation keeps 20 minutes. The regressions invocation gets 60 minutes, because `npm test` alone takes about 20. |
| V1 on tables | The table restore no-op (rev stays 4) is a product failure. The implementer fixes it in layer 1: a restore always commits and inserts its explicit version, also when the body is unchanged. |
