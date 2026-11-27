import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./origin-candidates.bend as C
import ./origin-restore.bend as R
import ./origin-avoid.bend as A
import ./member-decision.bend as D

def result(a: K.SetAcc) -> List<&2, Nat>:
  match a:
    case K.SetAcc{r, c, s}: r

def mem_append(xs: List<&2, Nat>, +ys: List<&2, Nat>, +m: Nat) -> {K.mem(List.append(&2, Nat, xs, ys), m) == K.mem(xs, m) || K.mem(ys, m) : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      %Equal.sym(Bool, K.mem(List.append(&2, Nat, rest, ys), m), K.mem(rest, m) || K.mem(ys, m), mem_append(rest, ys, m)) : {Nat.is_eq(x, m) || _ == (Nat.is_eq(x, m) || K.mem(rest, m)) || K.mem(ys, m) : Bool}
      C.or_assoc(Nat.is_eq(x, m), K.mem(rest, m), K.mem(ys, m))

def append_other(+xs: List<&2, Nat>, +x: Nat, +m: Nat, +ne: {Nat.is_eq(x, m) == False{} : Bool}) -> {K.mem(List.append(&2, Nat, xs, [x]), m) == K.mem(xs, m) : Bool}:
  %Equal.sym(Bool, K.mem(List.append(&2, Nat, xs, [x]), m), K.mem(xs, m) || (Nat.is_eq(x, m) || False{}), mem_append(xs, [x], m)) : {_ == K.mem(xs, m) : Bool}
  %Equal.sym(Bool, Nat.is_eq(x, m), False{}, ne) : {K.mem(xs, m) || (_ || False{}) == K.mem(xs, m) : Bool}
  C.or_swap(K.mem(xs, m), False{})

def remove_other(xs: List<&2, Nat>, +x: Nat, +m: Nat, +ne: {Nat.is_eq(x, m) == False{} : Bool}) -> {K.mem(K.remove_first(xs, x), m) == K.mem(xs, m) : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+h, +rest}:
      L.bool_cases({K.mem(K.remove_first(h <> rest, x), m) == K.mem(h <> rest, m) : Bool}, Nat.is_eq(h, x),
        +yes =>
          +hm = L.subst(Nat, x, h, z => {Nat.is_eq(z, m) == False{} : Bool}, Equal.sym(Nat, h, x, N.eq_of_is_eq(h, x, yes)), ne)
          %Equal.sym(List<&2, Nat>, K.remove_first(h <> rest, x), rest, L.pick_t(List<&2, Nat>, rest, h <> K.remove_first(rest, x), Nat.is_eq(h, x), yes)) : {K.mem(_, m) == Nat.is_eq(h, m) || K.mem(rest, m) : Bool}
          %Equal.sym(Bool, Nat.is_eq(h, m), False{}, hm) : {K.mem(rest, m) == _ || K.mem(rest, m) : Bool}
          {==},
        +no =>
          %Equal.sym(List<&2, Nat>, K.remove_first(h <> rest, x), h <> K.remove_first(rest, x), L.pick_f(List<&2, Nat>, rest, h <> K.remove_first(rest, x), Nat.is_eq(h, x), no)) : {K.mem(_, m) == Nat.is_eq(h, m) || K.mem(rest, m) : Bool}
          Equal.cong(Bool, Bool, z => Nat.is_eq(h, m) || z, K.mem(K.remove_first(rest, x), m), K.mem(rest, m), remove_other(rest, x, m, ne)))

def choice(c: Bool, +a: K.SetAcc, +b: K.SetAcc, +m: Nat, +v: Bool, +ha: {K.mem(result(a), m) == v : Bool}, +hb: {K.mem(result(b), m) == v : Bool}) -> {K.mem(result(Bool.pick(K.SetAcc, c, a, b)), m) == v : Bool}:
  match c:
    case True{}: ha
    case False{}: hb

def apply_other(acc: K.SetAcc, verdict: K.MVerdict, +x: Nat, +m: Nat, +ne: {Nat.is_eq(x, m) == False{} : Bool}) -> {K.mem(result(K.set_apply(acc, verdict, x)), m) == K.mem(result(acc), m) : Bool}:
  match acc verdict:
    case K.SetAcc{r, c, s} K.MKeep{}: {==}
    case K.SetAcc{r, c, s} K.MSkip{}: {==}
    case K.SetAcc{+r, +c, +s} K.MPut{True{}}: choice(K.mem(r, x), K.SetAcc{r, c, s}, K.SetAcc{List.append(&2, Nat, r, [x]), True{}, s}, m, K.mem(r, m), {==}, append_other(r, x, m, ne))
    case K.SetAcc{+r, +c, +s} K.MPut{False{}}: choice(K.mem(r, x), K.SetAcc{K.remove_first(r, x), True{}, s}, K.SetAcc{r, c, s}, m, K.mem(r, m), remove_other(r, x, m, ne), {==})

def apply_self(acc: K.SetAcc, verdict: K.MVerdict, +m: Nat, +np: {D.no_put(verdict) == True{} : Bool}) -> {K.mem(result(K.set_apply(acc, verdict, m)), m) == K.mem(result(acc), m) : Bool}:
  match acc verdict:
    case K.SetAcc{r, c, s} K.MKeep{}: {==}
    case K.SetAcc{r, c, s} K.MSkip{}: {==}
    case K.SetAcc{+r, +c, +s} K.MPut{+b}: L.absurd_ft({K.mem(result(K.set_apply(K.SetAcc{r, c, s}, K.MPut{b}, m)), m) == K.mem(r, m) : Bool}, np)

def apply_step(+x: Nat, +o: K.Origin, +f: Nat, +done: List<&2, K.Entry>, +now: List<&2, Nat>, +acc: K.SetAcc, +m: Nat, +np: {D.no_put(K.member_rule(K.member_hits(done, f, m), o, K.mem(now, m))) == True{} : Bool}) -> {K.mem(result(K.set_apply(acc, K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x)), x)), m) == K.mem(result(acc), m) : Bool}:
  L.bool_cases({K.mem(result(K.set_apply(acc, K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x)), x)), m) == K.mem(result(acc), m) : Bool}, Nat.is_eq(x, m),
    +yes =>
      %Equal.sym(Nat, x, m, N.eq_of_is_eq(x, m, yes)) : {K.mem(result(K.set_apply(acc, K.member_rule(K.member_hits(done, f, _), o, K.mem(now, x)), x)), m) == K.mem(result(acc), m) : Bool}
      %Equal.sym(Nat, x, m, N.eq_of_is_eq(x, m, yes)) : {K.mem(result(K.set_apply(acc, K.member_rule(K.member_hits(done, f, m), o, K.mem(now, _)), x)), m) == K.mem(result(acc), m) : Bool}
      %Equal.sym(Nat, x, m, N.eq_of_is_eq(x, m, yes)) : {K.mem(result(K.set_apply(acc, K.member_rule(K.member_hits(done, f, m), o, K.mem(now, m)), _)), m) == K.mem(result(acc), m) : Bool}
      apply_self(acc, K.member_rule(K.member_hits(done, f, m), o, K.mem(now, m)), m, np),
    +no => apply_other(acc, K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x)), x, m, no))

