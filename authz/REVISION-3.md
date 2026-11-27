# Authorization spec revision 3

This revision applies REVIEW-2 and INTENT rules 66-74 at `650cb85`.
It has **87 unique open laws**, down from 88, and **38 closed case
predicates**. No Questions remain. It writes no proofs and is not frozen.

## Blocker and major findings

| Finding | Change | Claims and concrete evidence |
|---|---|---|
| B1: agent scope existence oracle | Create/edit requires visible scope roots. Both commands include roots in rejection masking. `Attempt` independently includes both forms. | `hidden_and_missing_command_outcomes_agree`; `scope_case` checks create/edit hidden and missing roots. |
| M1: lost earlier restriction grant | Restrict records the prior direct role when it raises that role. Existing manager stays. Any later explicit grant, including the same role, clears restoration. Unrestrict restores the prior role unless changed. | `unrestrict_restores_prior_grant` compares histories without origin-marker premises. `origin_case` checks prior manager/editor and same-value regrant. |
| M2: anonymous manager metadata | Rule 68 permits signed-in space readers and admins to see managers. Anonymous receives none. Manager tuples omit inactive users and deleted groups. | Updated exact directory claim and `directory_case`. General grant listing remains manager/admin only. |
| M3: audit laws do not constrain behavior | Separate required-action routing from public reader contracts. Every space deletion is audited. Expose deleted-space audit and per-agent revocations under rule 72. | Four audit claims in `laws/audits.bend`; routing premises enumerate intent rather than kernel routing. `deleted_audit_case` checks deleted admin access and unauthorized live denial. |
| M4: always-empty grant view satisfies laws | Require a positive GrantResults constructor and exact real, unique, complete tuples for authorized visible users. | `grant_listing_is_exact`; `grant_results_case` checks positive output and resource separation. |
| M5: refresh compares to mutant recheck | Derive expected session ranks directly from role and link validity. Constrain recheck separately to that policy. | `session_rank_matches_current_permissions`, strengthened refresh claims; `recheck_case` fixes a nonzero-time editor rank and strict expiry. |
| M6: widening editor move | Rule 66 requires manager when any requester gains subtree read. Scan current users, agents, anonymous, and all recorded link contexts before/after the candidate move. Other move authority remains editor on item/destination. | `moves_do_not_widen_without_manager` quantifies a gained reader without an exposure-helper premise. `widening_case` rejects editor and accepts manager. |

`MoveResource` now carries trusted server time. The adapter supplies `now`
under rule 50, so read gains use current link expiry. Both endpoints remain
privacy targets. Grants, restrictions, publications, and links retain ids.

## Minor findings

| Finding | Disposition |
|---|---|
| m1: group structure before authority | Fixed. Membership, group lifecycle, manager changes, and creator changes check authority before structural details. Rule 74 adds separate identity and member/status views. |
| m2: link removes normal agent rights | Fixed under rule 69. Agent role is max(normal role, link viewer). Invalid links contribute nothing; owner status and revocation still gate agents. |
| m3: deleted-user authority records | Fixed under rule 73. Delete removes grants, memberships, appointments, creator permission, and owned agents/grants. Agent ids stay reserved. Directory filters inactive users. The cleanup law quantifies surviving facts. |
| m4: admin overrides sync disable | Fixed under rule 70. Separate local and sync causes. Admin cannot clear sync disable. Sync enable preserves local disable. Positive admin lifecycle claims have the corresponding exception. |
| m5: manager cannot delete space | Fixed under rule 71. Space managers and admins can delete. Every accepted space delete enters the audit. |
| m6: numeric ids reveal creation count | Recorded native obligation. `next_id` models freshness only. Native ids must be opaque; closed allocation sequences do not prescribe an external format. |
| m7: deadline scheduling is only a comment | Recorded native obligation in the session and verification readings. Native code must schedule tick at every pending deadline and close/downgrade sockets. The pure model has no scheduler or next-deadline API. |
| m8: readings overclaim laws | Fixed. Privacy text names the Attempt forms, including scopes. Audit text distinguishes live managers from deleted-space admins. Restriction text describes prior-role restoration. Universal claims remain open. |
| m9: redundant/tautological laws | Removed or merged all eleven listed redundant names. Replaced the defective restriction law. Kept four role-table laws as the executable reading of rules 14-17. Rewrote recovery and manager premises in intent terms. |
| m10: audit records have no reader | Fixed under rule 72. Exposed `agent_audit` for active owners/admins and deleted-space audit for active admins. Reader laws constrain both public views. |

