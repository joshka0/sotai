import Base
import ./Kernel.bend as K
import ./LAWS.bend as Laws
import ./proof/logic.bend as L
import ./proof/local.bend as Local
import ./proof/origin.bend as Origin
import ./proof/logs.bend as Logs
import ./proof/diff.bend as Diff
import ./proof/unique.bend as Unique
import ./proof/bounds.bend as Bounds
import ./proof/reset.bend as Reset
import ./proof/origin-avoid.bend as Avoid
import ./proof/origin-decision.bend as Decision
import ./proof/support.bend as Support
import ./proof/session-shape.bend as Shape
import ./proof/data-reply.bend as Reply
import ./proof/setters.bend as Setters
import ./proof/patches.bend as Patches
import ./proof/round-trip.bend as RoundTrip
import ./proof/origin-skipped.bend as Skipped
import ./proof/order-bounds.bend as OrderBounds
import ./proof/member-decision.bend as MemberDecision
import ./proof/member-avoid.bend as MemberAvoid
import ./proof/origin-restore.bend as OriginRestore
import ./proof/set-shape.bend as SetShape
import ./proof/member-restore.bend as MemberRestore
import ./proof/member-skipped.bend as MemberSkipped
import ./proof/world-clock.bend as WorldClock
import ./proof/world-zero.bend as WorldZero
import ./proof/new-step.bend as NewStep
import ./proof/set-order.bend as SetOrder
import ./proof/world-indexes.bend as WorldIndexes
import ./proof/world-projection.bend as WorldProjection
import ./proof/order-projection.bend as OrderProjection
import ./proof/order-local.bend as OrderLocal
import ./proof/order-press.bend as OrderPress
import ./proof/order-origin.bend as OrderOrigin
import ./proof/world-correspondence.bend as WorldCorrespondence
import ./proof/world-commands.bend as WorldCommands
import ./proof/world-time.bend as WorldTime

def Laws.system_step_is_ignored(cap, s, i, t, b, a, fx):
  {==}

def Laws.effect_step_pushes_barrier(cap, done, undone, i, o, t, b, a, x, xs, actor):
  match o:
    case K.Person{}: {==}
    case K.Agent{}: {==}
    case K.System{}:
      L.absurd_ft({K.observe_step(cap, K.Stack{done, undone}, K.Step{i, K.System{}, t, b, a, Con{x, xs}}) == K.Stack{List.take(&2, K.Entry, Con{K.Entry{i, K.System{}, t, K.BarrierStep{}, Nil{}}, done}, cap), Nil{}} : K.Stack}, actor)

def Laws.undo_on_empty_does_nothing(undone, cur):
  {==}

def Laws.undo_barrier_drops_entry(i, o, t, cs, rest, undone, cur):
  {==}

def Laws.redo_on_empty_does_nothing(cap, done, cur):
  {==}


def Laws.undo_untouched_restores(i, o, t, cs, rest, undone, cur, untouched):
  %Equal.sym(List<&2, Nat>, K.mismatches(cs, cur, True{}), Nil{}, Local.mismatch_nil(cs, cur, True{}, untouched)) : {K.undo_local(_, K.Entry{i, o, t, K.LocalStep{}, cs}, rest, undone, K.patch_of(cs, True{})) == K.Pressed{K.Stack{rest, Con{K.Entry{i, o, t, K.LocalStep{}, cs}, undone}}, K.Restore{K.Entry{i, o, t, K.LocalStep{}, cs}, Laws.side_patch(cs, True{})}} : K.Pressed}
  %Equal.sym(List<&2, K.Slot>, K.patch_of(cs, True{}), Laws.side_patch(cs, True{}), Local.patch_sides(cs, True{})) : {K.Pressed{K.Stack{rest, Con{K.Entry{i, o, t, K.LocalStep{}, cs}, undone}}, K.Restore{K.Entry{i, o, t, K.LocalStep{}, cs}, _}} == K.Pressed{K.Stack{rest, Con{K.Entry{i, o, t, K.LocalStep{}, cs}, undone}}, K.Restore{K.Entry{i, o, t, K.LocalStep{}, cs}, Laws.side_patch(cs, True{})}} : K.Pressed}
  {==}

