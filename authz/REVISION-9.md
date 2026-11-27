# Authorization spec revision 9

This revision applies only the three REVIEW-8 minor fixes and their closed
cases. The reviewed spec was approved. Rules 88-89 at `8504805` answer Q47
and Q49. INTENT.md is byte-identical to that commit. There are **83 unique
open laws**, **76 closed case predicates**, and **one remaining Question,
Q48**. The spec is not frozen by this commit.

## Exact change summary

| Finding | Files | Change |
|---|---|---|
| mn1: local groups can control synced membership | kernel/delegation.bend; laws/actor-scope.bend; laws/intent-predicates.bend; laws/command-progress.bend | Add/set in a synced group accepts nested groups only when they are synced. Local groups and Everyone are rejected. RemoveMember and user-member validation keep their old rules. Extend system_actors_have_limited_scope through its independent sync-target predicate. Align sync_membership_succeeds with the stricter independent insertion preconditions. |
| mn2 / rule 88: moved admin grants lack destination audit | kernel/types.bend; kernel/audits.bend; laws/intent-audits.bend | Add MovedAdminGrants with actor, moved item, and exact admin-grant tuples. Every cross-space move adds one entry to the destination audit. Same-space moves add none; source history is unchanged. The existing exact-content and reader laws cover it. |
| mn3 / rule 89: manager-only groups absent at promotion | kernel/admin-membership-audit.bend; laws/intent-admin-membership.bend | Keep a snapshot group when the user is a member or manager. Record the actual member and manager flags. The existing exact membership-log law covers it. |
| Closed evidence | laws/round9-cases.bend; laws/revision-cases.bend | Add three cases under revision_progress. Keep all 73 earlier predicates. No law name is added, removed, or renamed. |
| Readings | LAWS-READING.md; reading/subjects-groups.md; reading/admission.md; reading/commands-admin.md; reading/audits.md; reading/admin-membership-audit.md; reading/state.md; reading/contradictions.md; reading/progress.md; reading/verification.md | Describe these rules, helpers and cases; update counts to 76, map rows to 1-89, and record unanswered Q48. Shorten index prose to retain the split. |

This report is the only other new file. No replay effect, native code,
command unrelated to sync group insertion, or other policy changes.
No AI trailer is added to the commit message.

## Destination move payload

Rule 88 requires the destination entry rather than the review's suggested
entry in both spaces. The payload lists direct GrantUser facts under the
moved root in the event prefix, including root and descendant grants. A
recipient must have the Admin designation; disabled designated admins are
included. Each tuple retains resource, user, and rank. Group and agent
recipients are different types. Ordinary-user grants and grants outside
the subtree are excluded. An empty list is permitted. Prefix tuple order
is preserved, and later moves or grants cannot rewrite this history.

Normal current space managers read the destination audit. The accepted
move remains one original event; the payload is a derived view. The
independent intent collector imports no kernel audit collector.

## Closed cases

I wrote the three case predicates before the fixes. For rule 88, I added
the payload constructor as an interface scaffold while the collector still
emitted no move entry. A temporary runner evaluated these predicates:

| Case | Before fixes | After fixes | Required behavior |
|---|---|---|---|
| sync_nests_only_synced_groups_case | False | True | Reject local/Everyone members in both AddMember and SetMembers. Accept synced nested groups. Preserve removal of a local-group edge. |
| cross_space_move_audits_admin_grants_case | False | True | Extend the review's move history with a second admin and a descendant grant. Destination manager sees exactly both admin grants, excluding an ordinary-user grant. Source audit is unchanged. A later same-space move adds nothing. An outsider cannot read the destination audit. |
| promotion_includes_manager_only_groups_case | False | True | Promote an appointed nonmember, then remove the appointment. Require the promotion's member False/manager True pair and the later manager True-to-False change. |

Both runner invocations exit 0: first `[False{}, False{}, False{}]`, then
`[True{}, True{}, True{}]`. A False value is a failed case despite exit 0.
All three predicates are imported by the normal closed gate. No assertion
was weakened after the failure. No review mutant is rerun in this round.

## Verification

Run from the worktree root, one Bend process at a time:

| Command or check | Result |
|---|---|
| BEND_NO_TELEMETRY=1 bend authz/Kernel.bend --check-only | Exit 0; ALL PROOFS CHECK. |
| BEND_NO_TELEMETRY=1 bend authz/LAWS.bend --check-only | Exit 1; exactly 83 TODOs found, no remaining parse/type error. Claims are intentionally open. |
| BEND_NO_TELEMETRY=1 bend authz/check-closed.bend | Exit 0; True for all 76 predicates. |
| Inventory | Same 83 unique law names: 81 state claims with reachable premises and two closed-input claims. |
| Rule map and readings | Rows 1-89 occur once in order; every law has a reading; current local links and Bend imports resolve. |
| File split | Entry files stay small. Topic/index files remain below 14000 bytes, the bytes/4 estimate for about 3500 tokens. |
| INTENT.md | Matches HEAD byte for byte. |
| git diff --check | Exit 0. |

Bend 2.0.36 ran serially, at most one process at a time. Its interpreter
accepts neither --jobs nor --threads. CPU preflight allowed three one-core
jobs; the brief's stricter single-process rail applied. No proof, native
build, push, hook bypass, or subagent ran. Codex used the selected GPT-6
model; effort is not exposed. These are local parse and concrete progress
checks, not universal proofs or native runtime evidence.

The temporary runner is removed. The supplied untracked BRIEF-spec.md is
preserved outside the commit. The branch feat/authz-spec and its worktree
remain for coordinator merge, unpushed.

## Questions

Q48 from REVIEW-8 remains unanswered: may a synced group contain a known
local user? Rules 88-89 answer only Q47/Q49. This revision changes nested
group inputs only. Existing known-user member validation is unchanged.
No new Question is introduced, and no other intent contradiction is found.
