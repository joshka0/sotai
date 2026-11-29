# Review 8: findings

[Review 8 index](../REVIEW-8.md)

All three findings are minor. Probe output rows refer to
[reproduce](reproduce.md). `world()` is the shared fixture in
`laws/progress-cases.bend:15`: admin 1, space 1 with managers 1 and 2,
editor 3, folder 2, page 3, synced user 4, synced group 50.

## mn1. The sync can hand synced membership to a local group (minor)

- Where: `kernel/lifecycle.bend:44-45` (sync `SetMembers` and `AddMember`),
  `kernel/delegation.bend:68-72` (`member_valid` accepts any existing
  group, also a local group and `everyone`),
  `laws/actor-scope.bend:59-69` (`sync_target` checks only the outer
  group), `reading/subjects-groups.md:22-23`
- Rules: 7, 6, 55
- Rule 7: "Groups synced from Entra are changed only by the sync.
  Instance admins and group managers cannot edit their members."
- Counterexample (probe row `p1`, output `[1, 1, 0, 1, 0, 1, 1]`):
  1. `world()`. Admin 1 creates local group 40 and appoints user 2 as its
     manager.
  2. `Sync` applies `AddMember{50, Group{40}}`. Accepted (`1`).
  3. User 3 is not in group 50 (`0`).
  4. User 2 applies `AddMember{40, User{3}}`. Accepted. The history is
     reachable (`1`).
  5. User 3 is now a member of synced group 50 (`1`). Every grant to group
     50 now reaches user 3.
  6. User 2 cannot add user 3 to group 50 directly (`0`). The nested local
     group is the only path.
  7. Separately, `Sync` applies `AddMember{50, Group{0}}`. Accepted and
     reachable (`1`). Every active user, local accounts included, is now
     in group 50 (`1`). An admin who enables a local user changes group
     50.
- No law rejects this. `sync_only` and `membership_authority` constrain
  persons only. `system_actors_have_limited_scope` checks that the outer
  group is synced, not the member. The reading says "Only authenticated
  sync changes synced members", which is false for the effective
  membership.
- Severity: minor. The sync is a trusted system actor. A correct adapter
  mirrors Entra, and Entra cannot name a Sotai local group. But the kernel
  is the authority boundary, and this input moves control of a synced
  group to a local group manager.
- Proposed fix: when the actor is `Sync`, accept a `Group{h}` member in
  `AddMember` and `SetMembers` only when `h` is a synced group. This also
  rejects `everyone` (group 0 is never synced). Add the condition to
  `system_actors_have_limited_scope`, or add a law: on every reachable
  state, each `MemberGroup` edge out of a synced group points to a synced
  group. Keep `RemoveMember` as it is, so the sync can remove an old edge.
  Q48 asks whether user members must be synced users too.

## mn2. A cross-space move takes an admin's grant out of its audit (minor)

- Where: `kernel/audits.bend:12-17` (`space_entry` routes by the prefix
  location only), `kernel/authority.bend:35-36` (`move` allows any valid
  destination, also in another space), `kernel/exposure.bend:33-35`
- Rules: 28, 56, 52
- Rule 28: every admin grant to themselves "is recorded in an audit log
  that the space's managers can read, so reading is never silent".
- Counterexample (probe row `p2`, output `[1, 1, 0, 1, 4, 0, 3, 1]`):
  1. `world()`. Admin 1 gives `space creator` to user 3. User 3 creates
     space 4 and manages it.
  2. Admin 1 applies `Grant{2, User{1}, viewer}`. Space 1's audit records
     it. Admin 1 then revokes their own manager grant on space 1.
  3. Admin 1 can read folder 2 (`1`) and cannot read space 1 (`0`).
  4. User 3 (editor in space 1, manager of space 4) applies
     `MoveResource{2, 4}`. No user or anonymous subject gains read, so an
     editor move is accepted. The history is reachable (`1`).
  5. Admin 1 reads page 3 (`1`). Folder 2 is now in space 4 (`4`).
  6. Space 4's audit, read by its manager 3, has no entry (`0`). Space 1's
     audit still has its three entries (`3`), but user 2 no longer manages
     that content.
  7. `list_grants` on folder 2 for user 3 shows the admin's grant (`1`).
     So the grant is visible, but no audit names it.
- INTENT does not say whether moves may cross spaces, or which audit an
  old admin grant belongs to after a move. Rule 52 only says that grants
  move with the item.
- Severity: minor. The read is not fully silent, because the destination
  managers can list grants. But nothing tells them to look.
- Proposed fix: ask Q47. Recommended answer: an accepted move whose source
  and destination are in different spaces writes `AuditEntry{actor,
  MoveResource{r, d}}` to both spaces. Add the same case to
  `required_entry` in `laws/intent-audits.bend:16-21`, and add a closed
  case with the history above.

## mn3. A promotion snapshot omits manager-only groups (minor)

- Where: `kernel/admin-membership-audit.bend:32-35` (`snapshot_groups`
  keeps a group only when `belongs`), the same filter in
  `laws/intent-admin-membership.bend:31-36`, `kernel/types.bend:177-178`,
  `reading/admin-membership-audit.md:31-33`
- Rules: 85, 86
- Rule 85 logs every change to an admin's memberships and manager
  appointments. Rule 86 lists "the groups the user is in" at promotion.
  An appointment made before the promotion is therefore never logged.
- Counterexample (probe row `p3`, output `[7001, 1402, 2]`):
  1. `world()`. Admin 1 creates local group 40 and appoints user 4 as its
     manager. User 4 is not a member.
  2. Admin 1 promotes user 4. The snapshot lists only `everyone` (code
     `2`: group 0, member, not manager). Group 40 is absent.
  3. Admin 1 removes the appointment. The log now shows group 40 with
     manager `True` before and `False` after (code `1402`). The reader
     never saw an entry that made user 4 a manager.
- Effect: `AdminGroupState.member` is `True` in every snapshot, so the
  field carries no information. The log history is not consistent with
  itself. No silent read results: to read through group 40, user 4 must
  join it, and that join is logged.
- Severity: minor. The spec follows the words of rule 86.
- Proposed fix: ask Q49. Recommended answer: keep a group in the snapshot
  when the user is a member or a manager, with the real `member` flag.
  The alternative is to remove the `member` field. Change both projections
  and add a closed case with the history above.
