# Page write order source review addendum at `b6343354`

This JOS-53 source audit extends the [review at 32386683](source-review-32386683.md). The product delta contains the lock-order fix `f7efb08d` and its regression tests `5a7637c3`. The source sync remains `2845896c9fa7934c5462b6d8732aa4556d0b47b5`. Evidence comes from the source diff and saved reproduction. TLC and tests were not run.

## Covered changes

The skill's coverage block returns two changed paths for `git diff --name-only 32386683 b6343354`. Classes follow the original review. C means the changed path still maps to existing steps within their stated scope. N means an executable change has no modeled effect.

| Changed covered file and function | Class | Design step and reason |
| --- | --- | --- |
| `server/content/binaryPages.ts`, `replaceBinaryContent` | C | `BodyLock` then `BodyCommit` and `Commit`. The authorization transaction locks the page, checks deletion, and calls the new blob producer. The content and index identity updates and explicit version still share the transaction. Blob storage precedes the reference write. [binaryPages.ts:78](../../server/content/binaryPages.ts#L78), [binaryPages.ts:104](../../server/content/binaryPages.ts#L104). |
| `server/content/binaryPages.ts`, `writeFilePageBytes` | C | Same locked replacement path. The producer replaces eager storage, and the replacement helper owns entry into the authorization transaction. [binaryPages.ts:119](../../server/content/binaryPages.ts#L119). |
| `server/filePages.ts`, `replaceFilePage` | C | Same locked replacement and post-commit link rewrite. The producer now stores the bytes inside the replacement helper after the page lock. The removed transaction import follows from moving transaction entry to the helper. [filePages.ts:61](../../server/filePages.ts#L61). |
| `server/filePages.ts`, `restoreFilePageVersion` | N | Version selection and any public asset check still precede locked replacement. The producer returns the selected reference without a blob upsert. Selected properties still go into the replacement. [filePages.ts:76](../../server/filePages.ts#L76). |

[ADR 0007](../../docs/adr/0007-content-in-postgres-and-s3.md) governs the content/version transaction. [ADR 0021](../../docs/adr/0021-expected-principal-writes.md) governs admission, and [ADR 0025](../../docs/adr/0025-page-index-consistency.md) R6 governs post-commit work. The helper still enters the authorization queue before locking the page. An active transaction is reused. [authorization/store.ts:122](../../server/authorization/store.ts#L122), [authorization/store.ts:138](../../server/authorization/store.ts#L138), [authorization/store.ts:147](../../server/authorization/store.ts#L147).

## A1 resolution

**A1 is resolved for the reproduced same-page cycle.** The saved logs in `/share/effect-folio/malleable/a1-artifact-deadlock/` show a PostgreSQL deadlock for the old order and two commits for the page-first SQL control.

An ordinary write locks page P, updates it and retains the lock through COMMIT. The deferred content trigger runs for an UPDATE even if the artifact reference stays the same. The collector requests a lock on old blob H before testing references. The same trigger also applies to the index transaction's `indexed_rev` update. [server/content/pageContent.ts:161](../../server/content/pageContent.ts#L161), [server/indexV2/indexPage.ts:152](../../server/indexV2/indexPage.ts#L152), [db/migrations/078_html_artifacts.sql:36](../../db/migrations/078_html_artifacts.sql#L36), [db/migrations/078_html_artifacts.sql:46](../../db/migrations/078_html_artifacts.sql#L46).

Both byte-replacement callers now supply a producer. The helper takes P `FOR UPDATE` before calling the producer, which reaches the upsert on H. While the replacement waits for P, the collector can take H and commit. This removes the wait edge from the collector to the page-blocked replacement. Restore names an existing reference. A fresh upload stores its blob before inserting a new page and takes no existing page lock. [server/filePages.ts:67](../../server/filePages.ts#L67), [server/filePages.ts:89](../../server/filePages.ts#L89), [server/content/binaryPages.ts:81](../../server/content/binaryPages.ts#L81), [server/content/binaryPages.ts:121](../../server/content/binaryPages.ts#L121), [server/htmlArtifactStore.ts:16](../../server/htmlArtifactStore.ts#L16), [server/content/binaryPages.ts:38](../../server/content/binaryPages.ts#L38).

The 2026-11-17 amendment to ADR 0045 records this order. D1 and D2 exercise both same-byte replacement entry points, and the D3 lock probe checks that a replacement waiting for the page leaves the blob available. These are regression test definitions. The SQL control is the executed evidence inspected here. [docs/adr/0045-html-artifacts.md:262](../../docs/adr/0045-html-artifacts.md#L262), [server/content/artifactLockOrder.test.ts:122](../../server/content/artifactLockOrder.test.ts#L122).

## Model scope

**Keep the existing TLA+ steps for this rebind.** The skill treats binary content as an opaque value. The one-page and tree models order page-row locks, revisions, versions and admission through the authorization queue. `BegunCompletes` and `TreeBegunCompletes` quantify their named structural requests. They have no private blob collector actor. `AssetPublication` checks that a public reference follows complete bytes. The corrected acquisition and deferred collector are internal to the existing transaction boundary at this level of abstraction. [Verification scope](../../.claude/skills/verify-page-write-order/SKILL.md#current-scope), [PageWriteOrder.tla:118](PageWriteOrder.tla#L118), [PageTree.tla:135](PageTree.tla#L135), [AssetPublication.tla:35](AssetPublication.tla#L35).

At rebind, qualify [protocol rule 12](PROTOCOL.md#L108) so its page-row-only argument is explicitly about the model. Record ADR 0045's page-before-blob requirement as a source obligation, with the regression as runtime evidence. The existing completion properties give no guarantee about all production blob waits. Any future proof of those waits needs to represent the writer, deferred collector and shared blob rows together. The repository already has a separate [artifact GC model](../../quint/artifact-gc/README.md).

## Recommended coverage additions

Add the following paths to the page-write-order source guard. The guard should detect changes at these paths even where the file supplies an admission or representation dependency outside the model's properties.

| Id | Exact paths | Reason to track |
| --- | --- | --- |
| B1 | `server/pageStructureRoutes.ts`, `server/pageHistoryRoutes.ts`, `server/pageRoutes.ts`, `server/spaceRoutes.ts` | Follow the extracted structure, history/restore, page create/replace and upload entry points. |
| B1 | `server/pageIndexRoutes.ts`, `server/shareRoutes.ts`, `server/searchRoutes.ts` | Retain coverage of the extracted read handlers. Their current implementations add no body-write step. |
| B2 | `server/content/copiedContent.ts` | Follow the locked source read and destination content insert moved out of `storage.copyPage`. |
| B3 | `server/htmlArtifactStore.ts`, `server/htmlArtifactSettings.ts`, `server/htmlArtifacts.pure.ts` | Track the upsert lock and the setting and kind decisions that select the writer path. Migration 078 is already under the guard's `db/migrations` entry. |
| B4 | `server/auth/microsoftSignIn.ts` | Follow the provider extraction from `betterAuth.ts`. |
| B5 | `server/auth/entraDelegated.ts` | Track the delegated recheck called by identity admission. The model abstracts the result as admit or refuse. |
| B6 | `server/sotaiDataMigration.ts`, `shared/legacyMarkers.pure.ts` | Track the startup rewrite of content, snapshots and versions. Under the one-process startup assumption it precedes live requests. Treat the rewrite as an initial-state dependency. |

The rebind still needs these source bindings and its authorized verification run.
