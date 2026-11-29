# Review 4 of the authorization spec

- Commit under review: `d8ece23`
- Reviewer: pane `authz-review-4` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-19
- Ground truth: `authz/INTENT.md`. The brief says 78 rules; the file has
  79. I reviewed against all 79 (rule 79 records Q36).
- Spec: `authz/Kernel.bend`, `authz/kernel/*.bend`, `authz/LAWS.bend`,
  `authz/laws/*.bend`, `authz/LAWS-READING.md`, `authz/reading/*.md`
- Earlier reviews: `authz/REVIEW-1.md` to `authz/REVIEW-3.md`

## Verdict

**Revise.** 0 blockers, 2 major, 5 minor findings.

This commit fixes every REVIEW-3 finding: MA1, MA2, and mn1-mn7. I checked
each one with probes and mutants, not with the author's report. See
[REVIEW-3 status](review-4/review-3-status.md).

Two new major findings remain:

- MB1: an instance admin can read private content silently. The admin
  appoints themselves manager of a local group that holds a grant, then
  adds themselves. No audit entry results. Rule 28 says reading is never
  silent.
- MB2: no law limits the administrative commands of tokens and of sync.
  A kernel that lets an admin's agent delete users, or lets sync add
  admins, passes every check and keeps every open law true.

No two laws contradict each other. No law premise is unsatisfiable: I ran
the new progress premises and they hold in `world()`. No command changes
a record that it does not name. Apart from MB1, the kernel decides no rule
differently from INTENT.

## What I ran

All commands ran one `bend` process at a time with `BEND_NO_TELEMETRY=1`.
Bend 2.0.36 accepts no `--jobs` or `--threads` option. No native build
ran. Bend rejects an import path that contains `.herdr`, so I ran a copy
of `authz/` in the session scratchpad. `diff -r` showed that the copy was
identical. I changed no spec file.

| Command | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | exit 0, `ALL PROOFS CHECK` |
| `bend authz/check-closed.bend` | exit 0, `True{}` (45 cases: 12 + 11 + 4 + 11 + 7) |
| `bend authz/laws/round4-cases.bend` | exit 0, `True{}` |
| `bend authz/LAWS.bend --check-only` | exit 1, `91 TODOs found`, no parse or type error |
| `grep '^law '` over `laws/*.bend` | 91 laws, 0 duplicate names; 13 without a reachable premise, all closed |
| Probes `r4probe`, `r4status` | outputs in each finding and in [reproduce](review-4/reproduce.md) |
| Ten mutant kernels | REVIEW-3's four now fail; five new ones survive (MB2, mn4, mn5) |

Probe encoding: `100` accepted, `1` `Forbidden`, `2` `Invalid`, `7`
`NotFoundReason`. For a `Bool`, `1` is true and `0` is false. Fixtures
come from `laws/progress-cases.bend`. `world()` has admin 1, space 1
(managers 1 and 2), folder 2, page 3, and editor 3 on space 1. User 4 has
no grants. User 2 owns agents 1 (unbounded, manager maximum) and 2
(viewer, scope folder 2).

## Read the findings

| File | Contents |
|---|---|
| [Major findings](review-4/major.md) | MB1 silent admin read, MB2 token and sync actor scope. |
| [Minor findings](review-4/minor.md) | mn1-mn5, including Questions Q37-Q39. |
| [REVIEW-3 status](review-4/review-3-status.md) | MA1, MA2, mn1-mn7, each with the evidence I ran. |
| [Cleared areas and coverage](review-4/coverage.md) | What I checked for each brief item, and the rule coverage table. |
| [Reproduce](review-4/reproduce.md) | Probe sources, outputs, and mutant edits. |

## Required changes

1. MB1: ask the operator Q37. Then record the answer in INTENT, the kernel
   audit routing, and `intent-audits.bend`.
2. MB2: add the negative actor-scope claims for tokens and sync, or extend
   `agent_cannot_administer` and add one sync claim. Correct the rule 33
   row in `LAWS-READING.md`.
3. mn1-mn3: ask the operator Q38 and Q39. Fix the stale agent grants
   (mn2) and the `commands-admin.md` sentence (mn1).
4. mn4-mn5: add the missing reason and progress conjuncts.

## Proposed Questions

| Id | Question | Finding |
|---|---|---|
| Q37 | How does rule 28 stop an admin from reading silently through a group the admin manages? | MB1 |
| Q38 | Can a manager revoke a grant to another user's agent on a resource they manage, now that rule 79 shows its id? | mn1 |
| Q39 | How does a user who first signs in after bootstrap enter the model, and which actor records it? | mn3 |
