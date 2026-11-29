# Expected-principal source audit at `9c964432`

Status: prepared source rebind; parent action waits for second formal review and the open p2 decision.
Author role: Codex; no subagents. This report does not advance a sync marker or source hash.
Product and unchanged baseline: `9c964432528c6d4c8f29e6c135337d405d5c7f1b` (`gitlab/main` when this worktree was created).
Previous sync: `2845896c9fa7934c5462b6d8732aa4556d0b47b5`.

## Governing records

- ADR 0021 defines captured-principal equality, original-credential transaction admission, durable owner stamps, Origin and Foldkit generation lifetimes.
- ADR 0025 R6 requires explicit transaction clients, confirmed COMMIT and outer-owner publication.
- ADR 0020 distinguishes refusal from a lost write response and permits automatic retry for GET only.
- The verify skill selects six instances and 28 mutants. Its “When source changes” section reserves rebinding to the parent after independent runtime checks and second formal review.
- `tla/rebind-4ba459df-review.md` requires this audit. Its prior 67-file count remains 67 at this product head.
- No changed `decided:` tag changes the principal contract. The transaction comments name ADR 0025 R6; the reviewed sign-in helper names ADR 0043.

## Inventory and classification

The skill covers 71 paths. Exactly 67 differ from the old sync.
The remaining four paths match byte-for-byte: `server/db/afterWriteCommit.ts`, `server/content/roomWriteMode.ts`, `web/src/app/notifications/socket.ts`, `web/src/app/fk/session/resources.ts`.

Oxc compares each complete TypeScript program after removing positions, raw spellings and comments. Parse errors fail the comparison.
The 32 equal programs need no semantic reclassification. All 34 other production diffs and the one other test diff were read in full, together with their commit subjects.
The review includes moved flush/provider code and the new sign-in transaction callers.

Classes: 12 already covered, 23 no modeled effect, 32 same AST. No new model behavior or product bug is established by this audit.
“Already covered” means refinement under the selected safety properties. It does not prove every behavior of that file.

