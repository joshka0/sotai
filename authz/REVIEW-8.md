# Review 8 of the authorization spec

- Commit under review: `bfea2df`
- Reviewer: pane `authz-review-8` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-19
- Ground truth: `authz/INTENT.md`, rules 1-87 (rule 85 replaces rules 80 and 84)
- Spec: `authz/Kernel.bend`, `authz/kernel/*.bend`, `authz/LAWS.bend`,
  `authz/laws/*.bend`, `authz/LAWS-READING.md`, `authz/reading/*.md`
- Earlier reviews: `authz/REVIEW-1.md` to `authz/REVIEW-7.md`

## Verdict

**Approve.** 0 blockers, 0 majors, 3 minor findings. Each minor finding
has a proposed fix below. Two of them need an operator answer first.

This was a full pass, not only a delta. I read every kernel file, every
law file and the readings that the changes touch. I then ran the checks,
six degenerate kernels, the two REVIEW-7 mutants, and a new probe.

REVIEW-7 status:

- MJ1 is fixed. Neither log entry type has a `command` field. The new case
  `member_list_is_private_case` returns `True{}`: space manager 2 cannot
  open group 50, and no log entry names ordinary user 4.
- mn1 is fixed. Both deletion cases return `True{}` on the commit. Each
  reviewed mutant now makes one of them `False{}`, and the full closed gate
  `False{}`.
- Rule 87 is modeled as stated. The details are in
  [status](review-8/status.md).

The new minor findings:

- mn1: the sync can nest a local group, or `everyone`, in a synced group.
  After that, a local group manager changes who is in the synced group.
  Rule 7 says that only the sync changes synced members. The reading says
  the same, but no law or kernel check enforces it.
- mn2: a move to another space takes an admin's audited grant with it.
  The audit of the destination space never names that grant (rule 28).
- mn3: a promotion snapshot leaves out groups where the new admin is only
  a manager. `AdminGroupState.member` is therefore always `True`
  (rules 85 and 86).

## What I ran

One `bend` process ran at a time, with `BEND_NO_TELEMETRY=1`. Bend 2.0.36
has no `--jobs` or `--threads` option (`bend --help`). No native build
ran. Bend rejects an import path that contains `.herdr`, so I ran a copy of
`authz/` in the session scratchpad. `diff -r` showed that the copy was
identical before I added probe files. I changed no spec file.

| Command | Result |
|---|---|
| `bend Kernel.bend --check-only` | `ALL PROOFS CHECK` |
| `bend check-closed.bend` | `True{}` (73 cases) |
| `bend LAWS.bend --check-only` | `SOME PROOFS FAIL`, `83 TODOs found`, no other error |
| `grep -h "^law " laws/*.bend` | 83 law names, no duplicates |
| `bend round8.bend` (3 new cases) | `[True{}, True{}, True{}]` |
| Mutants M1 and M2 from REVIEW-7 | new cases `[True, False, True]` and `[True, True, False]`; closed gate `False{}` for both |
| Six degenerate kernels | closed gate `False{}` for all six |
| `bend probe8.bend` | confirms mn1, mn2 and mn3 |

The [reproduce](review-8/reproduce.md) file has the probe source, the
mutant edits and the raw output.

## Read the findings

| File | Contents |
|---|---|
| [Findings](review-8/findings.md) | mn1 sync nesting, mn2 cross-space move audit, mn3 promotion snapshot. |
| [Status](review-8/status.md) | REVIEW-7 MJ1 and mn1, rule 87, and the changes since `7ddec3f`. |
| [Cleared areas and coverage](review-8/coverage.md) | What I checked for each brief item, and the rule coverage table. |
| [Reproduce](review-8/reproduce.md) | Probe source, mutant edits, output. |

## Required changes

None is required for approval. Before freeze, I recommend these changes:

1. mn1: in `kernel/lifecycle.bend:44-46`, accept a `Group{h}` member from
   the sync only when `h` is a synced group. Add that condition to
   `system_actors_have_limited_scope` or to a new law. Correct
   `reading/subjects-groups.md:22-23`. Ask Q48 about user members.
2. mn2: ask Q47. If the operator chooses the recommended answer, route each
   accepted cross-space move to the audit of both spaces, in
   `kernel/audits.bend:12-17` and `laws/intent-audits.bend:16-21`.
3. mn3: ask Q49. If the operator chooses the recommended answer, include
   manager-only groups in the snapshot with `member: False`, in
   `kernel/admin-membership-audit.bend:32-35` and
   `laws/intent-admin-membership.bend:31-36`.

## Proposed questions

| Id | Question | Finding |
|---|---|---|
| Q47 | A move takes grants into another space, including grants that an instance admin gave to themselves and that only the old space's audit names. Should a cross-space move write an entry to the audit of both spaces (recommended), should moves stay inside one space, or is the grant list of the new space enough? | mn2 |
| Q48 | Can a synced group contain a user who is not a synced user (a local password account)? Recommended: no, because Entra cannot name a local account. | mn1 |
| Q49 | Rule 86 lists "the groups the user is in" at promotion. Should the snapshot also list groups where the new admin is only a manager (recommended: yes, with `member: False`), or should the unused `member` field be removed? | mn3 |
