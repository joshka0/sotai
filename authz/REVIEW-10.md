# Review 10 of the authorization spec (delta)

- Commit under review: `399a2b5`; base: `b2d52d5` ([Review 9](REVIEW-9.md))
- Reviewer: pane `authz-review-10` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-19
- Scope: `git diff b2d52d5 399a2b5 -- authz`; REVIEW-9 blocker B1 and nits
  N1, N2

## Verdict

**Approve.** 0 blockers, 0 majors, 1 nit (optional).

The fix applies the four required changes under B1 exactly. The probe from
REVIEW-9 now finds witnesses for the restored premise, and the law again
claims sync `RemoveMember`, `SetMembers{g, []}` and `DeleteGroup`. Sync
`AddMember` of a non-Entra user stays unclaimed, and the kernel rejects it.
The kernel, `INTENT.md` and all other laws are unchanged. The gate passes,
and the laws parse with exactly 83 open claims.

## What I ran

One `bend` process ran at a time, with `BEND_NO_TELEMETRY=1`. No native
build ran. Bend rejects an import path that contains `.herdr`, so I ran a
`git archive` copy of `399a2b5` in the session scratchpad. `diff -r` showed
that the copy equals the worktree, except for the untracked brief.

| Command on `399a2b5` | Result |
|---|---|
| `bend Kernel.bend --check-only` | `ALL PROOFS CHECK` |
| `bend check-closed.bend` | `True{}` |
| `bend LAWS.bend --check-only` | `SOME PROOFS FAIL`, `83 TODOs found`, no other error |
| `grep -h "^law " laws/*.bend` | 83 law names, 0 duplicates |
| `bend probe10.bend` | see item 2 |

## Item 1: the four B1 changes

The diff touches four files: `laws/command-progress.bend` (2 lines),
`LAWS-READING.md` (3 lines), `reading/progress.md` and
`reading/subjects-groups.md`. No kernel file and no other law file changed.

1. **Premise restored.** `laws/command-progress.bend:74` is again
   `for -member_valid: {P.member_valid(R.snapshot(s), who) == True{} : Bool}`.
   This is the exact text that REVIEW-9 required. Applied.
2. **Only insertion is guarded.** The first conjunct at
   `laws/command-progress.bend:77` is
   `S.implies(P.sync_member_valid(R.snapshot(s), who), S.succeeds(K.apply(s, T.Sync{}, T.AddMember{g, who}, at)))`.
   This is the exact required text. `S.implies(p, q)` is `Bool.not(p) || q`
   (`laws/support.bend:13`). `P.sync_member_valid` is `member_valid` and
   `nested_member_allowed` (`laws/intent-predicates.bend:19-20`), so the
   `AddMember` claim equals the `e4494db` claim. Applied.
3. **Other conjuncts unguarded.** The `RemoveMember`, `SetMembers` and
   `DeleteGroup` conjuncts have no guard. `set_valid` still uses the new
   `P.members_valid`, which uses `sync_member_valid` per element and
   returns `True{}` for `Nil{}` (`laws/intent-predicates.bend:27-30`).
   Applied.
4. **Readings.** `reading/subjects-groups.md:65` says that insertion needs
   an Entra user or a synced group, and that removal and deletion use
   ordinary valid-subject premises. The rule 7 row (`LAWS-READING.md:44`)
   and the rule 90 row (`LAWS-READING.md:127`) say the same. Applied.

N1 and N2 from REVIEW-9 are also fixed. `LAWS-READING.md:133` says "The
spec author did not edit INTENT.md". `reading/progress.md:179` and `:198`
now say that each case fails on its REVIEW-9 mutants, with a link.

## Item 2: the probe on `399a2b5`

`probe10.bend` uses the REVIEW-9 state
`Genesis{1n, [2n, 3n, 4n], [KnownUser 5, SyncedGroup 50]}`. This is the
progress fixture without its `SyncedUser 4` fact. For group 50 and
`at = 0`, it evaluates the law's premises and the exact law body of
`399a2b5`. Its witness counts use subject ids below 100.

```text
[1n, 6n, 0n, 1n, 1n, 1n, 1n, 0n, 0n, 1n, 1n, 1n]
```

| Position | Expression | Value |
|---|---|---|
| 1 | `K.reachable(state)` | 1 |
| 2 | witnesses of `member_valid` and not `member_cycle` | 6 |
| 3 | witnesses of `sync_member_valid` and not `member_cycle` | 0 |
| 4 | all premises hold for `who = User{3}`, `members = []` | 1 |
| 5 | law body for `User{3}` | 1 |
| 6 | all premises hold for `who = Group{0}` (`everyone`), `members = []` | 1 |
| 7 | law body for `Group{0}` | 1 |
| 8 | `sync_member_valid(User{3})` | 0 |
| 9 | sync `AddMember{50, User{3}}` succeeds | 0 |
| 10 | sync `RemoveMember{50, User{3}}` succeeds | 1 |
| 11 | sync `SetMembers{50, []}` succeeds | 1 |
| 12 | sync `DeleteGroup{50}` succeeds | 1 |

The restored premise has 6 witnesses in a reachable state. For each of the
witnesses `User{3}` and `Group{0}`, all premises hold and the body is
`True{}`. The law therefore claims `RemoveMember`, `SetMembers{50, []}`
and `DeleteGroup{50}`, and the kernel accepts all three. The guard is
false for local user 3, so the `AddMember` conjunct is true without a
claim, and the kernel rejects that command. B1 is fixed.

## Item 3: nothing else changed meaning

- The law diff is the two lines in items 1.1 and 1.2. The `AddMember`
  claim is the `e4494db` claim (item 1.2). The `RemoveMember`,
  `SetMembers` and `DeleteGroup` claims now have the same `member_valid`
  premise as on `c6da2c2`, with the `members_valid` that rule 90 needs.
- The reading edits change only the rows and sentences that B1, N1 and N2
  named.
- The gate passes and the laws parse (table above).

### Nit

- **N3 (optional).** `reading/subjects-groups.md:65` says that "removal and
  deletion use ordinary valid-subject premises". `DeleteGroup{g}` uses no
  subject: its only premises are that the state is reachable and that the
  group is synced. A more exact text is "Removal needs a valid subject.
  Deletion needs only a synced group." Also, the edited lines in
  `reading/progress.md:179` and `:198` are not rewrapped. Neither point
  changes meaning, and neither blocks the freeze.

## Reproduce

```sh
export BEND_NO_TELEMETRY=1
git archive 399a2b5 authz | tar -x -C "$SCRATCH/new"
cd "$SCRATCH/new/authz"
bend Kernel.bend --check-only; bend check-closed.bend; bend LAWS.bend --check-only
bend probe10.bend
```

`probe10.bend` imports `Kernel.bend`, `kernel/types.bend`,
`kernel/facts.bend`, `kernel/replay.bend`, `laws/intent-predicates.bend` and
`laws/support.bend`. `body(who)` is the law body of
`laws/command-progress.bend:77` with `s` set to the state, `g = 50n`,
`members = []` and `at = 0n`. `premises(who)` is the `synced`,
`member_valid`, `acyclic` and `set_valid` premises. `wit_old` and `wit_new`
count `User{k}` and `Group{k}` for `k < 100` as in REVIEW-9. `main` returns
the twelve values of the table, with `True{}` as `1n`.
