# Authorization spec revision 14

Base: tag `spec-frozen-3` (proven as `kernel-proven-2`, 88 laws), on
`feat/scim-provisioning`. This revision models rules 95 to 97 of
[INTENT.md](INTENT.md), section "2026-10-29: Entra sync provisions and
converts users", and rules 102 to 104, which answer its questions. Rules 98
to 101 are native and not modelled. The spec
author did not edit INTENT.md. Review and proof are pending.

There were **88 unique open laws and 84 closed cases**. There are now
**91 unique open laws and 90 closed cases**: 89 reachable-state laws and
the same two closed-input progress claims. No law is removed, renamed or
weakened. Two laws change through their helpers.

Reading: [Sync provisioning and conversion](reading/sync-identity.md).

## Changed definitions

| File | Change |
|---|---|
| `kernel/types.bend` | `Command` gets `ProvisionUser{user: Nat, active: Bool}` and `ConvertUser{user: Nat}`, after `RevokeAgent`. |
| `kernel/lifecycle.bend` | `sync` decides both. `ProvisionUser`: `Invalid` unless the id is positive and neither `KnownUser` nor `UserDeleted`. `ConvertUser`: `Invalid` unless `KnownUser` and not `SyncedUser`; then `Forbidden` for a user with the `Admin` fact. |
| `kernel/users.bend` | New `provision`: adds `KnownUser`, `Active` and `SyncedUser`; when `active` is false, also `SyncDisabled`. |
| `kernel/replay.bend` | `evolve` replays `ProvisionUser` with `provision`, and `ConvertUser` by adding `SyncedUser` only. |

Person, Token and SignIn reach the existing `Forbidden` fallbacks for both
commands. No other kernel file changed. The native evaluator must add both
constructors (contract encoding: `{"$": "ProvisionUser", "user": n,
"active": b}` and `{"$": "ConvertUser", "user": n}`).

## New laws

All three are in [`laws/sync-identity.bend`](laws/sync-identity.bend) and
require a reachable state.

| Law | Kind | Statement |
|---|---|---|
| `sync_provisioning_adds_a_new_synced_user` | Progress, effect, frame | For an unused id, Sync `ProvisionUser` succeeds. The user is `KnownUser` and `SyncedUser`, and has `SyncDisabled` exactly when `active` is false (review 14 B1); it is active and in `everyone` exactly when `active` is true. Every fact other than the four user markers is unchanged. |
| `sync_conversion_keeps_the_account` | Progress, effect, frame | For a known user that is neither `SyncedUser` nor `Admin`, Sync `ConvertUser` succeeds and sets `SyncedUser`. Every other fact is unchanged. |
| `sync_identity_commands_refuse_invalid_requests` | Refusal | Sync provisioning fails for a zero, known or deleted id. Sync conversion fails for an unknown, deleted, synced or admin user. No other actor runs either command. |

The premises use new independent helpers `unused_user` and `convertible`.
They read facts only and do not call the kernel decision.

Synced-group progress and sync lifecycle progress for the new users need no
new law. `sync_membership_succeeds`, `sync_user_deletion_succeeds` and
`user_enable_respects_disable_source` already hold for every `SyncedUser`.

## Changed laws (rules 90 and 92)

| Law | Change |
|---|---|
| `synced_provenance_is_fixed` | `provenance_target` also exempts `ProvisionUser` and `ConvertUser` of that exact user. Rule 92 now counts provisioning and conversion as signing in through Entra. |
| `system_actors_have_limited_scope` | `sync_allowed` adds both commands. `sync_target` takes every provisioning target, and a conversion target only when it is not `SyncedUser`. |
| `revision_progress` | Conjoins the six new cases. |

Rule 90 needs no law text change. Its checks already require `SyncedUser`,
which provisioned and converted users now have.

## New closed cases

