# Review 5: status of REVIEW-4 findings

[Review 5 index](../REVIEW-5.md)

I checked each finding against `4d52d42` with my own runs. I did not use
the author's report as evidence. Probe source and mutant edits are in
[reproduce](reproduce.md). The probe output is in the order of `main`:
`[mb1, mn12, mn3, mn4, mb2, esc, sleeper]`.

| Finding | Status | Evidence I ran |
|---|---|---|
| MB1 silent admin read through a self-managed group | Fixed for that path | Probe `mb1` repeats REVIEW-4 probe `pa`: `[1, 0, 1, 2, 4, 4]`. The history is reachable. Admin 1 reads page 3 only after the group steps. Manager 2's audit of space 1 grows from 2 to 4 entries (`AppointManager`, `AddMember`). The intent history also has 4. `group_admin_audit_case` passes. A related path is still silent: see MC2. |
| MB2 token and sync actor scope | Fixed | Mutant `tokenadmin` (token `DeleteUser` and `RevokeAgent` go to `Life.person` with the owner id): closed cases stay `True{}`, but the law body of `agent_cannot_administer` at `world()` is false (`mb2` = `[1, 1, 0, 1]`; token 1 revokes agent 2). Mutant `syncadmin` (sync `AddAdmin`): closed cases `False{}` (`actor_scope_case`), and the `system_actors_have_limited_scope` body is false (`mb2` = `[1, 1, 1, 0]`). The rule 33 row now names both laws. Persons still have the gap: see MC1. |
| mn1 manager cannot revoke a foreign-agent grant | Fixed by rule 81 | Probe `mn12` positions 1-3: `[1, 1, 100]`. Manager 4 sees `Fact{GrantAgent, 3, 2, 3}` and revokes it. `foreign_agent_revoke_case` passes. `reading/commands-admin.md:18-20` now says what the law says. |
| mn2 revoked agent's grants stay listed | Fixed | Probe `mn12` positions 4-6: `[1, 0, 2]`. After owner 2 revokes agent 2, manager 4's grant list has no agent tuple. Owner revoke of the gone tuple is `Invalid`. `grant_keys_are_unique` now states the invariant; `revoked_agent_cleanup_case` passes. |
| mn3 no user can join after genesis | Fixed by rules 82-83 | `FirstSignIn` by `SignIn` exists. Probe `mn3`: `[2, 100, 2]`. Sync `SetMembers` that names user 6 is `Invalid` before user 6 signs in, and accepted after. The six admission cases pass. The first output shows a new interface gap: see mn2 of this review. |
| mn4 rule 78 move denial reason | Fixed | Mutant `widencode` (widening rejection returns `Cycle`): closed cases stay `True{}`, but the new second conjunct of `moves_do_not_widen_without_manager`, evaluated at REVIEW-4's `hidden()` history, is false. Probe `mn4`: unmutated `[1, 1]`, mutant `[4, 0]`. |
| mn5 two progress paths | Fixed | Mutant `creatorgroup` (only `CreatorGroup{0}` counts): closed cases `False{}` (`group_creator_case`). Mutant `tokenrevokelink` (a token never revokes): closed cases `False{}` (`token_link_revoke_case`). `everyone_space_creator` now takes `P.creates_space`; `authorized_link_revocation_succeeds` has a token conjunct. |

## Required changes of REVIEW-4

1. Q37 is answered by rule 80. The kernel routes admin group changes
   (`kernel/audits.bend:32-37`) and `laws/intent-audits.bend:35-40` states
   them independently. Done.
2. Token and sync claims exist and the rule 33 row is corrected. Done.
3. Q38 and Q39 are answered by rules 81-82. mn2 is fixed. Done.
4. The reason and progress conjuncts exist. Done.

## Independence of the new intent helpers

- `intent-admission.bend` does not import `kernel/admission.bend` or
  `kernel/admission-audit.bend`. `grant_allowed` uses `V.can(Manage)` and
  `V.visible`; the kernel's `can_give` uses `private_role` and
  `user_role`. On a reachable prefix they select the same entries: a
  `Manage` check equals `private_role == manager`, because `public_role`
  is at most viewer, and `V.visible` for a user equals
  `alive && (read || space && admin)`.
- `intent-audits.bend` routes nested groups with `affected_group`, which
  checks `node_kind(space) == 2 && beneath(space, r)`. The kernel uses
  `space_of(r) == space`. These agree for grants on live content, and
  group grants on deleted content are pruned.
- `actor-scope.bend` lists command forms by constructor only and does not
  call `token_decision` or `Life.sync`.
