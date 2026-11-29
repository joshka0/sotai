import Base
import ../Kernel.bend as K
import ../LAWS.bend as L

# Closed checks: concrete instances of the laws in LAWS.bend, and of the INTENT
# rules, on small states. Each def states an equality the checker must
# normalize on both sides; `{==}` closes it only when both sides compute to the
# same value. A `p_` def checks that a case's premise holds, so no case is
# vacuous. Not a proof and not the native differential gate.
#
# Fixture: field 1 holds a whole value, field 2 is a set field.

def F() -> Nat:
  1n

def S() -> Nat:
  2n

def tok(+n: Nat) -> K.Value:
  K.Tok{n}

def ui0() -> List<&2, K.Slot>:
  [K.Slot{1n, K.Tok{10n}}, K.Slot{2n, K.Arr{[103n]}}]

def sets() -> List<&2, Nat>:
  [2n]

def put(+o: K.Origin, +v: Nat) -> K.Op:
  K.Act{o, 0n, [K.Slot{1n, K.Tok{v}}], Nil{}}

def put_set(+o: K.Origin, +ms: List<&2, Nat>) -> K.Op:
  K.Act{o, 0n, [K.Slot{2n, K.Arr{ms}}], Nil{}}

def reply(+v: Nat) -> K.Op:
  K.Act{K.System{}, 0n, [K.Slot{1n, K.Tok{v}}], Nil{}}

def local(+i: Nat, +o: K.Origin, +b: Nat, +a: Nat) -> K.Entry:
  K.Entry{i, o, 0n, K.LocalStep{}, [K.Change{1n, K.Tok{b}, K.Tok{a}}]}

def barrier(+i: Nat, +o: K.Origin) -> K.Entry:
  K.Entry{i, o, 0n, K.BarrierStep{}, Nil{}}

def cur(+v: Nat) -> List<&2, K.Slot>:
  [K.Slot{1n, K.Tok{v}}, K.Slot{2n, K.Arr{[103n]}}]

# --- observeStep (rules 1-3) ------------------------------------------------

def c_system_step_is_ignored() -> {K.observe_step(2n, K.Stack{[local(0n, K.Person{}, 10n, 11n)], Nil{}}, K.Step{1n, K.System{}, 0n, cur(11n), cur(15n), [7n]}) == K.Stack{[local(0n, K.Person{}, 10n, 11n)], Nil{}} : K.Stack}:
  {==}

def c_quiet_step_is_ignored() -> {K.observe_step(2n, K.Stack{Nil{}, [local(0n, K.Agent{}, 10n, 11n)]}, K.Step{1n, K.Person{}, 0n, cur(10n), [K.Slot{2n, K.Arr{[103n]}}, K.Slot{1n, K.Tok{10n}}], Nil{}}) == K.Stack{Nil{}, [local(0n, K.Agent{}, 10n, 11n)]} : K.Stack}:
  {==}

def p_quiet_step_is_ignored() -> {L.same_values(cur(10n), [K.Slot{2n, K.Arr{[103n]}}, K.Slot{1n, K.Tok{10n}}]) == True{} : Bool}:
  {==}

# A barrier on a full stack (cap 2) drops the oldest entry and empties undone.
def c_effect_step_pushes_barrier() -> {K.observe_step(2n, K.Stack{[local(1n, K.Person{}, 11n, 12n), local(0n, K.Person{}, 10n, 11n)], [local(5n, K.Agent{}, 1n, 2n)]}, K.Step{2n, K.Agent{}, 0n, cur(12n), cur(12n), [7n]}) == K.Stack{[barrier(2n, K.Agent{}), local(1n, K.Person{}, 11n, 12n)], Nil{}} : K.Stack}:
  {==}

def c_changing_step_pushes_local() -> {K.observe_step(2n, K.Stack{Nil{}, [local(5n, K.Agent{}, 1n, 2n)]}, K.Step{3n, K.Agent{}, 4n, cur(10n), cur(11n), Nil{}}) == K.Stack{[K.Entry{3n, K.Agent{}, 4n, K.LocalStep{}, [K.Change{1n, K.Tok{10n}, K.Tok{11n}}]}], Nil{}} : K.Stack}:
  {==}