[`laws/sync-identity-cases.bend`](laws/sync-identity-cases.bend), conjoined
into `revision-cases.bend` and so into `check-closed.bend` and
`revision_progress`: `provision_active_user_case`,
`provision_inactive_user_case`, `provision_refusal_case`,
`conversion_keeps_account_case`, `conversion_keeps_status_case`,
`conversion_refusal_case`. The [reading](reading/sync-identity.md#closed-cases)
describes each one.

## Rule-to-law map

| Rule | Enforced by |
|---|---|
| 90 (changed by 95) | `system_actors_have_limited_scope`, `sync_membership_succeeds`; provisioned and converted users have `SyncedUser`; `provision_active_user_case`, `conversion_keeps_account_case`. |
| 92 (changed by 96) | `synced_provenance_is_fixed`, `first_sign_in_applies_only_authorized_invitation_grants`, `sync_provisioning_adds_a_new_synced_user`, `sync_conversion_keeps_the_account`. |
| 95 | `sync_provisioning_adds_a_new_synced_user`, `provision_active_user_case`, `provision_inactive_user_case`. |
| 96 | `sync_conversion_keeps_the_account`, `sync_identity_commands_refuse_invalid_requests`, `sync_user_deletion_succeeds`, `conversion_keeps_account_case`, `conversion_keeps_status_case`, `conversion_refusal_case`. |
| 97 | `sync_identity_commands_refuse_invalid_requests`, `provision_refusal_case`, `conversion_refusal_case`. |
| 98 | Native, not modelled. |
| 99 | Native, not modelled. |
| 100 | Native, not modelled. |
| 101 | Native, not modelled. |

## Verification

Bend 2.0.36 ran on the Mac (arm64) with `BEND_NO_TELEMETRY=1`, one process
at a time, after `local-procs load` reported free cores. `bend guide` ran
before the Bend edit. No native binary, parallel runner or subagent was used.

| Check | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | Exit 0; `ALL PROOFS CHECK`. |
| `bend authz/LAWS.bend --check-only` | Exit 1; exactly `91 TODOs found`, no parse or type errors. |
| `bend authz/laws/sync-identity-cases.bend` | `True{}` for all six cases. |
| `bend authz/check-closed.bend` | Exit 0; `True{}` for all 90 predicates (about 17 s). |
| Mutants, scratch copy of `kernel/` and `laws/` | Each one makes `sync-identity-cases.bend` print `False{}`: conversion of an admin permitted; deleted id reused by provisioning; inactive provisioning without `SyncDisabled` (`Active` removed instead); conversion that also revokes a grant; conversion that adds no `SyncedUser`. |
| Law inventory | 91 unique `law` names; 89 with a reachable-state premise. |

The mutants ran only in the session scratch directory; the checkout's
kernel was never modified for them. These are concrete model checks, not
proofs of the universal laws.

## Proof follow-up

The three new laws need proofs. The changed `provenance_target` and
`sync_allowed`/`sync_target` helpers break the existing proofs of
`synced_provenance_is_fixed` and `system_actors_have_limited_scope`, and
the new `Command` constructors add cases to every proof that matches on a
command. `revision_progress` must normalize again. No proof file was
edited and no proof gate ran.

## Questions

None. The author asked three questions; rules 102 to 104 (`5bbbcbc`) answer
them, and the kernel already matched each answer:

1. Inactive provisioning: disabled by the sync; only the sync enables the
   user (rule 102).
2. Disabled admin: the sync refuses to convert any user with the admin
   role, also while disabled (rule 103).
3. Conversion by hand: no person command. An instance admin removes the
   admin role, the sync converts, and the role may be granted again; the
   account stays a synced user (rule 104).

## Review 14 fixes

[Review 14](REVIEW-14.md) (`a84e705`) asked for one blocker and one nit.

- **B1.** `sync_provisioning_adds_a_new_synced_user` now also requires
  that the user's canonical `SyncDisabled` marker is present exactly when
  `active` is false. The reviewer's countermodel (inactive id 10 gets only
  `KnownUser` and `SyncedUser`) ran in a scratch copy: the old law body is
  `True{}` for it and all closed cases pass, but the strengthened body is
  `False{}`. The current kernel makes the new body `True{}`. No law was
  added; the count stays 91.
- **B1 case.** `conversion_refusal_case` also checks rule 104: after
  `RemoveAdmin`, `ConvertUser` and `AddAdmin`, user 2 is an active admin
  and stays synced. The case count stays 90.
- **N1.** The rule map runs through rule 104. The readings mark the three
  questions as answered and describe the remove-role, convert,
  restore-role sequence. The admin exclusion applies at conversion time
  only.

After the fixes, `bend authz/LAWS.bend --check-only` reports exactly
`91 TODOs found` with no parse or type errors, and
`bend authz/check-closed.bend` exits 0 with `True{}`.
