# Email-proof writers and the user-removal fence

Topic: [[effect-folio-tla-bindings]]. Author packet; second formal review remains with the coordinator.

## Result

The unchanged product at `9e99d4b0a9782b45d67685d9d90b03a1c260e819` violates ADR 0014 for locally disabled owners.
A real PostgreSQL reproduction changes refresh generation from 0 to 1 and inserts one Graph proof after local disable.
It also publishes an already-started refresh after disable and writes a missing tenant for a disabled owner.
Removal between refresh start and publication leaves zero accounts and zero proofs.
Queue serialization and account deletion protect that removal schedule; they do not refuse a disabled KnownUser.

The coordinator then authorized the product repair in this MR.
`server/auth/emailProofs.ts` now uses the existing `withPersonalDataWrite` helper for every positive proof/account write.
The regression is green. Removing only that helper call makes the same executed regression red.
The final source rebind remains reserved for the coordinator after a second formal review.

## Decisions and evidence

- ADR 0012 retains the tombstone row and deletes the owner's accounts and personal data.
- ADR 0014:25-32 requires queue entry before the enabled-user share fence, in the write transaction.
- ADR 0014:26-28 requires refusal before inserts, updates and increments. The helper throws 401 and writes nothing.
- ADR 0014:38-44 explicitly covers disabled users and requires identification of every personal-data writer.
- ADR 0036:306-410 separates Graph I/O from publication and preserves account revisions and refresh generations.
- ADR 0036:414-456 requires native pinned admission evidence and queued historical backfill.
- `f9cf6c44ba96703e48661dd7409a19a1342bbf63` introduced the email-proof writers and the missing enabled-user fence.
- `git blame` and that commit's message identify tenant-bound local email evidence as their purpose.
- No `decided:`, `premise:` or `verified:` tag exists in the changed writer or its fence helper.
- Fleet topic `effect-folio-tla-bindings` and `159929+1` identify the earlier source/model gap; no runtime reproduction existed there.

The `why` pass used source history, code, the named ADRs, the verify skill and fleet memory.
No agents were launched, as the brief requires. The issue tracker was not consulted; the named ADRs and introducing commit give the requirement.
Error tracking is outside this disposable-database reproduction.
No current claim relies on the earlier bounded-model pass alone.

## Writer analysis

Line numbers refer to the repaired file unless marked “base”.

| Writer | Personal data and call path | Before this repair | Fixed boundary |
| --- | --- | --- | --- |
| `beginEmailRefresh` | `accounts.email_refresh_generation`; sign-in, startup, and scheduled sync | Base `emailProofs.ts:67-77`: queue, account lock, KnownUser/not-deleted; disabled accepted | `emailProofs.ts:91-99` calls `withAccountWrite`; queue, owner lookup, user fence, account lock, reread, increment |
| `publishEmailRefresh` | Canonical email, object, tenant, matched attribute/domain and observation timestamp in `account_email_proofs` | Base `emailProofs.ts:101-116`: revision/generation and identity checks; no enabled-user fence | `emailProofs.ts:129-142` fences before delete/insert; all old checks remain |
| `bindMicrosoftTenant` | Account tenant and conflict-generation increment; HTTP auth callback and sync publication | Base `emailProofs.ts:84-98`: callers supply the queue; account lock, no disabled check | `emailProofs.ts:106-127` ensures queue entry and uses the same owner fence before either update |
| `capturePinnedAdmission` / `insertPinned` | Account/user/email/invitation provenance; Better Auth account create callback | Capture inherits adapter fence and queued admission, so no independent disabled capture reproduced | `emailProofs.ts:158-166` owns the positive insert fence for both callers; rechecks provider, owner, revision and email |
| `backfillPinnedAdmissions` / `insertPinned` | Historical pinned provenance; startup after migration and authorization load | Queued; KnownUser/not-deleted and historical records; no disabled check in the insertion itself | Every insert uses `withAccountWrite`; disabled owners receive no row |
| Migration 074 triggers | Clear incompatible proofs; increment account binding revision and refresh generation on identity changes | Erasure plus ordering invalidation belongs to the originating account/user update transaction | No migration change. Positive proof publication remains fenced; removal's cascade clears it |

`emailResolvedUser` and `microsoftBindings` are reads. Their disabled-recipient semantics remain unchanged (ADR 0036).
`admitted` still checks KnownUser/not-deleted; it does not replace the enabled-user fence.

