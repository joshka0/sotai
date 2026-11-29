# Review 6: status of the REVIEW-5 findings

[Review 6 index](../REVIEW-6.md)

All five REVIEW-5 findings are fixed. I did not rely on
`REVISION-6.md`. For each finding I read the changed law or kernel code,
ran the REVIEW-5 mutants against this commit, and ran probe `r6probe`.
Mutant results are in [mutants](mutants.md).

| Finding | Status | Evidence |
|---|---|---|
| MC1 non-admin admin commands | Fixed | See below. |
| MC2 silent read through a group joined earlier | Fixed for that history | See below. MD1, MD2 and mn3 are new gaps in the same area. |
| MC3 sign-in frame | Fixed | See below. |
| mn1 sync target scope | Fixed | See below. |
| mn2 sync of users who have not signed in | Fixed | See below. |

## MC1

- `local_group_authority` (`laws/subjects-groups.bend:67-74`) now
  quantifies any `cmd` and requires that `person_admin_only(cmd)` fails
  for a non-admin person. `person_admin_only`
  (`laws/actor-scope.bend:42-56`) lists all twelve forms: the four old
  ones and the eight that REVIEW-5 named. It is defined in code, not in
  a comment.
- The five MC1 mutants (`personaddadmin`, `persondelete`,
  `personcreator`, `personenable`, `personremovemanager`) now make
  `check-closed.bend` print `False{}`. The rejecting case is
  `non_admin_commands_rejected_case` (`laws/round6-cases.bend:44`).
- The open law is also false for each mutant: at `local_group()`, user 3
  is not an admin, and the mutated command succeeds (probe `esc` shows
  `100` for the first four).
- The reviewed kernel rejects all four probed commands: `esc` is
  `[1, 1, 1, 1, 0, 2]`.
- `LAWS-READING.md` rows 30, 53 and 55 now name `local_group_authority`.

## MC2

- Rule 84 answers Q41. The kernel adds `GroupExposure.required`
  (`kernel/group-exposure-audit.bend:60-63`) to the space routing
  (`kernel/audits.bend:50`). The intent history adds an independent
  projection (`laws/intent-group-exposure.bend`) at
  `laws/intent-audits.bend:56`. The intent file imports no kernel audit
  or provenance module; it uses kernel vocabulary only (`Subjects`,
  `Roles`, `Tree`, `link_path`).
- Probe `sleeper` is the REVIEW-5 counterexample. Output
  `[1, 1, 2, 3, 0]`: reachable, admin 1 reads page 3, the audit grows
  from 2 entries to 3, and kernel and intent routing agree on every
  event (`0` mismatches). At `4d52d42` the audit stayed at 2.
- The kernel and the intent also agree (`0` mismatches) on the probe
  histories `shadow`, `shadow_direct`, `noise`, `restrict_cycle`,
  `token_join`, `collusion`, `demote` and `appoint_path`.
- Mutant `geoff` (rule-84 routing removed) makes `check-closed.bend`
  print `False{}`.
- `reading/contradictions.md:45-49` no longer claims that the routing
  stops every silent read. It now describes rule 80 and rule 84 as they
  are encoded.

## MC3

- `first_sign_in_applies_only_authorized_invitation_grants`
  (`laws/admission.bend:21-30`) now quantifies `fact` and requires
  `has(result, fact) == has(prefix, fact)` unless `admission_fact(fact,
  u)` holds. `admission_fact` (`laws/intent-admission.bend:52-55`)
  allows only `KnownUser`, `Active` and `SyncedUser` with object `u`, and
  `GrantUser` with subject `u`. These match the fact layouts in
  `kernel/replay.bend:17` and `kernel/roles.bend:12`.
- Mutant `signinadmin` makes `check-closed.bend` print `False{}`
  (`sign_in_has_no_extra_authority_case`). The new frame conjunct is
  false for it with `fact = Fact{Admin, 6, 0, 0}`.
- The reviewed kernel satisfies the frame by inspection: `admit`
  (`kernel/admission.bend:45-46`) writes only those keys.
  `write_grant` also drops a `RestrictGrant` key for `u`, but a user
  who has not signed in cannot hold one, and the seed cannot contain one
  (`kernel/seed.bend:20-27`).

## mn1

- `system_actors_have_limited_scope` (`laws/admission.bend:18`) now
  also requires `sync_target` (`laws/actor-scope.bend:59-69`): user
  commands need `SyncedUser`, existing-group commands need
  `SyncedGroup`, and `CreateGroup` must be synced.
- Mutants `syncdisablelocal` and `syncsetlocal` make
  `check-closed.bend` print `False{}`
  (`sync_local_targets_rejected_case`). Probe `esc[5]` is `2` on the
  reviewed kernel and `100` on `syncdisablelocal`.
- No progress law contradicts the new conjunct.
  `sync_membership_succeeds` and `user_enable_respects_disable_source`
  already assume a synced target. `admin_user_lifecycle_succeeds` needs
  sync `DisableUser` only under `SyncedUser`.

## mn2

- `reading/admission.md:41-45` and `reading/subjects-groups.md:62-65`
  now state the adapter obligation: drop unknown and deleted identities
  from `SetMembers`, and send the group again after `FirstSignIn`.
  Sign-in applies no Entra group batch. This is the proposed fix.
