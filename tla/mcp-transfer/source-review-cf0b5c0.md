# Content ingest fix round 2 source review

Reviewed product: `6a1d61a189e0a6d78502035b129530ef319a7201`.
Initial checkpoint: `cf0b5c0eae931003f7b743b5889aa0fb2dd0bf89`.
Prior transfer sync: `f387c0ab25a2bbe345cb985807fc5066a1c3a114`.
p41 supplies the parse-worker lifetime fix as the final product head. The
source-order binding below is unchanged by J05 or the lifetime fix.

## Store and metadata order

`c5159ce46aeb59930a2191fe413d2644fa7b7087` splits the shared publisher.
`server/assetPublish.ts:72-80` awaits the bounded, cancellable `storeBlob`.
Its rejection exits before any metadata call. `publishAsset` awaits that
helper before `publishAssetMetadata`. The metadata helper requires an existing
authorization transaction. It neither opens a client nor commits independently.
`assetMetadata` returns hash, numeric size, sniff and filename, without bytes.
`ContentSniff` contains serving fields and an SVG classification, without bytes.

`server/assetTransfer/complete.ts:100-123` keeps final admission's original
queue, enabled-user and session locks. It checks abort, expiry, ready state,
mode, abort and hash. It then captures small metadata, awaits `storeAsset`,
clears `held.snapshot`, checks abort again, and awaits metadata SQL.
Receipt, chunk deletion and the final permit fence retain their order.
The transaction commits before the response. `assetFiles.ts` is unchanged;
mode changes still share the publication queue.

The old binding rejects the removed `await publishAsset({` expression.
That failure is binding drift, not a source counterexample.
The old model still passes all 11 instances and catches all 60 mutants.
Its full checker exits 2 for covered source drift.

## Model changes

`Transfer.Blob` now records successful storage for the current finalizer.
`MetadataAfterStore` observes that finalizer's storage outcome when metadata,
path and receipt become durable in `Commit`. A pre-existing equal object
cannot conceal a failed or skipped store attempt. The new
`metadata-before-store` mutant starts with an existing object and skips the
current store. It must fail the new property while `ReceiptHasBlob` can hold.
The old `commit-before-blob` mutant and its expected error remain unchanged.

`PermitLoss.Blob` now drops the active snapshot as storage completes.
Its `check` phase includes metadata SQL and the final permit check.
`MetadataReleasesSnapshot` requires no active snapshot in `check` or `commit`.
The `metadata-keeps-snapshot` mutant omits that release. It must fail the
new property. Aborted in-flight stores keep their existing residual state;
this change adds no bound on backend settlement or garbage collection.

All old properties remain unchanged. TypeOK gains the new observer types.
Every old positive configuration differs only by its added invariant name.
All 60 earlier mutant files remain byte-identical. Actor, file, slot, loss,
clock, crash and timeout bounds remain unchanged. The other seven modules
across transfer, fence and runtime remain byte-identical.
The total remains 11 transfer source instances, with 62 mandatory mutants.

## Import dependency review

F01 moves `commitPage`'s attachment object writes before `store.transaction`.
Every store call is awaited. A store failure exits before admission.
Inside admission, the worker checks deadline, current credential, root identity
and CreatePage before metadata and page rows. The metadata, page, version,
report and source map commit together. A refused transaction can leave an
unreachable object; it creates no new metadata row. Shared objects are never
deleted on rollback. `publishAssetMetadata` has three production call sites:
the shared wrapper, transfer completion and import page commit.
The new binding pins all three store-before-metadata paths.

`bcca01f07712041ced7960eb749789ea02d36145` moves whole-document Markdown
parsing into a worker and preserves reference definitions. It changes no
transfer lock, chunk, capacity or permit step.
`7dc6182c0612465234ee0508f4a2e7e69af3c715` serializes import retry lookup
with busy admission and signals same-key waiters after admission settles.
It changes no resumable transfer retry or reservation step.
`cf0b5c0` changes web URL encoding only; it is outside model coverage.
All changed server tests are read as context and are not executed here.

The MCP model does not enumerate import jobs, worker parsing, retry responses,
page conversion or URL rendering. Their ordering is source-review evidence.
The new transfer properties do not establish native garbage collection,
object-store atomicity, SDK behavior, Docker or live acceptance.

## Source values and bindings

All 28 frozen numeric, namespace, schema and lock-order bindings are unchanged.
The migration remains `060_content_ingest.sql`. The detector window remains
25,000 ms, represented by five 5,000-ms ticks.
Before sync advancement, the updated source-order checks and all 28 value
bindings pass. Broad source coverage remains intact.

## J05 follow-up

`1fe33200d83763f01f66020c30849cccee186015` removes the import preflight's
authorization queue wait. It rereads the retry key after observing a busy
job. Final import admission remains serialized. The changed native retry
test is read as context, not run here. This changes no transfer, publication,
mode, permit, personal-row or assistant-runtime transition. The transfer
review includes this follow-up; final sync uses the later parse-worker head.

The final product commit `6a1d61a189e0a6d78502035b129530ef319a7201` changes only
`markdownImport/parse.ts` and its lifetime test. A pending parse now calls
`worker.ref()`; the last response or abort calls `worker.unref()`. This
changes process lifetime, outside the transfer state spaces. It changes no
publication, queue, metadata, removal or assistant-runtime transition. The
new test is read but not run. Source and formal evidence do not certify
worker lifetime in the built product.

The clean pre-sync checker passes all 11 instances and catches all 62
mutants, including both new properties, then exits 2 for covered source
drift. The reviewed sync then advances to `6a1d61a`.

The final full checker exits 0 with `in sync with 6a1d61a`: all 11 source
instances pass, all 62 mutants are caught and all 28 product bindings pass.
Transfer explores 898,328 states at depth 25 and finishes four temporal
branches. Both new mutants fail their named invariant at depth 5. Raw logs,
exact inputs and hashes are saved. The owning lock is released and scratch
is removed after the JVM exits. No native or live acceptance is claimed.
