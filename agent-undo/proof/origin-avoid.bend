import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./ui.bend as Ui

def no_put(v: K.Verdict) -> Bool:
  match v:
    case K.Keep{}: True{}
    case K.Skip{}: True{}
    case K.Put{value}: False{}

def patch_of(a: K.FieldAcc) -> List<&2, K.Slot>:
  match a:
    case K.FieldAcc{p, s}: p

def whole_other(acc: K.FieldAcc, v: K.Verdict, +g: Nat, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}, +h: {Ui.avoids(patch_of(acc), f) == True{} : Bool}) -> {Ui.avoids(patch_of(K.whole_apply(acc, v, g)), f) == True{} : Bool}:
  match acc v:
    case K.FieldAcc{patch, skipped} K.Keep{}: h
    case K.FieldAcc{patch, skipped} K.Skip{}: h
    case K.FieldAcc{+patch, skipped} K.Put{+value}: Ui.avoids_put(patch, g, value, f, ne, h)

def whole_self(acc: K.FieldAcc, v: K.Verdict, +f: Nat, +np: {no_put(v) == True{} : Bool}, +h: {Ui.avoids(patch_of(acc), f) == True{} : Bool}) -> {Ui.avoids(patch_of(K.whole_apply(acc, v, f)), f) == True{} : Bool}:
  match acc v:
    case K.FieldAcc{patch, skipped} K.Keep{}: h
    case K.FieldAcc{patch, skipped} K.Skip{}: h
    case K.FieldAcc{+patch, skipped} K.Put{+value}: L.absurd_ft({Ui.avoids(K.put_slot(patch, f, value), f) == True{} : Bool}, np)

def set_other(r: K.SetAcc, +g: Nat, acc: K.FieldAcc, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}, +h: {Ui.avoids(patch_of(acc), f) == True{} : Bool}) -> {Ui.avoids(patch_of(K.set_finish(r, g, acc)), f) == True{} : Bool}:
  match r acc:
    case K.SetAcc{+res, True{}, skip} K.FieldAcc{+patch, skipped}: Ui.avoids_put(patch, g, K.Arr{res}, f, ne, h)
    case K.SetAcc{res, False{}, skip} K.FieldAcc{patch, skipped}: h

def step_other(c: Bool, +r: K.SetAcc, +v: K.Verdict, +acc: K.FieldAcc, +g: Nat, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}, +h: {Ui.avoids(patch_of(acc), f) == True{} : Bool}) -> {Ui.avoids(patch_of(Bool.pick(Unit -> K.FieldAcc, c, u => K.set_finish(r, g, acc), u => K.whole_apply(acc, v, g))(Unit{})), f) == True{} : Bool}:
  match c:
    case True{}: set_other(r, g, acc, f, ne, h)
    case False{}: whole_other(acc, v, g, f, ne, h)

def step_self(+f: Nat, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +current: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +whole: {K.mem(sets, f) == False{} : Bool}, +np: {no_put(K.run_rule(K.field_hits(done, f), o, K.lookup(current, f))) == True{} : Bool}, +h: {Ui.avoids(patch_of(acc), f) == True{} : Bool}) -> {Ui.avoids(patch_of(K.field_go([f], o, done, oldest, current, sets, acc)), f) == True{} : Bool}:
  +r = K.set_go(K.touched_members(oldest, o, f, Nil{}), o, f, done, K.members(K.lookup(current, f)), K.SetAcc{K.members(K.lookup(current, f)), False{}, False{}})
  +v = K.run_rule(K.field_hits(done, f), o, K.lookup(current, f))
  %Equal.sym(K.FieldAcc, K.field_go([f], o, done, oldest, current, sets, acc), K.whole_apply(acc, v, f), L.pick_f(K.FieldAcc, K.set_finish(r, f, acc), K.whole_apply(acc, v, f), K.mem(sets, f), whole)) : {Ui.avoids(patch_of(_), f) == True{} : Bool}
  whole_self(acc, v, f, np, h)

def step_avoids(+g: Nat, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +current: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +whole: {K.mem(sets, f) == False{} : Bool}, +np: {no_put(K.run_rule(K.field_hits(done, f), o, K.lookup(current, f))) == True{} : Bool}, +h: {Ui.avoids(patch_of(acc), f) == True{} : Bool}) -> {Ui.avoids(patch_of(K.field_go([g], o, done, oldest, current, sets, acc)), f) == True{} : Bool}:
  L.bool_cases({Ui.avoids(patch_of(K.field_go([g], o, done, oldest, current, sets, acc)), f) == True{} : Bool}, Nat.is_eq(g, f),
    +yes =>
      %Equal.sym(Nat, g, f, N.eq_of_is_eq(g, f, yes)) : {Ui.avoids(patch_of(K.field_go([_], o, done, oldest, current, sets, acc)), f) == True{} : Bool}
      step_self(f, o, done, oldest, current, sets, acc, whole, np, h),
    +no => step_other(K.mem(sets, g), K.set_go(K.touched_members(oldest, o, g, Nil{}), o, g, done, K.members(K.lookup(current, g)), K.SetAcc{K.members(K.lookup(current, g)), False{}, False{}}), K.run_rule(K.field_hits(done, g), o, K.lookup(current, g)), acc, g, f, no, h))

