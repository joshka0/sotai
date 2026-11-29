# Review 3: major findings

[Review 3 index](../REVIEW-3.md)

No blocker remains. Two major findings remain. Both are views or commands
that the laws do not pin down: a mutant kernel with the defect passes all
38 closed cases, type-checks, and keeps every open law true.

## MA1. No law limits which events enter an audit (major)

- Where: `kernel/audits.bend:11-22` (`space_entry`, `space_events`),
  `kernel/audits.bend:34-39` (`agent_events`), `laws/audits.bend:39-72`
- Rules: 28, 40, 72; REVIEW-2 M3 (partly fixed)
- What the laws pin: `space_audit_reader_policy` and
  `agent_revocation_audit_policy` fix who reads. Both compare the public
  view to the kernel's own `Audits.space_events` and `Audits.agent_events`.
  `required_actions_enter_space_audit` and
  `admin_agent_revocation_records_readable_event` require that a required
  event adds one entry. No law says that any other event adds nothing.
- Mutant `spaceaudit`: `space_events` keeps every event
  (`space_entry(...) || True{}`). Result: `ALL PROOFS CHECK`, closed cases
  `True{}`, laws `87 TODOs found`. Every open audit law still holds:
  each event adds exactly one entry, and the reader laws compare against
  the same mutated function.
- Mutant `agentaudit`: `agent_events` keeps every event. Same three
  results. `admin_agent_revocation_records_readable_event` still holds,
  because the revocation event adds one entry.
- Effect of the mutants: the manager of space 1 reads every command in the
  instance, including grants, deletes, and moves in other private spaces,
  agent creation, and user deletion. The owner of any agent reads the same.
  This breaks rule 40 (ids of hidden resources appear) and gives rule 28/72
  readers far more than "every such action".
- `reading/audits.md:8-12` says `space_events` "selects" the admin grants,
  admin creations, admin deletions, and space deletions. The laws do not
  state that selection. The reading says more than its laws.
- Required change: add the exclusion half of each audit law. For an
  accepted event whose `required_entry` is false, `space_events` of the new
  state equals `space_events` of the prefix. For an event that is not
  `RevokeAgent{a}`, `agent_events(…, a)` is unchanged. Also state that the
  added entry is `AuditEntry{actor, cmd}` and that `Genesis` has no
  entries. Then both views are exact without the kernel's routing.

## MA2. No law requires an editor's move or delete to succeed (major)

- Where: `kernel/authority.bend:29-35` (`delete`, `move`),
  `laws/roles-grants.bend:55-61`, `laws/moves.bend:10-24`,
  `laws/transition-effects.bend:48-75`
- Rules: 16, 51, 52, 66
- Rule 16 gives editors move and delete. Rule 52 lets an editor move when
  the move does not widen access (rule 66: "Other moves follow rule 52").
  Rule 51 lets an editor delete a subtree that they can edit throughout.
- `editor_permissions` checks only `check(MoveContent)` and
  `check(Delete)`. The commands have their own authority in
  `authority.bend`. Every move and delete law has an "accepted" premise,
  so a kernel that rejects more satisfies them. Every closed move or delete
  case uses a manager or an admin as the actor.
- Mutant `move`: `move` requires `Manage` on the item instead of
  `MoveContent`. Mutant `delete`: `delete` requires `Manage` instead of
  `Delete` on every live item below. Both: `ALL PROOFS CHECK`, closed
  cases `True{}`, `87 TODOs found`. The hidden/missing law still holds
  (both outcomes stay `NotFoundReason`). `moves_do_not_widen_without_manager`
  holds more easily.
- The reviewed kernel is correct here. Probe `n5`: editor 3 in `world()`
  does not manage page 3 (`0`), and both `MoveResource{3, 1, 0}` and
  `DeleteResource{3}` are accepted (`100`, `100`). Only the spec does not
  require it.
- Required change: add a progress law for each command.
  1. Move: an active person or live token whose request has `Edit` on the
     item and `Create` on a valid destination outside the item's subtree,
     where no subject can gain read, gets `Accepted`. Do not state that
     premise with `Exposure.widens`: a helper that is always true makes the
     law vacuous. Use a sufficient condition that does not call the helper.
     For example: the item and the destination are in the same space, and
     no grant, `Restricted`, `Published`, link target, or agent scope root
     sits on the destination, on the old parent chain, or on the new parent
     chain below the space.
  2. Delete: an actor with `Delete` on every live item in the subtree of a
     live folder or page gets `Accepted`.
  3. Add one closed case each, with editor 3 in `world()` as the actor.
