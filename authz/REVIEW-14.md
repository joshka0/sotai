# Review 14 of the authorization spec

- Commit under review: `8699f08`; intent: `5ad4016` and `5bbbcbc`.
- Base: `spec-frozen-3`; reviewed HEAD: `5bbbcbc`.
- Reviewer: pane `w1BT:p3`, Codex. Launcher reports GPT-6.1 Sol, medium effort.
- Date: 2026-10-29.
- Scope: `git diff spec-frozen-3 HEAD -- authz`, rules 95 to 104,
  and the earlier laws that constrain these commands. No delegation.

## Verdict

**Revise.** 1 blocker, 1 nit.

The current definitions implement rules 95 to 104 by inspection. The
universal provisioning law does not enforce the sync disable in rule 102.
The closed case covers one id, so it does not close this gap for all users.

## What I ran

I ran one Bend check on the Mac, with `BEND_NO_TELEMETRY=1`. Before the
check, `local-procs load` reported room for three one-core jobs. I ran no
other Bend job in parallel. Bend reported version 2.0.36.

| Command | Exit | Result |
|---|---|---|
| `bend guide` | 0 | Read the language and proof guide before the review. |
| `local-procs load` | 0 | Three one-core jobs available after the reserve. |
| `BEND_NO_TELEMETRY=1 bend authz/check-closed.bend` | 0 | `True{}`; the conjunction of the 90 existing case predicates passed. |
| `bend version` | 0 | `bend 2.0.36`. |

I wrote only this file. The untracked files under `e2e/scim/` belong to
other work and were left untouched. I ran no proof gate or mutants.

## Blocker B1: inactive provisioning has no universal sync-disable effect

Locations: `laws/sync-identity.bend:17-23,35-44`,
`laws/lifecycle-invariants.bend:57-65`, and
`laws/sync-identity-cases.bend:28-32`.
Intent: `INTENT.md:407-409` (rule 102).

`sync_provisioning_adds_a_new_synced_user` requires `KnownUser`,
`SyncedUser`, and the requested effective active and everyone status.
Its frame exempts both `Active` and `SyncDisabled` for the target. It
does not require `SyncDisabled` after `ProvisionUser{u, False{}}`.

Concrete counterexample to the law's sufficiency: start at
`Genesis{1n, [], []}` and provision unused user 10 with `active: false`.
Consider a replay mutation that adds only `KnownUser` and `SyncedUser`
for this inactive user. It adds neither `Active` nor `SyncDisabled` and
changes no other fact. Keep the current replay for every other id and
command, including user 9 in the closed inactive case.

The provisioning law's conclusion is true: user 10 is known and synced,
inactive, absent from everyone, and every fact outside the permitted
markers is unchanged. The refusal and provenance laws still constrain
the same commands and users. The existing enable law does not reject an
admin enable here: its refusal premise is `SyncDisabled`, which is false.
Indeed, `admin_user_lifecycle_succeeds` (`laws/admin.bend:41-50`) requires
the admin enable to succeed when that marker is absent. The unchanged
enable replay then makes user 10 active. This violates rule 102.

This is a source-derived countermodel, not an executed mutant or a proof
that a mutant satisfies all 91 laws. The closed inactive case uses user 9
only. It cannot reject the id-10 mutation above. The current kernel is
correct here: `kernel/users.bend:16-19` adds `SyncDisabled` when inactive.

Required change: strengthen the existing provisioning law to require the
sync-disable effect for every inactive provisioning target. State the
canonical marker values directly, or require the rule-102 admin refusal
and Sync enable behavior for every such target. Update the reading and
re-run the closed checks. No new command or policy choice is needed.

## Nit N1: the readings still present answered questions as open

Locations: `LAWS-READING.md:3-5,139-142`,
`REVISION-14.md:111-136`, and `reading/sync-identity.md:18-28,105-107`.

HEAD includes rules 102 to 104 in `5bbbcbc`, but the reading index ends at
rule 101 and still says three questions are open. The topic reading sends
you to those questions. The disabled-admin explanation in
`REVISION-14.md:125-127` also says rule 96 excludes a synced instance
admin; rule 104 explicitly permits restoring the admin role after
conversion. The exclusion applies at conversion time.

Update the rule map through 104 and mark the three choices as answered.
Describe the remove-role, Sync-convert, optional restore-role sequence.
This is a reading correction; the definitions already permit it.

## Hunt results

- **Progress.** Reject-all provisioning and conversion fail the two new
  universal success claims. Their premises have concrete reachable
  witnesses in the six new closed cases.
- **Fact frames.** Provisioning may change only four canonical markers of
  its named user. Conversion may change only the named user's canonical
  `SyncedUser` marker. The arbitrary `fact` quantifier preserves both
  presence and absence for every other fact, including other users.