def Laws.redo_untouched_restores(cap, i, o, t, cs, done, rest, cur, untouched):
  %Equal.sym(List<&2, Nat>, K.mismatches(cs, cur, False{}), Nil{}, Local.mismatch_nil(cs, cur, False{}, untouched)) : {K.redo_local(_, cap, K.Entry{i, o, t, K.LocalStep{}, cs}, done, rest, K.patch_of(cs, False{})) == K.Pressed{K.Stack{List.take(&2, K.Entry, Con{K.Entry{i, o, t, K.LocalStep{}, cs}, done}, cap), rest}, K.Restore{K.Entry{i, o, t, K.LocalStep{}, cs}, Laws.side_patch(cs, False{})}} : K.Pressed}
  %Equal.sym(List<&2, K.Slot>, K.patch_of(cs, False{}), Laws.side_patch(cs, False{}), Local.patch_sides(cs, False{})) : {K.Pressed{K.Stack{List.take(&2, K.Entry, Con{K.Entry{i, o, t, K.LocalStep{}, cs}, done}, cap), rest}, K.Restore{K.Entry{i, o, t, K.LocalStep{}, cs}, _}} == K.Pressed{K.Stack{List.take(&2, K.Entry, Con{K.Entry{i, o, t, K.LocalStep{}, cs}, done}, cap), rest}, K.Restore{K.Entry{i, o, t, K.LocalStep{}, cs}, Laws.side_patch(cs, False{})}} : K.Pressed}
  {==}


def Laws.origin_absent_changes_nothing(done, undone, o, cur, sets, absent):
  +h = Equal.trans(Bool, K.has_origin(done, o), Laws.any_origin(done, o), False{}, Local.has_origin(done, o), absent)
  L.pick_f(K.OriginUndo, K.origin_result(K.field_go(K.origin_fields(List.reverse(&2, K.Entry, done), o, Nil{}), o, done, List.reverse(&2, K.Entry, done), cur, sets, K.FieldAcc{Nil{}, Nil{}}), o, done), K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}}, K.has_origin(done, o), h)

def Laws.origin_removes_its_entries(done, undone, o, cur, sets, present):
  +acc = K.field_go(K.origin_fields(List.reverse(&2, K.Entry, done), o, Nil{}), o, done, List.reverse(&2, K.Entry, done), cur, sets, K.FieldAcc{Nil{}, Nil{}})
  +h = Equal.trans(Bool, K.has_origin(done, o), Laws.any_origin(done, o), True{}, Local.has_origin(done, o), present)
  Equal.trans(K.Stack, Laws.origin_stack(K.undo_origin(K.Stack{done, undone}, o, cur, sets)), K.Stack{K.without_origin(done, o), Nil{}}, K.Stack{Laws.without(done, o), Nil{}},
    Equal.trans(K.Stack, Laws.origin_stack(K.undo_origin(K.Stack{done, undone}, o, cur, sets)), Laws.origin_stack(K.origin_result(acc, o, done)), K.Stack{K.without_origin(done, o), Nil{}},
      Equal.cong(K.OriginUndo, K.Stack, x => Laws.origin_stack(x), K.undo_origin(K.Stack{done, undone}, o, cur, sets), K.origin_result(acc, o, done), L.pick_t(K.OriginUndo, K.origin_result(acc, o, done), K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}}, K.has_origin(done, o), h)),
      Origin.result_stack(acc, o, done)),
    Equal.cong(List<&2, K.Entry>, K.Stack, x => K.Stack{x, Nil{}}, K.without_origin(done, o), Laws.without(done, o), Local.without_origin(done, o)))