| File | Change | Model step | Class | Reason |
| --- | --- | --- | --- | --- |
| `server/auth/betterAuth.ts` | Moves Microsoft provider; adds explicit linking and signup observations; renames cookie/plugin methods | Resolve, credential admission, Revoke | already covered | Moves Microsoft provider; adds explicit linking and signup observations; renames cookie/plugin methods. Adapter still uses the transaction client. Cookie write comparison precedes handler; no implicit linking. |
| `server/auth/config.ts` | Example host and comments change; publicOrigin still resolves the same configured origin | SocketOrigin wire | no modeled effect | Example host and comments change; publicOrigin still resolves the same configured origin. |
| `server/auth/expectedPrincipal.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/auth/http.ts` | Tenant binding joins authTransaction; proof and group reads follow COMMIT | Resolve → Admit → Allocate → Commit; NextTransaction | already covered | Tenant binding joins authTransaction; proof and group reads follow COMMIT. Each later write enters a fresh authorization transaction. Original request context remains bound; credential exchanges keep existing authority. |
| `server/auth/identity.ts` | OAuth verifier method renamed at resolution and recheck | Resolve, registration Admit | no modeled effect | OAuth verifier method renamed at resolution and recheck. Expected-principal comparison, grant lock before fresh allocation, original credential binding and scopes are unchanged. |
| `server/auth/liveConnections.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/auth/oauthRegistration.ts` | Only verifier method spelling changes | registration Admit before Allocate | no modeled effect | Only verifier method spelling changes. Client, consent and access-token FOR SHARE locks and identity equality stay in the same order. |
| `server/auth/socketAdmission.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/auth/socketPrincipal.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/auth/tokens.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/auth/writeAdmission.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/auth/writeCredential.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/authorization/admission.ts` | Records createdUser in request signup state after FirstSignIn | Allocate inside admitted queue transaction | no modeled effect | Records createdUser in request signup state after FirstSignIn. No new credential resolution or domain transaction boundary. |
| `server/authorization/routes.ts` | Adds sharing and restricted-folder inputs; read metadata changes | Resolve → Queue → Admit → Allocate | already covered | Adds sharing and restricted-folder inputs; read metadata changes. New write routes remain under requireIdentity and authorization transactions. Reachability awaits occur inside admitted queue work. |
| `server/authorization/store.ts` | Token audit metadata adds awaited client writes after admission | Begin → Admit → Allocate → Commit | already covered | Token audit metadata adds awaited client writes after admission. Notification channel renamed. Queue/revision reload, scope expiry, confirmed COMMIT and publication order are unchanged. |
| `server/collab.ts` | Table edit and restore now always stage on a copy through writeTableInTransaction | Allocate → Commit; SocketPreparation.Activate | already covered | Table edit and restore now always stage on a copy through writeTableInTransaction. No live patch precedes admission/COMMIT. Seeded predicate passed to upgrade; remaining changes rename markers. |
| `server/content/boardPersist.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/content/collabUpgrade.ts` | Dispatcher adds permission refusal and checkpoint frames | Origin → Resolve → Check → Seed → Activate; AcceptUpdate | already covered | Dispatcher adds permission refusal and checkpoint frames. Additional seeded-room refusal reduces activation paths. Principal resolution, pending watcher, seed await, live watcher and outside-context activation retain their order and actor. |
| `server/content/liveSnapshot.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/content/pageContent.ts` | Adds version author and artifact columns/presentation | Allocate and post-COMMIT publication | no modeled effect | Adds version author and artifact columns/presentation. All SQL still uses supplied Db; writePageContent transaction, afterCommit and publication boundaries are unchanged. |
| `server/content/roomSaveOwner.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/content/tablePersist.ts` | Generalizes copied-document change from patch list to callback for restore | Allocate → Commit; RollbackNeverPublishes | already covered | Generalizes copied-document change from patch list to callback for restore. Same content writer/client, schema refusal and post-COMMIT snapshot publication. |
| `server/db/personalTransaction.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/db/pool.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/db/transactionContext.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `server/index.ts` | Adds services, startup migration and routes | request context → Resolve → Admit | already covered | Adds services, startup migration and routes. Request-context registration remains before route installation. Protected artifact/activity/integration routes remain under requireIdentity. Startup work is outside request-intent modeling. |
| `server/mcpRoutes.ts` | MCP builder renamed; transfer credential capture and runAsSaver/request credential handling unchanged | Resolve → request-owned domain send | no modeled effect | MCP builder renamed; transfer credential capture and runAsSaver/request credential handling unchanged. |
| `server/notifications/socket.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `shared/expectedPrincipal.ts` | Header changes to x-sotai-expected-principal; binding | HeaderName source wire | no modeled effect | Header changes to x-sotai-expected-principal; binding.ts derives it from the current AST. Declaration parsing, equality, query, code and close number stay unchanged. |
| `web/src/app/PrincipalWebsocketProvider.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/api-auth.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/api-pageCreation.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/api-transport.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/api.ts` | Adds GET my-access and renamed comments; all writes keep the existing request transport | Capture/Send unchanged | no modeled effect | Adds GET my-access and renamed comments; all writes keep the existing request transport. |
| `web/src/app/auth/AuthProvider.tsx` | Membership type widens to SpaceAccessRole | Foldkit boundary unchanged | no modeled effect | Membership type widens to SpaceAccessRole. No change to capture, sign-out, retirement or requests. |
| `web/src/app/auth/authClient.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/collabIdentity.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/collabOffline.ts` | Closing-copy actor serializes delete/rewrite/clean using captured ownerId | OwnedRecovery.Acknowledge; Foldkit Release | already covered | Closing-copy actor serializes delete/rewrite/clean using captured ownerId. Refusal marks the same owner dirty. Closure join delays release; no principal or provider replacement. Detailed copy durability is outside this model. |
| `web/src/app/expectedPrincipal.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/fk/api/session.ts` | Membership decoder widens and service key renames | Read, SignOutSend | no modeled effect | Membership decoder widens and service key renames. Sign-out still uses retained principal after release; read still awaits previous root release. |
| `web/src/app/fk/root/program.tsx` | Adds opt-in agent input and undo wiring | Capture/Send, Retire, Release, Reenter | already covered | Adds opt-in agent input and undo wiring. Screen calls carry generation/lifetime, checked in agentHost; effects use existing API transport. record/install, navigation retirement and disposal release barriers remain unchanged. No relay teardown liveness claim. |
| `web/src/app/fk/session/acceptance.story.test.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/fk/session/command.ts` | Service identifiers rename only; command effects and awaits unchanged | Release, SignOutSend | no modeled effect | Service identifiers rename only; command effects and awaits unchanged. |
| `web/src/app/fk/session/logout.ts` | Service identifier renames only; generation check and retire-before-request unchanged | Logout | no modeled effect | Service identifier renames only; generation check and retire-before-request unchanged. |
| `web/src/app/fk/session/message.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/fk/session/model.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/fk/session/network.acceptance.test.ts` | Moves Effect/unauthorizedStream import to setup time; reformats fixtures | Refuse/Unauthorized acceptance | no modeled effect | Moves Effect/unauthorizedStream import to setup time; reformats fixtures. Assertion contract unchanged; this is test code. |
| `web/src/app/fk/session/privateSubscriptions.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/fk/session/releaseError.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/fk/session/subscriptions.ts` | Window event type follows renamed runtime event | Unauthorized | no modeled effect | Window event type follows renamed runtime event. Stamp schema and filter unchanged. |
| `web/src/app/fk/session/unauthorized.ts` | Event string renamed; captured instance/generation equality and synchronous withdrawal unchanged | RefuseCapturedGeneration | no modeled effect | Event string renamed; captured instance/generation equality and synchronous withdrawal unchanged. |
| `web/src/app/fk/session/update.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/offline/createPage.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/offline/db.ts` | Blocked/open-deadline handling selects existing memory storage | OwnedRecovery.StorageContract | no modeled effect | Blocked/open-deadline handling selects existing memory storage. DB version, owned stores, tuple ownership and legacy preservation stay unchanged. Availability is outside this model. |
| `web/src/app/offline/dirtyDocs.ts` | Adds refused metadata; marks and persists the existing owner/page record | OwnedRecovery captured owner writes | no modeled effect | Adds refused metadata; marks and persists the existing owner/page record. assertDocumentOwner and owner-key path unchanged. |
| `web/src/app/offline/localPages.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/offline/ownership.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/offline/retainedWork.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/app/offline/retirementRecovery.ts` | Maps refused recovery to retained dirty record and error | RecoverySend; Release remains pending on failure | already covered | Maps refused recovery to retained dirty record and error. Same retained principal, explicit declaration and ownership guards; no release success follows refusal. |
| `web/src/app/offline/syncEngine.ts` | Moves normal flush to flushDirtyDoc; caller passes DirtyDoc | OwnedRecovery BeginLoad/Send/Acknowledge; RecoverySend | already covered | Moves normal flush to flushDirtyDoc; caller passes DirtyDoc. Helper validates record owner before load, checks abort after load and uses principal provider. Retiring flush still disables BroadcastChannel and declares explicit owner. Refusal cannot count as confirmation. |
| `web/src/app/offline/ydocPersistence.ts` | Adds storage-unavailable reporting | OwnedRecovery namespaces and captured cleanup | no modeled effect | Adds storage-unavailable reporting. Owner-derived database names, loads, copies and cleanup identities unchanged. |
| `web/src/app/principalFetch.ts` | Formatting or comments | Existing step unchanged | same AST | Oxc programs match after removal of positions, raw spellings and comments. No executable change. |
| `web/src/diagrams/BoardCanvas.tsx` | Library adapter symbol rename; remaining changes are comments and formatting | Capture/provider unchanged | no modeled effect | Library adapter symbol rename; remaining changes are comments and formatting. No principal transition. |
| `web/src/diagrams/boardCollab.ts` | Anonymous display-identity localStorage key renames | Capture/provider unchanged | no modeled effect | Anonymous display-identity localStorage key renames. Signed-in provider, stamp and declaration unchanged. |
| `web/src/editor/attachments.ts` | CSS class names rename; upload work and captured stamp guards unchanged | Capture/Send unchanged | no modeled effect | CSS class names rename; upload work and captured stamp guards unchanged. |
| `web/src/editor/collab.ts` | Adds refused status projection and display-identity key rename | accepted socket actor unchanged | no modeled effect | Adds refused status projection and display-identity key rename. No new send, reconnect, identity or retirement path. |
| `web/src/markdown/FormEmbed.tsx` | CSS class rename; form request transport unchanged | Capture/Send unchanged | no modeled effect | CSS class rename; form request transport unchanged. |

