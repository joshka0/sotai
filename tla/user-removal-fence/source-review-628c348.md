# Content ingest fix round 3 fence review

Reviewed source: `628c348472424762efff4fe4ed85726a57d22285`.
Prior sync: `6a1d61a189e0a6d78502035b129530ef319a7201`.

`assetPublish.ts` replaces repeated occupied-path queries with
`content/pagePath.ts:uniqueRelPath`. Both selection and metadata insert
continue on the active authorization transaction client. No personal-data
write leaves the queue or its enabled-user fence.

`storage.ts` moves `indexNewTextPages` into `content/newTextPages.ts`.
The moved helper retains its insert order and active client. Coverage adds
the moved file and the changed path-selection dependency. Text parsing now
accepts the import worker; this changes no personal lock or COMMIT boundary.
The metadata writer extracted into `indexV2/pageMeta.ts` still inherits the
active transaction through the unchanged `pool.ts:withTransaction`.

The import deadline helper calls the same authorization transaction before
current-identity and permission checks. Object storage remains outside that
transaction; metadata remains inside. Cancellation adds a read-only
`pg_cancel_backend` call on a separate pool client, not a personal writer.
The helper awaits any issued cancellation before returning its callback.
The fence model does not prove deadline or pool cancellation progress.

The transfer entry points, enabled-user share lock, removal's exclusive
lock and all assistant terminal writes are unchanged. No modeled action,
property, configuration, mutant or finite bound changes. The original two
instances and 12 mutants remain mandatory. The detailed transfer dependency
review is `../mcp-transfer/source-review-628c348.md`.