def Laws.origin_counts_removed_entries(done, undone, o, cur, sets):
  L.bool_cases({Laws.origin_counts(K.undo_origin(K.Stack{done, undone}, o, cur, sets)) == (Laws.count(done, o, True{}), Laws.count(done, o, False{})) : Nat & Nat}, Laws.any_origin(done, o),
    +present =>
      +acc = K.field_go(K.origin_fields(List.reverse(&2, K.Entry, done), o, Nil{}), o, done, List.reverse(&2, K.Entry, done), cur, sets, K.FieldAcc{Nil{}, Nil{}})
      +h = Equal.trans(Bool, K.has_origin(done, o), Laws.any_origin(done, o), True{}, Local.has_origin(done, o), present)
      %Equal.sym(K.OriginUndo, K.undo_origin(K.Stack{done, undone}, o, cur, sets), K.origin_result(acc, o, done), L.pick_t(K.OriginUndo, K.origin_result(acc, o, done), K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}}, K.has_origin(done, o), h)) : {Laws.origin_counts(_) == (Laws.count(done, o, True{}), Laws.count(done, o, False{})) : Nat & Nat}
      %Equal.sym(Nat & Nat, Laws.origin_counts(K.origin_result(acc, o, done)), (K.count_origin(done, o, True{}), K.count_origin(done, o, False{})), Origin.result_counts(acc, o, done)) : {_ == (Laws.count(done, o, True{}), Laws.count(done, o, False{})) : Nat & Nat}
      %Equal.sym(Nat, K.count_origin(done, o, True{}), Laws.count(done, o, True{}), Origin.counts(done, o, True{})) : {(_, K.count_origin(done, o, False{})) == (Laws.count(done, o, True{}), Laws.count(done, o, False{})) : Nat & Nat}
      Equal.cong(Nat, Nat & Nat, x => (Laws.count(done, o, True{}), x), K.count_origin(done, o, False{}), Laws.count(done, o, False{}), Origin.counts(done, o, False{})),
    +absent =>
      %Equal.sym(K.OriginUndo, K.undo_origin(K.Stack{done, undone}, o, cur, sets), K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}}, Laws.origin_absent_changes_nothing(done, undone, o, cur, sets, absent)) : {Laws.origin_counts(_) == (Laws.count(done, o, True{}), Laws.count(done, o, False{})) : Nat & Nat}
      %Equal.sym(Nat, Laws.count(done, o, True{}), 0n, Origin.counts_absent(done, o, True{}, absent)) : {(0n, 0n) == (_, Laws.count(done, o, False{})) : Nat & Nat}
      Equal.cong(Nat, Nat & Nat, x => (0n, x), 0n, Laws.count(done, o, False{}), Equal.sym(Nat, Laws.count(done, o, False{}), 0n, Origin.counts_absent(done, o, False{}, absent))))

def Laws.undo_touched_drops_entry(i, o, t, cs, rest, undone, cur, f, moved):
  Local.undo_bad_stack(K.mismatches(cs, cur, True{}), K.Entry{i, o, t, K.LocalStep{}, cs}, rest, undone, K.patch_of(cs, True{}), f, Local.mismatch_named(cs, cur, True{}, f, moved))

def Laws.undo_touched_names_field(i, o, t, cs, rest, undone, cur, f, moved):
  Local.undo_bad_named(K.mismatches(cs, cur, True{}), K.Entry{i, o, t, K.LocalStep{}, cs}, rest, undone, K.patch_of(cs, True{}), f, Local.mismatch_named(cs, cur, True{}, f, moved))

def Laws.redo_touched_drops_entry(cap, i, o, t, cs, done, rest, cur, f, moved):
  Local.redo_bad_stack(K.mismatches(cs, cur, False{}), cap, K.Entry{i, o, t, K.LocalStep{}, cs}, done, rest, K.patch_of(cs, False{}), f, Local.mismatch_named(cs, cur, False{}, f, moved))

def Laws.redo_touched_names_field(cap, i, o, t, cs, done, rest, cur, f, moved):
  Local.redo_bad_named(K.mismatches(cs, cur, False{}), cap, K.Entry{i, o, t, K.LocalStep{}, cs}, done, rest, K.patch_of(cs, False{}), f, Local.mismatch_named(cs, cur, False{}, f, moved))

def Laws.undo_conflict_names_only_touched_fields(i, o, t, k, cs, rest, undone, cur, f, once, named):
  match k:
    case K.BarrierStep{}:
      L.absurd_ft({Laws.touched(cs, f, cur, True{}) == True{} : Bool}, named)
    case K.LocalStep{}:
      Local.mismatch_only_touched(cs, cur, True{}, f, once, Local.undo_named_bad(K.mismatches(cs, cur, True{}), K.Entry{i, o, t, K.LocalStep{}, cs}, rest, undone, K.patch_of(cs, True{}), f, named))

def Laws.redo_conflict_names_only_touched_fields(cap, i, o, t, k, cs, done, rest, cur, f, once, named):
  match k:
    case K.BarrierStep{}:
      L.absurd_ft({Laws.touched(cs, f, cur, False{}) == True{} : Bool}, named)
    case K.LocalStep{}:
      Local.mismatch_only_touched(cs, cur, False{}, f, once, Local.redo_named_bad(K.mismatches(cs, cur, False{}), cap, K.Entry{i, o, t, K.LocalStep{}, cs}, done, rest, K.patch_of(cs, False{}), f, named))


