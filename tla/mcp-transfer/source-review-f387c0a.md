# Content ingest source review at f387c0a

Reviewed source: `f387c0ab25a2bbe345cb985807fc5066a1c3a114`.
Previous sync: `7ce0ac1`. No product code or E2E tests change here.

## Completion order

`server/assetTransfer/complete.ts:99-118` now checks abort, expiry, ready
state, mode, abort, digest, then starts storage. It reads `held.snapshot`
after the second abort check. No await separates that check from the digest
comparison or the call to `publishAsset` on the success branch.

`Transfer.Admit` represents the locked expiry, state and authority checks.
`Integrity` follows admission, so cancellation or expiry cannot become a
digest failure. `Hash` computes the digest outside admission; `Integrity`
compares that result inside admission. Their names do not move hashing
under the queue.

`PermitLoss.Enter` and `Blob` already require no detected loss. `Tick`
drops the active snapshot and aborts any existing store write. The reordered
source checks now implement those guards even when detection happens during
the awaited expiry or mode read. Keeping a local snapshot across those awaits
would invalidate this mapping. The source-order check rejects that old shape.

The projections retain their boundary. `Transfer` checks terminal state and
authority; `PermitLoss` checks detection and residual isolation. They do not
enumerate a combined state space. The MT42 amendment and residual-buffer
contract in `docs/design/content-ingest-mcp-transfer.md:370-386` still apply.
The detection window remains 25000 ms. Backend settlement has no numeric bound.

## Mode serialization

`server/content/assetFiles.ts:12-14` now updates the mode inside
`authorization.transaction`. Completion enters the same transaction at
`complete.ts:35-39`. `authorization/store.ts:120-128` holds the database
authorization advisory lock through COMMIT. Both replicas use that lock.

`Transfer.Revoke` already requires `v.lock = 0`, including loss of `mode`.
The positive model therefore needs no behavior change. Its six independent
loss choices occur outside final admission. They are not independent writes
inside a publishing transaction. A mode that still differs at admission causes refusal;
a later mode change waits until publication commits.

`CurrentAuthority` already includes mode. The new
`mode-change-outside-queue` mutant permits only mode loss during admission
and must fail that existing property. No new property or smaller bound is
needed. Every previous property and mutant remains mandatory.

## Other covered changes

| Change | Refinement effect |
| --- | --- |
| `55cbe52`: completion order and mode writer | Reviewed above; preserve the positive transition relation. |
| `55cbe52`: session credential validation | Read-only session branch; transfer identities still require bearer write scope. |
| `55cbe52`: attachment URL encoding | Changes returned path encoding, outside the abstract receipt identity. |
| `a5997a3`: merge assistant runtime through `88d6c71` | Runtime modules do not write transfer staging or change its locks. The separate runtime proof covers their order. |
| `0ce198b`, `f3077c9`: Markdown import fixes | Import admission, conversion, destinations and node allocation do not change transfer staging. Shared publication still writes the blob before metadata. |
| `f387c0a`: migration rename | `060_content_ingest.sql` has the same constraints and limits. Only its ADR comment changes. |
| Remaining covered diffs | Assistant contract extraction, package additions, error categories, tests and ADR comments add no transfer transition or advisory caller. |

The advisory inventory remains permits, authorization, saved searches and
assistant analytics. The source binding still checks that inventory and every
original frozen value. No change weakens MT11 or the amended MT42 contract.

Results and commands are retained in `receipts/f387c0a-rebind/`.
