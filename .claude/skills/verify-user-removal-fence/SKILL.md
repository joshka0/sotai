---
name: verify-user-removal-fence
description: Check the user removal write fence with TLA+, its mutants, and its source sync guard.
---

# Verify user removal fence

## Email-proof writers

`tla/user-removal-fence/review-email-proofs.md` records the disabled-owner
regression and the ADR 0014 repair. `emailProofs.ts:withAccountWrite` enters
the authorization queue, resolves the account owner, takes the existing
`withPersonalDataWrite` enabled-user fence, then locks and rereads the
account. A changed owner refuses the callback. Only the fence's 401 becomes
a skipped account; other errors propagate. Refresh generation, Graph proof,
tenant binding and pinned admission/backfill all use this order.

`EmailProofFence.tla` adds separate refresh, tenant and pinned projections.
Refresh releases its first transaction before Graph and fences again at
publication. A local disable keeps the account and KnownUser; removal
deletes the account and cascades the proof. The original two instances,
bounds, invariants and 12 mutants remain unchanged. Four additional
instances check disabled-owner refusal and progress. One fence-removal
mutant must fail `NoDisabledWrite`; two witnesses show removal between
refresh and publication, and proof publication before removal erases it.

Run the database regression against a disposable PostgreSQL only:

```sh
DATABASE_URL=postgres://postgres@127.0.0.1:55487/removal_proofs \
  node --import tsx tla/user-removal-fence/reproduce-email-proofs.mjs
```

The final source marker remains reserved for the parent after the second
formal review. Exit 2 for that stale marker remains expected in this MR.

## Frozen-head credential admission repair

Reviewed product: `b4a33f9bf35227909138b06f45ac858f08f460e7`.
`tla/user-removal-fence/source-review-credential-admission.md` maps this head's explicit client and post-queue refusal.
RemovalRefuse ends removal after queue entry and before its target-row lock.
RemovalCompletes permits refusal or completion with run cancellation. Refused removal changes no personal data.
The gate has two instances and 12 mutants. Existing writer fences and terminal-run properties remain.
Source binding remains pending or stale; the parent owns rebinding after second review.

## Page index consistency source review

Reviewed source and sync: `4d850ccb6473c76f1b145aa7c5aa8167bd666a2a`
(branch `index-consistency`, ADR 0025 phase 2).
`tla/user-removal-fence/source-review-index-consistency.md` reviews the 13
covered files that change from `21c2431`. `withPersonalDataWrite` joins an
open transaction or opens its own, with the fence statement first in both.
`withTransaction` no longer nests. The authorization transaction adds the
`space_index_gen` bump before COMMIT and the page index after it. No
personal-data writer, queue classification or lock order changes. No model,
property, mutant or bound changes. Baseline at `4d850cc`: both instances
pass, all 12 mutants are caught, exit 2 for drift only. Receipts:
`tla/user-removal-fence/receipts/index-consistency-rebind/`.

## Release merge source review

Reviewed source: `0386796cbe8addbe667996fd99f0d087bbbc29c9`.
`tla/release-0386796-source-review.md` maps the merged queue, transfer
writers, moved helpers, and comment notifications to the existing fence.
The unchanged baseline passes both instances and catches all 12 mutants,
then exits 2 for covered source drift. No model, property, mutant or bound
changes. The release receipts record the complete synchronized rerun.

## Content ingest fix round 3

Reviewed source and sync: `628c348472424762efff4fe4ed85726a57d22285`.
`source-review-628c348.md` checks metadata path allocation and the text-page
writer moved from `storage.ts`. Coverage follows `content/newTextPages.ts`
and `content/pagePath.ts`. Their SQL keeps the active transaction client.
No personal writer, lock order or terminal update changes. Every model,
configuration, mutant and bound is unchanged. The complete baseline passes
both instances and catches all 12 mutants, then exits 2 for covered drift.
Sync advances after that complete pass and source review. The full
synchronized rerun exits 0, in sync with `628c348`: both instances pass
and all 12 mutants are caught. Receipts: `receipts/628c348-rebind-3/`.
Import deadlines and cancellation progress remain outside this fence model.

## Content ingest fix round 2

