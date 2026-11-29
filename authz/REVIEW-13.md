# Review 13 of the authorization spec (delta)

- Commit under review: `d1e4ee0`; base: `f2abcef` ([Review 12](REVIEW-12.md))
- Reviewer: pane `authz-review-11` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-26
- Scope: `git diff f2abcef d1e4ee0 -- authz`; REVIEW-12 blocker B1 and nit N1

## Verdict

**Approve.** 0 blockers, 0 nits.

The new law `synced_provenance_is_fixed` rejects the REVIEW-12 B1
counterexample as a universal law, not only through the closed case. The
current kernel satisfies the law. N1 is fixed with the requested wording.
No kernel, intent or proof file changed.

## What I ran

Bend ran on the dev box in `~/repos/effect-folio-sync-delete` at `d1e4ee0`,
with `BEND_NO_TELEMETRY=1`, one process at a time. I wrote only a temporary
output file in `/tmp` there and removed it. I ran no mutants.

| Command | Exit | Result |
|---|---|---|
| `bend authz/Kernel.bend --check-only` | 0 | `ALL PROOFS CHECK` |
| `bend authz/laws/sync-user-cases.bend` | 0 | `True{}` |
| `bend authz/check-closed.bend` | 0 | `True{}` |
| `bend authz/LAWS.bend --check-only` | 1 | `SOME PROOFS FAIL`, `88 TODOs found`, no other error |
| `grep -h '^law ' authz/laws/*.bend` | | 88 names, 0 duplicates |

## Item 1: B1, provenance law

`synced_provenance_is_fixed` (`laws/admission.bend:19-28`): for a reachable
`s`, any actor, command, time and user `u`, if the command is accepted and
`provenance_target(cmd, u)` is false, then `SyncedUser{u}` after equals
`SyncedUser{u}` before. `provenance_target` (`:12-16`) is true only for
`FirstSignIn{u, ...}` and `DeleteUser{u}`. It calls no kernel helper.

**The B1 counterexample now fails a law.** Mutant: `R.evolve` for
`AddAdmin{v}` also puts `SyncedUser{v}`. Take `s = C.initial()`, which is
reachable. User 3 is a known local user. `Person{1}` `AddAdmin{3}` is
accepted, because the mutant changes replay, not the decision.
`provenance_target(AddAdmin{3}, 3)` is false. Before, `SyncedUser{3}` is
false; after, it is true. The law's conclusion is false, so the mutant
violates the law on a reachable state. Every variant that writes
`SyncedUser{v}` through a command other than the two exemptions fails the
same way, including one that clears an Entra user's flag.

**The two exemptions are closed by other laws.** For `FirstSignIn{u}`,
`first_sign_in_applies_only_authorized_invitation_grants` sets the flag to
the `synced` input. For `DeleteUser{u}`, the deletion frame forbids adding
`SyncedUser{u}`, because it is stale, and cleanup removes it. Only
`SignIn` can submit `FirstSignIn` (`system_actors_have_limited_scope`).

**The current kernel satisfies the law**, by reading. Only two kernel
sites write `SyncedUser`: `Admission.admit` puts `SyncedUser{u}` for the
admitted `u` (`kernel/admission.bend:46`), and `Users.prune` removes it for
the deleted `u` (`kernel/users.bend:22`, through `Users.keep`). Every other mutation names its
relations (`delete_group`, `delete_subtree`, `drop_field`, `set_field`) and
none names `SyncedUser`. `F.put` removes only an identical fact.

**Closed case.** `synced_provenance_stays_fixed_case` is reachable and
`True`. It checks the B1 shape on an admitted local user (6), the
membership update, and that deleting 7 leaves 6 and 4 unchanged. The
author reports that an isolated mutant run makes this case `False`; I did
not repeat that run.

## Item 2: hunt results for this delta

- **Degenerate kernels.** The law has no success obligation. The existing
  acceptance laws still apply, so a kernel that rejects every command does
  not pass.
- **Premises.** The premises are reachability, acceptance and a pure
  command-form test. The closed case gives witnesses.
- **Contradictions.** None. No law requires a command other than the two
  exemptions to change `SyncedUser`. The law has no known-user premise, so
  it also covers unknown and deleted ids, which agrees with
  `deleted_user_is_final`.
- **Readings.** The rows in `reading/admission.md` and
  `reading/sync-user-deletion.md` match the law and the helper. The rule
  92 row in `LAWS-READING.md` names both laws. Counts (88 laws, 84 cases,
  72 revision cases, 86 state laws) match the files.
- **Scope.** Only one law, one helper, one closed case and readings were
  added.

## Item 3: N1

`LAWS-READING.md:136` now says "The spec author did not edit INTENT.md".
Fixed.

## Questions

None.

## Not checked

- No proof run. `synced_provenance_is_fixed`, the strengthened deletion
  frame and the four rule-91 laws have no proofs yet.
- No mutant runs by me. The B1 check is by reasoning.
- No native evaluator parity, database or browser test.
