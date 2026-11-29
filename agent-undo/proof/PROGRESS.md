# Agent undo proof progress

Frozen spec: `agent-undo/spec-frozen-1` (`864b11b8`).
Branch: `lfs/undo-bend-proof`. Bend 2.0.39 on Linux.

Proven: 43 of 43. Open: 0. No counterexample found.

## Proven laws

- `system_step_is_ignored`
- `quiet_step_is_ignored`
- `effect_step_pushes_barrier`
- `changing_step_pushes_local`
- `diff_records_each_field`
- `diff_names_each_field_once`
- `undo_on_empty_does_nothing`
- `undo_barrier_drops_entry`
- `undo_untouched_restores`
- `undo_touched_drops_entry`
- `undo_touched_names_field`
- `undo_conflict_names_only_touched_fields`
- `redo_on_empty_does_nothing`
- `redo_untouched_restores`
- `redo_touched_drops_entry`
- `redo_touched_names_field`
- `redo_conflict_names_only_touched_fields`
- `session_done_within_cap`
- `undo_redo_round_trip`
- `data_reply_blocks_restore`
- `origin_absent_changes_nothing`
- `origin_removes_its_entries`
- `origin_counts_removed_entries`
- `origin_keeps_field_it_does_not_own`
- `origin_skips_changed_field`
- `origin_undo_clears_redo`
- `reset_keeps_other_screens`

- `origin_reverts_own_field`
- `origin_skipped_field_is_exact`
- `origin_keeps_member_it_does_not_own`
- `origin_skips_changed_member`
- `order_within_cap`

- `origin_reverts_own_member`
- `origin_skipped_set_field_is_exact`

- `no_redo_after_new_step`

- `origin_set_keeps_order`

- `indexes_unique_per_screen`

- `order_done_matches_stacks`

- `order_undone_matches_stacks`

- `cmd_z_consumes_newest_item`

- `cmd_shift_z_consumes_newest_item`

- `undo_restore_enables_redo`

- `order_keeps_time_order`

## Open laws

None. All 43 laws check.

No frozen file has changed.

## Check

From `agent-undo/`:

```sh
export PATH=$HOME/.bend/bin:$PATH BEND_NO_TELEMETRY=1 TMPDIR=/mnt/ssd/tmp
systemd-run --user --scope --quiet -p MemoryMax=8G bend PROOF.bend
```

Current output: `ALL PROOFS CHECK` and
`Use --verdict for mathematical validity.` Exit 0.

## Proof notes

- Imports must precede definitions.
- An equality rewrite transports a proof of the left motive to the right
  motive. To reduce a goal by an equality, rewrite with its symmetry.
- Run one Bend command at a time under the memory cap.

## Proof completion

No proof dependency remains. Every frozen law has a definition in
`PROOF.bend`. The gate checks every helper through its imports.

The continuation sections below record earlier checkpoints. Their open
counts and proposed next steps are historical.

## Helpers that check

- `logic.bend`, `nat.bend`: reusable equality, Boolean and Nat lemmas.
- `fields.bend`, `diff.bend`, `unique.bend`: field accumulation, complete
  diff lookup, and distinct names. `names_unique` gives structural
  distinctness, in addition to the frozen per-field count law.
- `local.bend`: mismatch membership, exact conflict names, patch sides,
  origin membership and filtering vocabulary.
- `bounds.bend`: every stack operation preserves the done bound, then
  induction on the session log proves `session_done_within_cap`.
- `logs.bend`: append/fold composition for both event types.
- `reset.bend`: reset preserves other screen projections in arbitrary worlds.
- `support.bend`: patches preserve the UI field domain; observed changes
  name only supported fields.
- `session-shape.bend`: all reachable done and undone entries have supported,
  distinct changes. `play_domain` preserves the exact field-domain list.
- `ui.bend`: patches that avoid a field preserve its lookup, and a supported
  field lookup reads its written value. These cover duplicate UI slots too.
- `data-reply.bend`: reachable entry support, recorded-field support,
  reply conflict and unchanged UI after a rejected undo.
- `setters.bend`: overwrites and commutation of distinct field setters.
- `patches.bend`: expected patches leave the exact UI unchanged; restored
  patches have no mismatches; a later patch dominates an earlier patch over
  the same distinct change fields.
