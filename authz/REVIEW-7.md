# Review 7 of the authorization spec

- Commit under review: `7ddec3f`
- Reviewer: pane `authz-review-7` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-19
- Ground truth: `authz/INTENT.md`, rules 1-86 (rule 85 replaces rules 80 and 84)
- Spec: `authz/Kernel.bend`, `authz/kernel/*.bend`, `authz/LAWS.bend`,
  `authz/laws/*.bend`, `authz/LAWS-READING.md`, `authz/reading/*.md`
- Earlier reviews: `authz/REVIEW-1.md` to `authz/REVIEW-6.md`

## Verdict

**Revise.** 0 blockers, 1 major, 1 minor finding.

The kernel models rules 85 and 86 as the operator stated them. Kernel and
intent projections of the shared log agreed on every history I ran. No
rule-80 or rule-84 routing is left in code. REVIEW-6 mn1 and mn2 are
fixed: the code they named is gone, and closed cases now cover both
histories under rule 85.

The major finding is about what a log entry carries, not which events it
records:

- MJ1: each `AdminGroupChanged` entry stores the whole original command.
  A `SetMembers` command lists every member of the group. So a space
  manager who reads the log learns the members of a group that they do
  not manage, including users who are not admins. `group_info` hides the
  same list from that reader. Rule 74 says that only group managers and
  instance admins see member lists. Rule 85 opens only the admin's own
  membership.

The minor finding is an evidence gap: two kernel mutants pass all 70
closed cases. Only the open exact-content law rejects them.

## What I ran

One `bend` process ran at a time, with `BEND_NO_TELEMETRY=1`. Bend 2.0.36
accepts no `--jobs` or `--threads` option. No native build ran. Bend
rejects an import path that contains `.herdr`, so I ran a copy of
`authz/` in the session scratchpad. `diff -r` showed that the copy was
identical before I added the probe file. I changed no spec file.

| Command | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | `ALL PROOFS CHECK` |
| `bend authz/check-closed.bend` | `True{}` (70 cases) |
| `bend authz/laws/admin-log-cases.bend` | `True{}` (10 new cases) |
| `bend authz/LAWS.bend --check-only` | `SOME PROOFS FAIL`, `83 TODOs found`, no parse or type error |
| Probe `r7probe` (8 histories) | see [reproduce](review-7/reproduce.md) |
| Six mutant kernels | three degenerate kernels and one log mutant fail; two log mutants survive (mn1) |

## Read the findings

| File | Contents |
|---|---|
| [Findings](review-7/findings.md) | MJ1 command payload leaks member lists, mn1 removal entries have no closed case. |
| [Rules 85-86 and REVIEW-6 status](review-7/rules-85-86.md) | Exactness check of the shared log, rule 80/84 removal, REVIEW-6 mn1 and mn2. |
| [Cleared areas and coverage](review-7/coverage.md) | What I checked for each brief item, and the rule coverage table. |
| [Reproduce](review-7/reproduce.md) | Probe source, output, and mutant edits. |

## Required changes

1. MJ1: remove the `command` field from `AdminGroupChanged` and
   `AdminPromoted` in `kernel/types.bend:181-182`. Change
   `kernel/admin-membership-audit.bend:43,50`,
   `laws/intent-admin-membership.bend:47,54` and the readings to match.
   The before and after flags already describe the change. Ask the
   operator Q46 about the `actor` field before freeze.
2. MJ1: add a closed case. Sync sets group 50 to `[admin 1, user 4]`.
   Space manager 2 reads the log. No entry may name user 4.
3. mn1: add the two closed cases in [findings](review-7/findings.md)
   (group deletion and admin user deletion).

Minor finding mn1 can remain with an approve verdict if the author applies
the proposed fix. MJ1 must be fixed before approval.

## Proposed question

| Id | Question | Finding |
|---|---|---|
| Q46 | A log entry names the actor of the change. When the actor is the Entra sync, the entry tells every space manager that the group is synced. Rule 74 shows sync status only to group managers and admins. Should entries keep the actor (recommended: an audit names who acted, and the leak is only "this group is synced"), drop it, or reduce it to a kind such as person, agent or sync? | MJ1 |
