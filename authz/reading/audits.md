# Audit views

[Reading index](../LAWS-READING.md)

Sources: [audit projections](../kernel/audits.bend),
[independent intent](../laws/intent-audits.bend), and
[audit laws](../laws/audits.bend).

`space_events` selects accepted admin grants, every accepted token Grant
and Revoke (rule 135), admin space creations, and
admin resource deletions. It also selects every space deletion, including
a manager's deletion. The event prefix determines the space. A later move
or deletion cannot move an old entry. Space creation routes to its allocated
id. The retained log provides deleted-space history.

Token entries keep the Token actor and original command. The native wire
adapter adds the owner's display name and retained non-secret token name
as `<owner> via token <name>`. Token revocation keeps that label. User
removal resolves the retained owner as Former member. Token sharing does
not change who may read a space audit.

Rule 88 adds `MovedAdminGrants{actor, item, grants}` to the destination
space for every accepted move between spaces. It names the moved item and
all direct GrantUser tuples inside that subtree whose user has the Admin
flag. It includes grants on the moved root and descendants, with resource,
user, and rank. Group and agent grants have different recipient types.
Ordinary-user grants and grants outside the subtree are excluded. The
collector preserves tuple order from the event prefix, including disabled
users who retain the admin designation. The list can be empty.

A move within one space adds no such entry. The source space keeps its
existing history and receives no move entry under rule 88. Later moves do
not change the recorded payload. The normal space-audit reader policy
exposes this entry to the destination's current managers.

Group membership and appointment changes use the separate
[instance-wide admin membership log](admin-membership-audit.md). Rules 80
and 84 no longer route group exposure events into space audits. Ordinary
page/folder creation creates no space audit entry or admin membership
entry. A new page does not count as an audited role gain.

The exact-content laws require empty genesis histories, every required
original actor/command pair for ordinary events, derived invitation and moved-subtree payloads,
exclusion of unrelated events, and newest-first order.
[Admission](admission.md) defines inviter-attributed applied grants and
InvitationGrantDropped entries. Both route from the redemption prefix,
including tombstoned targets and disabled inviters.

`audit(state, request, space)` exposes those events to current live space
managers. After space deletion, active person admins can read that space's
history. Other callers receive an empty list. Admin status alone does not
give audit access to a live space; an admin can grant itself manager there
(rule 108). An admin `Revoke` is routed like an admin `Grant`, and a batch
writes one entry per change; see the [access matrix reading](access-matrix.md).
The empty list reveals no difference between an absent and unauthorized log.

`agent_events` selects accepted revocations of the named agent. Both owner
and admin revocations enter it. `agent_audit` exposes these events to the
agent's active owning user and active instance admins. Revocation preserves
the owner record for this view. Deleting the owner removes that record;
admins retain access. Agents and anonymous callers receive an empty list.

| Definition | Meaning |
|---|---|
| `space_entry`, `invitation_entries`, `move_entries`, `moved_admin_grants`, `space_events` | Route and collect required space events in log order. |
| `request_admin`, `audit` | Authorize live-manager or deleted-space-admin reads. |
| `agent_events`, `agent_reader`, `agent_audit` | Collect per-agent revocations and authorize owner/admin reads. |
| `actor_admin`, `required_entry`, `expected_invitation`, `expected_move`, `subtree_admin_grants`, `space_history`, `agent_history` in intent-audits | Define expected contents without kernel routing or collectors. |
| `space_reader`, `agent_reader` in laws | State reader policy without kernel audit reader helpers. |

| Law | Plain reading |
|---|---|
| `space_audit_contents_are_exact` | Every reachable space history equals the independent intent history, including exclusion, payload, order, and empty genesis. |
| `agent_audit_contents_are_exact` | Each agent history contains only its accepted revocations, with exact actor/command pairs, order, and empty genesis. |
| `space_audit_reader_policy` | Public audit equals that history for allowed readers and is empty for everyone else. |
| `agent_revocation_audit_policy` | The per-agent public view equals its revocation history only for the active owner or an active admin. |
| `admin_agent_revocation_records_readable_event` | Admin revocation of an existing agent succeeds and adds one event to the admin's readable per-agent audit. |

These are open claims. Parsing checks their form. Closed cases check
admin access after space deletion, unauthorized live-space reads, exclusion
of unrelated creations, the absence of content-creation audit noise, and
exact destination move payloads with no same-space or source-space noise.
They do not prove the universal routing and reader laws.
