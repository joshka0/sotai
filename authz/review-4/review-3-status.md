# Review 4: status of REVIEW-3 findings

[Review 4 index](../REVIEW-4.md)

I checked each finding against `d8ece23` with my own runs. Mutant edits
and probe sources are in [reproduce](reproduce.md).

| Finding | Status | Evidence I ran |
|---|---|---|
| MA1 audit contents | Fixed | See below. |
| MA2 editor move/delete progress | Fixed | See below. |
| mn1 link-bound session closes (Q32) | Fixed by rule 75 | `r4status` `n3`: `[3, 3, 0]`. At time 10, link 4 expired: user 3 and agent 1 keep editor; anonymous drops to 0. `recheck` is `role` (`kernel/views.bend:94-95`); `session_rank_matches_current_permissions` pins it; `expiry_fallback_case` passes. |
| mn2 scoped agent and publication (Q33) | Fixed by rule 76 | `n2`: `[1, 1, 0]`. After publish, agent 2 (scope folder 2) reads space 1; before, it does not. `publication_reads_subtree` now quantifies enabled agents. |
| mn3 caller-chosen agent ids (Q34) | Fixed by rule 77 | `n1`: `[7, 7, 7, 7, 100]`. User 3 gets `NotFound` for edit and revoke of foreign agent 1 and missing agent 98. `CreateAgent` has no id. `foreign_agent_commands_are_not_found` pins it. See mn1 of this review for a side effect. |
| mn4 move outcome reveals readers (Q35) | Fixed by rule 78 | `p5`: `[100, 1, 100]`. A user gain still needs manager (`1`, as rule 66 says). An agent-only gain no longer does (`100`). `gains_subjects` no longer scans `AgentOwner`. The `Forbidden` reason is not pinned: mn4 of this review. |
| mn5 move clock in the command | Fixed | `MoveResource` has two fields; `apply` takes `now`; `Event` records it; `reachable` and `apply_live` use it. `p6`: `[1, 100, 1, 0]`. Link 6 expires at 10. The move is `Forbidden` at 5 and accepted at 20. After the move at 20, anonymous with link 6 cannot read page 4 (`0`). REVIEW-3's stale-clock gain is gone. |
| mn6 readings | Fixed | `reading/audits.md:8-15` names inclusion and exclusion. `reading/state.md:10-25` lists `agent_audit`, `group_names`, `group_info`, `reachable`. `reading/agents-public.md:74-75` gives rule 68 metadata and rule 72 audit access separately. |
| mn7 progress and helper premises | Fixed | `admin_group_and_creator_changes_succeed` adds admin and sync `CreateGroup` and sync `RenameGroup`. `admin_user_lifecycle_succeeds` adds sync `DisableUser`. `authorized_deletion_succeeds` covers space deletion. A `grep` of law premises finds no `D.`, `Agents.`, `Life.`, `Exposure`, or `Audits.` helper. Three premises use `Auth.request` and `Auth.visible`, which are the public request and rule 65 visibility vocabulary. |

## MA1 detail

- `space_audit_contents_are_exact` and `agent_audit_contents_are_exact`
  equate the kernel collectors with `Intent.space_history` and
  `Intent.agent_history` (`laws/intent-audits.bend`). These start empty
  at genesis, prepend exactly `AuditEntry{actor, cmd}`, and keep the
  prefix for every other event.
- `required_entry` and `space_entry` differ only in the `DeleteResource`
  case. On a reachable prefix the two forms agree: for a non-admin, both
  need `r` to be the space; for an admin, `space_of(r) == space` and
  "`space` is a space above `r`" select the same events.
- Probe `pd`: `space_events(world(), 1)` and `space_history(world(), 1)`
  both have 2 entries; `agent_events(world(), 1)` has 0.
- Mutants `spaceaudit` and `agentaudit` (REVIEW-3's edits): closed cases
  now `False{}` (`audit_selection_case` catches both). Both also break the
  exact laws, since the mutant lists contain every event.
- Remaining gap: the intent history is exact for the events it names, but
  it omits the silent-read path of MB1.

## MA2 detail

- `editor_safe_move_succeeds` and `authorized_deletion_succeeds`
  (`laws/move-progress.bend`) require exact acceptance. Their premises do
  not call `Exposure.widens`, `authority.move`, `authority.delete`, or
  `all_below`.
- Premises hold (probe `pd`, `[1, 1, 1]`): `safe_move(world, 3, 1)`,
  `delete_authority(world, Person 3, 2)`, and
  `delete_authority(world, Person 2, 1)`.
- I checked by reading that `safe_move` implies "no widening". The only
  read paths that a move changes run through the old or new parent chain.
  The chains carry no user/group grant, restriction, publication, or link
  target below the shared space. Space-level policy and the space manager
  exception are the same at both ends. Agent grants do not count (rule
  78). So the law cannot contradict `moves_do_not_widen_without_manager`.
- Closed cases `editor_move_case` and `editor_delete_case` use editor 3,
  who does not manage the item.
- Mutants `move` and `delete` (REVIEW-3's edits): closed cases now
  `False{}`.
