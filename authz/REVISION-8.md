# Authorization spec revision 8

This revision applies REVIEW-7 and INTENT rule 87 from `d949103`.
The operator chose to keep the actor, including Sync. Rule 74 permits the
sync status revealed by that actor in this log. Entries never list other
group members. INTENT.md is unchanged. The draft has **83 unique open
laws**, **73 closed case predicates**, and **no remaining Questions**.

## Findings and required changes

| Required change | Finding | Handling |
|---|---|---|
| Remove command payloads and settle actor visibility | MJ1 / Q46 | Remove command from AdminGroupChanged and AdminPromoted. Remove command arguments from both kernel and independent intent entry builders. Retain the actor under rule 87. Update state, group, log, precedence, and rule-map readings. The private event log still stores the accepted command for replay; the public membership entries cannot carry it. |
| Add the member-leak case | MJ1 | Sync sets group 50 to admin 1 and ordinary user 4. Space manager 2 receives one entry for admin 1, group 50, and Sync. The case requires GroupNotFound for group_info and no user 4 in the readable entry. |
| Add group and admin-user deletion cases | mn1 | Require member True before and False after deletion, with the deleting actor. Group deletion must retain admin 1/group 40. Admin-user deletion must retain admin 4/Everyone and admin 4/group 50. Both reviewed mutants now fail the full closed gate. |

All findings are fixed. Nothing is deferred. Rule 87 answers Q46 and no
new Question arose. No unresolved contradiction remains.

## Model and law shape

AdminGroupChanged retains admin/group ids, before/after membership and
appointment flags, and actor. AdminPromoted retains admin id, its group
snapshot, and actor. Neither type has a Command field or a member list.
The removed payload cannot expose SetMembers lists or nested-group command
operands. Actor attribution remains, including sync and token actors.

Membership selection, ordering, promotion counts, and reader authority do
not change. Prefix and result ids remain necessary for removal entries.
No authority tuple, command decision, replay effect, or other audit changes.
The independent intent projection uses the same reduced public types but
still imports no kernel membership-log helper.

The existing admin_membership_log_is_exact_and_private claim now constrains
the reduced payload and actor attribution through the independent history.
No law is added, removed, or renamed. The count stays at 83: 81 claims with
reachable-state premises and two claims with closed inputs. The twelve
original cases remain; revision_progress now conjoins 61 revision cases.
The three additions bring the full total from 70 to 73.

The [log reading](reading/admin-membership-audit.md#closed-cases) now holds
all thirteen admin-log case descriptions and payload helpers. The progress
reading links to it. This keeps topic files below 14000 bytes, the bytes/4
estimate for the requested 3500-token split. Kernel.bend and LAWS.bend stay
small entry files. The index maps rules 1-87 and has a Questions section.
Archived reviews and earlier revision reports remain unchanged.

## Failure-first evidence

Before changing the kernel or entry types, add the three case predicates
in admin-log-cases.bend. A temporary check-round8.bend entry evaluates:

```text
[member_list_is_private_case(), group_deletion_logs_removal_case(),
 admin_deletion_logs_removals_case()]
```

On reviewed HEAD, Bend exits 0 with `[False{}, True{}, True{}]`. The first
case follows the original SetMembers payload and finds ordinary user 4.
After removal, it visits every remaining user-id field. The same history,
reader denial, single Sync entry, and absence-of-user-4 assertions remain.
Only constructor arity and the removed command traversal change. The same
runner then exits 0 with `[True{}, True{}, True{}]`.

The two deletion cases already pass on the reviewed kernel. Their value is
to reject its surviving mutants. For each mutant, copy Kernel.bend, kernel,
laws, check-closed.bend, and the temporary runner into a separate owned
scratch directory. Change only the indicated kernel selector, then run
`bend <scratch>/check-round8.bend` and `bend <scratch>/check-closed.bend`.
Run one copy and one Bend process at a time; remove the copy afterward.

| Reviewed mutant | Exact selector change in kernel/admin-membership-audit.bend | New-case output | Full closed gate |
|---|---|---|---|
| M1_groups_next_only | In group_ids, replace the prefix/result candidate append with Groups.candidates(next). Keep Everyone and deduplication. | [True, False, True], exit 0 | False, exit 0 |
| M2_admins_next_only | In events, replace the prefix/result admin-id append with flag_ids(next, T.Admin{}). Keep deduplication. | [True, True, False], exit 0 | False, exit 0 |

These independently rerun mutant results establish the requested concrete
coverage. A false Bool result is a failed case even though Bend exits 0.
They do not prove the universal law.

## Final checks

| Command or check | Result |
|---|---|
| BEND_NO_TELEMETRY=1 bend authz/Kernel.bend --check-only | Exit 0; ALL PROOFS CHECK. |
| BEND_NO_TELEMETRY=1 bend authz/LAWS.bend --check-only | Exit 1; exactly 83 TODOs found, with no parse/type error. The claims are intentionally open. |
| BEND_NO_TELEMETRY=1 bend authz/check-closed.bend | Exit 0; True for all 73 predicates. |
| Inventory | Same 83 unique law names, 81 reachable-state claims, two closed-input claims. |
| Readings | Every law has a reading; rule rows are 1-87 exactly; current local links resolve. |
| Split | Topic/index files remain below 14000 bytes. |
| INTENT.md | Byte-identical to HEAD. |
| git diff --check | Exit 0. |

Bend 2.0.36 ran serially. The interpreter accepts neither --jobs nor
--threads. CPU preflight allowed three one-core jobs; the brief's stricter
one-process limit applied. No native build, proof, TypeScript, push, hook
bypass, or subagent ran. Codex used the selected GPT-6 model; effort is not
exposed. These checks establish local parsing, concrete progress, and
mutant rejection, not universal proofs or native runtime behavior.

Owned mutant copies and the temporary runner are removed before handoff.
The supplied untracked BRIEF-spec.md remains outside the commit. The branch
feat/authz-spec and its worktree remain for coordinator merge, unpushed.

## Questions

None. Rule 87 answers Q46. Q42-Q44 remain void under rule 85.
