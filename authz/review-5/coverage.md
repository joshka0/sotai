# Review 5: cleared areas and coverage

[Review 5 index](../REVIEW-5.md)

## Brief items

1. Degenerate kernels. "Rejects everything" fails the universal progress
   laws and the 57 closed cases, including the new sign-in cases.
   "Grants everything" fails the negative content laws and the agent
   bounds. Thirteen mutants ran (see [reproduce](reproduce.md)). REVIEW-4's
   five survivors now fail a closed case or a law instance. Eight new
   mutants survive: five for non-admin persons (MC1), one for sign-in
   (MC3), two for sync targets (mn1). Each of these keeps the content
   rules intact but breaks an account or group authority rule.
2. Unnamed records. I read every `evolve` case. The changed ones are
   clean: `FirstSignIn` writes only the new user's `KnownUser`, `Active`,
   `SyncedUser`, and `GrantUser` tuples. `RevokeAgent` adds `AgentRevoked`
   and drops only `GrantAgent` tuples for that agent. `DeleteUser` adds
   `UserDeleted`. Every other case is unchanged since `d8ece23`. The laws
   do not frame `FirstSignIn`: MC3.
3. Premises. New premises hold in concrete histories: the first sign-in
   premise in `first_sign_in_case`; the new move conjunct at `hidden()`
   (probe `mn4`, the conjunct is true and the move is rejected); the token
   revoke conjunct in `token_link_revoke_case`; the generalized creator
   premise in `group_creator_case`. No premise uses a kernel admission or
   audit helper. `intent-admission.bend` and `intent-audits.bend` use only
   kernel vocabulary (`V.can`, `V.visible`, `Subjects`, `Tree`). Clean.
4. Contradictions. I paired each new or changed law with the laws on the
   same command: `system_actors_have_limited_scope` against
   `sync_membership_succeeds`, `admin_user_lifecycle_succeeds`,
   `user_enable_respects_disable_source`, and
   `admin_group_and_creator_changes_succeed` (all sync forms they need are
   allowed); the token allowlist against `editor_creates_children_and_links`
   and `agent_cannot_grant`; manager revoke progress (`grant_value > 0`)
   against `foreign_agent_commands_are_not_found` (`grant_value == 0`);
   the Forbidden move conjunct against hidden/missing masking (an actor
   with `Edit` and `Create` sees both endpoints) and `editor_safe_move_succeeds`.
   Malformed input: an invitation with role 0, resource 0, a link id, or
   inviter 0 is `Invalid` in the kernel and false in `valid_invite`. A
   revoke of `Anonymous` cannot match a tuple: no user 0 exists. Clean.
5. Readings. Two say more than their laws: `reading/admission.md:36`
   (MC3) and `reading/contradictions.md:45-46` (MC2). The rule 30, 53, and
   55 rows list only progress laws (MC1). The new rows 80-83 and the
   changed readings for rules 33, 81, `moves_do_not_widen_without_manager`,
   and `grant_keys_are_unique` match their laws.
6. Unenforced or differently decided rules: 28 and 80 (MC2); 29, 30, 53,
   55 (MC1); 82 (MC3); 7, 8, 55, 70 for sync targets (mn1). The kernel
   decides no rule differently from INTENT.
7. Undecided intent: Q41 (MC2). The adapter obligation in mn2 is an
   interface gap with a proposed fix; it becomes a Question only if the
   operator wants sign-in to apply Entra groups.

## Other areas I cleared

- Rule 83 authority. `can_give` (`kernel/admission.bend:30-32`) uses the
  same tests as `grant_decision`: manager on the target, or an active
  admin with rule 65 visibility. It reads the prefix, so a grant in the
  same invitation cannot raise the inviter. `dropped_invitation_case` and
  `demoted_inviter_case` pass.
- Admission audit routing. Applied entries are attributed to
  `Person{inviter}`; drops are `InvitationGrantDropped`. Both route by the
  retained space of the target, also for a deleted target. The kernel
  (`space_of`) and the intent (`beneath`) agree on this.
- Rule 81 privacy. A manager's revoke of a foreign agent with no grant
  stays `NotFound`. With a grant, it succeeds. The grant list already
  shows the tuple, so the different answers reveal nothing new.
- Rule 80 routing. Token membership edits by an admin's token are
  routed too, in both the kernel and the intent.

## Rule coverage

| Rules | Checked | Note |
|---|---|---|
| 1-6 | yes | |
| 7 | yes | mn1 |
| 8 | yes | mn1 |
| 9-27 | yes | |
| 28 | yes | MC2 |
| 29 | yes | MC1, MC3 |
| 30 | yes | MC1 |
| 31-52 | yes | |
| 53 | yes | MC1, MC3, mn1 |
| 54 | yes | |
| 55 | yes | MC1, mn1, mn2 |
| 56-61 | yes | |
| 62 | yes | mn1 |
| 63-69 | yes | |
| 70 | yes | mn1 |
| 71-73 | yes | |
| 74 | yes | MC2 |
| 75-79 | yes | |
| 80 | yes | MC2 |
| 81 | yes | |
| 82 | yes | MC3, mn2 |
| 83 | yes | |