def go(xs: List<&2, Nat>, +o: K.Origin, +f: Nat, +done: List<&2, K.Entry>, +now: List<&2, Nat>, +acc: K.SetAcc, +m: Nat, +np: {D.no_put(K.member_rule(K.member_hits(done, f, m), o, K.mem(now, m))) == True{} : Bool}) -> {K.mem(result(K.set_go(xs, o, f, done, now, acc)), m) == K.mem(result(acc), m) : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      +next = K.set_apply(acc, K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x)), x)
      Equal.trans(Bool, K.mem(result(K.set_go(rest, o, f, done, now, next)), m), K.mem(result(next), m), K.mem(result(acc), m), go(rest, o, f, done, now, next, m, np), apply_step(x, o, f, done, now, acc, m, np))

def set_member(ui: List<&2, K.Slot>, +f: Nat, +v: K.Value, +m: Nat, +same: {Laws.in_set(v, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}) -> {Laws.in_set(K.lookup(K.set_slot(ui, f, v), f), m) == Laws.in_set(K.lookup(ui, f), m) : Bool}:
  match ui:
    case Nil{}: {==}
    case Con{K.Slot{+g, +w}, +rest}:
      L.bool_cases({Laws.in_set(K.lookup(K.set_slot(K.Slot{g, w} <> rest, f, v), f), m) == Laws.in_set(K.lookup(K.Slot{g, w} <> rest, f), m) : Bool}, Nat.is_eq(f, g),
        +yes =>
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{g, w} <> rest, f, v), K.Slot{g, v} <> rest, L.pick_t(List<&2, K.Slot>, K.Slot{g, v} <> rest, K.Slot{g, w} <> K.set_slot(rest, f, v), Nat.is_eq(f, g), yes)) : {Laws.in_set(K.lookup(_, f), m) == Laws.in_set(K.lookup(K.Slot{g, w} <> rest, f), m) : Bool}
          %Equal.sym(K.Value, K.lookup(K.Slot{g, v} <> rest, f), v, L.pick_t(K.Value, v, K.lookup(rest, f), Nat.is_eq(f, g), yes)) : {Laws.in_set(_, m) == Laws.in_set(K.lookup(K.Slot{g, w} <> rest, f), m) : Bool}
          same,
        +no =>
          +look = L.pick_f(K.Value, w, K.lookup(rest, f), Nat.is_eq(f, g), no)
          +ht = Equal.trans(Bool, Laws.in_set(v, m), Laws.in_set(K.lookup(K.Slot{g, w} <> rest, f), m), Laws.in_set(K.lookup(rest, f), m), same, Equal.cong(K.Value, Bool, z => Laws.in_set(z, m), K.lookup(K.Slot{g, w} <> rest, f), K.lookup(rest, f), look))
          %Equal.sym(List<&2, K.Slot>, K.set_slot(K.Slot{g, w} <> rest, f, v), K.Slot{g, w} <> K.set_slot(rest, f, v), L.pick_f(List<&2, K.Slot>, K.Slot{g, v} <> rest, K.Slot{g, w} <> K.set_slot(rest, f, v), Nat.is_eq(f, g), no)) : {Laws.in_set(K.lookup(_, f), m) == Laws.in_set(K.lookup(K.Slot{g, w} <> rest, f), m) : Bool}
          %Equal.sym(K.Value, K.lookup(K.Slot{g, w} <> K.set_slot(rest, f, v), f), K.lookup(K.set_slot(rest, f, v), f), L.pick_f(K.Value, w, K.lookup(K.set_slot(rest, f, v), f), Nat.is_eq(f, g), no)) : {Laws.in_set(_, m) == Laws.in_set(K.lookup(K.Slot{g, w} <> rest, f), m) : Bool}
          Equal.trans(Bool, Laws.in_set(K.lookup(K.set_slot(rest, f, v), f), m), Laws.in_set(K.lookup(rest, f), m), Laws.in_set(K.lookup(K.Slot{g, w} <> rest, f), m), set_member(rest, f, v, m, ht), Equal.sym(Bool, Laws.in_set(K.lookup(K.Slot{g, w} <> rest, f), m), Laws.in_set(K.lookup(rest, f), m), Equal.cong(K.Value, Bool, z => Laws.in_set(z, m), K.lookup(K.Slot{g, w} <> rest, f), K.lookup(rest, f), look))))