def Laws.origin_undo_clears_redo(cap, screens, events, o, sets):
  Equal.trans(Maybe<&2, Nat>, K.next_screen(K.order_of(Laws.wrun_then(cap, screens, events, [K.WUndoBy{o, sets}])), True{}), K.next_screen(K.order_of(K.world_undo_by(Laws.wrun(cap, screens, events), o, sets)), True{}), None{}, Equal.cong(K.World, Maybe<&2, Nat>, x => K.next_screen(K.order_of(x), True{}), Laws.wrun_then(cap, screens, events, [K.WUndoBy{o, sets}]), K.world_undo_by(Laws.wrun(cap, screens, events), o, sets), Logs.world_append(events, [K.WUndoBy{o, sets}], cap, K.fresh_world(screens))), Logs.origin_clears(Laws.wrun(cap, screens, events), o, sets))


def Laws.quiet_step_is_ignored(cap, s, i, o, t, b, a, actor, quiet):
  %Equal.sym(List<&2, K.Change>, K.diff(b, a), Nil{}, Diff.quiet_diff(b, a, quiet)) : {K.observe_by(o, cap, s, i, t, _, Nil{}) == s : K.Stack}
  Diff.nochange(o, cap, s, i, t)

def Laws.diff_records_each_field(b, a, f):
  Diff.records_each(b, a, f)

def Laws.changing_step_pushes_local(cap, done, undone, i, o, t, b, a, g, actor, changed):
  match o:
    case K.Person{}:
      Diff.local_actor(K.diff(b, a), cap, done, undone, i, K.Person{}, t, Diff.changing_nonempty(b, a, g, changed))
    case K.Agent{}:
      Diff.local_actor(K.diff(b, a), cap, done, undone, i, K.Agent{}, t, Diff.changing_nonempty(b, a, g, changed))
    case K.System{}:
      L.absurd_ft({K.observe_step(cap, K.Stack{done, undone}, K.Step{i, K.System{}, t, b, a, Nil{}}) == K.Stack{List.take(&2, K.Entry, Con{K.Entry{i, K.System{}, t, K.LocalStep{}, K.diff(b, a)}, done}, cap), Nil{}} : K.Stack}, actor)


def Laws.diff_names_each_field_once(b, a, f):
  Unique.count_unique(K.step_fields(b, a), b, a, f, Unique.slots_distinct(a, K.slot_fields(b, Nil{}), Unique.slots_distinct(b, Nil{}, {==})))

def Laws.session_done_within_cap(cap, ui0, events):
  Bounds.play_bound(events, cap, K.start(ui0), Bounds.take_bound(Nil{}, cap))


def Laws.reset_keeps_other_screens(cap, screens, events, k, j, other):
  %Equal.sym(K.World, Laws.wrun_then(cap, screens, events, [K.WReset{k}]), K.step_world(K.WReset{k}, cap, Laws.wrun(cap, screens, events)), Logs.world_append(events, [K.WReset{k}], cap, K.fresh_world(screens))) : {Reset.projections(_, j) == Reset.projections(Laws.wrun(cap, screens, events), j) : List<&2, Nat> & List<&2, Nat>}
  Reset.reset_search(K.screens_of(Laws.wrun(cap, screens, events)), k, cap, Laws.wrun(cap, screens, events), j, other)

def Laws.origin_keeps_field_it_does_not_own(cap, ui0, events, o, sets, f, whole, other):
  +s = Laws.run(cap, ui0, events)
  %Equal.sym(K.Session, Laws.run_then(cap, ui0, events, [K.UndoBy{o, sets}]), K.step_session(s, K.UndoBy{o, sets}, cap), Logs.play_append(events, [K.UndoBy{o, sets}], cap, K.start(ui0))) : {K.lookup(Laws.ui_of(_), f) == K.lookup(Laws.ui_of(s), f) : K.Value}
  %Equal.sym(K.Session, K.step_session(s, K.UndoBy{o, sets}, cap), K.step_session(s, K.UndoBy{o, sets}, 0n), Avoid.session_cap(s, o, sets, cap)) : {K.lookup(Laws.ui_of(_), f) == K.lookup(Laws.ui_of(s), f) : K.Value}
  Avoid.session_keeps(s, o, sets, f, whole, Decision.other_no_put(Laws.done_of(s), o, f, K.lookup(Laws.ui_of(s), f), other))

