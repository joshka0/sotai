# Agent surface undo: reading of the candidate model

Status: **candidate for cross-family review**, 2026-11-16, revised after the
answers in `INTENT.md` ("Answers 2026-11-16"). Not approved, not frozen, not
proven, and not a binding oracle. `LAWS.bend` holds 43 open claims and no
proofs. The source of the rules is `INTENT.md` in this folder. The
native modules are `web/src/app/fk/agentSurface/undo.pure.ts` and
`web/src/app/fk/agentSurface/screens.pure.ts`.

## Files

| File | Content |
| --- | --- |
| `Kernel.bend` | Reference definitions with the native inputs and outputs, and a host model that defines the reachable states. Imports only Base. |
| `LAWS.bend` | 43 open claims, and the vocabulary they use. Imports `Kernel.bend`. |
| `scripts/check-closed.bend` | 67 concrete instances of the laws and rules (`c_*`) and 9 premise checks (`p_*`), each closed by `{==}`. |

## Encoding

- **Order of lists.** Every list of entries (`done`, `undone`) and of order
  items is **newest first**. The native arrays are oldest first; the harness
  reverses them.
- **Tokens.** Field names, tags, effects, set members, log indexes and screen
  keys are `Nat` tokens compared by equality.
- **Values.** `Value` is `Tok{token}` (any JSON value, one token per
  canonical-JSON class) or `Arr{members}` (an array of strings, for a field
  named in `sets`; compared in order, as canonical JSON does). There is no
  absent value: UI states are total (decided Q3). The harness encodes each
  field always with one of `Tok` and `Arr`, so the two never meet in a
  comparison. A `sets` field holds an array of distinct strings (decided Q6);
  the set laws take this as the premise `sets_ok`.
- **UI state.** A list of `Slot{field, value}`. `lookup` reads the first slot
  that names a field. A field outside the state is outside the domain; it
  reads as `Arr{[]}`, as the native `?? []` does for a set field. The host
  keeps every state total: an edit of a field the state does not hold changes
  nothing (`set_slot`), so every reachable state holds exactly the fields of
  its start state, and no reachable entry records any other field. Native
  records have no duplicate keys; the model tolerates them by
  first-occurrence reads.
- **Entries.** The native `before` and `after` records are joined into one
  list of `Change{field, before, after}`, in the native key order: the fields
  of the step's `before`, then new fields of its `after`.
- **Effects.** `Step.effects` is a list of tokens; only emptiness matters.
- **Cap.** `MAX_UNDO` is the parameter `cap` of `observe_step`, `redo`,
  `record_step` and `after_press`. The harness passes `MAX_UNDO() = 100`. The
  laws hold for every `cap`, so a reviewer can check them with `cap` 1 or 2.
  `cap = 0` is outside the native domain (`slice(-0)` keeps every entry).
- **Outcomes.** `Restore{entry, patch}`, `Barrier{entry}`,
  `Conflict{entry, fields}`, `Nothing{}`, as in the native union. A patch is a
  slot list in native key order.

## Definitions

