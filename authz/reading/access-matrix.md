# Access matrix

[Reading index](../LAWS-READING.md)

Rules 105 to 119 let instance admins read all content and manage space roles
from one place. They replace rule 23, amend rules 27, 28, 56 and 65, and keep
rules 25, 33 and 35.

## Admin read (rules 105, 106, 112)

[`views.bend`](../kernel/views.bend) splits a request's rank in two:

- `granted_role` is the rank from grants, publication and share links. It is
  the whole rank of revision 14.
- `admin_read` holds for a `User` request whose user is an active admin
  (`Subjects.admin`), on a live resource.
- `role` is the higher of `granted_role` and viewer when `admin_read` holds.

An admin therefore reads every live resource, restricted and unmanaged
ones included, and gets no other right from admin status. Comment, create,
edit, move, delete, share, manage and audit need commenter or more, so they
still come from grants alone. A disabled admin is not an active admin and
reads nothing.

Agents compute their rank from their owner's `private_role` and
`user_role`, never from `role`. An agent of an admin therefore gets no admin
read (rule 106).

Everything that uses `role` follows: `check`, `lookup`, `recheck` and live
sessions. An admin's live read session keeps rank viewer. `visible` is now
`can(Read)` for every request: rule 65's separate space metadata path for
admins is part of the admin read. An admin's command on a live folder or page
is no longer masked as `NotFoundReason`; a refused one answers `Forbidden`
or `Invalid`. Rule 59 already lets admins list grants, so `list_grants` now
answers an admin for every live resource.

`read_answer` has a new constructor `FoundByAdminRead{}`. It answers
`Found` when `granted_role` gives viewer, else `FoundByAdminRead` when
`admin_read` holds, else `NotFound`. The application calls `read_answer`
when a user opens a resource or starts a live session on it (rule 114). For
each `FoundByAdminRead` it writes the rule 107 audit entry (actor, time,
resource); the model has no read event (rule 112). Lists, search results,
backlinks, counts and live session refreshes use `lookup` and `recheck`,
and write no entry (rule 114). A read that publication or a share link
allows is `Found`, not marked (rule 115).

## Admin space grants (rules 108, 109, 113)

[`delegation.bend`](../kernel/delegation.bend) `recover` now holds only for
an active admin, a live space, and a user or group grantee. The rank
argument is gone. `grant_decision` uses it for revoke as well as grant. So:

- An admin grants and revokes any role to users and groups on every live
  space, `everyone` (`Group{0}`) included, with no role on it.
- An admin may revoke the last manager of a space (rule 113).
- On folders and pages, grant and revoke need manager, as for every user
  (rule 109). Before, an admin could grant on a readable folder or page
  (rules 56 and 65).
- Restrict, unrestrict, publish and unpublish are unchanged: they need
  manager.
- An admin grant to an agent still needs manager, as before.

[`admission.bend`](../kernel/admission.bend) `can_give` follows rule 109:
an admin inviter gives an invitation grant on a space; on a folder or page
the inviter must be its manager, else the grant is dropped and audited
(rule 83).

[`audits.bend`](../kernel/audits.bend) routes an admin `Revoke` to the
space audit exactly as an admin `Grant`: to the space that holds the
resource. The space's managers read it (rule 28).

## Batches (rules 110, 111)

A batch is the command `AdminBatch{changes}`. Each change is a
`SpaceChange`: `SpaceGrant{space, grantee, role}` or
`SpaceRevoke{space, grantee}`.

`batch_decision` in [`commands.bend`](../kernel/commands.bend):

1. `Forbidden` unless the actor is an active admin person.
2. `Invalid` for an empty batch.
3. Each change is decided against the state before the batch, in one pass.
   `change_decision` answers `Invalid` unless the target is a space and the
   grantee a user or group, and otherwise runs the same `grant_decision` as
   the single command. The result is masked as the single command is: a
   target the admin cannot see answers `NotFoundReason`.
4. With no refusal, the batch is accepted as one event. Otherwise it is
   rejected with `BatchRefused{refusals}`: one `Refusal{index, reason}` per
   refused change, in list order, with the index counting from 0.

Tokens, Sync and SignIn reach the `Forbidden` fallbacks (rule 111).

[`replay.bend`](../kernel/replay.bend) `change_grants` applies the changes
in list order with `write_grant`, as single grants and revokes do. A later
change to the same key wins. [`audits.bend`](../kernel/audits.bend)
`change_entries` writes one entry per change, as `AuditEntry{actor, Grant}`
or `AuditEntry{actor, Revoke}`, routed as the single command, newest first.

No decision of a space change reads grants, so deciding every change on the
state before the batch gives the same answers as deciding each change after
the earlier ones.

## Laws

New laws are in [access-matrix.bend](../laws/access-matrix.bend). Each one
requires a reachable state. Its helpers call no kernel batch decision,
routing or fold.