- `round-trip.bend`: exact UI, stack and clock inversion, including the
  cap-bound argument that redo cannot evict an entry in the round trip.

## Continuation rules

Read the brief and run `bend guide` before writing Bend. Keep the frozen
files and `scripts/` unchanged. Run one capped Bend process at a time. Do
not delegate, install, update, publish, push, or create worktrees. Commit
only a clean checkpoint on `lfs/undo-bend-proof`.

## Continuation checkpoint after c6a11da8

Five additional laws check. No frozen file or script changed. No counterexample
found. The gate exits 1 with 11 TODOs and no proof error.

New checked helpers:

- `origin-candidates.bend`: exact membership of origin field candidates,
  reversal of the entry list, and ownership implies candidate membership and
  origin presence. No distinct-screen or distinct-UI-slot assumption.
- `origin-skipped.bend`: exact whole-field skip decision, accumulator skip
  membership, and the complete `origin_skipped_field_is_exact` proof.
- `origin-restore.bend`: `run_start` equals `run_before_go`; the owned,
  unchanged run rule returns its `run_before`; a supported target field is
  restored by `field_go`. Includes patch append composition and other-field
  read preservation, usable by the remaining set proofs.
- `order-bounds.bend`: every order operation preserves the per-screen done
  cap, independently of stack/order correspondence; world induction proves
  `order_within_cap`. `find` proves returned items belong to the query screen.
- `member-decision.bend`: exact non-Put member decision in terms of
  `toggler_is` and `toggler_after`.
- `member-avoid.bend`: updates of other members preserve a queried membership;
  Keep/Skip of the queried member does too; lifts through set accumulation,
  field accumulation, patch application and sessions. The two preservation
  laws hold even without using their `shaped` premise.

The remaining three set laws need additional facts: an owned toggler occurs
in `touched_members`, setting its membership reaches `member_before`, the
skipped flag is the existential skip over touched members, and distinct set
results keep the order required by `ordered_merge`.

The remaining eight world laws still need the reachable-world invariant
outlined above. `order-bounds.bend` does not establish correspondence,
index uniqueness or world-clock freshness.

## Continuation after 383879a3

Two more laws check: `origin_reverts_own_member` and
`origin_skipped_set_field_is_exact`. The full gate exits 1 with 9 TODOs and
no proof error. No counterexample was found. Frozen files and scripts are
unchanged.

New checked helpers:

- `set-shape.bend` proves that every reachable set value has distinct members.
  It covers edits, undo, redo and undo by origin with any supplied set list.
  Recorded before and after values keep the same shape.
- `member-candidates.bend` gives exact membership of `touched_members`, including
  the reversed entry list. An owned toggler supplies both a member candidate
  and a supported field candidate.
- `member-restore.bend` equates `member_start` with `member_before_go`, proves
  the owned and unchanged member verdict, and proves that set accumulation
  and field patch application restore that membership. A false `changed` flag
  is accompanied by a proof that the result still equals the initial set.
- `member-skipped.bend` gives the exact skip verdict and accumulator flag.
  It proves that the existential skip over touched candidates equals the
  existential skip over `named_members`. The final exact-skip law needs no
  shape premise.

`origin_set_keeps_order` remains open. Reuse the shape invariant and prove
that each touched member is processed once, so a current member cannot be
removed and then appended. The eight open world laws are unchanged.

## Continuation after ec5562b3

`no_redo_after_new_step` now checks for every cap. The full gate exits 1
with 8 TODOs and no proof error. No counterexample was found.

- `world-clock.bend` proves that every entry on every reachable screen has
  an index below the world clock. It covers all host events, including
  screen replacement, settlement, and origin undo. Duplicate screen keys
  require no extra premise.
- `world-zero.bend` proves that at cap zero both order lists remain empty.
  It covers arbitrary screen stacks and all host events.
- `new-step.bend` proves that an empty diff implies equal field values,
  then uses the law's `records` premise to prove a push. At positive cap,
  clock freshness makes the new index differ from the old head index, so
  `record_step` empties redo.

The remaining world laws still need stack/order correspondence and index
uniqueness. The clock invariant supplies the freshness part of that proof.

## Continuation after 57b5c0f5

`origin_set_keeps_order` now checks. All origin laws are proved. The full
gate exits 1 with 7 TODOs and no proof error. No counterexample was found.