Reviewed source and sync: `6a1d61a189e0a6d78502035b129530ef319a7201`.
`source-review-cf0b5c0.md` checks the split store and metadata calls.
The transfer still takes the queue, enabled-user share lock and session lock
before metadata SQL. All SQL keeps the same authorization client.
Coverage adds the shared metadata helper in `server/assetPublish.ts`.
The unchanged baseline passes two instances and catches all 12 mutants,
then exits 2 for source drift. The first rerun exits 0 at `cf0b5c0`.
The final locked rerun exits 0 and reports in sync with `6a1d61a`: both
instances pass and all 12 mutants are caught. Its lock is released and its
scratch is removed after saving the raw logs and exact inputs.
No model, configuration, property, mutant or bound changes.
Receipts: `tla/user-removal-fence/receipts/cf0b5c0-rebind-2/`.


Run from the repository root:

```sh
bash tla/user-removal-fence/check.sh
```

The script checks every instance and mutant. It then compares the covered
source with the sync commit. It uses TLC 1.7.4, verifies the jar digest, and
runs one worker. Logs go to `tla/user-removal-fence/.run/`.
`.run.lock` rejects a second checker before any input copy.

Exit 0 means all instances pass, all mutants are caught, and the source is
in sync. Exit 1 means a model or tool failure. Exit 2 means stale source.
When the sync commit is `pending`, the guard looks in `server/` and `db/`
for `server/authorization/removeUser.ts` or a `disabled = false FOR SHARE`
query. If either exists, the model must be bound to it.

## Merge with main at `21c2431`

`tla/user-removal-fence/source-review-tasks.md`, section "Merge with main at `21c2431`",
reviews the drift from `0386796` to `21c2431`: the tasks branch and the merge
resolutions (migration `062_task_assigned_notifications.sql`, main's
tree-aware `indexPageMeta`, imports, `runAsSaver` in `mcpRoutes.ts`). No
model, property, bound or mutant changes. Baseline at `21c2431`: every
instance passes and every mutant is caught; exit 2 for drift only.
Receipts: `tla/user-removal-fence/receipts/tasks-rebind/`.

## Task assignment notifications

Review: `tla/user-removal-fence/source-review-tasks.md` (ADR 0018).
`insertTaskNotifications` is a new writer. `recordAssignments` calls it in
the page save transaction (`writePageContent`), unqueued for HTTP, collab,
properties and MCP saves, and queued for structural writes. `createPage`
calls it inside the authorization queue. Each path fences each recipient in
sorted id order and never enters the queue while it holds a share lock. A
disabled recipient gets no row. The model, properties and bounds stay
unchanged. Baseline at `aec7102`: both instances pass, all 12 mutants are
caught, exit 2 for drift only. Receipts:
`tla/user-removal-fence/receipts/tasks-rebind/`.

## Content ingest review

`source-review-f387c0a.md` under `tla/user-removal-fence/` reviews all six
covered deltas and the new session credential check. The shared database
authorization lock refines the model queue. Transfer staging uses the
queued writer fence; `tla/mcp-transfer/Locks.tla` owns its added lock suffix.
No property, mutant or bound changes.

## Page comment notifications

Review: `tla/user-removal-fence/source-review-page-comments.md` (ADR 0017).
`insertCommentNotifications` is a new unqueued writer. It fences each
recipient in sorted id order inside the comment transaction, which never
enters the authorization queue. A disabled recipient gets no row. The model,
properties and bounds stay unchanged. Baseline at `d1b508d`: both instances
pass, all 12 mutants are caught, exit 2 for drift only.

## Layer 3 fix round 5

Review: `tla/user-removal-fence/source-review-ac86c9f.md`.
The tool wrapper now guards its actual COMMIT. Both terminal paths await all
tracked writes; deadlines bound replies only. The model and all inputs stay
unchanged. Baseline passes 2/12 and exits 2 for drift.
The final locked checker exits 0 at `5e4d753`: both instances pass, all 12
mutants are caught. The owning lock releases; scratch is removed. Receipts:
`tla/user-removal-fence/receipts/c0cc24a-rebind-2/`.

## Historical Layer 3 final source review

Reviewed source and sync target: `b5b144f71e6c8d395b883e53f7dab4c2710030b3`.
`source-review-5773fa5.md` covers staging, read-only query classification,
and the U11 context change. The final product head follows U11.
The unchanged pre-sync model passes both instances and catches all 12 mutants.
The checker exits 2 because covered source changed. The synchronized rerun exits 0: both instances pass and all 12 mutants
are caught. States, depths and input hashes match the pre-sync pass. Every original bound and input remains.
Receipts: `tla/user-removal-fence/receipts/5773fa5-rebind/`.