| Law | Meaning |
|---|---|
| `admin_only_reads_are_marked` | For every request and resource, `read_answer` is `NotFound` exactly when `check` refuses read, and `FoundByAdminRead` exactly when the request is an active admin user whose rank without rule 105 (`user_rank`) is zero. |
| `admin_batch_matches_single_changes` | For an active admin person, a nonempty batch is accepted exactly when each change is accepted alone. Otherwise its refusal lists every refused change by index, in order, with the reason the single command gets. A change outside rule 108 gets `Invalid`, or `NotFoundReason` when its target is unreadable. An empty batch is `Invalid`. |
| `admin_batch_applies_changes_in_order` | For every actor and change list, the batch event gives the same fact snapshot and the same space audit, for every reader and space, as its changes appended one by one as single `Grant` and `Revoke` events. |

Changed laws:

| Law | Change |
|---|---|
| `admin_adds_only_read` (was `admin_is_not_content_access`) | Every user's `recheck` is the higher of `user_rank` and viewer when the user is an active admin and the resource is live. An admin still finds every live space in the directory. |
| `agent_never_above_user` | The bound is the owner's `user_rank`, which excludes the owner's admin read. |
| `admin_space_role_change_succeeds` (was `admin_recovery_succeeds`) | Premises: a live space instead of a visible space, folder or page. The admin's `Grant` and `Revoke` both succeed. After the grant, the grantee's role on the space is exactly `rank`; after the revoke, it is zero. Every fact other than that grant key (and, for a user, its restrict origin on the space) is present after each command exactly when it was before (review 15 B1). |
| `grant_needs_manager_or_recovery` | The admin exception needs a space; the visibility premise is gone. |
| `revoke_needs_manager` | New premise: not an admin revoke of a user or group on a space. |
| `space_audit_contents_are_exact` | Through `intent-audits.bend`: admin `Revoke` entries and batch entries. |
| `local_group_authority` | Through `actor-scope.bend`: `AdminBatch` is admin-only. |
| `first_sign_in_applies_only_authorized_invitation_grants` | Through `intent-admission.bend`: an admin inviter gives grants on spaces only. |
| `membership_revocation_is_current` | After the last effective membership is removed, read holds exactly for an active admin on a live resource, instead of never (prover finding on `spec-frozen-5`). |
| `revision_progress` | Conjoins the six new closed cases. |

`agent_cannot_administer` and `system_actors_have_limited_scope` cover rule
111 unchanged: their allowlists do not contain `AdminBatch`.

## Closed cases

[access-matrix-cases.bend](../laws/access-matrix-cases.bend). Fixture:
`unmanaged` is `private_without_admin` of round 5. Space 1 has no manager,
user 3 is its editor, folder 2 holds page 3, and admin 1 has no grant.

| Case | Checks |
|---|---|
| `admin_read_case` | Admin 1 reads page 3 and space 1, marked; rank 1; no comment, edit, share or audit. User 3's read is `Found`, user 4's `NotFound`. The page is in admin 1's lookup. An agent of admin 1 cannot read it. In `restricted`, admin 1's read is `Found` (space manager grant). A second admin, user 4, reads restricted page 3, marked. A disabled admin reads nothing. |
| `admin_space_change_case` | Admin 1 grants `everyone` viewer, revokes user 3, and grants user 4 manager on space 1. Users read accordingly. User 4 reads both audit entries. Admin 1 can revoke the last manager. Folder grant and revoke, restrict, publish and an agent grant are `Forbidden` for admin 1. |
| `admin_batch_case` | The same three changes as one batch give the same grants and audit length. A batch with a valid change, a folder target, rank 9, a missing space and an agent grantee is refused as `[1 Invalid, 2 Invalid, 3 NotFound, 4 Invalid]`. An empty batch is `Invalid`. A non-admin person, a manager, a token of admin 1, another token, Sync and SignIn get `Forbidden`. |
| `admin_invitation_case` | An invitation by admin 1 gives space 1 viewer and drops editor on folder 2. |
| `membership_removal_admin_case` | Sync removes users 4 and 1 from group 50, which holds viewer on space 1. User 4 loses read; admin 1, with no grant left, still reads, marked. |
| `admin_group_role_case` | Admin 1 creates space 4 and revokes its own grant there. It grants `everyone` viewer: user 2 reads space 4 and cannot comment. It revokes that grant: user 2 cannot read. The grants on space 1 stay. |

## Answered questions

Rules 114 to 119 answer the six revision 15 questions; the kernel already
matched each answer.

| Rule | Answer | Where |
|---|---|---|
| 114 | Only opening a resource or starting a live session is a rule 107 read. | `read_answer`; `lookup` and `recheck` write nothing. |
| 115 | Public and link reads write no entry. | `read_answer` answers `Found`. |
| 116 | Every admin revoke in a space is audited, at any level. | `space_entry` routes `Revoke` as `Grant`. |
| 117 | An empty batch is invalid and records nothing. | `batch_decision`, `admin_batch_matches_single_changes`. |
| 118 | Changes are decided on the pre-batch state and apply in list order; each gets an entry. | `refusals`, `change_grants`, `change_entries`, `admin_batch_applies_changes_in_order`. |
| 119 | Rule 109 applies to invitation grants. | `can_give`, `admin_invitation_case`. |
