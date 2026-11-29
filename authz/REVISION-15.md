# Authorization spec revision 15

Base: tag `spec-frozen-4` (proven as `kernel-proven-3`, 91 laws), on
`feat/access-matrix`. This revision models rules 105 to 111 of
[INTENT.md](INTENT.md), section "2026-10-29: access matrix", and rules 112
and 113, which answer questions on rules 107 and 108. Rules 114 to 119
answer the revision 15 questions. The spec author did not edit INTENT.md.
Review 15 fixes are applied; proof is pending.

There were **91 unique open laws and 90 closed cases**. There are now
**94 unique open laws and 96 closed cases**: 92 reachable-state laws and
the same two closed-input progress claims. Five laws change their text, two of
them with a new name. Four change through their helpers or cases. No law is
removed.

Reading: [Access matrix](reading/access-matrix.md).

## Changed definitions

| File | Change |
|---|---|
| `kernel/types.bend` | New `SpaceChange` (`SpaceGrant{space, grantee, role}`, `SpaceRevoke{space, grantee}`). `Command` gets `AdminBatch{changes}`, after `ConvertUser`. `Reason` gets `BatchRefused{refusals}`. New `Refusal{index, reason}`. `ReadAnswer` gets `FoundByAdminRead{}`, between `Found` and `NotFound`. |
| `kernel/views.bend` | The old `role` is now `granted_role`. New `admin_read`: a `User` request of an active admin, on a live resource. `role` is the higher of `granted_role` and viewer when `admin_read` holds. `visible` is `can(Read)` for every request. `read_answer` answers `Found` when `granted_role` gives viewer, else `FoundByAdminRead` when `admin_read` holds, else `NotFound`. |
| `kernel/delegation.bend` | `recover` drops its rank argument and holds only for an active admin, a live space and a user or group grantee. `grant_decision` uses it for revoke too. |
| `kernel/commands.bend` | The masking block moves above `person_decision`. New `space_grantee`, `change_decision`, `refusal`, `refusals`, `batch_verdict`, `nonempty` and `batch_decision`. `person_decision` sends `AdminBatch` to `batch_decision`. |
| `kernel/replay.bend` | New `change_command` and `change_grants`. `evolve` replays `AdminBatch` with `change_grants`. |
| `kernel/audits.bend` | `space_entry` routes an admin `Revoke` as an admin `Grant`. New `change_entries` and `batch_entries`; `space_events` adds a batch's entries. |
| `kernel/admission.bend` | `can_give`: an admin inviter gives a grant on a space only; on a folder or page the inviter must be its manager (rule 109). The unused `anonymous.bend` import is gone. |

Tokens, Sync and SignIn reach the existing `Forbidden` fallbacks for
`AdminBatch`. No other kernel file changed. The native evaluator must add
the new constructors. Contract encoding: `{"$": "AdminBatch", "changes":
[...]}`, `{"$": "SpaceGrant", "space": n, "grantee": s, "role": n}`,
`{"$": "SpaceRevoke", "space": n, "grantee": s}`, `{"$": "BatchRefused",
"refusals": [...]}`, `{"$": "Refusal", "index": n, "reason": r}` and
`{"$": "FoundByAdminRead"}`.

Effects on existing views, from the definitions above:

- `check`, `lookup`, `recheck` and live sessions give an active admin read
  on every live resource. An admin's live session on such a resource keeps
  rank viewer.
- `list_grants` answers an active admin for every live resource (rule 59).
- A refused admin command on a live folder or page answers `Forbidden` or
  `Invalid`, no longer `NotFoundReason`. An example is a folder delete
  without editor.
- An admin can no longer grant on a folder or page it reads but does not
  manage (rule 109). Before, rules 56 and 65 allowed it.

## New laws

All three are in [`laws/access-matrix.bend`](laws/access-matrix.bend) and
require a reachable state. Their helpers call no kernel batch decision,
audit routing or fold.

