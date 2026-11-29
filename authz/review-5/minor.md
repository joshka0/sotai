# Review 5: minor findings

[Review 5 index](../REVIEW-5.md)

Each finding has a proposed fix. None needs an operator decision.

## mn1. Sync scope is limited by command form, not by target (minor)

- Where: `laws/admission.bend:12-18` (`system_actors_have_limited_scope`),
  `laws/actor-scope.bend:18-28` (`sync_allowed`),
  `kernel/lifecycle.bend:39-49` (`sync`)
- Rules: 7, 8, 53, 55, 62, 70
- The new law allows sync every `DisableUser`, `EnableUser`,
  `SetMembers`, `AddMember`, `RemoveMember`, `RenameGroup`, and
  `DeleteGroup`, whatever the target. The kernel limits these to synced
  users and synced groups. No law requires that.
- Mutant `syncdisablelocal`: sync `DisableUser` needs no `SyncedUser`.
  Probe `esc`: sync disables local user 3 (`100`; unmutated `2`).
  Mutant `syncsetlocal`: sync `SetMembers` also accepts a local group.
  Both type-check, keep the closed cases `True{}` and `93 TODOs found`.
  `sync_only` and `local_group_authority` constrain persons only;
  `sync_membership_succeeds` and `user_enable_respects_disable_source`
  are progress claims with a synced premise.
- Effect: the Entra sync can disable local accounts or rewrite the
  members of a group that a local manager owns. Rule 55 gives sync only
  synced groups; rule 8 gives local groups to their managers.
- Proposed fix: extend `system_actors_have_limited_scope`. Sync user
  commands need `SyncedUser` on the target. Sync group commands need
  `SyncedGroup` on the target.

## mn2. A synced group that names a user who has not signed in cannot sync (minor)

- Where: `kernel/lifecycle.bend:44` (`SetMembers`),
  `kernel/delegation.bend:68-72,86-89` (`member_valid`, `members_valid`),
  `reading/admission.md`, `reading/subjects-groups.md:23-25`
- Rules: 55 ("sets their members"), 82
- Sync `SetMembers` needs `KnownUser` for every member. A user becomes
  known only at `FirstSignIn`. So one Entra member who never signed in
  makes the whole `SetMembers` `Invalid`. Probe `mn3`: `[2, 100, 2]`.
  Group 50 with users 4 and 6 is rejected before user 6 signs in and
  accepted after. A deleted identity has the same effect.
- The behavior is safe: no access is given. But neither a law nor a
  reading says what the native sync adapter must do. Without that, every
  Entra group with one member who never signed in stays unsynced.
- Proposed fix: state the native obligation in `reading/admission.md` and
  `reading/subjects-groups.md`. The adapter drops unknown and deleted
  identities from `SetMembers`, and sends the group again after a member's
  `FirstSignIn`. If the operator wants a new synced user to get their
  Entra groups in the same step as sign-in, that is a new Question.
