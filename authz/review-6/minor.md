# Review 6: minor findings

[Review 6 index](../REVIEW-6.md)

Each finding has a proposed fix. mn3 also needs an operator answer.

## mn1. A new page or folder counts as a rule-84 gain (minor)

- Where: `kernel/group-exposure-audit.bend:52` (`raised_node`),
  `laws/intent-group-exposure.bend:51,58` (`qualifying_grant`,
  `gained_resource`)
- Rules: 28, 84 ("raises their role in a space")
- Both projections compare the admin's role on each live node of the
  result with the role on the same id in the prefix. A node that the
  event creates is not alive in the prefix, so its prior role is `0`.
  When a marked group already grants viewer on the space, every
  `CreatePage` and `CreateFolder` in that space "raises" the admin's
  role and enters the audit. The admin gains no access that the space
  grant did not already give.
- Evidence (probe `noise`, output `[1, 3, 5, 0]`): after `sl1` the audit
  of space 1 has 3 entries. Editor 3 creates page 4 under folder 2 and
  folder 5 under space 1. The audit then has 5 entries. Both new entries
  are editor 3's content commands.
- Effect: ordinary editor work fills the space audit. The managers see
  entries that do not show any admin read. This hides the real rule-84
  entries among noise.
- Proposed fix: in both projections, count a node only when it is alive
  in the prefix too. A moved node stays alive in the prefix, so a move
  into a granted area still counts. Add one closed case: a `CreatePage`
  under a granted space adds no entry.

## mn2. The appointment path of rule 84 has no closed case (minor)

- Where: `kernel/group-exposure-audit.bend:29` (`self_appointed` branch of
  `record_join`), `laws/round6-cases.bend:9-35`
- Rule: 84 ("or appointed themselves its manager and then joined")
- Rule 84 names two ways to join. Every round-6 case uses the first one:
  the admin is an admin when they add themselves. No closed case covers
  an admin who appointed themselves manager and then joined while not an
  admin.
- Mutant `genoappoint` replaces `(S.admin(xs, u) || self_appointed(before,
  u, g))` with `S.admin(xs, u)`. It type-checks, keeps the 64 closed cases
  `True{}`, and keeps `93 TODOs found`. Only the open exact-content law
  rejects it: probe `appoint_path` gives `[1, 1, 2, 1]` (no entry, one
  kernel/intent mismatch) against `[1, 1, 3, 0]` on the reviewed kernel.
- The reviewed kernel is correct here. The gap is in the executable
  evidence: the author's checks do not show this path.
- Proposed fix: add the probe history `ap()` from
  [reproduce](reproduce.md) as a closed case. Admin 4 exists, admin 1
  self-appoints to group 40, admin 4 removes admin 1, admin 1 joins,
  admin 4 restores admin 1, manager 2 grants group 40 viewer. Require
  one new entry.

## mn3. Rule 84 does not decide joins made by another admin (minor, intent gap)

- Where: `kernel/group-exposure-audit.bend:24-29,55-58`,
  `laws/intent-group-exposure.bend:31-36,60-64`,
  `reading/group-exposure-audit.md:13-24`
- Rules: 28, 80, 84
- The spec marks only the acting admin, and requires admin status at the
  time of the gain. Both match the rule-84 text. Two histories with two
  admins still give a silent read:
  1. Probe `collusion`, output `[1, 1, 1, 2, 2, 0]`: admin 1 makes user 4
     an admin, creates group 40, appoints themselves, and adds admin 4.
     Manager 2 grants group 40 viewer. Admin 4 reads page 3. The space 1
     audit stays at 2 entries.
  2. Probe `demote`, output `[1, 1, 1, 2, 0]`: admin 1 self-joins group
     40. Admin 4 removes admin 1. Manager 2 grants group 40 viewer (admin
     1 is not an admin, so no entry). Admin 4 restores admin 1. Admin 1
     reads page 3. The audit stays at 2 entries.
- Each history needs two admins who act together. One admin alone cannot
  reach a silent read this way.
- Proposed fix: ask the operator Q44 (see the index). If the answer is
  yes: mark a join when any admin adds a user or group that contains
  that user, and keep the mark when the user later becomes an admin
  again. If the answer is no: state both limits in
  `reading/group-exposure-audit.md`.