## Await, admission, side-effect and retirement map

| Step | Current source | Ordering and abstraction |
| --- | --- | --- |
| Capture and Send | `web/src/app/principalFetch.ts:14-31` | Captures stamp and declaration before fetch. 409 body read retains the original stamp; 401 signals that stamp. |
| Resolve and Admit | `server/auth/identity.ts:213-221`; `server/auth/expectedPrincipal.ts:17-21` | Resolves one credential; equality precedes attach, bind and handler writes. |
| Registration | `server/auth/identity.ts:135-149`; `server/auth/oauthRegistration.ts:6-24` | Queue entry, original grant locks/recheck, then fresh agent allocation. No replacement grant. |
| Begin and credential Admit | `server/authorization/store.ts:133-151`; `server/auth/writeAdmission.ts:6-15` | Awaits queue lock and state reload; checks original credential on transaction client before callback. |
| SQL Allocate and Commit | `server/db/pool.ts:116-119,220-241`; `server/db/transactionContext.ts` | Refuses implicit nesting; checks credential before callback; confirms COMMIT and expires scope before release. |
| Table Allocate and publication | `server/content/tablePersist.ts:226-291`; `server/content/pageContent.ts:157-217` | Awaits admitted write on caller client; transforms detached Y.Doc; publication occurs only after confirmed COMMIT. |
| Socket Origin and principal | `server/content/collabUpgrade.ts:180-207`; `server/notifications/socket.ts:174-191` | Origin refusal precedes identity lookup; principal check precedes preparation and app frames. |
| Watch, Check and Seed | `server/auth/socketAdmission.ts:15-26`; `server/content/collabUpgrade.ts:208-236` | Pending watcher spans admission, resource awaits and seed; cancellation prevents activation. |
| Activate and accepted actor | `server/auth/socketAdmission.ts:29`; `server/content/collabUpgrade.ts:237-258` | Outside credential context; binds captured identity; extra room refusal creates no alternate actor. Accepted persistence stays independent. |
| Owned BeginLoad and Send | `web/src/app/offline/flushDirtyDoc.ts:63-84` | Validates record owner before local load, checks abort after load, then creates the captured-principal provider. No await separates that capture and setup. |
| Owned Acknowledge | `web/src/app/offline/flushDirtyDoc.ts:86-98`; `web/src/app/collabOffline.ts:187-231` | Clear/rewrite/dirty cleanup callbacks retain ownerId. Closure promises join before release. The copy actor's durability protocol is outside the principal properties. |
| RecoverySend | `web/src/app/offline/retirementRecovery.ts:122-180`; `web/src/app/offline/syncEngine.ts:233-263` | Rechecks retained owner, uses explicit HTTP/socket declaration, no BroadcastChannel. Read-only refusal retains records and prevents a false release success. |
| Refuse and Retire | `web/src/app/fk/session/unauthorized.ts:50-63`; `web/src/app/fk/session/update.ts:32-60` | Synchronous stamp equality closes current authority; stale refusal cannot retire the replacement generation. |
| Release and Reenter | `web/src/app/fk/session/update.ts:47-57,93-105`; `web/src/app/fk/root/program.tsx:171-183` | Retiring read results cannot install. Released command precedes new read/install. Failed release may stutter forever, as documented. |
| SignOutSend | `web/src/app/fk/session/update.ts:93-99`; `web/src/app/fk/api/session.ts:59-69` | Release precedes sign-out; explicit retained user declaration. No new application admission. |
| New agent producer | `web/src/app/fk/root/program.tsx:273-295`; `web/src/app/fk/root/agentHost.ts:343-351` | Tool call captures screen generation/lifetime; root checks both before applying; ordinary HTTP effects still pass through principalFetch. |