| Definition | Native | Reading |
| --- | --- | --- |
| `diff(before, after)` | part of `observeStep` | The fields whose value differs, with both values, each field once. |
| `observe_step(cap, stack, step)` | `observeStep` | A `system` step returns the stack. A person or agent step with an effect pushes a barrier with no changes. Otherwise a step with changes pushes a local entry with `diff`; a step with none returns the stack. A push keeps the newest `cap` entries and empties `undone`. |
| `undo(stack, current)` | `undo` | Pops the newest `done` entry. Barrier: `Barrier`, not to `undone`. Local entry whose every field holds its `after`: `Restore` with the `before` values, entry to `undone`. Else: `Conflict` with the mismatched fields, not to `undone`. Empty: `Nothing`, stack unchanged. |
| `redo(cap, stack, current)` | `redo` | The mirror on `undone`: compares with `before`, restores `after`, and a restored entry goes back on `done`, bounded by `cap`. |
| `undo_origin(stack, o, current, sets)` | `undoOrigin` | With no entry of `o` in `done`: the stack as it was, a null patch, zero counts. Else every entry of `o` leaves `done`, `undone` empties, and each field that a removed entry changed gets the run rule below. `undone` counts the removed local entries, `kept` the removed barriers. |
| `run_rule`, `run_start` | `rule` in `undoOrigin` | Over the entries that changed the field, newest first: none, or the newest is of another origin, gives keep. The newest is of `o` but the current value is not its `after`: skip. Else put back the `before` of the oldest entry of the run of `o` entries. The run ends at an entry of another origin, or at an entry whose `after` differs from the `before` of the next newer entry of the run: a data reply changed the value in between (decided Q8). |
| `member_rule`, `member_start`, `set_go` | the `sets` branch | The same rule, run end included, for each member of a set field that a removed entry moved in or out, membership being the value. The result keeps the current order of members that stay and appends members that come back, without duplicates. A set field is patched only when its membership changed; it is named in `skipped` when any member skips. |
| `record_step(cap, order, screen, before, after)` | `recordStep` | `after.done = 0` and (`before.done > 0` or `undone` shrank): drop every item of the screen from both lists. Else a new non-null `last` with `after.undone = 0`: push `{screen, last}` on the order's `done` (bounded per screen by `cap`) and empty its `undone`. Else the order unchanged. |
| `next_screen(order, redo)` | `nextScreen` | The screen of the newest item of `done` (or of `undone` for redo), or `None`. |
| `after_press(cap, order, screen, redo, before, after)` | `afterPress` | Undo: when `done` shrank, the item `{screen, before.last}` leaves `done` and goes to `undone` only if the screen's `undone` grew. Redo: when `undone` shrank, a moved `last` moves the item `{screen, after.last}` back to `done`; otherwise the newest redo item of the screen is dropped. |
| `after_origin_undo(order, remaining)` | `afterOriginUndo` | Keeps the `done` items whose index the screen still holds, in order; empties `undone`. |
| `bounded(cap, screen, items)` | `bounded` | Keeps the newest `cap` items of the screen, drops its older ones, and keeps other screens' items. |

### Host model (not native code)

The host model defines the reachable states that the laws quantify over. A
reviewer must check that it matches how the app uses the native functions.

- `Session{ui, stack, clock}` and `play(events, cap, start(ui0))`: one screen.
  `Act{origin, tag, edits, effects}` is a step from the current UI to
  `apply(edits, ui)`, with log index `clock`, then `clock + 1`. A `System` act
  is a data reply. An edit of a field the UI does not hold is ignored (Q3).
  `PressUndo` and `PressRedo` call `undo` or `redo` and apply a `Restore`
  patch to the UI (the host sends it as a `system` step, which makes no entry
  and takes no index here). `UndoBy{origin, sets}` calls `undo_origin` and
  applies its patch. `Reset` replaces the stack (`done` and `undone`) with an
  empty one (decided Q9).
- `World{screens, order, clock}` and `play_world(events, cap,
  fresh_world(screens))`: several screens under one order, all stacks empty at
  the start. `WAct` on screen `k` observes the step and calls `record_step`
  with the summaries before and after. `WReset{k}` empties the stack and calls
  `record_step`. `WUndo` and `WRedo` press on `next_screen` and call
  `after_press`. After each of these host updates on screen `k`, `settle`
  does what the root's `withHost` does (`web/src/app/fk/root/agentHost.ts`):
  when the new order's `undone` is empty, every screen but `k` gets an empty
  `undone` stack (decided Q4). This holds for a data reply too, because the
  root feeds it through the same path. `WUndoBy` mirrors `agentUndo`:
  `undo_origin` runs on every screen (a screen without an entry of the origin
  is unchanged), `after_origin_undo` takes each screen's surviving `done`
  indexes, and every screen's `undone` stack empties with the order's
  `undone` (decided Q11), on the agent-steps path and on the fallback path
  alike. The root's `host.stage` condition is not modelled. An event on an unknown screen changes nothing. Indexes come
  from one world clock, so they are unique within a screen.
- `summarize(stack)` is `{done count, undone count, index of the newest done
  entry}`.

## Laws

Valid-state premise: every law about a log quantifies over all event lists
from a start state (`run`, `wrun`), so it speaks only of reachable states. The
function-level laws on `observe_step`, `undo` and `redo` hold for every
stack; the two "names only" laws need an entry that names each field once,
which `diff` guarantees.

### observeStep

- `system_step_is_ignored`: a `system` step returns the stack unchanged,
  whatever it changed or started.
- `quiet_step_is_ignored`: a person or agent step with no effect and no
  changed field returns the stack unchanged.