def read(+acc: K.FieldAcc, +ui: List<&2, K.Slot>, +f: Nat, +m: Nat) -> Bool:
  Laws.in_set(R.read(acc, ui, f), m)

def put_member(+p: List<&2, K.Slot>, +ui: List<&2, K.Slot>, +f: Nat, +v: K.Value, +m: Nat, +same: {Laws.in_set(v, m) == Laws.in_set(K.lookup(K.apply(p, ui), f), m) : Bool}) -> {Laws.in_set(K.lookup(K.apply(K.put_slot(p, f, v), ui), f), m) == Laws.in_set(K.lookup(K.apply(p, ui), f), m) : Bool}:
  %Equal.sym(List<&2, K.Slot>, K.apply(K.put_slot(p, f, v), ui), K.set_slot(K.apply(p, ui), f, v), R.apply_append(p, [K.Slot{f, v}], ui)) : {Laws.in_set(K.lookup(_, f), m) == Laws.in_set(K.lookup(K.apply(p, ui), f), m) : Bool}
  set_member(K.apply(p, ui), f, v, m, same)

def finish(r: K.SetAcc, acc: K.FieldAcc, +ui: List<&2, K.Slot>, +f: Nat, +m: Nat, +hr: {K.mem(result(r), m) == Laws.in_set(K.lookup(ui, f), m) : Bool}, +ha: {read(acc, ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}) -> {read(K.set_finish(r, f, acc), ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}:
  match r acc:
    case K.SetAcc{+res, True{}, skip} K.FieldAcc{+p, s}:
      +same = Equal.trans(Bool, K.mem(res, m), Laws.in_set(K.lookup(ui, f), m), Laws.in_set(K.lookup(K.apply(p, ui), f), m), hr, Equal.sym(Bool, Laws.in_set(K.lookup(K.apply(p, ui), f), m), Laws.in_set(K.lookup(ui, f), m), ha))
      Equal.trans(Bool, Laws.in_set(K.lookup(K.apply(K.put_slot(p, f, K.Arr{res}), ui), f), m), Laws.in_set(K.lookup(K.apply(p, ui), f), m), Laws.in_set(K.lookup(ui, f), m), put_member(p, ui, f, K.Arr{res}, m, same), ha)
    case K.SetAcc{res, False{}, skip} K.FieldAcc{p, s}: ha

def self(+o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +m: Nat, +set: {K.mem(sets, f) == True{} : Bool}, +np: {D.no_put(K.member_rule(K.member_hits(done, f, m), o, Laws.in_set(K.lookup(ui, f), m))) == True{} : Bool}, +ha: {read(acc, ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}) -> {read(K.field_go([f], o, done, oldest, ui, sets, acc), ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}:
  +now = K.members(K.lookup(ui, f))
  +touched = K.touched_members(oldest, o, f, Nil{})
  +initial = {K.SetAcc{now, False{}, False{}} : K.SetAcc}
  +r = K.set_go(touched, o, f, done, now, initial)
  +v = K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))
  %Equal.sym(K.FieldAcc, K.field_go([f], o, done, oldest, ui, sets, acc), K.set_finish(r, f, acc), L.pick_t(K.FieldAcc, K.set_finish(r, f, acc), K.whole_apply(acc, v, f), K.mem(sets, f), set)) : {read(_, ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}
  finish(r, acc, ui, f, m, go(touched, o, f, done, now, initial, m, np), ha)

def step(+g: Nat, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +m: Nat, +set: {K.mem(sets, f) == True{} : Bool}, +np: {D.no_put(K.member_rule(K.member_hits(done, f, m), o, Laws.in_set(K.lookup(ui, f), m))) == True{} : Bool}, +ha: {read(acc, ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}) -> {read(K.field_go([g], o, done, oldest, ui, sets, acc), ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}:
  L.bool_cases({read(K.field_go([g], o, done, oldest, ui, sets, acc), ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}, Nat.is_eq(g, f),
    +yes =>
      %Equal.sym(Nat, g, f, N.eq_of_is_eq(g, f, yes)) : {read(K.field_go([_], o, done, oldest, ui, sets, acc), ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}
      self(o, done, oldest, ui, sets, acc, f, m, set, np, ha),
    +no =>
      +r = K.set_go(K.touched_members(oldest, o, g, Nil{}), o, g, done, K.members(K.lookup(ui, g)), K.SetAcc{K.members(K.lookup(ui, g)), False{}, False{}})
      +v = K.run_rule(K.field_hits(done, g), o, K.lookup(ui, g))
      Equal.trans(Bool, read(K.field_go([g], o, done, oldest, ui, sets, acc), ui, f, m), read(acc, ui, f, m), Laws.in_set(K.lookup(ui, f), m), Equal.cong(K.Value, Bool, x => Laws.in_set(x, m), R.read(K.field_go([g], o, done, oldest, ui, sets, acc), ui, f), R.read(acc, ui, f), R.choice_other(K.mem(sets, g), r, v, acc, ui, g, f, no)), ha))

def fields(fs: List<&2, Nat>, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +m: Nat, +set: {K.mem(sets, f) == True{} : Bool}, +np: {D.no_put(K.member_rule(K.member_hits(done, f, m), o, Laws.in_set(K.lookup(ui, f), m))) == True{} : Bool}, +ha: {read(acc, ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}) -> {read(K.field_go(fs, o, done, oldest, ui, sets, acc), ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}:
  match fs:
    case Nil{}: ha
    case Con{+g, +rest}: fields(rest, o, done, oldest, ui, sets, K.field_go([g], o, done, oldest, ui, sets, acc), f, m, set, np, step(g, o, done, oldest, ui, sets, acc, f, m, set, np, ha))

def origin_choice(c: Bool, +acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +clock: Nat, +f: Nat, +m: Nat, +ha: {read(acc, ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}) -> {Laws.in_set(K.lookup(Laws.ui_of(K.origin_session(Bool.pick(Unit -> K.OriginUndo, c, u => K.origin_result(acc, o, done), u => K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}})(Unit{}), ui, clock)), f), m) == Laws.in_set(K.lookup(ui, f), m) : Bool}:
  match c:
    case True{}:
      Equal.trans(Bool, Laws.in_set(K.lookup(Laws.ui_of(K.origin_session(K.origin_result(acc, o, done), ui, clock)), f), m), read(acc, ui, f, m), Laws.in_set(K.lookup(ui, f), m), Equal.cong(K.Value, Bool, x => Laws.in_set(x, m), K.lookup(Laws.ui_of(K.origin_session(K.origin_result(acc, o, done), ui, clock)), f), R.read(acc, ui, f), R.result_read(acc, o, done, ui, clock, f)), ha)
    case False{}: {==}

def origin(+done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +clock: Nat, +f: Nat, +m: Nat, +set: {K.mem(sets, f) == True{} : Bool}, +np: {D.no_put(K.member_rule(K.member_hits(done, f, m), o, Laws.in_set(K.lookup(ui, f), m))) == True{} : Bool}) -> {Laws.in_set(K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f), m) == Laws.in_set(K.lookup(ui, f), m) : Bool}:
  +oldest = List.reverse(&2, K.Entry, done)
  +fs = K.origin_fields(oldest, o, Nil{})
  +acc = K.field_go(fs, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}})
  origin_choice(K.has_origin(done, o), acc, o, done, undone, ui, clock, f, m, fields(fs, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}}, f, m, set, np, {==}))

def session(s: K.Session, +o: K.Origin, +sets: List<&2, Nat>, +f: Nat, +m: Nat, +set: {K.mem(sets, f) == True{} : Bool}, +np: {D.no_put(K.member_rule(K.member_hits(Laws.done_of(s), f, m), o, Laws.in_set(K.lookup(Laws.ui_of(s), f), m))) == True{} : Bool}) -> {Laws.in_set(K.lookup(Laws.ui_of(K.step_session(s, K.UndoBy{o, sets}, 0n)), f), m) == Laws.in_set(K.lookup(Laws.ui_of(s), f), m) : Bool}:
  match s:
    case K.Session{+ui, K.Stack{+done, +undone}, +clock}: origin(done, undone, o, ui, sets, clock, f, m, set, np)
