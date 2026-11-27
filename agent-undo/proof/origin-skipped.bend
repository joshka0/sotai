import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./equality.bend as E
import ./origin-candidates.bend as C
import ./fields.bend as F

def skip(v: K.Verdict) -> Bool:
  match v:
    case K.Skip{}: True{}
    case _: False{}

def skipped(acc: K.FieldAcc) -> List<&2, Nat>:
  match acc:
    case K.FieldAcc{p, s}: s

def mem_append(xs: List<&2, Nat>, +ys: List<&2, Nat>, +f: Nat) -> {K.mem(List.append(&2, Nat, xs, ys), f) == K.mem(xs, f) || K.mem(ys, f) : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      %Equal.sym(Bool, K.mem(List.append(&2, Nat, rest, ys), f), K.mem(rest, f) || K.mem(ys, f), mem_append(rest, ys, f)) : {Nat.is_eq(x, f) || _ == (Nat.is_eq(x, f) || K.mem(rest, f)) || K.mem(ys, f) : Bool}
      C.or_assoc(Nat.is_eq(x, f), K.mem(rest, f), K.mem(ys, f))

def append_self(+xs: List<&2, Nat>, +f: Nat) -> {K.mem(List.append(&2, Nat, xs, [f]), f) == True{} : Bool}:
  F.mem_append_right(xs, [f], f, L.or_true_l(Nat.is_eq(f, f), False{}, N.is_eq_refl(f)))

def append_other(+xs: List<&2, Nat>, +g: Nat, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}) -> {K.mem(List.append(&2, Nat, xs, [g]), f) == K.mem(xs, f) : Bool}:
  %Equal.sym(Bool, K.mem(List.append(&2, Nat, xs, [g]), f), K.mem(xs, f) || K.mem([g], f), mem_append(xs, [g], f)) : {_ == K.mem(xs, f) : Bool}
  %Equal.sym(Bool, Nat.is_eq(g, f), False{}, ne) : {K.mem(xs, f) || (_ || False{}) == K.mem(xs, f) : Bool}
  C.or_swap(K.mem(xs, f), False{})

def whole_self(acc: K.FieldAcc, v: K.Verdict, +f: Nat) -> {K.mem(skipped(K.whole_apply(acc, v, f)), f) == K.mem(skipped(acc), f) || skip(v) : Bool}:
  match acc v:
    case K.FieldAcc{p, +s} K.Skip{}:
      Equal.trans(Bool, K.mem(List.append(&2, Nat, s, [f]), f), True{}, K.mem(s, f) || True{}, append_self(s, f), Equal.sym(Bool, K.mem(s, f) || True{}, True{}, L.or_true_r(K.mem(s, f), True{}, {==})))
    case K.FieldAcc{p, +s} K.Keep{}: Equal.sym(Bool, K.mem(s, f) || False{}, K.mem(s, f), C.or_swap(K.mem(s, f), False{}))
    case K.FieldAcc{p, +s} K.Put{v}: Equal.sym(Bool, K.mem(s, f) || False{}, K.mem(s, f), C.or_swap(K.mem(s, f), False{}))

def whole_other(acc: K.FieldAcc, v: K.Verdict, +g: Nat, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}) -> {K.mem(skipped(K.whole_apply(acc, v, g)), f) == K.mem(skipped(acc), f) : Bool}:
  match acc v:
    case K.FieldAcc{p, s} K.Skip{}: append_other(s, g, f, ne)
    case K.FieldAcc{p, s} K.Keep{}: {==}
    case K.FieldAcc{p, s} K.Put{v}: {==}

def set_other(r: K.SetAcc, +g: Nat, acc: K.FieldAcc, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}) -> {K.mem(skipped(K.set_finish(r, g, acc)), f) == K.mem(skipped(acc), f) : Bool}:
  match r acc:
    case K.SetAcc{res, changed, True{}} K.FieldAcc{p, s}: append_other(s, g, f, ne)
    case K.SetAcc{res, changed, False{}} K.FieldAcc{p, s}: {==}

def choice_other(c: Bool, +r: K.SetAcc, +v: K.Verdict, +acc: K.FieldAcc, +g: Nat, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}) -> {K.mem(skipped(Bool.pick(Unit -> K.FieldAcc, c, u => K.set_finish(r, g, acc), u => K.whole_apply(acc, v, g))(Unit{})), f) == K.mem(skipped(acc), f) : Bool}:
  match c:
    case True{}: set_other(r, g, acc, f, ne)
    case False{}: whole_other(acc, v, g, f, ne)

