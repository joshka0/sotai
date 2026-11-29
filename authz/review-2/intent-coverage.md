# Review 2: intent gaps and coverage

[Review 2 index](../REVIEW-2.md)

## Intent the spec does not decide

These need new Questions (numbers continue after Q22):

- **Q23 (M6):** Does a move that widens access (out of a restriction, or
  into a publication) need manager on the item?
- **Q24 (M1):** When a restrict raised the restrictor's lower direct grant
  to manager, does unrestrict restore the lower role or remove the grant?
  Does a same-value regrant count as a change?
- **Q25 (M2):** Who may see a space's managers: admins only, managers, or
  every reader including anonymous readers of a published space?
- **Q26 (m2):** Does an agent that presents a link keep its own access?
- **Q27 (m4):** May an admin re-enable a user whom Entra disabled?
- **Q28 (m5):** May a space manager delete the space?
- **Q29 (m10):** Who reads the audit of a deleted space and of admin agent
  revocations?
- **Q30 (m3):** Does deleting a user remove their grants and appointments?
- **Q31 (m1):** Is group structure (membership, sync status) private from
  users who do not manage the group?

## Coverage

| Rule | Checked | Where |
|---|---|---|
| 1 | yes | `Subject`, `Actor`, `role` group branch |
| 2 | yes | outside the model; genesis directory |
| 3 | yes | `active`, `user_role`, `decision`, `actor_owner` |
| 4 | yes | `group_walk`, `member`, `transitive_membership` |
| 5 | yes | `contains_group` (reflexive), `member_cycle`, `members_valid` |
| 6 | yes | `group_hit`, `membership` group 0, seed `g > 0` |
| 7 | yes | `membership` sync branch, `sync_only` |
| 8 | yes | `person_decision` membership; m1 |
| 9 | yes | `AgentOwner` via `set_field`, `one_agent_owner` |
| 10 | yes | `public_role`, `anonymous_sources_only` |
| 11 | yes | `parent_valid`, `node_kind`, `move` cycle check |
| 12 | yes | `direct`, `inherited`, `grant_inherits` |
| 13 | yes | `needed`, `ordered_roles` |
| 14 | yes | `needed`, `viewer_permissions` |
| 15 | yes | `needed`, `commenter_permissions` |
| 16 | yes | `needed`, create and link commands; m5 |
| 17 | yes | `needed`, `person_decision` |
| 18 | yes | `inherited`, group grants |
| 19 | yes | `inherited` max, `lower_grant_progress` |
| 20 | yes | `inherited` stop, `restriction_cuts_above`; M6 |
| 21 | yes | `private_role` space override |
| 22 | yes | `manager_grant` on Restrict, `restrictor_keeps_manager` |
| 23 | yes | `private_role` ignores `Admin` |
| 24 | yes | `grant_decision`, `recover` |
| 25 | yes | `person_decision`, `token_decision`; M6 |
| 26 | yes | no guard; `progress_recovery`; m3 |
| 27 | yes | `admin_is_not_content_access` |
| 28 | yes | `audit_events`, `audit`, space delete; M3, m10 |
| 29 | yes | `last_admin`, `removal`, all removal paths |
| 30 | yes | `creates_space`, `creator_groups`, CreateSpace grant |
| 31 | yes | `scope_match`, `ceiling_valid`; B1 |
| 32 | yes | replaced by 47 |
| 33 | yes | editor cap, `token_decision`, `admin_actor` |
| 34 | yes | replay per request |
| 35 | yes | `public_path` |
| 36 | yes | `link_path`, `can(Share)` kind check |
| 37 | yes | `unexpired` |
| 38 | yes | `link_creator_role`, `LinkRevoked` |
| 39 | yes | `public_role`, agent link cap |
| 40 | yes | `masked`, `read_answer`, lookup; B1, m6 |
| 41 | yes | `lookup` uses `can` |
| 42 | yes | replay per request |
| 43 | yes | `apply_live`, `refresh`; M5 |
| 44 | yes | `write_grant`, `grant_keys_are_unique` |
| 45 | yes | `revoke_link` |
| 46 | yes | `role` group branch |
| 47 | yes | `allowance`, `agent_private`, `agent_role` |
| 48 | yes | lifecycle agent commands; B1, m10 |
| 49 | yes | `creator_fact`, `agent_link_case` |
| 50 | yes | `unexpired` strict |
| 51 | yes | `delete_subtree`, `all_below`, tombstones |
| 52 | yes | `authority.move`, `mutations.move`; M6 |
| 53 | yes | `person`, `sync` DisableUser; m3, m4 |
| 54 | yes | `scope_readable`, `within_scope` |
| 55 | yes | sync lifecycle, `delete_group` |
| 56 | yes | `recover`, genesis admin |
| 57 | yes | `next_id`, `reserve`; m6 |
| 58 | yes | `tick`, link-bound `recheck`; m7 |
| 59 | yes | `list_grants`, `grant_decision`; M2, M4 |
| 60 | yes | `RestrictGrant`, `unrestrict`; M1 |
| 61 | yes | token commands, agent link cap; m2 |
| 62 | yes | `person` RenameGroup/DeleteGroup |
| 63 | yes | `evolve` Restrict/Unrestrict guards |
| 64 | yes | `control_ceiling`, `token_control` |
| 65 | yes | `visible`, `space_directory`; M2 |