def Laws.origin_skips_changed_field(cap, ui0, events, o, sets, f, whole, owned, since):
  +s = Laws.run(cap, ui0, events)
  %Equal.sym(K.Session, Laws.run_then(cap, ui0, events, [K.UndoBy{o, sets}]), K.step_session(s, K.UndoBy{o, sets}, cap), Logs.play_append(events, [K.UndoBy{o, sets}], cap, K.start(ui0))) : {K.lookup(Laws.ui_of(_), f) == K.lookup(Laws.ui_of(s), f) : K.Value}
  %Equal.sym(K.Session, K.step_session(s, K.UndoBy{o, sets}, cap), K.step_session(s, K.UndoBy{o, sets}, 0n), Avoid.session_cap(s, o, sets, cap)) : {K.lookup(Laws.ui_of(_), f) == K.lookup(Laws.ui_of(s), f) : K.Value}
  Avoid.session_keeps(s, o, sets, f, whole, Decision.since_no_put(Laws.done_of(s), o, f, K.lookup(Laws.ui_of(s), f), since))


def Laws.data_reply_blocks_restore(cap, ui0, events, i, o, t, cs, rest, f, b, a, v, tag, top, recorded, replied):
  +top_copy = top
  +recorded_copy = recorded
  +s = Laws.run(cap, ui0, events)
  +entry = Reply.top_entry(s, K.Entry{i, o, t, K.LocalStep{}, cs}, rest, Support.domain(ui0), Shape.reachable(cap, ui0, events), top_copy)
  +hs = L.and_l(Support.changes(cs, Support.domain(ui0)), Laws.distinct(Laws.change_names(cs)), entry)
  +inbase = Reply.recorded_supported(cs, Support.domain(ui0), f, b, a, hs, recorded_copy)
  +incurrent = L.subst(List<&2, Nat>, Support.domain(ui0), Support.domain(Laws.ui_of(s)), x => {K.mem(x, f) == True{} : Bool}, Equal.sym(List<&2, Nat>, Support.domain(Laws.ui_of(s)), Support.domain(ui0), Shape.play_domain(events, cap, K.start(ui0))), inbase)
  +left = Logs.play_append(events, [K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}, K.PressUndo{}], cap, K.start(ui0))
  +right = Logs.play_append(events, [K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}], cap, K.start(ui0))
  %Equal.sym(K.Session, Laws.run_then(cap, ui0, events, [K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}, K.PressUndo{}]), K.play([K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}, K.PressUndo{}], cap, s), left) : {Laws.ui_of(_) == Laws.ui_of(Laws.run_then(cap, ui0, events, [K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}])) : List<&2, K.Slot>}
  %Equal.sym(K.Session, Laws.run_then(cap, ui0, events, [K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}]), K.play([K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}], cap, s), right) : {Laws.ui_of(K.play([K.Act{K.System{}, tag, [K.Slot{f, v}], Nil{}}, K.PressUndo{}], cap, s)) == Laws.ui_of(_) : List<&2, K.Slot>}
  Reply.reply_session(s, cap, i, o, t, cs, rest, f, b, a, v, tag, top_copy, incurrent, recorded_copy, replied)


def Laws.undo_redo_round_trip(cap, ui0, events, restores):
  +s = Laws.run(cap, ui0, events)
  %Equal.sym(K.Session, Laws.run_then(cap, ui0, events, [K.PressUndo{}, K.PressRedo{}]), K.play([K.PressUndo{}, K.PressRedo{}], cap, s), Logs.play_append(events, [K.PressUndo{}, K.PressRedo{}], cap, K.start(ui0))) : {_ == s : K.Session}
  RoundTrip.session(s, cap, Support.domain(ui0), Shape.play_domain(events, cap, K.start(ui0)), Shape.reachable(cap, ui0, events), Laws.session_done_within_cap(cap, ui0, events), restores)

def Laws.origin_skipped_field_is_exact(cap, ui0, events, o, sets, f, whole):
  Skipped.session(Laws.run(cap, ui0, events), o, sets, f, whole)