## Historical Layer 3 fix round 1 review

Reviewed source: `506e38f735a8d1854415678e4eaeb4be1bafb966`.
The docs-only commit `2408f574f3b2a986b40f3483b184fbfe44e11e92`
is the reviewed sync target. Seven covered files change from `a74d65d`.
The per-run tracker and autocommit wrapper preserve queue entry, enabled-user
share locks and transaction ownership. Normal execution and removal now wait
for tracked tool statements before ending the run. That wait occurs outside
the authorization queue and adds no modeled personal row or lock.
The deferred-job scope exit serves room saves, versions and OCR; it adds no
personal-data writer. The original personal-row model therefore remains.

The full pre-sync run passes both instances and catches all 12 mutants.
It exits 2 only for the old source marker. The final rerun is recorded in
`tla/user-removal-fence/receipts/506e38f-rebind/`.
The checker uses one worker to stay within the recorded CPU budget.

## Bedrock layer 3 source review

The independent review at `a74d65d8f099c943e90403bd5d3de75a6f1600c0`
checks the claim in `29873c2`. `source-review-bedrock-l3.md` maps all five
covered file changes since `e169d87`. The added run-write guard can refuse
COMMIT; it cannot bypass the enabled-user share lock or move queue entry.
The public conversation adds its runtime inside the same fenced insert.
No fence transition, property, original configuration or bound changes.

The runtime write lifecycle remains a separate check. Its Layer 3 model
finds a removal terminal event before a pending content COMMIT completes.
That failure does not create a personal row after removal, so a fence pass
cannot establish the new runtime write contract.

## Amendment 1 binding

The terminal-status step is bound to `server/assistant/runStore.ts`.
`dbFinishRun` first tries the fenced update of status, text, message and
error. When the fence refuses the owner (401), `dbEndRunWithoutContent`
updates only `status`, `error` (a failure category), `finished_at` and
`updated_at`. `recoverAfterRestart` makes the same content-free update for
every running row. All three updates have the predicate
`WHERE ... status = 'running'`, so the second caller writes nothing.

`TerminalStatusOnly` checks the permitted column set. `AtMostOneTerminalUpdate`
checks competing callers. `RemovedRunEventuallyTerminal` requires a terminal
row after removal, with weak fairness of storage and eventual availability.
The recovery caller models an orphan after execution stops; it does not model
OS crash timing or prove database availability. See the model README for bounds.

## The protocol

ADR 0012 and failure list items W1 to W5 (`e2e/user-removal/FAILURE-LIST.md`).

1. The removal is one transaction: `SELECT ... FROM users WHERE id = $1 FOR
   UPDATE`, `DeleteUser` through the kernel, the tombstone (`disabled =
   true`, name "Former member"), the deletes of the personal data, `COMMIT`.
2. Every personal-data write is one transaction. It first runs `SELECT 1
   FROM users WHERE id = $1 AND disabled = false FOR SHARE`. No row: the
   write is refused (401) and writes nothing.
3. After the commit, the removal cancels the target's live assistant runs.
   A run stores a message only through rule 2.
4. The fence is per user: a write of another user outside the
   authorization queue never waits for the removal.
5. Authorization transactions (`server/authorization/store.ts`
   `transaction`) enter a process queue, then the shared database advisory
   queue. The removal runs in that queue. A queued write takes its share lock
   inside the queue, never before it enters. An unqueued write never
   enters the queue while it holds its share lock. Lock order: queue, then
   user row; or user row without the queue.

## Properties

`MC.cfg` has two writes of the target (`w1`, `w2`), two writes of the
other user (`o1`, `o2`), one live assistant run of the target, and one
removal that may roll back once and retry. `w1` and `o1` run in the
authorization queue; `w2`, `o2` and the run do not. Every write may roll
back. removal that may roll back once and retry. `w1` and `o1` run in the
authorization queue; `w2`, `o2` and the run do not. Every write may roll
back. The model's `queue` is the shared database authorization lock. Each
process queue precedes it and holds no user lock while waiting.

- `NoDeadlock`: no cycle of waits exists. An actor waits for the queue
  holder, a write waits for the removal's `FOR UPDATE`, and the removal
  waits for each `FOR SHARE` holder (rule 5).

- `NoPersonalRowAfterRemoval`: once the removal has committed and no write
  of the target is in flight, no personal row of the target exists (W1).
