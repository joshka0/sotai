# Content ingest fix round 2 fence review

Reviewed source: `6a1d61a189e0a6d78502035b129530ef319a7201`.
Prior sync: `f387c0ab25a2bbe345cb985807fc5066a1c3a114`.

`c5159ce` changes the covered transfer completion and its native ordering test.
Completion still enters `inQueue`, confirms current identity, takes the
enabled-user share lock, and locks the session before publication.
It now awaits `storeAsset`, drops `held.snapshot`, checks abort again, and
calls `publishAssetMetadata`. The metadata, receipt and chunk deletion use
the same authorization client. `permit.fence` remains last before COMMIT.
No queue, enabled-user lock, session lock or terminal update changes order.

`assetPublish.ts` now holds the split metadata helper. Coverage adds this
implementation dependency. The helper requires the existing authorization
transaction; it neither opens a new client nor commits independently.
The import path stores objects outside its queue, then checks current
identity and CreatePage before its metadata transaction can commit.
An orphaned object creates no personal row. This is separate from proving
import deadlines, parser behavior or retry responses.

`bcca01f` changes Markdown parsing. `7dc6182` changes import retry admission.
`cf0b5c0` changes web URL encoding. None changes the transfer fence order.
The native test changes are read as source context; they are not run here.

The unchanged baseline passes both source instances and catches all 12
mutants, then exits 2 for source drift. Every model, configuration, property,
mutant and finite bound remains unchanged. Final acceptance requires the
synchronized result below. Each TLC invocation retains its private Java tmpdir.

The first synchronized rerun exits 0 at `cf0b5c0`: two source instances pass
and all 12 mutants are caught. Exact model and checker inputs match baseline.
The later J05 commit `1fe33200d83763f01f66020c30849cccee186015` changes no
covered source. Adding checker serialization requires another full run.
That run starts after p41 confirms whole-gate exit. No model or bound changes.

The final product commit `6a1d61a189e0a6d78502035b129530ef319a7201` changes only
`markdownImport/parse.ts` and its lifetime test. A pending parse now calls
`worker.ref()`; the last response or abort calls `worker.unref()`. This
changes process lifetime, outside the transfer state spaces. It changes no
publication, queue, metadata, removal or assistant-runtime transition. The
new test is read but not run. Source and formal evidence do not certify
worker lifetime in the built product.

The final full locked rerun exits 0 with `in sync with 6a1d61a`: both
instances pass and all 12 mutants are caught. MC explores 384,396 states
at depth 36 with eight temporal branches; Recovery explores 88 states at
depth 12 with four branches. The owning lock is released, and its scratch
is removed after saving all raw logs and exact inputs.