`set-order.bend` proves `ordered_merge` through removal, fresh-member append,
set accumulation, field patches, and sessions. Its accumulation invariant
states that every unprocessed member still has its original membership.
`touched_members` is distinct, so an original member cannot be removed and
then appended. Setters also cover an absent field and duplicate UI slots.

The seven remaining laws are the two stack/order correspondences, index
uniqueness, time order, the two command-consumption laws, and restore enabling
redo. `world-clock.bend` and `world-zero.bend` supply clock freshness and the
zero-cap case. No stack/order correspondence helper exists yet.

## Continuation after dbbcc88b

`indexes_unique_per_screen` now checks. The full gate exits 1 with 6 TODOs
and no proof error. No law has been rejected or weakened. No counterexample
was found. This is a clean long-proof checkpoint, not a completed proof.

- `indexes.bend` proves distinct indexes within each stack and disjoint
  indexes between the two stacks. It covers pushes, bounded takes, undo,
  redo and origin filtering. `append_distinct` converts that invariant to
  the law's concatenated-index statement. New pushes use clock freshness.
- `world-indexes.bend` lifts the stack invariant through screen lookup,
  replacement, settlement, and every world event. It works with duplicate
  screen keys. Its world induction carries the checked clock invariant.

The remaining six laws have no `def Laws.*` yet:

- `order_done_matches_stacks`
- `order_undone_matches_stacks`
- `order_keeps_time_order`
- `cmd_z_consumes_newest_item`
- `cmd_shift_z_consumes_newest_item`
- `undo_restore_enables_redo`

The stack/order correspondence is still open. The checked clock and index
invariants can now supply freshness, uniqueness and stack disjointness.
One possible next structure is induction over reversed world-event lists.
For an event on screen `s` and a queried key `k`, recursive calls on the
same shorter log can supply correspondence at both keys. That avoids a
reusable function hypothesis, which Bend cannot copy. This remains a plan.
Do not require unique initial screen keys. The six open laws have no
counterexamples and have not been classified as false or unprovable.


## Fleet restart handoff after ceb124d3

Stopped at the operator's restart order. Proven: 37 of 43. Open: 6.
No new law was completed. No counterexample was found. The frozen files and
`scripts/` are unchanged. No Bend process remains from this session.

New checked helper: `order-projection.bend`.

- `self` and `other` give the projection of one prepended order item.
- `take_zero` gives the empty result of a zero-length take.
- `bound_self` equates the projection of `bound_go(items, screen, room)`
  with `take(items_of(items, screen), room)`. It includes room zero.

The helper is not yet imported by `PROOF.bend`. Its last check exited 1
with 43 open claims and no proof error. This count is expected when the
helper imports `LAWS.bend` without the definitions in `PROOF.bend`.
The full proof still has the same 37 definitions and 6 open claims.

### Last checks

The last full gate ran before the new helper was added. From `agent-undo/`:

```sh
export PATH=$HOME/.bend/bin:$PATH BEND_NO_TELEMETRY=1 TMPDIR=/mnt/ssd/tmp
systemd-run --user --scope --quiet -p MemoryMax=8G bend PROOF.bend
```

Exact output, exit 1:

```text
SOME PROOFS FAIL
Error: 6 TODOs found.
The code is incomplete, and not a valid proof yet.
```

The last Bend run checked the helper from the repository root:

```sh
export PATH=$HOME/.bend/bin:$PATH BEND_NO_TELEMETRY=1 TMPDIR=/mnt/ssd/tmp
systemd-run --user --scope --quiet -p MemoryMax=8G bend agent-undo/proof/order-projection.bend
```

Exact output, exit 1:

```text
SOME PROOFS FAIL
Error: 43 TODOs found.
The code is incomplete, and not a valid proof yet.
```

No Bend run was started after the restart order. The systemd user bus needs
sandbox escalation in this environment. The approved capped command works.
Fleet memory is unavailable, and `aux context` stops because gondr is absent.
Neither tool is needed for the proof checks.

### What each open law needs

