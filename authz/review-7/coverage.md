# Review 7: cleared areas and coverage

[Review 7 index](../REVIEW-7.md)

## Brief items

1. Degenerate kernels. I made three mutant kernels. "Rejects everything"
   (`reachable` always false), "grants everything" (`can` true for every
   ordinary action) and "grants nothing" (`can` false) each make
   `check-closed.bend` return `False{}`. For the log, an empty public view
   fails the ten new cases (the author's failure-first run), and mutant
   `M3_active_members` (membership only while active) fails
   `disabled_admin_membership_case`. Clean.
2. Unnamed records. `git diff b7d18de` is empty for
   `kernel/replay.bend` (`evolve`), `commands.bend`, `authority.bend`,
   `mutations.bend`, `views.bend`, `reachability.bend` and
   `group-views.bend`. The new log is a view of the accepted history and
   adds no fact. `space_events` lost only its rule-84 term. Clean.
3. Premises. The one new law has the premise `K.reachable(s)`, which
   every probe history meets. Every helper it uses is code. No helper is
   defined only by a comment. Clean.
4. Contradictions. I paired the new law with
   `group_metadata_respects_reader_authority` (rule 74),
   `space_audit_contents_are_exact` and `space_audit_reader_policy`.
   They constrain different outputs (`admin_membership_audit`,
   `group_info`, `audit`), so no two of them can disagree on a state.
   Malformed input: a request with a group subject or an agent gets an
   empty list in both kernel and intent. `original_progress` is
   `progress-cases.main()`, which holds all twelve former progress
   cases. No contradiction. MJ1 is a conflict with INTENT rule 74, not
   between laws.
5. Readings. `reading/admin-membership-audit.md` matches the code for
   collection, order, snapshots and readers. Two sentences overstate the
   privacy (`reading/admin-membership-audit.md:49-50`,
   `LAWS-READING.md:116`): see MJ1. `reading/audits.md`,
   `reading/progress.md`, `reading/state.md`, `reading/contradictions.md`
   and `reading/verification.md` match the code. Rule rows 1-86 occur
   once each in `LAWS-READING.md`.
6. Unenforced or differently decided rules: 74 (MJ1). Rules 85 and 86
   are enforced by the kernel and the open law. The removal paths of
   rule 85 lack closed evidence (mn1).
7. Undecided intent: Q46, whether a log entry names the actor (sync
   status under rule 74). Nothing else in rules 85-86 is open.

## Other areas I cleared

- Reader policy: tokens, anonymous callers, group subjects, ordinary
  editors and disabled users get an empty list. A space manager through
  a group grant qualifies, because `V.can` resolves group grants. A
  manager of a folder or page only does not qualify. This matches "every
  space manager" in rule 85.
- Agent ids: an entry can name `Token{a}` as actor. Rule 79 keeps agent
  ids in audits that the reader may read, so this is not a rule-77 leak.
- Noise: a disable or enable of an admin makes an entry for `everyone`.
  This is a real change of membership under rule 6, so it is correct.
- Promotion snapshots list member groups only. A group that the new
  admin manages without being a member is not listed. Rule 86 asks for
  "the groups the user is in", and a later self-join is logged, so this
  is correct.

## Rule coverage

Rules 1-27, 29-73, 75-79 and 81-83: the code for these rules did not
change since `b7d18de`. I reran the 70 closed cases and the three
degenerate mutants, and I rely on the REVIEW-6 coverage for the rest.

| Rules | Checked | Note |
|---|---|---|
| 1-5 | yes | unchanged; closed cases rerun |
| 6 | yes | `everyone` membership in the log follows active status |
| 7-27 | yes | unchanged; closed cases rerun |
| 28 | yes | now kept for groups by the rule-85 log; space audit routing checked |
| 29-73 | yes | unchanged; closed cases rerun |
| 74 | yes | MJ1, Q46 |
| 75-79 | yes | unchanged; rule 79 checked for log actors |
| 80 | yes | superseded; no routing left |
| 81-83 | yes | unchanged; closed cases rerun |
| 84 | yes | superseded; no routing left |
| 85 | yes | MJ1, mn1; collection and readers match |
| 86 | yes | one entry per promotion; empty and disabled cases pass |
