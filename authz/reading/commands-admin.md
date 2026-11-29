# Commands and administration

[Reading index](../LAWS-READING.md)

Sources: [commands](../kernel/commands.bend),
[delegation](../kernel/delegation.bend), [authority](../kernel/authority.bend),
[lifecycle](../kernel/lifecycle.bend), [command progress](../laws/command-progress.bend),
[admin laws](../laws/admin.bend), and [lifecycle laws](../laws/lifecycle.bend).

`decision` first requires an active person or live token with an active
owner. Sync and SignIn are separate trusted actors. The [admission reading](admission.md)
states their complete command limits and the new user transition. Rejected commands use `command_targets` for hidden-target masking. Both
move endpoints and every create/edit agent scope root participate. The
privacy law independently enumerates those command forms in `Attempt`.
Grant authority is checked before recipient/role validation, so an
unauthorized caller cannot probe existing tuples.

A resource manager can revoke every existing grant, including a foreign
agent grant. Granting to an agent still requires owner/admin recipient
visibility. A foreign agent with no existing grant remains NotFound. An
admin can grant and revoke any role to a user or group on any live space
(rule 108). On folders/pages, the admin needs manager like anyone (rule 109).
Admin status gives read on every live resource and no other content right
(rule 105). It exposes each space's name and manager metadata. The
[access matrix reading](access-matrix.md) states the details and batches.
It permits space creation/deletion, user/admin lifecycle, group-manager
appointments, creator-permission changes, and revocation of any agent.
It does not let an admin edit another user's agent ceiling. The extended
local_group_authority law denies all twelve admin-only account/group/creator
command forms to every non-admin person, including arbitrary recipients.

Accepted admin grants, admin space creations, and admin resource deletions
enter the affected space audit. Every space deletion also enters it,
including deletion by a content manager. Events retain their prefix
location. Group membership changes, manager appointments, and promotions
use the [instance-wide admin log](admin-membership-audit.md) under rules
85-87. The [audit reading](audits.md) states the other routing and readers.

Admins can enable/disable/delete known users and add/remove admins. Sync can disable or delete known synced users and clear a sync disable.
Rule 91 deletion uses the same last-admin guard and cleanup as admin deletion;
see [sync user deletion](sync-user-deletion.md) for the four new laws. Admins
can clear only a local disable. Separate `SyncDisabled` and `LocalDisabled`
flags preserve both causes. Deleting a user removes their authority records
and agents. Their links retain the creator id and fail the current creator
check. See [subjects and groups](subjects-groups.md). No actor can demote, disable, or delete
the last active admin. A space may lose every content manager. Recovery
is explicit and audited. Space-creator permission applies to users or
groups, including `everyone`; its owner gets manager on the new space.

| Definitions | Meaning |
|---|---|
| `require`, `valid_then` | Turn authority and shape predicates into decisions. |
| `grant_target`, `manages`, `recover`, `grant_decision` | Validate grants and distinguish manager authority from admin space authority. |
| `creator_groups`, `creates_space` | Find user/group creator permission, including the admin exception. |
| `other_admin`, `last_admin`, `removal` | Keep at least one active admin during account/admin removal. |
| `request`, `can`, `visible` in authority | Use current action checks and the separate existence-visibility check. |
| `owner_equal`, `owner_is`, `token_link_authority`, `revoke_link` | Resolve link-creator identity and manager/token revocation authority. |
| `person_decision`, `token_decision`, `decision` | Dispatch commands for the authenticated actor type. |
| `token_control`, `token_membership_finish`, `token_membership` | Require an instance-wide editor ceiling and owner authority for space creation/group edits. |
| `command_targets`, `targets_visible`, `masked` | Hide rejection details for hidden endpoints. |
| `commit_decision`, `apply` | Reject or append precisely the requested command and server decision time. |
| `space_entry`, `space_events`, `audit`, `agent_events`, `agent_audit` | Route audit entries and enforce their reader policies in the audits module. |

| Law | Plain reading |
|---|---|
| `revoke_needs_manager` | A person who does not manage the resource cannot revoke grants, unless an admin revokes a user or group grant on a space. |
| `grant_needs_manager_or_recovery` | A person without manager cannot grant, unless an admin grants a valid role to a user or group on a space. |
| `policy_needs_manager` | Without manager, restrict/unrestrict/publish/unpublish fail. |
| `manager_grant_revoke_succeed` | Valid manager grants succeed and replace the role. Revoking any existing grant succeeds, including foreign agents; known valid recipients need no old role. |
| `manager_policy_changes_succeed` | Every valid policy command succeeds. Repeated barrier changes preserve the tuple projection. |
| `editor_creates_children_and_links` | An authorized person or token editor can create children on valid parent kinds and links on folder/page. |
| `admin_space_role_change_succeeds` | Every valid admin grant and revoke for a user/group succeeds on a live space, with or without a manager there. |
| `accepted_create_and_share_pass_check` | Accepted child/link creation implies the matching Create/Share check. |
| `admin_adds_only_read` | An active admin's rank is its rank without rule 105, raised to viewer on every live resource; other users' ranks are unchanged. An admin finds every live space in the directory. |
| `active_admin_always_exists` | Every reachable state retains an active admin. |
| `everyone_space_creator` | Any authorized active creator can create and manage a space: admin, direct user permission, or membership in a creator group, including Everyone. |
| `admin_user_lifecycle_succeeds` | Admin lifecycle commands succeed on known non-last-admin users; Enable requires no sync disable. Sync Disable succeeds on a synced non-last-admin user. |
| `owner_agent_lifecycle_succeeds` | An active user receives a fresh server agent id with inferred ownership, then can edit/revoke it under independent valid-visible-root conditions. |
| `agent_edit_needs_owner` | A different user cannot edit an agent, even if admin. |

Rules 75-84 resolve Q32-Q41. Rule 85 makes Q42-Q44 void and rule 86
resolves Q45. Rule 87 resolves Q46: keep the actor and exclude member-list
payloads. Rule 90 resolves Q48: sync adds only users with Entra provenance.
No pending command branch or Question remains.

The group/creator progress claim now also requires admin local-group creation,
sync group creation, and sync rename of existing synced groups. Its fresh-id
condition reads group facts directly. The account progress claim includes
sync disable. Space-delete progress is in the move/delete reading.

`intent-predicates.bend` defines independent recipients, ceiling roots,
whole-instance editor eligibility, creator authority, member validity/cycles,
and last-admin conditions. Its `sync_member_valid` and `members_valid`
require inserted users to have SyncedUser and nested groups to be synced. Progress claims do not take the corresponding
command policy helpers as premises. Actor requests and current permission
queries remain the common public authorization vocabulary.
