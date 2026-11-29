# Review 7: findings

[Review 7 index](../REVIEW-7.md)

## MJ1. Log entries carry the whole command and leak member lists (major)

- Where: `kernel/types.bend:181-182` (`command: Command` in
  `AdminGroupChanged` and `AdminPromoted`),
  `kernel/admin-membership-audit.bend:43,50`,
  `laws/intent-admin-membership.bend:47,54`,
  `reading/admin-membership-audit.md:16-18,48-50`,
  `reading/subjects-groups.md:104-107`, `LAWS-READING.md:116`
- Rules: 74, 85 (also 28)
- Rule 85 says that each entry names the admin and the group. It makes
  the admin's group membership visible to every space manager. Rule 74
  still holds for everything else: member lists and sync status of a
  group are visible only to its managers and to instance admins.
- The kernel stores the original `Command` in each entry. Some commands
  carry more than the admin's own membership:
  - `SetMembers{g, members}` lists every member of `g`.
  - `AddMember{g, Group{h}}` and `RemoveMember{g, Group{h}}` show that
    group `h` is nested in `g`.
- The intent projection copies the same `cmd`, so the exact-content law
  holds. The law does not catch the leak. `group_metadata_respects_reader_authority`
  constrains only `group_info`, so no law contradicts the log either.
- Counterexample (probe `leak`, output row 1 `[1, 0, 0, 9999, 1, 4]`):
  1. Start from `world()`: admin 1, space 1 with managers 1 and 2, user 4
     (synced, no grants), synced group 50.
  2. `Sync` applies `SetMembers{50, [User{1}, User{4}]}`. Accepted.
  3. User 2 is not an admin and does not manage group 50.
     `group_info(s, 2, 50)` returns `GroupNotFound`.
  4. `admin_membership_audit(s, request(2))` returns one entry for admin
     1 and group 50. Its command names users `1` and `4`.
  5. User 2 now knows that user 4 is a member of group 50. User 4 is not
     an admin, so rule 85 does not open this fact.
- The readings say the opposite: "It does not change the normal
  member-list policy of `group_info` under rule 74"
  (`reading/admin-membership-audit.md:49-50`), and "rule 85 separately
  exposes logged admin memberships" (`LAWS-READING.md:116`). Both are
  true of `group_info` only. Through the log, the reader gets more.
- Severity: major. The spec decides rule 74 differently from INTENT for
  every space manager. It is not a blocker: the leak shows group
  membership and nesting, not content, and it needs a sync batch or a
  nested-group edit that touches an admin.
- Proposed fix: remove `command` from both entry constructors. The
  admin, the group and the four flags describe each change in full. The
  `AdminPromoted` command is always `AddAdmin{u}`, so dropping it loses
  nothing. Update both projections and the three readings. Add the
  closed case from the index (required change 2).
- The `actor` field leaks less: an actor `Sync{}` shows that the group
  is synced, which is sync status under rule 74. Rule 85 requires changes
  "by any actor" to be recorded, but does not say that the entry names
  the actor. I ask this as Q46 in the index rather than require a change.

## mn1. Removal entries from group and user deletion have no closed case (minor)

- Where: `kernel/admin-membership-audit.bend:26-27` (`group_ids` reads
  groups from the prefix and the result), `:58` (admins from the prefix
  and the result), `laws/admin-log-cases.bend` (no deletion case)
- Rule: 85 ("every change to an instance admin's group memberships and
  group manager appointments")
- The reading says that "deletions retain named removal entries"
  (`reading/admin-membership-audit.md:19-21`). The kernel does this
  correctly. The executable evidence does not show it:
  - Mutant `M1_groups_next_only` reads group ids from the result only.
    After `DeleteGroup{40}`, admin 1 gets no removal entry for group 40.
  - Mutant `M2_admins_next_only` reads admin ids from the result only.
    After `DeleteUser{4}` of admin 4, no removal entries appear for
    groups 0 and 50.
- Both mutants type-check and keep `check-closed.bend` at `True{}`. Only
  the open law `admin_membership_log_is_exact_and_private` rejects them.
  Probe rows 3 and 4 show the difference: under M1 the kernel log for
  `dg` lacks `[1, 40, 1, 0, 0, 0]`, and under M2 the kernel log for `du`
  lacks `[4, 0, 1, 0, 0, 0]` and `[4, 50, 1, 0, 0, 0]`. See
  [reproduce](reproduce.md).
- Proposed fix: add two closed cases to `laws/admin-log-cases.bend` and
  to `revision_progress`:
  1. `joined()`, then admin 1 applies `DeleteGroup{40}`. Require an entry
     for admin 1 and group 40 with member `False` and was-member `True`.
  2. `world()`, admin 1 applies `AddAdmin{4}`, sync applies
     `AddMember{50, User{4}}`, admin 1 applies `DeleteUser{4}`. Require
     removal entries for admin 4 with groups 0 and 50.
