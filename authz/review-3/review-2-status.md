# Review 3: status of the REVIEW-2 findings

[Review 3 index](../REVIEW-3.md)

I did not rely on `REVISION-3.md`. Each row gives the evidence that I ran
at `c65e7db`. Probe outputs use the encoding in the index. Probe and mutant
sources are in [reproduce.md](reproduce.md).

| Finding | Status | Evidence |
|---|---|---|
| B1 agent scope oracle | Fixed | Probe `b1`, output `[0, 7, 7, 7, 0, 7, 7]`: the REVIEW-2 sequence now gives `NotFoundReason` for hidden folder 2, page 3, missing 77, hidden space 1, and missing 78. `Attempt` has `TryCreateAgent` and `TryEditAgent` (`laws/privacy-commands.bend:20-21`). `command_targets` adds scope roots (`kernel/commands.bend:82-83`). `scope_case` passes. |
| M1 unrestrict deletes an earlier grant | Fixed | Probe `m1`, output `[1, 4, 1]`: user 3's earlier manager grant on folder 2 survives restrict and unrestrict. `origin_case` checks prior manager, prior editor, and a same-value regrant. Rule 67 answers Q24. The law `unrestrict_restores_prior_grant` compares grant values in the history, not the origin marker. |
| M2 directory gives manager tuples | Fixed (rule 68) | Probe `m2`, output `[0, 1, 0]`: viewer 4 still gets `GrantsNotFound`, sees the space managers (allowed by rule 68), and anonymous sees none after publication. `lookup_has_only_matching_unique_resources` states the signed-in and anonymous policy. |
| M3 audit view not pinned | Partly fixed | Reader policy fixed: REVIEW-2 mutant `m-audit` (no `Audit` check) now fails the closed cases (`False{}`), and `space_audit_reader_policy` forbids it. The tautological premise is gone. Routing still compares against the kernel's own event lists: see MA1. |
| M4 grant list may be empty | Fixed | REVIEW-2 mutant `m-grants` (always `GrantsNotFound`) now fails the closed cases (`False{}`). `grant_listing_is_exact` requires `GrantResults` with unique, real, complete tuples. |
| M5 session ranks pinned to `recheck` | Fixed | REVIEW-2 mutant `m-recheck` (rank 0 when `now > 0`, no link) now fails the closed cases (`False{}`). `session_rank_matches_current_permissions` ties `recheck` to `role` and `link_access` through `policy_rank`, which does not call `recheck`. |
| M6 editor move widens access | Fixed (rule 66) | `widening_case` passes: editor 3 is rejected, manager 2 is accepted. `moves_do_not_widen_without_manager` quantifies the gained reader and does not call `Exposure.widens`. New concerns: MA2, mn4, mn5. |
| m1 membership reveals structure | Fixed | Probe `m1g`, output `[1, 1, 1, 1, 1]`: user 3 gets `Forbidden` for a cycle, a missing group, a valid user, and synced group 50. |
| m2 link removes agent access | Fixed (rule 69) | `agent_link_keeps_access_case` passes. Probe `n3`: agent 90 with expired link 4 still has `check(Edit)` on page 3. The session side is open: see mn1. |
| m3 deleted user's records remain | Fixed (rule 73) | Probe `m3`, output `[1, 0, 0, 2]`: after admin 1 deletes user 2, the directory lists no user-2 manager and user 2's grant on space 1 is `0`. `Revoke{1, User{2}}` is `Invalid`; nothing is left to revoke. `deleted_user_has_no_authority_records` quantifies surviving facts. |
| m4 admin overrides sync disable | Fixed (rule 70) | Probe `m45`, first value `1`: admin `EnableUser{4}` after a sync disable is `Forbidden`. `sync_enable_case` passes. |
| m5 manager cannot delete space | Fixed (rule 71) | Probe `m45`, second value `100`. Probe `n6`, output `[3, 0]`: after manager 2 deletes space 1, admin 1 reads 3 audit entries and user 2 reads none. |
| m6 global creation count | Recorded | `reading/state.md:39-42` makes opaque native ids an obligation. Accepted as a native obligation. |
| m7 deadline scheduling | Recorded | `reading/views-sessions.md:58-62` lists the scheduling obligation. Accepted as a native obligation. |
| m8 readings overclaim | Fixed | The four sentences now match the kernel: `views-sessions.md:39-41`, `commands-admin.md:10-13`, `audits.md:14-18`, `tree-roles.md:24-27`. New overclaims: mn6. |
| m9 redundant laws | Mostly fixed | All twelve removed names are absent from `laws/`, `kernel/`, and `Kernel.bend` (`grep -rlw`). Helper premises remain in some progress laws: mn7. |
| m10 audits without a reader | Fixed (rule 72) | Probe `m10`, output `[1, 1, 0]`: after admin 1 revokes agent 91, owner 2 and admin 1 each read one entry, and user 3 reads none. `agent_audit` is exported (`Kernel.bend:53-54`). |
