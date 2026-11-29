# State and interface

[Reading index](../LAWS-READING.md)

Use [Kernel.bend](../Kernel.bend) for these functions. Import
[kernel/types.bend](../kernel/types.bend) to construct their arguments.

```text
check(state, request, action, resource) -> Bool
lookup(state, request, action, resourceType, within) -> Results<List<Nat>> | LookupNotFound
apply(state, actor, command, now) -> Accepted<Event> | Rejected<Reason>
read_answer(state, request, resource) -> Found | FoundByAdminRead | NotFound
recheck(state, request, resource) -> Nat
list_grants(state, request, resource) -> GrantResults<List<Fact>> | GrantsNotFound
audit(state, request, space) -> List<AuditEntry>
agent_audit(state, request, agent) -> List<AuditEntry>
admin_membership_audit(state, request) -> List<AdminMembershipEntry>
group_names(state, user) -> List<Nat>
group_info(state, user, group) -> GroupDetails | GroupNotFound
reachable(state) -> Bool
space_directory(state, request) -> List<SpaceInfo>
apply_live(state, actor, command, now, sessions) -> LiveOutcome
tick(state, now, sessions) -> List<LiveSession>
```

`Command` has `AdminBatch{changes: List<SpaceChange>}` and `Reason` has
`BatchRefused{refusals: List<Refusal>}` under rule 110; see the
[access matrix reading](access-matrix.md).

`AuditEntry` also has `MovedAdminGrants{actor, item, grants}` under rule 88.
The destination audit records the moved root and its direct admin-grant
tuples. [Audit views](audits.md) defines the exact payload and routing.

`SpaceInfo` contains a space id and its direct user/group manager grants.
The native adapter uses that id to return the space name. Names are data
outside this authorization model. No page/folder ids or content enter
this metadata response. Its visibility is separate from content Read.

`Request` contains a subject, server time in milliseconds since the epoch,
and an optional presented link. A token request supplies its agent id.
The model derives its owner. `Actor` is an authenticated person, token,
sync service, or sign-in service. Authentication, bootstrap email lookup, the trusted clock source, HTTP,
PostgreSQL, and socket scheduling belong to the native adapter.

A group is a grant recipient or member. It cannot make requests.
Anonymous can query public policy but cannot submit commands.
`Subject` still represents all four recipient forms. Its group request
branch always denies, as rule 46 requires.

Resource `0` is the instance. Group `0` is `everyone` in another namespace.
Users have positive ids. Agent and group ids have separate namespaces.
Resources and share links use one server allocation ledger. The model assigns the next unused positive id only to model freshness.
The native adapter must allocate opaque ids. Do not expose this model
sequence as a global creation count. Allocation order in closed cases is
model data, not a native id format. Each allocation reserves its id. Create commands for spaces, folders,
pages, links, and agents carry no candidate id. Agents use a separate server
namespace. `next_agent` skips both owner records and permanent revocation
markers, so deletion cannot reuse an agent id. Native agent ids are opaque.

A role is none `0`, viewer `1`, commenter `2`, editor `3`, or manager `4`.
A grant has one key per resource and subject. A new grant replaces that
key's value. Revoke takes no role and removes the key.

`State` is `Genesis` followed by accepted `Event` values. Each event keeps
its original actor, original command, server decision time, and entire
prefix. `MoveResource` contains only item and destination. `apply_live`
passes its own `now` to `apply`, so authorization and refresh use one time. `apply` rejects
or appends exactly `Event{state, actor, command, now}`. Replay derives implicit
grants and other effects from that one event. The tuple projection is a
view of the log, not independent state.

Genesis imports an active bootstrap admin and active user directory. Seed
facts can add disabled known users, synced groups, and synced-user markers, and local/sync disable causes.
A seed cannot add content, grants, agents, links, memberships, or extra
admins. Agents now enter through authorized commands. User `0` is invalid.
The native adapter resolves `FOLIO_BOOTSTRAP_ADMIN_EMAIL` before genesis.

`reachable` validates genesis and each accepted event against its prefix.
Every state law has a reachable-state premise. Closed cases assert the
reachability of their histories. Forged event logs are outside the domain.
The model uses bounded tree walks and visited-group searches. It has no
IO, fixed-point view, proof code, or unsafe recursion.

## Definition reading

| Definitions | Meaning |
|---|---|
| `viewer`, `commenter`, `editor`, `manager` | Name ordered role values. |
| `Subject`, `Request`, `Actor`, `Action`, `ResourceType` | Encode recipients, callers, request context, and query inputs. |
| `Fact`, `Relation`, `relation_code`, `fact_eq`, `same_relation` | Encode and compare relation tuples. Relation codes are internal. |
| `has`, `put`, `remove`, `add_optional`, `remove_optional` | Read or update exact tuples without duplicate insertion. |
| `flag`, `field`, `number`, `exists` | Read boolean flags or optional singleton fields. |
| `drop_field`, `set_field`, `drop_key` | Remove a field, replace its value, or remove a grant key regardless of role. |
| `grant_fact`, `numbered_grant`, `grant_value` | Construct or read user, group, and agent grants. Anonymous cannot receive one. |
| `next_id`, `reserve`, `next_agent` | Allocate fresh server ids in the resource/link and agent namespaces. |
| `actor_user`, `actor_owner`, `agent_owner` | Resolve optional user ownership. Sync and SignIn have no user. |
| `directory_facts`, `expiry_fact`, `creator_fact` | Project authenticated users, optional deadlines, and link ownership. |
| `scope_entries`, `scope_facts`, `agent_ceiling` | Store a ceiling. `None` is unbounded; `Some{[]}` covers no roots. |
| `creator_permission`, `membership_fact`, `members` | Construct creator grants and direct member sets. |
| `evolve`, `snapshot` | Project one event, then replay the log to current tuples. |
| `seed_count`, `directory_valid`, `seed_user`, `seed_fact`, `seed_valid` | Check permitted genesis data and positive users. |
| `permitted`, `reachable` | Require every event to have been permitted at its prefix. |

`AdminMembershipEntry` is either `AdminGroupChanged` or `AdminPromoted`.
The first names an admin/group pair, before/after membership and appointment
flags, and the original actor. The second names a promoted admin,
their possibly empty list of `AdminGroupState` values, and actor.
Each group state names a member or managed group and both actual flags. The
[shared log reading](admin-membership-audit.md) defines collection and readers.
Neither entry stores the original command or a list of other members.
Rule 87 keeps the actor, including Sync, as an explicit sync-status
exception to rule 74. These records add no mutable authority facts.

The topic readings describe the remaining definitions and every law.
[First sign-in](admission.md) defines SignIn, invitation inputs, user admission,
and applied/drop audit payloads. One event derives all invitation effects.

The server supplies `apply` time as a separate input. Each event records
that time for replay validation. A command cannot carry a second clock.
The model does not impose wall-clock monotonicity on historical log input.
