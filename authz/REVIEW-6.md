# Review 6 of the authorization spec

- Commit under review: `b7d18de`
- Reviewer: pane `authz-review-6` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-19
- Ground truth: `authz/INTENT.md`, rules 1-84
- Spec: `authz/Kernel.bend`, `authz/kernel/*.bend`, `authz/LAWS.bend`,
  `authz/laws/*.bend`, `authz/LAWS-READING.md`, `authz/reading/*.md`
- Earlier reviews: `authz/REVIEW-1.md` to `authz/REVIEW-5.md`

## Verdict

**Revise.** 0 blockers, 2 major, 3 minor findings.

This commit fixes every REVIEW-5 finding: MC1, MC2, MC3, mn1 and mn2. I
checked each one with probes and with the REVIEW-5 mutants. See
[REVIEW-5 status](review-6/review-5-status.md).

The two major findings are in the new rule-84 audit routing. In both, the
kernel and the intent projection agree, so the exact-content law holds.
The gap is in what the spec decides for rule 84:

- MD1: a self-joined group grant that is shadowed by an equal role from
  another path makes no entry. When the other path goes, the admin reads
  through the group with no audit entry. Rules 28, 80 and 84 say an admin
  never reads silently through a group.
- MD2: a rule-84 entry is the triggering event only, for example "manager
  3 granted group 40 viewer". It does not name the admin or say that the
  admin is in the group. Rule 74 hides group members from space managers.
  So the managers cannot see who reads.

No two laws contradict each other, also on malformed input. Every new
premise holds in a concrete history. No command changes a record that it
does not name. `evolve` did not change since `4d52d42`.

## What I ran

One `bend` process ran at a time, with `BEND_NO_TELEMETRY=1`. Bend 2.0.36
accepts no `--jobs` or `--threads` option. No native build ran. Bend
rejects an import path that contains `.herdr`, so I ran a copy of
`authz/` in the session scratchpad. `diff -r` showed that the copy was
identical. I changed no spec file.

| Command | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | exit 0, `ALL PROOFS CHECK` |
| `bend authz/check-closed.bend` | exit 0, `True{}` (64 cases) |
| `bend authz/LAWS.bend --check-only` | exit 1, `93 TODOs found`, no parse or type error |
| Probe `r6probe` (11 groups) | see [probe](review-6/reproduce.md) |
| Eleven mutant kernels | REVIEW-5's eight survivors now fail; one new survivor (mn2) |

## Read the findings

| File | Contents |
|---|---|
| [Major findings](review-6/major.md) | MD1 shadowed group grant, MD2 entry does not name the admin. |
| [Minor findings](review-6/minor.md) | mn1 new nodes count as gains, mn2 appointment path has no closed case, mn3 joins made by another admin. |
| [REVIEW-5 status](review-6/review-5-status.md) | MC1, MC2, MC3, mn1, mn2, each with the evidence I ran. |
| [Cleared areas and coverage](review-6/coverage.md) | What I checked for each brief item, and the rule coverage table. |
| [Probe](review-6/reproduce.md) | Probe source and output. |
| [Mutants](review-6/mutants.md) | Mutant harness, edits, and results. |

## Required changes

1. MD1: ask the operator Q42. Then change the gain test in
   `kernel/group-exposure-audit.bend`, `laws/intent-group-exposure.bend`
   and `reading/group-exposure-audit.md` to match the answer.
2. MD2: ask the operator Q43. Then add the chosen payload to
   `T.AuditEntry`, the kernel routing, `intent-audits.bend` and the
   readings.
3. mn1 and mn2: apply the proposed fixes in [minor findings](review-6/minor.md).
4. mn3: ask the operator Q44, or state in the rule 84 reading that the
   spec covers only self-joins and admin status at the time of the gain.

## Proposed Questions

| Id | Question | Finding |
|---|---|---|
| Q42 | A manager grants viewer to an admin's self-joined group while the admin already has viewer from another grant (`everyone`, or a direct grant). No role rises, so no entry. Later the other grant is revoked, and the admin reads through the group with no entry. Should rule 84 compare the role through the group before and after the event (recommended), or also audit the event that removes the shadowing path, or accept the gap? | MD1 |
| Q43 | A rule-84 entry today is the triggering event, for example a manager's grant to the group. Should the entry also name the admin whose role rose and the group they joined (recommended; this tells space managers about one membership, which rule 74 otherwise hides), or is the event alone enough? | MD2 |
| Q44 | Rule 84 covers an admin who added themselves. Should it also cover an admin whom another admin added, and an admin who was demoted when the group got its grant and then restored? Both need two admins. | mn3 |
