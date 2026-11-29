# Second formal review: page write order rebind at `b6343354` (JOS-53)

Independent review of [source-review-32386683.md](source-review-32386683.md), [source-review-32386683-addendum.md](source-review-32386683-addendum.md), the coverage additions and new section in [SKILL.md](../../.claude/skills/verify-page-write-order/SKILL.md), and the [PROTOCOL.md](PROTOCOL.md) rule 12 note against the TLA+ model (`tla/page-write-order/*.tla`) and the product source at `b6343354`.

Evidence basis: independent inspection of the product diff `32386683..b6343354` (`server/content/binaryPages.ts`, `server/filePages.ts`, `docs/adr/0045-html-artifacts.md`, `server/content/artifactLockOrder.test.ts`), targeted inspection of `server/htmlArtifactStore.ts`, `db/migrations/078_html_artifacts.sql`, `server/content/copiedContent.ts`, `server/sotaiDataMigration.ts`, `server/index.ts`, `server/content/tablePersist.ts`, `server/trash/restoreRows.ts`, `server/content/pageContent.ts`, `server/indexV2/indexPage.ts`, and `server/propsSidecar.ts`, and verification of all `storeArtifactBlob` and `html_artifact_blobs` call sites across `server/` and `db/`. No TLC or test suite was executed in this review.

## 1. Review of `source-review-32386683.md` (90 covered files since `2845896c`)

**Agree with the inventory and classifications.**

- **Formatting (`F`) and non-modeled (`N`) changes**: Product-name renames (`Folio` -> `Sotai`), UI-language/telemetry/audit-retention migrations and startup hooks, MCP tool metadata, and read-only route extractions preserve all transaction, lock, retry, and publication boundaries.
- **Covered (`C`) changes**:
  - `server/collab.ts` and `server/content/tablePersist.ts`: `replaceTableInRoom` and `editTableDoc` now both route through `writeTableInTransaction` on a detached copy under `BodyLock` (`writePageContent`), with explicit version and post-commit `RoomApply`. This eliminates the prior live-before-commit branch without weakening any property.
  - `server/trash/restoreRows.ts` and `db/migrations/079_page_version_ownership.sql`: historical `page_versions` rows are reassigned to the fresh `page_id` before `deleteContentRow` inside the same `authorizationTransaction`, preserving history atomically under `StructCommit`.
  - `server/content/collabUpgrade.ts`: `installCollabDispatch` and `collabUpgradeHandler` refuse unauthorized updates and unseeded rooms before `RoomEdit` can be admitted.
  - `server/auth/identity.ts`: delegated recheck retains the verified grant before `CredentialAdmit`/`CredentialRefuse`.
- **Possible unmodeled order (`P` / `A1`) at `32386683`**: Correctly flagged `db/migrations/078_html_artifacts.sql`, `server/content/binaryPages.ts`, `server/filePages.ts`, `server/indexV2/indexPage.ts`, and `server/propsSidecar.ts` as exposing a page-vs-blob lock cycle (`page_content` -> `html_artifact_blobs` at `COMMIT` in `collect_html_artifact_blob` vs. `html_artifact_blobs` -> `page_content` in eager `storeFilePageBlob` + `replaceBinaryContent`), and correctly withheld rebind at `32386683`.

## 2. Resolution of A1 (`server/content/binaryPages.ts`, `server/filePages.ts`)

**A1 is resolved in the product source at `b6343354`.**

