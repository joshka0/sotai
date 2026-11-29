# Closed progress claims

[Reading index](../LAWS-READING.md)

[progress-cases.bend](../laws/progress-cases.bend) defines twelve original
histories. The `original_progress` law requires their full conjunction.
[revision-cases.bend](../laws/revision-cases.bend) conjoins eleven revision-1
cases and imports four round-2, eleven round-3, seven round-4, six round-5,
six admission, three retained round-6, thirteen admin-log cases, and four
cases in round9-cases (three round-9 plus one rule-90 case). The
[six rule-91 cases and one rule-92 case](sync-user-deletion.md#closed-cases) also enter the
`revision_progress` conjunction, with the
[six rule-95-97 cases](sync-identity.md#closed-cases), for 78 revision cases. Together these are
90 executable predicates and two open claims with closed inputs. No proofs
are written. The consolidation removes no original predicate.

| Original case | Required behavior |
|---|---|
| `progress_creation_case` | An admin creates a space, delegates manager, and builds folder/page children. |
| `progress_lower_grant_case` | A direct page editor can edit that page while its parent stays hidden. |
| `progress_group_case` | Admin creates a local group and appoints a manager; membership plus group grant gives edit. |
| `progress_sync_case` | Sync can add a member; a person cannot remove that synced member. |
| `progress_restriction_case` | Restriction blocks an editor above it and retains the restricting manager after the space grant is revoked. |
| `progress_publication_case` | A barrier blocks publication above it; direct publication reopens read, without edit. |
| `progress_link_case` | A link reads before expiry, loses access with its creator, and recovers when editor returns. |
| `progress_agent_case` | Agents get capped owner access; a bounded viewer stays in scope and cannot edit. |
| `progress_creator_case` | Everyone's creator permission lets a non-admin create a space. The admin reads it (rule 105) but cannot comment. |
| `progress_recovery_case` | A space can lose all managers; the admin still reads it but does not manage it; admin self-grant restores manager and adds audit. |
| `progress_revocation_case` | Removing the last editor grant removes the next request's access and refreshes live rights. |
| `progress_disabled_case` | Publication does not enable a disabled user; the sole admin cannot disable itself. |

| Revision case | Required behavior |
|---|---|
| `allocation_case` | A creator receives a fresh id without choosing one; an editor creates under a readable parent despite a hidden occupied page. Hidden-parent creation fails. |
| `admin_removal_case` | Add a second admin, remove the first, then reject disabling the last. |
| `link_revocation_case` | A creator successfully revokes a formerly usable link. |
| `live_preservation_case` | An unrelated grant retains both sessions and their exact fresh rights. |
| `expiry_case` | A link works just before the deadline and closes at the deadline through tick. |
| `unrestrict_case` | Unrestrict restores no prior direct role to zero and keeps a later different explicit role. |
| `own_agent_grant_case` | An agent's own grant reaches outside its ceiling and remains below manager. |
| `agent_link_case` | An agent-created link records the user and survives token revocation. |
| `move_delete_case` | A page moves, receives a child page, then both are deleted; ids stay reserved. |
| `sync_delete_case` | Sync creates/renames/sets a group; deleting it removes its grant-derived access. |
| `agent_control_case` | An unbounded editor token changes its owner's local group and creates a space managed by the user. |

The four round-2 cases reuse the same open `revision_progress` claim:

| Round-2 case | Required behavior |
|---|---|
| `local_group_case` | Only admins rename/delete local groups. Deletion removes membership and grant-derived access. |
| `repeated_policy_case` | Restrict by another manager and Unrestrict on an open item both succeed without changing tuples or grant origin. |
| `agent_control_case` in round2-cases | Unbounded editor succeeds with owner authority; scoped/lower ceilings return Forbidden, even with an own editor grant. |
| `admin_visibility_case` | An admin sees space/manager metadata and reads the restricted folder without comment. Grants on a folder or page and deleting the folder are `Forbidden` (rule 109). The admin lists the folder's grants; a non-manager cannot. The admin can grant on and delete the space. Deleted metadata disappears. |

These cases rule out rejecting every command, denying every read, retaining
revoked access, or granting every caller everything. Universal success laws
also require manager grant/policy, editor create/share, group membership,
admin recovery, and lifecycle acceptance outside these fixed examples.

## Law-support definitions

| Helper | Meaning |
|---|---|
| `implies`, `request`, `anon`, `private`, `succeeds` | Express implications, common request inputs, private role, and accepted outcome. |
| `no_grants` | Find whether the user has any direct or applicable group grants. |
| `below_grants` | Bound grants originating on the target path at or below a restriction. |
| `has_admin` | Find an active admin in the tuple projection. |
| `safe_sessions`, `live_safe` | Check upper-bound permission safety for the original revocation case. The stronger exact laws also apply. |
| `maybe_same`, `subject_same`, `exact_sessions` | Compare link/subject identity and pair each old session with its exact refreshed rank. Reject dropped or extra sessions. |
| `accepted_live_exact` | Require an accepted live result with ranks from the newly accepted event's state. |
| `unique_ids`, `unique_result` | Detect duplicate lookup ids. |
| `same_facts`, `manager_assignment`, `manager_assignments_valid`, `metadata_valid` | Check unchanged projections and require real metadata manager assignments. |
| `forbidden`, `not_found`, `grants_hidden` in round2-cases | Distinguish decided denials from the old pending paths. |
| `grant_count`, `allocates` | Count one role key and classify commands that allocate server ids. |
| `Attempt`, `at_resource` | Enumerate content command forms for the hidden/missing outcome law. |

Case builders `initial`, `space`, `delegated`, `world_tree`, `world`,
`restricted`, `published`, `shared`, and `unmanaged` construct explicit
histories. Their ids follow allocation order: space 1, folder 2, page 3,
and the first later resource/link 4. Allocated agent ids 1/2 and group ids 40/50
use separate namespaces.

## Round 3 cases

The existing `revision_progress` claim includes these eleven predicates.
Their conjunction returned `False{}` before the kernel changes and `True{}`
after them. No new closed-law declaration was added.

| Case | Required behavior |
|---|---|
| `scope_case` | Hidden/missing create/edit scope roots return NotFound. |
| `origin_case` | Prior manager/editor grants restore; same-value regrant stays. |
| `directory_case` | Anonymous sees no managers; a signed-in reader sees them. |
| `deleted_audit_case` | Admin reads deleted-space history; outsider reads no live audit. |
| `grant_results_case` | Manager gets actual grant tuples, with no wrong-resource tuple. |
| `recheck_case` | Nonzero-time user rights remain; link closes at its strict deadline. |
| `widening_case` | Widening editor move fails; manager move succeeds. |
| `agent_link_keeps_access_case` | Presenting a link preserves normal agent edit/read rights. |
| `sync_enable_case` | Admin cannot clear sync disable; sync can. |
| `manager_delete_case` | A space manager can delete the space. |
| `delete_user_case` | Delete removes user grants and owned agents. |

`policy_rank` independently derives session ranks from current `role`,
including independent fallback when a link stops working. `signed_in` and `no_manager_metadata` state the directory policy.
The view-contract helpers state real/unique grant sets and exact results.
The lifecycle helpers state deleted-user cleanup and group metadata policy.
The audit-law helpers enumerate required actions and allowed readers without
using the kernel's routing or reader predicates. These predicates support
open claims; parsing them does not establish their universal truth.

## Round 4 cases

The same `revision_progress` claim includes seven new predicates. Their
conjunction returned `False{}` before the fixes and `True{}` after them.
REVIEW-3 reports that editor moves/deletes already work. These cases require
that behavior, which the earlier laws did not require. No new closed law
is added. Existing fixtures now use server agent ids and timestamped events.

| Case | Required behavior |
|---|---|
| `editor_move_case` | Editor 3, who is not a manager, moves page 3 to its space. |
| `editor_delete_case` | Editor 3 deletes editable folder 2 and its page subtree. |
| `audit_selection_case` | Creating space 4 does not enter space 1 or agent 1's audit. |
| `expiry_fallback_case` | Expired-link user/agent sessions keep editor; anonymous without another source closes. |
| `publication_agent_case` | A scoped viewer agent reads a published space outside its ceiling, without edit. |
| `agent_privacy_case` | Foreign and missing agent edit/revoke both return NotFound. |
| `agent_only_gain_case` | A move succeeds when only another user's scoped agent gains read. |

## Round 5 cases

The `revision_progress` claim includes these twelve predicates from
[round5-cases.bend](../laws/round5-cases.bend) and
[admission-cases.bend](../laws/admission-cases.bend).

| Case | Required behavior |
|---|---|
| `group_admin_audit_case` | An admin appoints self, joins a granted group, gains read, and recovers manager. Space audit has five entries, including the admin's own earlier revoke (rule 108); the shared log has two named membership/appointment changes. |
| `foreign_agent_revoke_case` | A page manager revokes another user's existing agent grant. |
| `revoked_agent_cleanup_case` | Agent revocation removes its page grant tuple. |
| `actor_scope_case` | Tokens cannot delete users; sync cannot add admins. |
| `group_creator_case` | A member of a non-Everyone creator group can create a space. |
| `token_link_revoke_case` | A live eligible creator token revokes an existing link. |
| `first_sign_in_case` | SignIn activates a new synced user, derives Everyone membership, and applies ordered invitation roles. |
| `repeated_sign_in_case` | FirstSignIn cannot repeat or run as Person, Sync, or Token. |
| `invitation_audit_case` | Applied grants retain inviter attribution, recipient, resource, role, and reverse payload order. |
| `dropped_invitation_case` | A disabled inviter's entries drop with exact audit payloads while the new user becomes active. |
| `demoted_inviter_case` | A demoted inviter who still manages the target can give the grant. |
| `plain_sign_in_case` | SignIn without an invitation activates the user without a private content grant or a space audit entry. |

`private_without_admin`, `grouped`, `invite`, `command`, and `redeemed`
build the new histories. `applied_match` and `drops_match` check observable
payload fields. [Admission](admission.md) reads the independent authority,
role-selection, and audit helpers. These are local concrete checks only.

## Retained round 6 cases

The same `revision_progress` claim retains three security predicates.
The four rule-80/84 routing predicates are removed with the superseded
mechanism. Their expected per-space gains no longer apply under rule 85.

| Case | Required behavior |
|---|---|
| `non_admin_commands_rejected_case` | A non-admin person cannot run any of the eight newly covered admin-only forms. |
| `sync_local_targets_rejected_case` | Sync cannot edit local users/groups or create a non-synced group. |
| `sign_in_has_no_extra_authority_case` | Sign-in adds no admin/creator/membership/manager authority and preserves existing user grants and appointments. |

`self_joined`, `before_late_grant`, `late_grant`, and `local_group` build the
histories. `rejects_all` requires rejection for each command in a list.
`admission_fact` identifies only the new user's permitted changed keys;
the admission law preserves every other fact in both directions.

## Admin log cases

The [admin membership log reading](admin-membership-audit.md#closed-cases)
lists all thirteen admin-log predicates and their payload helpers. These
cases are part of the same `revision_progress` claim.

## Review 8 minor fixes

[round9-cases.bend](../laws/round9-cases.bend) adds three predicates to
`revision_progress`. Each fails on its [REVIEW-9](../REVIEW-9.md) mutants. After the
fixes, all three return True.

| Case | Required behavior |
|---|---|
| `sync_nests_only_synced_groups_case` | Sync add/set rejects local groups and Everyone, accepts synced groups, and can still remove a local-group edge. |
| `cross_space_move_audits_admin_grants_case` | The admin cannot edit the source space. An editor moves a folder to another space. Its manager sees exactly both admin grants on root/descendant, excluding an ordinary-user grant. The source audit stays unchanged, a same-space move adds no entry, and an outsider sees no destination audit. |
| `promotion_includes_manager_only_groups_case` | Promotion includes a manager-only group with member False. Later appointment removal has the expected before/after flags. |

`before_move` extends the review's move history with a second admin grant
and an ordinary-user grant. `exact_moved_grants` checks the full single-entry
shape and both exact grant tuples. `manager_only_group` checks both snapshot
flags. `promotion_and_removal` requires the snapshot and subsequent change
in newest-first order.

## Rule 90: Entra user members

`sync_accepts_only_entra_users_case` in
[round9-cases.bend](../laws/round9-cases.bend) is the fourth predicate in
that module, under revision_progress. Its [REVIEW-9](../REVIEW-9.md) mutants fail. Sync AddMember and SetMembers
must reject local user 3, including a mixed batch with Entra user 4. Both
must accept user 4. RemoveMember can still remove local user 3, and a local
group manager can still add user 3 to their local group.

## Access matrix cases

The six revision 15 cases are in
[access-matrix-cases.bend](../laws/access-matrix-cases.bend), under
`revision_progress`. The [access matrix reading](access-matrix.md#closed-cases)
describes each one.
