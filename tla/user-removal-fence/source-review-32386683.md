# Source review: user removal fence at 32386683

Date: 2026-11-17. Independent source audit for JOS-53.
Reviewed product: `32386683`. Previous source sync: `8d2e6bb2a05cc86d297244718bc2bc9163be23e6`.

This is a source review, not a model-check receipt. No TLC, tests, database
writes or product changes were run. The sync marker is unchanged.
The checkout head is `4ef243c9`; its three changes after the reviewed product
are expected-principal verification records. None changes the eleven files
below or the helper code traced here.

## Governing records

- ADR 0012 (`docs/adr/0012-user-removal.md`): retain the tombstoned user,
  erase their personal rows, and retain spaces, authorship and page content.
- ADR 0014 (`docs/adr/0014-user-removal-write-fence.md`): enabled-user
  `FOR SHARE` before a personal write, in the same transaction; queue before
  user locks; deletes and value-clearing updates are erasure-only.
- ADR 0014 amendment 1: a content-free terminal update is allowed exactly
  once, guarded by `status = 'running'`.
- `.claude/skills/verify-user-removal-fence/SKILL.md`, read in full:
  source binding, writer inventory, lock order, properties, bounds and sync
  procedure. `UserRemovalFence.tla` and `MC.cfg`/`Recovery.cfg` distinguish
  erased personal rows from terminal status. `EmailProofFence.tla` models
  account/proof publication separately. `check.sh` checks instances, mutants,
  witnesses and then source drift; a source review alone does not clear drift.
- ADR 0047 (`docs/adr/0047-team-areas-and-personal-notes.md`), “Personal
  space” and “Removed owner”: administrator hand-over uses one authorization
  transaction per owner. Removal leaves the space without a manager.

`source-review-tasks.md` supplies the report format. The implementer's
`source-review-personal-spaces.md` was checked against the actual caller,
SQL client and removal path; it was not used as evidence of correctness.

## Inventory and classification

The complete diff of the eleven named files was inspected, with their current
contents. Both package JSON documents were also parsed in full and compared
recursively: only the three dependency entries listed below differ. All source
locations refer to the reviewed product. Imports and type declarations are
listed separately from executable changes. A row describes one changed logical
statement or function; the unchanged erasure statements are listed to make the
expanded space-creation call path explicit.

Classes: **same AST / no executable change**, **no modeled effect**,
**already covered**, or **new model behavior / product bug**. “Already
covered” means the existing protocol actions suffice; it does not mean this
head has passed TLC.

