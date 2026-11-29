# Review 2 of the authorization spec

- Commit under review: `54298c6`
- Reviewer: pane `authz-review-2` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-19
- Ground truth: `authz/INTENT.md` (rules 1-65; later rules win)
- Spec: `authz/Kernel.bend`, `authz/kernel/*.bend`, `authz/LAWS.bend`,
  `authz/laws/*.bend`, `authz/LAWS-READING.md`, `authz/reading/*.md`
- Earlier review: `authz/REVIEW-1.md` (commit `ecb3fdb`)

## Verdict

**Revise.** 1 blocker, 6 major, 10 minor findings.

This commit fixes every REVIEW-1 finding except two: M1 is only partly
fixed (see M5 below), and m7 is fixed in form but the new law is a
tautology (see M3). The blocker is a new existence oracle on a path
that the masking does not cover: agent ceiling scopes. The major findings
are one rule-60 defect, one rule-59 leak, three views that no
independent law pins down (audit, grant list, session recheck), and one
intent gap where an editor can move content out of a restricted folder.

No two laws contradict each other. No degenerate kernel that rejects
everything, grants nothing, or grants everything passes the closed cases.

## What I ran

All commands ran one `bend` process at a time. Bend 2.0.36 accepts no
`--jobs` or `--threads` option. No native build ran.

| Command | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | exit 0, `ALL PROOFS CHECK` |
| `bend authz/check-closed.bend` | exit 0, `True{}` (all 27 cases) |
| `bend authz/LAWS.bend --check-only` | exit 1, `88 TODOs found`, no parse or type error |
| `grep -c '^law ' authz/laws/*.bend` | 88 laws, 0 duplicate names |
| Probe files (below) | outputs decoded in each finding |
| Three mutant kernels (below) | each passes all 27 closed cases and type-checks |

Bend rejects an import path that contains `.herdr`. So I copied `authz/`
into the session scratchpad and confirmed with `diff -r` that the copy is
identical. The probe and mutant files live only in that copy. I changed
no spec file.

Probe encoding: `100` accepted, `1` `Forbidden`, `2` `Invalid`,
`3` `LastAdmin`, `4` `Cycle`, `5` `SystemGroup`, `6` `SyncOnly`,
`7` `NotFoundReason`; for a `Bool`, `1` is true and `0` is false.
Fixtures come from `laws/progress-cases.bend`: `world()` has admin 1,
space 1 (managers 1 and 2), folder 2, page 3, editor 3 on space 1, user 4
with no grants, agents 90 (unbounded, manager maximum) and 91 (viewer,
scope folder 2). `restricted()` is `world()` after user 2 restricts
folder 2. `shared()` is `world()` after user 2 creates link 4 on folder 2
with deadline 10.

## Read the findings

| File | Contents |
|---|---|
| [Blocker and major findings](review-2/blocker-and-major.md) | B1 and M1-M6, each with location, rule, counterexample, and required change. |
| [Minor findings](review-2/minor.md) | m1-m10, including redundant laws and readings that say more than their laws. |
| [REVIEW-1 status](review-2/review-1-status.md) | Fix status of B1, M1-M4, and m1-m10 from REVIEW-1, with evidence, and the areas I cleared. |
| [Intent gaps and coverage](review-2/intent-coverage.md) | New Questions Q23-Q31 and the INTENT rule coverage table. |

The pre-commit hook limits each file to 5000 tokens, so the review is
split into these files.

## Required changes

1. B1: hide agent scope roots that the owner cannot see; extend
   `Attempt` and the hidden/missing law to agent commands.
2. M1: record the restrict origin only when the restrict creates the
   grant; ask Q24; restate the law and the reading.
3. M2: restrict manager metadata in `space_directory`, or get Q25
   answered; align the law.
4. M3: add the audit reader-policy law; restate `recovery_is_audited`
   without the routing helpers.
5. M4: add the grant-list completeness law.
6. M5: add the law that ties `recheck` to `role` and `link_access`.
7. M6: ask Q23; until then, state the move behavior in the reading.
8. m1-m10: fix or record each, as listed. Add Q23-Q31 to the Questions
   table.
