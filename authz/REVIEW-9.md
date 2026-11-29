# Review 9 of the authorization spec (delta)

- Commit under review: `e4494db`; base: `c6da2c2` (approved in
  [Review 8](REVIEW-8.md))
- Reviewer: pane `authz-review-9` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-19
- Scope: `git diff c6da2c2 e4494db -- authz`; INTENT rules 7, 88, 89, 90

## Verdict

**Revise.** 1 blocker, 0 majors, 2 nits.

All three REVIEW-8 findings and rule 90 are fixed as their rules say. Each
fix has a closed case that fails without it. The gate passes and the laws
parse. One law outside the fixes changed meaning: the rule 90 premise in
`sync_membership_succeeds` also narrows the claims for `RemoveMember`,
`SetMembers` and `DeleteGroup`. In a reachable state the law now claims
nothing at all, although the kernel accepts all four commands.

## What I ran

One `bend` process ran at a time, with `BEND_NO_TELEMETRY=1`. Bend 2.0.36
has no `--jobs` or `--threads` option. No native build ran. Bend rejects an
import path that contains `.herdr`, so I ran `git archive` copies of both
commits in the session scratchpad. `diff -r` showed that the `e4494db` copy
equals the worktree, except for the untracked brief.

| Command on `e4494db` | Result |
|---|---|
| `bend Kernel.bend --check-only` | `ALL PROOFS CHECK` |
| `bend check-closed.bend` | `True{}` (77 cases) |
| `bend LAWS.bend --check-only` | `SOME PROOFS FAIL`, `83 TODOs found`, no other error |
| `grep -h "^law " laws/*.bend` | 83 law names, 0 duplicates |
| `bend r9.bend` (the 4 round-9 cases) | `[True{}, True{}, True{}, True{}]` |

`round9-cases.bend` does not compile on `c6da2c2`, because the
`MovedAdminGrants` constructor does not exist there. I therefore built one
mutant per fix on `e4494db`. Each mutant restores the old behavior or a
plausible wrong variant. The runner prints the four cases in this order:
sync nesting, cross-space move, promotion snapshot, Entra users.

| Mutant | Edit | Runner | Gate |
|---|---|---|---|
| mn1_groups | `sync_nested_member`: `case T.Group{g}: True{}` | `[F, T, T, T]` | `False{}` |
| r90_users | `sync_nested_member`: `case T.User{u}: True{}` | `[T, T, T, F]` | `False{}` |
| r90_add_only | `members_valid` drops `sync_nested_member(xs, h)` | `[F, T, T, F]` | `False{}` |
| mn2_none | `move_entries` condition is `False{}` | `[T, F, T, T]` | `False{}` |
| mn2_both | also route to the source space | `[T, F, T, T]` | `False{}` |
| mn2_samespace | drop `source != destination` | `[T, F, T, T]` | `False{}` |
| mn2_rootonly | `Tree.beneath(xs, item, r)` becomes `Nat.is_eq(item, r)` | `[T, F, T, T]` | `False{}` |
| mn2_anyuser | drop the `Admin` flag filter | `[T, F, T, T]` | `False{}` |
| mn3_old | the `c6da2c2` line of `snapshot_groups` | `[T, T, F, T]` | `False{}` |
| mn3_flag | include manager-only groups, but `member: True{}` | `[T, T, F, T]` | `False{}` |

Each case fails only on its own mutants. `mn3_old` is the exact old kernel
line. `mn1_groups` plus `r90_users` together equal the old sync check.

## Item 1: the fixes

- **mn1, rule 7.** `kernel/delegation.bend:75-90` adds
  `sync_nested_member`. Sync `AddMember` and `SetMembers` accept a group
  member only when it is synced, so `everyone` and local groups are
  rejected. `RemoveMember` keeps the old checks (`add` is `False`).
  `SetMembers` is sync-only (`kernel/lifecycle.bend:44`), so the new
  condition in `members_valid` does not reach local groups. The law side
  is independent: `sync_target` in `laws/actor-scope.bend:70-77` now
  requires `nested_member_allowed`, and `system_actors_have_limited_scope`
  uses it. Fixed.
- **mn2, rule 88.** `kernel/audits.bend:24-38` writes `MovedAdminGrants`
  to the destination audit only, and only when source and destination
  differ. The entry is always written, also with an empty grant list. It
  names every direct `GrantUser` tuple on the moved root or below whose
  user has the `Admin` flag. The independent `expected_move` in
  `laws/intent-audits.bend:28-41` gives the same routing and payload. The
  normal reader policy gives the entry to the destination's managers. The
  case checks the exact payload, the unchanged source audit, no entry for
  a same-space move, and no entry for an outsider. Fixed.
- **mn3, rule 89.** `snapshot_groups` keeps a group when the user is a
  member or a manager and records both real flags. `snapshots` in
  `laws/intent-admin-membership.bend:31-36` matches. Fixed.
