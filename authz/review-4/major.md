# Review 4: major findings

[Review 4 index](../REVIEW-4.md)

No blocker remains. Two major findings remain.

## MB1. An admin reads private content silently through a self-managed group (major)

- Where: `kernel/audits.bend:11-15` (`space_entry`),
  `laws/intent-audits.bend:14-19` (`required_entry`),
  `kernel/lifecycle.bend:17-18,25` (`manager_change`, `AppointManager`),
  `kernel/commands.bend:28` (`AddMember`)
- Rules: 23, 27, 28 ("so reading is never silent"), 56; enabled by 8, 55
- Rules 8 and 55 let an admin appoint any user, also themselves, as a
  group manager. A group manager adds members. The space audit and the
  intent history include only admin `Grant`, admin `CreateSpace`, and
  `DeleteResource`. Neither includes `AppointManager` or `AddMember`.
- Counterexample (probe `pa`, output `[1, 0, 1, 2, 2, 2]`):
  1. In `world()`, manager 2 revokes admin 1's manager grant on space 1.
  2. Admin 1 creates local group 40 and appoints manager 2.
  3. Manager 2 grants group 40 viewer on space 1.
  4. Admin 1 appoints themselves manager of group 40.
  5. Admin 1 adds themselves to group 40.
  The history is reachable (`1`). Admin 1 cannot read page 3 before step 4
  (`0`) and can read it after step 5 (`1`). Manager 2's audit of space 1
  has 2 entries before and after (`2`, `2`). The intent history also has
  2 entries (`2`). So the spec and its laws agree that this read is silent.
- The same path works with any existing local group that holds a grant.
  Synced groups are safe: `SyncOnly` blocks the membership step.
- `space_audit_contents_are_exact` makes the audit exact against the
  intent history. That law now pins this silent behavior as correct.
- Required change: ask the operator Q37, then encode the answer. Options:
  1. (Recommended) An accepted command by an active admin that raises
     the admin's own private role on any live node of a space enters that
     space's audit. Judge it on the prefix and the result, as
     `Exposure.widens` does for moves. Keep the existing grant, create, and
     delete entries. This states rule 28's purpose directly and covers
     future paths.
  2. Reject an admin's `AppointManager` or `AddMember` that names the
     admin, when the group holds a grant. This is narrower and leaves a
     second account as a path.
  3. Accept the gap and narrow rule 28 to direct grants.

## MB2. No law limits administrative commands by tokens and sync (major)

- Where: `laws/agents.bend:51-59` (`agent_cannot_administer`),
  `kernel/commands.bend:54`, `kernel/lifecycle.bend:49`,
  `LAWS-READING.md:75` (rule 33 row)
- Rules: 33 ("never ... act as instance admin"), 48, 53, 55
- `agent_cannot_administer` rejects only `AddAdmin`, `RemoveAdmin`,
  `GrantCreator{User}`, `CreateGroup`, and `AppointManager` for tokens.
  No law rejects a token's `EnableUser`, `DisableUser`, `DeleteUser`,
  `RemoveManager`, `RevokeCreator`, `RenameGroup`, `DeleteGroup`,
  `SetMembers`, `CreateAgent`, `EditAgent`, or `RevokeAgent`. No law
  rejects any command by `Sync` outside its rule 53/55 set. Laws that
  mention `Sync` are all progress claims. The reviewed kernel rejects all
  of these (`case other: T.Reject{T.Forbidden{}}`); only the spec does
  not require it.
- Mutant `tokenadmin`: `token_decision` passes `DisableUser`,
  `DeleteUser`, and `RevokeAgent` to `Life.person` with the owner's id.
  Result: `ALL PROOFS CHECK`, closed cases `True{}`, `91 TODOs found`.
  Every open law still holds. `active_admin_always_exists` holds because
  `removal` still guards the last admin. The agent audit laws hold
  because both the kernel and the intent history accept a revocation by
  any actor.
- Mutant `syncadmin`: `Life.sync` permits `AddAdmin` and `DeleteUser`.
  Same three results, and no open law fails.
- Effect of the mutants: an admin's token deletes or disables users and
  revokes other users' agents. The sync service creates instance admins.
  The rule 33 row in `LAWS-READING.md` claims coverage that the laws do
  not give.
- Required change:
  1. Tokens: every command outside `CreateFolder`, `CreatePage`,
     `CreateLink`, `RevokeLink`, `DeleteResource`, `MoveResource`,
     `CreateSpace`, `AddMember`, and `RemoveMember` is rejected. Extend
     `agent_cannot_administer`, or replace its first conjunct.
  2. Sync: every command outside `CreateGroup`, `RenameGroup`,
     `DeleteGroup`, `SetMembers`, `AddMember`, `RemoveMember`,
     `EnableUser`, and `DisableUser` is rejected. One new law keeps the
     count at 92 or 93, below the 95 ceiling.
  3. Correct the rule 33 row to name the new claim.
