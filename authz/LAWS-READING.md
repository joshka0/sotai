# Authorization model reading

This draft models [INTENT.md](INTENT.md), rules 1-119. It has **94 unique open
laws**, including **2 claims with closed inputs** across **96 executable
cases**. Revision 15 awaits review and proof. Later intent rules win.

[Revision 14 report](REVISION-14.md) records Sync provisioning and conversion under rules 95 to 97 and 102 to 104.
[Revision 15 report](REVISION-15.md) records the access matrix under rules 105 to 119.
[Revision 16 report](REVISION-16.md) records the folder creator and the content audit under rules 137 to 140: 105 laws, not yet reviewed, frozen or proved.

## Read by topic

| Reading | Contents |
|---|---|
| [State and interface](reading/state.md) | Types, event log, tuple replay, seed and server ids. |
| [First sign-in](reading/admission.md) | Admission, invitation authority, applied/drop audits, and system actors. |
| [Subjects and groups](reading/subjects-groups.md) | Users, nesting, sync and membership authority. |
| [Tree, roles, and restriction](reading/tree-roles.md) | Inheritance, barriers, grant replacement, move/delete. |
| [Sync provisioning and conversion](reading/sync-identity.md) | ProvisionUser, ConvertUser, rules 90 and 92 after revision 14, native rules 98-101, answers 102-104. |
| [Access matrix](reading/access-matrix.md) | Admin read and its marking, admin space grants and revokes, batches, rules 105-119. |
| [Admin membership log](reading/admin-membership-audit.md) | Instance-wide membership changes, appointments, promotions, and readers. |
| [Folder creator and content audit](reading/folder-creator.md) | Creator record, creator restrict, person access changes in the space audit, rules 137-140. |
| [Audits](reading/audits.md) | Space/agent audit routing and reader policies. |
| [Commands and administration](reading/commands-admin.md) | Command decisions, positive acceptance, recovery and audit. |
| [Agents and public access](reading/agents-public.md) | Agent grants/ceilings, publication, links and deadlines. |
| [Views and live sessions](reading/views-sessions.md) | Lookup, privacy, exact refresh and time steps. |
| [Closed progress claims](reading/progress.md) | Every case and law-support predicate. |
| [Rule precedence](reading/contradictions.md) | Later-rule overrides and resolved questions. |
| [Verification](reading/verification.md) | Reproduction commands and proof boundary. |

The entry files import topic modules. State laws require reachability;
closed histories check their own reachability.

## Intent map

Rules 1/2 describe the identity/authentication boundary. Password, SSO,
bootstrap email lookup, and sync authentication remain native inputs.
Closed cases are evidence for their histories, not universal proofs.

