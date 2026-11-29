# Review 6: cleared areas and coverage

[Review 6 index](../REVIEW-6.md)

## Brief items

1. Degenerate kernels. "Rejects everything" fails the universal progress
   laws and the 64 closed cases. "Grants everything" fails the negative
   content laws and the agent bounds. "Grants nothing" fails
   `progress_group_case` and the round-6 read checks. Eleven mutants ran
   (see [mutants](mutants.md)). All eight REVIEW-5 survivors now fail a
   closed case. Of three new rule-84 mutants, `geoff` fails a closed
   case. `geanyjoin` and `genoappoint` pass the closed cases. Only the
   open exact-content law separates them from the reviewed kernel (mn2
   for `genoappoint`). No new mutant breaks a content, account or group
   authority rule and still passes every law.
2. Unnamed records. `kernel/replay.bend` (`evolve`) did not change since
   `4d52d42`. The new kernel file `group-exposure-audit.bend` is a view of
   the accepted history. It adds no fact to any snapshot. The
   `space_events` change only merges the `FirstSignIn` branch into the
   general branch. For `FirstSignIn`, `space_entry` is false, and no
   admin can gain a role through a sign-in, so the order of entries is
   unchanged. Clean.
3. Premises. The new helpers `person_admin_only`, `sync_target` and
   `admission_fact` are code, not comments. The `local_group_authority`
   premise holds for user 3 in `local_group()`. The first-sign-in premise
   holds in `sign_in_has_no_extra_authority_case`. The sync premise is
   the reachable state only. Clean.
4. Contradictions. I paired the changed laws with the laws on the same
   commands. `local_group_authority` against
   `admin_user_lifecycle_succeeds` and
   `admin_group_and_creator_changes_succeed`: the premises are disjoint
   (admin and non-admin). `system_actors_have_limited_scope` against
   `sync_membership_succeeds`, `user_enable_respects_disable_source` and
   `admin_user_lifecycle_succeeds`: every sync success they claim has a
   synced target. The sign-in frame against the `expected_role`
   conjunct: `GrantUser` with subject `u` is outside the frame.
   Malformed input: sync `CreateGroup{0, True}` passes `sync_target` but
   the kernel rejects `g = 0`; the law only forbids, so no conflict.
   Clean.
5. Readings. `reading/group-exposure-audit.md` matches both projections,
   including the choices behind MD1 (lines 31-33) and MD2 (lines 43-44).
   It does not state the side effect in mn1. The changed readings for
   `local_group_authority`, `system_actors_have_limited_scope`, the
   sign-in frame, the round-6 cases and `contradictions.md` match their
   laws. Rule rows 1-84 occur exactly once in `LAWS-READING.md`.
6. Unenforced or differently decided rules: 28, 80, 84 (MD1, MD2). The
   kernel decides no rule differently from INTENT; the gaps are in what
   rule 84 leaves open.
7. Undecided intent: Q42 (MD1), Q43 (MD2), Q44 (mn3).

## Other areas I cleared

- Rule-84 kernel against intent. The kernel filters the grant set to
  groups that contain the marked group and recomputes `private_role`.
  The intent finds one group grant with a higher rank and checks
  `link_path` or a space-manager grant. Restrictions, nesting, the
  space-manager exception and `everyone` (group 0 contains no group)
  give the same answer in both. The probe found no mismatch on nine
  histories, including unrestrict (`restrict_cycle`, `[1, 0, 1, 4, 0]`)
  and a token self-join (`token_join`, `[1, 1, 3, 0]`).
- Provenance. Only accepted `AddMember` events mark a join. `SetMembers`
  is sync-only. A person actor must be active and a token must have a
  live owner, so the two `acts_as` versions agree on reachable states.
  Deleted group ids cannot come back (`group_fresh`), and deleted users
  cannot sign in again.
- Reader policy. `space_audit_reader_policy` did not change. Rule-84
  entries go to the same readers as other space entries.

## Rule coverage

| Rules | Checked | Note |
|---|---|---|
| 1-6 | yes | |
| 7-8 | yes | REVIEW-5 mn1 fixed |
| 9-27 | yes | |
| 28 | yes | MD1, MD2, mn1, mn3 |
| 29-30 | yes | REVIEW-5 MC1, MC3 fixed |
| 31-52 | yes | |
| 53 | yes | REVIEW-5 MC1, MC3, mn1 fixed |
| 54 | yes | |
| 55 | yes | REVIEW-5 MC1, mn1, mn2 fixed |
| 56-61 | yes | |
| 62 | yes | REVIEW-5 mn1 fixed |
| 63-69 | yes | |
| 70 | yes | REVIEW-5 mn1 fixed |
| 71-73 | yes | |
| 74 | yes | MD2 |
| 75-79 | yes | |
| 80 | yes | MD1, MD2, mn3 |
| 81 | yes | |
| 82 | yes | REVIEW-5 MC3, mn2 fixed |
| 83 | yes | |
| 84 | yes | MD1, MD2, mn1, mn2, mn3 |