| Changed function or statement | Write set membership | Fence or erasure-only | Class | Reason |
| --- | --- | --- | --- | --- |
| `080_remove_ukrainian.sql:5`, `UPDATE users ... lang = 'uk'` | Existing user preference, not a new row | Boot migration; not erasure-only | No modeled effect | Converts an existing preference to English. Removal clears `lang` to NULL, so an already removed user does not match. If conversion precedes removal, removal clears it. No credential, personal child row, queue entry or run status is created. |
| `080_remove_ukrainian.sql:6`, `UPDATE instance_settings` | Outside: instance setting | No owner fence | No modeled effect | Changes only the default interface language. |
| `080_remove_ukrainian.sql:7`, drop `users_lang_check` | Schema | Neither | No modeled effect | Changes allowed preference values, not locking or removal. |
| `080_remove_ukrainian.sql:8`, add `users_lang_check` | Schema | Neither | No modeled effect | NULL remains permitted by SQL CHECK semantics, including the tombstone's NULL language. |
| `080_remove_ukrainian.sql:9`, drop instance-language check | Schema | Neither | No modeled effect | No personal writer. |
| `080_remove_ukrainian.sql:10-11`, add instance-language check | Schema | Neither | No modeled effect | No personal writer. |
| `081_entra_delegated_upload.sql:2-5`, replace credential-kind check | Existing transfer staging set | Existing queued `asEnabledUser` fence | Already covered | Admits a third credential label to the same `user_id`-owned session writer. It adds no writer or lock order. Removal deletes sessions regardless of kind; chunks cascade. |
| `082_personal_spaces.sql:5-8`, add kind, owner FK and owner/kind check | Retained space metadata; owner admission needs a fence | Caller takes owner fence; DDL adds no runtime write path | Already covered | Default team rows have NULL owner. The FK references the retained user; removal does not hard-delete that row. No new removal cascade or target lock is introduced. |
| `082_personal_spaces.sql:10`, unique personal-owner index | Retained space metadata | Same caller fence | No modeled effect | Uniqueness can refuse a transaction; it cannot admit a disabled owner or create an erased personal row. |
| `083_welcome_tour_hint.sql:2`, drop hint check | Schema | Neither | No modeled effect | No new writer. |
| `083_welcome_tour_hint.sql:3-4`, add hint check | Existing user preference set | Existing preference writer's fence | Already covered | Adds one permitted array value. Removal still resets the entire `dismissed_hints` array; the fenced preferences path is unchanged. |
| `package.json:169` (deletion), `devDependencies.driver.js` | Outside | Neither | No modeled effect | Removes a browser tour dependency; database and adapter versions, scripts and server dependencies do not change. |
| `package-lock.json:127` (deletion), root dev dependency | Outside | Neither | No modeled effect | Matches the manifest deletion. |
| `package-lock.json:9468` (deleted package entry) | Outside | Neither | No modeled effect | Removes only `node_modules/driver.js` 1.10.2. Every surviving lock entry is identical. |
| `credential.test.ts:9-15`, added test imports | Test-only | Neither | No modeled effect | Adds Vitest environment helpers and the fake Entra provider; not a production write path. |
| `credential.test.ts:104-134`, delegated upload test | Test fixture accounts and upload rows | Test calls real fenced `beginUpload`; fixture SQL is test-only | No modeled effect | Exercises the third label and stored credential binding. No test was run here, and this happy path is not evidence of a removal race check. |
| `entraAccountKey.ts:8`, removal-condition comment | Existing account writer unchanged | Existing boot-only rekey binding unchanged | Same AST / no executable change | Only the deployment description changes. No expression, SQL or call site changes. |
| `identity.ts:40`, delegated recheck import | Declaration | Neither | No modeled effect | Points to the read-only local recheck traced below; adds no SQL write. |
| `identity.ts:67`, `delegatedGrants` WeakMap | Process memory, not durable personal rows | Neither | No modeled effect | Retains verification evidence for the exact resolved identity object. |
| `identity.ts:181-184`, `entraDelegatedIdentity` return construction | Process memory; existing agent creation unchanged | Existing authorization transaction unchanged | No modeled effect | Records the verified grant after the existing queue transaction and returns the same identity fields. No durable write is moved across the queue or fence. |
| `identity.ts:260-267`, delegated branch of `credentialStillValid` | Read-only credential admission | Before domain writes; existing writer fences remain | Already covered | Requires retained verification evidence and the same raw token; repeats signature, claims, current configuration and account mapping checks without network key discovery inside the queue. Refusal occurs before domain work. |
| `authorization/routes.ts:28`, personal-spaces route import | Declaration | Neither | No modeled effect | Registration is analyzed separately. |
| `authorization/routes.ts:29`, `isPersonalSpace` import | Declaration | Neither | No modeled effect | Imports a read-only lookup. |
| `authorization/routes.ts:182-187`, command callback | Outside: authorization publication | Existing queue transaction; throw rolls back | Already covered | Applies the existing command, reads space kind, then rejects personal-space publication before COMMIT. No personal writer or lock is added. Refusal leaves neither SQL nor published in-memory state. |
| `authorization/routes.ts:244`, `registerPersonalSpaces` | New entry point to retained space creation | Queue then explicit owner fence | Already covered | Its sole production creation path is `handOver`, detailed below. It does not create an unqueued personal writer. |
| `storage.ts:8`, `randomBytes` import | Declaration | Neither | No modeled effect | Used only to allocate the personal-space slug. |
| `storage.ts:9`, `SpaceKind` type import | Type-only | Neither | Same AST / no executable change | No runtime action. |
| `storage.ts:437`, `SpaceRow.kind` | Type-only | Neither | Same AST / no executable change | No runtime action. |
| `storage.ts:448`, `rowToSpaceInfo` | Read projection | Neither | No modeled effect | Returns the kind already stored on the space. |
| `storage.ts:452-453`, `SPACE_SELECT_BASE` | Read-only | Neither | No modeled effect | Adds `s.kind` to the select; no row lock or transaction change. |
| `storage.ts:949-963`, `insertSpaceRow` | Retained space metadata, including owner reference | Owner fenced by `handOver`; ordinary creation unchanged | Already covered | Writes kind and owner in the same INSERT and transaction. Ordinary `createSpace` supplies no owner and writes team/NULL. The new conflict message adds no write or retry. |
| `storage.ts:970`, stale-history delete (unchanged, newly reached) | Erasure | Erasure-only | Already covered | Deletes stale history under the new slug; cannot recreate target data. |
| `storage.ts:978`, run space-reference clear (unchanged, newly reached) | Erasure | Erasure-only | Already covered | Clears only `space`; it is the exact ADR 0014 exception, not a terminal update and not a content write. |
| `storage.ts:982`, unanswered space-reference clear (unchanged, newly reached) | Erasure | Erasure-only | Already covered | Clears only `space`; no report or personal value is added. |
| `storage.ts:1036-1045`, `createPersonalSpace` | Retained space and its name, not an erased personal child row | Sole production caller holds queued owner fence | Already covered | Chooses a random immutable slug, inserts the space, then reads it on the same transaction client. No extra queue entry, background publication or early COMMIT. |
| `storage.ts:1048-1051`, `personalSpaceOwners` | Read-only | Neither | No modeled effect | Reads existing owners, without row locks. |
| `storage.ts:1054-1057`, `spaceKinds` | Read-only | Neither | No modeled effect | Reads kind/owner mappings, without row locks. |
| `storage.ts:1060-1063`, `isPersonalSpace` | Read-only | Neither | No modeled effect | Reads one kind flag, without row locks. |

Migration comments are non-executable. Migrations run in their own transactions
before this process listens (`server/index.ts:207`, `db/migrate.ts`). This
review does not establish an online multi-replica migration protocol.

