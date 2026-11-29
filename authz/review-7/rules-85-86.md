# Review 7: rules 85-86 and REVIEW-6 status

[Review 7 index](../REVIEW-7.md)

## Rule 85: the shared log

I read `kernel/admin-membership-audit.bend` against each clause of rule 85.

| Rule 85 clause | Where the kernel does it | Evidence |
|---|---|---|
| One instance-wide log | `events(state)` walks the whole history; `audit` takes no space argument. | Code reading. |
| Every change to an admin's group memberships | `group_changes` compares `belongs(old, g, u)` with `belongs(next, g, u)` for every admin and every group in the prefix or the result. `belongs` follows nesting. | `nested_membership_log_case`; probe `dg` (group deletion), `du` (user deletion), `en` (disable and enable change `everyone`). |
| Every change to an admin's manager appointments | The same comparison on the `GroupManager` fact. | `appointment_log_case`. |
| By any actor | The collector looks at the accepted fact change, not at the actor. | Manager (`manager_adds_admin_log_case`), sync (`sync_membership_log_case`), admin (`appointment_log_case`). |
| Each promotion with the user's groups | `admin_entries` adds `AdminPromoted` when the `Admin` fact is absent in the prefix and present in the result. `snapshot_groups` lists groups where `belongs` holds. | `promotion_snapshot_case`, `appointed_restoration_case`, probe `demote`. |
| Each entry names the admin and the group | `AdminGroupChanged{admin, group, ...}`; `AdminPromoted{admin, groups, ...}`. | Code reading. MJ1 is about extra content in the same entry. |
| Every space manager and every instance admin can read | `reader`: an active user who is an admin or who has `Manage` on a live space. | `admin_log_readers_case`; probe view lengths. |

The set of admins is every user with an `Admin` fact in the prefix or the
result. This includes disabled admins, which is wider than rule 85 needs
and keeps the log complete when an admin is re-enabled. Assigned membership
counts while the user is disabled; `everyone` counts only while active.
Both choices follow rule 6 and the reading.

## Rule 86: one promotion entry

- `AddAdmin` is the only command that adds an `Admin` fact. `evolve` did
  not change. `sign_in_has_no_extra_authority_case` shows that
  `FirstSignIn` adds no `Admin` fact.
- `AddAdmin{u}` names one user, so one event makes at most one
  `AdminPromoted` entry. `AddAdmin` on a current admin makes none.
- The snapshot can be empty (`empty_disabled_promotion_case`: user 5 is
  known but not active, so it is not in `everyone` and has no groups).
- Genesis is not a promotion. The genesis seed cannot hold membership or
  manager facts (`seed_fact` accepts only `KnownUser`, `SyncedGroup`,
  `SyncedUser`, `SyncDisabled` and `LocalDisabled`). So the bootstrap
  admin starts in `everyone` only, and no group membership exists that the
  log could have missed.

## Kernel against intent

The intent projection (`laws/intent-admin-membership.bend`) imports no
kernel log helper. I compared the two by hand and by probe.

- Membership: the kernel walks from `g` and stops at a visited group that
  has a `MemberUser` fact for `u`. The intent looks for any `MemberUser`
  fact `(h, u)` with `contains_group(g, h)`. Both use the same frontier
  function and the same fuel, so a group within reach of one is within
  reach of the other.
- Order: both list admins by first appearance in prefix then result, and
  groups as `everyone` then prefix then result groups, with duplicates
  removed.
- Reader: the kernel requires a live space and passes the request's `now`
  and link. The intent uses no alive test, `now = 0` and no link. A link
  gives viewer only, so it cannot change `Manage`. Space deletion removes
  every grant on the space, so `Manage` on a deleted space is false in
  both. Probe `dsp` (manager 2 deletes the only space) gives reader false
  for user 2 in both.
- Probe rows 2-8: the kernel and intent raw logs are equal, and the view
  lengths for users 1-4 are equal, on every history. The `nest` history
  is not reachable (adding `everyone` as a member is rejected), so I do
  not count it as evidence.

## No rule-80 or rule-84 routing is left

- `kernel/group-exposure-audit.bend`, `laws/intent-group-exposure.bend`
  and `reading/group-exposure-audit.md` are deleted.
- `kernel/audits.bend` `space_entry` has only `Grant`, `CreateSpace` and
  `DeleteResource` branches. The `AddMember`, `RemoveMember`,
  `SetMembers`, `AppointManager`, `RemoveManager` and `DeleteGroup`
  branches are gone. `group_admin` and `group_granted_in` are gone.
- `laws/intent-audits.bend` `required_entry` lost the same branches and
  `affected_group`.
- `grep` for `exposure`, `self_join`, `self_appointed`, `KGE` and `IGE`
  in `kernel/`, `laws/` and `reading/` finds only `kernel/exposure.bend`
  (the rule-66 move test, unrelated), the history name `self_joined` in
  `laws/round6-cases.bend`, and readings that state the supersession.
- `LAWS-READING.md:122,126` mark rows 80 and 84 as superseded.
- The four old routing cases are removed from `laws/round6-cases.bend`.
  `group_admin_audit_case` now expects four space entries and two log
  entries. Both numbers are correct under rule 85.

## REVIEW-6 status

| Finding | Status at `7ddec3f` | Evidence |
|---|---|---|
| mn1 (new pages and folders counted as rule-84 gains) | Fixed. The gain test is deleted. | `content_creation_has_no_membership_audit_case` creates a page and a folder after `late_grant()`; the space audit stays at 2 and the log length does not change. It passes. |
| mn2 (no closed case for the appointment path) | Fixed. The provenance code it tested is deleted. The same history is now `appointed_restoration_case`, which requires the restored admin's promotion snapshot to name group 40. | The case passes. REVIEW-6's `genoappoint` mutant has no target in this commit. |
| MD1, MD2, mn3, Q42-Q44 | Void under rule 85, as the brief says. Rule 85 records changes by any actor and promotion snapshots, which covers the mn3 histories (`collusion`, `demote`). | `manager_adds_admin_log_case`, `appointed_restoration_case`, probe `demote`. |
