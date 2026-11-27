# Sync provisioning and conversion

[Reading index](../LAWS-READING.md)

Rules 95 to 97 let the authenticated Entra Sync actor make synced users in
two ways. Rules 102 to 104 settle the details. Rules 98 to 101 are native
and not modelled.

## Commands

| Command | Decision ([lifecycle](../kernel/lifecycle.bend)) | Replay ([replay](../kernel/replay.bend), [users](../kernel/users.bend)) |
|---|---|---|
| `ProvisionUser{user, active}` | Sync only. `Invalid` unless the id is positive, not known and not deleted. | Adds `KnownUser`, `Active` and `SyncedUser`. When `active` is false, also adds `SyncDisabled`. |
| `ConvertUser{user}` | Sync only. `Invalid` unless the user is known and not `SyncedUser`; then `Forbidden` if the user has the `Admin` fact. | Adds `SyncedUser`. Nothing else changes. |

Every other actor gets `Forbidden` for both commands. Both commands append
one event, as every command does.

Entra `active: false` provisions a user that is disabled by the sync (rules
94 and 102). The user is then inactive and not in `everyone`. Only a Sync
`EnableUser` activates the user; an admin `EnableUser` is refused, as for
every sync-disabled user (rule 70).

A converted user keeps its status facts. An inactive local account stays
inactive. A locally disabled account stays locally disabled, and Sync
`EnableUser` does not clear a local disable.

An instance admin is a user with the `Admin` fact, also while disabled
(rule 103). The model has no conversion command for a person (rule 104).
To convert an instance admin, an instance admin runs `RemoveAdmin`, then
the sync runs `ConvertUser`. An instance admin may then run `AddAdmin`
again; the account stays a synced user. The admin exclusion applies only
at conversion time.

## Rules 90 and 92 after revision 14

Rule 92 now counts three ways to become a synced user: first sign-in through
Entra, provisioning, and conversion. All three set the same `SyncedUser`
fact. The kernel already uses that fact for every rule-90 and rule-91 check:

- Sync `AddMember` and `SetMembers` take a user only when it is `SyncedUser`.
  The existing `sync_membership_succeeds` law therefore covers provisioned
  and converted users.
- Sync `EnableUser`, `DisableUser` and `DeleteUser` take only a `SyncedUser`.
  The existing deletion laws therefore cover them.
- `synced_provenance_is_fixed` now exempts `ProvisionUser` and `ConvertUser`
  of that exact user, beside `FirstSignIn` and `DeleteUser`. Every other
  command still keeps every user's `SyncedUser` fact.
- `system_actors_have_limited_scope` now has both commands in the Sync
  family. Its `sync_target` takes any provisioning target, and a
  conversion target only when it is not `SyncedUser`.

A synced group still never contains a local account: an account that is
neither signed in through Entra, provisioned nor converted has no
`SyncedUser` fact.

## Laws

The [laws](../laws/sync-identity.bend) all require a reachable state. Their
premises use independent predicates (`unused_user`, `convertible`) that
read facts only and never call the kernel decision.

| Law | Plain reading |
|---|---|
| `sync_provisioning_adds_a_new_synced_user` | For every positive id that is not known and not deleted, Sync `ProvisionUser` succeeds. After it, the user is known and synced. The user has the `SyncDisabled` marker exactly when the command says inactive (rule 102). The user is active, and in `everyone`, exactly when the command says active. Every fact except the four markers `KnownUser`, `Active`, `SyncedUser` and `SyncDisabled` of that user stays present or absent as before. |
| `sync_conversion_keeps_the_account` | For every known user without `SyncedUser` and without `Admin`, Sync `ConvertUser` succeeds and the user is synced. Every fact except that user's `SyncedUser` marker stays present or absent as before: grants, memberships, appointments, agents, admin and disable facts and `Active`. |
| `sync_identity_commands_refuse_invalid_requests` | Sync `ProvisionUser` fails for a zero, known or deleted id. Sync `ConvertUser` fails for an unknown, deleted, already synced or admin user. No actor except Sync can run either command. |

A kernel that refuses every provisioning or conversion fails the first two
laws. A kernel that converts an admin, converts twice or reuses an id fails
the third. A kernel that provisions an inactive user without the sync
disable fails the first, so a later admin `EnableUser` cannot activate
that user. A conversion that drops a grant or changes `Active` fails the
frame of the second.

## Helpers

| Helper | Reading |
|---|---|
| `unused_user` | The id is positive and neither `KnownUser` nor `UserDeleted`. |
| `convertible` | The user is `KnownUser` and neither `SyncedUser` nor `Admin`. |
| `user_marker`, `provisioning_fact` | The fact is one of the four zero-field markers that provisioning may add for that user. |
| `conversion_fact` | The fact is that user's zero-field `SyncedUser` marker. |
| `is_sync` | The actor is Sync. |

## Closed cases

[sync-identity-cases.bend](../laws/sync-identity-cases.bend) defines these
predicates. Each checks one concrete reachable history.

| Case | Required behavior |
|---|---|
| `provision_active_user_case` | Sync provisions active user 8. User 8 is active, in `everyone`, synced and not admin. Sync adds it to synced group 50. It reads page 3 only after a viewer grant, and cannot edit. Sync can delete it. A second provisioning of 8 is `Invalid`. |
| `provision_inactive_user_case` | Sync provisions inactive user 9. User 9 is known and synced but inactive and not in `everyone`. Admin `EnableUser` fails; Sync `EnableUser` activates it. |
| `provision_refusal_case` | Provisioning of known synced 4, known local 3, known inactive 5, admin 1, zero, and deleted 4 (both `active` values) is `Invalid`. A fresh id succeeds after the deletion. Person, Token and SignIn get `Forbidden`. |
| `conversion_keeps_account_case` | Local editor 3, member of local group 40 and owner of agent 3, is converted. User 3 is synced and active, keeps the editor grant, edit access, the local membership and the agent's edit access. Sync then adds 3 to synced group 50, and can disable and delete 3; before conversion both were refused. A second conversion is `Invalid`. |
| `conversion_keeps_status_case` | Inactive user 5 is converted and stays inactive. Locally disabled user 3 is converted and stays inactive, also after Sync `EnableUser`; the local disable stays. |
| `conversion_refusal_case` | Conversion of admin 1, active admin 2 and disabled admin 2 is `Forbidden`. After `RemoveAdmin`, user 2 converts; a later `AddAdmin` makes 2 an active admin that stays synced. Synced 4, unknown 99 and deleted 3 are `Invalid`. Person, Token and SignIn get `Forbidden`. |

`local_account` builds user 3's history. `forbidden` and `invalid` check
the exact rejection reason.

## Native rules 98 to 101

| Rule | Native, not modelled |
|---|---|
| 98 | The Entra object id is the join key. A Microsoft sign-in with a known object id opens that account; the adapter sends no `FirstSignIn`. |
| 99 | The adapter matches a conversion only on the Entra work email, case-insensitive. Without a match it sends `ProvisionUser`. It never matches on `userName`. |
| 100 | The adapter deletes the password, ends browser sessions and closes live connections in the same step as `ConvertUser`. Tokens and OAuth apps keep working until a Sync disable or delete. |
| 101 | The application audit log records one entry per conversion: actor, time, user id and object id, no personal data. The model adds no audit entry. |

## Questions

None. Rules 102 to 104 answer the three revision 14 questions.