- `RefusedWritesWriteNothing`: a refused write leaves no row.
- `NoRunStoresAfterRemoval`: the run commits no message after the removal
  commits (W3).
- `UnqueuedOtherNotBlocked`: no unqueued write of the other user waits on
  the removal, for a lock or for the queue (W4). A queued write of the other
  user may wait for the queue, as for any authorization transaction.
- `RemovalCompletes`, `WritesFinish`, `RunStopsAfterRemoval`: under weak
  fairness of begun steps, the removal commits and cancels the runs, every
  begun write commits, is refused or rolls back, and the run stops (W2, W3).
  A write that waits for the queue counts as begun.

## Mutants

Each mutant sets one protocol rule to `FALSE` and must fail the property in
its `\* Expected:` line.

| Mutant | Rule broken | Fails |
| --- | --- | --- |
| `write-without-share-lock` | the write reads `disabled` without `FOR SHARE` | `NoPersonalRowAfterRemoval` |
| `check-then-lock` | the write checks `disabled`, then locks without a new check | `NoPersonalRowAfterRemoval` |
| `delete-before-lock` | the removal deletes before it takes `FOR UPDATE` | `NoPersonalRowAfterRemoval` |
| `run-store-unfenced` | the run stores its message without the fence | `NoRunStoresAfterRemoval` |
| `write-before-fence` | the row commits before the fence refuses the write | `RefusedWritesWriteNothing` |
| `removal-locks-all-users` | the removal locks every `users` row | `UnqueuedOtherNotBlocked` |
| `queued-lock-before-queue` | a queued write takes `FOR SHARE`, then enters the queue | `NoDeadlock` |
| `unqueued-enters-queue` | an unqueued write enters the queue while it holds `FOR SHARE` | `NoDeadlock` |
| `terminal-writes-text` | a terminal update includes text | `TerminalStatusOnly` |
| `terminal-updates-twice` | two callers update the same terminal row | `AtMostOneTerminalUpdate` |
| `recovery-writes-message` | restart recovery stores a message after removal | `NoRunStoresAfterRemoval` |
| `terminal-update-refused` | the fence refuses every terminal update | `RemovedRunEventuallyTerminal` |

`run-store-unfenced` leaves out `NoPersonalRowAfterRemoval`. That property
also fails, on a shorter trace, and would hide whether
`NoRunStoresAfterRemoval` catches the late store on its own.
`unqueued-enters-queue` leaves out `UnqueuedOtherNotBlocked` for the same
reason: `o2` waits for the queue that the removal holds.

## Bind the steps to source

The code below implements the approved protocol in ADR 0014. The independent
HTTP cases verify the concrete writers; this model verifies their lock order.

