# TLA source rebind at `4ba459df`

Reviewed product: `4ba459dfb5894b08272e594096e7e6e3c1987bee` (`gitlab/main`).
This report distinguishes source drift, model gaps, and missing review.
No product code, TLA module, configuration, invariant, witness, or mutant changes.

## Procedures and authority

| Check | Documented procedure | Who can rebind |
| --- | --- | --- |
| Session teardown | Verify skill, “Keep the model in step”: review every owner and emitter; map atomic steps; retain every case; update sites, coverage and sync; retain the complete rerun. | A verification agent can bind matching code. Changed formalization needs a different-family reviewer. |
| User removal fence | Verify skill, “Keep the model in step”: read every covered change; compare queue, lock, refusal and cancellation order; run both instances and every mutant; update sync separately; rerun. | The credential-admission repair reserves rebinding to its parent after second review. New writer protocols need formal review. |
| Expected principal | Verify skill, “When source changes”: map awaits, admission, side effects and retirement; run independent runtime checks and a second formal review. | The parent updates markers and hashes after that review. This lane cannot waive either requirement. |
| Entra sync | Verify skill records the protocol, source statements, bounds and sync marker. `check.sh` checks seven instances, 19 mutants, source values and covered diffs. | No person-only rule appears. An agent can refresh matching bindings after source review and a complete model pass. |
| MCP transfer | Verify skill, “Source binding”: compare the protocol with the action map; update map and bindings together; keep frozen values; update sync; require exit 0 and `in sync`. | An agent can rebind matching code. New advisory users require a key-domain review. |
| PDF OCR | Verify skill, final paragraph: compare locks and transactions; run the model and mutants; update sync separately; never bind a failed model. | No person-only rule appears. An agent can bind matching code after the full pass. |

The task forbids delegation and model edits. Those limits prevent this lane from resolving formalization gaps.

## Decisions read

- ADR 0008 keeps one process and `Recreate`; the OCR model assumes no overlapping workers.
- ADR 0012 retains removed users and defines personal-data deletion.
- ADR 0014 requires the enabled-user row fence for personal writes, including disabled-user refusal.
- ADR 0021 defines captured-principal equality, credential admission, and build lifetimes.
- ADR 0025 R1 defines dirty revisions and compare-and-set indexing; R6 defines transaction and post-commit ownership.
- ADR 0028 defines Entra reconciliation, generation fencing, separate disable causes, and linked-account exclusions.
- ADR 0036 defines tenant-bound local email proof, separate from Entra membership correctness.
- ADR 0043 defines the first-sign-in generation read, Graph read, and individually fenced membership adds.
- ADR 0045 adds HTML artifacts and moves version history during restore.
- The session design, failure list, model README and source reviews define retirement and recovery ownership.
- No `decided:` tag appears in the reviewed OCR or Entra protocol functions. Their comments name the ADRs above.

## Diff inventory

Both `git diff <sync> gitlab/main -- <coverage>` and `git diff -w` were captured before edits.
The inventory includes tests whenever the checker includes them.

| Check | Previous sync | Changed files | Same TypeScript AST | Other files |
| --- | --- | ---: | ---: | ---: |
| Session teardown | `fb0d969383b87ff1d1d46a099d0f76160aa77246` | 2278 | 221 | 2057 |
| User removal fence | `2845896c9fa7934c5462b6d8732aa4556d0b47b5` | 67 | 42 | 25 |
| Expected principal | `2845896c9fa7934c5462b6d8732aa4556d0b47b5` | 67 | 33 | 34 |
| Entra sync | `5a990a8c11b0257052d3c5e3e31626b9012c910c` | 25 | 5 | 20 |
| MCP transfer | `6b410ecfbd85e1f9cacecb729775f2c77f6330a6` | 1091 | 478 | 613 |
| PDF OCR | `6b410ecfbd85e1f9cacecb729775f2c77f6330a6` | 24 | 8 | 16 |

The installed Oxc parser compared programs after removing positions, raw spellings and comments.
An equal AST establishes a formatting or comment change. An unequal AST is not evidence of changed behavior.
The blocked checks have incomplete semantic classification; their complete source bindings do not advance.

## PDF OCR review

All 24 covered diffs and their commit messages were read.