`withAccountWrite` (`emailProofs.ts:69-89`) reads the owner without a row lock after queue entry.
It then calls the existing fence, takes `FOR UPDATE OF a`, and checks that the locked account still has that owner.
Every callback uses the same active transaction client.
The user-before-account order matches the Better Auth adapter and avoids introducing an account/user lock inversion.
`graphEmailProofs.ts:109` now performs a read-only missing-tenant lookup.
Its former `FOR UPDATE` took the account lock before calling the fenced writer.
The shared helper now owns that lock, after the enabled-user fence.
The helper converts only the fence's 401 into the existing per-account refusal result (`undefined` or no-op).
That lets a batch skip a disabled owner while continuing enabled owners. Other errors propagate.
No retry, sleep, catch-all or separate fencing mechanism was added.

## Database reproduction

Create a disposable service and wait for readiness:

```sh
docker run --detach --name tern2-removal-postgres \
  --publish 127.0.0.1:55487:5432 \
  --env POSTGRES_HOST_AUTH_METHOD=trust --env POSTGRES_DB=removal_proofs postgres:18.6-alpine
docker exec tern2-removal-postgres pg_isready -U postgres -d removal_proofs
DATABASE_URL=postgres://postgres@127.0.0.1:55487/removal_proofs \
  node --import tsx tla/user-removal-fence/reproduce-email-proofs.mjs
```

The script applies the repository's migrations in a fresh schema and drops that schema in `finally`.
It invokes the real sync refresh shell, real writer functions, real kernel transitions and real SQL.
It supplies positive Graph observations as data; no live directory or identity service is contacted.
Disable fixtures have no sessions. The script commits the real kernel and user-store disable steps without deferred session cleanup.
No product function, fixture, assertion or protocol check is replaced by a mock.

| Case | Unchanged base | Fixed code |
| --- | --- | --- |
| Enabled refresh control | One proof | One proof |
| Local disable, then sync refresh | Generation 0 -> 1; one proof | Generation 0 -> 0; zero proofs |
| Start refresh, disable, publish | One proof | Zero proofs |
| Missing tenant on disabled owner | Returns account; stores tenant | No account result; tenant stays null |
| Start refresh, remove, publish | Zero accounts and proofs | Zero accounts and proofs |

The base run exits 1 with `AssertionError: ADR 0014: disabled owner must not receive a refresh-generation write` (`1 !== 0`).
The fixed and restored runs exit 0.
The repeatable mutation command is:

```sh
DATABASE_URL=postgres://postgres@127.0.0.1:55487/removal_proofs \
  node tla/user-removal-fence/check-email-proof-mutant.mjs
```

The command succeeds only when the mutant fails the named assertion and restored code passes.
The initial fixture attempt lacked the bootstrap admin's database row; its removal control failed an audit foreign key.
That fixture failure did not establish a product bug. The corrected fixture reproduces the expected disabled-write assertion.
An intermediate expanded attempt started deferred Better Auth cleanup; the final fixture removes that unrelated cleanup race.
Raw reports distinguish these attempts.

### Executed native mutation

The mutation removes only `withPersonalDataWrite(owner.user_id, ...)` from `withAccountWrite`.
It keeps the authorization queue, account lock, KnownUser checks and all original revision/identity checks.
The same `node --import tsx` regression exits 1 on the disabled-generation assertion.
The exact fixed file is restored in `finally`; its SHA-256 matches the green run.
This checks the TypeScript executed through tsx. It does not claim a production-container build check.

## Model changes

`UserRemovalFence.tla`, `MC.cfg`, `Recovery.cfg` and all 12 existing mutant configurations remain byte-identical.
Their invariants, temporal properties, actor bounds and removal-abort bound remain unchanged.

`EmailProofFence.tla` adds a separate projection for the newly identified personal writers:

- One owner, one account, one writer, one local disable and one removal.
- Refresh has queue entry, enabled-user fence, account lock, generation write and COMMIT.
- Graph runs after that transaction ends, with no queue or row lock held.
- Publication repeats queue/fence/account admission before its proof write and COMMIT.
- Tenant binding and pinned insertion each use one such transaction.
- Local disable retains KnownUser and the account. Removal locks the user, deletes the account and cascades the proof.
- `NoDisabledWrite` checks writes at their commit; a proof committed before disable may remain.
- `NoProofAfterRemoval` checks account-cascade erasure.
- `WriterFinishes`, `RemovalFinishes` and `DisableFinishes` cover every waiting state under weak fairness.

