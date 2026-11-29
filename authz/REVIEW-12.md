# Review 12 of the authorization spec (delta)

- Commit under review: `039d5a3`; base: `b225b5d` ([Review 11](REVIEW-11.md)),
  with intent commit `4ffa7c4` (rules 92-94)
- Reviewer: pane `authz-review-11` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-26
- Scope: `git diff b225b5d 039d5a3 -- authz`; REVIEW-11 nits N1-N3; rules
  92-94

## Verdict

**Changes requested.** 1 blocker, 1 nit.

N1, N2 and N3 are fixed. The new frame conjunct catches the REVIEW-11
counterexample, and it holds for the current kernel. Rules 93 and 94 are
correctly mapped to native obligations. Rule 92 is not: no law keeps
`SyncedUser` fixed after first sign-in, so a kernel can turn a local
account into a sync-deletable one and still pass every law (B1).

## What I ran

Bend ran on the dev box in `~/repos/effect-folio-sync-delete` at `039d5a3`,
with `BEND_NO_TELEMETRY=1`, one process at a time. I wrote only a temporary
output file in `/tmp` there and removed it. I ran no mutants, because that
needs edited kernel files.

| Command | Exit | Result |
|---|---|---|
| `bend authz/Kernel.bend --check-only` | 0 | `ALL PROOFS CHECK` |
| `bend authz/laws/sync-user-cases.bend` | 0 | `True{}` |
| `bend authz/check-closed.bend` | 0 | `True{}` |
| `bend authz/LAWS.bend --check-only` | 1 | `SOME PROOFS FAIL`, `87 TODOs found`, no other error |
| `grep -h '^law ' authz/laws/*.bend` | | 87 names, 0 duplicates |

The diff changes no kernel file, no closed case, no `PROOF.bend` or
`proof/` file. `INTENT.md` changes only in `4ffa7c4` (rules 92-94).

## Item 1: N1, the deletion frame

`deleted_user_has_no_authority_records`
(`laws/lifecycle-invariants.bend:84-92`) now states, for every fact `f`,
with `before = R.snapshot(s)` and `after` the snapshot after the deletion:

- (A) `f` in `after` implies `f` is not stale, and `f` was in `before` or
  `deletion_added_fact(before, u, f)`;
- (B) `f` in `before` and not stale implies `f` in `after`.

**The REVIEW-11 counterexample fails.** Let `Users.delete` also drop
`Fact{GrantUser, r, v, rank}` for a user `v ≠ u` on a resource `r` where
`u` had a grant. That fact is in `before`. `stale_user_fact` matches
`GrantUser` only when `who = u`, so the fact is not stale. (B) then
requires it in `after`, and the mutant removed it. A reachable witness
exists: take `before_deletion()` (`laws/sync-user-cases.bend:38`), where
user 4 has `Grant{1, User{4}, 3}` and deletion of user 4 is accepted
(closed case 5), and append `Person{1}` `Grant{1, User{3}, 2}`. An
instance admin may grant any role to any user (rule 56), and this does
not change the deletion guard. The law rejects the mutant on that state.
No closed case contains this state, so this check is by reasoning. The
mirror mutant, which adds any other fact, fails (A).

**The current kernel satisfies the law**, by reading:

- `Users.prune` keeps exactly the facts where `Users.keep` is true.
  `keep` is the negation of `stale_user_fact`, term by term
  (`kernel/users.bend:19-24`, `laws/lifecycle-invariants.bend:71-76`). The
  two `owned` helpers agree: `F.field` returns the subject field
  (`kernel/facts.bend:63-67`).
- `reserve_agents` adds `Fact{AgentRevoked, a, 0, 0}` only for an
  `AgentOwner` fact with owner `u` in `before`. That is the second form of
  `deletion_added_fact`.
- `F.put` of `UserDeleted{u}` removes only an identical fact, then adds it
  back. That is the first form.
- No allowed marker is stale, so (A) and (B) do not conflict.

The removed `survives` premise is now the left side of (A), so no old
obligation is weaker. The proof follow-up in `REVISION-12.md` is correct:
`proof/delete-user.bend` proves the old signature and must change.

## Item 2: N2, N3, rules 93 and 94

- **N2** is fixed in `reading/sync-user-deletion.md:10-12` and in the rule
  94 row of `LAWS-READING.md`. The text matches rule 94.
- **N3** is fixed: `LAWS-READING.md:26-27` restores the sentence word for
  word.
- **Rule 93** needs no model entry; the row and
  `reading/sync-user-deletion.md:29-31` say so and name the native audit.
- **Rule 94** adds no kernel condition. The kernel requires neither a prior
  disable nor a delay; closed case 1 deletes an active user.

## Item 3: hunt results for this delta

- **Degenerate kernels.** The frame closes the "deletes other records"
  class for user deletion. See B1 for provenance.
- **Premises.** The changed law has no new premise. Its witness is closed
  case 5.
- **Contradictions.** (B) and `sync_user_deletion_matches_admin` agree,
  because both actors share `Users.delete`. (B) forbids the model from
  removing a deleted user's link facts. That agrees with rule 73: links
  stop working through the creator check, and ADR 0012's link deletion is
  native.
- **Readings.** The new rows in `reading/subjects-groups.md` and
  `reading/sync-user-deletion.md` match the law. The rule 92 row does not;
  see B1.
- **Scope.** Only one law body and readings changed.

## Blockers

- **B1. Rule 92 provenance is not a law.** Rule 92 says an account is
  synced only when its first sign-in was through Entra, and a local
  account that later links Entra stays local. The rule 92 row in
  `LAWS-READING.md` maps it to
  `first_sign_in_applies_only_authorized_invitation_grants` only. That
  law fixes `SyncedUser` at the moment of admission. No law says that any
  later accepted command keeps `SyncedUser{u}` unchanged. `grep SyncedUser
  laws/*.bend` finds only admission, scope targets, premises, and the
  deletion frame.

  Counterexample (by reading; not executed): change `R.evolve` so that
  `AddAdmin{v}` also puts `Fact{SyncedUser, v, 0, 0}`. Admin 1 promotes
  local user 3 in `C.initial()`. Now `F.flag(SyncedUser, 3)` is true, so
  `sync_target` and `sync_user_deletion_rejects_protected_targets` permit
  Sync `DeleteUser{3}`, and the kernel accepts it. That violates rules 91
  and 92. I found no universal law that rejects this kernel:
  `admin_user_lifecycle_succeeds` and `admin_group_and_creator_changes_succeed`
  constrain acceptance, not this effect. A closed case may catch it by
  chance; none was written for it.

  Required change: add one reachable-state law, for example
  `synced_provenance_is_fixed`: for every accepted command other than
  `FirstSignIn{u, ...}` and `DeleteUser{u}`,
  `S.bool_same(F.flag(after, T.SyncedUser{}, u), F.flag(before, T.SyncedUser{}, u))`.
  Admission and the deletion frame already pin those two commands. Then
  map rule 92 to the new law in `LAWS-READING.md` and in the deletion
  reading. The kernel needs no change.

## Nits

- **N1. Stale sentence.** `LAWS-READING.md:136` still says "INTENT.md is
  unchanged". Rules 92-94 were added in this cycle (by the operator, not
  the spec author). Say "The spec author did not edit INTENT.md", as
  REVIEW-10 asked earlier.

## Questions

None. Rules 92-94 answer REVIEW-11 Q1-Q3.

## Not checked

- No proof run; the strengthened frame and the four rule-91 laws have no
  proof yet.
- No mutant runs; the B1 counterexample and the N1 check are by reading.
- No native evaluator parity, database or browser test.
