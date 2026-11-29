# Content ingest fix round 3 source review

Reviewed source: `628c348472424762efff4fe4ed85726a57d22285`.
Prior transfer and fence sync: `6a1d61a189e0a6d78502035b129530ef319a7201`.
Read source commits `d0fd977351845aa20300d2ad7604f30dbb6f7b1d`
and `628c348472424762efff4fe4ed85726a57d22285`.

## Publication order

`markdownImport/commit.ts:74-90` moves the authorization transaction into
`withinDeadline`. The helper calls `store.transaction`, awaits its work and
waits for an issued cancellation request before its callback returns.
`commitPage:124-148` still awaits every attachment `storeAsset` before calling
that helper. Its metadata writes remain inside the same transaction.
No object store starts inside or after import admission. The store failure
path still exits before any metadata or personal row can commit.

The old lexical binding looks for `return store.transaction` inside
`commitPage`. It rejects the new helper call, despite unchanged admission
order. `receipts/628c348-rebind-3/binding-before.log` retains that failure.
The updated binding follows the helper into its authorization transaction.
It still rejects storage after admission and metadata outside admission.

`assetPublish.ts:130` now obtains a tree path through one `uniqueRelPath`
query. `content/pagePath.ts:39-48` reads all occupied candidates from the
same three tables, then chooses the first free suffix. The caller holds
publication's authorization queue and transaction throughout selection and
insert. No new client, transaction or COMMIT is introduced. The metadata
helper still refuses calls without the existing authorization client.
`assetMetadata`, `storeAsset` and `publishAsset` are unchanged.
Transfer completion and asset-mode updates are unchanged.

The existing `MetadataAfterStore`, `MetadataReleasesSnapshot`,
`CurrentAuthority`, committed receipt and publication properties still map
to the same protocol steps. No TLA action changes and no new invariant is
needed. Every model, configuration, mutant and finite bound stays unchanged.
All 28 frozen source values stay unchanged.

## Other covered source

- `d0fd977` changes file-link identity to prefer the decoded URL path.
  URL identity does not change the transfer handle, hash or authority check.
- `newTextPages.ts` receives `storage.indexNewTextPages`. The helper still
  writes index/content rows with the active transaction client. The new
  parser option propagates through `derivedWrites` and `markdownAst`.
- `indexV2/pageMeta.ts` receives the metadata writer from `indexV2/store.ts`.
  Its SQL still uses `withTransaction`, which inherits an active client.
  The caller can supply its existing parsed tree.
- `indexV2/parse.ts` bounds the copied context prefix and caches it per line.
  `indexText.ts` accepts that parsed tree for search text.
- Import `job.ts` passes the deadline to root creation and classifies an
  expired job before other failures. It changes no transfer retry state.
- `confluenceImportRunner`, `content/fixture` and `starterSpace` update
  imports for the moved helper. Their transaction boundaries stay intact.
- The four new or changed native test files are read as context, not run.

These models do not prove import job deadlines, timer delivery, cancellation
pool capacity, parsing cost, SQL path-query cost, URL identity or native
PostgreSQL cancellation. Their existing eventual-storage assumptions remain.
The new cancellation helper is source context, not a new timed MCP action.
No Docker, native test or live acceptance is claimed.

## Related syncs

Fence drift is the shared metadata helper and moved text-page writer.
Its review and coverage follow both dependencies. Assistant-runtime covered
source and its 37 executable verification inputs are byte-identical to the
prior accepted run. The runtime audit retains its prior 10-instance,
23-mutant synchronized result without another TLC run.
