# Authorization spec revision 1

This revision applies INTENT rules 44-61 to the draft reviewed in
[REVIEW-1.md](REVIEW-1.md). It has 88 unique open laws and 23 closed cases.
It writes no proofs or TypeScript. The model is not approved or frozen.
[Questions Q19-Q22](LAWS-READING.md#questions) remain for the coordinator.

## Review findings

| Finding | Disposition and evidence |
|---|---|
| B1 | Fixed the create-id oracle. Before the fix, a local probe reproduced `Invalid` for occupied hidden id 30 and acceptance for fresh id 31. Resource/link create commands now carry no new id; replay allocates and permanently reserves it. `hidden_and_missing_command_outcomes_agree` covers all content-target command forms for non-recovery actors; `rejected_content_command_is_not_found` covers all failed hidden commands. `allocation_case` exercises the reported creation paths. Successful privileged operations remain Q22. |
| M1 | Added exact session laws. They require the same length/order, subjects, links and resources, current time, and rank equal to a fresh check of the accepted event's state. Dropping sessions or closing all ranks fails. `live_preservation_case` exercises an unrelated grant. |
| M2 | Added `tick` without a command. Rule 58 requires the native adapter to call it at the deadline. `expired_link_sessions_close_at_tick` requires zero rank at `now >= deadline`; `expiry_case` checks before and at the boundary. |
| M3 | Added universal positive laws for manager grant/revoke, restriction transitions and publication, person/token editor creation/share, local-manager membership, sync membership/set/delete, admin recovery, user/admin lifecycle, group appointments/creator permissions, and owner-agent lifecycle. These quantify valid resources and recipients rather than fixed fixture ids. Repeated barrier state changes remain Q20. |
| M4 | Added lookup type/scope/check soundness and no-duplicate requirements. Added Read-allowed implies Found, plus the unreadable-scope NotFound law from rule 54. |
| m1 | Grant/revoke authority now precedes tuple validation. Rule 44 replaces role-conflict rejection with replacement. Added private grant listing and equal unauthorized grant/revoke denial laws under rule 59. |
| m2 | Added restriction-origin tracking. Unrestrict removes the unchanged implicit grant; later different-role replacement or revoke clears its origin. Added a universal effect law and both progress histories. |
| m3 | Implemented agent space creation/group membership for an owner-authorized unbounded editor token, per rule 61. Added `agent_control_case`. Bounded or below-editor control-action ceilings remain explicit Q21. Agents can also present links with the viewer bound. |
| m4 | `actor_user`/`actor_owner` now return Maybe. Sync has no user identity. Genesis also rejects user zero. Implicit token grants/link ownership resolve the actual user. |
| m5 | Implemented link revocation and admin/user lifecycle. `link_revocation_case` revokes a working link; `admin_removal_case` removes a non-last admin then rejects disabling the last one. The old premises are reachable. |
| m6 | Removed misplaced/orphan rule comments after the split. Added comments at the relevant law groups and rewrote the rule map against current names. Removed orphan comments in kernel files too. |
| m7 | Widened `recovery_is_audited` from self-grants to every accepted admin grant/create/delete routed to an actual space. The command is arbitrary; the routing premise selects relevant events. Agent admin revocation has a separate audit law. |
| m8 | Added `disabled_person_commands_fail`, universally quantified over commands. |
| m9 | Child/link mutations now use the same authority check as queries. Added `accepted_create_and_share_pass_check`, and the universal editor acceptance law covers persons and tokens. |
| m10 | The public-access reading now says a restriction stops publications **above it**. |

## Other operator decisions

Role assignments replace one grant key; revoke has no role argument.
Groups cannot request. Agents can receive their own grants beyond their
ceiling, bounded by the owning user and editor. Owners manage agents;
admins can revoke any agent with an audit event. Links created by tokens
record the user and survive token revocation. Deadline validity is strict.

Pages accept child pages. Folder/page deletion checks all descendants and
removes subtree policy/links; ids remain reserved. Moves check both ends
and preserve explicit policy. Admin and sync lifecycle, synced group
provisioning, manager removal, creator revocation, scoped lookup rejection,
admin recovery on folders/pages, and grant-list privacy are implemented.
The old query/lookup status functions and Q1-Q18 pending branches are gone.

Rule 47 explicitly replaces 32; rule 56 extends manager-only grant powers.
Q22 records the remaining conflict between rule 40's absolute wording and
successful unreadable-content admin recovery/deletion. No universal claim
pretends to resolve that conflict. Q19 concerns local group rename/delete;
Q20 concerns repeated restriction-state commands; Q21 concerns agent
control-action ceilings. The index gives the full questions and behavior.

## Validation

Commands ran sequentially with Bend 2.0.36. The interpreter accepts neither
`--jobs` nor `--threads`; no native build ran.

| Command/check | Result |
|---|---|
| `BEND_NO_TELEMETRY=1 bend authz/Kernel.bend --check-only` | Exit 0; `ALL PROOFS CHECK`. |
| `BEND_NO_TELEMETRY=1 bend authz/LAWS.bend --check-only` | Exit 1; exactly `88 TODOs found`; no parse/type errors. Open laws are expected. |
| `BEND_NO_TELEMETRY=1 bend authz/check-closed.bend` | Exit 0; `True{}` for all 23 case predicates. |
| Both case modules run separately | Exit 0; `True{}` from each. |
| Law inventory | 88 names, no duplicates; every state law has a reachable premise. All names appear in topic readings. |
| Intent map | All 61 rule numbers appear. |
| Split | Largest authored file: reading index, 10088 bytes (2522 estimated tokens at bytes/4). Topic files and entry files remain below the split target. |
| `git diff --check` | Exit 0. |

These are local model checks. Universal claims remain unproved. No native,
E2E, provider, database, or live-session scheduling result is claimed.
The author used the selected GPT-6 model through Codex; effort was not
exposed. No subagents ran. The worktree remains for coordinator merge;
no push, worktree deletion, or hook bypass is part of this revision.
The coordinator-supplied untracked `BRIEF-spec.md` is preserved and excluded
from the commit. The local pre-fix scratch probe was removed.
