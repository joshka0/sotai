# Review 15 of the authorization spec

- Spec commit: `9cb5ea7`; reviewed HEAD: `0064a1b083b9107dd328002ffff4085a1224d0f0`.
- Intent commits: `072edd9`, `c79b6ea`, `0064a1b`.
- Base: `spec-frozen-4`.
- Reviewer: pane `w1CP:p3`, Codex. Exact model and effort are not exposed
  in this session.
- Date: 2026-10-29.
- Scope: `git diff spec-frozen-4 HEAD -- authz`, against rules 105 to 119
  and the earlier laws that constrain the changes. No delegation.

## Verdict

**Revise.** 1 blocker, 1 nit.

The kernel implements the access matrix by inspection. The universal
admin space-change law requires acceptance without requiring the requested
role change. Batch equivalence does not supply an independent effect
specification. Strengthen the law before the proof step.

## What I ran

I ran `bend guide` first. `local-procs load` exited 0 and reported a busy
machine, with one job at a time permitted. I ran one Bend job, with no
parallel Bend work from this session.

| Command | Exit | Result |
|---|---|---|
| `bend guide` | 0 | Read the language and proof guide. |
| `local-procs load` | 0 | Busy; no parallel CPU fan-out. |
| `BEND_NO_TELEMETRY=1 bend authz/check-closed.bend` | 0 | `True{}`; the conjunction of all 94 closed case predicates passed. |
| `bend version` | 0 | `bend 2.0.36`. |

I changed only this review file. No universal proof gate or mutant ran.

## Blocker B1: admin space changes need universal effect obligations

Locations: `authz/laws/command-progress.bend:81-95`,
`authz/laws/access-matrix.bend:68-87`.
Related obligations: `authz/laws/command-progress.bend:13-25`,
`authz/laws/roles-grants.bend:72-82`.
Intent: `authz/INTENT.md:436-439,470-472` (rules 108 and 118).

`admin_space_role_change_succeeds` requires both commands to succeed. It
never requires the grant value to become `rank`, or the revoked value to
become zero. The manager law states both effects, but its manager premise
excludes the new admin authority on unmanaged spaces. `lower_grant_progress`
only covers an editor grant to a user. It does not cover a viewer grant to
`everyone`, for example.

Concrete counterexample to these obligations' sufficiency:

1. Start at `Genesis{1, [2], []}`. Admin 1 creates 101 spaces. The last
   space has id 101. Admin 1 revokes its own manager grant on that space.
   This is allowed by rule 113 and leaves admin 1 without a content role.
2. Admin 1 grants `Group{0}` viewer on space 101.
3. Consider a replay mutation that leaves this particular grant unchanged
   when its actor is an admin without manager on space 101. Keep the
   decision and audit code unchanged. Make batch replay use the same
   per-change mutation as single replay.

The command is accepted and audited, but user 2 still cannot read space
101. This violates rule 108. The admin success conclusion remains true.
The manager effect premise is false. The editor-user progress premise
does not apply. The batch decision law still compares the same accepted
single outcomes. The batch effect law compares two equally wrong folds.
The closed access-matrix cases use space 1 and do not exercise space 101.

This is a source-derived counterexample to the effect coverage, not an
executed mutant or a proof that a modified kernel satisfies all 94 laws.
The current kernel writes the grant correctly in `kernel/replay.bend`.
The defect is in what the specification requires a future implementation
to prove.

Required change: extend the admin law with the exact grant and revoke
postconditions, for every valid user/group recipient and role. Include
preservation of unrelated facts, or bind the batch effect to an independent
fact update specification that supplies that guarantee. Retain acceptance,
refusal, audit and order obligations. Check a non-manager admin granting
and revoking a group role outside the fixed fixtures. Update the reading.
No new operator policy decision is needed.

## Nit N1: the readings still present rules 114 to 119 as open questions

Locations: `authz/REVISION-15.md:154-186`,
`authz/LAWS-READING.md:3-5,144-157`,
`authz/reading/access-matrix.md:3-5,143-145`.

HEAD records all six answers in `INTENT.md:460-475`. The revision report
still asks for those answers. The index stops at rule 113 and sends the
reader to the questions. Mark Q1 to Q6 answered and extend the rule map
through 119. Describe the application call to `read_answer` when opening
a resource or starting its live session. Lists and refreshes need no new
model read event under rule 114.

## Hunt results

- **Progress and premises.** Reject-all commands fail the existing and new
  progress claims. Deny-all reads fail `admin_adds_only_read`. New admin
  premises have reachable witnesses in the closed cases. Batch helpers
  execute their predicates; no new premise exists only in a comment.
  B1 concerns effects after acceptance, not a vacuous premise.
- **ProvisionUser and ConvertUser.** The unchanged laws in
  `laws/sync-identity.bend:17-55` quantify an arbitrary fact. Provisioning
  may change only four canonical markers of its named user. Conversion
  may change only that user's canonical `SyncedUser` marker. Presence and
  absence of all other facts are preserved. The sync-disable requirement
  from review 14 remains present. No new unrelated-record mutation was found.