def c_diff_records_each_field() -> {L.change_at(K.diff(cur(10n), cur(11n)), 1n) == Some{K.Change{1n, K.Tok{10n}, K.Tok{11n}}} : Maybe<&2, K.Change>}:
  {==}

# UI states are total (Q3): an edit of a field the state does not hold changes
# nothing and makes no entry.
def c_edit_outside_state_is_ignored() -> {L.run(2n, ui0(), [K.Act{K.Person{}, 0n, [K.Slot{3n, K.Tok{5n}}], Nil{}}]) == K.Session{ui0(), K.Stack{Nil{}, Nil{}}, 1n} : K.Session}:
  {==}

def c_diff_records_each_field_unchanged() -> {L.change_at(K.diff(cur(10n), cur(11n)), 2n) == L.expected_change(2n, cur(10n), cur(11n)) : Maybe<&2, K.Change>}:
  {==}

def c_diff_names_each_field_once() -> {L.count_field(K.diff([K.Slot{1n, K.Tok{1n}}, K.Slot{1n, K.Tok{2n}}], [K.Slot{1n, K.Tok{3n}}]), 1n) == 1n : Nat}:
  {==}

# --- undo and redo (rules 4-5) ----------------------------------------------

def c_undo_on_empty_does_nothing() -> {K.undo(K.Stack{Nil{}, [local(0n, K.Person{}, 10n, 11n)]}, cur(10n)) == K.Pressed{K.Stack{Nil{}, [local(0n, K.Person{}, 10n, 11n)]}, K.Nothing{}} : K.Pressed}:
  {==}

def c_undo_barrier_drops_entry() -> {K.undo(K.Stack{[barrier(1n, K.Agent{}), local(0n, K.Person{}, 10n, 11n)], Nil{}}, cur(11n)) == K.Pressed{K.Stack{[local(0n, K.Person{}, 10n, 11n)], Nil{}}, K.Barrier{barrier(1n, K.Agent{})}} : K.Pressed}:
  {==}

def c_undo_untouched_restores() -> {K.undo(K.Stack{[local(1n, K.Person{}, 11n, 12n)], [local(0n, K.Agent{}, 10n, 11n)]}, cur(12n)) == K.Pressed{K.Stack{Nil{}, [local(1n, K.Person{}, 11n, 12n), local(0n, K.Agent{}, 10n, 11n)]}, K.Restore{local(1n, K.Person{}, 11n, 12n), [K.Slot{1n, K.Tok{11n}}]}} : K.Pressed}:
  {==}

def c_undo_touched_conflicts() -> {K.undo(K.Stack{[local(1n, K.Person{}, 11n, 12n)], [local(0n, K.Agent{}, 10n, 11n)]}, cur(15n)) == K.Pressed{K.Stack{Nil{}, [local(0n, K.Agent{}, 10n, 11n)]}, K.Conflict{local(1n, K.Person{}, 11n, 12n), [1n]}} : K.Pressed}:
  {==}

def c_redo_on_empty_does_nothing() -> {K.redo(2n, K.Stack{[local(0n, K.Person{}, 10n, 11n)], Nil{}}, cur(11n)) == K.Pressed{K.Stack{[local(0n, K.Person{}, 10n, 11n)], Nil{}}, K.Nothing{}} : K.Pressed}:
  {==}

# A redo onto a full stack (cap 1) drops the oldest done entry.
def c_redo_untouched_restores() -> {K.redo(1n, K.Stack{[local(0n, K.Person{}, 10n, 11n)], [local(1n, K.Agent{}, 11n, 12n)]}, cur(11n)) == K.Pressed{K.Stack{[local(1n, K.Agent{}, 11n, 12n)], Nil{}}, K.Restore{local(1n, K.Agent{}, 11n, 12n), [K.Slot{1n, K.Tok{12n}}]}} : K.Pressed}:
  {==}

def c_redo_touched_conflicts() -> {K.redo(2n, K.Stack{Nil{}, [local(1n, K.Agent{}, 11n, 12n)]}, cur(15n)) == K.Pressed{K.Stack{Nil{}, Nil{}}, K.Conflict{local(1n, K.Agent{}, 11n, 12n), [1n]}} : K.Pressed}:
  {==}

# --- one screen over a log --------------------------------------------------

def c_session_done_within_cap() -> {List.length(&2, K.Entry, L.done_of(L.run(1n, ui0(), [put(K.Agent{}, 11n), put(K.Person{}, 12n), put(K.Agent{}, 13n)]))) == 1n : Nat}:
  {==}