| Law | Kind | Statement |
|---|---|---|
| `admin_only_reads_are_marked` | Effect | For every request and resource, `read_answer` is `NotFound` exactly when `check` refuses read, and `FoundByAdminRead` exactly when the request is an active admin user whose rank without rule 105 is zero. |
| `admin_batch_matches_single_changes` | Progress, refusal, atomicity | For an active admin person, a nonempty batch is accepted, as one event, exactly when each change alone is accepted. Otherwise its refusal lists every refused change by index, in order, with the single command's reason; a change outside rule 108 gets `Invalid`, or `NotFoundReason` when its target is unreadable. An empty batch is `Invalid`. |
| `admin_batch_applies_changes_in_order` | Effect, frame | The batch event gives the same fact snapshot, and the same space audit for every reader and space, as its changes appended one by one as single `Grant` and `Revoke` events. |

The new support helper `user_rank` (in `laws/support.bend`) is a user's
rank without rule 105: zero unless active, else the higher of
`private_role` and `public_role`.

## Changed laws (rules 23, 27, 28, 56, 65, 83)

| Law | Change |
|---|---|
| `admin_adds_only_read` (was `admin_is_not_content_access`) | Rules 23 and 27 drove the old law. Now every user's `recheck` equals the higher of `user_rank` and viewer when the user is an active admin and the resource is live. The directory clause stays. |
| `admin_space_role_change_succeeds` (was `admin_recovery_succeeds`) | Rule 56 and 65 premises (visible space, folder or page) become a live space. The admin's `Grant` and `Revoke` both succeed, the grant sets the grantee's role to exactly `rank`, the revoke sets it to zero, and every other fact is unchanged (review 15 B1). |
| `grant_needs_manager_or_recovery` | The admin exception needs a space (`node_kind` 2); the visibility premise is gone. |
| `revoke_needs_manager` | New premise: not an admin revoke of a user or group on a space. |
| `agent_never_above_user` | The bound is the owner's `user_rank`, not the owner's `role` (rule 106). |
| `space_audit_contents_are_exact` | Helper `intent-audits.bend`: admin `Revoke` entries, and one entry per batch change, later changes first. |
| `local_group_authority` | Helper `actor-scope.bend`: `person_admin_only` includes `AdminBatch`. |
| `first_sign_in_applies_only_authorized_invitation_grants` | Helper `intent-admission.bend`: an admin inviter gives grants on spaces only. Without this change the helper would let an admin give folder grants, because rule 105 makes every folder visible to it. |
| `membership_revocation_is_current` | Rule 105: after the last effective membership is removed, read holds exactly for an active admin on a live resource (prover finding on `spec-frozen-5`). |
| `revision_progress` | Conjoins the six new cases. |

`agent_cannot_administer` and `system_actors_have_limited_scope` cover rule
111 unchanged: their allowlists do not contain `AdminBatch`.
`hidden_and_missing_command_outcomes_agree` keeps its text; its comment now
cites rule 105.

## Changed closed cases

Five existing cases stated that an admin cannot read content. They now
state rule 105 and rule 109 instead. No case is removed.

| Case | Change |
|---|---|
| `progress_creator_case` | The admin reads the new space and cannot comment. |
| `progress_recovery_case` | The admin reads the manager-less space and does not manage it. |
| `admin_visibility_case` | The admin reads the restricted folder without comment. Its grants on folder 2 and page 3 and its delete of folder 2 are `Forbidden`. The admin lists folder 2's grants; user 4 cannot. |
| `group_admin_audit_case` | Five space audit entries: the admin's earlier self-revoke is now audited (rule 108). |
| `cross_space_move_audits_admin_grants_case` | Checks that the admin cannot edit space 1, instead of that it cannot read it. |

## New closed cases

