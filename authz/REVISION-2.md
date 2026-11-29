# Authorization spec revision 2

This revision applies INTENT rules 62-65 from `5b70367`.
It keeps **88 open laws**, with the same 88 names as revision 1.
No law declaration was added or removed. Existing claims cover each new
rule. All **27 closed case predicates** pass. No Questions remain.
The draft has no proofs and is not frozen.

## Operator answers

| Rule | Kernel behavior | Existing claims updated |
|---|---|---|
| 62 / Q19 | Only admins rename/delete local groups. Managers still change members. Sync retains synced-group lifecycle. | `local_group_authority`, `admin_group_and_creator_changes_succeed`, `revision_progress`. |
| 63 / Q20 | Authorized Restrict/Unrestrict repeats are accepted with an unchanged tuple projection. Repeat Restrict preserves the original implicit grant and adds no grant for another manager. Accepted commands still append their original event. | `manager_policy_changes_succeed`, `revision_progress`. |
| 64 / Q21 | Space creation/group changes require an instance-wide ceiling that reaches editor after the editor cap, plus owner authority. Scoped/lower ceilings return Forbidden. An own content grant cannot bypass the ceiling requirement. | `agent_cannot_administer` now covers positive and negative control cases; `revision_progress`. |
| 65 / Q22 | Person admins can discover all live spaces and their manager assignments without content Read. Hidden folders/pages remain hidden from admins, including recovery attempts and grant listing. Space recovery/deletion remains allowed. | `admin_is_not_content_access`, `admin_recovery_succeeds`, grant-privacy claims, hidden/missing command claims, lookup/directory soundness and completeness, `revision_progress`. |

`space_directory` is the metadata view for rule 65. It returns live visible
space ids with their direct user/group manager assignments. The native
adapter uses those ids to return space names. Names and content are data
outside the authorization model. The directory contains no folder/page
ids or content. Ordinary content lookup, Read, and scoped lookup retain
their read requirements. Deleted spaces disappear from the directory.

`visible` separates metadata existence from content Read. Commands use
it for hidden-target masking. Admin recovery grants and grant listing
also require that visibility. An admin can recover a space explicitly,
then use the new content role; it cannot directly probe a hidden folder
or page by attempting recovery. This applies the later rule 65 over 56
and resolves the former Q22 conflict.

The kernel has no `NeedsAnswer` constructor or pending decision branch.
The reading index maps all 65 rules. Its Questions section says None.
Revision 1's report remains a historical record of that earlier state.

## Validation

The four new round-2 case predicates were written before the kernel fix.
Their combined result was `False{}` against the revision-1 kernel, exit 0.
After the fix, all four return `True{}` together. The reused
`revision_progress` claim includes them without adding a law.

| Check | Result |
|---|---|
| `BEND_NO_TELEMETRY=1 bend authz/Kernel.bend --check-only` | Exit 0; `ALL PROOFS CHECK`. |
| `BEND_NO_TELEMETRY=1 bend authz/LAWS.bend --check-only` | Exit 1; exactly `88 TODOs found`, without parse/type errors. These are the intended open claims. |
| `BEND_NO_TELEMETRY=1 bend authz/check-closed.bend` | Exit 0; `True{}` for all 27 cases. |
| `BEND_NO_TELEMETRY=1 bend authz/laws/round2-cases.bend` | Exit 0; `True{}` for the four new cases. |
| Inventory | Same 88 unique law names; reachable-state premises retained; all 65 rules mapped; no pending kernel reason. |
| Split and whitespace | Authored files remain below the requested split target at bytes/4; `git diff --check` exits 0. |

Bend 2.0.36 ran one process at a time. Its interpreter accepts neither
`--jobs` nor `--threads`. No native build, proof, TypeScript change, push,
or hook bypass ran. These are local model checks, not native/E2E evidence.
The selected model was GPT-6 through Codex; effort was not exposed.
No subagents ran. The worktree stays for coordinator merge. The supplied
untracked `BRIEF-spec.md` stays outside the commit.