## Personal-space source binding

The sole production call to `createPersonalSpace` is
`server/authorization/personalSpaces.ts:41`. Its `handOver` starts
`S.transaction` at line 28. `authorization/store.ts:122-158` takes the local
queue, begins SQL, takes the database advisory queue, performs initiating
credential admission, then runs the callback. `handOver:31` takes the owner's
`disabled = false FOR SHARE` lock with that transaction's client. No row
causes a throw at line 33, before allocation or writes. The batch reports
`inactive` (409 internally); the model represents refusal and rollback, not
HTTP status codes. The ordinary `withPersonalDataWrite` 401 path is unchanged.

The existing-owner lookup and kernel active check follow the fence. Space
creation, binding, node save, home-page seed and grant hand-over all precede
that transaction's COMMIT. `db/pool.ts:activeTransactionClient` and `query`
route the storage SQL to the authorization client. Nested authorization
calls reuse the context; none waits to enter a second queue while holding
the owner lock. A failed command rolls the whole hand-over back.

Removal uses the same queue, locks the target `FOR UPDATE` before erasure,
then tombstones the user. If hand-over wins admission first, it commits before
removal. If removal commits first, the owner fence refuses and creates nothing.
Other users' unqueued personal writes gain no new dependency on removal.
This preserves the existing lock-order and refusal arguments for
`NoDeadlock`, `RefusedWritesWriteNothing` and `UnqueuedOtherNotBlocked`.

A retained space must not be inserted into the model's erased `rows` set.
ADR 0012 retains created spaces and page content; ADR 0047 explicitly retains
a personal space after owner removal. Its stored name and seeded page text
also remain as space/content data. The owner's admission is fenced, but
`NoPersonalRowAfterRemoval` is not a promise to erase that space. Removal
revokes its owner grants through `DeleteUser`; `spaces.owner_id` still
references the tombstoned user. `ON DELETE SET NULL` applies only to a hard
delete, which this removal does not perform.

The implementer's review reaches the same lock-order result. Two wording
limits matter: the migration comment says removal leaves the space “without
one” near `owner_id`, but removal leaves it without a manager, not without
an owner-id value; and this is source agreement, not an “in sync” receipt.
Neither wording issue changes executable behavior or needs a model action.

## Delegated admission and transfer erasure

`identity.ts:265` calls `entraDelegated.ts:63-69`. That helper requires the
same raw token and retained grant, then calls `verifyGrant` with the already
verified local key. The shared verification still checks expiry, issuer,
audience, tenant, allowed app, delegated scope and the current account mapping
(`entraDelegated.ts:72-113`). It reads accounts through the active client and
adds no row lock or SQL write. Initial discovery remains before queue entry.
The new weak-map state is verification evidence, not an authentication cache
that skips the current checks. `credentialHolds` still checks kernel activity
first. Removal's account deletion therefore cannot be bypassed by this recheck.

Migration 081 enables delegated uploads through the existing transfer writer:
`operations.ts:56-102` resolves outside the queue, enters the authorization
transaction, rechecks identity, then takes `asEnabledUser` before reservations
and the session insert. `session.ts:asEnabledUser` calls
`withPersonalDataWrite`, with the same SQL client. The credential label does
not affect `removeUser.ts:deletePersonalData`: it deletes all target upload
sessions and their cascading chunks, plus the user's reservation. Thus these
rows remain ordinary queued `Fence`/`Write`/`Commit` or `Abort` instances.
No new model transition is required for the extra label.

## Removal and terminal status

None of these eleven deltas changes `removeUser`, its erasure table set,
post-commit cancellation, run draining, content storage or terminal compare
and set. The new space path reaches only the existing reference-clearing
updates on `ai_runs` and `ai_unanswered_questions`. It neither sets a run
terminal status nor stores text. `TerminalStatusOnly`,
`AtMostOneTerminalUpdate`, `RemovedRunEventuallyTerminal`,
`NoRunStoresAfterRemoval` and the cancellation/progress properties retain
their existing source arguments. The email-proof publication protocol is
also unchanged; the new account recheck only reads.

## Result

No new model behavior or product bug was found in the eleven covered deltas.
The existing model actions, properties, bounds and mutants need no change
for this source delta. This conclusion is limited to the removal fence;
it is not general acceptance of personal spaces or delegated authentication.

The parent must complete source binding as well as rerun TLC. The current
coverage list omits `server/authorization/personalSpaces.ts`, which owns the
new owner fence and transaction, and `server/auth/entraDelegated.ts`, which
owns the admission recheck now called by covered `identity.ts`. Both changed
since the marker and were traced in this audit. Add these paths and the
personal-space binding to the verification record before advancing the marker,
so a later change to either helper cannot escape drift detection. This is a
binding coverage gap, not an observed counterexample in this product head.
Future fence drift could risk `NoDeadlock`/refusal; admission drift could alter
pre-domain refusal and progress.

The TLC run, its receipts, the second formal review and the final synchronized
rerun remain the parent's work. This audit does not claim any of them passed.
Only this report was written; no sync marker was advanced.