- `effect_step_pushes_barrier`: a person or agent step with an effect pushes a
  barrier with no fields, keeps the newest `cap` entries, and empties
  `undone`. (Progress.)
- `changing_step_pushes_local`: a person or agent step with no effect that
  changed some field pushes a local entry of its `diff`, keeps the newest
  `cap` entries, and empties `undone`. (Progress.)
- `diff_records_each_field`: for every field, `diff` records it exactly when
  its value differs, with its value before and after.
- `diff_names_each_field_once`: `diff` names a field at most once.

### undo and redo

- `undo_on_empty_does_nothing`: empty `done` gives `Nothing` and the same
  stack.
- `undo_barrier_drops_entry`: a barrier on top gives `Barrier`, leaves `done`,
  and does not go to `undone`.
- `undo_untouched_restores`: a local entry whose fields all hold their
  `after` gives `Restore` with the `before` values and moves to `undone`.
  (Progress.)
- `undo_touched_drops_entry`: if a recorded field no longer holds its
  `after`, the entry leaves `done` and does not go to `undone`.
- `undo_touched_names_field`: that field is named in the `Conflict`.
- `undo_conflict_names_only_touched_fields`: a field named in a `Conflict` is
  a recorded field that no longer holds its `after`.
- `redo_on_empty_does_nothing`, `redo_untouched_restores`,
  `redo_touched_drops_entry`, `redo_touched_names_field`,
  `redo_conflict_names_only_touched_fields`: the same five facts for redo,
  with `before` and `after` swapped, and the restored entry back on `done`
  bounded by `cap`.

### One screen over a log

- `session_done_within_cap`: in every reachable state, `done` holds at most
  `cap` entries.
- `undo_redo_round_trip`: if Cmd-Z would restore, then Cmd-Z and Cmd-Shift-Z
  give back the same UI, stack and clock. (Progress.)
- `data_reply_blocks_restore`: if the newest entry recorded field `f`, and a
  data reply then sets `f` to a value other than the entry's `after`, Cmd-Z
  leaves the UI as the reply left it.

### undoOrigin

- `origin_absent_changes_nothing`: with no entry of the origin in `done`, the
  result is the same stack (redo kept), a null patch and zero counts.
- `origin_removes_its_entries`: otherwise `done` keeps exactly the other
  origins' entries, in order, and `undone` is empty.
- `origin_counts_removed_entries`: `undone` is the number of removed local
  entries and `kept` the number of removed barriers.
- `origin_reverts_own_field`: for a field not in `sets`, if the newest entry
  that changed it is of the origin and the field still holds that entry's
  `after`, the field gets the `before` of the oldest entry of the origin's
  run (`run_before`). `run_before` walks `done` newest first and ends the run
  at an entry of another origin, or at an entry whose `after` is not the
  `before` of the next newer entry of the run (decided Q8). (Progress.)
- `origin_keeps_field_it_does_not_own`: for a field not in `sets`, if the
  newest entry that changed it is not of the origin (or none did), the field
  keeps its value.
- `origin_skips_changed_field`: if the newest entry that changed it is of the
  origin but the value changed since, the field keeps its value.
- `origin_skipped_field_is_exact`: a field not in `sets` is in `skipped`
  exactly when the newest entry that changed it is of the origin and the
  field no longer holds that entry's `after`. A restored field is not in
  `skipped`. It replaces `origin_names_skipped_field`, which stated only the
  "if" half (review F2).
- `origin_reverts_own_member`, `origin_keeps_member_it_does_not_own`,
  `origin_skips_changed_member`: the same three facts per member of a field
  in `sets`, membership being the value; the run ends the same way per
  member (`member_before`, decided Q8).
- `origin_skipped_set_field_is_exact`: a field in `sets` is in `skipped`
  exactly when some member (`some_member_skips` over the members that any
  change of the field names) was last moved by the origin and its membership
  is no longer what that move left. It replaces
  `origin_names_skipped_set_field` (review F2).
- Premise of the set laws: every value written to a set field is an array of
  distinct strings (`sets_ok`, decided Q6).
- `origin_set_keeps_order`: a set field after the undo is its earlier
  members less some, in their order, then new members at the end, with no
  duplicates.

### One order across screens

- `order_done_matches_stacks`: for every screen, the order's `done` items of
  that screen are exactly that screen's `done` indexes, in the same order.
