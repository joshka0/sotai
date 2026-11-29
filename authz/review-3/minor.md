# Review 3: minor findings

[Review 3 index](../REVIEW-3.md)

Findings mn1-mn4 are intent gaps: the spec decides something that INTENT
does not decide. Each one proposes a Question. Findings mn5-mn7 are local.

## mn1. A link-bound session closes although its subject keeps own access (minor, intent gap)

- Where: `kernel/views.bend:94-98`, `laws/support.bend:89-93`,
  `reading/views-sessions.md:56-58`, `reading/agents-public.md:40-41`
- Rules: 43, 58, 69
- `recheck` returns `0` for a session opened with a link when the link no
  longer works, even when the subject has its own role. `check` for the
  same request still answers with that own role.
- Counterexample (probe `n3`, output `[0, 3, 1, 0, 1]`): in `shared()`, at
  time 10 (link 4 expired):
  1. `recheck` for user 3 with link 4 on page 3 is `0`.
  2. `recheck` for user 3 without a link is `3` (editor).
  3. `check(Edit)` for user 3 with link 4 is true.
  4. The same holds for agent 90: `recheck` `0`, `check(Edit)` true.
- Rule 58 says such sessions are "closed". Rule 43 says sessions are
  "closed or downgraded". Rule 69 (later) says an agent that presents a
  link "keeps its own access". INTENT does not say which applies to a
  session. The model closes it; the reading states that choice.
- Proposed Question Q32: at link expiry or revocation, does a session
  whose subject has its own role close, or drop to that own role?

## mn2. A scoped agent cannot read published content (minor, intent gap)

- Where: `kernel/agents.bend:38-43`, `kernel/anonymous.bend:40-41`
- Rules: 32, 35, 47, 69
- `normal_role` takes the minimum of the owner's role (which includes
  public read) and the ceiling. Outside the ceiling it is `0`, also on
  published content. A presented link adds viewer outside the ceiling
  (rule 69), so a link reaches further than a publication.
- Counterexample (probe `n2`, output `[1, 0, 1]`): after user 2 publishes
  space 1 in `world()`, anonymous reads space 1, agent 91 (scope folder 2)
  does not, and its owner does.
- Rule 35 says "Anyone, signed in or not" reads a publication. Rule 32
  says "none outside the ceiling's set". The agent can drop its token and
  read the same page anonymously, so the ceiling protects nothing here.
- Proposed Question Q33: does a publication give viewer to an agent
  outside its ceiling, as a presented link does?

## mn3. Caller-chosen agent ids reveal other users' agents (minor, intent gap)

- Where: `kernel/types.bend:108-110`, `kernel/lifecycle.bend:34-36`,
  `kernel/delegation.bend:17-22`
- Rules: 40 (spirit), 48, 57
- `CreateAgent`, `EditAgent`, and `RevokeAgent` take an agent id from the
  caller. The rejection reason depends on whether another user's agent
  has that id.
- Counterexample (probe `n1`, output `[2, 100, 1, 2, 1, 2]`): in `world()`,
  user 3 gets `Invalid` for `CreateAgent{90}` (owned by user 2) and
  acceptance for `CreateAgent{99}`. `EditAgent` and `RevokeAgent` give
  `Forbidden` for 90 and `Invalid` for unused 98. Any active user can count
  the agents in the instance. A manager learns the same through
  `Grant{r, Agent{a}, …}` (`grant_target` needs a live agent).
- Rule 57 makes the server allocate resource and link ids only.
- Proposed Question Q34: does the server allocate agent ids, and must a
  command on another user's agent answer like a missing agent?

## mn4. A move outcome reveals readers that an editor cannot list (minor, intent gap)

- Where: `kernel/exposure.bend:23-37`, `kernel/authority.bend:34-35`
- Rules: 59, 66
- Rule 66 rejects a widening move by a non-manager. The rejection tells
  the editor that some subject would gain read. That subject can be a
  grant, a share link, or another user's scoped agent.
- Counterexample (probe `p5`, output `[1, 1, 100, 1, 1, 0]`): editor 3
  creates page 4 and folder 5 in space 1. Moving page 4 into folder 5 is
  accepted. After manager 2 grants user 4 viewer on folder 5, the same move
  is `Forbidden`; after manager 2 creates a link on folder 5 instead, it is
  also `Forbidden`. `list_grants` for user 3 on folder 5 is
  `GrantsNotFound`.
- Probe `p6` (output `[100, 1, …]`): editor 3 can move page 4 into folder
  2 in `world_tree()`. In `world()`, user 2's agent 91 has scope folder 2,
  and the same move is `Forbidden`. The owner already reads page 4; only
  the agent gains. So a user's private agent settings change what other
  editors can do.
- Proposed Question Q35: does an agent count as a new reader when its
  owner already reads the item, and is the information in a rejected move
  acceptable under rule 59?

## mn5. The move clock is a command field that only a comment trusts (minor)

- Where: `kernel/types.bend:92`, `kernel/sessions.bend:21-22`,
  `Kernel.bend:26`, `reading/tree-roles.md:16-17`
- Rules: 50, 66
- `MoveResource` carries its own `now`. `apply` has no clock, and
  `apply_live` takes a second `now` that can differ. Only the reading says
  that the adapter, not the caller, sets the move's `now`.
- Counterexample (probe `p6`, last five values `[1, 100, 1, 0, 1]`): link
  6 on folder 5 expires at 10. At `now = 5` the move of page 4 into
  folder 5 by editor 3 is `Forbidden`. With `now = 20` it is accepted. In
  the result, anonymous with link 6 at time 5 reads page 4 (`1`), which it
  could not before (`0`).
- The law `moves_do_not_widen_without_manager` uses the command's `now`
  for both checks, so the law holds. The guarantee depends on one clock.
- Required change: give `apply` a `now` argument, as `apply_live` has, and
  remove it from `MoveResource`. Or add a law that `apply_live` uses its
  own `now` for the move decision.

## mn6. Readings say more or less than the spec (minor)

- `reading/audits.md:8-12`: "selects" the listed events. No law states the
  exclusion (MA1).
- `reading/state.md:8-19`: the interface list omits `agent_audit`,
  `group_names`, `group_info`, and `reachable`, which `Kernel.bend:29-60`
  exports.
- `reading/agents-public.md:68`: "Rules 68 and 72 give signed-in agents
  manager metadata". Rule 72 is about audit readers, not metadata.
- Required change: correct each sentence.

## mn7. Some accepted commands have only closed-case progress (minor)

- Where: `laws/lifecycle.bend:42-54`, `kernel/lifecycle.bend:22`,
  `kernel/authority.bend:31`
- Rules: 8, 53, 55, 71
- No universal law requires these to succeed: admin `CreateGroup`, sync
  `CreateGroup` and `RenameGroup`, sync `DisableUser`, and space deletion
  by a space manager or an admin. Only closed cases (`local_group_case`,
  `sync_delete_case`, `sync_enable_case`, `manager_delete_case`,
  `admin_visibility_case`) exercise them.
- Some progress laws still take kernel helpers as premises:
  `D.ceiling_visible`, `D.ceiling_valid`, `D.last_admin`,
  `D.member_valid`, `D.member_cycle`, `D.creates_space`,
  `Agents.control_ceiling`, `Life.creator_target`. A helper that is too
  strict makes its law vacuous. REVIEW-2 m9 asked to name the INTENT
  concept instead.
- Required change: add the missing progress conjuncts. Replace helper
  premises with independent predicates where the helper encodes policy.
