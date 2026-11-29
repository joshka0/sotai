# Page index source review at `b6343354`

Reviewed product: `b6343354`. Previous binding: `32386683`.
This is step 1 of **Keep the model in step**, independently authored for JOS-53.

## Governing records

- [Verification skill](../../.claude/skills/verify-page-index/SKILL.md) and [design steps](source-review-design.md).
- [ADR 0025](../../docs/adr/0025-page-index-consistency.md), R3, R5 and R6, govern generation invalidation, lock order and transaction ownership.
- [ADR 0045](../../docs/adr/0045-html-artifacts.md#lock-order-page-then-blob-2026-11-17), amended 2026-11-17, puts the existing page lock before blob storage.

## Inventory and method

`git diff --name-only 32386683 b6343354 -- <skill coverage paths>` returned one of the 60 covered paths.

| Changed covered file | Change |
| --- | --- |
| `server/content/binaryPages.ts` | Moves blob production into the replacement transaction, after the page lock. |

## Function review

| Function | Class | Design step and reason |
| --- | --- | --- |
| `replaceBinaryContent` | Already covered | `WLockC/WCommit, MvLockCa/MvLockIa/MvCommit, IndexStep`. The producer runs after the content lock and missing/deleted check. The content update still increments `rev` and resets index retry state. It precedes the index identity update. A path change still records generation invalidation. The version and content commit use the active transaction, and indexing follows commit and client release. [binaryPages.ts:78](../../server/content/binaryPages.ts#L78), [binaryPages.ts:104](../../server/content/binaryPages.ts#L104), [authorization/store.ts:144](../../server/authorization/store.ts#L144). |
| `writeFilePageBytes` | Already covered | `TxClientOnly; WLockC/WCommit then IndexStep`. The wrapper supplies a producer and drops its outer transaction call. `replaceBinaryContent` now enters or joins the same authorization transaction before taking the page lock. [binaryPages.ts:119](../../server/content/binaryPages.ts#L119), [authorization/store.ts:122](../../server/authorization/store.ts#L122). |

The blob lock lies outside the page-index model's content/index lock sequence. The source delta requires no new page-index step. Source review only. TLC and tests were not run.
