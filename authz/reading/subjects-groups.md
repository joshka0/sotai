# Subjects and groups

[Reading index](../LAWS-READING.md)

Sources: [subjects](../kernel/subjects.bend),
[delegation](../kernel/delegation.bend), [lifecycle](../kernel/lifecycle.bend),
and [group laws](../laws/subjects-groups.bend).

`active` requires a known, enabled user with neither a sync nor a local
disable flag. An admin can remove only the local cause. Sync can remove
only its own cause; a remaining local disable still denies access. A disabled or deleted user gets no
permission through grants, publication, or links. Their commands also fail.
[First sign-in](admission.md) adds new active users and Everyone membership
through the authenticated SignIn actor, including permitted invitation grants.
An agent intersects its access with that user's current rights.

`everyone` contains each active user dynamically. No command changes its
membership. Local and synced groups can contain users or other groups.
Nested membership follows all group edges with a visited set. A new edge
must not point back to the group being changed. Agents never become members.

An instance admin creates local groups. An appointed manager changes their
members. Only authenticated sync changes direct synced members. When sync
adds or sets a group member, that nested group must also be synced. Local
groups and Everyone are rejected. RemoveMember keeps its previous checks
so sync can remove an old edge. Rule 90 resolves Q48: inserted users must
have SyncedUser provenance from Entra sign-in, Sync provisioning or Sync
conversion (rules 95, 96). A matching email alone cannot make a local
account eligible. Local-group user validation is unchanged.
Sync also creates,
renames, deletes, and atomically sets the members of synced groups. Sync
user commands require SyncedUser; existing-group commands require
SyncedGroup. A new group created by sync must be synced. Admins
appoint and remove managers on any group; this does not give them power to
edit synced membership. Deleting a group removes grants to it, creator
permission, manager appointments, direct members, and references from other
groups. Rename stores its name in the accepted event; the authorization tuple
projection stays the same. Only an instance admin renames/deletes a local
group. An appointed group manager changes members only. Unauthorized membership,
group lifecycle, manager, and creator commands check authority before
group shape, cycle, or sync-status details.

| Definitions | Meaning |
|---|---|
| `active`, `admin`, `group_exists` | Check current user status, active admin status, and group existence. |
| `member_edges`, `nat_member`, `fresh_ids`, `group_hit`, `group_children`, `group_walk`, `member` | Search nested groups; `everyone` uses active status. |
| `contains_group`, `member_cycle` | Detect a nesting path that would close a cycle. |
| `member_valid`, `sync_nested_member`, `membership`, `members_valid` | Validate subjects, Entra users and synced groups on sync add/set, authority, sync ownership, and cycles. Remove keeps the old member validation. |
| `group_fresh`, `manager_change`, `creator_target` | Check fresh group ids and valid appointment/creator targets. |
| `group_edges`, `delete_group` | Replace direct members or remove a group and all its authorization references. |
| `person`, `sync` in lifecycle | Decide account, group, creator-permission, and agent commands. |

| Law | Plain reading |
|---|---|
| `disabled_user` | A disabled user's check denies every action, including public reads. |
| `disabled_person_commands_fail` | Every command by an inactive person is rejected. |
| `groups_never_request` | A group request always denies, even if that group holds grants. |
| `transitive_membership` | Membership in a nested group gives membership in its parent. |
| `reject_group_cycle` | Adding a back edge fails for every actor. |
| `everyone_active_users` | Every active user belongs to `everyone`. |
| `everyone_immutable` | Add/remove membership on `everyone` always fails. |
| `sync_only` | A person cannot change synced members, including an admin or manager. |
| `local_group_authority` | A non-admin person cannot run any of the twelve admin-only account, group-control, or creator commands, with any target or grantee. |
| `membership_authority` | A person without a manager appointment cannot add/remove members. |
| `local_manager_membership_succeeds` | Every active local manager can add/remove any valid acyclic member. |
| `sync_membership_succeeds` | Insertion needs an Entra user or synced group. Removal and deletion use ordinary valid-subject premises. SetMembers validates its own set, including the empty list. |
| `admin_group_and_creator_changes_succeed` | Admins can appoint/remove group managers, grant/revoke creator permission, and rename/delete local groups. |

The native sync adapter removes unknown and deleted user identities from
SetMembers. After a member completes FirstSignIn, the adapter sends the
affected groups again. Sign-in itself does not apply Entra group edges.
The model still rejects unknown membership subjects.

The progress histories create local and synced groups. They exercise
appointments, nesting-related access, atomic member sets, sync-only edits,
and removal of grants after synced-group deletion.

## User cleanup and group metadata

[users.bend](../kernel/users.bend) projects independent disable causes and
user deletion. Delete removes grants, memberships, manager appointments,
creator permission, and owned agent records/grants. Agent ids remain
reserved by revocation markers. A UserDeleted marker also reserves the
deleted identity against a second FirstSignIn. The space directory omits inactive users.
A deleted creator's links fail because the creator is no longer active.

[group-views.bend](../kernel/group-views.bend) exposes `group_names(state,
user)` and `group_info(state, user, group)`. The user id comes from native
authentication. Names are native data; `group_names` returns authorized ids.
Members see their group's identity. Group managers and active admins can
inspect identities they administer, direct member edges, and sync status.
Others receive `GroupNotFound`, including ordinary members. Everyone's
member view derives current active users. Nested edges remain direct edges
in the member list; group membership queries still follow nesting.

| Definitions | Meaning |
|---|---|
| `disable`, `enable`, `owned`, `keep`, `prune`, `reserve_agents`, `delete`, `drop_agent_grants` in users | Preserve disable provenance and remove a deleted user's authority data. |
| `manages_group`, `candidates`, `visible_names`, `group_names` in group-views | Authorize group identities. |
| `members`, `group_info` in group-views | Return direct members and sync status only to managers/admins. |

| Law | Plain reading |
|---|---|
| `user_enable_respects_disable_source` | Admin cannot override sync disable; sync enable succeeds and preserves a local disable. |
| `deleted_user_has_no_authority_records` | No deleted-user grant, membership, appointment, creator, or owned-agent authority record survives. All unaffected existing facts survive; only the user tombstone and revocation markers for previously owned agents may be added. |
| `group_metadata_respects_reader_authority` | Group identity results are exact. Member/sync results exist only for managers/admins and contain exact real members. |

These claims are in [lifecycle invariants](../laws/lifecycle-invariants.bend).
They are open claims, not executed universal proofs.

The [instance-wide admin log](admin-membership-audit.md) separately exposes
logged admin memberships and appointments to all active space managers and
instance admins. This is rule 85's exception for logged admins; it does not
change `group_info`. Rule 87 keeps the actor in these entries, including
Sync; this permits sync status to be inferred from that actor. Entries
carry no original command and never list other group members.
Its assigned membership includes disabled users,
although current permission membership remains gated by `active`.
Promotion can name an active or disabled known user. Rule 86 requires one
promotion entry even when that user's group list is empty.
