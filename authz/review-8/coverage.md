# Review 8: cleared areas and coverage

[Review 8 index](../REVIEW-8.md)

## Brief items

1. **Degenerate kernels.** Six mutants, each in a fresh copy, make
   `check-closed.bend` return `False{}`: `apply` rejects every command;
   `apply` accepts every command; `can` denies every non-audit, non-share
   action; `can` allows every such action; replay ignores every event;
   the admin log returns `Nil{}`. The law set also has positive claims
   for every command family (`manager_grant_revoke_succeed`,
   `editor_creates_children_and_links`, `sync_membership_succeeds`,
   `admin_user_lifecycle_succeeds`, `owner_agent_lifecycle_succeeds`,
   `authorized_deletion_succeeds`, `editor_safe_move_succeeds` and
   others). Cleared.
2. **Commands that change records they do not name.** I read each case
   of `evolve` (`kernel/replay.bend:65-98`) and its helpers. Each changes
   only tuples keyed by the command's resource, subject, group, user or
   new id. Side effects are named by the rules: a grant clears the
   restore marker of the same key (rule 67); delete prunes the subtree
   (51) and a user's records (73); group delete removes its edges and
   grants (55); revoke agent drops the agent's grants. Cleared.
3. **Premises that never hold, or helpers defined only in comments.** I
   read the premise of every law. I found none that no reachable state
   can satisfy; most have a closed case that satisfies them. Comments that state a
   native duty (`tick` at each deadline, names as native data, the sync
   adapter filter) state boundaries, not helpers that a law needs.
   Cleared.
4. **Contradictions, also on malformed input.** I compared each success
   law with the denial laws on the same commands. The premises are
   disjoint: manager or admin recovery against non-manager denial;
   visible targets against `hidden_and_missing_command_outcomes_agree`;
   synced group (never id 0) against `everyone_immutable`. Malformed
   input (rank 0 or 5, `Anonymous` grantee, `Restrict{0}`, inviter 0,
   missing agent) is rejected by the kernel, and every law that names it
   expects a rejection. Cleared.
5. **Readings.** The rule 87 readings match the law (see
   [status](status.md)). One reading says more than the spec:
   `reading/subjects-groups.md:22-23` (mn1). Other readings I compared
   with their laws: subjects and groups, tree and roles, audits, admin
   membership log, intent map rows 1-87. Cleared apart from mn1.
6. **INTENT rules not enforced or decided differently.** mn1 (rule 7).
   All other rules: see the table below.
7. **Intent the spec does not decide.** mn2 (cross-space moves and the
   audit, Q47), mn1 user part (Q48), mn3 (manager-only groups at
   promotion, Q49).

## Areas I looked at and cleared

- Last-admin guard (rule 29): `other_admin` counts only active admins.
  Local disable, sync disable, delete and demote of the last active admin
  each return `LastAdmin`.
- Masking (rule 40): every rejected command with a hidden target returns
  `NotFoundReason`, also for both ends of a move and for agent scopes.
- Grant privacy (rule 59): authority is checked before grantee shape, so
  a non-manager gets the same `Forbidden` for grant and revoke.
- Invitation redemption (rule 83): the kernel `can_give` and the intent
  `grant_allowed` are the same predicate in different words.
- Admin log exactness: the kernel and intent projections pick the same
  admin ids, the same group ids, the same order, and the same reader.
- Disabled users (rule 3): every view and command checks `active`,
  including link creators, agents, group views and the admin log.
- Agent role (rules 47, 69, 76): `min(user, editor, max(ceiling, own))`,
  then `max` with publication or link viewer.

## Rule coverage

| Rules | Checked | Note |
|---|---|---|
| 1-6 | yes | Subjects, `active`, nesting, cycle check, `everyone` |
| 7 | yes | mn1 |
| 8-10 | yes | Local manager membership, agent owner, anonymous sources |
| 11-19 | yes | Tree, grants, role order, inheritance, lower grants |
| 20-23 | yes | Restriction cut, space-manager exception, restrictor grant, no admin content |
| 24-27 | yes | Manager authority, recovery, unmanaged space |
| 28 | yes | mn2 |
| 29-30 | yes | Last admin, space creator |
| 31-34 | yes | Ceiling, editor cap, token limits, current evaluation |
| 35-39 | yes | Publication, links, expiry, revocation, viewer cap |
| 40-43 | yes | Masking, lookup, current state, live refresh |
| 44-50 | yes | One role per key, link revoke, groups never request, agents, time |
| 51 | yes | Subtree delete and not-found refusal |
| 52 | yes | mn2 (cross-space case) |
| 53-56 | yes | User lifecycle, scoped lists, sync actor, admin grants |
| 57-65 | yes | Ids, deadlines, grant privacy, unrestrict, agent control, admin space view |
| 66-74 | yes | Widening moves, restore, managers metadata, link fallback, disable causes, space delete, audit readers, user delete, group views |
| 75-79 | yes | Link fallback, publication for agents, agent ids, move readers, rule 77 scope |
| 80, 84 | yes | Replaced by rule 85; no routing remains in code |
| 81-83 | yes | Revoke any grant, sign-in actor, invitation authority |
| 85 | yes | mn3 |
| 86 | yes | mn3 |
| 87 | yes | Fixed as stated; see [status](status.md) |