| Files | Classification | Model effect |
| --- | --- | --- |
| `server/content/derivedWrites.ts`, `server/indexV2/indexRun.ts`, `server/ocr/{errors,extract,limits,metadata.test,processLimits.test,store}.ts` | No behavior change; equal ASTs. | The claim, retry, publication and index executor are unchanged. |
| `server/ocr/process.ts`, `scratch.ts` | Diagnostic and scratch-prefix rename; equivalent `try` block expansion. | No job-state, publication or attempt change. Scratch lifecycle and process resource limits remain outside the model. |
| `server/ocr/{presentation,worker}.test.ts` | Test names, tool names and scratch names follow the product rename. | Tests remain covered. These changes do not alter product transitions. |
| `server/ocr/worker.ts`, `server/indexV2/sweeper.ts` | Adds telemetry wrappers. | `withUnitSpan` awaits the same work and rethrows failures. Recovery remains between jobs. |
| `server/authorization/store.ts` | Adds credential admission and completed-scope checks; extracts state loading; adds group retirement and token audit metadata. | A refusal precedes OCR domain writes. Successful publication keeps the queue, content lock, COMMIT and post-commit indexing order. |
| `server/content/binaryPages.ts`, `server/filePages.ts` | Adds the artifact store and checks. Blob storage now joins the outer authorization transaction. | PDF replacement still locks live content, changes blob and revision, queues PDF OCR, then indexes after COMMIT. Store failure rolls back. Artifacts cannot replace PDF pages. |
| `server/content/{indexRow,pageOrderIcon}.ts` | Adds artifact presentation; renames text-marker helpers. | Presentation writers do not write OCR text. PDF behavior stays unchanged. |
| `server/content/pageContent.ts`, `server/trash/restoreRows.ts` | Adds artifact references and version authors; restored version history follows the new page ID. | `Restore` still creates a new identity and placeholder index; old OCR jobs cascade with the deleted identity. History is outside the OCR state. |
| `server/indexV2/indexPage.ts` | Adds artifact size lookup. | PDF text still comes only from the current blob's done OCR job, under the content lock and revision comparison. |
| `server/storage.ts` | Adds artifact branches, extracts copy helpers and the base starter, removes an unused text-file lock, renames stored markers. | No OCR claim, retry or publication changes. PDF copy still queues its fresh identity. |
| `server/index.ts` | Adds startup data migration, services, routes and telemetry. | Exactly one OCR worker starts after listen. Shutdown still owns that worker. Startup marker migration does not alter PDF OCR text. |

### Action mapping

| Model action | Current code boundary |
| --- | --- |
| `Claim` | `server/ocr/store.ts:claimOcrJob` checks live PDF and current blob, then increments the durable attempt count. |
| `Retry` | `retryOcrJob` changes only the running job; exhaustion records failure. |
| `Recover` | `recoverOcrJobs` enqueues missing current jobs and resets or fails abandoned rows between jobs. |
| `Publish` | `finishOcrJob` enters the authorization queue, locks content, checks live/blob/kind, writes outcome and revision, then indexes after COMMIT. |
| `Replace` | `binaryPages.ts:replaceBinaryContent` keeps the content lock through blob, revision, kind and version writes. |
| `Delete`, `Restore` | `pageContent.ts:markPageDeleted`, `restoreContentRow` and `trash/restoreRows.ts` keep identity changes transactional. |
| `Index` | `indexV2/indexPage.ts:writeIndex` checks the captured revision, reads current done OCR, and stamps `indexed_rev = rev`. |

The model still matches its PDF/Office domain. It does not claim artifact, storage, SQL or OCR-accuracy verification.
Coverage adds `server/htmlArtifacts.pure.ts`, where `binaryPageKind` now owns the PDF/Office decision.
The helper still returns `pdf` only for `.pdf`; the caller rejects PDF/artifact store changes.
The `read`/`load` extraction changes authorization-state loading, outside the OCR model’s ACL-free domain.
The queue, content lock, revision writes and post-commit index owner remain in covered files.

## Entra review

All 25 covered diffs and their commit messages were read.
The moved provider and state-loader implementations, email-proof helpers, and their callers were also read.