def p_undo_redo_round_trip() -> {L.is_restore(L.outcome_of(K.undo(L.session_stack(L.run(2n, ui0(), [put(K.Agent{}, 11n), put(K.Person{}, 12n)])), L.ui_of(L.run(2n, ui0(), [put(K.Agent{}, 11n), put(K.Person{}, 12n)]))))) == True{} : Bool}:
  {==}

def c_undo_redo_round_trip() -> {L.run_then(2n, ui0(), [put(K.Agent{}, 11n), put(K.Person{}, 12n)], [K.PressUndo{}, K.PressRedo{}]) == L.run(2n, ui0(), [put(K.Agent{}, 11n), put(K.Person{}, 12n)]) : K.Session}:
  {==}

# Undo then a second undo walks back to the start value.
def c_two_undos_restore_start() -> {K.lookup(L.ui_of(L.run(2n, ui0(), [put(K.Agent{}, 11n), put(K.Person{}, 12n), K.PressUndo{}, K.PressUndo{}])), 1n) == K.Tok{10n} : K.Value}:
  {==}

def c_data_reply_blocks_restore() -> {L.ui_of(L.run(2n, ui0(), [put(K.Person{}, 11n), reply(15n), K.PressUndo{}])) == cur(15n) : List<&2, K.Slot>}:
  {==}

# The conflicting entry is gone and does not reach redo.
def c_data_reply_conflict_drops_entry() -> {L.session_stack(L.run(2n, ui0(), [put(K.Person{}, 11n), reply(15n), K.PressUndo{}])) == K.Stack{Nil{}, Nil{}} : K.Stack}:
  {==}

def c_new_step_clears_redo() -> {L.session_stack(L.run(2n, ui0(), [put(K.Person{}, 11n), K.PressUndo{}, put(K.Agent{}, 12n)])) == K.Stack{[local(1n, K.Agent{}, 10n, 12n)], Nil{}} : K.Stack}:
  {==}

# --- undoOrigin (rule 6) ----------------------------------------------------

def c_origin_absent_changes_nothing() -> {K.undo_origin(K.Stack{[local(0n, K.Person{}, 10n, 11n)], [local(1n, K.Person{}, 11n, 12n)]}, K.Agent{}, cur(11n), sets()) == K.OriginUndo{K.Stack{[local(0n, K.Person{}, 10n, 11n)], [local(1n, K.Person{}, 11n, 12n)]}, None{}, 0n, 0n, Nil{}} : K.OriginUndo}:
  {==}

def c_origin_removes_its_entries() -> {L.origin_stack(K.undo_origin(K.Stack{[local(2n, K.Agent{}, 12n, 13n), barrier(1n, K.Agent{}), local(0n, K.Person{}, 10n, 12n)], [local(5n, K.Person{}, 1n, 2n)]}, K.Agent{}, cur(13n), sets())) == K.Stack{[local(0n, K.Person{}, 10n, 12n)], Nil{}} : K.Stack}:
  {==}

def c_origin_counts_removed_entries() -> {L.origin_counts(K.undo_origin(K.Stack{[local(2n, K.Agent{}, 12n, 13n), barrier(1n, K.Agent{}), local(0n, K.Person{}, 10n, 12n)], Nil{}}, K.Agent{}, cur(13n), sets())) == (1n, 1n) : Nat & Nat}:
  {==}

# Person 10->12, agent 12->13, agent 13->14: undo agent puts back 12.
def c_origin_reverts_own_field() -> {K.lookup(L.ui_of(L.run(2n, ui0(), [put(K.Person{}, 12n), put(K.Agent{}, 13n), put(K.Agent{}, 14n), K.UndoBy{K.Agent{}, sets()}])), 1n) == K.Tok{12n} : K.Value}:
  {==}

def p_origin_reverts_own_field() -> {L.run_before(L.done_of(L.run(2n, ui0(), [put(K.Person{}, 12n), put(K.Agent{}, 13n), put(K.Agent{}, 14n)])), K.Agent{}, 1n) == Some{K.Tok{12n}} : Maybe<&2, K.Value>}:
  {==}