- `order_undone_matches_stacks`: for every screen, the order's `undone` items
  of that screen are exactly that screen's `undone` indexes, in the same
  order. It replaces `order_redo_is_top_of_stack` (a prefix claim), because
  every screen's `undone` stack now empties with the order's (decided Q4
  and Q11).
- `indexes_unique_per_screen`: a screen's `done` and `undone` indexes are
  distinct.
- `order_within_cap`: the order holds at most `cap` `done` items per screen.
- `no_redo_after_new_step`: after a person or agent step that changed a field
  or started an effect on any screen, Cmd-Shift-Z has no target.
- `order_keeps_time_order`: after any event in a reachable world, each of the
  order's two lists (`done` and `undone`) is the previous list less some
  items, in their order, with at most one item that the list did not hold
  before, on top (`keeps_time_order`). This is the order's meaning across
  screens: each list is newest first by the time each item last moved onto
  it (a push or a successful redo for `done`, a restoring Cmd-Z for
  `undone`). Together with `order_done_matches_stacks` and
  `order_undone_matches_stacks`, which force the moved item to be in the
  list, it puts that item on top. It replaces `push_heads_order_done`
  (review F1, a push only) and `origin_undo_keeps_order` (a sublist after
  undo by origin, which follows from this law, `origin_removes_its_entries`
  and `order_done_matches_stacks`), and closes review F3 (a redo). The law
  states the order step by step because the model has no time of the last
  move: an absolute "sorted by move time" form would need a move counter in
  the host model, which is a definition change.
- `origin_undo_clears_redo`: after undo by origin, Cmd-Shift-Z has no target.
- `cmd_z_consumes_newest_item`: if the newest `done` item is `{k, i}`, Cmd-Z
  removes exactly it from `done`. (Progress.)
- `cmd_shift_z_consumes_newest_item`: if the newest `undone` item is `{k,
  i}`, Cmd-Shift-Z removes exactly it from `undone`. (Progress.)
- `undo_restore_enables_redo`: if Cmd-Z goes to screen `k` and restores
  there, the next Cmd-Shift-Z goes to `k`. (Progress.)
- `reset_keeps_other_screens`: a scope reset on screen `k` leaves every other
  screen's items in both lists unchanged.

A kernel that rejects every step fails `changing_step_pushes_local` and
`effect_step_pushes_barrier`. One that never restores fails
`undo_untouched_restores`, `redo_untouched_restores` and
`undo_redo_round_trip`. One whose undo by origin does nothing fails
`origin_reverts_own_field` and `origin_reverts_own_member`. An order that
never moves fails the last three progress laws.

## Rule map