| Files | Classification | Model effect |
| --- | --- | --- |
| `server/authorization/syncGroups.ts`, `server/entraSync/{directory,routes}.ts`, `shared/entraSync.ts`, `server/authorization/removeUser.ts` | No behavior change; equal ASTs. | Group commands, directory scope and removal remain unchanged. |
| `server/auth/{betterAuth,http,signupState}.ts`, `server/authorization/admission.ts` | Extracts the Microsoft provider, permits explicit links, records first sign-in, and starts proof/membership reads after COMMIT. | `SigninEnd` remains under the queue. `SigninGen`, `SigninRead`, `SigninAdd` already model the added membership protocol. |
| `server/authorization/store.ts` | Adds credential admission, expired-context checks, state-load extraction, group retirement and token audit metadata. | Queue/reload precede domain work. The model's kernel-state operations retain the same atomic transaction. |
| `server/authorization/syncCommon.ts` | Adds `signin` audit provenance. | No modeled state changes. |
| `server/authorization/syncUsers.ts` | A disabled conversion ends all sessions after COMMIT. | Kernel conversion, reread and account uniqueness remain unchanged. Session revocation is outside this model. |
| `server/authz/users.ts` | User deletion also removes `FolderCreator`. | Corrects a kernel fact outside the modeled account, disable, profile and membership state. |
| `server/entraSync/{apply,known,plan}.ts` | Leaves Microsoft-linked local accounts outside sync; publishes email proof within item transactions. | Linked-account filtering differs from the active group model. Proof fields add no modeled user/group effect. The generation check still precedes every item. |
| `server/entraSync/graphClient.ts` | Adds tenant selection, caller signal, no-retry mode and structured diagnostics. | Group sign-in still reads Graph outside the queue. Network time and paging remain outside the model. |
| `server/entraSync/run.ts` | Adds proof collection/publication and a third `applyItem` argument. | Proof operations check the generation in their own transactions. The original item transaction, full digest, hold and awaited removal cleanup remain. |
| `server/entraSync/runStore.ts` | Moves the run lock to namespace 590165; adds an outside-transaction generation read. | The existing model already binds 590165 and the sign-in generation step. |
| `server/entraSync/schedule.ts` | Adds a telemetry wrapper. | The same run lock owns the same scheduled run. |
| `server/entraSync/signinGroups.ts` | New first-sign-in membership implementation. | Matches the existing generation-before-Graph and per-add fence actions. |
| `server/entraSync/{apply,plan,signinGroups}.test.ts` | Adds regression cases. | Tests remain covered. No product transition follows from an AST test diff. |
| `web/src/app/admin/access/EntraSyncBlock.tsx` | Request-helper extraction and product name change. | The held-plan action still submits `last.planDigest`; no hold or confirmation step changes. |

The extracted Microsoft provider, state loader and proof helpers are absent from the existing narrow coverage.
The skill claims linked local accounts are outside the model, but the active group configuration contradicts that claim.
No Entra binding, coverage or source statement changes remain.

## Blocked checks

### Session teardown: changed retirement state

- The renamed cache preserves the original promise-identity guards at `web/src/markdown/sotaiLinkIndex.ts:137`.
- A second missing site names deleted `web/src/app/import/MarkdownImportDialog.tsx:76`.
- Native import now registers and joins work in `web/src/app/sidebar/page/importCommand.ts:57`.
- `web/src/app/offline/retirementWork.ts:34` registers retained board work and selected discard callbacks.
- `web/src/app/offline/retirementRecovery.ts:41` separates discard from three asynchronous closure joins.
- `web/src/app/fk/session/resources.ts:174` separates retained board work from stored pages.
- `resources.ts:188` refuses successful release while retained board work remains.
- `RetirementProgress.tla:72` recognizes only document/widget failure; `CompleteRelease` has no retained-board or selected-discard state.
- The old model has no counterpart for the selected recovery barrier or its delayed generation-checked result.

Historical evidence is read from `5718a4d:tla/session-teardown/source-review-2026-11-09.md` and `review-needs-2026-11-10.md`.
The audit classifies this as MODEL CHANGE and forbids replacing the import anchor before independent review.
That branch later adds a native-retirement model extension. This lane does not import it or treat its receipt as current-main evidence.
Both missing bindings and the sync marker remain unchanged.

### User removal fence: additional personal writers

- `server/auth/emailProofs.ts:beginEmailRefresh` changes an account's refresh generation under the authorization queue and account lock.
- `publishEmailRefresh` inserts canonical-email proof after checking `KnownUser` and absence of `UserDeleted`.
- These functions do not use the model's enabled-user `FOR SHARE` fence.
- `admitted` does not test the locally disabled state.
- `db/migrations/074_account_email_proofs.sql` adds the personal table and account/user cascades.
- ADR 0014 and the verify skill require identification of every personal-data writer and enabled-user refusal.

Queue serialization can prevent a post-removal insert, but it does not establish the model's writer protocol or disabled-user rule.
This is a source/model gap, not a demonstrated runtime counterexample. No database reproduction or product fix ran.
The new helpers are also absent from the narrow coverage list. The old marker remains unchanged.

### Expected principal: required independent checks