| Open law | Remaining proof work |
| --- | --- |
| `order_done_matches_stacks` | Establish reachable done correspondence through every world event. Use `bound_self` for eviction. Prove projection through removal, origin filtering, screen replacement and settlement. |
| `order_undone_matches_stacks` | Establish reachable undone correspondence together with done correspondence. Cover clearing on a new push, settlement, reset and origin undo. |
| `order_keeps_time_order` | Prove that each event keeps a sublist or adds one fresh item on top. Transfers need absence in the destination list. The checked clock and stack-disjointness facts can supply freshness once correspondence is available. |
| `cmd_z_consumes_newest_item` | Use correspondence to show that the order head names the target stack head. Use uniqueness to show that removing that item leaves exactly the order tail. Cover restore, barrier and conflict. |
| `cmd_shift_z_consumes_newest_item` | Use undone correspondence to identify the redo head. Show that both restore and rejected redo remove exactly that order item. |
| `undo_restore_enables_redo` | Use done correspondence to show that `find_item` succeeds for the target entry. A restore grows the undone stack, so `after_undo` prepends that item to the undone order. |

Induction on reversed world-event lists remains a possible structure. Two
recursive calls on the shorter log can supply correspondence for the event's
screen and the queried screen. This structure has not been implemented.
Do not assume distinct initial screen keys.

A small language check confirmed that an erased dependent function argument
cannot be used twice either. The scratch file `erased-check.bend` was removed.
Do not attempt to copy a universal function hypothesis with an erased binder.

### Checkpoint contents and uncommitted files

This checkpoint adds `proof/order-projection.bend` and updates this handoff.
`PROOF.bend` is unchanged. The supplied `agent-undo/BRIEF-prove.md` remains
untracked and is excluded from the commit. No proof changes are left
uncommitted. No push, delegation or worktree operation was performed.

## Resumed proof helpers for JOS-13

Resumed from `09dfdc74`. Proven: 37 of 43. Open: 6. No counterexample.
All new helpers are imported by `PROOF.bend`. The full gate exits 1 with
exactly 6 TODOs and no proof error:

```text
SOME PROOFS FAIL
Error: 6 TODOs found.
The code is incomplete, and not a valid proof yet.
```

Command from the repository root:

```sh
export PATH=$HOME/.bend/bin:$PATH BEND_NO_TELEMETRY=1 TMPDIR=/mnt/ssd/tmp
systemd-run --user --scope --quiet -p MemoryMax=8G -p CPUQuota=100% bend agent-undo/PROOF.bend -- +RTS --threads 1
```

The CLI separator `--` is required before the runtime arguments. Direct
`--threads 1`, including after `+RTS` without the separator, is rejected.
No binary was built. The checker also has a one-core CPU quota.

Checked additions:

- `world-projection.bend`: reusable `Views` of done and undone indexes;
  lookup keys; first-match replacement and clearing; the common host-update
  correspondence theorem; same-screen and other-screen cases. No distinct-key
  premise was added.
- `order-projection.bend`: order-item membership equals index membership in
  its screen projection; head lookup; exact head removal when its index is
  absent from the tail; empty projection after a screen reset.
- `order-local.bend`: correspondence through quiet steps, resets, bounded
  pushes, and all observed steps at positive cap. Push detection uses the
  existing checked clock-freshness theorem.
- `order-press.bend`: exact summary-based order transitions for successful
  and rejected undo and redo, plus their per-screen correspondence facts.
  These lemmas assume that the stack and global order name the same head.
- `order-origin.bend`: selecting surviving indexes from a distinct stack
  gives exactly its filtered indexes; survivor filtering commutes with
  per-screen projection; origin undo's done indexes equal the filtered
  stack; the sweep's first-match lookup and collected indexes agree.

Remaining connections:

- Lift the local lemmas through reachable worlds. Reversed-event induction
  can obtain correspondence for both the event's target and the queried key.
- Connect actual undo and redo results to the canonical stacks and order
  transitions in `order-press.bend`. Derive head agreement and tail absence
  from target correspondence and `world-indexes.bend`.
- Finish origin undo correspondence with the checked sweep and survivor
  lemmas. The cap-zero case needs empty reachable stacks as well as the
  checked empty order theorem.
- Use correspondence for both command-consumption laws and restore enabling
  redo. Time order still needs the sublist and fresh-head proof.

The six open law names remain those listed in `Open laws`. Frozen files and
scripts are unchanged. Only the supplied brief is excluded from this checkpoint.


## Done correspondence law completed

`order_done_matches_stacks` checks. Proven: 38 of 43. Open: 5.
The full gate exits 1 with exactly 5 TODOs and no proof error. No
counterexample was found. Frozen files and scripts are unchanged.