| Model step | Code boundary and SQL statement |
| --- | --- |
| `RemovalBegin` | `server/authorization/removeUser.ts:removeUser` enters `server/authorization/store.ts:transaction`, whose queued callback issues `BEGIN`. |
| `RemovalLock` | `removeUser` selects the target `users` row with `WHERE id::text=$1 FOR UPDATE`, before any deletion. |
| `RemovalCommit` | `removeUser` applies kernel `DeleteUser`, deletes personal rows, writes the disabled Former member row and audit event. `authorization/store.ts` commits before publishing state and callbacks. |
| `RemovalAbort` | `authorization/store.ts:transaction` rolls back and keeps the prior memory state on failure. |
| `RemovalCancelRuns` | `removeUser` schedules `assistant/runs.ts:cancelRemovedUserRuns` after commit and awaits provider cleanup outside the queue. Cleanup has a ten-second bound. |
| Queue entry | `authorization/store.ts:transaction` takes its promise tail, then `pg_advisory_xact_lock(590161, 0)` on the transaction client. Nested calls reuse the active transaction. It refuses queue entry when `personalTransactionClient()` already holds an unqueued write scope. |
| `Fence` | `auth/personalData.ts:withPersonalDataWrite` executes `SELECT 1 FROM users WHERE id = $1 AND disabled = false FOR SHARE`. No row throws 401. The callback uses the same client until commit or rollback. |
| `Write`, `Commit`, `Abort` | Writers below run inside that callback. `db/pool.ts:query` and Better Auth's pool proxy reuse `activeTransactionClient`; the adapter's `transaction` joins it. `withTransaction` does not nest: inside an open transaction it throws, and the owner rolls back. The owning transaction commits or rolls back once. |
| `RunStore` | `assistant/store.ts:insertMessage` resolves the conversation owner, then takes the fence before inserting `ai_messages` and touching the conversation. |
| `RunStop` | `assistant/runs.ts:discardRun` aborts the run and disposes queued deltas. It awaits tracked tool statements before emitting stopped, settling, clearing retained state and removing the registry entry. It then awaits execution cleanup, inside the existing ten-second failure bound. `cursorRuntime.ts` awaits `run.cancel()`, and `runtimeErrors.ts:raceAbort` releases a late provider request within `RELEASE_CAP_MS`. |
| `PrepareTerminal("finish")` | `assistant/runTerminal.ts:finishDone`, `finishCancelled` and `finishError` follow adapter return, signal abort and the tool-statement drain in `runs.ts`. Removed runs skip them: removal deletes their `ai_runs` rows. |
| `PrepareTerminal("recovery")` | `assistant/runStore.ts:recoverAfterRestart` runs at boot (`server/index.ts`), when no execution of the earlier process exists. |
| `CommitTerminal` | `assistant/runStore.ts:dbFinishRun` and `dbEndRunWithoutContent`: one `UPDATE ai_runs ... WHERE id = $1 AND status = 'running'`. For a disabled owner it sets only `status`, `error` (failure category), `finished_at` and `updated_at`. `recoverAfterRestart` sets the same columns with the same predicate. |
| Outside the write set: erasure | Deletes need no fence. Better Auth deletes and atomic `consumeOne` remain unfenced, including session cleanup after disabling a user. They cannot create personal rows. |
| Outside the write set: fenced user-started deletes | `auth/stars.ts:setStar` with `starred=false` and `savedSearches.ts:deleteSavedSearch` are unqueued, fenced deletes. The operator permits these fences: they only refuse an already disabled user with no session. Neither delete belongs to the model's write set. |
| Outside the write set: reference erasure | `server/storage.ts:978` (`insertSpaceRow`): `UPDATE ai_runs SET space = NULL WHERE space = $1`; `server/storage.ts:982`: `UPDATE ai_unanswered_questions SET space = NULL WHERE space = $1`. The operator classified both as erasure-only; their behavior is unchanged. |

