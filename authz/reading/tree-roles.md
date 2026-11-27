# Tree, roles, and restriction

[Reading index](../LAWS-READING.md)

Sources: [tree](../kernel/tree.bend), [roles](../kernel/roles.bend),
[mutations](../kernel/mutations.bend), [role laws](../laws/roles-grants.bend),
[tree laws](../laws/tree-restrictions.bend), and
[transition laws](../laws/transition-effects.bend).

A space is under the instance. A folder can be under a space or folder.
A page can also be under a page. A new child needs an existing live parent.
A move rejects a destination inside the item's subtree, so it cannot form
a cycle. It needs editor on the item and destination. Rule 66 also requires manager
on the item when any subject gains read on the moved subtree. Rule 78 compares users and anonymous subjects, with every recorded link.
Agent-only gains do not count. `apply` supplies its server `now`; the move
command has no clock field. Widening denial uses ordinary Forbidden and
returns no reader ids or grant details.

An effective user role is the greatest applicable direct or group grant
on the item or above it. A restriction stops grants above it. A space
manager still manages every live item in that space. The restricting
manager gets a direct manager grant on the restricted item.

Unrestrict restores the restrictor's prior direct role, or removes the
new grant when no role existed. An earlier direct manager grant stays.
Any later explicit grant, including the same manager value, clears the
restoration record. Revoke also clears it. Unrestrict then leaves that
later result alone. The restoration law compares the accepted history to
its original direct role; it does not use the kernel's origin marker.
Repeated Restrict on an already restricted item and Unrestrict on an open
item succeed after authority checks. They preserve the tuple projection.
A repeat by another manager does not add a grant or replace its origin.

Deleting a folder or page needs editor on every live item in its subtree.
An unreadable descendant causes `NotFoundReason`. Deletion removes all
subtree grants, restrictions, publications, and links. Structural records
and tombstones remain for identity history. Space managers and instance admins can delete a space under rule 71.
Every space deletion enters its audit. After deletion, only active instance
admins can read that space audit under rule 72. Rule 105 gives admins read
on every live resource, but deleting a folder/page still needs editor on it
and below it.

A move keeps explicit grants, restrictions, publications, and links. Their
resource ids stay fixed. Inherited rights follow the new parent. Deleted
scope roots cease to cover resources. IDs are never reused.

| Definitions | Meaning |
|---|---|
| `node_kind`, `parent`, `alive_path`, `alive` | Read structural type, parent, and live ancestry. |
| `ancestor`, `beneath`, `space_of`, `parent_valid` | Locate ancestors and validate parent kinds. |
| `direct`, `inherited`, `private_role` | Combine user/group grants, restriction barriers, and the space-manager exception. |
| `clear_origin`, `write_grant`, `manager_grant` | Replace one grant key and record the earlier role when restriction raises it. |
| `previous_role`, `restore_origin`, `unrestrict` | Remove the barrier and restore the prior role unless an explicit grant intervened. |
| `resource_policy`, `link_relation`, `keep_after_delete`, `prune_subtree`, `tombstones`, `delete_subtree` | Remove subtree authorization data and retain deleted identities. |
| `gains_nodes`, `gains_links`, `gains_subject`, `gains_subjects`, `widens` in exposure | Compare current reads before/after the candidate move at command time. |
| `move` in mutations | Change the parent field without changing explicit policy. |
| `all_below`, `delete`, `move` in authority | Check all descendant rights, both move endpoints, and cycle safety. |

| Law | Plain reading |
|---|---|
| `tree_parent_existing` | A missing/dead parent cannot receive a new folder or page. |
| `grant_inherits` | An active user's uncut grant reaches each live descendant. |
| `ordered_roles` | A greater effective role cannot lose an action available to a lesser role. |
| `viewer_permissions` | Viewer reads and cannot comment. |
| `commenter_permissions` | Commenter reads/comments and cannot edit. |
| `editor_permissions` | Editor can read, comment, create, edit, move, delete, and share on folder/page; it cannot manage. |
| `manager_permissions` | Manager can edit/manage and share on folder/page. |
| `lower_grant_progress` | An accepted direct editor grant makes that resource editable. |
| `restriction_cuts_above` | Without the space-manager exception, above-barrier grants contribute no rights below it. |
| `space_manager_crosses_restriction` | A space manager manages every live descendant through barriers. |
| `restrictor_keeps_manager` | Accepted restriction keeps its actor as manager on the item. |
| `grant_keys_are_unique` | No reachable resource/subject key has two role tuples. Revoked agents have no grant tuples. |
| `unrestrict_restores_prior_grant` | Restrict/unrestrict restores the prior role; an intervening accepted grant, including the same role, remains. |
| `deleted_subtree_is_unreadable` | No requester can read a deleted item or descendant. |
| `moves_do_not_widen_without_manager` | If a user/anonymous reader gains read after an accepted move, its actor managed the moved root. A valid visible editor move that fails returns exactly Forbidden, without naming readers. Neither constraint uses the exposure helper. |
| `move_preserves_explicit_policy` | A move preserves every explicit policy tuple in its subtree. |
| `creation_never_reuses_an_id` | An accepted allocation reserves an id absent from the earlier ledger. |

`check(Delete)` and `check(MoveContent)` state role eligibility on one item.
The corresponding commands also check descendants or destination. Their
extra conditions are part of rules 51, 52, 66, 71, and 78.

## Move and delete progress

[move-progress.bend](../laws/move-progress.bend) states sufficient conditions
without calling the kernel's move/delete authority or widening helper.
`safe_move` requires the same space and policy-free parent chains below it.
The old and new chains contain no user/group grant, restriction, publication,
or link target. Policy on the space and moved subtree remains unchanged.
Rule 78 excludes agent-only read changes, so agent scopes do not invalidate
this sufficient condition. The destination must have a valid parent kind
and lie outside the moved subtree.

`editable_subtree` scans structural facts directly and requires Delete on
every live descendant. A space deletion requires an active person admin or
space manager. These are independent intent-side predicates, not calls to
`authority.delete`, `all_below`, or `Exposure.widens`.

| Law | Plain reading |
|---|---|
| `editor_safe_move_succeeds` | An active person/token with item Edit and destination Create gets Accepted when the independent safe-move condition holds. |
| `authorized_deletion_succeeds` | An active person/token can delete an editable folder/page subtree. Active person admins and space managers can delete a space. |

`moves_do_not_widen_without_manager` now quantifies gained users/anonymous,
not agents. All transition laws quantify the server decision time.