`world-correspondence.bend` proves reachable correspondence for both index
lists. It uses reversed-event induction to obtain the invariant at the
queried key and the event's target key. The existing clock and index
invariants establish fresh pushes, distinct tails and disjoint stacks.
Actual undo and redo results are connected to the canonical transitions.
`order-origin.bend` now completes the sweep and survivor-filter connection.
`zero-stacks.bend` proves that every reachable screen stack is empty at cap
zero, and combines that result with `world-zero.bend`.

The undone correspondence helper already checks in the same imported module.
Its top-level law has not yet been added. The remaining command laws can use
this invariant to identify the selected stack head. Time order remains open.


## Undone correspondence law completed

`order_undone_matches_stacks` checks. Proven: 39 of 43. Open: 4.
The full gate exits 1 with exactly 4 TODOs and no proof error. No
counterexample was found. Frozen files and scripts are unchanged.
Both stack/order correspondence laws now use the checked reachable invariant.


## Cmd-Z consumption law completed

`cmd_z_consumes_newest_item` checks. Proven: 40 of 43. Open: 3.
The full gate exits 1 with exactly 3 TODOs and no proof error.
`world-commands.bend` derives an exact world-order result from correspondence
and stack uniqueness. It covers both command directions, successful restores,
barriers and conflicts. At cap zero, a nonempty order premise is impossible.
The Cmd-Shift-Z consumption helper already checks; its law is not yet added.
No counterexample was found. Frozen files and scripts are unchanged.


## Cmd-Shift-Z consumption law completed

`cmd_shift_z_consumes_newest_item` checks. Proven: 41 of 43. Open: 2.
The full gate exits 1 with exactly 2 TODOs and no proof error.
Both consumption laws now use the exact world-command result theorem.
No counterexample was found. Frozen files and scripts are unchanged.


## Restore enabling redo law completed

`undo_restore_enables_redo` checks. Proven: 42 of 43. Open: 1.
The full gate exits 1 with exactly 1 TODO and no proof error.
`world-commands.bend` connects the restore premise to the exact undo result:
the restored item becomes the head of the undone order. A target cannot
exist at cap zero. No counterexample was found. Frozen files and scripts
are unchanged.

Only `order_keeps_time_order` remains. The exact world-command theorem
supplies the undo and redo transitions. The remaining proof needs sublist
preservation for resets, origin filtering and bounds, plus destination
freshness for pushes and transfers. Correspondence, world clock freshness
and disjoint stack indexes already check.


## Final proof checkpoint for JOS-13

`order_keeps_time_order` checks. Proven: 43 of 43. Open: 0.
All six laws open at `09dfdc74` are now proved. No counterexample was found.
No frozen file or script changed. No law was weakened.

`time-lists.bend` proves that dropping screens, filtering survivors and
bounding per-screen lists keep a sublist. It covers duplicate order items.
It also proves that a fresh head followed by a sublist keeps time order.
`world-time.bend` applies those facts to every host event. The checked clock
invariant makes a newly recorded index fresh. The checked correspondence and
disjoint-stack invariants make each undo or redo transfer fresh in its
destination list. Cap zero uses the checked empty-order invariant.

Exact final gate command from the repository root:

```sh
export PATH=$HOME/.bend/bin:$PATH BEND_NO_TELEMETRY=1 TMPDIR=/mnt/ssd/tmp
systemd-run --user --scope --quiet -p MemoryMax=8G -p CPUQuota=100% bend agent-undo/PROOF.bend -- +RTS --threads 1
```

Exact output, exit 0:

```text
ALL PROOFS CHECK
Use --verdict for mathematical validity.
```

Final source checks confirm:

- `LAWS.bend` has 43 laws. `PROOF.bend` has 43 `def Laws.*` definitions.
  Their names match exactly, with no duplicate proof name.
- `Kernel.bend`, `LAWS.bend`, `INTENT.md`, `LAWS-READING.md` and every frozen
  script match `agent-undo/spec-frozen-1` byte for byte.
- Proof sources contain no forbidden proof marker or law declaration.

No native code or differential binding was changed. Mathematical validity
through `--verdict` was not attempted, as the brief requires.
Only the supplied `agent-undo/BRIEF-prove.md` remains untracked and is
excluded from this checkpoint. No push, delegation, worktree, installation,
update or publication was performed. No Bend process or scratch file remains
from this session.