| Rule | Definitions | Laws or boundary |
|---|---|---|
| 1 | `Subject`, `Actor`, `Request` | Identity types; `groups_never_request`, `owner_agent_lifecycle_succeeds`. |
| 2 | `Genesis`, `KnownUser`, `FirstSignIn` | Native authentication; `first_sign_in_applies_only_authorized_invitation_grants`. |
| 3 | `active`, `user_role`, `decision` | `disabled_user`, `agent_never_above_user`, `disabled_person_commands_fail`. |
| 4 | `group_walk`, `member` | `transitive_membership`, `original_progress`. |
| 5 | `contains_group`, `member_cycle` | `reject_group_cycle`. |
| 6 | `group_hit`, `membership` | `everyone_active_users`, `everyone_immutable`. |
| 7 | Add: Entra user/synced group; remove/delete: valid subject | `sync_only`, `system_actors_have_limited_scope`, `sync_membership_succeeds`, `original_progress`, `revision_progress`. |
| 8 | `person`, `membership` | `local_group_authority`, `membership_authority`, `local_manager_membership_succeeds`. |
| 9 | `actor_owner`, agent lifecycle | `owner_agent_lifecycle_succeeds`. |
| 10 | `public_role` | `anonymous_sources_only`, `original_progress`. |
| 11 | `parent_valid`, `move`, allocation | `tree_parent_existing`, `original_progress`, `revision_progress`. |
| 12 | `grant_target`, `write_grant` | `grant_inherits`, `grant_keys_are_unique`; agent extension in rule 47. |
| 13 | Role constants, `needed`, `can` | `ordered_roles`. |
| 14 | `can` | `viewer_permissions`. |
| 15 | `can` | `commenter_permissions`. |
| 16 | `can`, create/move/delete commands | `editor_permissions`, `editor_creates_children_and_links`, `accepted_create_and_share_pass_check`, `editor_safe_move_succeeds`, `authorized_deletion_succeeds`. |
| 17 | `can`, `person_decision` | `manager_permissions`, `manager_grant_revoke_succeed`. |
| 18 | `direct`, `inherited` | `grant_inherits`, `original_progress`. |
| 19 | Direct resource grants | `lower_grant_progress`, `original_progress`. |
| 20 | `Restricted`, `inherited` | `restriction_cuts_above`, `manager_policy_changes_succeed`. |
| 21 | `space_of`, `private_role` | `space_manager_crosses_restriction`. |
| 22 | `manager_grant` on Restrict | `restrictor_keeps_manager`, `original_progress`. |
| 23 | Replaced by rule 105 | `admin_adds_only_read`. |
| 24 | `grant_decision`, `recover` | `revoke_needs_manager`, `grant_needs_manager_or_recovery`, `manager_grant_revoke_succeed`; rules 108-109 extend authority on spaces. |
| 25 | `person_decision` | `policy_needs_manager`, `manager_policy_changes_succeed`. |
| 26 | No last-space-manager guard | `original_progress`. |
| 27 | `private_role`, `granted_role`; amended by rule 105 | `admin_adds_only_read`, `original_progress`. |
| 28 | `recover`, `space_events`, `admin_membership_audit` | `space_audit_contents_are_exact`, `admin_membership_log_is_exact_and_private`, `admin_space_role_change_succeeds`, `original_progress`; rule 85 adds the shared membership log; rule 108 adds revokes. |
| 29 | `last_admin`, `removal` | `active_admin_always_exists`, `admin_user_lifecycle_succeeds`, `revision_progress`. |
| 30 | `creates_space`, `creator_groups` | `local_group_authority`, `everyone_space_creator`, `admin_group_and_creator_changes_succeed`, `original_progress`. |
| 31 | `scope_match`, `ceiling_valid` | `agent_never_above_allowance`, `owner_agent_lifecycle_succeeds`, `original_progress`. |
| 32 | `agent_role` | Replaced where different by 47: `agent_never_above_user`, `agent_never_above_allowance`. |
| 33 | Editor cap; command limits amended by rules 132-136 | `agent_never_above_editor`, `agent_cannot_change_policy`, `agent_cannot_administer`, `system_actors_have_limited_scope`, and [token sharing](reading/token-sharing.md). |
| 34 | Current `agent_role` | `agent_never_above_user`. |
| 35 | `public_path`, publish commands | `publication_reads_subtree`, `manager_policy_changes_succeed`, `original_progress`. |
| 36 | `link_path`, CreateLink | `share_link_reads_subtree`, `editor_creates_children_and_links`, `accepted_create_and_share_pass_check`. |
| 37 | `unexpired`, request time | `expired_link_grants_nothing`, `session_rank_matches_current_permissions`. |
| 38 | `LinkRevoked`, creator role | `revoked_link_grants_nothing`, `stale_creator_link_grants_nothing`, `authorized_link_revocation_succeeds`. |
| 39 | `public_role` | `anonymous_never_above_viewer`. |
| 40 | `read_answer`, `masked`, lookup | `hidden_and_missing_command_outcomes_agree`, `lookup_has_only_matching_unique_resources`, `admin_only_reads_are_marked`; rule 105 makes every live resource visible to an active admin. |
| 41 | `lookup` uses `can` | `lookup_has_only_matching_unique_resources`. |
| 42 | Replay on every request | `membership_revocation_is_current`, `agent_never_above_user`, `original_progress`. |
| 43 | `apply_live`, `refresh`, `tick` | `live_sessions_refresh_exactly`, `clock_refresh_preserves_sessions`, `session_rank_matches_current_permissions`. Native timing remains unproved. |
| 44 | `write_grant`, rankless Revoke | `grant_keys_are_unique`, `manager_grant_revoke_succeed`. |
| 45 | `revoke_link` | `authorized_link_revocation_succeeds`, `revision_progress`. |
| 46 | Group request role zero | `groups_never_request`. |
| 47 | `own_grant`, `allowance`, `agent_role` | `agent_never_above_user`, `agent_never_above_allowance`, `agent_never_above_editor`, `revision_progress`. |
| 48 | Server agent allocation, owner lifecycle, live roots | `owner_agent_lifecycle_succeeds`, `agent_edit_needs_owner`, `foreign_agent_commands_are_not_found`, `admin_agent_revocation_records_readable_event`, `agent_never_above_allowance`. |
| 49 | `creator_fact`, `actor_user` | `revision_progress` includes agent-created link survival and user attribution. |
| 50 | Strict `unexpired`, explicit server milliseconds | `expired_link_grants_nothing`, `session_rank_matches_current_permissions`, `revision_progress`. |
| 51 | `delete_subtree`, subtree permission checks | `deleted_subtree_is_unreadable`, `authorized_deletion_succeeds`, `creation_never_reuses_an_id`, `revision_progress`. |
| 52 | `authority.move`, `mutations.move` | `move_preserves_explicit_policy`, `editor_safe_move_succeeds`, `revision_progress`. |
| 53 | `person`, `sync`, `removal` | `local_group_authority`, `system_actors_have_limited_scope`, `admin_user_lifecycle_succeeds`, `active_admin_always_exists`, `revision_progress`. |
| 54 | Optional scope, `scope_readable` | `unreadable_lookup_scope_is_not_found`, `lookup_has_only_matching_unique_resources`. |
| 55 | Sync lifecycle, group cleanup | `local_group_authority`, `system_actors_have_limited_scope`, `sync_membership_succeeds`, `admin_group_and_creator_changes_succeed`, `revision_progress`; local deletion follows rule 62. |
| 56 | `recover`, audit, bootstrap genesis; narrowed to spaces by rule 109 | `admin_space_role_change_succeeds`, `space_audit_contents_are_exact`; native bootstrap authentication boundary. |
| 57 | `next_id`, `reserve`; agent extension in 77 | `creation_never_reuses_an_id`, `hidden_and_missing_command_outcomes_agree`, `revision_progress`. |
| 58 | `tick`, current-role `recheck`; later 75 | `session_rank_matches_current_permissions`, `clock_refresh_preserves_sessions`, `revision_progress`. |
| 59 | `list_grants`, authority-first grants | `grants_are_private`, `grant_listing_is_exact`, `unauthorized_grant_revoke_have_same_denial`; rule 68 is the manager-metadata exception. |
| 60 | `RestrictGrant`, origin clearing | `unrestrict_restores_prior_grant`, `revision_progress`. |
| 61 | Token control and link viewer contribution | `revision_progress` includes agent membership/space creation; `agent_never_above_editor`; rule 64 fixes its ceiling requirement. |
| 62 | Local group lifecycle in `person` | `local_group_authority`, `admin_group_and_creator_changes_succeed`, `revision_progress`. |
| 63 | Idempotent Restrict/Unrestrict replay | `manager_policy_changes_succeed`, `revision_progress`. |
| 64 | `control_ceiling`, `token_control` | `agent_cannot_administer`, `revision_progress`. |
| 65 | `visible`, `space_directory`; widened by rule 105 | `admin_adds_only_read`, `hidden_and_missing_command_outcomes_agree`, `lookup_has_only_matching_unique_resources`, `revision_progress`. |
| 66 | User/anonymous exposure, server apply time | `moves_do_not_widen_without_manager`, `revision_progress`. |
| 67 | Prior role in `RestrictGrant`; any grant clears origin | `unrestrict_restores_prior_grant`, `revision_progress`. |
| 68 | Signed-in directory manager policy | `lookup_has_only_matching_unique_resources`, `revision_progress`. |
| 69 | `agent_role` takes max(normal, link viewer) | Agent bounds, `revision_progress`. |
| 70 | Separate local/sync disable causes | `user_enable_respects_disable_source`, admin lifecycle, `revision_progress`. |
| 71 | Manager/admin space deletion; all deletes audited | `authorized_deletion_succeeds`, `space_audit_contents_are_exact`, `revision_progress`. |
| 72 | `audit`, `agent_audit` reader policy | `space_audit_reader_policy`, `agent_revocation_audit_policy`, `agent_audit_contents_are_exact`, `admin_agent_revocation_records_readable_event`. |
| 73 | User and owned-agent cleanup; current link creator | `deleted_user_has_no_authority_records`, `stale_creator_link_grants_nothing`, `revision_progress`. |
| 74 | `group_names`, `group_info` | `group_metadata_respects_reader_authority`; rules 85/87 expose logged admin memberships and actor-derived sync status. |
| 75 | Current-role session fallback | `session_rank_matches_current_permissions`, both exact refresh laws, `revision_progress`. |
| 76 | Publication viewer bypasses agent ceiling | Generalized `publication_reads_subtree`, public-viewer allowance bound, `revision_progress`. |
| 77 | `next_agent`, owner/admin target visibility | `owner_agent_lifecycle_succeeds`, `foreign_agent_commands_are_not_found`, scope privacy, `revision_progress`. |
| 78 | Move gains count users/anonymous only; ordinary Forbidden | `moves_do_not_widen_without_manager`, `editor_safe_move_succeeds`, `revision_progress`. |
| 79 | Agent privacy applies only to commands/recipients | `foreign_agent_commands_are_not_found`; grant-list and audit content contracts keep authorized agent ids. |
| 80 | Superseded by rule 85 | No operative routing remains. |
| 81 | Manager revoke of any existing grant | `manager_grant_revoke_succeed`, revised foreign-agent privacy, `revision_progress`. |
| 82 | SignIn, FirstSignIn, invitation replay and attribution | `first_sign_in_applies_only_authorized_invitation_grants`, `system_actors_have_limited_scope`, exact space audit contents, `revision_progress`. |
| 83 | Current inviter authority (`can_give`, spaces only for admins by rule 109) and audited drops | `first_sign_in_applies_only_authorized_invitation_grants`, `space_audit_contents_are_exact`, `revision_progress`. |
| 84 | Superseded by rule 85 | No operative routing remains. |
| 85 | `admin_membership_audit`, changed membership/appointment pairs | `admin_membership_log_is_exact_and_private`, `revision_progress`; all space managers and admins read one instance log. |
| 86 | `AdminPromoted`, promotion snapshots | `admin_membership_log_is_exact_and_private`, `revision_progress`; exactly one entry per promotion, even disabled or with no groups. |
| 87 | Admin log entries omit commands and retain actors | `admin_membership_log_is_exact_and_private`, `revision_progress`; no other-member list; actor-derived sync status is permitted. |
| 88 | `MovedAdminGrants`, destination routing and subtree tuple selection | `space_audit_contents_are_exact`, `space_audit_reader_policy`, `revision_progress`. |
| 89 | Promotion snapshot includes member or manager groups | `admin_membership_log_is_exact_and_private`, `revision_progress`. |
| 90 | Add/set: SyncedUser users/synced groups; remove/delete: valid subjects | `system_actors_have_limited_scope`, `sync_membership_succeeds`, `revision_progress`; provisioned and converted users are SyncedUser (rules 95, 96). |
| 91 | `sync`, `removal`, `sync_allowed`, `sync_target`, user replay | [Four deletion laws, scope and progress readings](reading/sync-user-deletion.md); existing cleanup and admin invariants. |
| 92 | SyncedUser comes from first sign-in, provisioning or conversion (rule 96) | `first_sign_in_applies_only_authorized_invitation_grants`, `sync_provisioning_adds_a_new_synced_user`, `sync_conversion_keeps_the_account`, `synced_provenance_is_fixed`; native mapping keeps later-linked local accounts local. |
| 93 | Native application audit | Every removal records actor, time and target id, without personal data; no new model audit entry. |
| 94 | Native Entra adapter | Send DeleteUser only on an Entra delete; deactivation sends DisableUser, with no prior disable or delay required for deletion. |
| 95 | `ProvisionUser`, `sync`, `provision` | [`sync_provisioning_adds_a_new_synced_user`](reading/sync-identity.md), `sync_membership_succeeds`, `revision_progress`. |
| 96 | `ConvertUser`, `sync`, replay | [`sync_conversion_keeps_the_account`](reading/sync-identity.md), `sync_identity_commands_refuse_invalid_requests`, `synced_provenance_is_fixed`, `sync_user_deletion_succeeds`, `revision_progress`. |
| 97 | `unused_user`, `convertible` | [`sync_identity_commands_refuse_invalid_requests`](reading/sync-identity.md), `revision_progress`. |
| 98 | Native, not modelled | Object id join key for sign-in. |
| 99 | Native, not modelled | Work-email match chooses ConvertUser or ProvisionUser. |
| 100 | Native, not modelled | Password, browser session and connection removal at conversion. |
| 101 | Native, not modelled | One application audit entry per conversion. |
| 102 | `provision` adds `SyncDisabled` when inactive | [`sync_provisioning_adds_a_new_synced_user`](reading/sync-identity.md), `user_enable_respects_disable_source`, `provision_inactive_user_case`. |
| 103 | `convertible` tests the `Admin` fact | `sync_identity_commands_refuse_invalid_requests`, `conversion_refusal_case`. |
| 104 | No person conversion; RemoveAdmin, ConvertUser, AddAdmin are separate steps | `sync_identity_commands_refuse_invalid_requests`, `synced_provenance_is_fixed`, `conversion_refusal_case`. |
| 105 | `admin_read`, `role` | [`admin_adds_only_read`](reading/access-matrix.md), `admin_only_reads_are_marked`, `membership_revocation_is_current`, `admin_read_case`, `membership_removal_admin_case`. |
| 106 | Agents use `private_role` and `user_role`, never `role` | `agent_never_above_user`, `admin_read_case`. |
| 107 | `read_answer` marks the read; the entry is native (rule 112) | `admin_only_reads_are_marked`, `admin_read_case`. |
| 108 | `recover`, `grant_decision`; admin `Revoke` routing | `admin_space_role_change_succeeds` (exact effect and frame), `admin_group_role_case`, `grant_needs_manager_or_recovery`, `revoke_needs_manager`, `space_audit_contents_are_exact`, `admin_space_change_case`. |
| 109 | `recover` and `can_give` need a space | `grant_needs_manager_or_recovery`, `revoke_needs_manager`, `policy_needs_manager`, `first_sign_in_applies_only_authorized_invitation_grants`, `admin_space_change_case`, `admin_invitation_case`. |
| 110 | `AdminBatch`, `batch_decision`, `change_grants`, `change_entries` | `admin_batch_matches_single_changes`, `admin_batch_applies_changes_in_order`, `local_group_authority`, `admin_batch_case`. |
| 111 | Token, Sync and SignIn fallbacks refuse `AdminBatch` | `agent_cannot_administer`, `system_actors_have_limited_scope`, `admin_batch_case`. |
| 112 | `FoundByAdminRead`; no read event | `admin_only_reads_are_marked`. |
| 113 | `recover` needs no manager on the space | `admin_space_role_change_succeeds`, `admin_space_change_case`, `admin_group_role_case`. |
| 114 | Native read-log calls `read_answer` on open and live-session start only | `admin_only_reads_are_marked`; lists and refreshes are a native boundary. |
| 115 | `read_answer` answers `Found` for public and link reads | `admin_only_reads_are_marked`, `admin_read_case`. |
| 116 | `space_entry` routes every admin `Revoke` in a space | `space_audit_contents_are_exact`, `group_admin_audit_case`, `admin_space_change_case`. |
| 117 | `batch_decision` refuses an empty batch | `admin_batch_matches_single_changes`, `admin_batch_case`. |
| 118 | One pre-batch decision pass; `change_grants` and `change_entries` in list order | `admin_batch_matches_single_changes`, `admin_batch_applies_changes_in_order`, `admin_space_role_change_succeeds`, `admin_batch_case`. |
| 119 | `can_give` needs manager below a space | `first_sign_in_applies_only_authorized_invitation_grants`, `admin_invitation_case`. |

