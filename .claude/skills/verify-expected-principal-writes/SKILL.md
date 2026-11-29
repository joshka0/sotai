---
name: verify-expected-principal-writes
description: Check captured intent, credential admission, client lifetime and recovery against the selected build.
---

# Verify expected-principal writes

Status: formal repair for `b4a33f9bf35227909138b06f45ac858f08f460e7`; second review and source binding pending.
Contract: ADR 0021; SQL transaction ownership follows ADR 0025 R6.

Run `bash tla/expected-principal-writes/check.sh` from the repository root.
One TLC worker checks 6 instances and 28 mutants, with a 45-second bound per config.
The runner checks the cached TLC 1.7.4 jar digest and installs no package.
Exit 0 requires model passes, caught mutants and matching source binding.
Exit 1 means a model, mutant or tool failure. Exit 2 means pending or stale source binding.
The `model` argument checks design only. No source acceptance follows from a model pass.

## Contract and harm

An accepted actor equals the principal captured for that action.
A cookie change cannot give an old action a replacement user's authority.
ADR 0021:161-164 does not promise cancellation of accepted writes or rejection of every stale operation from the same user.
A send already in flight can pass admission after retirement when its declaration matches the resolved principal.
The owner confirmed this p2 reading on 2026-11-16 (options in MR !149). A write admitted for a user completes after that user's client retires; retirement does not cancel admitted writes.
Domain sends require an active client lifetime. Explicit recovery and credential exchange have separate boundaries.
Providers retain their captured principal on reconnect. An accepted socket retains its actor.

## Bounds and assumptions

Admission resolves one credential per request. Cookie changes after resolution cannot rewrite that request.
CredentialInterleave uses two requests and one transaction each; CredentialSuccessive uses one request and two transactions.
Four credentials include two sessions for one principal, a PAT and OAuth. One credential can become invalid once.
Each new transaction checks the original credential on its explicit write client before allocation.
SQL `withTransaction` never nests (`server/db/pool.ts:201`). Helpers receive the explicit `Db` client.
Only the authorization queue nests (`server/authorization/store.ts:122`); nested queue callbacks add no transaction step.
The model abstracts expiry, scope loss and revocation as monotone validity loss.
Ownership checks use two owners, one page, one cookie change and one pending load. Legacy work remains unowned.
Socket preparation separates the pending watch, admission, seed, activation, revocation, accepted update and flush.
A rejected COMMIT cannot publish; completed contexts cannot supply another transaction's admission.
No fairness, exactly-once result, eventual flush, storage availability or arbitrary SQL classification is proved here.

## Code binding

`binding.ts` reads wire constants and protocol facts from TypeScript ASTs.
It reads provider channel policy, owned-store metadata, namespace and tuple keys, Origin order and credential transaction boundaries.
It writes source-derived values for `render-config.ts`; intentional FALSE mutant switches remain FALSE.
The source hash guard compares every covered file with the sync commit, including uncommitted changes.
AST facts and hashes do not prove control flow. Review the step table before rebinding.

| Shared model step | Production boundary |
|---|---|
| Credential transaction | `server/auth/writeAdmission.ts:7-11` checks before allocation on the supplied client. |
| Queue admission | `server/authorization/store.ts:133-139` locks and reloads before admission. |
| OAuth registration | `lockRegistrationGrant` locks the original grant before allocation and verifies its IDs. |
| Socket preparation | `prepareSocketAdmission` watches before checking and activates outside credential context. |
| Transaction completion | `commitSqlWrite` confirms COMMIT; completed SQL and queue scopes expire. |
| Owned recovery | Record stamps pass through metadata, Yjs names, create and headless flush. |
| Origin | Both socket endpoints call `admitSocketOrigin` before identity resolution. |
| Peer channel | `PrincipalWebsocketProvider` disables BroadcastChannel at construction. |

## Foldkit generations