Four instances cover refresh, initially disabled refresh, tenant binding and pinned insertion.
The added mutant removes the enabled-user fence and must fail `NoDisabledWrite`.
Two negated reachability invariants produce witness traces for removal between refresh and publication, and proof before removal.
The first witness has 15 states: refresh enters, fences, locks, increments and commits;
removal starts while Graph is pending; Graph completes; removal enters, locks the user and account, then commits;
publication enters the queue and refuses because the account is gone.
The second witness has 18 states and shows the positive proof commit followed by account-cascade erasure.
The shell runner preserves the existing heap, one worker, isolated Java temporary directories and whole-run lock.
It selects the added module from each new configuration's explicit Module marker.

The projection chooses a valid, current account/revision/generation and successful Graph evidence.
Identity mismatches, failed evidence and stale generations can only remove positive writes from this projection.
The existing email-trust/A71 checks own proof-age and generation decisions; this model does not replace them.
The original model still owns unrelated writers, unqueued progress, removal rollback and assistant terminal behavior.
This is bounded checking, not an unbounded proof or runtime acceptance of every user-removal writer.

## Covered changes since 2845896c

All 67 paths in the old coverage diff are inventoried.
Oxc 0.152.0 parses each TypeScript pair; after positions, raw spelling and comments are removed, 42 have equal ASTs.
Those include removal, the personal-write helper, adapter-independent fences, SQL client ownership and assistant terminal writers.
The 18 unequal TypeScript pairs, five SQL migrations and two package files are classified below.

| Changed paths | Classification for this model |
| --- | --- |
| `assetTransfer/cleanup.ts` | Telemetry wraps the same erasure-only expiry work. |
| `assetTransfer/{complete,operations}.ts` | Tool names in error messages; lock/write order unchanged. |
| `assistant/tools.ts` | Product/tool renames; shared node grants withheld from assistant; no new personal writer. |
| `auth/betterAuth.ts` | Extracted Microsoft provider and explicit linking; existing adapter fences remain. |
| `auth/http.ts` | New tenant binding and post-auth proof refresh; new writers modeled here. |
| `auth/identity.ts`, `auth/routes.ts` | Renamed internal OAuth endpoints; checks and fenced writes unchanged. |
| `auth/personalDataAdapter.ts` | Captures pinned provenance inside fenced account create; final insertion now also owns its fence. |
| `auth/signupPolicy.ts` | Explicit link admission under a user update lock; disabled/system refusal remains. |
| `authorization/admission.ts` | Records newly admitted user for later Graph membership reads; no new personal SQL. |
| `authorization/resources.ts` | Restricted-folder command; team resource state remains outside personal rows. |
| `authorization/routes.ts` | Named sharing, audit presentation, and restricted folder input; successful writes keep the queue. |
| `authorization/store.ts` | Retains token audit labels in accepted authorization metadata; queue and transaction sequence unchanged. |
| `content/pageContent.ts` | Adds artifact reference and version author; version history is retained team content (ADR 0012). |
| `content/pagePath.ts` | Artifact path-derived title; no personal write. |
| `shares.ts` | Rejects artifact share links before existing queued fence. |
| `storage.ts` | Artifact branches, copied-content extraction, stored marker rename, unused lock removal; no personal-write order change. |
| Migration `073` | Audit indexes only. |
| Migration `074` | Personal proof table, account/user cascades, identity-invalidation triggers; reviewed above. |
| Migration `077` | Notification channel/function rename. |
| Migrations `078`, `079` | Artifact storage and retained version ownership; no personal-data write fence change. |
| `package.json`, `package-lock.json` | Telemetry/UI/lint dependencies, direct server helpers, advisory patches and production flags. Better Auth/Kysely/pg/Yjs versions do not change. |

Newly covered transitive files are also read: emailProofs, graphEmailProofs, microsoftSignIn, signupState,
Entra run/apply/runStore, startup, stateLoad, tokenAudit, writeAdmission and writeCredential.
Graph calls remain outside the queue. `assertGeneration` precedes sync publication; nested authorization calls reuse the client.
The state loader retains revision-checked replay under the advisory lock.
Coverage adds these files and ADR 0036. The source marker does not advance in this author packet.

## Verification results

Product source for the parent rebind candidate: `8d2e6bb2a05cc86d297244718bc2bc9163be23e6`.
After the second formal review, and only if covered source stays equivalent, prepare this exact marker edit:

```diff
-Sync commit: `2845896c9fa7934c5462b6d8732aa4556d0b47b5`
+Sync commit: `8d2e6bb2a05cc86d297244718bc2bc9163be23e6`
```