def Laws.origin_reverts_own_field(cap, ui0, events, o, sets, f, whole, owned, still):
  +s = Laws.run(cap, ui0, events)
  %Equal.sym(K.Session, Laws.run_then(cap, ui0, events, [K.UndoBy{o, sets}]), K.step_session(s, K.UndoBy{o, sets}, cap), Logs.play_append(events, [K.UndoBy{o, sets}], cap, K.start(ui0))) : {Some{K.lookup(Laws.ui_of(_), f)} == Laws.run_before(Laws.done_of(s), o, f) : Maybe<&2, K.Value>}
  %Equal.sym(K.Session, K.step_session(s, K.UndoBy{o, sets}, cap), K.step_session(s, K.UndoBy{o, sets}, 0n), Avoid.session_cap(s, o, sets, cap)) : {Some{K.lookup(Laws.ui_of(_), f)} == Laws.run_before(Laws.done_of(s), o, f) : Maybe<&2, K.Value>}
  OriginRestore.session(s, o, sets, f, Support.domain(ui0), Shape.play_domain(events, cap, K.start(ui0)), Shape.reachable(cap, ui0, events), whole, owned, still)

def Laws.order_within_cap(cap, screens, events, k):
  OrderBounds.play(events, cap, K.fresh_world(screens), k, OrderBounds.zero_bound(cap))


def Laws.origin_keeps_member_it_does_not_own(cap, ui0, events, o, sets, f, m, set, shaped, other):
  +s = Laws.run(cap, ui0, events)
  %Equal.sym(K.Session, Laws.run_then(cap, ui0, events, [K.UndoBy{o, sets}]), K.step_session(s, K.UndoBy{o, sets}, cap), Logs.play_append(events, [K.UndoBy{o, sets}], cap, K.start(ui0))) : {Laws.in_set(K.lookup(Laws.ui_of(_), f), m) == Laws.in_set(K.lookup(Laws.ui_of(s), f), m) : Bool}
  %Equal.sym(K.Session, K.step_session(s, K.UndoBy{o, sets}, cap), K.step_session(s, K.UndoBy{o, sets}, 0n), Avoid.session_cap(s, o, sets, cap)) : {Laws.in_set(K.lookup(Laws.ui_of(_), f), m) == Laws.in_set(K.lookup(Laws.ui_of(s), f), m) : Bool}
  MemberAvoid.session(s, o, sets, f, m, set, MemberDecision.other(Laws.done_of(s), o, f, m, Laws.in_set(K.lookup(Laws.ui_of(s), f), m), other))

def Laws.origin_skips_changed_member(cap, ui0, events, o, sets, f, m, set, shaped, owned, since):
  +s = Laws.run(cap, ui0, events)
  %Equal.sym(K.Session, Laws.run_then(cap, ui0, events, [K.UndoBy{o, sets}]), K.step_session(s, K.UndoBy{o, sets}, cap), Logs.play_append(events, [K.UndoBy{o, sets}], cap, K.start(ui0))) : {Laws.in_set(K.lookup(Laws.ui_of(_), f), m) == Laws.in_set(K.lookup(Laws.ui_of(s), f), m) : Bool}
  %Equal.sym(K.Session, K.step_session(s, K.UndoBy{o, sets}, cap), K.step_session(s, K.UndoBy{o, sets}, 0n), Avoid.session_cap(s, o, sets, cap)) : {Laws.in_set(K.lookup(Laws.ui_of(_), f), m) == Laws.in_set(K.lookup(Laws.ui_of(s), f), m) : Bool}
  MemberAvoid.session(s, o, sets, f, m, set, MemberDecision.since(Laws.done_of(s), o, f, m, Laws.in_set(K.lookup(Laws.ui_of(s), f), m), since))


def Laws.origin_reverts_own_member(cap, ui0, events, o, sets, f, m, set, shaped, owned, still):
  +s = Laws.run(cap, ui0, events)
  %Equal.sym(K.Session, Laws.run_then(cap, ui0, events, [K.UndoBy{o, sets}]), K.step_session(s, K.UndoBy{o, sets}, cap), Logs.play_append(events, [K.UndoBy{o, sets}], cap, K.start(ui0))) : {Some{Laws.in_set(K.lookup(Laws.ui_of(_), f), m)} == Laws.member_before(Laws.done_of(s), o, f, m) : Maybe<&2, Bool>}
  %Equal.sym(K.Session, K.step_session(s, K.UndoBy{o, sets}, cap), K.step_session(s, K.UndoBy{o, sets}, 0n), Avoid.session_cap(s, o, sets, cap)) : {Some{Laws.in_set(K.lookup(Laws.ui_of(_), f), m)} == Laws.member_before(Laws.done_of(s), o, f, m) : Maybe<&2, Bool>}
  MemberRestore.session(s, o, sets, f, m, Support.domain(ui0), Shape.play_domain(events, cap, K.start(ui0)), Shape.reachable(cap, ui0, events), SetShape.reachable(cap, ui0, events, sets, shaped), set, owned, still)


