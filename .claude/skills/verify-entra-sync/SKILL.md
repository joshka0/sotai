---
name: verify-entra-sync
description: Check the Entra Graph sync concurrency with TLA+, its mutants, and its source sync guard.
---

# Verify Entra sync

Run `bash tla/entra-sync/check.sh` (2 TLC workers). Exit 0 passes, 1 means a
property failed, a mutant or witness was not caught, or a tool error, 2 means the covered
code or a bound value changed since the sync commit. `check.sh mutants` runs
only the mutants. `check.sh witnesses` runs only the reachability witness.

The model is `tla/entra-sync/EntraPlan.tla` (pure: kernel state, plan, hold,
digest, effect of one command) and `EntraSync.tla` (steps) and `EntraProps.tla` (properties, the module TLC checks). It
holds a run (lock, generation, Graph read, plan, hold, confirm, apply, save),
first Microsoft sign-ins and links, the group membership step at first sign-in
(ADR 0043), admin edits and Graph changes. Configs: `Main.cfg` (every user
property), `Held.cfg` (held plans that carry values), `Fence.cfg` (the run lock
dies with its connection), `Groups.cfg` (one synced group: a run's `setMembers`
and the plain first-sign-in membership step; links stay local), `Groups2.cfg` (two synced groups:
the fence of every add), `GroupsFence.cfg` (a lost run lock while a run holds a
`setMembers` item), `GroupsOids.cfg` (two oids: the step adds only its own
account and removes nothing). The other configs set `Groups = {}`, which leaves
the group part out. Properties, with code links in
the model:

1. `OneAccountPerOid`: one account per Entra object id.
2. `OneRunApplies`: at most one run applies items (while the lock connection lives).
3. `HeldAppliesOnlyConfirmed`, `AdminSawPlan` (T1, C1): a held plan applies only
   after an admin `applyHeld` run whose digest equals the fresh plan's. A run
   that carries a digest applies only a fresh plan with that digest, held or
   not (else it ends `held` with the new plan). Equal digests mean the same
   commands, values included, as the plan the admin saw.