| 132 | `token_grant` combines Share with the identical owner decision; Grant allows User/Group only | `token_grant_exactly_bounded`, `token_revoke_exactly_bounded`, `token_never_grants_agent_or_anonymous`. |
| 133 | Existing Share and Person grant decisions stay in use | Exact bounded laws plus unchanged Person manager laws. |
| 134 | Token content role and other control boundaries stay unchanged | `agent_never_above_editor`, `agent_cannot_change_policy`, `agent_cannot_administer`. |
| 135 | Token events enter their event-prefix space audit | Actor-retention and space-audit laws in `token-sharing.bend`; `space_audit_contents_are_exact`. Native names are outside the pure kernel. |
| 136 | Native scope, identity, `.agent` write guard, ordered entries and error normalization | Independent `gate:share-node`; pure-unit compiler budget in `tsconfig.sharing-pure.json`. |
| 137 | `creator_restricts` in the `Restrict` decision; `Tree.live_child` | `creator_restricts_empty_folder`, `policy_needs_manager` (amended), `restrictor_keeps_manager`. |
| 138 | `FolderCreator` relation; `folder_creator` in replay; cleanup in `resource_policy` and `Users.keep` | `folder_creator_exact`, `creator_gives_no_access`. The upgrade rebuild of stored state is native. |
| 139 | Consequence of rules 21, 22, 105, 107 and 137; no definition of its own | `space_manager_crosses_restriction`, `restrictor_keeps_manager`; closed `creator_restricts_case`. |
| 140 | `content_change` in `space_entry` | `space_audit_contents_are_exact` (projection changed), `person_access_change_is_audited`, `space_audit_reader_policy`. Rendering of the entries is native. |

## Questions

None open. Revision 16: the packet review decided R1 to R5 and the operator decided rule 140, R6 and R7.
Rules 114-119 answer the six revision 15 questions.
Rules 102-104 answer the three revision 14 questions.
Rules 44-90 answer Q1-Q41 and Q45-Q49; Q42-Q44 are void.
Rules 92-94 answer review 11 Q1-Q3; see the [deletion reading](reading/sync-user-deletion.md).
The spec author did not edit INTENT.md. Native identity, sync retry, opaque ids and
deadline scheduling remain implementation obligations.
