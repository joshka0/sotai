# Authorization spec revision 11

Rule 91 (2026-10-26) permits Entra Sync to delete synced users with the
same removal guard, cleanup and finality as admin deletion. The base is
`3cdb97c` on `feat/authz-sync-delete`. INTENT.md is unchanged.

There were **83 laws and 77 closed cases**. There are now **87 unique open
laws and 83 closed cases**: 85 laws over reachable states and the same two
closed-input progress claims. There are **no Questions**. This revision
awaits independent review, approval and proof; it is not a frozen spec.

## Changes

- Add exactly one kernel branch: Sync DeleteUser requires SyncedUser, then
  calls the existing `D.removal` guard. This is the guard admin deletion
  already uses. Person decisions, enable/disable, replay and cleanup are
  unchanged.
- Extend independent `sync_allowed` and `sync_target` with DeleteUser and
  its SyncedUser condition. The existing system-actor admission law now
  permits that command family and still rejects local targets.
- Add four lifecycle laws: `sync_user_deletion_succeeds`,
  `sync_user_deletion_rejects_protected_targets`,
  `sync_user_deletion_matches_admin`, and `deleted_user_is_final`.
  The last-admin premise uses the independent intent predicate, never the
  kernel permission decision. Each state law requires reachability.
- Progress requires an exact accepted event for every removable known
  synced target, without requiring the target to be active. Rejection
  covers non-synced identities and the last active admin. Effects compare
  the entire ordered fact projection with admin deletion and independently
  require the tombstone and removal of KnownUser. The existing generic
  cleanup law applies to Sync too. Finality covers either deleting actor:
  no enabling or repeated admission of the old id, and every accepted later
  command retains the tombstone.
- Add six concrete cases in `laws/sync-user-cases.bend`, imported by the
  existing `revision_progress` conjunction and closed-law evaluator.
  [Their reading](reading/sync-user-deletion.md) lists every assertion.
- Update the readings, rule-91 map, reproduction counts, hand-off and
  changelog. No TypeScript, proofs, or intent rules changed.

The state log and audit attribution keep the real actor. Equal deletion
projections do not assert identical audit actors. ADR 0012's personal-data
erasure and database identity mapping remain native obligations; this
revision changes only the authorization model.

## Verification

Bend 2.0.36 and `/usr/bin/clang` are present on this Linux dev box. No
native binary or benchmark was built, and no subagent was dispatched.
The interpreter has no jobs/threads option; no worker pool was launched.
All Bend commands used `BEND_NO_TELEMETRY=1`.

The new case conjunction returned False before the kernel change. A
diagnostic run after that change found five cases True and the rich-effects
case False: its setup incorrectly asked a non-admin to grant to another
user's agent. The setup now uses admin 1 for that grant, preserving all
assertions. The corrected six-case conjunction returns True. This is a
fixture correction, not a kernel workaround.

| Check | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | Exit 0; ALL PROOFS CHECK. |
| `bend authz/LAWS.bend --check-only` | Exit 1; exactly 87 TODOs found, no parse/type errors. These are intentionally open claims. |
| `bend authz/laws/sync-user-cases.bend` | Exit 0; True for all six new cases. |
| `bend authz/check-closed.bend` | Exit 0; True for all 83 predicates. |
| Inventory | 87 unique law names; 83 case definitions; all 85 state claims require reachability; rules 1-91 map once each. |
| Readings | Every law has a reading; the changed scope and closed progress claims are described, with a dedicated reading for rule 91. |
| Scope | INTENT.md, PROOF.bend and proof/ are byte-identical to the base. The supplied ADR and Bend skill stay under .git and outside the commit. |
| `git diff --check` | Exit 0. |

These are parsing and concrete model checks, not universal proofs, native
evaluator parity, database tests or browser verification. The full proof
gate was deliberately not run or repaired in this spec-author task.

## Expected proof repairs

- `system_actors_have_limited_scope`: the DeleteUser branch in
  `proof/admission-scope.bend` currently closes Sync rejection by reflexivity.
  It must now derive rejection from missing SyncedUser instead.
- `active_admin_always_exists`: `proof/admin-step.bend`'s `rem_del` helper
  currently treats accepted Sync deletion as impossible. Its Sync branch
  must extract the shared removal guard, as the disable helper already does.
  Other proofs depending on the admin invariant must be rechecked.
- `revision_progress` has six more closed predicates. Its existing
  reflexivity proof is expected to normalize successfully once imported
  proof dependencies check; its obligation has nevertheless grown.
- The four new laws have no paired proofs yet. Existing deletion cleanup
  statements are unchanged; their proof must be rechecked on the expanded
  reachable histories. This source-based list is not a claim that a full
  proof run found only these failures.

No file in PROOF.bend or proof/ was edited.

## Questions

None. Rule 91 decides synced provenance, the shared last-admin guard,
equivalent deletion effects and finality. Enable/disable keep their existing
rules. No new policy choice was inferred.