def fields_avoid(fields: List<&2, Nat>, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +current: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +whole: {K.mem(sets, f) == False{} : Bool}, +np: {no_put(K.run_rule(K.field_hits(done, f), o, K.lookup(current, f))) == True{} : Bool}, +h: {Ui.avoids(patch_of(acc), f) == True{} : Bool}) -> {Ui.avoids(patch_of(K.field_go(fields, o, done, oldest, current, sets, acc)), f) == True{} : Bool}:
  match fields:
    case Nil{}: h
    case Con{+g, +rest}:
      fields_avoid(rest, o, done, oldest, current, sets, K.field_go([g], o, done, oldest, current, sets, acc), f, whole, np, step_avoids(g, o, done, oldest, current, sets, acc, f, whole, np, h))

def some_apply(patch: List<&2, K.Slot>, +ui: List<&2, K.Slot>) -> {K.apply_maybe(K.some_patch(patch), ui) == K.apply(patch, ui) : List<&2, K.Slot>}:
  match patch:
    case Nil{}: {==}
    case Con{s, ss}: {==}

def result_keeps(acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +clock: Nat, +f: Nat, +h: {Ui.avoids(patch_of(acc), f) == True{} : Bool}) -> {K.lookup(Laws.ui_of(K.origin_session(K.origin_result(acc, o, done), ui, clock)), f) == K.lookup(ui, f) : K.Value}:
  match acc:
    case K.FieldAcc{+patch, skipped}:
      Equal.trans(K.Value, K.lookup(K.apply_maybe(K.some_patch(patch), ui), f), K.lookup(K.apply(patch, ui), f), K.lookup(ui, f), Equal.cong(List<&2, K.Slot>, K.Value, x => K.lookup(x, f), K.apply_maybe(K.some_patch(patch), ui), K.apply(patch, ui), some_apply(patch, ui)), Ui.apply_avoids(patch, ui, f, h))

def choice_keeps(c: Bool, +acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +clock: Nat, +f: Nat, +h: {Ui.avoids(patch_of(acc), f) == True{} : Bool}) -> {K.lookup(Laws.ui_of(K.origin_session(Bool.pick(Unit -> K.OriginUndo, c, u => K.origin_result(acc, o, done), u => K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}})(Unit{}), ui, clock)), f) == K.lookup(ui, f) : K.Value}:
  match c:
    case True{}: result_keeps(acc, o, done, ui, clock, f, h)
    case False{}: {==}

def origin_keeps(+done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +clock: Nat, +f: Nat, +whole: {K.mem(sets, f) == False{} : Bool}, +np: {no_put(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))) == True{} : Bool}) -> {K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f) == K.lookup(ui, f) : K.Value}:
  +oldest = List.reverse(&2, K.Entry, done)
  +fields = K.origin_fields(oldest, o, Nil{})
  +acc = K.field_go(fields, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}})
  choice_keeps(K.has_origin(done, o), acc, o, done, undone, ui, clock, f, fields_avoid(fields, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}}, f, whole, np, {==}))

def session_keeps(s: K.Session, +o: K.Origin, +sets: List<&2, Nat>, +f: Nat, +whole: {K.mem(sets, f) == False{} : Bool}, +np: {no_put(K.run_rule(K.field_hits(Laws.done_of(s), f), o, K.lookup(Laws.ui_of(s), f))) == True{} : Bool}) -> {K.lookup(Laws.ui_of(K.step_session(s, K.UndoBy{o, sets}, 0n)), f) == K.lookup(Laws.ui_of(s), f) : K.Value}:
  match s:
    case K.Session{+ui, K.Stack{+done, +undone}, +clock}: origin_keeps(done, undone, o, ui, sets, clock, f, whole, np)

def session_cap(s: K.Session, +o: K.Origin, +sets: List<&2, Nat>, +cap: Nat) -> {K.step_session(s, K.UndoBy{o, sets}, cap) == K.step_session(s, K.UndoBy{o, sets}, 0n) : K.Session}:
  match s:
    case K.Session{ui, st, clock}: {==}