| INTENT rule | Laws |
| --- | --- |
| 1. A `system` step makes no entry and changes nothing | `system_step_is_ignored` |
| 2. An entry only for a changed field or an effect; per-field before and after; a barrier records no fields | `quiet_step_is_ignored`, `effect_step_pushes_barrier`, `changing_step_pushes_local`, `diff_records_each_field`, `diff_names_each_field_once` |
| 3. A new entry goes on top, empties `undone`; `done` keeps the newest `MAX_UNDO` | `effect_step_pushes_barrier`, `changing_step_pushes_local` (`take(cap, entry <> done)`), `session_done_within_cap` |
| 4. Undo: nothing, barrier, restore, conflict | `undo_on_empty_does_nothing`, `undo_barrier_drops_entry`, `undo_untouched_restores`, `undo_touched_drops_entry`, `undo_touched_names_field`, `undo_conflict_names_only_touched_fields` |
| 5. Redo mirrors undo; bounded; a restore makes no entry; a redone item goes back on top of the order | `order_keeps_time_order`, `redo_on_empty_does_nothing`, `redo_untouched_restores`, `redo_touched_drops_entry`, `redo_touched_names_field`, `redo_conflict_names_only_touched_fields`, `undo_redo_round_trip`; the host applies a patch as a `system` step, which `system_step_is_ignored` covers |
| 6. Undo by origin: absent origin, removal and counts, run rule, sets per member, order of members | `origin_absent_changes_nothing`, `origin_removes_its_entries`, `origin_counts_removed_entries`, `origin_reverts_own_field`, `origin_keeps_field_it_does_not_own`, `origin_skips_changed_field`, `origin_skipped_field_is_exact`, `origin_reverts_own_member`, `origin_keeps_member_it_does_not_own`, `origin_skips_changed_member`, `origin_skipped_set_field_is_exact`, `origin_set_keeps_order`; closed cases `c_origin_restored_field_not_skipped`, `c_origin_skipped_is_exact` |
| 7. Each screen has its own stack; items `{screen, index}` with a unique index | `indexes_unique_per_screen`, `order_done_matches_stacks` |
| 8. Record a push (also at a full stack); a reset drops only that screen's items and empties its `done` and `undone` (Q9) | `order_keeps_time_order`, `order_done_matches_stacks`, `order_undone_matches_stacks`, `order_within_cap`, `no_redo_after_new_step`, `reset_keeps_other_screens`; closed cases `c_review_f1_push_on_top`, `c_order_keeps_time_order_evicts`, `c_full_stack_push_is_recorded`, `c_reset_keeps_other_screens`, `c_reset_clears_redo` |
| 9. Cmd-Z and Cmd-Shift-Z go to the newest item's screen; null when empty | `order_keeps_time_order` with `cmd_z_consumes_newest_item`, `cmd_shift_z_consumes_newest_item`, `undo_restore_enables_redo`; closed cases `c_cmd_z_goes_to_newest_screen`, `c_review_f1_push_on_top`, `c_review_f3_redo_on_top` |
| 10. After a press: restore moves the item; barrier or conflict drops it; a rejected redo drops the newest redo item | `order_keeps_time_order`, `cmd_z_consumes_newest_item`, `cmd_shift_z_consumes_newest_item`, `undo_restore_enables_redo`, `order_done_matches_stacks`, `order_undone_matches_stacks`; closed cases `c_conflict_drops_item`, `c_rejected_redo_drops_item`, `c_order_keeps_time_order_redo` |
| 11. After undo by origin: `done` keeps the surviving items in order; `undone` empties | `order_keeps_time_order`, `origin_undo_clears_redo`, `order_done_matches_stacks`, `order_undone_matches_stacks`; closed cases `c_origin_undo_clears_every_redo_stack`, `c_origin_undo_fallback_clears_redo` |
| Never: an undo restores a field a data reply changed since | `data_reply_blocks_restore`, `undo_touched_drops_entry`, `undo_touched_names_field` |
| Never: undo by the agent reverts the person's change, or the agent's change survives with no later person change and the agent's value still there | `origin_keeps_field_it_does_not_own`, `origin_keeps_member_it_does_not_own` (first half); `origin_reverts_own_field`, `origin_reverts_own_member` (second half) |
| Never: redo after a new step on any screen | `no_redo_after_new_step`, `changing_step_pushes_local`, `effect_step_pushes_barrier` (`undone` empty) |
| Never: the order and the stacks disagree | `order_done_matches_stacks`, `order_undone_matches_stacks`, `indexes_unique_per_screen`; closed case `c_step_clears_other_undone` |

## Decided

Each item cites the answer in `INTENT.md`, section "Answers 2026-11-16".

- **Q1 `MAX_UNDO`.** The bound is the parameter `cap`; every law holds for
  every `cap` ≥ 1, and the native 100 is one value of it.
- **Q2 Rejected redo.** `after_press` runs through real screen stacks in the
  world model. `cmd_shift_z_consumes_newest_item` and
  `c_rejected_redo_drops_item` cover it.
- **Q3 Total UI states.** `Value` has no absent case. The host ignores an edit
  of a field the state does not hold (`c_edit_outside_state_is_ignored`).
- **Q4 Redo stacks of other screens.** The world model clears every other
  screen's `undone` stack when a host update leaves the order's `undone`
  empty, as the root's `withHost` does. `order_undone_matches_stacks`
  replaces `order_redo_is_top_of_stack`; closed cases
  `c_step_clears_other_undone`, `c_order_undone_matches_stacks_1`,
  `c_order_undone_matches_stacks_2`.
- **Q5 Order of set members outside `undoOrigin`.** `observeStep`, `undo` and
  `redo` compare whole values in order; only `undo_origin` treats a `sets`
  field as unordered.
- **Q6 Set field domain.** A `sets` field holds an array of distinct strings.
  The set laws keep `sets_ok` as their premise.
- **Q7 A patch that changes nothing.** A whole-value patch may put back an
  equal value; a set field is patched only when membership changes.
