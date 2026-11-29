# Instance-wide admin membership log

[Reading index](../LAWS-READING.md)

Sources: [kernel collector](../kernel/admin-membership-audit.bend),
[independent intent](../laws/intent-admin-membership.bend),
[law](../laws/admin-membership.bend), and
[closed cases](../laws/admin-log-cases.bend).

Rule 85 replaces rules 80 and 84. One instance-wide log records changes to
admin group membership and manager appointments, regardless of the actor.
It also records every promotion. It needs no self-join provenance, role-gain
test, or content-grant routing. A shadowing grant cannot hide an entry.
Q42-Q44 are void.

`AdminGroupChanged` names the admin and group. It carries membership and
appointment flags before and after the change, plus the original actor. One entry covers both flags for a changed pair. An unchanged pair
has no entry. The collector considers admins designated in either the
prefix or result, including disabled admins. It considers groups from both
snapshots, so deletions retain named removal entries.

Membership includes direct assignments and nesting. Assigned membership
persists while the account is disabled; it does not confer access while
disabled. Everyone still contains only active users. Appointments use their
stored relation, including a disabled appointee. Thus sync, group managers,
and admins all leave named records when they change an admin's membership.
A command that changes only content creates no membership entry.

Rule 86 resolves Q45. Each promotion adds exactly one `AdminPromoted` entry
naming the new admin and listing their groups at that moment. The list can
be empty. The user can be active or disabled. Rule 89 includes every group
where the user is a member or manager. Each `AdminGroupState` records both
actual flags. A manager-only group has member False and manager True; an
appointment does not itself create membership. Repeating AddAdmin for an existing admin is not a
promotion. The genesis bootstrap has no accepted promotion event and its
log is empty.

`events` derives each event's entries from its prefix and result in one
log traversal. Event batches are newest first. Within a batch, admin ids
follow their first appearance in prefix then result facts. Group ids start
with Everyone, then follow prefix and result group facts. Both lists remove
duplicates. Promotion snapshots use this same group order. No later grant,
move, or demotion rewrites an old entry.

`admin_membership_audit(state, request)` returns the whole log to an active
user who is an instance admin or manages any live space. Managing only a
folder or page does not qualify. Tokens, anonymous callers, group subjects,
and other users receive an empty list. Rule 85 makes logged admin
memberships visible to every space manager. It does not change the normal
member-list policy of `group_info` under rule 74. Rule 87 retains the actor,
including Sync. It relaxes rule 74 for the sync status that this actor
reveals in the log. Entries carry no original command or member list.
They cannot disclose other members or nested-group operands through a
stored SetMembers, AddMember, or RemoveMember command. Promotion entries
also retain only the actor beside their admin and group snapshot.

| Definitions | Meaning |
|---|---|
| `walk`, `belongs` | Find assigned membership through a bounded visited-group search. |
| `flag_ids`, `group_ids` | Select designated admins and group ids from both snapshots. |
| `manager`, `same`, `group_changes` | Compare membership and appointment flags and emit changed pairs. |
| `snapshot_groups`, `admin_entries` | Collect promotion snapshots and per-admin entries. |
| `events`, `managed_space`, `reader`, `audit` | Replay log changes and authorize the public view. |
| `assigned_path`, `belongs`, `group_names`, `admin_names`, `snapshots`, `changed`, `pairs`, `users`, `history` in intent-admin-membership | Independently describe expected entries using path witnesses, without kernel log helpers. |
| `space_manager`, `reader` in intent-admin-membership | Independently state active-user reader authority. |

| Law | Plain reading |
|---|---|
| `admin_membership_log_is_exact_and_private` | On reachable states, raw contents equal the independent history and the public view exposes exactly that history only to allowed readers. |

## Closed cases

[admin-log-cases.bend](../laws/admin-log-cases.bend) contributes thirteen cases
to `revision_progress`. The three round-8 cases returned
[False, True, True] on the reviewed kernel, then [True, True, True] after
removing command payloads. The two deletion cases reject the reviewed
mutants that omit prefix groups or prefix admins.

| Case | Required behavior |
|---|---|
| `manager_adds_admin_log_case` | A non-admin group manager adds an admin; the log names both admin and group. |
| `appointment_log_case` | Appointing and removing an admin group manager yields two entries with exact before/after flags. |
| `sync_membership_log_case` | Sync adds and removes an admin through SetMembers; both changes enter the log. |
| `nested_membership_log_case` | Nesting an admin's group creates a named membership change for its containing group. |
| `empty_disabled_promotion_case` | Promoting an inactive known user with no groups adds exactly one entry with an empty list and the original actor. |
| `promotion_snapshot_case` | Promotion of a member snapshots Everyone and their assigned local group. |
| `disabled_admin_membership_case` | Sync membership changes for a disabled admin still enter the log. |
| `appointed_restoration_case` | An admin self-appoints, is demoted, joins as group manager, is restored, and later reads a group-granted page. The promotion snapshot names the group. |
| `admin_log_readers_case` | An admin and a space manager read the same log; editor, token, and anonymous callers receive no entries. |
| `content_creation_has_no_membership_audit_case` | Editor page/folder creation changes neither the space audit nor the shared membership log. |
| `member_list_is_private_case` | Sync sets group 50 to admin 1 and user 4. Space manager 2 sees one admin change with Sync actor, cannot inspect group details, and finds no user 4 in the entry. |
| `group_deletion_logs_removal_case` | Deleting group 40 adds admin 1's removal entry with member True before and False after. |
| `admin_deletion_logs_removals_case` | Deleting admin 4 adds removal entries for Everyone and synced group 50. |

`local` and `joined` build local-group fixtures. `has_group`, `has_change`,
`promotion_has_group`, and `one_empty_promotion` inspect named payloads.
The appointment/demotion/restoration history is built inside its case.
`S.request` constructs authenticated user requests. The combined claim requires
the constructed histories to be reachable.

`actor_names` and `entries_name` inspect every user identity in the reduced
public payload. `synced_admin_change` checks the exact single-entry shape,
including the retained Sync actor. `group_details_hidden` checks the ordinary
group reader denial. `removed_member` finds the exact removal flags and
actor, so a prior membership-add entry cannot satisfy a deletion case.

Rule 89's closed case is
[promotion_includes_manager_only_groups_case](../laws/round9-cases.bend).
It promotes group manager 4 without membership, then removes the appointment.
The snapshot must contain group 40 with member False and manager True;
the later change must record manager True to False.

The `entra_admin` fixture helper marks admin 1's authenticated Entra
provenance in the genesis seed, preserving the rest of the history. The
sync membership and member-list privacy cases use it under rule 90.
Their payload and reader assertions are unchanged.