- **Rule 90.** `sync_nested_member` requires `SyncedUser` for a user
  member on sync add and set. The flag comes only from an Entra
  `FirstSignIn`, so a local account with the same email stays out. The
  case covers a mixed set, removal of a local user, and a local manager
  adding that user to a local group. Fixed.

The two older sync-log cases now use the `entra_admin` fixture. The diff
changes only their start state; the payload and reader checks are the same.

## Item 2: what else moved

The kernel diff is limited to the four fixes and the new `AuditEntry`
constructor. `snapshot_groups` and `move_entries` have no other callers.
`P.members_valid` is used only by `sync_membership_succeeds`. The new
import of `actor-scope.bend` into `intent-predicates.bend` makes no cycle.

### B1: `sync_membership_succeeds` lost claims outside rule 90

`laws/command-progress.bend:74` changed the shared premise from
`P.member_valid` to `P.sync_member_valid`. That premise guards one
conjunction of four commands. Rule 90 restricts only insertion, but the
narrower premise now also guards `RemoveMember`, `SetMembers` and
`DeleteGroup`:

- The law no longer claims that sync can remove a valid non-Entra member,
  `everyone` or a local group. `reading/subjects-groups.md` says that
  `RemoveMember` keeps its old checks "so sync can remove an old edge".
  Only one closed case now says so, for user 3.
- When a synced group is the only synced group and no `SyncedUser`
  exists, no `who` satisfies the premise. The law is then vacuous for that
  state, so it claims neither `SetMembers{g, []}` nor `DeleteGroup{g}`.

Probe (`probe9.bend` in the `e4494db` copy). The state is
`Genesis{1n, [2n, 3n, 4n], [KnownUser 5, SyncedGroup 50]}`, the progress
fixture without its `SyncedUser 4` fact. For subject ids below 100, it
counts the subjects that satisfy the old premise and the new premise for
group 50. Then it applies sync `DeleteGroup{50n}`,
`RemoveMember{50n, User{3n}}` and `RemoveMember{50n, Group{0n}}`.

```text
[1n, 6n, 0n, 1n, 1n, 1n]
```

The state is reachable. The old premise has 6 witnesses and the new one
has 0. The kernel accepts all three commands, but no law claims them.

Required change, in `laws/command-progress.bend:66-77`:

1. Restore `for -member_valid: {P.member_valid(R.snapshot(s), who) == True{} : Bool}`.
2. Guard only the insertion:
   `S.implies(P.sync_member_valid(R.snapshot(s), who), S.succeeds(K.apply(s, T.Sync{}, T.AddMember{g, who}, at)))`.
3. Keep the `RemoveMember`, `SetMembers` and `DeleteGroup` conjuncts
   without that guard. Keep `set_valid` with the new `members_valid`: the
   empty list always satisfies it.
4. Update the `sync_membership_succeeds` row in
   `reading/subjects-groups.md:65` and the rule 7 and rule 90 rows in
   `LAWS-READING.md`. Say that insertion needs an Entra user or a synced
   group, and that removal and deletion need only a valid subject.

### Readings

The other reading edits describe the new behavior and keep the old
meanings. `LAWS-READING.md` drops two orientation sentences about
`Kernel.bend` forwarding and about intent-map rows. This loses no rule
meaning.

- **N1.** `LAWS-READING.md:133` says "INTENT.md is unchanged". The operator
  added rules 88-90 in `8504805` and `b2a4e13`. Write "The spec author did
  not edit INTENT.md", as before.
- **N2.** `reading/progress.md:179` and `:198` say that the round-9 cases
  returned False before the fixes. On `c6da2c2` the file does not compile.
  Say that each case fails on a mutant that restores the old behavior, and
  name the mutants or link this review.

## Item 3: gate

The closed gate prints `True{}` with 77 cases. The laws parse with exactly
83 open claims and no other error. The 83 law names are unique.

## Reproduce

```sh
export BEND_NO_TELEMETRY=1
git archive e4494db authz | tar -x -C "$SCRATCH/new"
cd "$SCRATCH/new/authz"
bend Kernel.bend --check-only; bend check-closed.bend; bend LAWS.bend --check-only
```

`r9.bend` imports `./laws/round9-cases.bend as R` and returns the list of the
four `R.*_case()` results. For each mutant, copy the tree, make the one
exact replacement from the table, then run `bend r9.bend` and
`bend check-closed.bend`.

`probe9.bend` imports `Kernel.bend`, `kernel/types.bend`,
`kernel/replay.bend`, `laws/intent-predicates.bend` and `laws/support.bend`.
`wit_old` and `wit_new` count `User{k}` and `Group{k}` for `k < 100` that
pass `P.member_valid` or `P.sync_member_valid` and not `P.member_cycle(xs, 50n, _)`.
`main` returns reachability, both counts and the three `S.succeeds` results.
