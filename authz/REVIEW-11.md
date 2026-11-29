# Review 11 of the authorization spec (delta)

- Commit under review: `7956274`; base: `3cdb97c` (rule 91)
- Reviewer: pane `authz-review-11` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-26
- Scope: `git diff 3cdb97c 7956274 -- authz` against `INTENT.md` rule 91
  (with rules 29, 53, 55, 90) and ADR 0012

## Verdict

**Approve.** 0 blockers, 3 nits, 3 Questions for the operator.

The kernel change is one branch, `kernel/lifecycle.bend:49`. It reuses the
admin guard `D.removal` behind a `SyncedUser` check, and the shared replay
`Users.delete`. The four new laws pin acceptance, rejection, equal effects
and finality from independent predicates. Each law with a premise has a
reachable witness in the closed cases. I found no degenerate kernel that
passes the new laws, no contradiction with an existing law, and no change
outside rule 91. The Questions concern native identity mapping and audit.
Their answers do not change the kernel as written.

## What I ran

Bend ran on the dev box in `~/repos/effect-folio-sync-delete` at `7956274`,
with `BEND_NO_TELEMETRY=1`, one process at a time. I created and edited no
file on the dev box except a temporary output file in `/tmp`, which I
removed. I ran no mutants, because that needs edited kernel files.

| Command | Exit | Result |
|---|---|---|
| `bend authz/Kernel.bend --check-only` | 0 | `ALL PROOFS CHECK` |
| `bend authz/laws/sync-user-cases.bend` | 0 | `True{}` |
| `bend authz/check-closed.bend` | 0 | `True{}` |
| `bend authz/LAWS.bend --check-only` | 1 | `SOME PROOFS FAIL`, `87 TODOs found`, no other error |
| `grep -h '^law ' authz/laws/*.bend` | | 87 names, 0 duplicates |
| `git diff --stat 3cdb97c 7956274` | | no change to `INTENT.md`, `PROOF.bend`, `proof/` |

The failure-first claim in `REVISION-11.md` holds by reading: at `3cdb97c`,
Sync `DeleteUser` falls to `case other` in `sync` and returns `Forbidden`.
So `sync_deletes_removable_user_case` is `False` there.

## Item 1: kernel against rule 91

`sync` at `kernel/lifecycle.bend:49` is
`D.valid_then(F.flag(xs, T.SyncedUser{}, u), D.removal(xs, u))`.
`D.removal` (`kernel/delegation.bend:65`) requires `KnownUser` and rejects
`D.last_admin` with `LastAdmin`. Person `DeleteUser` (`:29`) calls the same
`D.removal` after its admin check. `R.evolve` maps `DeleteUser` to
`Users.delete(xs, u)` for every actor (`kernel/replay.bend:91`). So the two
snapshots are equal by construction, and the logs keep the real actor.

| Rule 91 clause | Kernel | Law |
|---|---|---|
| Sync may delete a `SyncedUser` | `:49` | `sync_user_deletion_succeeds` |
| Same as admin delete | shared `D.removal`, `Users.delete` | `sync_user_deletion_matches_admin`, `deleted_user_has_no_authority_records` |
| Removes grants, memberships, agent access | `Users.keep`, `reserve_agents` | `deleted_user_has_no_authority_records`, closed case 5 |
| Final | admission rejects `UserDeleted`; enable needs `KnownUser` | `deleted_user_is_final` |
| Not the last active admin (rule 29) | `D.last_admin` | `sync_user_deletion_rejects_protected_targets` |
| Never a local account | `SyncedUser` check | `sync_user_deletion_rejects_protected_targets`, `system_actors_have_limited_scope` |
| Enable/disable unchanged | `:47-48` unchanged | unchanged laws |

`masked` (`kernel/commands.bend:93`) keeps a `Permit` and only rewrites a
rejection reason. Closed case 4 shows that the exact `LastAdmin` reason
reaches Sync.

## Item 2: hunt results

1. **Degenerate kernels.** A kernel that rejects every Sync deletion fails
   `sync_user_deletion_succeeds`. Its premise holds on `C.initial()` for
   user 4 (closed case 1). A kernel that rejects disabled targets fails the
   same law, which has no active premise. A kernel that accepts without
   effect fails `sync_user_deletion_matches_admin` (tombstone and
   `KnownUser` conjuncts) and `deleted_user_has_no_authority_records`.
   A replay that splits by actor fails `same_facts`.
2. **Premises.** `succeeds`, `matches_admin` and `is_final` have reachable
   witnesses in closed cases 1, 5 and 6. `rejects_protected_targets` has
   no premise beyond reachability. Every helper is defined in code:
   `P.last_admin` (`laws/intent-predicates.bend:71`), `S.same_facts`
   (`laws/support.bend:122`). `P.another_admin` matches `T.Admin{}` facts;
   `D.other_admin` uses `F.same_relation`. They agree.
