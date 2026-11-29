# Review 4: cleared areas and coverage

[Review 4 index](../REVIEW-4.md)

## Brief items

1. Degenerate kernels. "Rejects everything" and "never makes progress"
   fail the universal progress laws for grant/revoke, policy, create,
   link, move, delete, membership, sync, admin lifecycle, recovery, and
   agent lifecycle, and fail the 45 closed cases. "Grants everything"
   fails the negative laws (`disabled_user`, `restriction_cuts_above`,
   `anonymous_sources_only`, the agent bounds, `grants_are_private`).
   Gaps found: actor scope for tokens and sync (MB2), the move reason
   (mn4), two progress paths (mn5). Ten mutants:
   REVIEW-3's `move`, `delete`, `spaceaudit`, `agentaudit` now fail;
   `creatorgroup`, `tokenrevokelink`, `widencode`, `tokenadmin`,
   `syncadmin` survive.
2. Unnamed records. I read every `evolve` case. Each changes only its
   named key, plus documented effects: Restrict's manager grant (rule 22),
   Unrestrict's restore (rules 60, 67), id reservation (rules 57, 77),
   subtree pruning (rule 51), group cleanup (rule 55), user cleanup and
   agent revocation markers (rule 73). `move` sets one parent field.
   Clean. mn2 is the opposite: a record that revocation does not clear.
3. Premises. The new progress premises hold in `world()` (probe `pd`).
   `foreign_agent_commands_are_not_found` holds for user 3 and agent 1.
   Every state law has a reachable premise; the 13 others are closed.
   The `tick` schedule is a stated native obligation, not a law premise.
   Clean.
4. Contradictions. I paired each new or changed law with the laws on the
   same commands: foreign-agent privacy against manager grant progress,
   hidden/missing masking, owner-only edit, and same-denial; safe-move
   progress against the widening law (argued in
   [REVIEW-3 status](review-3-status.md)); delete progress against
   subtree unreadability; exact audits against reader policies. Malformed
   input: invalid rank or scope with a foreign or missing agent gives
   `NotFound` in both the kernel and every law. Clean.
5. Readings. Two say more than their laws: `commands-admin.md:17` (mn1)
   and the rule 33 row (MB2). The rest match, including the corrected
   REVIEW-3 sentences.
6. Unenforced or differently decided rules: rule 28 (MB1), rule 33 (MB2),
   rule 78 second sentence (mn4). No rule is decided against INTENT
   except the MB1 path.
7. Undecided intent beyond Q1-Q36: Q37 (MB1), Q38 (mn1), Q39 (mn3).

## Rule coverage

Every rule was checked against definitions, laws, and readings. "Note"
names a finding.

| Rules | Checked | Note |
|---|---|---|
| 1 | yes | |
| 2 | yes | mn3 |
| 3-5 | yes | |
| 6 | yes | mn3 |
| 7 | yes | |
| 8 | yes | MB1 |
| 9-22 | yes | |
| 23 | yes | MB1 |
| 24 | yes | mn1 |
| 25-26 | yes | |
| 27-28 | yes | MB1 |
| 29 | yes | |
| 30 | yes | mn5 |
| 31-32 | yes | |
| 33 | yes | MB2 |
| 34-43 | yes | |
| 44 | yes | mn1, mn2 |
| 45 | yes | mn5 |
| 46 | yes | |
| 47 | yes | mn1 |
| 48 | yes | MB2, mn2 |
| 49 | yes | mn5 |
| 50-52 | yes | |
| 53 | yes | MB2, mn3 |
| 54 | yes | |
| 55 | yes | MB1, MB2, mn3 |
| 56 | yes | MB1 |
| 57-60 | yes | |
| 61 | yes | mn5 |
| 62-76 | yes | |
| 77 | yes | mn1 |
| 78 | yes | mn4 |
| 79 | yes | mn1 |