def step_self(+f: Nat, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +whole: {K.mem(sets, f) == False{} : Bool}) -> {K.mem(skipped(K.field_go([f], o, done, oldest, ui, sets, acc)), f) == K.mem(skipped(acc), f) || skip(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))) : Bool}:
  +r = K.set_go(K.touched_members(oldest, o, f, Nil{}), o, f, done, K.members(K.lookup(ui, f)), K.SetAcc{K.members(K.lookup(ui, f)), False{}, False{}})
  +v = K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))
  %Equal.sym(K.FieldAcc, K.field_go([f], o, done, oldest, ui, sets, acc), K.whole_apply(acc, v, f), L.pick_f(K.FieldAcc, K.set_finish(r, f, acc), K.whole_apply(acc, v, f), K.mem(sets, f), whole)) : {K.mem(skipped(_), f) == K.mem(skipped(acc), f) || skip(v) : Bool}
  whole_self(acc, v, f)

def step(+g: Nat, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +whole: {K.mem(sets, f) == False{} : Bool}) -> {K.mem(skipped(K.field_go([g], o, done, oldest, ui, sets, acc)), f) == K.mem(skipped(acc), f) || (Nat.is_eq(g, f) && skip(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)))) : Bool}:
  L.bool_cases({K.mem(skipped(K.field_go([g], o, done, oldest, ui, sets, acc)), f) == K.mem(skipped(acc), f) || (Nat.is_eq(g, f) && skip(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)))) : Bool}, Nat.is_eq(g, f),
    +yes =>
      %Equal.sym(Nat, g, f, N.eq_of_is_eq(g, f, yes)) : {K.mem(skipped(K.field_go([_], o, done, oldest, ui, sets, acc)), f) == K.mem(skipped(acc), f) || (Nat.is_eq(g, f) && skip(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)))) : Bool}
      %Equal.sym(Bool, Nat.is_eq(g, f), True{}, yes) : {K.mem(skipped(K.field_go([f], o, done, oldest, ui, sets, acc)), f) == K.mem(skipped(acc), f) || (_ && skip(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)))) : Bool}
      step_self(f, o, done, oldest, ui, sets, acc, whole),
    +no =>
      %Equal.sym(Bool, Nat.is_eq(g, f), False{}, no) : {K.mem(skipped(K.field_go([g], o, done, oldest, ui, sets, acc)), f) == K.mem(skipped(acc), f) || (_ && skip(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)))) : Bool}
      %Equal.sym(Bool, K.mem(skipped(acc), f) || False{}, K.mem(skipped(acc), f), C.or_swap(K.mem(skipped(acc), f), False{})) : {K.mem(skipped(K.field_go([g], o, done, oldest, ui, sets, acc)), f) == _ : Bool}
      choice_other(K.mem(sets, g), K.set_go(K.touched_members(oldest, o, g, Nil{}), o, g, done, K.members(K.lookup(ui, g)), K.SetAcc{K.members(K.lookup(ui, g)), False{}, False{}}), K.run_rule(K.field_hits(done, g), o, K.lookup(ui, g)), acc, g, f, no))

def distribute(a: Bool, b: Bool, c: Bool, d: Bool) -> {(a || (b && d)) || (c && d) == a || ((b || c) && d) : Bool}:
  match a b c d:
    case True{} True{} True{} True{}: {==}
    case True{} True{} True{} False{}: {==}
    case True{} True{} False{} True{}: {==}
    case True{} True{} False{} False{}: {==}
    case True{} False{} True{} True{}: {==}
    case True{} False{} True{} False{}: {==}
    case True{} False{} False{} True{}: {==}
    case True{} False{} False{} False{}: {==}
    case False{} True{} True{} True{}: {==}
    case False{} True{} True{} False{}: {==}
    case False{} True{} False{} True{}: {==}
    case False{} True{} False{} False{}: {==}
    case False{} False{} True{} True{}: {==}
    case False{} False{} True{} False{}: {==}
    case False{} False{} False{} True{}: {==}
    case False{} False{} False{} False{}: {==}

