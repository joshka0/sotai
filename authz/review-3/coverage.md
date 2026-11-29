# Review 3: cleared areas and intent coverage

[Review 3 index](../REVIEW-3.md)

## What I checked to clear each area

1. **Degenerate kernels.** Seven mutants ran (see [reproduce.md](reproduce.md)).
   The three REVIEW-2 mutants (`r2audit`, `r2grants`, `r2recheck`) now fail
   the closed cases. I did not run the three total degenerations; by
   reading, each one breaks a closed case. Rejecting every command breaks
   `progress_creation`. Granting nothing breaks `progress_lower_grant`.
   Granting everything breaks the denials in `progress_restriction` and
   `progress_disabled`.
   Two partial degenerations survive: MA1 (audit over-inclusion) and MA2
   (editor move and delete denied).
2. **Commands that change records they do not name.** I read every case
   of `evolve` (`kernel/replay.bend:64-96`) and its helpers. Each case
   changes only the named resource, its subtree, the named group, user,
   or agent, plus the effects that INTENT ties to the command: the
   restrictor grant (rules 22, 67), the creator's manager grant (rule 30),
   subtree cleanup (rule 51), group cleanup (rule 55), user and agent
   cleanup (rule 73). `set_field(RestrictGrant, r, …)` drops other origins
   on `r`, but no origin can exist while `r` is open: unrestrict, any grant
   on the key, subtree delete, and user delete remove it. Clear.
3. **Premises that never hold, comment-only helpers.** Every new law has a
   reachable witness in the closed cases or probes:
   `moves_do_not_widen_without_manager` (`widening_case`, manager move),
   `unrestrict_restores_prior_grant` (`origin_case`),
   `grant_listing_is_exact` (`grant_results_case`),
   `deleted_user_has_no_authority_records` (`delete_user_case`),
   `user_enable_respects_disable_source` (`sync_enable_case`),
   `admin_agent_revocation_records_readable_event` (probe `m10`). The only
   comment-only obligations are native: the tick schedule (`sessions.bend:24`)
   and the move clock (mn5).
4. **Contradictions.** I paired each new law with the older laws on the
   same command: `admin_user_lifecycle_succeeds` with
   `user_enable_respects_disable_source` (enable is exempt under
   `SyncDisabled`); `admin_recovery_succeeds` and
   `manager_policy_changes_succeed` with the hidden/missing law (their
   targets are visible); `agent_cannot_administer` with
   `local_manager_membership_succeeds`; `reject_group_cycle` on
   `AddMember{g, Group{g}}` (both reject). By reading, I also checked
   malformed input: rank 0 or 5, resource 0, group 0, user 0, and missing
   link ids. No two laws demand different outcomes. Clear.
5. **Readings.** I read every reading file against its law. Findings:
   mn6 and the audit sentence in MA1. The rest match.
6. **Rules no law enforces, or decided differently.** MA1 (rules 28,
   40, 72) and MA2 (rules 16, 51, 52). No rule is decided against INTENT.
7. **Intent gaps beyond Q1-Q31.** Q32-Q35 in mn1-mn4. User creation after
   genesis is outside INTENT (rule 2 is sign-in) and stays a native
   boundary, as the reading says.

## Coverage table

"Yes" means that I traced the rule to a definition and a law or case,
and probed it where a defect was plausible.

| Rules | Checked | Notes |
|---|---|---|
| 1-2 | yes | Types and native boundary. |
| 3 | yes | `disabled_user`, `disabled_person_commands_fail`, agent owner gate. |
| 4-8 | yes | Probe `m1g`; membership laws. |
| 9-10 | yes | `actor_owner`, `anonymous_sources_only`. |
| 11-12 | yes | Tree, grant inheritance. |
| 13-15 | yes | Role table laws. |
| 16 | yes | MA2: editor move/delete progress missing. |
| 17-21 | yes | Restriction laws; probe `m1`. |
| 22 | yes | `restrictor_keeps_manager`. |
| 23-27 | yes | Admin and recovery laws. |
| 28 | yes | MA1. |
| 29-30 | yes | Last admin, creator. |
| 31-34 | yes | Agent bounds; mn2. |
| 35-39 | yes | Publication and link laws; mn2. |
| 40 | yes | MA1, mn3, mn4. |
| 41-42 | yes | Lookup law, current replay. |
| 43 | yes | mn1. |
| 44-46 | yes | Grant keys, link revocation, group requests. |
| 47 | yes | mn2. |
| 48 | yes | Probe `b1`; mn3. |
| 49-50 | yes | `agent_link_case`; mn5. |
| 51 | yes | MA2. |
| 52 | yes | MA2, mn5. |
| 53-56 | yes | Lifecycle, lookup scope, sync, recovery; mn7. |
| 57 | yes | Allocation law; mn3 (agent ids). |
| 58 | yes | mn1; native schedule obligation. |
| 59 | yes | `grant_listing_is_exact`; mn4. |
| 60 | yes | Superseded by 67. |
| 61 | yes | Token control cases. |
| 62-65 | yes | Group lifecycle, repeat policy, control ceiling, admin visibility. |
| 66 | yes | MA2, mn4, mn5. |
| 67 | yes | Probe `m1`, `origin_case`. |
| 68 | yes | Probe `m2`. |
| 69 | yes | mn1, mn2. |
| 70 | yes | Probe `m45`. |
| 71 | yes | Probes `m45`, `n6`; mn7. |
| 72 | yes | MA1; probes `m10`, `n6`. |
| 73 | yes | Probe `m3`. |
| 74 | yes | `group_metadata_respects_reader_authority`. |