# Agent 10->11, person 11->12: undo agent keeps the person's 12.
def c_origin_keeps_field_it_does_not_own() -> {K.lookup(L.ui_of(L.run(2n, ui0(), [put(K.Agent{}, 11n), put(K.Person{}, 12n), K.UndoBy{K.Agent{}, sets()}])), 1n) == K.Tok{12n} : K.Value}:
  {==}

# Person 10->12, agent 12->13: undo person keeps the agent's 13.
def c_origin_person_keeps_agent_field() -> {K.lookup(L.ui_of(L.run(2n, ui0(), [put(K.Person{}, 12n), put(K.Agent{}, 13n), K.UndoBy{K.Person{}, sets()}])), 1n) == K.Tok{13n} : K.Value}:
  {==}

# Agent 10->11, data reply 11->15: undo agent leaves 15 and names field 1.
def c_origin_skips_changed_field() -> {K.lookup(L.ui_of(L.run(2n, ui0(), [put(K.Agent{}, 11n), reply(15n), K.UndoBy{K.Agent{}, sets()}])), 1n) == K.Tok{15n} : K.Value}:
  {==}

def c_origin_names_skipped_field() -> {L.origin_skipped(K.undo_origin(L.session_stack(L.run(2n, ui0(), [put(K.Agent{}, 11n), reply(15n)])), K.Agent{}, L.ui_of(L.run(2n, ui0(), [put(K.Agent{}, 11n), reply(15n)])), sets())) == [1n] : List<&2, Nat>}:
  {==}

# Decided Q8 (native U13): agent 10->11, data reply 11->15, agent 15->16. The
# run ends at the data reply, so undo agent puts back the reply's 15.
def u13_log() -> List<&2, K.Op>:
  [put(K.Agent{}, 11n), reply(15n), put(K.Agent{}, 16n)]

def c_origin_run_ends_at_data_reply() -> {K.lookup(L.ui_of(L.run_then(2n, ui0(), u13_log(), [K.UndoBy{K.Agent{}, sets()}])), 1n) == K.Tok{15n} : K.Value}:
  {==}

def p_origin_run_ends_at_data_reply() -> {L.run_before(L.done_of(L.run(2n, ui0(), u13_log())), K.Agent{}, 1n) == Some{K.Tok{15n}} : Maybe<&2, K.Value>}:
  {==}

# Decided Q8 per member (native U14): from {103}, agent adds 100, agent removes
# 100, a data reply adds 100, agent removes 100. Undo agent puts 100 back.
def u14_log() -> List<&2, K.Op>:
  [put_set(K.Agent{}, [103n, 100n]), put_set(K.Agent{}, [103n]), K.Act{K.System{}, 0n, [K.Slot{2n, K.Arr{[103n, 100n]}}], Nil{}}, put_set(K.Agent{}, [103n])]

def c_origin_member_run_ends_at_data_reply() -> {K.lookup(L.ui_of(L.run_then(5n, ui0(), u14_log(), [K.UndoBy{K.Agent{}, sets()}])), 2n) == K.Arr{[103n, 100n]} : K.Value}:
  {==}

def p_origin_member_run_ends_at_data_reply() -> {(L.sets_ok(sets(), ui0(), u14_log()), L.member_before(L.done_of(L.run(5n, ui0(), u14_log())), K.Agent{}, 2n, 100n)) == (True{}, Some{True{}}) : Bool & Maybe<&2, Bool>}:
  {==}

# Review F2 input: agent 10->11, then undo agent restores 10. A restored field
# is not skipped (an alternative kernel that lists patched fields gives [1]).
def c_origin_restored_field_not_skipped() -> {(L.origin_skipped(K.undo_origin(L.session_stack(L.run(2n, ui0(), [put(K.Agent{}, 11n)])), K.Agent{}, L.ui_of(L.run(2n, ui0(), [put(K.Agent{}, 11n)])), sets())), K.lookup(L.ui_of(L.run(2n, ui0(), [put(K.Agent{}, 11n), K.UndoBy{K.Agent{}, sets()}])), 1n)) == (Nil{}, K.Tok{10n}) : List<&2, Nat> & K.Value}:
  {==}

# One agent step sets field 1 to 11 and adds 100 to set field 2; a data reply
# removes 100. Undo agent restores field 1 and skips field 2: skipped is [2].
def both_log() -> List<&2, K.Op>:
  [K.Act{K.Agent{}, 0n, [K.Slot{1n, K.Tok{11n}}, K.Slot{2n, K.Arr{[103n, 100n]}}], Nil{}}, K.Act{K.System{}, 0n, [K.Slot{2n, K.Arr{[103n]}}], Nil{}}]

