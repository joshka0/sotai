# Proof progress

## Revision 16 complete (ADR 0036 bounded token sharing)

Reference: the amended definitions at `e59ff56b` (`kernel/commands.bend`, `kernel/audits.bend`). All 101 law proofs check. Bend 2.0.39 on the dev box exited 0 and printed `ALL PROOFS CHECK` and `Use --verdict for mathematical validity.` Command: `ssh dev 'cd scratch/effect-folio-share-prove && BEND_NO_TELEMETRY=1 ~/.bend/bin/bend authz/PROOF.bend'`. `--verdict` exits 1 on the unchanged closed-case law `progress.original_progress` with "out of fuel" and the BendTT mismatch notice, a Bend defect.

- `token-sharing.bend`: the seven new laws. `succ_eq` turns step success into the permitted decision. `grant_shape` and `revoke_shape` are the Bool skeletons of the owner gate, Share, grantee kind and the owner's `grant_decision`.
- `tg-lib.bend`: a permitted token grant implies the owner's identical `grant_decision` permits (`tg_dec`) and the grantee is a User or Group (`tg_grantee`).
- Repairs for the new accepted token Grant and Revoke steps: `agents.bend` (`agent_cannot_change_policy`), `hidden-dec.bend` (Share is false on an invisible target), `agent-admin.bend` (Grant and Revoke are on the token allowlist), `inv-rank-dec.bend`, `ul-dec.bend` and `uk-dec.bend` (reuse the owner's decision), `rv-grant.bend` (a token never grants an Agent), `sa-law.bend` and `matrix-order.bend` (`role_change_actor` routing).

## Revision 15 complete

Frozen reference: `spec-frozen-6` (`ed53b7f`). All 94 law proofs check. Bend 2.0.36 on the dev box exited 0 and printed `ALL PROOFS CHECK` and `Use --verdict for mathematical validity.` The command is `ssh dev 'cd scratch/effect-folio-matrix-prove && BEND_NO_TELEMETRY=1 ~/.bend/bin/bend authz/PROOF.bend'`.

The ordered batch proof covers both the final snapshot and space audit. It shows that grant changes preserve the administrator and tree projections, and that tree-walk fuel is sufficient for audit routing. The corrected membership revocation law also checks. The frozen law and kernel files have no diff from `spec-frozen-6`. The inventory has one qualified proof for each of the 94 laws. No final verdict check was run.


Frozen reference: `spec-frozen-4` (revision 14, 91 laws). The gate runs `bend authz/PROOF.bend`; a checkpoint has open TODOs only and no errors.

## Revision 14 in progress

All 91 revision 14 laws are proved. Bend 2.0.36 on the dev box exited 0 and printed `ALL PROOFS CHECK` and `Use --verdict for mathematical validity.` The optional `--verdict` check could not run because Lean 4.34.0 is not installed on the dev box. The new provisioning, conversion and invalid-request laws check. The command cases and reachable-state invariants include both identity commands. The owner retains `/home/dev/scratch/effect-folio-scim-prove` for cleanup.

Command: `ssh dev 'cd scratch/effect-folio-scim-prove && BEND_NO_TELEMETRY=1 ~/.bend/bin/bend authz/PROOF.bend'`.

## Status

Proved: 91 of 91. Open: 0. No law has been found false.

## Proved

- admin: `admin_is_not_content_access`, `active_admin_always_exists`, `everyone_space_creator`, `admin_user_lifecycle_succeeds`
- admin-membership: `admin_membership_log_is_exact_and_private`
- admission: `system_actors_have_limited_scope`, `first_sign_in_applies_only_authorized_invitation_grants`, `synced_provenance_is_fixed`
- agents: `agent_never_above_user`, `agent_never_above_allowance`, `agent_never_above_editor`, `agent_cannot_grant`, `agent_cannot_administer`
- anonymous-links: `anonymous_sources_only`, `publication_reads_subtree`, `share_link_reads_subtree`, `expired_link_grants_nothing`, `stale_creator_link_grants_nothing`, `revoked_link_grants_nothing`, `anonymous_never_above_viewer`, `authorized_link_revocation_succeeds`
- audits: `space_audit_contents_are_exact`, `agent_audit_contents_are_exact`, `space_audit_reader_policy`, `agent_revocation_audit_policy`, `admin_agent_revocation_records_readable_event`
- command-progress: `manager_grant_revoke_succeed`, `manager_policy_changes_succeed`, `editor_creates_children_and_links`, `local_manager_membership_succeeds`, `sync_membership_succeeds`, `admin_recovery_succeeds`
- lifecycle: `owner_agent_lifecycle_succeeds`, `agent_edit_needs_owner`, `admin_group_and_creator_changes_succeed`, `grants_are_private`, `unauthorized_grant_revoke_have_same_denial`, `foreign_agent_commands_are_not_found`
- lifecycle-invariants: `user_enable_respects_disable_source`, `deleted_user_has_no_authority_records`, `group_metadata_respects_reader_authority`,
  `sync_user_deletion_succeeds`, `sync_user_deletion_rejects_protected_targets`, `sync_user_deletion_matches_admin`, `deleted_user_is_final`
- move-progress: `editor_safe_move_succeeds`, `authorized_deletion_succeeds`
- moves: `moves_do_not_widen_without_manager`
- privacy-commands: `hidden_and_missing_command_outcomes_agree`
- progress: `original_progress`, `revision_progress`
- revocation: `membership_revocation_is_current`
- roles-grants: `grant_inherits`, `ordered_roles`, `viewer_permissions`, `commenter_permissions`, `editor_permissions`, `manager_permissions`, `lower_grant_progress`, `revoke_needs_manager`, `grant_needs_manager_or_recovery`, `policy_needs_manager`
- subjects-groups: `disabled_user`, `transitive_membership`, `reject_group_cycle`, `everyone_active_users`, `everyone_immutable`, `sync_only`, `local_group_authority`, `membership_authority`, `disabled_person_commands_fail`, `groups_never_request`
- transition-effects: `grant_keys_are_unique`, `unrestrict_restores_prior_grant`, `deleted_subtree_is_unreadable`, `move_preserves_explicit_policy`, `creation_never_reuses_an_id`, `accepted_create_and_share_pass_check`
- tree-restrictions: `tree_parent_existing`, `restriction_cuts_above`, `space_manager_crosses_restriction`, `restrictor_keeps_manager`
- view-contracts: `grant_listing_is_exact`, `session_rank_matches_current_permissions`
- views-sessions: `lookup_has_only_matching_unique_resources`, `unreadable_lookup_scope_is_not_found`, `live_sessions_refresh_exactly`, `clock_refresh_preserves_sessions`

## Open

None.

## Revision 14 proofs

- `scim-identity.bend`: conversion and invalid-request laws.
- `scim-provision.bend`: provisioning progress, status, membership and fact frame.
- Existing frame and reachable-state proofs cover provisioning and conversion.

## Revision 11-13 repairs

- `admission-scope.bend`: Sync DeleteUser is rejected when SyncedUser is missing.
- `admin-step.bend` `rem_del`: accepted Sync deletion passes the shared removal guard.
- `du-frame.bend`: the strengthened `deleted_user_has_no_authority_records` frame.
  `delete-user.bend` `ar` now means a canonical revocation `AgentRevoked{a, 0, 0}`;
  a new revocation names an agent the user owned (AgentOwner uniqueness, `ao-reach`).
- `revision_progress` normalizes with the seven new cases unchanged.
- `uf-law.bend`: the four rule-91 laws. `uf-inv.bend` proves by induction that a
  reachable state never holds both `UserDeleted{u}` and `KnownUser{u}`
  (helpers in `uf-lib.bend`); `uf-keep.bend` keeps the tombstone across every command.
- `sp-law.bend`: `synced_provenance_is_fixed`. Only FirstSignIn and DeleteUser
  write SyncedUser (`touched.bend`), and both leave other ids' flags alone.

## Layout

- `logic.bend`: Bool lemmas (absurdity, and/or/not, duplication).
- `outcomes.bend`: `rej` decisions reject a step; `Permit` accepts one.
- `decisions.bend`: Bool skeletons of the membership, gate and valid_then decisions.
- `roles-basic.bend`: a zero role permits nothing; an inactive user has role 0.
- One module per law file fills its laws, for example `subjects-groups.bend`.
- `pz-*.bend`: folders and pages always name a nonzero parent.
- `ep-*.bend`: every content node, tombstoned or not, has a finite parent chain
  in the node projection (`EP`); moves reuse the count bound in `ph-main2.bend`.
- `sa-*.bend`: the space audit law: the chain characterization (`sa-ch.bend`)
  and one module per audited command.
- `tm-*.bend`: transitive membership: a successful group walk yields a path
  (`tm-snd.bend`), and a walk reaches every group on a path (`tm-cmp.bend`),
  with fuel bounded by the member edges whose child is unseen (`tm-mc.bend`).
- `sv-*.bend`, `svw-*.bend`: the safe editor move. Every walk up the tree
  (inherited roles, publication, share links, liveness, space) is unchanged by
  the move: off the moved subtree directly (`*_w2`), along the neutral parent
  chains (`*_w3`) and beneath the moved node (`*_w4`), so no reader widens.

## Technique notes

- Bend has no inference, so lemmas are stated once over a kernel function's own
  arguments. Each one matches on the live Bool arguments that block reduction.
- `+e = h` makes a premise reusable, because equations are Data.
- A match must come before any let, and scrutinees follow binder order.

## Folder creator amendment checkpoint (2026-11-12)

Task branch: `proof/folder-creator-restrict-react`, based on `spec-frozen-10`
(`e2f27e9b3b1265d36a147a901519f262074b54ce`). Frozen files unchanged;
LAWS blob: `159c39a9dcb36d2c69ddd96106065caeb81bfef1`.

Last full check: `bend authz/PROOF.bend` printed `SOME PROOFS FAIL`,
`Error: 8 TODOs found.`, without parse/type errors. That checkpoint had
98 of 105 laws without holes and seven open laws:

- `policy_needs_manager`
- `hidden_and_missing_command_outcomes_agree`
- `restrictor_keeps_manager` (two helper holes)
- `creator_restricts_empty_folder`
- `folder_creator_exact`
- `creator_gives_no_access`
- `person_access_change_is_audited`

The two restriction helper holes have since been filled; the local
`bend authz/proof/rk-law.bend --check-only` has no type errors (its imported
laws remain open when checked alone). A full recheck remains due.

Repairs cover relation exhaustiveness and code inversion, creation metadata
frames, deletion projection exclusions, stale-user facts, manager progress,
reachable allocation/tree/candidate invariants, exact audit routing and
batch audit frame proofs. No law is claimed false. Bend is 2.0.39; interpreter
checks accept no `--threads` flag and are run as one sequential process.
Check `uptime` before each heavy run and wait above load 12.

This partial checkpoint is committed at the operator's explicit request;
it does not pass the proof gate and is not a proven-kernel release.

## Folder creator amendment: clean continuation checkpoint

This section supersedes the preceding checkpoint. **100 / 105 laws** check
without holes. Full entry point, including both new helper modules:

```
BEND_NO_TELEMETRY=1 bend authz/PROOF.bend
SOME PROOFS FAIL
Error: 5 TODOs found.
The code is incomplete, and not a valid proof yet.
```

Exit 1, no parse/type errors. The five open laws are:

- `policy_needs_manager`: explicit TODO in `roles-grants.bend`.
- `hidden_and_missing_command_outcomes_agree`: explicit helper TODO in
  `hidden-dec.bend`, `person_rej`, TryRestrict branch.
- `creator_restricts_empty_folder`: no implementation yet.
- `folder_creator_exact`: no implementation yet.
- `creator_gives_no_access`: no implementation yet.

The three absent implementations account for three implicit TODOs; the
other two TODOs are explicit. Thus the law count and hole count now agree.
No counterexample or false-law claim. Do not label this kernel proven.

Added since the first checkpoint:

- `folder-audit.bend` proves `person_access_change_is_audited`, including
  payload and order, for all four access-change constructors.
- `rk-law.bend` proves `restrictor_keeps_manager` with manager authority
  required only on an already restricted folder. `creator_closed` shows
  that the creator clause is false when the folder is already restricted.
- The proof-only `NI` invariant (`ni-lib.bend`) now includes creator records
  (relation code 35): their object ids are below the next allocation.
  `ni-cmd.bend` and `ni-del.bend` maintain this stronger invariant on
  folder creation and user deletion; all existing clients still check.
- `folder-unique.bend` establishes
  `U.uq(False{}, [35n], R.snapshot(s)) == True{}` for every reachable state.
  `fresh_nk` derives absence of an old creator key at a new allocation
  from NI. Other commands use the generic projection frame or the generic
  uniqueness-preserving pruning lemmas. It is imported by PROOF.bend so
  the full check checks these helpers too.
- The frozen closed evaluator passed: `bend authz/check-closed.bend`
  exited 0 and printed `True{}`.

Suggested next steps (not proofs yet):

1. Prove field transition lemmas for relation 35 on `DeleteUser` and
   `DeleteResource`, using creator-key uniqueness to rule out a second
   surviving record after a removed first match. Creation uses `fresh_nk`;
   other commands frame `[35n]`. `ts-lib.bend`'s `field_proj` connects a
   projection frame to equality of `F.field`. Induct over reachable states
   to prove `folder_creator_exact` against `Creator.creator`.
2. With that equality, prove the equivalence of `C.creator_restricts` and
   `Creator.may_restrict`; their independent child scans are structurally
   equivalent and their optional-person tests need a small Maybe lemma.
   Use this to finish policy denial and creator restriction progress.
3. Repair the hidden-command helper: an eligible creator must see the
   open, live folder through Create in its parent. Existing role/path
   lemmas may help; carry reachable-state invariants into the helper if
   needed, without changing the law.
4. Prove creator erasure preserves access. Preserve all relevant fact
   projections, but account for changed list-length fuel in the tree,
   group and role walks; reflexivity of field queries alone is insufficient.

Verification constraints still apply: one sequential Bend process,
`uptime` before each heavy run, wait above 1-minute load 12. Interpreter
accepts no --threads flag. No binaries were built. No verdict gate has
been claimed. There is no @unsafe, admitted lemma, or added law in the
proof source. Only authz/PROOF.bend and authz/proof/ have changed.

Frozen-path diff against spec-frozen-10 is empty. LAWS blob before and
at checkpoint: `159c39a9dcb36d2c69ddd96106065caeb81bfef1` (105 law names).

## Continuation: creator field exactness

101 / 105 laws now check without holes. `folder_creator_exact` is implemented
in `folder-exact.bend`; `folder-field.bend` proves the field transitions.
Uniqueness rules out a second record after a deletion removes the first one.
Fresh allocation handles person and non-person folder creation separately.
The full entry point `BEND_NO_TELEMETRY=1 bend authz/PROOF.bend` exits 1 with
`SOME PROOFS FAIL`, `Error: 4 TODOs found.`, and no parse/type errors.
The remaining laws are policy denial, hidden-command outcomes, creator
restriction progress, and creator erasure. No false-law claim.
This is an explicitly requested per-law continuation checkpoint, not a
passing proof gate. Frozen files remain unchanged.

## Continuation: policy denial

102 / 105 laws. `policy_needs_manager` now checks against the independent
log-based creator clause. `folder-clause.bend` proves that the independent
child scan and creator tests equal the kernel's tests on reachable states.
Full check: exit 1, `SOME PROOFS FAIL`, `Error: 3 TODOs found.`, no type errors.
The three remaining laws are hidden-command outcomes, creator restriction
progress, and creator erasure. No false-law claim; frozen files unchanged.

## Continuation: creator restriction progress

103 / 105 laws. `folder-progress.bend` proves
`creator_restricts_empty_folder`: eligibility implies an active actor and
folder validity, and the creator clause passes the authority gate.
Full check: exit 1, `SOME PROOFS FAIL`, `Error: 2 TODOs found.`, no type errors.
Remaining: hidden-command outcomes and creator erasure. No false-law claim.
Frozen files remain unchanged. This is a per-law partial checkpoint.

## Continuation: hidden-command outcomes

104 / 105 laws. `hidden_and_missing_command_outcomes_agree` checks.
The new `folder-hidden.bend` shows that an eligible creator of a live folder
can read it: Create in the parent supplies a private role, the open folder
inherits it, and the space-manager contribution remains the same. The helper
now receives the reachable-state invariant that a space has no content parent.
`folder-fuel.bend` proves inherited-role stability along a finite node chain;
a creator record supplies the extra step in the snapshot's length bound.
Full check: exit 1, `SOME PROOFS FAIL`, `Error: 1 TODO found.`, no type errors.
The sole remaining law is `creator_gives_no_access`. No false-law claim.
Frozen files unchanged. This is a per-law partial checkpoint.

## Folder creator amendment complete (2026-11-12)

This section supersedes all partial checkpoints above. **105 / 105 laws**
are proved, with zero open holes. The final law, `creator_gives_no_access`,
covers every request subject and action, including agent scopes and grants,
publication, and share links. Erasure preserves the relevant projections;
path and membership lemmas account for the shorter snapshot's fuel. A retained
active administrator supplies a non-node fact for the extra root step.

Final verification on this Linux aarch64 workspace, Bend 2.0.39, one sequential
interpreter process at a time, checking uptime before heavy runs:

```
BEND_NO_TELEMETRY=1 bend authz/PROOF.bend
ALL PROOFS CHECK
Use --verdict for mathematical validity.
```

Exit 0. The imported inventory has exactly 105 law declarations and exactly
105 matching qualified implementations, with no missing, extra, or duplicate
implementations. The Bend sources contain no unsafe declaration, proof hole,
trust primitive, or added law.

```
BEND_NO_TELEMETRY=1 bend authz/check-closed.bend
True{}
```

Exit 0. The stronger `bend authz/PROOF.bend --verdict` was attempted and exited 1:
`BendTT infrastructure: the kernel did not build (lean: Executable not found in
$PATH: "lean")`; it requires Lean v4.34.0 or a built kernel via BENDTT.
No mathematical-validity verdict is claimed and no toolchain was installed.
The standard proof gate above passes.

Frozen tag `spec-frozen-10` dereferences to
`e2f27e9b3b1265d36a147a901519f262074b54ce`. The frozen-path diff is empty;
LAWS blob remains `159c39a9dcb36d2c69ddd96106065caeb81bfef1`.
Only `authz/PROOF.bend` and `authz/proof/` were changed. No law is claimed false,
no counterexample was found, no tag was created, and nothing was pushed.