The author leaves that marker unchanged. No final in-sync result is claimed.

| Check | Result |
| --- | --- |
| `sfw npm ci` | Exit 0 |
| Baseline `bash tla/user-removal-fence/check.sh` | Exit 2: two instances pass, 12/12 mutants caught; source drift |
| Base database regression | Exit 1 on the disabled-generation assertion; generation 0 -> 1, proof count 1 |
| Fixed regression | Exit 0; five cases, including enabled and removal controls |
| Native fence-removal runner | Exit 0; mutant regression exits 1 on that assertion, restored regression exits 0 |
| `npm run typecheck` after licensed HeroUI postinstall | Exit 0; all four tsrs projects |
| `npm run lint` | Exit 0; no findings beyond the existing baseline |
| First existing four-file database run | Exit 0; 29/29 pass before the final lookup-lock removal |
| Final existing database selection | Exit 0; 28/28 selected cases pass; A71 excluded |
| `bash -n`, both scripts' `node --check`, `git diff --check` | Exit 0 |

The first four-file run invoked the existing A71 Bend runner locally.
The author did not inspect that runner before launch; this violated the dev-box routing rule.
The final run selects the 28 database cases only. The pure email-trust unit and its frozen Bend model are unchanged.
A71's earlier pass is reported separately, not represented as a final-head dev-box proof run.

Exact final database command:

```sh
DATABASE_URL=postgres://postgres@127.0.0.1:55487/removal_proofs \
REDIS_URL=redis://127.0.0.1:56387 \
node node_modules/vitest/vitest.mjs run \
  --config e2e/sharing/share-node/vitest.config.ts \
  verified-entra.case.ts verified-masking.case.ts \
  verified-password.case.ts verified-proof-life.case.ts \
  --maxWorkers 1 --testNamePattern '^(?!.*A71).*$'
```

The runner reports one unselected test (A71), zero failures and 28 passes.
The six-case proof-lifecycle file passed as the smallest existing-file pilot before the larger run.
No acceptance test, oracle, fixture refusal, invariant or bound is weakened.

The extension's first checker attempt failed its own TLA syntax before checking the new instances.
SANY identified the precedence error; parentheses fixed the model expressions.
A later attempt passed every instance but the live shell failed before mutants after the author edited script comments during execution.
The valid final script passes `bash -n` and is left untouched throughout its complete rerun.
Neither attempt counts as a complete gate pass.

Raw receipts, exact commands and input hashes remain in `<evidence-dir>/`.
`baseline/` retains original logs and 210 original model/configuration hashes, including historical receipt inputs.
`extension-syntax-attempt/` and `live-script-edit-attempt/` retain unsuccessful checker attempts.
`db-before-lookup-lock-removal/` and `db-final/` distinguish the two existing-test runs.
`native-mutant.json` records the fixed and planted source hashes.
The Docker containers `tern2-removal-postgres` and `tern2-removal-redis`, including their anonymous volumes, are removed.
The runner's test schemas and databases are disposable; no live user data is read or changed.
No browser/UI verification, production-container build, deployment or merge is claimed.

The untouched complete rerun exits 2 for the reserved stale source marker only.
All six instances pass, all 13 mutants are caught, and both witnesses are found.
The original model and all original configuration hashes still match the baseline manifest.

| Instance | Distinct states | Result |
| --- | ---: | --- |
| `EmailProofDisabled.cfg` | 81 | Pass |
| `EmailProofPinned.cfg` | 103 | Pass |
| `EmailProofRefresh.cfg` | 260 | Pass |
| `EmailProofTenant.cfg` | 103 | Pass |
| Original `MC.cfg` | 473,676 | Pass |
| Original `Recovery.cfg` | 101 | Pass |

State counts belong to separate projections and are not added.
The new `email-proof-without-fence` mutant fails `NoDisabledWrite` as required.
The other 12 mutants fail their original named properties.
`final-model/` retains raw logs and every input hash from the complete run.
The checker releases `.run.lock` on exit.

## Reviewer questions

- Check the added model against the fixed queue -> user fence -> account lock -> write -> COMMIT steps.
- Check that the separate projection is sufficient for the new writers without claiming A71 generation coverage.
- Check the disabled-owner 401 translation and the owner recheck after account locking.
- Arrange independent cases from `FAILURE-LIST-email-proofs.md` beyond this watched-failing regression.
- After second formal review, the parent owns the final marker update and in-sync rerun.