The table describes safety boundaries. It does not add fairness, release liveness, copy durability, general SQL classification, relay security or permission correctness to this model.

## Formal result

Command: `bash tla/expected-principal-writes/check.sh`.
Exit: **2**, only for the unchanged stale source guard.
All six positive instances pass: CredentialInterleave, CredentialSuccessive, FoldkitGenerations, OwnedRecovery, SocketOrigin and SocketPreparation.
All 28 mutants exit **12** with their exact named invariant failure. The receipt records each expected property, actual property and exit.
Both expected-comment formats occur: a bare invariant name and the complete “Invariant … is violated” sentence. The evidence parser normalizes these forms before comparison.
No parse failure, timeout or tool error counts as a caught mutant. Full counterexample traces remain with the logs.
No model, config, mutant, bound, invariant, witness, binding or renderer changed.
No new formal behavior needs a freeze in this author change.

## Independent runtime results

The tests were authored before this run. This author writes no product code or gating tests.
The server tests use the existing immutable-source loader pinned to the product SHA above.
Every server file runs against its own disposable PostgreSQL 17 container. All nine cleanup traps remove the container and its anonymous volume.
A final `docker ps -a --filter name=expected-principal-tests-pg --format '{{.Names}}'` prints no rows.

The shared pilot runs first. The route pilot runs before the remaining server files. The Foldkit network pilot runs before the remaining client checks.
Only one test run and one TLC job run at a time; the formal check and one runtime pilot can overlap.