def both_skipped() -> List<&2, Nat>:
  L.origin_skipped(K.undo_origin(L.session_stack(L.run(2n, ui0(), both_log())), K.Agent{}, L.ui_of(L.run(2n, ui0(), both_log())), sets()))

def c_origin_skipped_is_exact() -> {both_skipped() == [2n] : List<&2, Nat>}:
  {==}

def c_origin_skipped_field_is_exact() -> {K.mem(both_skipped(), 1n) == (L.changer_is(L.done_of(L.run(2n, ui0(), both_log())), 1n, K.Agent{}) && Bool.not(L.is_newest_after(L.done_of(L.run(2n, ui0(), both_log())), 1n, K.lookup(L.ui_of(L.run(2n, ui0(), both_log())), 1n)))) : Bool}:
  {==}

def c_origin_skipped_set_field_is_exact() -> {K.mem(both_skipped(), 2n) == L.some_member_skips(L.named_members(L.done_of(L.run(2n, ui0(), both_log())), 2n), L.done_of(L.run(2n, ui0(), both_log())), 2n, K.Agent{}, K.lookup(L.ui_of(L.run(2n, ui0(), both_log())), 2n)) : Bool}:
  {==}

def p_origin_skipped_set_field_is_exact() -> {L.sets_ok(sets(), ui0(), both_log()) == True{} : Bool}:
  {==}

# Set {103}: agent adds 100, person adds 102, agent removes 103. Undo agent:
# 100 leaves, 102 stays, 103 comes back at the end.
def set_log() -> List<&2, K.Op>:
  [put_set(K.Agent{}, [103n, 100n]), put_set(K.Person{}, [103n, 100n, 102n]), put_set(K.Agent{}, [100n, 102n])]

def c_origin_set_members() -> {K.lookup(L.ui_of(L.run_then(5n, ui0(), set_log(), [K.UndoBy{K.Agent{}, sets()}])), 2n) == K.Arr{[102n, 103n]} : K.Value}:
  {==}

def p_origin_set_members() -> {L.sets_ok(sets(), ui0(), set_log()) == True{} : Bool}:
  {==}

def c_origin_reverts_own_member() -> {Some{L.in_set(K.lookup(L.ui_of(L.run_then(5n, ui0(), set_log(), [K.UndoBy{K.Agent{}, sets()}])), 2n), 100n)} == L.member_before(L.done_of(L.run(5n, ui0(), set_log())), K.Agent{}, 2n, 100n) : Maybe<&2, Bool>}:
  {==}

def c_origin_keeps_member_it_does_not_own() -> {L.in_set(K.lookup(L.ui_of(L.run_then(5n, ui0(), set_log(), [K.UndoBy{K.Agent{}, sets()}])), 2n), 102n) == True{} : Bool}:
  {==}

def c_origin_set_keeps_order() -> {L.ordered_merge([100n, 102n], [102n, 103n]) == True{} : Bool}:
  {==}

# Agent adds 100, a data reply removes it: undo agent skips field 2.
def c_origin_skips_changed_member() -> {L.ui_of(L.run(5n, ui0(), [put_set(K.Agent{}, [103n, 100n]), K.Act{K.System{}, 0n, [K.Slot{2n, K.Arr{[103n]}}], Nil{}}, K.UndoBy{K.Agent{}, sets()}])) == ui0() : List<&2, K.Slot>}:
  {==}

def c_origin_names_skipped_set_field() -> {L.origin_skipped(K.undo_origin(K.Stack{[K.Entry{0n, K.Agent{}, 0n, K.LocalStep{}, [K.Change{2n, K.Arr{[103n]}, K.Arr{[103n, 100n]}}]}], Nil{}}, K.Agent{}, ui0(), sets())) == [2n] : List<&2, Nat>}:
  {==}

# --- one order across screens (rules 7-11) ----------------------------------

def screens() -> List<&2, K.Screen>:
  [K.Screen{1n, ui0(), K.Stack{Nil{}, Nil{}}}, K.Screen{2n, ui0(), K.Stack{Nil{}, Nil{}}}]

