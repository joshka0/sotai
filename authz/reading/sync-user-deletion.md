# Sync user deletion

[Reading index](../LAWS-READING.md)

Rule 91 lets the authenticated Entra Sync actor delete a `SyncedUser`.
The [kernel branch](../kernel/lifecycle.bend) first requires that provenance,
then uses `removal`, the same known-user and last-active-admin guard as an
admin's DeleteUser. Disabled synced users remain eligible. Local users and
missing/deleted identities are rejected. Sync enable and disable keep their
existing behavior. Under rule 94, the native sync sends DeleteUser only
when Entra sends a delete. Deactivation (`active: false`) sends DisableUser;
deletion requires neither a prior disable nor a delay.

Rule 92 fixes SyncedUser provenance at first sign-in. A local account that
later links Entra stays local. The native identity adapter supplies that
first-sign-in provenance. The `synced_provenance_is_fixed` law requires
every accepted command to preserve every user's SyncedUser flag except
FirstSignIn or DeleteUser targeting that exact user. Revision 14 adds
ProvisionUser and ConvertUser to these exceptions ([reading](sync-identity.md)). The admission law fixes
the flag on first sign-in and deletion cleanup removes it. Linking has no
model command; any future command would fall under this preservation law.

Both actors append their own DeleteUser event. Replay removes the same user
and owned-agent authority facts and leaves the same UserDeleted tombstone.
Existing `deleted_user_has_no_authority_records` applies to every accepted
deletion, including Sync: no direct grant, membership, appointment, creator
permission, or owned-agent authority survives. Its frame conjunct preserves
every fact outside those user/owned-agent authority records, and permits
only the canonical UserDeleted marker for the user and AgentRevoked markers
for agents owned by that user before deletion as additions. Both marker
forms have zero subject and value fields. Creator checks make the old
share links unusable. The logs retain the actual actor; projection equality
does not identify the two event histories or their audit attribution.
Rule 93 requires the native application audit to record every removal
(actor, time and target id, without personal data). The model needs no new
user-deletion audit entry; its existing admin membership log is unchanged.

The [deletion laws](../laws/lifecycle-invariants.bend) all require reachable states.
Their removable/last-admin premises use independent intent predicates,
without asking the kernel whether it would permit the command.

| Law | Plain reading |
|---|---|
| `sync_user_deletion_succeeds` | For every known synced user who is not the last active admin, Sync DeleteUser accepts and appends exactly that event, even when the target is disabled. |
| `sync_user_deletion_rejects_protected_targets` | Sync cannot delete any non-synced identity or the last active admin. |
| `sync_user_deletion_matches_admin` | Every accepted Sync deletion can also be performed by any active instance admin from the same prefix. Both yield exactly the same ordered authority facts, mark the user deleted, and remove KnownUser. |
| `deleted_user_has_no_authority_records` | For every accepted deletion by any actor, surviving facts contain no deleted-user or owned-agent authority. Every unaffected existing fact survives, and a newly present fact must be the user tombstone or a revocation marker for a previously owned agent. |
| `synced_provenance_is_fixed` | Every accepted command preserves each user's SyncedUser flag except that user's own FirstSignIn, DeleteUser, ProvisionUser or ConvertUser. See the [admission laws](../laws/admission.bend); a command concerning another user is not exempt. |
| `deleted_user_is_final` | In every reachable state with a user tombstone, that id is unknown and inactive. Person and Sync EnableUser fail; FirstSignIn fails for either provenance and every invitation. Every accepted later command retains the tombstone. This applies equally after admin and Sync deletion. |

The changed `system_actors_have_limited_scope` law now permits the Sync
DeleteUser family only for SyncedUser targets through independent
`sync_allowed` and `sync_target` allowlists. It still denies all other
out-of-family commands. The changed `revision_progress` law includes the
seven cases below. A kernel that rejects every deletion violates the new
acceptance law and the closed progress claim. A deletion that leaves no
tombstone violates the effects law; retained authority violates the
existing cleanup law. A replay that drops another user's grants or adds
unrelated authority violates its frame conjunct. `deletion_added_fact`
independently enumerates the two allowed canonical marker forms; it never
calls the deletion implementation.

## Closed cases

[sync-user-cases.bend](../laws/sync-user-cases.bend) defines these predicates.
Each checks a concrete reachable prefix/history; none is a universal proof.

| Case | Required behavior |
|---|---|
| `sync_deletes_removable_user_case` | Sync deletes an active Entra user and leaves an inactive tombstone. |
| `sync_deletes_disabled_user_case` | Sync deletes a locally disabled user and a user disabled by both sources. |
| `sync_rejects_local_user_deletion_case` | Sync rejects active and inactive local users and a missing id. Admin deletion of the active local user still succeeds. |
| `sync_preserves_last_active_admin_case` | The sole Entra admin returns LastAdmin. An additional disabled admin does not help. A second active admin makes deletion succeed. |
| `sync_deletion_effects_match_admin_case` | A synced admin with direct grants, two memberships, an appointment, creator permission, an agent/own grant, and a link loses all of them as authority. Sync/admin snapshots match; the user's, agent's and link's reads stop; another editor keeps access. |
| `synced_provenance_stays_fixed_case` | Admit local user 6 and Entra user 7, promote 6, then set synced-group members. User 6 stays local and Sync cannot delete them; user 7 stays synced until deletion. Deleting 7 preserves local 6 and existing Entra user 4. |
| `sync_deletion_is_final_case` | After deletion and a later new-user admission, both enable paths, both provenance variants of the old id's sign-in, and repeated Sync deletion fail. A fresh id can still sign in and the old tombstone remains. |

`before_deletion` builds the rich authority history. `last_admin_rejected`
checks the exact LastAdmin result. The other cases reuse existing genesis
and group builders. No proof or native evaluator change is part of this
revision. ADR 0012's personal-data erasure, database tombstone fields and
identity mapping remain native obligations outside this authorization model.

## Questions

None. Rules 92-94 answer review 11 Q1-Q3: first-sign-in provenance,
native removal auditing and the Entra deactivation/delete trigger.