- **Q8 A data reply inside an origin's run.** The run ends where an entry's
  `after` differs from the `before` of the next newer entry of the run, for
  whole values and per set member (`run_start`, `member_start`;
  `run_before`, `member_before`). Closed cases mirror native U13
  (`c_origin_run_ends_at_data_reply`, agent 10→11, reply 11→15, agent
  15→16 puts back 15; it replaces `c_origin_run_spans_data_reply`) and U14
  (`c_origin_member_run_ends_at_data_reply`). Native: c1469fa3.
- **Q9 Scope reset.** A reset empties both `done` and `undone` of that screen
  (`c_reset_clears_redo`).
- **Q10 Barrier on redo.** Unreachable; no law.
- **Q11 Redo stacks after undo by origin.** After undo by origin, every
  screen's `undone` stack empties with the order's `undone`, on the
  agent-steps path and on the fallback path (`world_undo_by`). The model had
  shown a screen keeping a redo entry with no item; the app now does option
  (a). `order_undone_matches_stacks` stays as written. Closed cases
  `c_origin_undo_clears_every_redo_stack` (with
  `p_origin_undo_clears_every_redo_stack`, which shows screen 1 held a redo
  entry before) and `c_origin_undo_fallback_clears_redo`. Native: bd7b613e.

## Review note

Codex reviewed the model at 05a4b8f7
(`/share/effect-folio/malleable/review-agent-undo-spec.md`). It found no
definition mismatch and two law gaps. Each gap had a second kernel that
satisfies all 43 laws of that time:

- **F1, order across screens.** A `record_push` that inserts the new item
  before the screen's first item keeps every per-screen projection, so no
  law told it apart; Cmd-Z then goes to the older screen. Round 1 closed it
  with `push_heads_order_done`; it is now covered by
  `order_keeps_time_order`. `c_review_f1_push_on_top` is the review's input:
  the current kernel gives `[{2, 1}, {1, 0}]` and Cmd-Z restores screen 2;
  the second kernel gives `[{1, 0}, {2, 1}]`.
- **F2, exact `skipped`.** A wrapper that also lists patched fields in
  `skipped` kept every law true. Closed by `origin_skipped_field_is_exact`
  and `origin_skipped_set_field_is_exact`, which replace the two "names"
  laws. `c_origin_restored_field_not_skipped` is the review's input:
  `skipped` is empty (the wrapper gives `[1]`). `c_origin_skipped_is_exact`
  has one restored field and one skipped set field, and `skipped` is `[2]`.

Round 2 (at 8923e8bd) confirmed F1 and F2 closed and found F3 of the same
kind as F1:

- **F3, redo across screens.** A `move_redo` that inserts the redone item
  before its screen's first item kept all 44 laws true; the next Cmd-Z then
  goes to the older screen. Instead of a second per-operation law, one law
  now states the order's meaning for every event: `order_keeps_time_order`
  replaces `push_heads_order_done` and `origin_undo_keeps_order`, so the law
  count went from 44 to 43. `c_review_f3_redo_on_top` is the review's input
  (cap 2: screen 1, screen 2, Cmd-Z, Cmd-Shift-Z gives `done` =
  `[{2, 1}, {1, 0}]` and the next Cmd-Z on screen 2);
  `c_order_keeps_time_order_rejects_f3` shows that the alternative's
  `[{1, 0}, {2, 1}]` fails the law's predicate.

No definition changed for F1, F2 or F3. The review's notes on abstractions (one
world clock, no index for a restore, no stages, a reset keeps its UI) bound
the differential binding still to be designed.

## Questions

None open.

## Validation receipt

Run from `agent-undo/` with Bend 2.0.39 on Linux, `BEND_NO_TELEMETRY=1`, one
process at a time, 2026-11-16. No native build and no binary.

- `bend Kernel.bend`: exit 0, prints `ALL PROOFS CHECK` and `Use --verdict
  for mathematical validity.` This checks the definitions only (types,
  termination); it proves no law.
- `bend LAWS.bend`: exit 1, `43 TODOs found`. These are the 43 open claims.
  No other error.
- `bend scripts/check-closed.bend`: exit 1, `43 TODOs found` and no other
  error. The script imports `LAWS.bend` for its vocabulary, so the open
  claims count as TODOs. The checker reports a failing closed case before the
  TODO count. A planted failure (the pre-Q8 answer, `Tok{10}`, in
  `c_origin_run_ends_at_data_reply`) printed `expected : K.Tok{15n}`,
  `observed : K.Tok{10n}`. So this output means that all 76 closed defs hold.
