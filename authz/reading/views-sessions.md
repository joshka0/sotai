# Views and live sessions

[Reading index](../LAWS-READING.md)

Sources: [views](../kernel/views.bend), [grant view](../kernel/grants-view.bend),
[space directory](../kernel/space-directory.bend),
[sessions](../kernel/sessions.bend), [view laws](../laws/views-sessions.bend),
[view contracts](../laws/view-contracts.bend),
and [command privacy laws](../laws/privacy-commands.bend).

`check` replays current authorization and applies the action's role
threshold. Share requires folder/page; Audit requires a space manager.
`read_answer` returns Found exactly when Read succeeds.

Lookup returns a set encoded as a list, without duplicate ids. Every
returned id has the requested type, lies within the requested scope, and
passes the current action check. Every matching allowed id appears.
`within = None` is global. `Some{root}` first requires Read on that root;
otherwise the answer is `LookupNotFound`. A directly readable child can
appear globally or through its own readable scope even when its parent
is unreadable. Native search, links, backlinks, and counts must use these
filtered results. This spec does not implement those native consumers.

`space_directory` returns each visible live space id. Signed-in readers
also receive its active direct user/group manager assignments. Anonymous
readers receive no manager assignments under rule 68. Active person admins
see every live space;
other callers need Read. The native adapter can return names for these ids.
This metadata contains no folder/page ids or content. Under rule 105 an
active admin also reads every live resource; see the
[access matrix reading](access-matrix.md). Directory ids are unique; every visible
space must appear. Signed-in readers receive every eligible manager
assignment, with no invented assignments. Disabled/deleted users are
excluded from the manager list. Deleted spaces disappear from the directory.

A resource manager or active instance admin can list grant tuples, subject
to existence visibility. Nothing live is hidden from an active admin.
Grant listing does not grant content access. Unauthorized grant/revoke
attempts check authority before tuple details and return the same denial.
The `Attempt` privacy law requires equal hidden/missing outcomes for the
listed content command forms. It includes create/edit agent scope roots
and both move endpoints. Its actor is arbitrary, including admins.
Nothing live is hidden from an active admin, so the premise does not hold
for one. Create-space
has no existing target; create commands have no caller-chosen new id.

A live session has a request, resource, and rank. Rank zero means closed.
Ranks viewer/commenter remove live edit rights. `apply_live` refreshes all
sessions after an accepted change. It returns rejected transitions with
the original session list. `tick` refreshes without a command. The adapter
must invoke it at each link deadline, including when no command arrives.

Refresh preserves list length, order, subjects, links, and resource ids.
It replaces time with `now` and each rank with the exact fresh policy rank.
The laws compare against current `role`, independently of `K.recheck`. A separate law constrains
`recheck` itself to that policy.
It can preserve, increase, downgrade, or close a rank. Under rule 75, an
expired or revoked link contributes nothing; an independent role remains.
A session closes only when its current effective role is zero. `apply_live`
uses its `now` for both the command decision and session refresh.
Native work must schedule `tick` at every pending link expiry,
even with
no command traffic, and apply closure/downgrade to actual sockets. This
model has no deadline scheduler or `next_deadline` view. Rule 58 timing
therefore remains a native obligation, not evidence from these laws.

| Definitions | Meaning |
|---|---|
| `role`, `needed`, `can`, `check` | Compute current subject role, action threshold, and decision. |
| `type_code`, `candidates`, `within_scope`, `scope_readable`, `lookup_scan`, `lookup` | Enumerate structural candidates and apply scope, type, and check filters. |
| `listed`, `listed_result`, `read_answer` | Observe list inclusion and read results; `read_answer` marks a read that only rule 105 allows. |
| `grants`, `may_list`, `list_grants` | Expose explicit grant tuples under rules 59/65. |
| `visible` | Read permission; it includes an active admin's rule 105 read. |
| `managers`, `scan`, `space_directory`, `ids`, `manager_present` in space-directory | Return live visible spaces. Signed-in readers get active manager assignments; anonymous gets none. |
| `recheck`, `at_time`, `refresh`, `live_finish`, `apply_live`, `tick` | Refresh command-driven or time-driven live permissions. |

| Law | Plain reading |
|---|---|
| `hidden_and_missing_command_outcomes_agree` | Each enumerated Attempt gives equal hidden/missing outcomes, including agent scope roots. Admin-visible spaces are outside its premise. |
| `lookup_has_only_matching_unique_resources` | Lookup is sound and complete for scope/type/check, with unique ids. Directory ids and signed-in manager assignments are exact; anonymous manager lists are empty. |
| `unreadable_lookup_scope_is_not_found` | A scoped lookup on an unreadable container returns NotFound. |
| `live_sessions_refresh_exactly` | Every accepted command refreshes each session to its exact new rank, preserving identity and count. |
| `membership_revocation_is_current` | After removing the last effective group grant, with no publication left, the user reads a resource exactly when the user is an active admin and the resource is live (rule 105). |
| `clock_refresh_preserves_sessions` | A time-only refresh has the same exact preservation requirement. |
| `grant_listing_is_exact` | An authorized visible user gets GrantResults with unique, real, complete grant tuples. Always-NotFound and invented tuples fail this claim. |
| `session_rank_matches_current_permissions` | Recheck equals the current role, including independent access after a presented link stops working. |
| `grants_are_private` | Without manager or visible-admin authority, grant listing returns GrantsNotFound, including hidden folders/pages for admins. |
| `unauthorized_grant_revoke_have_same_denial` | Unauthorized grant/revoke results cannot reveal recipient or existing-role differences. |

These are open claims about the pure model. They are not proofs of native
list filtering, sockets, or timing.
