# Agents and public access

[Reading index](../LAWS-READING.md)

Sources: [agents](../kernel/agents.bend),
[anonymous access](../kernel/anonymous.bend), [agent laws](../laws/agents.bend),
and [link laws](../laws/anonymous-links.bend).

Each agent has one owning user and a maximum ceiling role. A ceiling can
cover the whole instance or a set of existing spaces/folders. A deleted
scope root covers nothing. An agent can also receive its own grants.
Those grants inherit down uncut paths and can reach outside the ceiling.

Rule 47 replaces rule 32. The effective role is bounded by the user's
current role, editor, and the greater of the covered ceiling and own grant.
An own grant cannot elevate the user. An agent cannot manage, change
restriction or publication policy, or act as instance admin. A token with an unbounded editor
ceiling can create a space for an authorized owner and change members of
an owner-managed local group. Scoped or below-editor ceilings cannot.
A manager maximum is capped to editor before this rule-64 check. Own
content grants cannot bypass this whole-instance ceiling requirement.

The server allocates each new agent id. An owner creates, edits, and revokes
their agents. Foreign and missing agent edit/revoke commands return
NotFound to active non-admin non-owners. Grant recipient validation
also hides foreign agents after resource authority checks. Rule 81 permits
a resource manager to revoke an existing foreign-agent grant. An absent
foreign-agent grant still returns NotFound. Each ceiling root must
be visible to the owner. A hidden root gets the same rejection as a missing
root. Create/edit scope roots also participate in rejection masking. An admin can revoke any
agent with an audit event, but cannot edit another owner's agent.
Revocation removes all grants naming that agent. Owner, ceiling, and
revocation records remain for id reservation and audit access.
An agent-created link records the owning user as creator. Revoking the
agent leaves that link valid while the user retains editor.

Rule 76 gives publication viewer to live agents outside their ceiling too.
It preserves the inactive-user and revoked-agent gates. Groups still do not
make requests. A publication gives viewer to every enabled caller. A restriction stops publications
above it. A publication at or below that restriction can reopen read access.
A share link gives viewer on its target and uncut descendants. A restriction
on the target itself does not defeat that link; a restriction below it does.

A link is valid while `now < expiresAt`. A revoked link or a creator below
editor contributes nothing. A person can still read through independent
private/public rights. Rule 69 gives an agent the greater of its normal role and viewer where
the presented link covers. An invalid link contributes nothing and does
not remove independent access. A revoked agent or inactive owner still
gives no agent access. Rule 75 supersedes the earlier link-bound session closure rule. When a link
stops working, refresh uses the subject's independent role. The session
closes only when no role remains. Anonymous publication can also keep viewer.

| Definitions | Meaning |
|---|---|
| `scope_match`, `live`, `ceiling`, `control_ceiling` | Check live roots, revocation, ceiling coverage, and instance-wide editor eligibility. |
| `own_grant`, `allowance`, `agent_private`, `agent_role` | Combine own grants/ceiling, then apply owner and editor bounds. Publication and a valid presented link add viewer outside the ceiling. |
| `scopes_valid`, `ceiling_valid`, `scope_visibility`, `ceiling_visible` | Require existing, visible space/folder roots and a role from viewer through manager. |
| `public_path`, `link_path` | Follow publication or link ancestry with the appropriate restriction boundary. |
| `unexpired`, `link_creator_role`, `link_access` | Check the strict deadline, creator's current editor right, and revocation. |
| `public_role`, `user_role` | Combine public read with a live user's private role. |

| Law | Plain reading |
|---|---|
| `agent_never_above_user` | Agent role never exceeds the owner's rank without rule 105 (`user_rank`) for the same request context. |
| `agent_never_above_allowance` | Agent role never exceeds its allowance, raised to viewer where publication or a presented link covers. |
| `agent_never_above_editor` | Agent role never exceeds editor. |
| `agent_cannot_change_policy` | Tokens cannot change restriction or publication policy. |
| `agent_cannot_administer` | Tokens reject commands outside actor-scope. Space creation/group edits require an instance-wide editor ceiling and owner authority; valid eligible commands succeed. |
| `anonymous_sources_only` | Without publication or a presented link, anonymous cannot read. |
| `publication_reads_subtree` | Publication gives read to each enabled user/agent/anonymous on every live uncut descendant, regardless of agent ceiling. |
| `share_link_reads_subtree` | A live unexpired link with a current editor creator gives read on an uncut live descendant. |
| `expired_link_grants_nothing` | At or after the deadline, the link gives no anonymous read without publication. |
| `stale_creator_link_grants_nothing` | If the creator loses editor, the link gives no read without publication. |
| `revoked_link_grants_nothing` | A revoked link gives no read without publication. |
| `anonymous_never_above_viewer` | Anonymous role never exceeds viewer. |
| `authorized_link_revocation_succeeds` | An active person creator/manager can revoke an existing link. A live token of its creator can revoke when its current Share check passes. |

Rule 68 gives signed-in agents manager metadata. Rule 72 gives audit
access to active owning users and instance admins, not to agents. An agent does not gain admin or audit access through a
link. The [audit reading](audits.md) explains the revocation view.

`foreign_agent_commands_are_not_found` constrains direct edit/revoke and
manager grants to a hidden/missing agent, and revokes when no existing
foreign-agent grant permits rule 81 revocation. The owner lifecycle law
now requires server allocation, fresh ids, inferred ownership, and positive
create/edit/revoke under independent ceiling preconditions.

Rule 79 limits agent privacy to commands and recipient validation. Authorized
resource grant lists and space audits retain agent ids. The operator chose
this scope in Q36; no redaction policy is implied.

Rules 124 to 128 permit bounded token grants and revokes. The
[token sharing reading](token-sharing.md) gives the conditions, grantee
limits, event identity and space-audit behavior. The candidate law
statements need cross-family proofs before the new oracle can freeze.