HTTP.cfg, Sockets.cfg and their React document-lifetime mutants are outside the main gate.
The main gate selects FoldkitGenerations. The React document model remains on the React branch.
FoldkitGenerations uses two users plus anonymous, two operations, two cookie changes and two generations.
The same document can install a new generation after resource release (`fk/session/update.ts:52`, `fk/root/program.tsx:154-163`).
Each operation captures one generation and principal; the provider can reconnect once.
The initial state starts with an installed authenticated generation; startup reads are outside these bounds.

| Model step | Production boundary under `web/src/app/` |
|---|---|
| Capture, Send | `principalFetch.ts:16-24` captures the stamp and declaration before fetch. |
| Admit | `server/auth/expectedPrincipal.ts:17-21` checks the captured declaration against resolved identity. |
| Refuse | `principalFetch.ts:26-31` signals the captured stamp; `fk/session/unauthorized.ts:50-61` ignores retired or replaced stamps. |
| ObserveChanged | `fk/session/update.ts:46-50` retires when an auth read loses or changes the user. |
| Unauthorized, Logout | `fk/session/update.ts:32-35` accepts only the authenticated current generation. |
| LeavePrivate | `fk/session/update.ts:36-38`; `fk/root/program.tsx:189-194` retires before private-route departure. |
| ReadFailed, ReadFailureSettled | `fk/session/update.ts:57-60,84` retires authenticated state, then enters Failed after release. |
| Release, Reenter | `fk/session/update.ts:79-85,52` handles Released before another authenticated install. |
| Guest | `fk/session/update.ts:54-55` creates the guest generation after an anonymous read. |
| Reconnect | `PrincipalWebsocketProvider.ts:15-23,35-40` freezes parameters and checks its captured stamp. |
| RecoverySend | `offline/retirementRecovery.ts:128-144` checks the retained owner, then sends with an explicit declaration. |
| SignOutSend | `fk/session/update.ts:82-83`; `fk/api/session.ts:62-68` sends after release with the retained principal. |

`binding.ts` binds CheckGeneration, RefuseCapturedGeneration, WaitForRelease, AdvanceGeneration, CheckAdmission, CaptureReconnect and KeepSocketActor.
Send, refusal and installation histories record transition outcomes; they do not copy mutant flags.
Each Foldkit invariant has a targeted mutant:

| Invariant | Mutant |
|---|---|
| IntentMatchesActor | skip-foldkit-admission; rebind-foldkit-reconnect |
| NoStaleSend | send-retired-generation |
| NoStaleRefusal | retire-replacement-generation |
| ReleaseBeforeReentry | reenter-before-release |
| NoReopenRetiredGeneration | reopen-retired-generation |
| SocketIdentityStable | retarget-foldkit-socket |

Refresh schedules a read; UserConfirmed refreshes the current user (`fk/session/update.ts:29-43`). Neither directly installs another owner.
Observed changes no state (`fk/session/update.ts:99`). Sequence-mismatched Read and ReadFailed return the existing model (`:45,58`).
ReleaseFailed and RetryRelease change recovery flags while Retiring (`fk/session/update.ts:87-92`); Release abstracts successful completion.
DiscardRelease selects the retiring Logout path (`:93-95`). The model abstracts volatile-failure eligibility and retains the same release and sign-out steps.
Previous-release states precede the first installed generation (`:25-26,61-71`) and are outside the authenticated initial state.
ReloadBlocked changes recovery choices only (`:72-78`), not principal, generation or admission.
The model makes no release liveness claim; a failed release can stutter forever.

Sync commit: `32386683` (rebind 2026-11-17 for the JOS-40 welcome-tour merge, JOS-53: Codex source audit
`tla/expected-principal-writes/review-rebind-32386683.md`, agy second formal review
`tla/expected-principal-writes/review-rebind-32386683-second.md` (APPROVE); dev box TLC at `32386683`: models pass,
28 of 28 mutants caught. Previous sync `38965cba`.)

Agent surface files stay outside this coverage (decided 2026-11-16, after MR !156).
This model checks the authority of writes: an accepted actor equals the captured principal.
A page-agent call writes only through `send({ generation, lifetime, ... })`; the agent host's guard
(`web/src/app/fk/root/agentHost.ts`, covered) refuses a mismatched generation before any action.
The MR !156 leak was a read: `pageAgent.ts` returned the successor's view after `await settled()`.
Cross-session read confidentiality after an await is callback-generation safety, which the
session-teardown model owns (`tla/session-teardown`, CallbackGuard); `pageAgent.ts` binds there.

