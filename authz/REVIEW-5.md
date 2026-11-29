# Review 5 of the authorization spec

- Commit under review: `4d52d42`
- Reviewer: pane `authz-review-5` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-19
- Ground truth: `authz/INTENT.md`, rules 1-83
- Spec: `authz/Kernel.bend`, `authz/kernel/*.bend`, `authz/LAWS.bend`,
  `authz/laws/*.bend`, `authz/LAWS-READING.md`, `authz/reading/*.md`
- Earlier reviews: `authz/REVIEW-1.md` to `authz/REVIEW-4.md`

## Verdict

**Revise.** 0 blockers, 3 major, 2 minor findings.

This commit fixes every REVIEW-4 finding: MB1, MB2, and mn1-mn5. I
checked each one with probes and mutants. See
[REVIEW-4 status](review-5/review-4-status.md).

Three new major findings remain. The reviewed kernel behaves correctly in
all three. Two are gaps in the laws, and one is a gap in the intent:

- MC1: no law stops a non-admin person from running admin-only commands.
  A kernel that lets any user make themselves an instance admin, delete
  users, or grant `space creator` passes every check.
- MC2: an admin can still read private content silently. The admin joins
  a local group while it has no grant. Later a space manager, who cannot
  see the group's members, grants the group access. Rule 80 routes no
  entry because the group had no grant when the admin joined.
- MC3: no law limits what first sign-in adds. A kernel that makes every
  new user an instance admin passes every check.

No two laws contradict each other, also on malformed input. Every new
premise holds in a concrete history. No command changes a record that it
does not name. The kernel decides no rule differently from INTENT.

## What I ran

One `bend` process ran at a time, with `BEND_NO_TELEMETRY=1`. Bend 2.0.36
accepts no `--jobs` or `--threads` option. No native build ran. Bend
rejects an import path that contains `.herdr`, so I ran a copy of
`authz/` in the session scratchpad. `diff -r` showed that the copy was
identical. I changed no spec file.

| Command | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | exit 0, `ALL PROOFS CHECK` |
| `bend authz/check-closed.bend` | exit 0, `True{}` (57 cases) |
| `bend authz/LAWS.bend --check-only` | exit 1, `93 TODOs found`, no parse or type error |
| Probe `r5probe` | `[[1,0,1,2,4,4], [1,1,100,1,0,2], [2,100,2], [1,1], [1,1,1,1], [1,1,1,1,0,2], [1,0,1,2,2,1]]` |
| Thirteen mutant kernels | REVIEW-4's five survivors now fail; eight new ones survive (MC1, MC3, mn1) |

## Read the findings

| File | Contents |
|---|---|
| [Major findings](review-5/major.md) | MC1 non-admin admin commands, MC2 silent read through a group joined earlier, MC3 sign-in frame. |
| [Minor findings](review-5/minor.md) | mn1 sync target scope, mn2 sync of users who have not signed in. |
| [REVIEW-4 status](review-5/review-4-status.md) | MB1, MB2, mn1-mn5, each with the evidence I ran. |
| [Cleared areas and coverage](review-5/coverage.md) | What I checked for each brief item, and the rule coverage table. |
| [Probe](review-5/reproduce.md) | Probe source and output. |
| [Mutants](review-5/mutants.md) | Mutant harness, edits, and results. |

## Required changes

1. MC1: extend `local_group_authority` with the eight admin-only person
   commands. Name it in the rule 30, 53, and 55 rows.
2. MC2: ask the operator Q41. Then encode the answer in the kernel audit
   routing, `intent-audits.bend`, and the readings. Correct
   `reading/contradictions.md:45-46` in any case.
3. MC3: add a frame conjunct over every fact to
   `first_sign_in_applies_only_authorized_invitation_grants`.
4. mn1 and mn2: apply the proposed fixes in [minor findings](review-5/minor.md).

All law changes extend existing laws. The count stays at 93.

## Proposed Questions

| Id | Question | Finding |
|---|---|---|
| Q41 | Rule 80 says an admin never reads silently through a group. An admin who joins a group before it holds any grant gets no audit entry when a manager grants the group later. Which mechanism should make that read visible: audit any event that raises an admin's role through a group (recommended), show admin members of granted groups to space managers, or accept the gap and narrow rule 80? | MC2 |