- `server/content/binaryPages.ts:78-117` (`replaceBinaryContent`): enters `transaction(...)` (the authorization tail), acquires `SELECT ... FROM page_content WHERE page_id = $1 FOR UPDATE` (`:80-81`), checks `!row || row.deleted` (`:83`), and only then invokes `await newBlob()` (`:84`).
- `server/filePages.ts:67` (`replaceFilePage`) and `server/content/binaryPages.ts:121` (`writeFilePageBytes`): both byte-replacement callers now pass a lazy producer `() => storeFilePageBlob(...)` to `replaceBinaryContent` instead of calling `storeFilePageBlob` before acquiring the page lock. `writeFilePageBytes` dropped its outer `transaction(...)` wrapper so `replaceBinaryContent` owns transaction entry (reusing an active transaction if present).
- `server/filePages.ts:89` (`restoreFilePageVersion`): passes `async () => blob`, which performs no blob upsert.
- `server/content/binaryPages.ts:38-59` (`uploadFilePage`): creates a brand-new `ulid()` page and locks no existing `page_content` row.
- Cross-check of all callers: `storeFilePageBlob` (`server/content/binaryPages.ts:30`) is the sole caller of `storeArtifactBlob` (`server/htmlArtifactStore.ts:11`) across `server/`. Every non-tail writer (`writePageContent`, `indexPage.ts:writeIndex`) locks `page_content FOR UPDATE` before its `UPDATE`, and migration 078's `collect_html_artifact_blob` trigger (`db/migrations/078_html_artifacts.sql:25-51`) is `DEFERRABLE INITIALLY DEFERRED`, so it acquires `html_artifact_blobs` `FOR UPDATE` at `COMMIT` while still holding `page_content`. Every writer that touches both tables therefore acquires `page_content` before `html_artifact_blobs`, and all `storeArtifactBlob` callers run serialized inside `authorizationTransaction` (`PROTOCOL.md` rule 21, one replica). No `page_content` <-> `html_artifact_blobs` or multi-blob cycle remains.

## 3. Model scope, `PROTOCOL.md`, and `SKILL.md`

- **No unmodeled order or property risk**: None of the changes in `2845896c..b6343354` add a page-write order that `PageWriteOrder.tla`, `PageTree.tla`, or `AssetPublication.tla` lacks, or put `BegunCompletes`, `TreeBegunCompletes`, or any safety/liveness invariant at risk. Within the model's abstraction (binary payloads as opaque values, one-page and two-page subtree `page_content` locks, authorization tail, and single-process assumption), `replaceBinaryContent` retains its exact tail -> `BodyLock` -> `BodyCommit` -> `Commit` boundary.
- **Leaving blob locks outside the model with a runtime test is acceptable**: `PageWriteOrder` and `PageTree` model the `page_content`/`page_versions`/room-flush protocol, not PostgreSQL deferred-trigger blob GC. Recording the page-before-blob rule as a source obligation in [PROTOCOL.md](PROTOCOL.md#L115-L118) (rule 12) and [SKILL.md](../../.claude/skills/verify-page-write-order/SKILL.md#L371-L379), backed by the real-PostgreSQL deadlock and lock-probe regression suite in `server/content/artifactLockOrder.test.ts` (D1–D6), is the right boundary for this model. Any future formal proof of blob waits belongs in a model that includes both writers and the collector (such as `quint/artifact-gc`).
- **Coverage additions (B1–B6)**: All 15 paths listed in `source-review-32386683-addendum.md` are now present in `SKILL.md:346-360`, closing the extraction and new-dependency binding gaps (`server/pageStructureRoutes.ts`, `server/pageHistoryRoutes.ts`, `server/pageRoutes.ts`, `server/spaceRoutes.ts`, `server/pageIndexRoutes.ts`, `server/shareRoutes.ts`, `server/searchRoutes.ts`, `server/content/copiedContent.ts`, `server/htmlArtifactStore.ts`, `server/htmlArtifactSettings.ts`, `server/htmlArtifacts.pure.ts`, `server/auth/microsoftSignIn.ts`, `server/auth/entraDelegated.ts`, `server/sotaiDataMigration.ts`, `shared/legacyMarkers.pure.ts`).

## Verdict

**APPROVE** moving the sync marker in `.claude/skills/verify-page-write-order/SKILL.md` to `b6343354` (subject to running `bash tla/page-write-order/check.sh` after updating the sync commit so the final run reports `in sync`, per step 5 of **Keep the model in step**).