def wput(+k: Nat, +o: K.Origin, +v: Nat) -> K.WOp:
  K.WAct{k, o, 0n, [K.Slot{1n, K.Tok{v}}], Nil{}}

def two() -> List<&2, K.WOp>:
  [wput(1n, K.Person{}, 11n), wput(2n, K.Person{}, 12n)]

def c_order_records_steps() -> {K.order_of(L.wrun(3n, screens(), two())) == K.Order{[K.Item{2n, 1n}, K.Item{1n, 0n}], Nil{}} : K.Order}:
  {==}

def screen_ui(s: Maybe<&2, K.Screen>) -> List<&2, K.Slot>:
  match s:
    case None{}: Nil{}
    case Some{K.Screen{k, ui, st}}: ui

# Review F1 input (cap 2): screen 1 then screen 2, then Cmd-Z. The newer push
# heads the order, so Cmd-Z restores screen 2 and screen 1 keeps 11 (an
# alternative kernel that inserts before the screen's first item gives
# [Item{1, 0}, Item{2, 1}] and restores screen 1).
def c_review_f1_push_on_top() -> {(K.done_items(K.order_of(L.wrun(2n, screens(), two()))), K.lookup(screen_ui(K.screen_get(K.screens_of(L.wrun(2n, screens(), List.append(&2, K.WOp, two(), [K.WUndo{}]))), 2n)), 1n), K.lookup(screen_ui(K.screen_get(K.screens_of(L.wrun(2n, screens(), List.append(&2, K.WOp, two(), [K.WUndo{}]))), 1n)), 1n)) == ([K.Item{2n, 1n}, K.Item{1n, 0n}], K.Tok{10n}, K.Tok{11n}) : List<&2, K.Item> & K.Value & K.Value}:
  {==}

# Review F3 input (cap 2): screen 1, screen 2, Cmd-Z, Cmd-Shift-Z. The redone
# item goes back on top, and the next Cmd-Z goes to screen 2 (an alternative
# move_redo that inserts before the screen's first item gives
# [Item{1, 0}, Item{2, 1}] and screen 1).
def f3_log() -> List<&2, K.WOp>:
  List.append(&2, K.WOp, two(), [K.WUndo{}, K.WRedo{}])

def c_review_f3_redo_on_top() -> {(K.order_of(L.wrun(2n, screens(), f3_log())), K.next_screen(K.order_of(L.wrun(2n, screens(), f3_log())), False{})) == (K.Order{[K.Item{2n, 1n}, K.Item{1n, 0n}], Nil{}}, Some{2n}) : K.Order & Maybe<&2, Nat>}:
  {==}

# order_keeps_time_order on the redo of F3: done gains the redone item on top.
def c_order_keeps_time_order_redo() -> {(L.keeps_time_order(K.done_items(K.order_of(L.wrun(2n, screens(), List.append(&2, K.WOp, two(), [K.WUndo{}])))), K.done_items(K.order_of(L.wrun(2n, screens(), f3_log())))), L.keeps_time_order(K.undone_items(K.order_of(L.wrun(2n, screens(), List.append(&2, K.WOp, two(), [K.WUndo{}])))), K.undone_items(K.order_of(L.wrun(2n, screens(), f3_log()))))) == (True{}, True{}) : Bool & Bool}:
  {==}

# The F3 alternative's order fails the law's predicate.
def c_order_keeps_time_order_rejects_f3() -> {L.keeps_time_order([K.Item{1n, 0n}], [K.Item{1n, 0n}, K.Item{2n, 1n}]) == False{} : Bool}:
  {==}

# The law's instance with eviction (cap 1): a third step on screen 1 heads the
# order; screen 1's older item is evicted.
def c_order_keeps_time_order_evicts() -> {(K.done_items(K.order_of(L.wrun_then(1n, screens(), two(), [wput(1n, K.Person{}, 13n)]))), L.keeps_time_order(K.done_items(K.order_of(L.wrun(1n, screens(), two()))), K.done_items(K.order_of(L.wrun_then(1n, screens(), two(), [wput(1n, K.Person{}, 13n)]))))) == ([K.Item{1n, 2n}, K.Item{2n, 1n}], True{}) : List<&2, K.Item> & Bool}:
  {==}