- **Premises.** `unused_user` and `convertible` are executable fact
  predicates, independent of command permission. They are not defined
  only in comments. Neither new progress premise is vacuous.
- **Existing or bound id.** Provisioning a known local, synced, inactive
  or admin user is refused. A tombstoned id is also refused. A native
  Entra object-id binding is outside the model under rule 98.
- **Removed user.** Deletion removes `KnownUser` and retains `UserDeleted`.
  Conversion therefore fails its known-user condition. The existing
  final-deletion law prevents later accepted commands from restoring it.
- **Conversion of managers and agent owners.** The conversion frame
  preserves `GroupManager`, agent ownership, ceilings, and grants. The
  unchanged effective status preserves their access. Rule 96 decides
  these cases without an additional exception.
- **Local groups after conversion.** Existing `MemberUser` facts remain.
  Rule 90 restricts insertion into synced groups; it does not forbid a
  synced user from belonging to a local group. No conflict was found.
- **Rules 103 and 104.** `convertible` excludes any `Admin` fact, regardless
  of active status. Non-Sync actors fail both new commands. RemoveAdmin,
  ConvertUser and AddAdmin remain separate authorized steps; conversion
  does not make the later AddAdmin invalid.
- **Malformed input and contradictions.** Zero and reused provisioning
  ids fail. Conversion of unknown, deleted, synced and admin targets
  fails. Reachability excludes malformed seed facts and illegal history
  prefixes from the law premises. No contradiction was found in this
  delta. Arbitrary unreachable states have no new guarantee.
- **Native boundary.** Rules 98 to 101 have no new laws. Their identity
  matching, password, session and audit requirements remain native work.

## Questions

None. Rules 102 to 104 settle the three author questions. B1 requires a
stronger law for an existing decision, not another operator decision.

## Not checked

- No universal proof gate, proof repair, or executed mutant review.
- The base-to-HEAD diff includes proof work already in `kernel-proven-2`.
  I identified that provenance; I did not re-verify those proofs.
- No native evaluator parity, HTTP, PostgreSQL, Entra, browser, or socket
  test. Files outside `authz/` were not reviewed.

## Round 2

- Commit under review: `074eda0`; base: `a84e705`.
- Scope: `git diff a84e705 074eda0 -- authz`, against B1, N1 and
  `INTENT.md` rules 95 to 104. Same reviewer, no delegation.

### Verdict

**Approve.** 0 blockers, 0 nits. B1 and N1 are closed.

### B1: universal sync-disable effect

`laws/sync-identity.bend:37-45` now requires the target's canonical
`SyncDisabled` flag to equal `Bool.not(active)`. The quantifiers and
unused-user premise are unchanged. The obligation applies to every
reachable prefix, unused id and requested active value.

For the first-round counterexample, `active` is false and user 10 has no
`SyncDisabled`. The new conjunction contains `bool_same(False, True)`,
which is false. It therefore rejects that counterexample independently
of which ids appear in the closed cases. For active provisioning, the
same conjunct requires the marker to be absent.

Together with `user_enable_respects_disable_source`, the marker requires
an admin enable to fail and permits Sync enable. The existing fact frame
still excludes adding a local disable to a fresh target. This implements
rule 102 without changing the kernel or weakening progress, refusal,
conversion, or fact-preservation obligations. No contradiction with
rules 95 to 104 was found in this delta.

`laws/sync-identity-cases.bend:62-68` also extends the existing case with
RemoveAdmin, ConvertUser and AddAdmin. It checks reachability, active
admin status and retained sync provenance. It retains the earlier
refusal checks. This matches rule 104.

### N1: answered questions and admin role restoration

`LAWS-READING.md:139-145` maps rules 102 to 104 and marks the questions
answered. `REVISION-14.md:112-123` records the answers.
`reading/sync-identity.md:27-33` describes removal of the admin role,
Sync conversion and optional restoration. It limits the admin exclusion
to conversion time. The law reading now states the exact sync-disable
obligation. The changed verification reading also marks the questions
answered. N1 is fixed.

### What I ran

On the Mac, `local-procs load` exited 0 and reported room for three
one-core jobs. I ran exactly one Bend job, with telemetry disabled.

| Command | Exit | Result |
|---|---|---|
| `BEND_NO_TELEMETRY=1 bend authz/check-closed.bend` | 0 | `True{}`; all 90 case predicates passed, including the extended conversion case. |

I did not repeat the author's scratch mutant runs or run a universal
proof gate. Approval is for this specification delta, not a proof or
native runtime acceptance. No file outside this review was changed.
