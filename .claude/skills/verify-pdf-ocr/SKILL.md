---
name: verify-pdf-ocr
description: Check OCR publication, failures, recovery and bounded attempts.
---

# Verify PDF OCR publication

## Release merge source review

Reviewed source: `0386796cbe8addbe667996fd99f0d087bbbc29c9`.
`tla/release-0386796-source-review.md` traces the five changed covered files.
Core OCR claim, retry, recovery, publication and binary writers are unchanged.
The unchanged baseline passes its instance and catches all seven mutants,
then exits 2 for source drift. No model, property, mutant or bound changes.
The release receipts record the full synchronized rerun.

The checker claims `.run.lock` before it touches shared scratch. A second
invocation exits 1. Wait for the owning checker to finish; keep its lock.


Run `bash tla/pdf-ocr/check.sh`. The page-write-order check installs the
pinned TLC jar. Two workers check the bounded model. Logs and counterexamples
stay under `tla/pdf-ocr/.run/`.

Sync commit: `b7021ddf7b8deff813f7eaf3f91a408d68947410`

Re-pinned 2026-11-27 to the first public commit by owner decision. The bound code there is the code at the earlier private sync commit, renamed to Sotai, plus any change made between that commit and the public release; those changes were not re-reviewed against the model.

The index-consistency review at `4d850cc`
(`tla/pdf-ocr/source-review-index-consistency.md`) restates the index
invariant after ADR 0025 R1 (lead ruling, 2026-10-30): `CurrentTextOnly`
holds for clean pages; the new `IndexedTextWasCurrent` holds always. It adds
`rev`, `indexedRev`, `derivedAt`, `Index` and the `stale-index-rev` mutant,
and fixes the `invalidWrite` precedence. Receipts:
`tla/pdf-ocr/receipts/index-consistency-rebind/`.

The merge with main at `21c2431`: `tla/pdf-ocr/source-review-tasks.md`, section "Merge with main at `21c2431`",
reviews the drift from `0386796` to `21c2431`: the tasks branch and the merge
resolutions (migration `062_task_assigned_notifications.sql`, main's
tree-aware `indexPageMeta`, imports, `runAsSaver` in `mcpRoutes.ts`). No
model, property, bound or mutant changes. Baseline at `21c2431`: every
instance passes and every mutant is caught; exit 2 for drift only.
Receipts: `tla/pdf-ocr/receipts/tasks-rebind/`.

The update from `1f1c6e1` reviews the tasks branch and main
(`tla/pdf-ocr/source-review-tasks.md`). The changes are extractions or
unrelated to OCR. The source guard adds `server/content/pageOrderIcon.ts`,
where the binary order and icon writers moved. Receipts:
`tla/pdf-ocr/receipts/tasks-rebind/`.

The update from `4372272` changes only the new metadata tests' timeout.
The coordinator chose 20 seconds after an observed loaded-host timeout.
No production transition changes.

The update from `0a0a281` changes only scratch ownership across PID reuse and
adds its regression. No job, lock, transaction or recovery transition changes.

## Binding

The model has two immutable PDF blobs, two page identities, PDF and Office
kinds, one worker, and explicit absent/pending/running/done/failed job states.
The checker reads `OCR_MAX_ATTEMPTS` from `server/ocr/limits.ts`; it does not
copy the attempt limit into model configuration. `MaxRev = 6` bounds the
content commits. The positive instance checks 85,033 distinct states. Eight
mutants must violate an invariant.

`claimOcrJob` selects a current live pending PDF and increments its durable
attempt count. `Claim` represents that update. A failed transaction changes
no index text. `retryOcrJob` defers its running row or records a terminal
failure at the attempt bound (`Retry`). `Crash` removes the worker but keeps
the running row. `Recover` inserts a missing current job, resets abandoned
running rows, and fails exhausted rows. Recovery runs only between jobs.

`finishOcrJob` joins the authorization tail, locks `page_content`, checks
its identity, live flag and blob hash, writes the job outcome and bumps `rev`
in one transaction. It writes no index text. `Publish` represents both
success and permanent failure. The worker runs outside that transaction while
it renders and reads the PDF.

Every content commit (`Replace`, `Delete`, `Restore`, `Publish`) moves `rev`
and records in the ghost `derivedAt` the text that the committed state
yields. `replaceBinaryContent` changes the blob and `rev` and leaves the
index (`Replace`). Deletion removes the index row in the same transaction.
The index writer (`indexV2/indexPage.ts:writeIndex`) locks `page_content`,
checks `rev`, reads the current blob's done OCR text and stamps
`indexed_rev = rev` (`Index`). Until then the page is dirty: ADR 0025 R1.
Property and move writers do not write indexed text. A trash restore has a
fresh page ID, fresh OCR rows and a placeholder index row.
`Restore` retains any old in-flight worker so its publication must still fail
the identity check. One identity change is the finite bound for that race.

## Properties and mutants

- `CurrentTextOnly`: on a clean page (`indexedRev = rev`), indexed text
  belongs to the current live PDF and a done job. A dirty page may still
  show an earlier revision's text (ADR 0025 R1). `failed-text` indexes a
  failed result.
- `IndexedTextWasCurrent`: the index holds the text of the revision it
  records (`derivedAt[indexedRev]`). `stale-index-rev` stamps the current
  revision on text of another revision.
- `NoInvalidPublication`: no outcome publishes after deletion, replacement,
  or restoration under a new identity. Mutants remove live, blob, identity
  and kind checks.
- `RecoveredRunningRows`: recovery leaves no abandoned running row. Its mutant
  omits the running-row transition.
- `BoundedAttempts`: no job exceeds the source attempt limit. Its mutant
  removes the retry bound.

The source guard covers the worker modules, its caller `server/index.ts`,
`server/filePages.ts`, binary/index writers, content/authorization transactions,
trash restore and both OCR migrations. The update from `15a3a0f` adds bounded
attempts, distinct failure outcomes and recovery transitions. The old model
omitted them; this update preserves its blob/live fence checks and mutants.

This is a finite safety check, not a liveness proof. It does not model elapsed
time, SQL execution, storage outages, OCR accuracy, memory limits or ACLs.
The deadline can end a job earlier than the attempt bound. The independent
OCR gate and concrete regression tests check those runtime behaviors. The
page-write-order model owns page revision and authorization-event order.
One process per database and `Recreate` deployment remain assumptions
(ADR 0008). No overlapping replica is modeled.

When covered source changes, compare the lock and transaction steps. Run the
model and mutants. Commit the product, then update the sync commit in a
separate verification commit. Do not update the binding after a failed model.

## Source rebind at `4ba459df`

`tla/rebind-4ba459df-review.md` reviews all 24 changed covered files and maps each OCR action to current code.
The claim, retry, recovery, blob/live/identity/kind checks and compare-and-set indexing remain unchanged.
HTML artifacts use a separate reference and cannot replace a PDF page.
Coverage adds `server/htmlArtifacts.pure.ts`, where `binaryPageKind` now owns PDF/Office classification.
The baseline passes the positive instance and catches all eight mutants, then exits 2 for source drift.
Every model, configuration, invariant, bound and mutant remains unchanged.