def c_cmd_z_goes_to_newest_screen() -> {K.next_screen(K.order_of(L.wrun(3n, screens(), two())), False{}) == Some{2n} : Maybe<&2, Nat>}:
  {==}

def c_two_cmd_z() -> {K.order_of(L.wrun(3n, screens(), List.append(&2, K.WOp, two(), [K.WUndo{}, K.WUndo{}]))) == K.Order{Nil{}, [K.Item{1n, 0n}, K.Item{2n, 1n}]} : K.Order}:
  {==}

def c_cmd_shift_z_moves_back() -> {K.order_of(L.wrun(3n, screens(), List.append(&2, K.WOp, two(), [K.WUndo{}, K.WUndo{}, K.WRedo{}]))) == K.Order{[K.Item{1n, 0n}], [K.Item{2n, 1n}]} : K.Order}:
  {==}

def c_no_redo_after_new_step() -> {K.next_screen(K.order_of(L.wrun(3n, screens(), List.append(&2, K.WOp, two(), [K.WUndo{}, wput(1n, K.Agent{}, 13n)]))), True{}) == None{} : Maybe<&2, Nat>}:
  {==}

# Decided Q4: the step is on screen 1 and empties the order's undone, so screen
# 2's undone stack empties too.
def c_step_clears_other_undone() -> {L.stack_indexes(L.wrun(3n, screens(), List.append(&2, K.WOp, two(), [K.WUndo{}, wput(1n, K.Agent{}, 13n)])), 2n, False{}) == Nil{} : List<&2, Nat>}:
  {==}

# Decided Q9: a reset after Cmd-Z empties the screen's done and undone, and
# drops its items from both lists.
def c_reset_clears_redo() -> {(K.order_of(L.wrun(3n, screens(), [wput(1n, K.Person{}, 11n), K.WUndo{}, K.WReset{1n}])), L.stack_indexes(L.wrun(3n, screens(), [wput(1n, K.Person{}, 11n), K.WUndo{}, K.WReset{1n}]), 1n, False{})) == (K.Order{Nil{}, Nil{}}, Nil{}) : K.Order & List<&2, Nat>}:
  {==}

# Decided Q11: agent step on screen 2, person step on screen 1, Cmd-Z (screen 1
# holds a redo item), then undo the agent. The order's undone and every
# screen's undone stack are empty.
def redo_log() -> List<&2, K.WOp>:
  [wput(2n, K.Agent{}, 11n), wput(1n, K.Person{}, 12n), K.WUndo{}]

def p_origin_undo_clears_every_redo_stack() -> {L.stack_indexes(L.wrun(3n, screens(), redo_log()), 1n, False{}) == [1n] : List<&2, Nat>}:
  {==}

def c_origin_undo_clears_every_redo_stack() -> {(K.undone_items(K.order_of(L.wrun(3n, screens(), List.append(&2, K.WOp, redo_log(), [K.WUndoBy{K.Agent{}, sets()}])))), L.stack_indexes(L.wrun(3n, screens(), List.append(&2, K.WOp, redo_log(), [K.WUndoBy{K.Agent{}, sets()}])), 1n, False{}), L.stack_indexes(L.wrun(3n, screens(), List.append(&2, K.WOp, redo_log(), [K.WUndoBy{K.Agent{}, sets()}])), 2n, False{})) == (Nil{}, Nil{}, Nil{}) : List<&2, K.Item> & List<&2, Nat> & List<&2, Nat>}:
  {==}

# The fallback path: no screen holds an agent entry, and the redo stacks still
# empty.
def c_origin_undo_fallback_clears_redo() -> {L.stack_indexes(L.wrun(3n, screens(), [wput(1n, K.Person{}, 12n), K.WUndo{}, K.WUndoBy{K.Agent{}, sets()}]), 1n, False{}) == Nil{} : List<&2, Nat>}:
  {==}

def c_reset_keeps_other_screens() -> {K.order_of(L.wrun(3n, screens(), List.append(&2, K.WOp, two(), [K.WReset{1n}]))) == K.Order{[K.Item{2n, 1n}], Nil{}} : K.Order}:
  {==}

# Full stack (cap 1): the push is still recorded, and the order keeps one item.
def c_full_stack_push_is_recorded() -> {K.order_of(L.wrun(1n, screens(), [wput(1n, K.Person{}, 11n), wput(1n, K.Person{}, 12n)])) == K.Order{[K.Item{1n, 1n}], Nil{}} : K.Order}:
  {==}

