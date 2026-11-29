# Review 3 of the authorization spec

- Commit under review: `c65e7db`
- Reviewer: pane `authz-review-3` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-19
- Ground truth: `authz/INTENT.md` (rules 1-74; later rules win)
- Spec: `authz/Kernel.bend`, `authz/kernel/*.bend`, `authz/LAWS.bend`,
  `authz/laws/*.bend`, `authz/LAWS-READING.md`, `authz/reading/*.md`
- Earlier reviews: `authz/REVIEW-1.md`, `authz/REVIEW-2.md` (`54298c6`)

## Verdict

**Revise.** 0 blockers, 2 major, 7 minor findings.

This commit fixes B1, M1, M2, M4, M5, M6, and m1-m10 of REVIEW-2. M3 is
partly fixed: the audit reader policy is now pinned, but the audit
contents are not (MA1). The second major finding is a progress gap: no
law requires an editor's move or delete to succeed (MA2). Four minor
findings are new intent gaps, with proposed Questions Q32-Q35.

No two laws contradict each other. No law has a premise that never holds.
No command changes a record that it does not name. The kernel decides no
rule differently from INTENT.

## What I ran

All commands ran one `bend` process at a time. Bend 2.0.36 accepts no
`--jobs` or `--threads` option. No native build ran. Bend rejects an
import path that contains `.herdr`, so I ran a copy of `authz/` in the
session scratchpad. `diff -r` showed that the copy was identical. I
changed no spec file.

| Command | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | exit 0, `ALL PROOFS CHECK` |
| `bend authz/check-closed.bend` | exit 0, `True{}` (all 38 cases) |
| `bend authz/LAWS.bend --check-only` | exit 1, `87 TODOs found`, no parse or type error |
| `grep -h '^law ' authz/laws/*.bend` | 87 laws, 0 duplicate names |
| Four probe files | outputs in each finding and in [reproduce.md](review-3/reproduce.md) |
| Seven mutant kernels | four survive every closed case; three REVIEW-2 mutants now fail |

Probe encoding: `100` accepted, `1` `Forbidden`, `2` `Invalid`,
`3` `LastAdmin`, `4` `Cycle`, `5` `SystemGroup`, `6` `SyncOnly`,
`7` `NotFoundReason`; for a `Bool`, `1` is true and `0` is false. For
`list_grants`, `1` is `GrantResults` and `0` is `GrantsNotFound`.
Fixtures come from `laws/progress-cases.bend`, as in REVIEW-2: `world()`
has admin 1, space 1 (managers 1 and 2), folder 2, page 3, editor 3 on
space 1, user 4 with no grants, agents 90 (unbounded, manager maximum) and
91 (viewer, scope folder 2), all owned by user 2.

## Read the findings

| File | Contents |
|---|---|
| [Major findings](review-3/major.md) | MA1 audit contents, MA2 editor move/delete progress. |
| [Minor findings](review-3/minor.md) | mn1-mn7, including Questions Q32-Q35. |
| [REVIEW-2 status](review-3/review-2-status.md) | B1, M1-M6, m1-m10, each with the evidence I ran. |
| [Cleared areas and coverage](review-3/coverage.md) | What I checked for each brief item, and the rule coverage table. |
| [Reproduce](review-3/reproduce.md) | Probe sources, outputs, and mutant edits. |

## Required changes

1. MA1: add the exclusion half of each audit law, so that `space_events`
   and `agent_events` are exact without the kernel's routing. Correct
   `reading/audits.md:8-12` to match.
2. MA2: add progress laws for an editor's move (non-widening, by an
   independent sufficient condition) and delete, with one closed case each.
3. mn1-mn4: ask the operator Q32-Q35, then record the answers in INTENT and
   the spec.
4. mn5: give `apply` the server clock instead of a `MoveResource` field,
   or tie `apply_live`'s `now` to the move decision.
5. mn6: correct the three reading sentences.
6. mn7: add the missing progress conjuncts; replace policy helpers in law
   premises with independent predicates.

## Proposed Questions

| Id | Question | Finding |
|---|---|---|
| Q32 | At link expiry or revocation, does a session whose subject has its own role close, or drop to that own role? | mn1 |
| Q33 | Does a publication give viewer to an agent outside its ceiling, as a presented link does? | mn2 |
| Q34 | Does the server allocate agent ids, and must a command on another user's agent answer like a missing agent? | mn3 |
| Q35 | Does an agent count as a new reader when its owner already reads the item, and may a rejected move reveal that a reader exists? | mn4 |
