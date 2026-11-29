# Source review: page index consistency at `4d850cc`

Reviewed source: `4d850ccb6473c76f1b145aa7c5aa8167bd666a2a` (branch
`index-consistency`, ADR 0025 phase 2). Previous sync commit:
`21c2431e4a294bc9742acec458c2b7fcc598e77f`.

## What changed in the code

ADR 0025 R1 moves every derived index column to one compare-and-set writer
that runs after the content commit. For a PDF page:

| Code | Before | At `4d850cc` | Model step |
| --- | --- | --- | --- |
| `ocr/store.ts:finishOcrJob` | Wrote the outcome and the index text in one transaction | Under the content row lock: writes the outcome and bumps `rev` (no version row). A result for a replaced blob changes nothing | `Publish` with `Commit` |
| `content/binaryPages.ts:replaceBinaryContent` | Rebuilt the index under the row lock | Bumps `rev` and updates identity columns only | `Replace` with `Commit`; `index` unchanged |
| `trash/storeRows.ts:trashRows` | Same | `markPageDeleted` bumps `rev`; `DELETE FROM pages_index` in the same transaction | `Delete`: `index = Empty` at the new revision |
| `trash/restoreRows.ts`, `content/pageContent.ts:restoreContentRow` | Rebuilt the index | A fresh page id with a placeholder index row (`indexed_rev = 0`) | `Restore` with `Commit`; dirty |
| `ocr/store.ts:refreshBinaryIndex`, `content/indexRow.ts:upsertPagesIndexRow` | The other binary index writers (`Reindex`) | Removed | Replaced by `Index` |
| `indexV2/indexPage.ts:writeIndex` | Absent | Locks `page_content`, checks `rev`, reads the current blob and its `done` OCR text (`o.status = 'done'`), writes `plain_text`, sets `indexed_rev = rev` | `Index` |
| `ocr/store.ts:claimOcrJob` | Pool query | Same claim on the index executor with a 5-s deadline | `Claim`; a deadline is a failed claim (no state change) |

So between a commit and its index, the index can hold the text of an
earlier revision. This is the eventual consistency that ADR 0025 R1 chose.
The model checked at `21c2431` required the index to hold the current
text at every state. A probe with only `Publish` and `Replace` changed broke
`CurrentTextOnly` after `Recover`, `Claim`, `Publish(done)`, `Reindex`,
`Replace(b, pdf)`.

## Model restatement

The lead ruled to restate the invariant (ADR 0025 R1). The model adds:

- `rev`, `indexedRev` and the ghost `derivedAt[r]`: the text that the
  committed state at revision `r` yields. Every content commit moves `rev`
  and records `derivedAt`. `MaxRev = 6` bounds the commits.
- `Index`: the index writer's atomic compare-and-set under the row lock.

Properties:

- `CurrentTextOnly`: a clean page (`indexedRev = rev`) indexes only the text
  of its current live PDF and a done job. Before, this held in every state.
- `IndexedTextWasCurrent` (new): the index holds `derivedAt[indexedRev]`, the
  text of the revision it records, dirty or clean.
- `NoInvalidPublication`, `RecoveredRunningRows`, `BoundedAttempts`:
  unchanged.

Mutants: all seven remain and are caught. `failed-text` now lets the index
writer take a failed job's text. The new `stale-index-rev`
(`CasChecksRev = FALSE`) stamps the current revision on text derived from
any committed revision; `IndexedTextWasCurrent` catches it.

Fix found on the way: `invalidWrite' = invalidWrite \/ ~CorrectIdentity`
parsed as `(invalidWrite' = invalidWrite) \/ ~CorrectIdentity`. With the
index write gone from `Publish`, the identity mutants hit TLC's
"not completely specified" error instead of an invariant. The right side
is now in parentheses, and those mutants fail `NoInvalidPublication`.
`Empty` is now a pair, so TLC can compare it with a job key.

## Other covered changes

`authorization/store.ts` adds the generation bump and the post-commit index;
`finishOcrJob` still joins the queue, then locks `page_content`.
`pageOrderIcon.ts` binary setters take the content row lock, then the index
row; they never write text. `storage.ts`, `derivedWrites.ts`,
`filePages.ts`, `index.ts` (the sweeper starts after listen; shutdown stops
OCR in step 1) and `ocr/worker.ts` (a claim deadline is logged and retried)
add no OCR transition. The source guard now also covers
`indexV2/indexPage.ts`, `indexV2/indexRun.ts`, `indexV2/sweeper.ts` and
migration 063.
