# Commenter, SCIM and access matrix source review

Reviewed source: `a92b506f48d0ba970b0a63fb799d9f4a92ce7bd6`.
Prior sync: `0386796cbe8addbe667996fd99f0d087bbbc29c9`.
Read: the diff of every covered path, `README.md`, `bindings.json`,
`bindings.py` and `source-review-628c348.md`.

## Transfer path files

No file under `server/assetTransfer/`, `server/assets.ts`,
`server/assetPublish.ts`, `server/markdownImport/`, `server/content/assetFiles.ts`
or `server/demoLimits.ts` changed. `docs/design/content-ingest-mcp-transfer.md`,
`e2e/content-ingest-mcp/CONTRACT.md` and `package-lock.json` did not change.
Every complete, cancel, permit, slot, capacity, decode, store and
metadata-publication step keeps its code. The permit probe values and
the three advisory-lock encodings are unchanged.

## Authorization transaction

`server/authorization/store.ts` has two changes.
- `:39` adds the `BatchRefused` reason to the HTTP map. It adds no lock or step.
- `:161-170` adds `setMetadata`. It runs one `UPDATE` on the active client and
  sets `dirty`. It needs an open transaction and opens no client.

The queue lock stays at `store.ts:125`
(`pg_advisory_xact_lock($1, 0)`, namespace `AUTHORIZATION_QUEUE_NAMESPACE`).
It is still the only advisory call in that file. The advisory call
inventory (4 files, 1 call each) is unchanged. The new files
(`scim*.ts`, `accessBatch.ts`, `commentNoticeAccess.ts`) call
`S.transaction` and add no advisory lock.

`server/authorization/readAudit.ts:7-19` opens one `S.transaction`, reads
the current state, and inserts an `audit_log` row for an admin read. It holds
only the authorization queue lock. It takes no permit, slot, upload or
other advisory lock, so it adds no lock-order edge. Its callers are
page read, metadata, embed, file-revision and asset-download routes
(`server/routes.ts:321,641,655,691,707`), `fileAccess.ts:317`,
`filePageDownload.ts`, and the comments, tables, bases, export, collab and
properties routes. No transfer route calls it. It runs after the page body
is read and before bytes are sent. It writes no asset, blob or page-metadata
row. Admin reads now wait in the authorization queue. This is a liveness
cost for reads. It is not a safety issue in the model, because the
queue lock is a leaf lock.

`server/fileAccess.ts:265-281` (`auditFileRead`) has the same shape:
one authorization transaction, one `audit_log` insert, no other lock.

## Wiring and migrations

- `server/index.ts:58,168` adds `rekeyEntraAccounts()` at startup, after
  `loadAuthorization()`. It touches the auth account keys. It runs before
  the server accepts requests and holds no permit or slot.
- `server/routes.ts` moves `requestOrigin` and `liveCopyContent` into
  their own files and adds the audit calls above. No transfer route is
  registered or changed.
- `db/migrations/062_page_level_comment_threads.sql` alters only
  `page_comment_threads`. `061_content_ingest.sql` is unchanged, so the
  `schemaFileBytes` binding holds.
- `package.json` adds two gate scripts, `gate:access-matrix` and
  `gate:scim`. No dependency changes.

## Other covered source

- `server/authz/*` (admission, audits, commands, delegation, lifecycle,
  replay, types, users, views) adds the `AdminBatch`, `ProvisionUser` and
  `ConvertUser` commands and the commenter role rank. These are authorization
  kernel facts. The transfer model reads only the current authority result.
  `CurrentAuthority` is unchanged.
- `server/auth/*` changes account keys and sessions for Entra. No transfer
  code reads them.
- `server/comments/*`, `shared/pageComments.ts`, `commentNoticeAccess.ts`:
  page-level comment threads and the commenter role. No upload state.
- `server/collab.ts`, `content/collabFrames.ts`, `content/liveCopyContent.ts`:
  moved code for live copy. Unrelated to transfer.
- `server/export/*`, `bases/routes.ts`, `tables/routes.ts`,
  `notifications/routes.ts`, `pageChangesRoutes.ts`, `propertiesRoutes.ts`,
  `adminSpaces.ts`: audit calls or helper moves only.
- Test files are read as context, not run.

## Bindings check

`python3 tla/mcp-transfer/bindings.py <repo> <skill>` with the committed
`SKILL.md` exits 2. It prints `STALE` and lists the changed covered files.
This is the sync-commit gate, not a value failure.
With a scratch copy of `SKILL.md` whose sync line names `a92b506f`,
the same command exits 0. It prints `read 28 product bindings` and
`in sync with a92b506f...`. All 28 frozen values, the advisory inventory,
the key encodings and the permit window (25000 ms, 5 ticks) match.
The repository was not written. The scratch copy is outside it.

## Not proved

These models do not prove SCIM correctness, admin read audit completeness,
the commenter role, or the liveness cost of the audit transaction on reads.
`check.sh` was not rerun for this review. No TLA action, invariant,
configuration, mutant or finite bound changes. No Docker, native test or
live acceptance is claimed.

## Verdict

No model change needed, sync may advance to a92b506f.

## Addendum: rule 123 assistant reads

Reviewed source: `b4db3cb6491ad36e2338c26bddf31c1bac5469ea`.
Commit `ec785344` filters assistant reads to `read_answer` `Found`. It
changes `server/assistant/*`, `server/mcp/authorization.ts`, `metadata.ts`,
`pageReads.ts`, `search.ts`, `tableReads.ts`,
`server/authorization/visibility.ts` and `server/search.ts`. Each change
filters a read or adds the `assistant` actor flag. No change opens a
transaction, takes a lock, or writes a row. No transfer file changed.
Commit `755ed2e2` filters `listMentionableUsers` the same way.
Commit `1242116f` takes the read-audit transaction only for admin-read
candidates. It removes queue-lock waits from ordinary reads and adds no lock.
Commits `30b64365` and `c99bc587` refuse `NotFound` for every subject in the
screening step. They add no lock.
Sync advances to `c99bc587`.
