# Review 2: minor findings

[Review 2 index](../REVIEW-2.md)

## m1. Membership commands reveal group structure before authority (minor)

- Where: `kernel/delegation.bend:70-74`
- Rules: 8, 40 (spirit; groups are not resources)
- `membership` checks group 0, sync ownership, validity, and cycles
  before `require(authorized)`. A user who manages nothing learns facts
  about groups.
- Counterexample (probe `n4`, output `[1, 4, 2, 1, 6]`): local group 41 is
  a member of group 40. User 3, who manages neither, gets `Cycle` for
  `AddMember{41, Group{40}}`, `Invalid` for a missing group, `Forbidden`
  for a valid user, and `SyncOnly` for synced group 50.
- Required change: check authority first, or record that group structure
  is not private.

## m2. An agent that presents a link loses its own access (minor, intent gap)

- Where: `kernel/agents.bend:37-43`, `reading/agents-public.md:35-37`
- Rule: 61
- With a link, `agent_role` caps the agent at viewer and requires
  `link_access` on the checked resource. A user who presents a link keeps
  their private role.
- Counterexample (probe `n6`, output `[1, 0, 1, 0, 1]`): in `shared()`,
  agent 90 reads space 1 and edits page 3 without a link (`1`, `1`), but
  not with link 4 (`0`, `0`). User 2 with link 4 still edits page 3 (`1`).
- Rule 61 says "never more than the link gives". It does not say the
  link removes the agent's other access. The reading states the choice.
- Required change: ask the operator, or keep it and note the decision in
  INTENT.

## m3. A deleted user's grants stay, and nobody can revoke them (minor)

- Where: `kernel/replay.bend:88`, `kernel/delegation.bend:17-22`,
  `kernel/lifecycle.bend:17-18`, `kernel/space-directory.bend:9-14`
- Rules: 26, 28, 53, 65
- `DeleteUser` removes `Active`, `Admin`, and `KnownUser` only.
  `Revoke` and `RemoveManager` require `KnownUser`, so they are `Invalid`
  for the deleted user.
- Counterexample (probe `probe2`, output `[1, 1, 2, 2]`): after admin 1
  deletes user 2 in `world()`, the space directory still lists user 2 as
  a manager of space 1 (`1`). `Revoke{1, User{2}}` by manager 1 is
  `Invalid` (`2`). `RemoveManager{40, 2}` is `Invalid` (`2`).
- The grants give no access, because `active` fails. But the directory
  shows a manager that does not exist, which can hide the rule-26 state
  "no manager" from the admin who must recover it.
- Required change: remove the user's grants, appointments, and creator
  permission on delete, or let revoke accept a deleted user. Filter the
  directory to active managers.

## m4. An admin can re-enable a user whom Entra disabled (minor, intent gap)

- Where: `kernel/lifecycle.bend:27`
- Rule: 53
- Probe `n8`, output `[1, 100]`: after sync disables synced user 4, admin
  1's `EnableUser{4}` is accepted. INTENT says admins can disable synced
  users locally; it does not say whether they can override Entra.
- Required change: ask the operator.

## m5. A space manager cannot delete the space (minor, intent gap)

- Where: `kernel/authority.bend:28-31`
- Rules: 16, 17, 28
- Probe `n7` (fourth value `1`): manager 2's `DeleteResource{1}` is
  `Forbidden`. Rule 28 gives space deletion to admins. Rule 16 gives
  delete to editors for content. INTENT does not say whether a space is
  content for this purpose.
- Required change: ask the operator, or record the decision in INTENT.

## m6. The shared id ledger exposes a global creation count (minor)

- Where: `kernel/allocation.bend:5-13`, `reading/state.md:39-41`
- Rules: 40 (counts), 57
- `next_id` is the next integer after the highest used id, shared by every
  space, folder, page, and link. A user who creates two items sees how
  many resources other users created between them, including in private
  spaces.
