# Review 4: minor findings

[Review 4 index](../REVIEW-4.md)

Findings mn1 and mn3 are intent gaps with proposed Questions. Findings
mn2, mn4, and mn5 are local. Each has a proposed fix.

## mn1. A manager cannot revoke a visible grant to another user's agent (minor, intent gap)

- Where: `kernel/delegation.bend:34-47` (`agent_known_to`,
  `grant_decision`), `laws/lifecycle.bend:82-94`
  (`foreign_agent_commands_are_not_found`), `reading/commands-admin.md:17`
- Rules: 24, 44, 47, 77, 79
- Rule 79 keeps agent ids in authorized grant lists. Rule 77, applied to
  recipient validation, makes `Revoke{r, Agent{a}}` answer `NotFound` for
  every manager except the owner and admins. The law requires this.
- Counterexample (probe `pb`, output `[1, 1, 7, 100]`): in `world()`,
  manager 2 makes user 4 a manager of space 1 and grants own agent 2
  editor on page 3. Manager 4's `list_grants` on page 3 contains
  `Fact{GrantAgent, 3, 2, 3}` (`1`). Manager 4's `Revoke{3, Agent{2}}` is
  `NotFound` (`7`). The same manager's `Revoke{3, User{3}}` is accepted.
- The `NotFound` hides nothing: the list already shows the id. Rule 47
  bounds the agent by its owner's role, so the risk is small. But rule 24
  says a manager revokes roles on the resource, and rule 44 says revoke
  removes the subject's grant.
- `reading/commands-admin.md:17` says "A resource manager can grant or
  revoke any valid recipient's role". The law says otherwise.
- Proposed Question Q38: can a manager revoke a grant to another user's
  agent on a resource they manage? Recommended answer: yes for revoke of
  an existing tuple; grant stays owner/admin only.
- Proposed fix in any case: correct the reading sentence.

## mn2. A revoked agent's grants stay listed and cannot be revoked (minor)

- Where: `kernel/replay.bend:96` (`RevokeAgent`),
  `kernel/delegation.bend:21` (`grant_target` needs `A.live`)
- Rules: 44, 48
- `RevokeAgent` adds only `AgentRevoked`. Its `GrantAgent` tuples stay.
  `Revoke{r, Agent{a}}` then fails `grant_target` for every actor.
- Counterexample (probe `pc`, output `[1, 2, 2, 1]`): continue mn1's
  history. Owner 2 revokes agent 2. Owner 2's `Revoke{3, Agent{2}}` is
  `Invalid` (`2`). Admin and manager 1's is also `Invalid` (`2`). Manager
  4's grant list still contains the tuple (`1`).
- The tuple gives no access. It stays in every grant list until the
  resource or the owner is deleted. `DeleteUser` already removes such
  tuples (`kernel/users.bend` `keep`), so the two paths differ.
- Proposed fix: make `RevokeAgent` drop the agent's `GrantAgent` tuples.
  Add a conjunct to `owner_agent_lifecycle_succeeds` that no grant tuple
  names a revoked agent.

## mn3. No user can join after genesis (minor, intent gap)

- Where: `kernel/types.bend` `Command` (no user creation),
  `kernel/replay.bend:98-100` (`snapshot`), `kernel/lifecycle.bend:44`
  (`SetMembers` needs `KnownUser` for each member)
- Rules: 2, 6, 53, 55
- `KnownUser` comes only from the genesis directory and seed. No command
  adds a user. So a person who first signs in after bootstrap cannot
  exist. A sync `SetMembers` that names a new Entra user is `Invalid`.
- Joining matters to authorization: under rule 6 a new active user gets
  every `everyone` grant at once. INTENT does not say which actor admits
  a user. REVIEW-1 to REVIEW-3 mapped rule 2 to "genesis directory only"
  and did not raise the consequence.
- Proposed Question Q39: how does a user who first signs in after
  bootstrap enter the model (first sign-in, sync provisioning, admin
  invite), and which actor's command records it?

## mn4. Rule 78's "answers the same as a forbidden one" is not pinned (minor)

- Where: `kernel/authority.bend:34-35` (`move`), `laws/moves.bend:10-25`
- Rule: 78
- Mutant `widencode`: a widening move by a non-manager returns
  `Rejected{Cycle}` instead of `Forbidden`. Result: `ALL PROOFS CHECK`,
  closed cases `True{}`, `91 TODOs found`. No open law fails. The
  hidden/missing law still masks hidden endpoints to `NotFound`.
- The reviewed kernel returns `Forbidden`.
- Proposed fix: add a conjunct to `moves_do_not_widen_without_manager`.
  A rejected move by an active actor with `Edit` on the item and `Create`
  on the destination returns `Forbidden`.

## mn5. Two accepted command paths have no universal progress claim (minor)

- Where: `laws/admin.bend:31-38` (`everyone_space_creator`),
  `laws/anonymous-links.bend:92-102`
  (`authorized_link_revocation_succeeds`)
- Rules: 30, 45, 49, 61
- Mutant `creatorgroup`: a person's `CreateSpace` needs admin,
  `CreatorUser`, or `CreatorGroup{0}`; other creator groups stop working.
  Result: kernel checks, closed `True{}`, `91 TODOs`. No open law fails:
  `everyone_space_creator` covers only group 0, and the token path calls
  `creates_space` directly.
- Mutant `tokenrevokelink`: a token can never revoke its owner's link.
  Same three results. `authorized_link_revocation_succeeds` covers only
  persons.
- The reviewed kernel accepts both paths.
- Proposed fix: replace the `CreatorGroup{0}` premise with
  `P.creates_space(xs, u)`. Add a token conjunct: a live token whose owner
  created the link and that has `Share` on the target can revoke it.