def fields(fs: List<&2, Nat>, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +whole: {K.mem(sets, f) == False{} : Bool}) -> {K.mem(skipped(K.field_go(fs, o, done, oldest, ui, sets, acc)), f) == K.mem(skipped(acc), f) || (K.mem(fs, f) && skip(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)))) : Bool}:
  match fs:
    case Nil{}: Equal.sym(Bool, K.mem(skipped(acc), f) || False{}, K.mem(skipped(acc), f), C.or_swap(K.mem(skipped(acc), f), False{}))
    case Con{+g, +rest}:
      +next = K.field_go([g], o, done, oldest, ui, sets, acc)
      +q = skip(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)))
      %Equal.sym(Bool, K.mem(skipped(K.field_go(rest, o, done, oldest, ui, sets, next)), f), K.mem(skipped(next), f) || (K.mem(rest, f) && q), fields(rest, o, done, oldest, ui, sets, next, f, whole)) : {_ == K.mem(skipped(acc), f) || ((Nat.is_eq(g, f) || K.mem(rest, f)) && q) : Bool}
      %Equal.sym(Bool, K.mem(skipped(next), f), K.mem(skipped(acc), f) || (Nat.is_eq(g, f) && q), step(g, o, done, oldest, ui, sets, acc, f, whole)) : {_ || (K.mem(rest, f) && q) == K.mem(skipped(acc), f) || ((Nat.is_eq(g, f) || K.mem(rest, f)) && q) : Bool}
      distribute(K.mem(skipped(acc), f), Nat.is_eq(g, f), K.mem(rest, f), q)

def decision_branch(co: Bool, cv: Bool, +v: K.Value) -> {skip(Bool.pick(Unit -> K.Verdict, co, u => Bool.pick(K.Verdict, cv, K.Put{v}, K.Skip{}), u => K.Keep{})(Unit{})) == co && Bool.not(cv) : Bool}:
  match co cv:
    case True{} True{}: {==}
    case True{} False{}: {==}
    case False{} True{}: {==}
    case False{} False{}: {==}

def decision_step(c: Maybe<&2, K.Change>, +eo: K.Origin, +tailhits: List<&2, K.Hit>, +tailowner: Maybe<&2, K.Origin>, +tailafter: Maybe<&2, K.Value>, +o: K.Origin, +now: K.Value, +ih: {skip(K.run_rule(tailhits, o, now)) == Laws.changer_match(tailowner, o) && Bool.not(Laws.holds_value(tailafter, now)) : Bool}) -> {skip(K.run_rule(K.hit_onto(c, eo, tailhits), o, now)) == Laws.changer_match(Bool.pick(Unit -> Maybe<&2, K.Origin>, Maybe.is_some(&2, K.Change, c), u => Some{eo}, u => tailowner)(Unit{}), o) && Bool.not(Laws.holds_value(Laws.after_or(c, tailafter), now)) : Bool}:
  match c:
    case None{}: ih
    case Some{K.Change{f, +b, +a}}:
      Equal.trans(Bool, skip(K.run_rule(K.Hit{eo, b, a} <> tailhits, o, now)), K.origin_eq(o, eo) && Bool.not(K.value_eq(now, a)), K.origin_eq(eo, o) && Bool.not(K.value_eq(a, now)), decision_branch(K.origin_eq(o, eo), K.value_eq(now, a), K.run_start(tailhits, o, b)), E.and_eq(K.origin_eq(o, eo), K.origin_eq(eo, o), Bool.not(K.value_eq(now, a)), Bool.not(K.value_eq(a, now)), E.origin_sym(o, eo), Equal.cong(Bool, Bool, x => Bool.not(x), K.value_eq(now, a), K.value_eq(a, now), E.value_sym(now, a))))

def decision(done: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +now: K.Value) -> {skip(K.run_rule(K.field_hits(done, f), o, now)) == Laws.changer_is(done, f, o) && Bool.not(Laws.is_newest_after(done, f, now)) : Bool}:
  match done:
    case Nil{}: {==}
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      %Equal.sym(Maybe<&2, K.Change>, K.change_of(cs, f), Laws.change_at(cs, f), E.change_of(cs, f)) : {skip(K.run_rule(K.hit_onto(_, eo, K.field_hits(rest, f)), o, now)) == Laws.changer_is(K.Entry{i, eo, t, k, cs} <> rest, f, o) && Bool.not(Laws.is_newest_after(K.Entry{i, eo, t, k, cs} <> rest, f, now)) : Bool}
      decision_step(Laws.change_at(cs, f), eo, K.field_hits(rest, f), Laws.newest_changer(rest, f), Laws.newest_after(rest, f), o, now, decision(rest, o, f, now))

