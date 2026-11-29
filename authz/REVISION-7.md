# Authorization spec revision 7

This revision applies REVIEW-6 and operator rules 85-86 from `a929825`.
Rule 85 replaces rules 80 and 84 with one instance-wide admin membership
log. Operator rule 86 answers Q45: each promotion writes exactly one entry
with the admin's possibly empty group list, whether active or disabled.
INTENT.md is unchanged. The draft has **83 unique open laws**, **70 closed
case predicates**, and **no remaining Questions**. No proofs were written.

## Findings

| Finding | Handling |
|---|---|
| MD1: shadowed group grants hide later reads | Remove the gain detector and all rule-80/84 space routing. The shared log records membership and appointment changes independently of content grants. A shadowing role no longer controls inclusion. |
| MD2: entries do not name the admin | Add AdminGroupChanged with admin/group ids, both before/after flags, and original actor/command. AdminPromoted names the admin and their groups. Every space manager and instance admin can read the shared log. |
| mn1: new content creates audit noise | Remove resource-gain routing. A closed case creates a page and folder and requires unchanged shared-log length and no new space-audit entries. |
| mn2: appointment/demotion/join/restoration lacks a case | Add the review's history under the replacement policy. The restored admin reads the later group-granted page and the promotion snapshot names that group. No self-appointment provenance is needed. |
| mn3: other actors and admin restoration are undecided | Rule 85 covers changes by any actor and promotion snapshots. Collection uses designated admins in prefix or result, including disabled admins. Manager, sync, nested membership, and restoration cases exercise the replacement. Q42-Q44 are void. |

No finding is deferred. The required old kernel, intent, and reading files
are removed: group-exposure-audit.bend, intent-group-exposure.bend, and
group-exposure-audit.md. Kernel and intent space-audit collectors no longer
contain group-grant routing, self-join provenance, or role-gain filters.
Other space/agent audit requirements remain in their exact-content laws.

## Shared log model

`Kernel.admin_membership_audit` returns a derived List of
AdminMembershipEntry. A new topic module compares each accepted event's
prefix and result. It records actual membership/appointment changes for
each admin/group pair, with named before/after flags and original actor
and command. Membership includes assigned direct and nested groups while
disabled. Everyone remains active-user membership. Group deletion and
user cleanup retain removal records through prefix ids.

Every promotion adds one AdminPromoted snapshot, even when no groups exist.
Snapshots list member groups and manager flags. Existing-admin AddAdmin
commands are not promotions. Genesis has no accepted promotion and no
entries. Event batches are newest first with deterministic deduplicated
admin/group order. No command replay or authority tuple mutation changes.

The public view exposes the whole instance history to active person admins
and active users who manage any live space. Tokens, anonymous callers,
group subjects, and other users receive an empty list. Normal group-info
privacy is unchanged; rule 85 separately exposes logged admin memberships.
The [topic reading](reading/admin-membership-audit.md) describes all helpers.

One law requires exact raw history and public reader results against an
independent intent projection. Its membership witness searches direct
member facts and nesting paths; it imports no kernel log helper. This is
an open claim, not a proof. No native TypeScript or PostgreSQL work ran.

## Law count and split

The law count falls from **93 to 83**. Twelve separate original progress
claims become one original_progress conjunction, without removing any of
their twelve executable cases. One new state claim,
admin_membership_log_is_exact_and_private, covers rules 85-86. Thus
93 minus 12 plus 1 plus 1 is 83. All other law names remain unique.
There are 81 reachable-state claims and two closed-input claims.

Four closed routing cases for the superseded rules are removed. Ten shared
log cases replace them. The total is 64 minus 4 plus 10, or 70. These cover
named manager/sync/nesting changes, appointment removal, active and disabled
promotions, empty snapshots, disabled membership changes, reader denials,
restoration, and content-creation noise. They remain under revision_progress.

Kernel.bend and LAWS.bend remain small entry files. Topic/index files stay
below 14000 bytes, the bytes/4 estimate for the requested 3500-token split.
The rule map has rows 1-86 once each; rows 80/84 state their supersession.
Every law has a topic reading. Archived reviews and prior revision reports
remain unchanged, including their descriptions of the retired mechanism.

## Verification

The ten new closed predicates were written before the collector. With the
new public interface returning an empty list, their conjunction exited 0
with False. With the collector implemented, the same conjunction exited 0
with True. This establishes a failure-first local progress check.
No review mutant was rerun in this round. The old genoappoint mutation
addresses a removed provenance path; the restoration history now checks
the new promotion disclosure instead.

| Check | Result |
|---|---|
| BEND_NO_TELEMETRY=1 bend authz/Kernel.bend --check-only | Exit 0; ALL PROOFS CHECK. |
| BEND_NO_TELEMETRY=1 bend authz/LAWS.bend --check-only | Exit 1; exactly 83 TODOs found, no parse/type error. These are intended open claims. |
| BEND_NO_TELEMETRY=1 bend authz/laws/admin-log-cases.bend | Exit 0; True for ten new predicates. |
| BEND_NO_TELEMETRY=1 bend authz/check-closed.bend | Exit 0; True for all 70 predicates. |
| Inventory | 83 unique law names; all 81 state claims have reachable premises; two closed-input claims. |
| Readings and split | All current reading links resolve; all law names have readings; rule rows are exactly 1-86; topic/index files are below 14000 bytes. |
| INTENT.md | Matches HEAD byte for byte. No author edit. |
| git diff --check | Exit 0. |

Bend 2.0.36 ran serially, at most one process at a time. The interpreter
accepts neither --jobs nor --threads. CPU preflights allowed at least one
one-core job; the brief's stricter one-process rail applied. No native build,
proof, push, hook bypass, or subagent ran. Codex used the selected model;
its effort setting is not exposed. Checks establish local parsing and
concrete progress, not universal proofs, native behavior, or socket timing.

Author scratch output is removed before handoff. The supplied untracked
BRIEF-spec.md stays outside the commit. The branch and worktree stay for
coordinator merge because the revision commit is unpushed.

## Questions

None. Q42-Q44 are void under rule 85. Rule 86 resolves Q45. No unresolved
contradiction remains. The spec remains a draft until approval and freeze.
