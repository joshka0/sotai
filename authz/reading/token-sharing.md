# Bounded token sharing

Rules 132 to 136 amend rule 33. ADR 0036 records the approved policy.
The definitions in `kernel/commands.bend` and `kernel/audits.bend` are
frozen at `spec-frozen-9`. Cross-family proofs cover all 101 laws at
`kernel-proven-7`, including the seven laws in `laws/token-sharing.bend`.
The native differential gate passes on both builds with the independent
Bend 2.0.39 harness port. Each run checks 10,843 cases with zero mismatches.

`token_grant` checks the token's existing Share authority and the owner's
identical `grant_decision`. Grant then permits User and Group recipients
only. Revoke permits Agent cleanup under rule 81 too. Owner refusals keep
their reasons. A permitted owner Grant to an Agent becomes Invalid.
The outer active-owner and target-masking checks stay in place.

The Share condition includes own grants outside a ceiling. The owner's
manager right is still required. A viewer ceiling without its own editor
grant cannot share. Direct human editors cannot grant or revoke.
Tokens stay capped at editor and cannot restrict, publish or administer.

An accepted token change appends the original Token event. The space
audit selects it once, using the event prefix to find the space. It does
not substitute a Person actor. Unrelated spaces get no entry, and audit
readers keep the existing gate.

| Law | Claim |
| --- | --- |
| `token_grant_exactly_bounded` | Grant succeeds exactly when the token is active, Share passes, the recipient is User or Group, and the owner could make the identical grant. This includes positive progress and rejects a deny-all implementation. |
| `token_revoke_exactly_bounded` | Revoke succeeds exactly when the token is active, Share passes, and the owner could make the identical revoke, including foreign-Agent cleanup. |
| `token_never_grants_agent_or_anonymous` | No token grants to itself, any other Agent, or Anonymous. |
| `token_grant_retains_actor` | A permitted grant appends exactly the supplied Grant as a Token event at the supplied time. |
| `token_revoke_retains_actor` | A permitted revoke appends exactly the supplied Revoke as a Token event at the supplied time. |
| `token_grant_enters_space_audit` | A grant in the target space adds exactly one original Token AuditEntry. |
| `token_revoke_enters_space_audit` | A revoke in the target space adds exactly one original Token AuditEntry. |

The intent predicates call the existing Person command, not the new token
decision helper. The exact space-audit law retains an independent expected
event predicate. Native-only obligations include credential admission,
write scope, exact account lookup, per-entry error normalization, token
name retention, and the sharing-only `.agent` write guard.