The new `group_names` view returns authorized group ids for native name
resolution. `group_info` returns direct member tuples and sync status only
to active group managers/admins. Everyone derives its active members.
`group_metadata_respects_reader_authority` requires exact identity results,
positive authorized details, real complete members, and private denial.

## Law inventory

Twelve earlier names leave the inventory. Eleven review-listed claims are
removed or merged: `disabled_owner`, `one_agent_owner`, `agent_scope_limits`,
`agent_revocation_is_current`, `expired_link_sessions_close_at_tick`,
`rejected_content_command_is_not_found`, `hidden_matches_missing`,
`readable_answer_is_found`, `lookup_check_agreement`, `recovery_is_audited`,
and `admin_agent_revocation_is_audited`. Lookup completeness joins its
existing soundness claim. The defective
`unrestrict_removes_only_unchanged_implicit_grant` is replaced.

Eleven names enter: `unrestrict_restores_prior_grant`,
`required_actions_enter_space_audit`, `space_audit_reader_policy`,
`agent_revocation_audit_policy`,
`admin_agent_revocation_records_readable_event`, `grant_listing_is_exact`,
`session_rank_matches_current_permissions`,
`moves_do_not_widen_without_manager`, `user_enable_respects_disable_source`,
`deleted_user_has_no_authority_records`, and
`group_metadata_respects_reader_authority`.

These replacements constrain the reviewed gaps and new operator rules.
The total is `88 - 12 + 11 = 87`, below the 95-law stop threshold.
Thirteen closed-input claims retain their names. `revision_progress` adds
eleven case predicates without adding a closed-law declaration.

## Validation

The eleven round-3 predicates were written before the kernel changes.
Their conjunction returned `False{}` on the reviewed kernel, exit 0.
After the kernel changes, it returned `True{}`, exit 0. This is concrete
model evidence. The new universal audit/group/cleanup contracts are open;
no execution here proves them for all reachable states.

| Command or check | Result |
|---|---|
| `BEND_NO_TELEMETRY=1 bend authz/Kernel.bend --check-only` | Exit 0; `ALL PROOFS CHECK`. |
| `BEND_NO_TELEMETRY=1 bend authz/LAWS.bend --check-only` | Exit 1; exactly `87 TODOs found`, without parse/type errors. Those are intended open claims. |
| `BEND_NO_TELEMETRY=1 bend authz/check-closed.bend` | Exit 0; `True{}` for all 38 closed case predicates. |
| Inventory | 87 unique names; 74 universal state claims retain reachable premises; 13 claims have closed inputs. |
| Readings | All 74 rules map to definitions and claims. All 87 law names have a topic reading. |
| Scope and split | Authored artifacts stay in `authz/`, with small entry modules and topic files below about 3500 tokens at bytes/4. |
| `git diff --check` | Exit 0. |

Bend 2.0.36 runs one process at a time. Its interpreter accepts neither
`--jobs` nor `--threads`. No native build, TypeScript, proof, push, or hook
bypass runs. This is local model evidence, not native/E2E or socket evidence.
The selected model is GPT-6 through Codex; effort is not exposed. No agents
were delegated. The worktree remains for coordinator merge. The supplied
untracked `BRIEF-spec.md` stays outside the commit.

## Questions

None. Rules 66-74 answer Q23-Q31. No `NeedsAnswer` branch remains.
The [precedence reading](reading/contradictions.md) records the later-rule
resolutions. Native opaque ids and deadline scheduling remain implementation
obligations, not policy Questions.