[`laws/access-matrix-cases.bend`](laws/access-matrix-cases.bend), conjoined
into `revision-cases.bend` and so into `check-closed.bend` and
`revision_progress`: `admin_read_case`, `admin_space_change_case`,
`admin_batch_case`, `admin_invitation_case`, `admin_group_role_case` and
`membership_removal_admin_case`. The
[reading](reading/access-matrix.md#closed-cases) describes each one.

## Rule-to-law map

| Rule | Enforced by |
|---|---|
| 23 (replaced by 105) | `admin_adds_only_read`. |
| 27 (amended by 105) | `admin_adds_only_read`, `original_progress`. |
| 28 (amended by 108) | `space_audit_contents_are_exact`, `space_audit_reader_policy`, `admin_space_change_case`. |
| 56 (narrowed by 109) | `admin_space_role_change_succeeds`, `grant_needs_manager_or_recovery`. |
| 65 (widened by 105) | `admin_adds_only_read`, `hidden_and_missing_command_outcomes_agree`. |
| 83 (with 109) | `first_sign_in_applies_only_authorized_invitation_grants`, `admin_invitation_case`. |
| 105 | `admin_adds_only_read`, `admin_only_reads_are_marked`, `admin_read_case`. |
| 106 | `agent_never_above_user`, `admin_read_case`. |
| 107 | `admin_only_reads_are_marked`, `admin_read_case`; the entry is native (rule 112). |
| 108 | `admin_space_role_change_succeeds`, `grant_needs_manager_or_recovery`, `revoke_needs_manager`, `space_audit_contents_are_exact`, `admin_space_change_case`. |
| 109 | `grant_needs_manager_or_recovery`, `revoke_needs_manager`, `policy_needs_manager`, `first_sign_in_applies_only_authorized_invitation_grants`, `admin_space_change_case`, `admin_invitation_case`. |
| 110 | `admin_batch_matches_single_changes`, `admin_batch_applies_changes_in_order`, `local_group_authority`, `admin_batch_case`. |
| 111 | `agent_cannot_administer`, `system_actors_have_limited_scope`, `admin_batch_case`. |
| 112 | `admin_only_reads_are_marked`; no read event in the model. |
| 113 | `admin_space_role_change_succeeds`, `admin_space_change_case`, `admin_group_role_case`. |
| 114 | `admin_only_reads_are_marked`; the application calls `read_answer` on open and live-session start only. |
| 115 | `admin_only_reads_are_marked`, `admin_read_case`. |
| 116 | `space_audit_contents_are_exact`, `group_admin_audit_case`, `admin_space_change_case`. |
| 117 | `admin_batch_matches_single_changes`, `admin_batch_case`. |
| 118 | `admin_batch_matches_single_changes`, `admin_batch_applies_changes_in_order`, `admin_space_role_change_succeeds`, `admin_batch_case`. |
| 119 | `first_sign_in_applies_only_authorized_invitation_grants`, `admin_invitation_case`. |

## Verification

Bend 2.0.36 ran on the Mac (arm64) with `BEND_NO_TELEMETRY=1`, one process
at a time, after `local-procs load` reported room for two one-core jobs.
`bend guide` ran before the Bend edit. No native binary, parallel runner or
subagent was used.

| Check | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | Exit 0; `ALL PROOFS CHECK`. |
| `bend authz/LAWS.bend --check-only` | Exit 1; exactly `94 TODOs found`, no parse or type errors. |
| `bend authz/laws/access-matrix-cases.bend` cases | `True{}` for all six cases. |
| `bend authz/check-closed.bend` | Exit 0; `True{}` for all 96 predicates (about 19 s). |
| Law bodies on concrete states | The bodies of the three new laws and of `admin_adds_only_read` and `agent_never_above_user` are `True{}` on 19 concrete instances: admins, editors, outsiders, an admin's agent, an anonymous link reader, valid and refused batches. |
| Mutants, scratch copy of `authz/` | Each one makes at least one new case `False{}`: admin read gives commenter; agents of admins read; admin reads never marked; admin grants on folders; admin cannot revoke; admin revoke not audited; batch ignores refusals; batch names only the first refusal; tokens of admins submit batches; batch accepts folder targets; admin invitations give folder grants. |
| Law inventory | 94 unique `law` names; 92 with a reachable-state premise. |

The mutants ran only in the session scratch directory. These are concrete
model checks, not proofs of the universal laws.

## Proof follow-up

The three new laws need proofs. The renamed and changed laws need new or
repaired proofs. `role`, `visible`, `recover`, `can_give`, `space_entry` and
`space_events` changed shape, so every proof that unfolds them breaks. The
new `Command`, `Reason` and `ReadAnswer` constructors add cases to every
proof that matches on them. `revision_progress` must normalize again. No
proof file was edited and no proof gate ran.

## Questions

None open. Rules 114 to 119 (`0064a1b`) answer the six questions the
author asked; the kernel already matched each answer, and no definition
changed for them:

1. Lists, search and live sessions: only opening a resource or starting a
   live session is a rule 107 read; lists, search results, backlinks and
   counts write no entry (rule 114). The application calls `read_answer`
   at those two points.
2. Publication and share links: such reads write no entry, also for an
   admin (rule 115). `read_answer` answers `Found`.
3. Admin revokes below a space: every admin revoke in a space is audited,
   at any level (rule 116).
4. Empty batch: refused as `Invalid`, nothing recorded (rule 117).
5. Same subject twice in one batch: decided on the pre-batch state, applied
   in list order, the later change wins, one entry per change (rule 118).
6. Invitations: rule 109 applies to invitation grants (rule 119).

## Review 15 fixes

[Review 15](REVIEW-15.md) (`1cdda8c`, `36c7a9b`) asked for one blocker and
one nit.

- **B1.** `admin_space_role_change_succeeds` now states the exact effects,
  for every valid user or group recipient and role on a live space, also
  for an admin without a role there. After the grant,
  `grant_value(g, r)` is `rank`; after the revoke, it is zero. A new
  quantified `fact` gives the frame: every fact other than `g`'s grant key
  on `r` (and, for a user, its `RestrictGrant` origin on `r`) is present
  after each command exactly when it was before. New helpers
  `role_change_key` and `kept` in `laws/command-progress.bend` read facts
  only. The law was strengthened in place; the count stays 94.
  `admin_batch_applies_changes_in_order` is unchanged: it equates a batch
  with its changes appended one by one as single `Grant` and `Revoke`
  events, so each step now carries this effect and frame. Each step meets
  the law's premises, because no premise (admin status, live space,
  recipient, rank) reads grants and a batch changes only grants.