The skill requires independent runtime checks and a second formal review before its parent updates source hashes.
The baseline's bounded-model pass does not meet those requirements for the 67 changed files.
The old acceptance commit `2e821903b` binds `2845896c`; it does not review these later changes.
No new independent check or formal review runs in this lane. The binding remains unchanged.
The task also protects recently edited files: `binding.ts` changed at `4b9a78ad4` and `render-config.ts` at `c55959a9f`, both within 24 hours.
This lane does not edit either file.

### MCP transfer: unreviewed advisory domains

The current `bindings.py:read_bindings` rejects three additional advisory users:

| New user | Key | Difference from the frozen inventory |
| --- | --- | --- |
| `server/entraSync/runStore.ts` | Two-int namespace 590165 and schema hash | Additional connection-owned run lock. |
| `server/taskReminders/scanner.ts` | Two-int namespace 590164 and schema hash | Additional transaction-owned scanner lock. |
| `server/sotaiDataMigration.ts` | Bigint 7407712345 | Additional startup transaction lock. |

The frozen `otherAdvisoryNamespaces` binding derives `[590161]` from one source literal.
The records require another key-domain review and preserved frozen expected values.
This lane does not invent a new multi-source binding representation or silently omit the new users.
The publication-order source checks pass separately; the advisory inventory raises `ValueError`.
`Permits.tla:NamespaceDisjoint` and `Locks.tla:NoLockCycle` rely on the reviewed key domains and lock steps.
The full sync marker remains unchanged. The broad covered diff also needs a complete refinement audit.

### Entra sync: linked local accounts change membership semantics

- `Groups.cfg` sets `Links = TRUE`; its actors can create a local user, then link the Graph object ID.
- `EntraSync.tla:SigninEnd` sends a successful link into the membership steps.
- Current `signinGroups.ts:firstSignIn` requires `createdUser.synced`; a link skips those steps.
- `EntraPlan.tla:KUser` returns every live account bound to an object ID, without a synced/local distinction.
- `Resolve` includes that account, and `ApplyOne` writes it into the synced group.
- Current `known.ts` records the linked local object ID in `Known.linked`.
- Current `plan.ts` omits its join and reports `linked_local_account`.
- Current `apply.ts:resolve` also omits a local account linked after planning.

A concrete differing schedule starts with one local user and one Graph group containing their object ID.
The person links Microsoft, then a fresh run reconciles that group.
The model includes that user through `Resolve`; current code leaves the user out and reports the refusal.
`MembersMatchGraph` therefore compares different membership sets in the model and the implementation.
ADR 0028 intentionally keeps the account local. The model needs a reviewed synced/local distinction and matching resolution.
The skill's exclusion text cannot remove enabled transitions from `Groups.cfg`.
This is a source/model divergence, not a product-bug claim or a runtime reproduction.
The three stale statement anchors are unchanged because fixing them alone would conceal this gap.

## Verification

All six baseline commands completed. The PDF OCR rebind completed its full rerun.

| Check | Baseline exit | Final result | Positive / witness / mutant totals |
| --- | ---: | --- | --- |
| Session teardown | 1 | Unchanged; not rerun | 5 / 10 / 42 pass before missing-path error |
| User removal fence | 2 | Unchanged; not rerun | 2 / 0 / 12 pass before stale-source result |
| Expected principal | 2 | Unchanged; not rerun | 6 / 0 / 28 pass before stale-source result |
| Entra sync | 2 | Unchanged; not rerun | 7 / 0 / 19 pass before stale-statement result |
| MCP transfer | 2 | Unchanged; not rerun | 11 / 0 / 62 pass before stale-source result |
| PDF OCR | 2 | 0; `in sync with 4ba459dfb5894b08272e594096e7e6e3c1987bee` | 1 / 0 / 8 pass in both runs |

Exact commands: `bash tla/<check>/check.sh`, with the six names from this table.
All 237 model/configuration hashes match the pre-edit manifest. No product path differs from the reviewed head.
The source/configuration hashes and raw logs remain under `<evidence-dir>/4ba459df/`.
`baseline-results.json`, `final-results.json` and `unchanged-formal-inputs.json` record the outcomes.
`baseline/<check>/inputs` and `run` retain the exact verifier inputs and TLC logs.
`diff-inventory/` retains full diffs, whitespace-ignored diffs, commit lists and per-file AST classifications.
The discarded Entra source-only candidate is not a full gate result and does not advance its binding.
`bash -n tla/pdf-ocr/check.sh` and `git diff --check` pass. The package install completed with `sfw npm ci`.
No type check or HeroUI postinstall was needed for these verification metadata and shell-list changes.
The baseline uses each check's unchanged worker count and bounds. Only one checker runs at a time.
No runtime acceptance, browser verification, deployment, merge, or live-data change is claimed.