| Runtime invocation | Pass | Fail | Skip | Exit |
| --- | ---: | ---: | ---: | ---: |
| `pilot-routes` | 46 | 0 | 0 | 0 |
| `main-sockets` | 11 | 0 | 0 | 0 |
| `main-fence` | 2 | 0 | 0 | 0 |
| `main-origin` | 15 | 0 | 0 | 0 |
| `main-credentials` | 35 | 0 | 0 | 0 |
| `main-rooms` | 8 | 0 | 0 | 0 |
| `main-completion` | 5 | 0 | 0 | 0 |
| `main-socketPreparation` | 9 | 0 | 0 | 0 |
| `main-oauthRegistration` | 5 | 0 | 0 | 0 |
| `pilot-shared` | 9 | 0 | 0 | 0 |
| `foldkit-pilot` | 8 | 0 | 0 | 0 |
| `foldkit-runtime` | 101 | 0 | 0 | 0 |

Total: **254 passing tests in 22 files**, zero failures and zero skips.
The 136 server cases include the original credential revocation race, same-user replacement, explicit-client nested helpers, rejected COMMIT, expired scopes, socket preparation and OAuth registration.
The 118 client/shared cases include generation refusal, release/reentry, retention recovery and resource closure.
The JSON receipt lists every selected file, not only the invocation label.

Exact server command, with `label` and `file` from the receipt:

```sh
EXPECTED_PRINCIPAL_PRODUCT_REF=9c964432528c6d4c8f29e6c135337d405d5c7f1b \
EXPECTED_PRINCIPAL_RUN_LABEL=<label> EXPECTED_PRINCIPAL_RUN_TIMEOUT=180 \
bash e2e/expected-principal/run-local.sh \
  --config e2e/expected-principal/acceptance.vitest.config.ts <file>
```

Exact shared command:

```sh
EXPECTED_PRINCIPAL_PRODUCT_REF=9c964432528c6d4c8f29e6c135337d405d5c7f1b \
./node_modules/.bin/vitest run --config e2e/expected-principal/acceptance.vitest.config.ts \
  shared/expectedPrincipal.acceptance.test.ts --maxWorkers=1 --no-file-parallelism \
  --reporter=json --outputFile=<evidence-dir>/9c964432/pilot-shared.json
```

The client commands use the unchanged source worktree at the same product SHA:

```sh
./node_modules/.bin/vitest run web/src/app/fk/session/network.acceptance.test.ts \
  --maxWorkers=1 --no-file-parallelism --reporter=json \
  --outputFile=<evidence-dir>/9c964432/foldkit-pilot.json
./node_modules/.bin/vitest run \
  web/src/app/fk/session/acceptance.story.test.ts \
  web/src/app/fk/session/resources.acceptance.test.tsx \
  web/src/app/fk/session/cache.acceptance.test.tsx \
  web/src/app/fk/root/relogin.runtime.test.ts \
  web/src/app/fk/root/withdrawal.runtime.test.ts \
  web/src/app/fk/root/recovery.acceptance.test.tsx \
  web/src/app/fk/root/shell-retirement.acceptance.runtime.test.tsx \
  web/src/app/offline/retirement.acceptance.test.ts \
  web/src/app/offline/actions.retirement.acceptance.test.ts \
  web/src/app/offline/syncEngine.retirement.acceptance.test.ts \
  web/src/app/offline/persistence.retirement.acceptance.test.ts \
  --maxWorkers=1 --no-file-parallelism --reporter=json \
  --outputFile=<evidence-dir>/9c964432/foldkit-runtime.json
```

`sfw npm ci` exits 0. The licensed HeroUI postinstall through `gondr run -- node node_modules/@heroui-pro/react/dist/postinstall/index.js` exits 0.
No library was added. No typecheck, build, deployment or browser execution result is claimed for this report-only change.

## Runtime and audit limits kept visible

