# Second formal review: page index rebind at `b6343354` (JOS-53)

Independent review of [source-review-b6343354.md](source-review-b6343354.md) against the TLA+ model (`tla/page-index/*.tla`), ADR 0025 (`docs/adr/0025-page-index-consistency.md`), and the target source at `b6343354` before advancing the sync marker in `.claude/skills/verify-page-index/SKILL.md` from `32386683`.

Evidence basis: independent inspection of `git diff 32386683 b6343354 -- server/content/binaryPages.ts` and `server/content/binaryPages.ts` in full. Only one of the 60 covered paths changed between `32386683` and `b6343354`. No TLC or test suite was executed in this review.

## Assessment of `server/content/binaryPages.ts` — **Agree**

- `replaceBinaryContent` (`server/content/binaryPages.ts:78-117`): still enters `transaction(...)` (`authorization/store.ts`), acquires `SELECT ... FROM page_content WHERE page_id = $1 FOR UPDATE` (`:80-81`), checks `!row || row.deleted` (`:83`), and then calls `await newBlob()` (`:84`). Subsequent steps are unchanged: `UPDATE page_content` increments `rev` and applies `CONTENT_COMMIT` (`:104-105`), `UPDATE pages_index` updates identity/kind/mtime (`:107`), path changes call `recordRenamedPaths` (`:101`) and `noteSpaceChange` (`:109`), `insertVersion` (`:110`) writes the version row, and `noteContentCommit(id)` (`:111`) schedules indexing only after `COMMIT` and client release.
- `writeFilePageBytes` (`server/content/binaryPages.ts:119-124`): now delegates directly to `replaceBinaryContent(id, () => storeFilePageBlob(...))` (`:121`) without an outer `transaction(...)` wrapper. `replaceBinaryContent` enters or reuses the active `authorizationTransaction` (`authorization/store.ts:122`), preserving `TxClientOnly`.
- Model impact: moving `newBlob()` inside the `authorizationTransaction` after `SELECT ... FOR UPDATE` on `page_content` places the blob lock strictly after `WLockC` and before `WCommit`, outside the content/index lock sequence modeled in `tla/page-index/*.tla`. No new page-index step is needed, and `IndexCoherent`, `IndexCoherentAtRest`, `IndexMonotonic`, `ReadCoherent`, `NoDeadlockAbort`, `TxClientOnly`, and `EventuallyConsistent` remain intact.

## Verdict

**APPROVE** advancing the sync marker in `.claude/skills/verify-page-index/SKILL.md` to `b6343354` (subject to running `bash tla/page-index/check.sh` after updating the sync commit to confirm `in sync`).