- **Disabled admin.** `Subjects.admin` requires an active known user.
  Both admin read and batch authority use it. A disabled admin receives no
  admin read, including when the resource is published. This retains the
  existing disabled-user rule.
- **Deleted and moved resources.** Admin read requires `Tree.alive`.
  Deleted resources remain unreadable. A move retains the resource id;
  the admin can still read it and its current containing space determines
  the native read-log destination. Historical grant/revoke audit entries
  use their event prefix, so a later move does not reroute old entries.
- **Cross-space batches.** The change list has no shared-space premise.
  Each change is checked on the original snapshot. Each audit entry is
  filtered by its own target space. The law quantifies every audit space.
- **Repeated keys.** Replay folds in list order and audit entries appear
  in reverse list order. Repeated grants and revokes are permitted by
  rule 118. The equivalence law covers arbitrary lists, but inherits B1's
  missing independent single-change effects.
- **Deleted groups.** A batch cannot delete a group: `SpaceChange` has
  only grant and revoke constructors. A group deleted in an earlier
  history event fails recipient validation for a grant. Deletion removes
  its grants, so its later revoke also fails validation. There is no
  group-deletion step inside a batch to order against a later grant.
- **Restricted folder and everyone.** Admin status alone cannot grant
  `everyone` on a folder. A manager can, under the existing manager path.
  The batch rejects folder targets even if the admin manages them,
  because rule 110 accepts space-level changes only.
- **Malformed changes and atomicity.** Invalid roles, wrong resource
  kinds, unknown grantees and absent/deleted targets are rejected.
  Refusals retain every failing index in order. An empty list is invalid.
  `apply` returns a rejected outcome with no appended event when any
  change fails. Directly constructed invalid events can still be replayed;
  they are not accepted histories.
- **Agents and system actors.** Agent rank excludes admin read. Tokens,
  Sync and SignIn cannot submit `AdminBatch`. Admin status adds viewer,
  so it cannot itself supply editor or manager permissions.
- **Read marker and invitations.** Publication and valid links produce
  `Found`, not `FoundByAdminRead`. The invitation authority helper now
  requires manager below spaces. Its independent intent predicate and
  drop-audit reconstruction agree with rule 119.
- **Contradictions.** No new contradiction was found by source tracing.
  The batch effect law also quantifies invalid event extensions of a
  reachable prefix. The two folds agree on those extensions; this does
  not require the commands to be accepted. The closed check alone does
  not prove universal consistency.

## Questions

None. Rules 114 to 119 answer Q1 to Q6. B1 requires stronger obligations
for an existing decision.

## Not checked

- No universal proofs, proof repairs, or executed mutants.
- The diff includes earlier revision 14 proof work. I traced its provenance
  through the changed files but did not re-verify that proof work.
- No native evaluator, HTTP, PostgreSQL, Entra, browser or socket tests.
- Files outside `authz/` were not reviewed as product source.
- Approval of a revised specification would not establish native parity
  or application read-log behavior under rules 112 and 114.

## Round 2

- Commit under review: `e55aa70`; base: `36c7a9b`.
- Scope: `git diff 36c7a9b e55aa70 -- authz`, against B1, N1 and
  `INTENT.md` rules 105 to 119. Same reviewer, no delegation.

### Verdict

**Approve.** 0 blockers, 0 nits. B1 and N1 are closed.

### B1: exact admin role-change effects and preservation

`laws/command-progress.bend:92-107` retains the original reachable-state,
active-admin, live-space, valid-recipient and valid-role premises. It now
requires the grant value to equal the requested rank after `Grant`, and
zero after `Revoke`. These obligations apply whether or not the admin
manages the space.

The first-round space-101 counterexample fails the new grant equality:
the no-op leaves zero, while the requested viewer rank is one. A no-op
revoke of an existing viewer grant fails the new revoke equality. Neither
argument depends on the ids in a closed case.

The arbitrary `fact` quantifier and `kept` predicate in
`laws/command-progress.bend:79-87,106-107` preserve both presence and
absence of every fact outside the named subject's grant key on the named
space. A user's restrict-origin key on that same resource is also exempt,
which matches `mutations.write_grant` retiring the origin. Other subjects,
resources, identity markers and structural facts remain covered. The
helpers inspect facts; they call no grant mutation or command decision.

The unchanged batch equivalence law now compares against single changes
with these exact effect obligations. For accepted space batches, preceding
grant changes preserve the active-admin, resource and recipient premises.
The law therefore applies at each single-command prefix. Repeated keys
receive the later value; unrelated keys remain unchanged. Batch refusal
and audit obligations are retained. No contradiction with rules 105 to
119 was found in this delta.

`laws/access-matrix-cases.bend:114-123` adds a reachable history on space
4. The admin removes its manager grant, grants `everyone` viewer, and
revokes it. User 2 can read only between those changes. The checks also
retain the grants on space 1. This adds concrete coverage without
replacing the universal effect and preservation obligations.