- `run-acceptance.sh` names nine removed React client suites. Its server loop still applies. This run invokes all extant `*expectedPrincipal.acceptance*.test.*` files and the listed Foldkit replacements directly; it does not change that script or treat absent files as passes.
- The verify skill names no browser e2e suite. The adjacent README registers 13 historical browser cases and reserves full stack execution for a Docker slot. This lane lists those cases only: `./node_modules/.bin/playwright test --config e2e/expected-principal/playwright.config.ts --list`, exit 0, 13 registered, **zero executed**. React document/Reload cases are not claimed as Foldkit acceptance.
- Native runtime mutation scripts are not run; the 28/28 count above is TLA mutants only.
- The extra direct transport audit remains **RED** on unchanged main: `./node_modules/.bin/tsx e2e/expected-principal/audit-fetch.ts 9c964432528c6d4c8f29e6c135337d405d5c7f1b`, exit 1. It finds nine write/dynamic calls, zero fetch bypasses, ten socket constructions and one raw-socket candidate at `web/src/app/fk/agentSurface/relayClient.ts:22`.
- The same audit on old sync `2845896c9fa7934c5462b6d8732aa4556d0b47b5` exits 0: nine write/dynamic calls, zero fetch bypasses, nine socket constructions and zero socket bypasses. The current audit is not represented as a passing gate.
- Source diagnosis: `program.tsx:296` calls the relay only in DEV; `relayProtocol.ts:81-87` accepts token-bearing loopback WebSocket addresses only. The candidate is the separate agent relay, not a collab/events connection. Calls return through generation/lifetime admission and normal principal transport. This is a transport-audit scope mismatch, not a demonstrated principal bypass. The gate stays unchanged for the parent to route to its owner.
- No runtime product failure needs a historical product reproduction. All product modules remain byte-identical to the unchanged main baseline throughout this run.

## Prepared parent edits, not applied

The exact prepared marker edit is:

```diff
-Sync commit: `2845896c9fa7934c5462b6d8732aa4556d0b47b5`
+Sync commit: `9c964432528c6d4c8f29e6c135337d405d5c7f1b`
```

Two extracted files must join coverage when the parent rebinds:

```diff
 - `server/auth/betterAuth.ts`
+- `server/auth/microsoftSignIn.ts`
```

```diff
 - `web/src/app/offline/syncEngine.ts`
+- `web/src/app/offline/flushDirtyDoc.ts`
```

`microsoftSignIn.ts` now owns the moved provider and link guard. It still resolves the checked Microsoft claims within the guarded auth handler.
`flushDirtyDoc.ts` now owns the previously covered headless owner load/provider creation and captured-owner cleanup.
No additional TLA transition follows from either extraction.
Other inspected callers remain outside the hash inventory; the review does not imply whole-program transitive coverage.

The sibling `review-rebind-9c964432.json` indexes the source, runtime and formal receipts.
`review-rebind-9c964432-sources-server.json` and `review-rebind-9c964432-sources-client.json` contain all 73 exact target source hashes, each old covered hash, and each prepared sync hash.
Every target hash equals the source bytes at the pinned main SHA. The two new coverage paths have no old binding hash.
There is **no tracked hash file to hand-edit** for this checker: `binding.ts` generates `.run/source-binding.json` from the marker and current source.
After second review and the parent's marker/coverage edit, a complete check must regenerate that proof with `sourceSha256 == syncSha256` for all 73 paths and exit 0.
The author has not run or claimed that final source-bound check.
If the parent selects a later main SHA, this prepared hash manifest does not bind the additional changes.

## Reviewer questions and parked decisions

- The parent still owns the existing p2 interpretation: an already-sent matching request can pass admission after client retirement. This audit introduces no new dependence on that reading, but the unchanged model pass remains conditional on it. The author does not confirm or replace it.
- A reviewer from another model family must check this mapping, the two coverage additions and the generated wire values before the parent changes any marker or hash. No reviewer was launched by this lane.
- The transport audit's loopback relay classification needs its owner's resolution. Keep exit 1 visible; do not add a path exception merely to make this run pass.
- Missing React client entries and the 13 unexecuted historical browser cases stay explicit. The parent can route a selected-build acceptance update separately.
- No model behavior changed. There is no new model freeze to approve in this MR. Existing p2 and review requirements remain parked.

## Evidence and scope

Retained evidence: `<evidence-dir>/9c964432/`.
It holds the full diff, commit subjects, AST inventory/comparator, formal inputs/logs/exits, exact mutant counterexamples, runtime JSON/logs and cleanup outputs.
The adjacent JSON receipt makes counts and planned hashes reviewable without reading local logs.
`git diff --check` exits 0. Protected input hashes match before and after the audit.
Only this review and its receipt are committed. No product, model, checker, marker, renderer or live data changed.