def c_bounded_drops_oldest_of_screen() -> {K.bounded(2n, 1n, [K.Item{1n, 5n}, K.Item{2n, 9n}, K.Item{1n, 4n}, K.Item{1n, 3n}]) == [K.Item{1n, 5n}, K.Item{2n, 9n}, K.Item{1n, 4n}] : List<&2, K.Item>}:
  {==}

# A data reply on screen 1, then Cmd-Z: conflict, the item leaves done and
# does not reach redo.
def c_conflict_drops_item() -> {K.order_of(L.wrun(3n, screens(), [wput(1n, K.Person{}, 11n), wput(1n, K.System{}, 15n), K.WUndo{}])) == K.Order{Nil{}, Nil{}} : K.Order}:
  {==}

# Cmd-Z, a data reply, then Cmd-Shift-Z: rejected redo drops the redo item.
def c_rejected_redo_drops_item() -> {K.order_of(L.wrun(3n, screens(), [wput(1n, K.Person{}, 11n), K.WUndo{}, wput(1n, K.System{}, 15n), K.WRedo{}])) == K.Order{Nil{}, Nil{}} : K.Order}:
  {==}

def c_origin_undo_keeps_order() -> {K.order_of(L.wrun(3n, screens(), [wput(1n, K.Agent{}, 11n), wput(2n, K.Person{}, 12n), wput(1n, K.Person{}, 13n), K.WUndo{}, K.WUndoBy{K.Agent{}, sets()}])) == K.Order{[K.Item{2n, 1n}], Nil{}} : K.Order}:
  {==}

def mixed() -> List<&2, K.WOp>:
  [wput(1n, K.Agent{}, 11n), wput(2n, K.Person{}, 12n), wput(1n, K.Person{}, 13n), K.WUndo{}, wput(2n, K.System{}, 15n), wput(2n, K.Agent{}, 16n), K.WUndo{}, K.WRedo{}]

def c_order_done_matches_stacks_1() -> {L.items_of(K.done_items(K.order_of(L.wrun(3n, screens(), mixed()))), 1n) == L.stack_indexes(L.wrun(3n, screens(), mixed()), 1n, True{}) : List<&2, Nat>}:
  {==}

def c_order_done_matches_stacks_2() -> {L.items_of(K.done_items(K.order_of(L.wrun(3n, screens(), mixed()))), 2n) == L.stack_indexes(L.wrun(3n, screens(), mixed()), 2n, True{}) : List<&2, Nat>}:
  {==}

# Screen 1's undone entry (index 2) goes when the agent step on screen 2
# empties the order's undone (Q4).
def c_order_undone_matches_stacks_1() -> {(L.items_of(K.undone_items(K.order_of(L.wrun(3n, screens(), mixed()))), 1n), L.stack_indexes(L.wrun(3n, screens(), mixed()), 1n, False{})) == (Nil{}, Nil{}) : List<&2, Nat> & List<&2, Nat>}:
  {==}

# After Cmd-Z on screen 2 the order and the stack agree on the redo item.
def c_order_undone_matches_stacks_2() -> {L.items_of(K.undone_items(K.order_of(L.wrun(3n, screens(), List.append(&2, K.WOp, mixed(), [K.WUndo{}])))), 2n) == L.stack_indexes(L.wrun(3n, screens(), List.append(&2, K.WOp, mixed(), [K.WUndo{}])), 2n, False{}) : List<&2, Nat>}:
  {==}

def p_order_undone_matches_stacks_2() -> {L.stack_indexes(L.wrun(3n, screens(), List.append(&2, K.WOp, mixed(), [K.WUndo{}])), 2n, False{}) == [4n] : List<&2, Nat>}:
  {==}

def c_indexes_unique_per_screen() -> {L.distinct(List.append(&2, Nat, L.stack_indexes(L.wrun(3n, screens(), mixed()), 2n, True{}), L.stack_indexes(L.wrun(3n, screens(), mixed()), 2n, False{}))) == True{} : Bool}:
  {==}

def c_undo_restore_enables_redo() -> {K.next_screen(K.order_of(L.wrun(3n, screens(), List.append(&2, K.WOp, two(), [K.WUndo{}]))), True{}) == Some{2n} : Maybe<&2, Nat>}:
  {==}