### N1: answered questions and native read-log boundary

`LAWS-READING.md:3-10,147-163` extends the rule map through 119 and marks
all six questions answered. `REVISION-15.md` records the same answers
and the strengthened law. `reading/access-matrix.md` states that the
application calls `read_answer` on resource open and live-session start.
It excludes list results and live-session refreshes from read logging.
The public/link exception, revoke routing, empty-batch refusal, repeated
key order and invitation authority match rules 115 to 119. N1 is fixed.

### What I ran

`local-procs load` exited 0 and reported room for two one-core jobs.
I ran exactly one Bend job, with telemetry disabled.

| Command | Exit | Result |
|---|---|---|
| `BEND_NO_TELEMETRY=1 bend authz/check-closed.bend` | 0 | `True{}`; all 95 closed predicates passed, including `admin_group_role_case`. |

I did not repeat the author's scratch mutants or concrete law-body
checks. I ran no universal proof gate or native tests. Approval covers
this specification delta; it does not establish universal proofs, native
parity or application read-log behavior. Only this review file changed.

## Round 3

- Commit under review: `faa12ab3bb9da0a95dd50a79650f034df454d993`.
- Base: `spec-frozen-5`.
- Scope: `git diff spec-frozen-5 faa12ab -- authz`, against rules 105
  to 119 and the earlier access rules. No delegation.
- Reviewer: pane `w1CP:p5`, Codex. The exact model and effort are not
  exposed in this session.
- Date: 2026-10-29.

### Verdict

**Approve.** 0 blockers, 1 documentation nit. The law fix is correct.
The author's sweep list is incomplete, but the omitted laws inspected
below do not have the same gap.

### The counterexample and non-admin preservation

`laws/revocation.bend:20-23` retains every premise. Only the conclusion
changes. It now equates read with active admin status and resource
liveness, both evaluated after removal.

In the prover's history, admin 1 creates space 1, revokes its own grant,
and Sync removes user 1 from group 50. The admin remains active and space
1 remains live. Both sides of the new equality are true. For missing
resource 7, both sides are false. This follows from
`kernel/views.bend:18-26,40-52` and `kernel/subjects.bend:6-10`.

For a non-admin user, `Subjects.admin` is false. The right side is then
false, exactly as before. The same applies to disabled or deleted admins.
No reachable-state, acceptance, grant-removal or publication premise was
weakened. The conclusion still requires denial on missing or deleted
resources, including for active admins.

The request in the law has no share link. `support.no_grants` excludes
all direct user grants and all grants through current group membership.
The unpublished premise excludes publication. Thus no other read source
survives in this request. The equality supplies both permission for the
active admin and denial for every other user under these premises.

`membership_removal_admin_case` also checks user 4 losing group-derived
read and admin 1 retaining marked read. `revision-cases.bend:79` includes
that case through `AccessMatrix.main`. These are concrete checks; they do
not prove the universal law.

### Nit N2: the sweep inventory is incomplete

Location: `REVISION-15.md:246-262`.

I searched all 94 law declarations under `laws/` and the imports in
`LAWS.bend`. The table lists 27 unique law names, rather than the 24 in
the handoff. It omits at least these laws within its stated criteria:

| Omitted law | Why rule 105 does not break it |
|---|---|
| `groups_never_request` (`subjects-groups.bend:98`) | Every action, including read, is denied to a `Group` request. Admin read accepts only `User` requests. |
| `restriction_cuts_above` (`tree-restrictions.bend:20`) | Its rank bound uses `Support.private`, which excludes admin read. |
| `live_sessions_refresh_exactly` (`views-sessions.bend:33`) | Its exact rank helper uses `policy_rank`, then `Views.role`, which includes admin read. |
| `clock_refresh_preserves_sessions` (`views-sessions.bend:43`) | The same exact rank helper retains current admin read. |
| `admin_adds_only_read` (`admin.bend:17`) | Its exact rank formula explicitly includes active-admin read on live resources. |
| `admin_only_reads_are_marked` (`access-matrix.bend:59`) | Its `NotFound` branch is selected by the current `check`; allowed admin reads receive the required marker. |

Extend the table, or narrow its completeness claim and state the count
consistently. This is a report correction. None of these omissions needs
a further law change. I found no second instance of the revocation gap
in the inspected laws and their read/rank helpers.

### What I ran

`local-procs load` exited 0 and reported a busy machine. I ran exactly
one Bend job on this Mac, without parallel Bend work from this session.

| Command | Exit | Result |
|---|---|---|
| `BEND_NO_TELEMETRY=1 bend authz/check-closed.bend` | 0 | `True{}`; the conjunction of all 96 closed predicates passed. |

I did not run a universal proof gate, scratch law-body probes, mutants
or native tests. The counterexample equality above was checked by source
tracing. Only this review file changed in the repository. Files outside
`authz/` were not reviewed as product source. Approval covers this law
delta; it does not establish universal proof or native parity.