def Laws.origin_skipped_set_field_is_exact(cap, ui0, events, o, sets, f, set, shaped):
  MemberSkipped.session(Laws.run(cap, ui0, events), o, sets, f, set)


def Laws.no_redo_after_new_step(cap, screens, events, k, key, ui, st, o, t, edits, fx, found, step):
  match cap:
    case 0n:
      %Equal.sym(K.Order, K.order_of(Laws.wrun_then(0n, screens, events, [K.WAct{k, o, t, edits, fx}])), WorldZero.empty(), WorldZero.reachable(screens, List.append(&2, K.WOp, events, [K.WAct{k, o, t, edits, fx}]))) : {K.next_screen(_, True{}) == None{} : Maybe<&2, Nat>}
      {==}
    case 1n+(+room):
      +w = Laws.wrun(1n+room, screens, events)
      %Equal.sym(K.World, Laws.wrun_then(1n+room, screens, events, [K.WAct{k, o, t, edits, fx}]), K.step_world(K.WAct{k, o, t, edits, fx}, 1n+room, w), Logs.world_append(events, [K.WAct{k, o, t, edits, fx}], 1n+room, K.fresh_world(screens))) : {K.next_screen(K.order_of(_), True{}) == None{} : Maybe<&2, Nat>}
      NewStep.after(w, room, k, key, ui, st, o, t, edits, fx, WorldClock.reachable(1n+room, screens, events), found, step)


def Laws.origin_set_keeps_order(cap, ui0, events, o, sets, f, set, shaped):
  +s = Laws.run(cap, ui0, events)
  %Equal.sym(K.Session, Laws.run_then(cap, ui0, events, [K.UndoBy{o, sets}]), K.step_session(s, K.UndoBy{o, sets}, cap), Logs.play_append(events, [K.UndoBy{o, sets}], cap, K.start(ui0))) : {Laws.ordered_merge(K.members(K.lookup(Laws.ui_of(s), f)), K.members(K.lookup(Laws.ui_of(_), f))) == True{} : Bool}
  %Equal.sym(K.Session, K.step_session(s, K.UndoBy{o, sets}, cap), K.step_session(s, K.UndoBy{o, sets}, 0n), Avoid.session_cap(s, o, sets, cap)) : {Laws.ordered_merge(K.members(K.lookup(Laws.ui_of(s), f)), K.members(K.lookup(Laws.ui_of(_), f))) == True{} : Bool}
  SetOrder.session(s, o, sets, f, set, SetShape.reachable(cap, ui0, events, sets, shaped))


def Laws.indexes_unique_per_screen(cap, screens, events, k):
  WorldIndexes.query(Laws.wrun(cap, screens, events), k, WorldIndexes.reachable(cap, screens, events))


def Laws.order_done_matches_stacks(cap, screens, events, k):
  WorldCorrespondence.done(cap, screens, events, k)

def Laws.order_undone_matches_stacks(cap, screens, events, k):
  WorldCorrespondence.undone(cap, screens, events, k)


def Laws.cmd_z_consumes_newest_item(cap, screens, events, k, i, rest, newest):
  WorldCommands.run_consumes(False{}, cap, screens, events, k, i, rest, newest)

def Laws.cmd_shift_z_consumes_newest_item(cap, screens, events, k, i, rest, newest):
  WorldCommands.run_consumes(True{}, cap, screens, events, k, i, rest, newest)

def Laws.undo_restore_enables_redo(cap, screens, events, k, key, ui, st, target, found, restores):
  +w = Laws.wrun(cap, screens, events)
  +hr = L.subst(Maybe<&2, K.Screen>, Some{K.Screen{key, ui, st}}, K.screen_get(K.screens_of(w), k), z => {WorldCommands.flag(False{}, cap, z) == True{} : Bool}, Equal.sym(Maybe<&2, K.Screen>, K.screen_get(K.screens_of(w), k), Some{K.Screen{key, ui, st}}, found), restores)
  WorldCommands.run_restores(cap, screens, events, k, target, hr)


def Laws.order_keeps_time_order(cap, screens, events, ev):
  WorldTime.run(cap, screens, events, ev)