4. `CapRespected`: removals stay within the cap unless confirmed.
5. `NoRaceError`: a sign-in racing a provisioning run neither errors nor fails the run.
6. `NoStaleApply` (T2): no item of a run is applied after a newer generation started.
7. `NoMissedLeaver` (R2, R5): a plan misses no user who left the scope and has no Sync cause.
8. `SecondRunNoop` (R5): after the plan's user commands apply, planning again gives none.
9. `SyncKeepsLocalCause` (R5): only an admin clears the local disable cause.
10. `CleanupAwaited` (N1): a run that ends `ok` has no deletion whose
    post-commit cleanup (the user's assistant work stopping) is pending or
    failed. The run awaits each cleanup; a failure ends the run `failed`.
11. `NoStaleSignInAdd` (C6, ADR 0043): no sign-in membership add is applied
    after a run generation started later than the generation the step read
    before its Graph read (a run may start between that read and the Graph
    read). The ghost
    compares the current generation with that read, independent of the fence.
    The step reads the generation before Graph and each add checks it under the
    authorization lock.
12. `MembersMatchGraph` (ADR 0043): when every step has ended and the newest
    run applied a plan made from the current Graph after every sign-in step had
    ended, each synced group holds exactly the synced accounts of its Graph members, excluding linked local accounts (ADR 0028).
    A conditional safety property, not eventual healing: `Spec` has no
    fairness and does not guarantee a final run.
13. `SignInAddsOnlyOwn` (C3 no removal, ADR 0043): a sign-in membership write
    never removes a member and adds only the account bound to its own oid.
14. `LinkedAccountsExcluded` (ADR 0028): each synced group contains synced users only.
    This property reads the kernel synced-user set directly, independently of `Resolve`.

`witnesses/LinkedSkipped.cfg` requires a reachable state where one successful run
provisions or converts a normal member while a linked member of the same Graph
group stays local and excluded. TLC must violate `NoLinkedSkippedWitness`;
`check.sh` retains the full trace in `.run/witnesses-LinkedSkipped.log`.

A mutant (`mutants/*.cfg`) breaks one rule, which is the code before a fix or a
missing guard. `check.sh` requires each to fail with its Expected line. A finding
(`findings/*.cfg`) is a property the shipped code does not meet; none is open.

| Mutant | Rule | Caught by |
|---|---|---|
| `NoAuthLock`, `NoAuthLockNoIndex`, `NoReread` | authorization lock, unique index, reread | `NoRaceError`, `OneAccountPerOid` |
| `NoRunLock` | run lock | `OneRunApplies` |
| `NoHold`, `NoDigestCheck` | hold, digest check | `HeldAppliesOnlyConfirmed` |
| `ConfirmNewestHeld`, `KindTargetDigest`, `HoldOnlyConfirm` | T1, C1 before the fix | `AdminSawPlan` |
| `NoAwaitCleanup` | N1 before the fix | `CleanupAwaited` |
| `NoFence` | T2 before the fix | `NoStaleApply` |
| `StaleCacheRead` | R2 before the fix | `NoMissedLeaver` |
| `InactiveIsSyncDisabled`, `LocalLeaverKept` | R5 before the fix | `SecondRunNoop`, `NoMissedLeaver` |
| `SyncClearsLocal` | one disable flag | `SyncKeepsLocalCause` |
| `SignInNoFence` | the sign-in membership step's generation check (ADR 0043) | `NoStaleSignInAdd` |
| `SignInFenceAtRead` | the check compares the generation read before Graph, not the one at the Graph read | `NoStaleSignInAdd` |
| `SignInFenceFirstOnly` | every add checks the generation, not only the first (`Groups2.cfg` bounds) | `NoStaleSignInAdd` |
| `SetMembersNoFence` | a run's `setMembers` item checks the generation (T2 for groups) | `NoStaleApply` |
| `IncludeLinked` | apply-time resolution excludes an account linked after planning (ADR 0028) | `LinkedAccountsExcluded` |

Bound values (read from the code by `check.sh`): `removalCap` is
`max(10, syncedUsers / 10)` (`plan.ts`); run lock namespace 590165
(`runStore.ts`); authorization lock 590161 (`store.ts`). Instances scale
`CapMin` to 1 or 0; `CapDiv` stays 10. `check.sh` also checks these source
statements: the lock SQL, the unique index, the generation table (068), its
increment under `S.transaction`, the check in `applyItem`, the `planDigest`
fields, `options.applyHeld === hash` and the held-or-mismatch branch in `run.ts`, the digest the UI sends, `removeUserWrites` and its returned cleanup, the cleanup await in `run.ts`, `loadKnown` in
a transaction, the planner's use of `syncDisabled` alone, and the kernel
`enable` that removes only `SyncDisabled`. It also checks `Known.linked`, the
planner's linked-account skip and `willExist` filter, the apply-time local-account
filter and bound-join no-op, the run's linked-account report, and the first-sign-in
`createdUser.synced` guard.

Model limits: the sign-in membership step runs only after a plain first Microsoft sign-in creates a synced user (ADR 0043). Links skip it. 2 oids, 4 user ids, 2 runs (3 for `ConfirmNewestHeld`), 1 sign-in,
1 Graph change, 1 admin edit; `Groups.cfg` has 1 oid (the person who signs
in or links), 4 user ids, 2 runs, 1 sign-in, 2 Graph changes and 1 admin edit;
`Groups2.cfg` 1 oid, 2 groups, 2 runs, 1 Graph change; `GroupsFence.cfg` 1 oid,
2 runs, no sign-in, 1 Graph change, a lost lock; `GroupsOids.cfg` 2 oids, 1 run,
1 sign-in, 1 Graph change. Two oids with 2 runs grow past 10 million states, more
than 10 minutes here, so the two-oid claims (own account, no removal) are
checked with 1 run only. A refused first add that must stop the second, and a
sign-in under the schedule off, are not modeled. A profile value (0..2) stands for the name and
work email of the `update`, `provision` and `convert` commands. Groups: one
synced group (two in `Groups2.cfg`), which always exists and starts with no kernel
members; a Graph change adds or removes one member (its members are oids in
scope, `off` included). Only `setMembers` is modeled (computed from the run's
Graph read and the kernel members, the oids resolved to accounts at apply time
in the item's transaction, fenced by the generation, after every user item).
Left out: `createGroup`, `renameGroup`, `deleteGroup` and group names, nested
groups as such (a Graph member is already the transitive set), so C2 (reporting
assigned members that do not end up in the group), N2 (the `group-retired`
binding kind) and C3 for deleted or retired groups are not modeled; local
groups are not modeled. The sign-in membership step (ADR 0043, code
in `server/entraSync/signinGroups.ts`, called from `server/auth/http.ts`
`forward` after COMMIT, alongside `refreshMicrosoftSignIn`) runs after a
sign-in that created the synced account. A link (enabled in `Groups.cfg`, `Groups2.cfg` and
`GroupsOids.cfg`) binds the oid to the active local user holding its work email
when that user has no Microsoft account; it skips the membership step.
The schedule is always on (C14 is not modeled), Entra is always configured, and a kernel refusal or database error
of an add is not modeled (a Graph failure is: it ends the step with no write).
The disabled-user rule of C11 is not modeled: an add needs a live user only.
The cleanup is one step that
succeeds or fails; the 10-second bound, the connection close and the timer
refresh are not modeled. Also left out: the 20-row run history and the last-ok row, Graph paging,
the second `isDeleted` Graph read, email changes by an admin, the sha256 (a
digest is the set of commands), a run killed with its process, and the cache
details of R2: the stale replica is one older copy of the kernel state that a
nondeterministic refresh replaces, and only a plan from it is modeled.
Linked Microsoft accounts are modeled as excluded (ADR 0028). `st.synced`
records synced-user status separately from `st.accts`, the Microsoft bindings.
`SyncUser` reads only live synced accounts; `Linked` identifies live local
accounts with a binding. `PlanItems` plans no join or user update for a linked
oid, and `GroupItems` omits it from `willExist`. `Resolve` excludes a link
made after planning; a join that rereads a bound account leaves it unchanged.
The `Links` constant enables link actions; it does not grant sync membership.
`ExcludeLinked = TRUE` enforces the apply-time filter in every passing instance;
only `IncludeLinked` sets it false. Refusal counts, passwords, sessions and
personal grants remain outside the model. Email-proof reads and publications
are also outside its user/group state; they keep their own generation checks.
`SecondRunNoop` covers enable, disable, update and delete, not joins (a join
can end refused for a reason outside the plan, such as a work email conflict).
`OneRunApplies` does not hold under a lost lock: an overtaken run waits in
`apply` until its next item, so `Fence.cfg` checks `NoStaleApply` instead.

## When source changes

Read every covered diff since the sync commit, including moved implementations
and new writers of the modeled state. Compare the ADRs and code with each
model action. Preserve the bounds and existing properties. If the protocol
changed, update the model and request review from another model family.
Run every instance, witness and mutant. Update source statements and the sync
commit only after the model matches the code. Rerun the complete command and
require exit 0 with `in sync`. A model pass alone does not bind changed code.

Sync commit: `b7021ddf7b8deff813f7eaf3f91a408d68947410`

Re-pinned 2026-11-27 to the first public commit by owner decision. The bound code there is the code at the earlier private sync commit, renamed to Sotai, plus any change made between that commit and the public release; those changes were not re-reviewed against the model.

<!-- coverage:start -->
- `server/entraSync`
- `server/authorization/store.ts`
- `server/authorization/syncUsers.ts`
- `server/authorization/removeUser.ts`
- `server/authorization/admission.ts`
- `server/authorization/microsoftLink.pure.ts`
- `server/authorization/stateLoad.ts`
- `server/authorization/syncGroups.ts`
- `server/authorization/syncCommon.ts`
- `server/auth/signupState.ts`
- `server/authz/users.ts`
- `server/auth/betterAuth.ts`
- `server/auth/microsoftSignIn.ts`
- `server/auth/signupPolicy.ts`
- `server/auth/http.ts`
- `shared/entraSync.ts`
- `web/src/app/admin/access/EntraSyncBlock.tsx`
- `db/migrations/050_better_auth.sql`
- `db/migrations/068_entra_sync_generation.sql`
<!-- coverage:end -->
