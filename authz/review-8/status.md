# Review 8: REVIEW-7 status, rule 87, changes since 7ddec3f

[Review 8 index](../REVIEW-8.md)

## REVIEW-7 MJ1: log entries leaked member lists

Status: **fixed**.

- `kernel/types.bend:180-182`: `AdminGroupChanged` holds the admin, the
  group, four flags and the actor. `AdminPromoted` holds the admin, the
  group snapshot and the actor. Neither has a `Command` field. A
  `SetMembers` list or a nested-group operand cannot reach a reader.
- `grep -n command kernel/admin-membership-audit.bend
  laws/intent-admin-membership.bend` finds nothing.
- `git diff 7ddec3f -- kernel laws` shows that both projections lost only
  the `cmd` argument and the constructor field. Selection, order, and
  reader policy did not change.
- The new case `member_list_is_private_case` replays the REVIEW-7
  counterexample. Sync sets group 50 to `[User{1}, User{4}]`. The case
  needs `group_info(s, 2, 50) = GroupNotFound`, exactly one entry
  `AdminGroupChanged{1, 50, False, True, False, False, Sync}`, and no
  user 4 in any id field. It returns `True{}` in `round8.bend`.
- I did not rerun the author's failure-first run on the old commit: the
  case does not type-check against the old constructors. The type change
  is enough evidence that no payload remains.

## REVIEW-7 mn1: removal entries had no closed case

Status: **fixed**.

- `group_deletion_logs_removal_case` and
  `admin_deletion_logs_removals_case` are in `laws/admin-log-cases.bend:117-123`
  and in `main`. Both return `True{}`.
- I applied the two REVIEW-7 mutants to a fresh copy each:

| Mutant | Edit in `kernel/admin-membership-audit.bend` | `round8.bend` | `check-closed.bend` |
|---|---|---|---|
| M1_groups_next_only | `group_ids` reads `Groups.candidates(next)` only | `[True, False, True]` | `False{}` |
| M2_admins_next_only | `events` reads `flag_ids(next, T.Admin{})` only | `[True, True, False]` | `False{}` |

- `removed_member` matches the exact flags `True, False, False, False`
  and the actor `Person{1}`. An earlier add entry cannot satisfy it.

## Rule 87

| Rule 87 part | Spec | Checked by |
|---|---|---|
| Each entry names the actor, also the Entra sync | `actor: Actor` in both constructors; `Sync{}` kept | `synced_admin_change` pattern requires `T.Sync{}`; law `admin_membership_log_is_exact_and_private` compares the actor through the independent history |
| Readers may learn that a group is synced; rule 74 relaxed for this fact in this log only | `group_info` is unchanged; only the log carries `Sync{}` | `group_metadata_respects_reader_authority` still holds for `group_info`; `group_details_hidden` in the new case |
| An entry never lists other members | No member list and no command in either type | Type definition; `entries_name` checks every user id field |

`AdminPromoted.groups` lists the new admin's own groups, not members of
those groups. A `Token{a}` actor names an agent id. Rule 79 limits rule 77
to commands and recipient validation, and rule 87 names the actor, so I
do not count that as a finding.

The readings match: `reading/admin-membership-audit.md:44-54`,
`reading/state.md`, `reading/subjects-groups.md`,
`reading/contradictions.md`, and the rule 74 and 87 rows of
`LAWS-READING.md`. Each says that the actor stays, that sync status may be
inferred from it, and that no entry lists other members.

## Changes since 7ddec3f

`git diff 7ddec3f --stat -- authz` lists 21 files. Apart from the archived
review 7 files and REVISION-8.md, the changes are:

- `kernel/types.bend`, `kernel/admin-membership-audit.bend`,
  `laws/intent-admin-membership.bend`: the `command` removal above.
- `laws/admin-log-cases.bend`: three new cases and their helpers.
- `laws/admin-membership.bend`, `Kernel.bend`: comments only.
- `INTENT.md`: rule 87 added by the operator's answer commit `888a530`.
  The spec commit `bfea2df` does not touch it.
- Readings: counts (70 to 73 cases, 58 to 61 revision cases), rule 87
  text, and the moved case table. The counts match the files: 12 original
  cases plus 61 revision cases.

I found no new problem in these changes. The new findings in
[findings](findings.md) are in code that did not change in this round.