- Required change: say in the reading that the native adapter must
  allocate opaque ids, and that `next_id` only models freshness. The open
  laws need only freshness. The closed cases use the concrete sequence
  (for example `move_delete_case` expects `next_id == 5`), which is fine
  for a model.

## m7. Closing link sessions at the deadline rests on a comment (minor)

- Where: `kernel/sessions.bend:24-26`, `reading/views-sessions.md:43-44`
- Rule: 58
- `tick` closes an expired session when it runs. Only a comment says the
  server runs it at every pending deadline. No interface returns the next
  deadline, so the adapter has no model function to schedule from.
- Required change: add `next_deadline(state, sessions) -> Maybe<Nat>` (or
  equal) and a law that `tick` at that time closes each expiring session.
  Otherwise list the obligation under native work in the reading.

## m8. Readings say more than their laws (minor)

- Where and difference:
  - `reading/views-sessions.md:35-36` and `:67`: "All rejected commands
    with a hidden target return NotFound" and "Every actor gets the same
    complete outcome". The law covers only the `Attempt` forms; agent
    scopes leak (B1).
  - `reading/commands-admin.md:10-12`: "A rejection on a hidden content
    target becomes `NotFoundReason`". Same gap.
  - `reading/commands-admin.md:24-25`: "Space managers can read that log"
    for space deletions. After deletion the space is not alive, so
    `check(Audit)` fails and nobody reads it (probe `n7`: three events
    recorded, `audit` by former manager 2 returns `0`).
  - `reading/tree-roles.md:20`: "the tracked implicit manager grant". The
    tracked grant can be an explicit earlier grant (M1).
- Required change: correct each sentence when the findings above are
  resolved.

## m9. Laws that restate definitions or follow from other laws (minor)

The count went from 58 to 88. Most new laws are progress ("if") laws that
REVIEW-1 M3 asked for, and they carry weight. These do not add a
constraint:

| Law | Why it adds nothing |
|---|---|
| `agent_revocation_is_current` | Follows from `agent_never_above_user` (now 0, no link): the owner's role is below editor, so the agent's is too. |
| `disabled_owner` | Follows from `agent_never_above_user`: an inactive owner has role 0. |
| `agent_scope_limits` | Follows from `agent_never_above_allowance`: outside scope with no own grant, `allowance` is 0. |
| `expired_link_sessions_close_at_tick` | Follows from `clock_refresh_preserves_sessions` and `link_access` at an expired deadline. |
| `rejected_content_command_is_not_found` | Restates `masked`, using the kernel's own `command_targets`; it cannot find a missing target (B1). |
| `hidden_matches_missing`, `readable_answer_is_found` | Restate `read_answer` (which is `check(Read)`). |
| `recovery_is_audited`, `admin_agent_revocation_is_audited` | Restate the `audit_events` and `admin_events` filters (M3). |
| `viewer_permissions` ... `manager_permissions` | Restate the `needed` table. Acceptable as the executable form of rules 14-17. |
| `one_agent_owner` | Accessor law on `set_field`. |
| `lookup_check_agreement` | Its "listed implies check" half repeats a conjunct of `lookup_has_only_matching_unique_resources`. |

- Required change: none is required. Keep the restating laws only if the
  operator reads them as the spec; drop or merge the derivable ones to
  cut proof work. Laws whose premises use kernel helpers (`recover`,
  `manages`, `command_targets`, `audit_target`) should name the INTENT
  concept instead, so that a wrong helper cannot pass them.

## m10. Space deletion and agent revocation audits have no reader (minor, intent gap)

- Where: `kernel/views.bend:118-131`
- Rules: 28, 48
- An admin's `DeleteResource` on a space is recorded, but no one can read
  it after deletion (m8). An admin's `RevokeAgent` goes only to
  `admin_events`, which the interface does not expose.
- Required change: ask the operator who reads these records (for example
  the remaining admins, or the agent's owner), then expose that view.