| Personal-data writer | Queue classification | Fence call and ownership |
| --- | --- | --- |
| Stars | Unqueued | `auth/stars.ts:setStar`, by user id; the public exports remain in `auth/store.ts`. |
| Saved searches | Unqueued | `savedSearches.ts:createSavedSearch`, before its advisory lock and insert. |
| Access requests | Unqueued; the subsequent authorization grant enters the queue after this fence ends | `notifications/store.ts:createAccessRequest`, `decideAccessRequest`, `revertAccessRequestToPending`, by requester id. |
| Notifications | Unqueued, independently per recipient | `notifications/store.ts:insertNotifications`, independently per recipient; `markNotificationsRead`, by owner id. |
| Task notifications | Unqueued inside a page save; queued inside a structural write or `createPage` | `notifications/store.ts:insertTaskNotifications`, called by `tasks/assignments.ts:recordAssignments` from `content/pageContent.ts:writePageContent` (after the `page_content` `FOR UPDATE`) and from `authorization/resources.ts:createPage` (inside the queue). Page right checks read memory and finish before the first fence. Fences each recipient in sorted id order; a refused recipient is skipped. The insert's `assigned_by` key check takes `FOR KEY SHARE` on the saver's row; an unqueued holder never enters the queue. |
| Comment notifications | Unqueued, inside the comment transaction | `notifications/store.ts:insertCommentNotifications`, called by `comments/service.ts:notify` on the transaction client. Fences each recipient in sorted id order; a refused recipient is skipped and gets no row. The transaction holds `page_content` `FOR SHARE` and the thread `FOR UPDATE`, which the removal never takes. |
| PAT creation | Queued | `auth/tokens.ts:createPersonalToken` enters the queue first. The actual key write is also fenced in the adapter. |
| Better Auth | Queued for HTTP auth/admission and credential creation; unqueued for credential-verification updates; the adapter inherits an existing queue and never enters it | `auth/personalDataAdapter.ts` wraps create, update, updateMany and incrementOne. Models: user updates, session, account, apikey, verification, oauthClient, oauthConsent, oauthAccessToken, oauthRefreshToken and oauthClientResource. User ownership is read from the model or its parent client. Selected update ids are frozen and multiple owners are locked in sorted order. |
| User creation and unowned authentication state | Queued admission; no existing owner to fence | A new user has no existing row or removal to fence. Authentication values without a user owner are outside the personal write set. Bound verification values use their user id or email. |
| SCIM provisioning and conversion | Queued | `authorization/scimUsers.ts`: new users as User creation; conversion and SCIM profile updates as administrative updates, refused in the transaction for a deleted user (`tla/user-removal-fence/source-review-scim.md`). |
| Entra account rekey | Boot, before listen | `auth/entraAccountKey.ts` runs in `server/index.ts` before `app.listen`, like restart recovery. Remove this row with the file. |
| Share links | Queued | `shares.ts:createShareLink` and the node share-link route in `authorization/routes.ts` take the fence inside the authorization queue before applying and binding the link. |
| Invites | Create/revoke unqueued; claim queued inside auth admission | `invites.ts:createInvite`, `revokeInvite` and `claimInviteForEmail`, by creator id. |
| Credentials | Unqueued | `userConfluenceCredentials.ts:saveCredential`, by owner id. Encryption in `secretCrypto.ts` does not write the database. There is no current Git credential writer. |
| Assistant settings and conversations | Unqueued | `assistant/store.ts:saveCursorKey`, `deleteCursorKey`, `saveModel`, `insertConversation`, `insertPublicConversation`, by owner id. |
| Assistant feedback | Unqueued | `assistant/analytics.ts:setFeedback`, `upsertSurvey`, `insertUnanswered`, by owner id; the fence precedes the unanswered-report advisory lock. |
| Assistant runs | Unqueued | `assistant/runs.ts:startRun` reserves and initializes the run inside the fence, then starts execution outside it. `assistant/runStore.ts` fences insertion, progress and the terminal update with content. The content-free terminal update and restart recovery are outside the fence (amendment 1). |
| User profile | Preferences unqueued; administrative updates queued | The preferences route in `auth/routes.ts` takes the owner fence. Administrative updates use the authorization queue and reject deleted users. |
| Transfer staging | Queued | `assetTransfer/session.ts:asEnabledUser` fences begin, chunk, cancel and completion. Removal deletes reservations, sessions and cascading chunks. Read-only status and system expiry cannot create staging. The transfer lock suffix has its own model. |
| Legacy authorization tables | No production write path | No production writer inserts `space_members`, `page_access_grants` or `share_links`. The kernel log is authoritative and removal uses `DeleteUser`. The removal still deletes legacy rows. |

An indirect-owner lookup is read-only. It precedes the fence and never grants
permission to write; the locked enabled-user check remains decisive.
The database ownership mapping and the adapter version are covered below.

## Bounds and assumptions

The main model has one target, one other user, four writes, one run and one
removal. Each write starts at most once, and the removal rolls back at most
once. A larger bound adds no new lock order: every write takes one shared
lock on its owner's row, and at most the queue before it. A deadlock needs
the removal in the cycle, because only the removal holds the queue while
it waits for a row; a cycle with the removal has two actors, which this
bound covers.

The model assumes bounded entries per actor, local FIFO promise queues,
and eventual database advisory admission. Weak fairness on entry cannot
starve a waiter in this finite actor set.
A nested `transaction` call inside a running one does not enter the queue
again (`context.getStore()`), so the model has no re-entry step.

The model assumes PostgreSQL row locks in `READ COMMITTED`: a `FOR SHARE`
that waited for a `FOR UPDATE` holder reads the committed row again, so it
sees `disabled = true`. It models a personal row per write, not table
contents. It does not prove the kernel decision, the tombstone fields, which
tables the removal deletes, session revocation, or event emission between
the commit and the run cancellation. The acceptance gate under
`e2e/user-removal/` checks those.

`Recovery.cfg` checks one orphaned run with no normal terminal caller.
It has no extra personal writes and no removal rollback.

## Keep the model in step

1. Read all changes to the covered files from the sync commit.
2. Compare the transaction, lock, check and cancellation order with the
   model. Update steps when the order changes. Do not weaken a property.
3. Run the script. Each mutant must still fail its named property.
4. Commit product changes. Set the sync commit to that checked product
   commit.
5. Commit the verification update separately and run the script again. The
   final run must say `in sync`.

If a trace step can happen in the code, report a product bug. If it cannot,
correct the model and explain the mismatch. Do not move the binding only to
silence the stale-source exit.

