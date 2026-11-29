# Authorization spec revision 12

Base: `4ffa7c4` on `feat/authz-sync-delete`. This revision addresses the
three nits in [review 11](REVIEW-11.md) and maps the operator's answers in
INTENT.md rules 92-94. There are **87 unique open laws and 83 closed cases**
before and after: 85 reachable-state laws and two closed-input claims.
No law is added or renamed. No Questions remain. Review and proof of this
revision are pending.

## Changes

- N1: strengthen `deleted_user_has_no_authority_records` for every accepted
  user deletion, regardless of actor. A surviving fact must be non-stale
  and either previously present or an allowed deletion marker. Every
  previously present non-stale fact must survive. This preserves unrelated
  users' grants and all other unaffected facts while excluding unrelated
  additions. The independent `deletion_added_fact` predicate allows only
  `Fact{UserDeleted, u, 0, 0}` and `Fact{AgentRevoked, a, 0, 0}` where user
  u owned agent a before deletion. It calls no deletion implementation.
  The law retains its reachability and accepted-command premises, but
  removes the surviving-fact premise so preservation also constrains facts
  missing from the result. The cleanup guarantee remains a conjunct under
  the surviving-fact implication; no original obligation is weakened.
- N2: state in the deletion reading and reading index that the native sync
  sends DeleteUser only for an Entra delete. Rule 94 maps deactivation
  (`active: false`) to DisableUser, with neither a delay nor a prior disable
  required before deletion. These are native event-mapping obligations,
  not new kernel conditions.
- N3: restore the exact index sentence that topic modules are imported,
  state laws require reachability, and closed histories check their own
  reachability.
- Map rule 92 to existing first-sign-in provenance and native identity
  mapping: linking Entra later leaves a local account local. Map rule 93 to
  the native removal audit (actor, time, target id; no personal data), with
  no new model user-deletion audit entry. Map rule 94 to native Entra call
  handling. Update the affected readings, hand-off and changelog.

Kernel definitions, INTENT.md, closed cases, PROOF.bend and proof/ are
unchanged from the base. No TypeScript, proof, or subagent work ran.
The unchanged kernel already follows rule 92 and permits immediate deletion
of eligible synced users; rules 93 and 94 remain outside its input model.

## Verification

Bend 2.0.36 ran on the Linux dev box with `BEND_NO_TELEMETRY=1`, one
process at a time. The interpreter has no jobs/threads flags. No native
binary, parallel runner or benchmark was built. `bend guide` ran before
the Bend edit.

| Check | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | Exit 0; ALL PROOFS CHECK. |
| `bend authz/LAWS.bend --check-only` | Exit 1; exactly 87 TODOs found and no parse/type errors. |
| `bend authz/laws/sync-user-cases.bend` | Exit 0; True for the six unchanged Sync deletion cases. |
| `bend authz/check-closed.bend` | Exit 0; True for all 83 unchanged closed cases. |
| Inventory and readings | 87 unique laws, 85 reachable-state premises, 83 cases; rules 1-94 map once each and every law has a reading. |
| Scope | Kernel, intent, closed cases and proof files are byte-identical to the base. |
| `git diff --check` | Exit 0. |

These checks execute the existing concrete cases and check the new statement's
syntax and types. They do not prove the strengthened universal frame claim
or verify native Entra handling, identity mapping or audit integration.

## Proof follow-up

`proof/delete-user.bend` proves the old signature of
`deleted_user_has_no_authority_records`, including its former `survives`
parameter. That proof must be updated for the implication form and extended
to establish the frame conjuncts. The earlier revision-11 proof work remains
as listed in [REVISION-11.md](REVISION-11.md). No full proof gate was run,
and no proof file was edited.

## Questions

None. Rules 92-94 resolve review 11 Q1-Q3. No additional policy choice was
inferred.