<!-- coverage:start -->
- `shared/expectedPrincipal.ts`
- `server/auth/expectedPrincipal.ts`
- `server/auth/identity.ts`
- `server/auth/socketPrincipal.ts`
- `server/auth/http.ts`
- `server/collab.ts`
- `server/content/collabUpgrade.ts`
- `server/notifications/socket.ts`
- `server/auth/tokens.ts`
- `server/mcpRoutes.ts`
- `web/src/app/expectedPrincipal.ts`
- `web/src/app/principalFetch.ts`
- `web/src/app/PrincipalWebsocketProvider.ts`
- `web/src/app/api.ts`
- `web/src/app/api-auth.ts`
- `web/src/app/api-transport.ts`
- `web/src/app/auth/authClient.ts`
- `web/src/app/notifications/socket.ts`
- `web/src/app/offline/createPage.ts`
- `web/src/app/offline/syncEngine.ts`
- `web/src/app/offline/flushDirtyDoc.ts`
- `web/src/app/offline/localPages.ts`
- `web/src/app/offline/ydocPersistence.ts`
- `web/src/app/auth/AuthProvider.tsx`
- `web/src/app/collabIdentity.ts`
- `web/src/editor/collab.ts`
- `web/src/diagrams/boardCollab.ts`
- `web/src/editor/attachments.ts`
- `web/src/markdown/FormEmbed.tsx`
- `web/src/diagrams/BoardCanvas.tsx`
- `server/index.ts`
- `server/authorization/routes.ts`
- `web/src/app/offline/db.ts`
- `web/src/app/offline/dirtyDocs.ts`
- `web/src/app/offline/ownership.ts`
- `web/src/app/offline/retainedWork.ts`
- `web/src/app/api-pageCreation.ts`
- `web/src/app/collabOffline.ts`
- `server/auth/config.ts`
- `server/auth/writeCredential.ts`
- `server/auth/writeAdmission.ts`
- `server/db/transactionContext.ts`
- `server/db/pool.ts`
- `server/authorization/store.ts`
- `server/authorization/admission.ts`
- `server/auth/socketAdmission.ts`
- `server/auth/liveConnections.ts`
- `server/db/afterWriteCommit.ts`
- `server/content/roomWriteMode.ts`
- `server/content/roomSaveOwner.ts`
- `server/content/pageContent.ts`
- `server/content/liveSnapshot.ts`
- `server/content/boardPersist.ts`
- `server/content/tablePersist.ts`
- `server/auth/betterAuth.ts`
- `server/auth/microsoftSignIn.ts`
- `server/auth/oauthRegistration.ts`
- `server/db/personalTransaction.ts`
- `web/src/app/fk/session/acceptance.story.test.ts`
- `web/src/app/fk/session/command.ts`
- `web/src/app/fk/session/logout.ts`
- `web/src/app/fk/session/message.ts`
- `web/src/app/fk/session/model.ts`
- `web/src/app/fk/session/network.acceptance.test.ts`
- `web/src/app/fk/session/privateSubscriptions.ts`
- `web/src/app/fk/session/releaseError.ts`
- `web/src/app/fk/session/resources.ts`
- `web/src/app/fk/session/subscriptions.ts`
- `web/src/app/fk/session/unauthorized.ts`
- `web/src/app/fk/session/update.ts`
- `web/src/app/fk/root/program.tsx`
- `web/src/app/fk/root/agentHost.ts`
- `web/src/app/fk/root/agentHostState.ts`
- `web/src/app/fk/api/session.ts`
- `web/src/app/offline/retirementRecovery.ts`
<!-- coverage:end -->

## When source changes

Read changed covered functions and map awaits, admission, side effects and retirement to these steps.
Keep product failures RED. Confirm each mutant fails its named property; syntax errors and timeouts never count.
Run independent runtime checks and a second formal review before source rebinding.
The parent updates sync markers and hashes after that review; this repair does not advance them.