Sync commit: `32386683` (rebind 2026-11-17, JOS-53: Codex source audit
`tla/user-removal-fence/source-review-32386683.md`, agy second formal review
`tla/user-removal-fence/source-review-32386683-second.md` (APPROVE); coverage gains
`server/authorization/personalSpaces.ts` and `server/auth/entraDelegated.ts`; dev box TLC at `32386683`: all six
instances pass, every mutant caught. Previous sync `8d2e6bb2`.)

SCIM review: `tla/user-removal-fence/source-review-scim.md`. Access matrix and notice review: `tla/source-review-access-matrix.md`. Rule 123 review: `server/assistant/tools.ts` gains only the `assistant: true` actor flag (commit `ec785344`); it adds no write, lock or fence step. `server/auth/store.ts` `listMentionableUsers` (commit `755ed2e2`) filters a read by `read_answer` `Found`; it adds no write, lock or fence step. Commit `1242116f` makes `recordContentRead` and the file read audit take the authorization transaction only for `FoundByAdminRead` candidates; the locked recheck and the `audit_log` insert stay the same, and audit rows stay outside the fence write set. Commits `30b64365` and `c99bc587` refuse `NotFound` for every subject in that screening step as the locked step does; they add no write or lock.

Commenter role review (ADR 0021): `tla/source-review-commenter-role.md`.

<!-- coverage:start -->
- `server/auth/emailProofs.ts`
- `server/auth/graphEmailProofs.ts`
- `server/auth/microsoftSignIn.ts`
- `server/auth/signupState.ts`
- `server/entraSync/run.ts`
- `server/entraSync/apply.ts`
- `server/entraSync/runStore.ts`
- `server/index.ts`
- `server/authorization/stateLoad.ts`
- `server/authorization/tokenAudit.ts`
- `server/auth/writeAdmission.ts`
- `server/auth/writeCredential.ts`
- `docs/adr/0036-share-node-by-person.md`
- `server/authorization/scimUsers.ts`
- `server/auth/entraAccountKey.ts`
- `server/auth/accounts.ts`
- `server/authorization/readAudit.ts`
- `server/authorization/commentNoticeAccess.ts`
- `server/content/newTextPages.ts`
- `server/content/pagePath.ts`
- `server/assetPublish.ts`
- `server/auth/http.ts`
- `server/authorization/admission.ts`
- `server/auth/identity.ts`
- `server/auth/signupPolicy.ts`
- `server/inviteRoutes.ts`
- `server/notifications/routes.ts`
- `server/assistant/routes.ts`
- `server/authorization/removeUser.ts`
- `server/authorization/store.ts`
- `server/authorization/routes.ts`
- `server/authz/lifecycle.ts`
- `server/db/pool.ts`
- `server/db/runWrites.ts`
- `server/assistant/tools.ts`
- `server/db/personalTransaction.ts`
- `server/auth/personalData.ts`
- `server/auth/personalDataAdapter.ts`
- `server/auth/betterAuth.ts`
- `server/auth/tokens.ts`
- `server/auth/stars.ts`
- `server/auth/store.ts`
- `server/auth/routes.ts`
- `server/savedSearches.ts`
- `server/notifications/store.ts`
- `server/comments/service.ts`
- `server/tasks/assignments.ts`
- `server/content/pageContent.ts`
- `server/authorization/resources.ts`
- `server/invites.ts`
- `server/shares.ts`
- `server/userConfluenceCredentials.ts`
- `server/assistant/store.ts`
- `server/assistant/analytics.ts`
- `server/assistant/runs.ts`
- `server/assistant/runTerminal.ts`
- `server/assistant/runDrain.ts`
- `server/assistant/runStore.ts`
- `server/assistant/cursorRuntime.ts`
- `server/assistant/runState.ts`
- `server/assistant/runtimeErrors.ts`
- `server/storage.ts`
- `server/assetTransfer`
- `db/migrations`
- `package.json`
- `package-lock.json`
- `docs/adr/0012-user-removal.md`
- `docs/adr/0014-user-removal-write-fence.md`
- `server/authorization/personalSpaces.ts` (personal-space hand-over: owner fence, added 2026-11-17, JOS-53)
- `server/auth/entraDelegated.ts` (delegated admission recheck called by `identity.ts`, added 2026-11-17, JOS-53)
<!-- coverage:end -->