3. **Malformed and deleted targets.** `DeleteUser{0}`: no seed or admission
   creates `SyncedUser{0}` (`kernel/seed.bend:17`), so the protected law
   rejects it. A deleted user loses `SyncedUser` under the cleanup law, and
   only `FirstSignIn` adds `SyncedUser`, which `is_final` rejects. So a
   repeated Sync deletion is rejected by the protected law. No command
   removes a `UserDeleted` fact: `delete_group`, `delete_subtree` and
   `F.drop_field` filter by named relations only (`kernel/mutations.bend`).
4. **Contradictions.** None found. The `¬SyncedUser` half of
   `rejects_protected_targets` repeats `system_actors_have_limited_scope`
   for `DeleteUser`; the two agree. `user_enable_respects_disable_source`
   needs `SyncedUser`, which a deleted user no longer has. The first
   sign-in law already rejects deleted identities. `active_admin_always_exists`
   still holds because Sync uses the same guard.
5. **Audit side effects.** The admin membership log is a state diff over
   every event with its actor (`kernel/admin-membership-audit.bend:56-61`),
   and its intent twin is generic too. A Sync deletion of an admin
   therefore logs `actor = Sync`. The space audit has no `DeleteUser`
   entry for either actor (`laws/intent-audits.bend:16-20`).
6. **Scope.** Only the Sync branch, `sync_allowed`, and `sync_target`
   changed in code. Person decisions, enable, disable and replay are
   unchanged.
7. **Readings.** Each law row in `reading/sync-user-deletion.md` matches its
   law body. The counts in `LAWS-READING.md`, `reading/progress.md` and
   `reading/verification.md` (87 laws, 83 cases, 71 revision cases, 85 state
   laws) match the files. The citation `R73/91` at
   `laws/lifecycle-invariants.bend:31` is correct: rule 73 lists deletion
   effects.

## Nits

- **N1. No frame law for user deletion (inherited).**
  `deleted_user_has_no_authority_records`
  (`laws/lifecycle-invariants.bend:78`) says what must go. No law says what
  must stay, or that only `UserDeleted{u}` and `AgentRevoked` for owned
  agents are added. `sync_user_deletion_matches_admin` ties Sync to admin,
  so the gap is shared. Counterexample: change `Users.delete` to also drop
  every `GrantUser` fact on any resource where `u` had a grant. Only the
  closed case `sync_deletion_effects_match_admin_case` (user 3 keeps
  `Edit` on 3) catches it; I found no universal law that does. The gap
  predates this revision, and rule 91 now gives the power to a second
  actor. Suggestion: add a frame conjunct like the one in
  `first_sign_in_applies_only_authorized_invitation_grants`.
- **N2. The "removed in Entra" trigger is not listed as a native
  obligation.** Rule 91 starts "for a user that is removed in Entra". The
  model lets Sync delete any synced user at any time, also an active Entra
  user. That is correct for an authorization model that cannot see Entra.
  But `reading/sync-user-deletion.md:5-10` and `LAWS-READING.md:129-131`
  do not say that the native sync must send `DeleteUser` only for users
  removed in Entra. Add one sentence.
- **N3. Unrelated text removed.** The diff deletes
  "The entry files import topic modules. State laws require reachability;
  closed histories check their own reachability." from `LAWS-READING.md`
  (old lines 27-28). The state-law half survives at
  `reading/verification.md:44`. The closed-history half is now nowhere.
  Restore it or move it.

## Questions

- **Q1. Mixed identity.** Rule 91 says the sync may delete "a user who
  signed in through Entra" and "never deletes a local email-and-password
  account". Which wins for one account that has both, for example a local
  account that later links Entra SSO? The model sets `SyncedUser` only at
  first sign-in (`kernel/admission.bend`), so the answer belongs to the
  native identity mapping, not the kernel.
- **Q2. Deletion audit.** ADR 0012 says removal is audited (actor, time,
  target id). No rule in `INTENT.md` asks for a user-deletion audit entry,
  and the model writes one only when the deleted user is an admin (admin
  membership log). Must the model show every user deletion, by admin or
  by Sync, in an audit that admins read?
- **Q3. Disable or delete on Entra removal.** Rule 53 says the sync
  disables a user removed in Entra; rule 91 says it may delete. ADR 0012
  keeps disabling as the default. Which does the sync do by default, and
  does a delete need a prior disable or a delay? The model permits all of
  these, so this is native policy.

## Not checked

- No proof run: `REVISION-11.md` lists the expected proof repairs
  (`proof/admission-scope.bend`, `proof/admin-step.bend`) and the four new
  laws have no proofs.
- No mutant runs, no native evaluator parity, no database or browser test.
