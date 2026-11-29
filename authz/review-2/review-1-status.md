# Review 2: REVIEW-1 status and cleared areas

[Review 2 index](../REVIEW-2.md)

| Finding | Status | Evidence |
|---|---|---|
| B1 create-id oracle | Fixed | `CreateSpace{}`, `CreateFolder{parent}`, `CreatePage{parent}`, `CreateLink{resource, expiry}` carry no id (`kernel/types.bend:84-88`). `allocation_case` passes. `hidden_and_missing_command_outcomes_agree` covers create on a hidden parent. A new oracle exists on another path (B1 in [blocker and major findings](blocker-and-major.md)). |
| M1 session lower bound | Partly fixed | `exact_sessions` pins count, order, identity, and `rank == recheck` (`laws/support.bend:86-98`). `recheck` itself is unpinned: mutant `m-recheck` passes (M5). |
| M2 link expiry in sessions | Fixed in the model | `tick` (`kernel/sessions.bend:25-26`), `expired_link_sessions_close_at_tick`, `expiry_case` passes. The deadline schedule is a comment (m7). |
| M3 no "if" laws | Fixed | `manager_grant_revoke_succeed`, `manager_policy_changes_succeed`, `editor_creates_children_and_links`, `local_manager_membership_succeeds`, `sync_membership_succeeds`, `admin_recovery_succeeds`, `admin_user_lifecycle_succeeds`, `owner_agent_lifecycle_succeeds`, `admin_group_and_creator_changes_succeed`. Each REVIEW-1 counterexample kernel now breaks one of them. |
| M4 degenerate lookup/read | Fixed | `lookup_has_only_matching_unique_resources` (containment, type, uniqueness), `readable_answer_is_found`. |
| m1 grant probe | Fixed | `grant_decision` checks authority first (`kernel/delegation.bend:34-36`). Probe `probe3`: user 3's `Grant{1, User{2}, 3}` and `Grant{1, User{4}, 3}` both give `Forbidden` (`[1, 1, ...]`). |
| m2 restrictor grant outlives unrestrict | Fixed, with a new defect | Rule 60 decided it. Probe `probe3`: after restrict, unrestrict, and space revoke, user 2 cannot read page 3 (`0`). Unrestrict now removes too much (M1). |
| m3 token create/membership | Fixed | Rules 61 and 64 decide it. `agent_control_case` (both files) passes. |
| m4 user 0 sentinel | Fixed | `actor_owner` returns `Maybe` (`kernel/subjects.bend:56-62`). Probe `probe3`: `reachable(Genesis{0, [2], []})` and `reachable(Genesis{1, [0], []})` are both false (`0`, `0`). |
| m5 vacuous premises | Fixed | `RevokeLink` is decided (`kernel/authority.bend:49-51`); `link_revocation_case` reaches a revoked link. `admin_removal_case` removes a non-last admin. |
| m6 misplaced comments | Fixed | I read the comment above every law; each names its own law. No file ends in an orphan comment (scan of `laws/*.bend` and `kernel/*.bend`). |
| m7 audit law too narrow | Not fixed in substance | The law now quantifies over every command, but its premise is the audit filter itself (M3). |
| m8 disabled commands | Fixed | `disabled_person_commands_fail` (`laws/subjects-groups.bend:82-89`). |
| m9 check/apply drift | Fixed | `accepted_create_and_share_pass_check` (`laws/transition-effects.bend:82-89`). |
| m10 "older" wording | Fixed | `reading/agents-public.md:28-29` says "publications above it". |

## Checked areas with no finding

1. **Degenerate kernels.** A kernel that rejects every command fails the
   closed laws (`progress_creation` needs an accepted `CreateSpace`) and
   the universal "if" laws on genesis states (for example
   `admin_user_lifecycle_succeeds` and `owner_agent_lifecycle_succeeds`
   bind on the bootstrap admin). A kernel that grants nothing fails
   `progress_*`. A kernel that grants everything fails the negative
   conjuncts (`progress_lower_grant` requires that user 4 cannot read
   folder 2) and `restriction_cuts_above`. The partial degeneracies that
   remain are M3, M4, and M5.
2. **Commands that change records they do not name.** I read every
   `evolve` branch (`kernel/replay.bend:63-95`) and every mutation helper.
   Implicit effects: restrictor grant and origin (rules 22, 60), creator
   grant (rule 30), link creator (rule 49), subtree pruning (rule 51),
   group cleanup (rule 55), user removal (rule 53). All are named by
   INTENT. The one over-reach is M1. `RenameGroup` leaves the projection
   unchanged by design.
3. **Premises and comment-only helpers.** Every helper that a law uses is
   code. Every premise is reachable: I traced a witness for each law
   with a non-trivial premise (for example `everyone_space_creator` via
   `GrantCreator{Group{0}}`, `disabled_user` via seed user 5,
   `revoked_link_grants_nothing` via `link_revocation_case`). The only
   comment-defined obligation is the deadline schedule (m7).
4. **Contradictions.** I paired laws that share a command or a view:
   `hidden_and_missing_command_outcomes_agree` with
   `admin_recovery_succeeds` and `editor_creates_children_and_links`
   (the hidden premise excludes both), `unauthorized_grant_revoke_have_same_denial`
   with `admin_recovery_succeeds` (disjoint premises),
   `everyone_immutable` with `sync_membership_succeeds` (group 0 is never
   synced), `local_manager_membership_succeeds` with `Group{0}` as member
   (allowed, acyclic), `restriction_cuts_above` with
   `space_manager_crosses_restriction`, and malformed inputs (rank 0 or 5,
   `Anonymous` grantee, `Agent` member, resource 0, missing link id,
   move into own subtree). No pair conflicts.
5. **Fuel bounds and termination.** `group_walk` visits each group once;
   tree walks are bounded by `1 + length`; ids are fresh, so the tree has
   no cycle in reachable states.
6. **Masking.** For every command in `command_targets`, a rejection on a
   hidden target gives `NotFoundReason`, equal to a missing target. Move
   checks both endpoints. `RevokeLink` on a missing link maps to target 0,
   which nobody can read, so it also gives `NotFoundReason`. B1 is the
   gap.
7. **Rule 56 narrowed by rule 65.** An admin cannot grant on a hidden
   folder or page, but can grant themselves space manager and then reach
   every child through rule 21. The reading states this. No finding.
