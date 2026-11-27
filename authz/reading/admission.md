# First sign-in and invitations

[Reading index](../LAWS-READING.md)

Sources: [admission](../kernel/admission.bend),
[admission audits](../kernel/admission-audit.bend),
[independent intent](../laws/intent-admission.bend),
[actor scope](../laws/actor-scope.bend), and
[admission laws](../laws/admission.bend).

`SignIn` is an authenticated system actor. It can submit only
`FirstSignIn{user, synced, invitation}`. A person, token, or sync actor
cannot submit that command. The native adapter authenticates the user,
sets the Entra identity-source flag, and verifies an optional invitation.
The model does not accept an invitation from an untrusted caller.
Invitation creation, delivery, signature verification, and binding to the
signing-in identity remain native. The verified inviter is the admin who
created it. The model rechecks that inviter's current authority.

A valid first sign-in uses a positive identity that has not been known or
deleted. Existing users follow native sign-in; EnableUser controls their
status. DeleteUser retains a `UserDeleted` marker so that first sign-in
cannot restore a deleted identity or its old links. The native identity
mapping must preserve that distinction. Rule 92 fixes provenance at first
sign-in: later linking Entra does not turn a local account into a SyncedUser.
Rule 96 adds Sync provisioning and conversion ([reading](sync-identity.md)).
`synced_provenance_is_fixed` requires every accepted command to preserve
each user's SyncedUser flag, except FirstSignIn, DeleteUser, ProvisionUser
and ConvertUser targeting that exact user. Admission fixes the initial flag; deletion cleanup removes
it. Commands targeting other users preserve it too. Genesis can still
import a known inactive identity, as before.

`Invitation` stores its inviter and an ordered list of resource/role pairs.
A verified invitation names previously created content resources and roles
1 through 4. Unknown resource ids, invalid roles, and inviter zero are
malformed input. Deleted resource records retain their structural path, so
a formerly valid grant can still produce a drop in its space's audit.

The command creates a known active user. A true `synced` flag also adds
`SyncedUser`, so later sync enable/disable/delete commands apply. Membership in
`everyone` follows active status and needs no separate membership event.
The command adds no admin or creator permission. Its law quantifies every
fact. Outside the new user's KnownUser, Active, SyncedUser, and GrantUser
keys, presence in the result equals presence in the prefix. This also
excludes extra member edges, manager appointments, and other users' grants.

Before SetMembers, the native sync adapter filters unknown and deleted
identities. After a user completes FirstSignIn, the adapter sends the
affected synced groups again. FirstSignIn applies no Entra membership batch.
Native sign-in and group synchronization remain separate authenticated
events.

For each invitation entry, the model checks the original event prefix.
The inviter must be active and able to give the role now: manager at the
resource, or an admin with recovery authority. Admin recovery works on a
live space, or on a folder/page the admin can read. A deleted target fails.
A demoted inviter who remains a manager can still give the grant. A disabled
or deleted inviter cannot. Invitation grants cannot bootstrap the inviter's
authority during the same command.

The projection applies permitted grants in payload order. The last
permitted entry for one resource sets its role. A dropped later entry does
not undo an earlier permitted grant. One accepted `FirstSignIn` event stores
the complete input. Replay derives all effects without synthetic events.

Each applied entry produces a space audit entry attributed to the inviter:
`AuditEntry{Person{inviter}, Grant{resource, User{user}, role}}`.
Each dropped entry produces
`InvitationGrantDropped{inviter, user, resource, role}` in the target's
retained space. Both include the attempted role and recipient. Each list is
newest first; later invitation entries precede earlier ones. Space managers
read live histories; active instance admins read deleted-space histories.
Plain sign-in adds no space audit entry. The sign-in event remains in the
accepted log in every case.

| Definitions | Meaning |
|---|---|
| `entries_valid`, `invitation_valid`, `decision` | Validate the verified envelope and reject repeated/deleted identities or commands outside the sign-in family. |
| `can_give` | Recheck current inviter status, target, rank, and manager/admin authority. |
| `grants`, `redeem`, `admit` | Apply permitted entries and create the active identity from one event. |
| `entries`, `history` in admission-audit | Derive applied and dropped audit payloads for the target space. |
| `grant_allowed`, `valid_entries`, `valid_invite` in intent-admission | State intent authority and input shape without calling kernel admission helpers. |
| `last_role`, `expected_role` | Independently select each resource's final permitted invitation role. |
| `audit_entries`, `audit_history` | Independently reconstruct exact applied/drop contents and order. |
| `token_allowed`, `sync_allowed`, `sign_in_allowed`, `is_sign_in`, `person_admin_only`, `sync_target`, `nested_member_allowed`, `nested_members_allowed` | Define independent command-family, person-admin, and sync-target limits. |
| `provenance_target` | Identify only FirstSignIn, DeleteUser, ProvisionUser and ConvertUser naming the user whose provenance is inspected; no other command is exempt. |
| `admission_fact` | Identify the only relation keys FirstSignIn may change. |

| Law | Plain reading |
|---|---|
| `synced_provenance_is_fixed` | Every accepted command in a reachable state preserves every user's SyncedUser flag unless it is FirstSignIn, DeleteUser, ProvisionUser or ConvertUser of that exact user. This excludes both inventing Entra provenance for local accounts and clearing existing provenance through other commands. |
| `system_actors_have_limited_scope` | Sync and sign-in reject commands outside their families. Sync also rejects local user/group command targets, non-synced group creation, and non-synced nested groups in add/set. Inserted user members must have SyncedUser provenance under rule 90. Rule 91 adds DeleteUser to the sync family, only for SyncedUser targets. Rules 95 and 96 add ProvisionUser and ConvertUser; a conversion target must not be SyncedUser. Only SignIn can submit FirstSignIn. |
| `first_sign_in_applies_only_authorized_invitation_grants` | Every valid first sign-in succeeds, activates the user, derives Everyone membership and sync provenance, applies exactly the currently permitted roles, and cannot repeat. Existing/deleted identities and malformed inputs are rejected. Every fact outside the permitted new-user keys is preserved exactly. |

`space_audit_contents_are_exact` also covers every applied and dropped
invitation entry. It compares to the independent intent history, including
payload, order, empty genesis, and exclusion from unrelated spaces.
These laws are open claims. The six admission cases execute concrete
histories; they do not prove the universal claims or native authentication.