- **B1 case.** New `admin_group_role_case`: admin 1 creates space 4,
  revokes its own grant, grants `everyone` viewer and then revokes it.
  User 2 reads space 4 exactly between the two commands, and the grants on
  space 1 stay. Two replay mutants in a scratch copy, which skip a grant or
  a revoke on space 4 only (the reviewer's counterexample shape), make this
  case `False{}`; the current kernel makes it `True{}`. The strengthened
  law body is `True{}` on six concrete instances: group and user grantees,
  a grant over an existing key, unrelated grant, structure and admin
  facts, and a user's `RestrictGrant` origin on another resource.
- **N1.** The readings and this report mark Q1 to Q6 answered by rules 114
  to 119, and the rule maps run through rule 119. The
  [access matrix reading](reading/access-matrix.md) describes the
  application's `read_answer` call on open and live-session start.

After the fixes, `bend authz/Kernel.bend --check-only` exits 0,
`bend authz/LAWS.bend --check-only` reports exactly `94 TODOs found` with
no parse or type errors, and `bend authz/check-closed.bend` exits 0 with
`True{}` for 95 predicates.

## Prover finding (spec-frozen-5)

The prover found `membership_revocation_is_current` false under
`spec-frozen-5`. From `progress-cases` `initial`, admin 1 creates space 1,
revokes its own grant, and Sync removes user 1 from synced group 50. The
prestate is reachable, the removal is accepted, no grant remains and
nothing is published, but user 1 still reads space 1: it is an active
admin (rule 105). Revision 15 left the law's conclusion at "cannot read",
which rule 105 makes false for admins. The kernel is right; the law was
wrong.

Fix, in [`laws/revocation.bend`](laws/revocation.bend): the conclusion is
now exact. After the removal, `check` allows read exactly when the user is
an active admin and the resource is live, both judged on the state after
the removal. For a user who is not an active admin, this is the old
conclusion, so the law is not weaker for non-admins. For an admin, it
states the rule 105 answer instead of excluding admins. The premises are
unchanged. The law count stays 94.

New closed case `membership_removal_admin_case`: Sync removes users 4 and
1 from group 50, which holds viewer on space 1. User 4 loses read. Admin 1,
with no grant left, still reads, and the read is marked
`FoundByAdminRead`. The fixed law body is `True{}` on the prover's
counterexample (resources 1 and 7, the second missing) and on the
non-admin removal.

Other laws checked for the same gap: every law whose conclusion states no
read, no access, `NotFound`, `LookupNotFound`, `GrantsNotFound`, an empty
list or session, or a bound or exact value of a rank. Laws that conclude
only that a command is refused, or that read is allowed, are outside this
list. There are 34 such laws besides `membership_revocation_is_current`,
from a scan of all 94 law declarations (review 15 round 3 nit N2 found
that the first version listed 27). None has the gap:

| Law | Why rule 105 does not break it |
|---|---|
| `anonymous_sources_only`, `expired_link_grants_nothing`, `stale_creator_link_grants_nothing`, `revoked_link_grants_nothing` | Anonymous requests; admin read applies to `User` requests only. |
| `disabled_user` | An inactive user is not an active admin. |
| `groups_never_request` | A `Group` request gets nothing; admin read applies to `User` requests only. |
| `deleted_subtree_is_unreadable` | Admin read needs a live resource. |
| `unreadable_lookup_scope_is_not_found` | Its premise is that `check` refuses read. |
| `grants_are_private`, `unauthorized_grant_revoke_have_same_denial` | Premises exclude an admin that sees the resource; an admin sees every live resource, and `list_grants` and masking need a live one. |
| `restriction_cuts_above`, `grant_inherits` | Stated on `private_role` (`Support.private`), which excludes admin read. |
| `moves_do_not_widen_without_manager` | An admin reads the moved item before and after the move, so it never gains read. |
| `foreign_agent_commands_are_not_found` | Premise: not an admin. |
| `agent_never_above_user`, `agent_never_above_allowance`, `agent_never_above_editor`, `anonymous_never_above_viewer` | Agents and anonymous get no admin read; the owner bound is `user_rank`. |
| `viewer_permissions`, `commenter_permissions`, `editor_permissions`, `manager_permissions`, `ordered_roles` | Stated on `role`, which includes admin read. |
| `space_audit_reader_policy`, `agent_revocation_audit_policy`, `admin_membership_log_is_exact_and_private` | Audit readers need manager or admin status, not read. |
| `hidden_and_missing_command_outcomes_agree`, `lookup_has_only_matching_unique_resources`, `session_rank_matches_current_permissions`, `grant_listing_is_exact` | Stated on `visible`, `check` or `role`, which include admin read. |
| `live_sessions_refresh_exactly`, `clock_refresh_preserves_sessions` | Their exact session ranks use `policy_rank`, which is `role` and includes admin read. |
| `admin_adds_only_read` | Its exact rank includes viewer for an active admin on a live resource. |
| `admin_only_reads_are_marked` | `NotFound` follows the current `check`; an allowed admin-only read gets `FoundByAdminRead`. |

This changes a frozen law. It needs review and a new freeze before the
proof continues.