def result_member(acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +f: Nat) -> {K.mem(Laws.origin_skipped(K.origin_result(acc, o, done)), f) == K.mem(skipped(acc), f) : Bool}:
  match acc:
    case K.FieldAcc{p, s}: {==}

def choice_member(c: Bool, +acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +f: Nat) -> {K.mem(Laws.origin_skipped(Bool.pick(Unit -> K.OriginUndo, c, u => K.origin_result(acc, o, done), u => K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}})(Unit{})), f) == c && K.mem(skipped(acc), f) : Bool}:
  match c:
    case True{}: result_member(acc, o, done, f)
    case False{}: {==}

def and_assoc(a: Bool, b: Bool, c: Bool) -> {a && (b && c) == (a && b) && c : Bool}:
  match a:
    case True{}: {==}
    case False{}: {==}

def gate(+c: Bool, +p: Bool, q: Bool, ready: {q == True{} : Bool} -> {c && p == True{} : Bool}) -> {c && (p && q) == q : Bool}:
  match q:
    case True{}:
      %Equal.sym(Bool, c && (p && True{}), (c && p) && True{}, and_assoc(c, p, True{})) : {_ == True{} : Bool}
      %Equal.sym(Bool, c && p, True{}, ready({==})) : {_ && True{} == True{} : Bool}
      {==}
    case False{}:
      L.and_f_r(c, p && False{}, L.and_f_r(p, False{}, {==}))

def exact(+done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +f: Nat, +whole: {K.mem(sets, f) == False{} : Bool}) -> {K.mem(Laws.origin_skipped(K.undo_origin(K.Stack{done, undone}, o, ui, sets)), f) == Laws.changer_is(done, f, o) && Bool.not(Laws.is_newest_after(done, f, K.lookup(ui, f))) : Bool}:
  +oldest = List.reverse(&2, K.Entry, done)
  +fs = K.origin_fields(oldest, o, Nil{})
  +acc = K.field_go(fs, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}})
  +q = Laws.changer_is(done, f, o) && Bool.not(Laws.is_newest_after(done, f, K.lookup(ui, f)))
  %Equal.sym(Bool, K.mem(Laws.origin_skipped(K.undo_origin(K.Stack{done, undone}, o, ui, sets)), f), K.has_origin(done, o) && K.mem(skipped(acc), f), choice_member(K.has_origin(done, o), acc, o, done, undone, f)) : {_ == q : Bool}
  %Equal.sym(Bool, K.mem(skipped(acc), f), K.mem(fs, f) && skip(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))), fields(fs, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}}, f, whole)) : {K.has_origin(done, o) && _ == q : Bool}
  %Equal.sym(Bool, skip(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))), q, decision(done, o, f, K.lookup(ui, f))) : {K.has_origin(done, o) && (K.mem(fs, f) && _) == q : Bool}
  gate(K.has_origin(done, o), K.mem(fs, f), q,
    +hq =>
      +owned = C.owned(done, o, f, L.and_l(Laws.changer_is(done, f, o), Bool.not(Laws.is_newest_after(done, f, K.lookup(ui, f))), hq))
      +present = Equal.trans(Bool, K.mem(fs, f), C.any(done, o, f), True{}, C.reversed_candidates(done, o, f), L.and_l(C.any(done, o, f), K.has_origin(done, o), owned))
      L.and_i(K.has_origin(done, o), K.mem(fs, f), L.and_r(C.any(done, o, f), K.has_origin(done, o), owned), present))

def session(s: K.Session, +o: K.Origin, +sets: List<&2, Nat>, +f: Nat, +whole: {K.mem(sets, f) == False{} : Bool}) -> {K.mem(Laws.origin_skipped(K.undo_origin(Laws.session_stack(s), o, Laws.ui_of(s), sets)), f) == Laws.changer_is(Laws.done_of(s), f, o) && Bool.not(Laws.is_newest_after(Laws.done_of(s), f, K.lookup(Laws.ui_of(s), f))) : Bool}:
  match s:
    case K.Session{+ui, K.Stack{+done, +undone}, clock}: exact(done, undone, o, ui, sets, f, whole)
