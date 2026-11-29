# Review 5: major findings

[Review 5 index](../REVIEW-5.md)

No blocker. Three major findings. In each one the reviewed kernel behaves
correctly. MC1 and MC3 are gaps in the laws: a kernel that violates the
rule still passes every check. MC2 is a gap in the intent: rule 80 does
not do what it says it does.

## MC1. No law limits admin-only commands by non-admin persons (major)

- Where: `laws/subjects-groups.bend:65-74` (`local_group_authority`),
  `laws/admin.bend:41-50`, `laws/lifecycle.bend:42-56`,
  `kernel/lifecycle.bend:26-33`, `LAWS-READING.md:74` (rule 30), `:97`
  (rule 53), `:99` (rule 55)
- Rules: 29, 30, 53, 55 ("Instance admins enable, disable and delete
  users, and add and remove instance admins"; admins "appoint and remove
  group managers ... and grant and revoke `space creator`")
- `local_group_authority` rejects only a non-admin's `CreateGroup`,
  `AppointManager`, `RenameGroup`, and `DeleteGroup`. No law rejects a
  non-admin person's `AddAdmin`, `RemoveAdmin`, `EnableUser`,
  `DisableUser`, `DeleteUser`, `GrantCreator`, `RevokeCreator`, or
  `RemoveManager`. REVIEW-4's MB2 closed this gap for tokens and sync, not
  for persons. The laws that touch these commands are progress claims with
  an admin premise (`admin_user_lifecycle_succeeds`,
  `admin_group_and_creator_changes_succeed`).
- Five mutants survive. Each type-checks (`ALL PROOFS CHECK`), keeps the
  closed cases `True{}`, and keeps `93 TODOs found`:

  | Mutant | Edit in `kernel/lifecycle.bend` | Probe `esc` effect |
  |---|---|---|
  | `personaddadmin` | `AddAdmin` needs no admin | User 4 `AddAdmin{4}`: `100` (was `1`) |
  | `persondelete` | `DeleteUser` needs no admin | User 3 `DeleteUser{4}`: `100` (was `1`) |
  | `personcreator` | `GrantCreator` needs no admin | User 3 `GrantCreator{User{3}}`: `100` (was `1`) |
  | `personenable` | `EnableUser` needs no admin | User 3 `EnableUser{4}`: `100` (was `1`) |
  | `personremovemanager` | `RemoveManager` needs no admin | not probed; no law names it |

- Why every open law stays true under `personaddadmin`: the admin
  progress laws only need more acceptances. `active_admin_always_exists`
  holds with more admins. `disabled_person_commands_fail` needs an
  inactive person. `hidden_and_missing_command_outcomes_agree` quantifies
  only the content `Attempt` forms (`laws/privacy-commands.bend:10-24`).
  `admin_is_not_content_access` holds because a new admin has no grants.
  `grant_needs_manager_or_recovery` judges admin status on the prefix,
  so the escalated user's later recovery grants count as legitimate. No
  audit law names `AddAdmin`. The same argument covers the other four
  mutants. `removal` still guards the last admin.
- Effect: any active user makes themselves an instance admin. They then
  delete users, remove the real admins (not the last one), and give
  themselves any role through admin recovery. Rule 28 records only the
  recovery grant.
- Required change: extend `local_group_authority` (no new law) so that a
  non-admin person's `AddAdmin`, `RemoveAdmin`, `EnableUser`,
  `DisableUser`, `DeleteUser`, `GrantCreator`, `RevokeCreator`, and
  `RemoveManager` never succeed. Name the law in the rule 30, 53 and 55
  rows.

## MC2. An admin can still read silently through a group joined earlier (major, intent gap)

- Where: `kernel/audits.bend:32-37` (`space_entry` group cases),
  `laws/intent-audits.bend:23-40` (`affected_group`, `required_entry`),
  `reading/contradictions.md:45-46`, `reading/audits.md:9-13`
- Rules: 28 ("so reading is never silent"), 74, 80 ("This keeps rule 28:
  an admin never reads silently through a group")
- Rule 80 routes an admin's group change to the spaces where the group
  holds a grant *at that moment*. The kernel and the intent history both
  judge this on the prefix, as written. A group that gets its grant later
  produces no entry anywhere.
- Counterexample (probe `sleeper`, output `[1, 0, 1, 2, 2, 1]`):
  1. In `world()`, manager 2 revokes admin 1's manager grant on space 1.
  2. Admin 1 creates local group 40, appoints themselves manager, and adds
     themselves. Group 40 holds no grant, so no space gets an entry.
  3. Admin 1 removes themselves as manager of group 40. No entry.
  4. Manager 2 makes user 3 a manager of space 1. Manager 3 grants group
     40 viewer on space 1. Neither actor is an admin, so no entry.

  The history is reachable (`1`). Admin 1 cannot read page 3 after step
  2 (`0`) and can read it after step 4 (`1`). Space 1's audit has 2
  entries in `world()` and 2 entries at the end, read by manager 3. Admin
  1 is a member of group 40 (`1`). Manager 3 cannot see group 40's
  members: rule 74 gives member lists only to group managers and admins.
- Variant: a group manager adds the admin's ungranted group into a granted
  group. Rule 80 does not apply, because the actor is not an admin.
- `reading/contradictions.md:45-46` says the routing makes sure "admin
  self-membership cannot silently grant content read". The counterexample
  shows that it can.
- Required change: ask the operator Q41 (see the index). Then encode the
  answer in the kernel routing, `intent-audits.bend`, and the readings.
  Options:
  1. (Recommended) Any accepted event that raises an active admin's
     private role on a node of a space, through a group grant, enters
     that space's audit. Judge it on the prefix and the result. This
     includes MB1's path and the variant, and states rule 28's purpose
     directly. Keep the rule 80 entries.
  2. Show the instance admins who are members of a granted group to the
     managers of that space, for example in `list_grants`.
  3. Accept the gap. Change rule 80's last sentence and the reading so
     that they claim only what the routing gives.

## MC3. No law limits what first sign-in adds (major)

- Where: `laws/admission.bend:21-29`
  (`first_sign_in_applies_only_authorized_invitation_grants`),
  `kernel/admission.bend:45-46` (`admit`), `reading/admission.md:36`
- Rules: 29, 53, 82 ("adds the user as active and as a member of
  `everyone`"), 83
- The law pins the new user's status, `everyone` membership, `SyncedUser`
  flag, and `GrantUser` role on each resource. It says nothing about any
  other fact. The reading says "The command adds no admin or creator
  permission". No law states that.
- Mutant `signinadmin`: `admit` also adds `Fact{Admin, u}`. It
  type-checks, keeps the closed cases `True{}` and `93 TODOs found`. In
  probe `esc`, new user 6 is an admin (`1`; unmutated `0`).
  `active_admin_always_exists` holds with more admins. The audit laws
  route only invitation entries for `FirstSignIn`. No other law names the
  command.
- Effect: every person who signs in for the first time becomes an
  instance admin. The same gap allows a sign-in that adds creator
  permission, group memberships, group manager appointments, or grants to
  other users.
- Required change: add a frame conjunct to the same law (no new law).
  With `for +fact: T.Fact`, a fact is in the result exactly when it is in
  the prefix, except `KnownUser`, `Active`, and `SyncedUser` for `u`, and
  `GrantUser` tuples with subject `u`.
