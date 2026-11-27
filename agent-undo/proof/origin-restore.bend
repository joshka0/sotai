import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./equality.bend as E
import ./origin-candidates.bend as C
import ./origin-decision.bend as D
import ./origin-avoid.bend as A
import ./support.bend as S
import ./session-shape.bend as Sh
import ./ui.bend as Ui
import ./logs.bend as Logs

def before(c: Maybe<&2, K.Change>, fallback: K.Value) -> K.Value:
  match c:
    case None{}: fallback
    case Some{K.Change{f, b, a}}: b

def start_step(c: Maybe<&2, K.Change>, +eo: K.Origin, +hits: List<&2, K.Hit>, +es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +v: K.Value, +same: {Some{K.run_start(hits, o, v)} == Laws.run_before_go(es, o, f, Some{v}) : Maybe<&2, K.Value>}, +changed: {Some{K.run_start(hits, o, before(c, v))} == Laws.run_before_go(es, o, f, Some{before(c, v)}) : Maybe<&2, K.Value>}) -> {Some{K.run_start(K.hit_onto(c, eo, hits), o, v)} == Bool.pick(Unit -> Maybe<&2, K.Value>, Laws.run_goes_on(c, eo, o, Some{v}), u => Laws.run_before_go(es, o, f, Laws.run_acc(c, Some{v})), u => Some{v})(Unit{}) : Maybe<&2, K.Value>}:
  match c:
    case None{}: same
    case Some{K.Change{g, +b, +a}}:
      %Equal.sym(Bool, K.origin_eq(o, eo), K.origin_eq(eo, o), E.origin_sym(o, eo)) : {Some{Bool.pick(Unit -> K.Value, _ && K.value_eq(a, v), u => K.run_start(hits, o, b), u => v)(Unit{})} == Bool.pick(Unit -> Maybe<&2, K.Value>, K.origin_eq(eo, o) && K.value_eq(a, v), u => Laws.run_before_go(es, o, f, Some{b}), u => Some{v})(Unit{}) : Maybe<&2, K.Value>}
      L.bool_cases({Some{Bool.pick(Unit -> K.Value, K.origin_eq(eo, o) && K.value_eq(a, v), u => K.run_start(hits, o, b), u => v)(Unit{})} == Bool.pick(Unit -> Maybe<&2, K.Value>, K.origin_eq(eo, o) && K.value_eq(a, v), u => Laws.run_before_go(es, o, f, Some{b}), u => Some{v})(Unit{}) : Maybe<&2, K.Value>}, K.origin_eq(eo, o) && K.value_eq(a, v),
        +yes =>
          %Equal.sym(Bool, K.origin_eq(eo, o) && K.value_eq(a, v), True{}, yes) : {Some{Bool.pick(Unit -> K.Value, _, u => K.run_start(hits, o, b), u => v)(Unit{})} == Bool.pick(Unit -> Maybe<&2, K.Value>, K.origin_eq(eo, o) && K.value_eq(a, v), u => Laws.run_before_go(es, o, f, Some{b}), u => Some{v})(Unit{}) : Maybe<&2, K.Value>}
          %Equal.sym(Bool, K.origin_eq(eo, o) && K.value_eq(a, v), True{}, yes) : {Some{K.run_start(hits, o, b)} == Bool.pick(Unit -> Maybe<&2, K.Value>, _, u => Laws.run_before_go(es, o, f, Some{b}), u => Some{v})(Unit{}) : Maybe<&2, K.Value>}
          changed,
        +no =>
          %Equal.sym(Bool, K.origin_eq(eo, o) && K.value_eq(a, v), False{}, no) : {Some{Bool.pick(Unit -> K.Value, _, u => K.run_start(hits, o, b), u => v)(Unit{})} == Bool.pick(Unit -> Maybe<&2, K.Value>, K.origin_eq(eo, o) && K.value_eq(a, v), u => Laws.run_before_go(es, o, f, Some{b}), u => Some{v})(Unit{}) : Maybe<&2, K.Value>}
          Equal.sym(Maybe<&2, K.Value>, Bool.pick(Unit -> Maybe<&2, K.Value>, K.origin_eq(eo, o) && K.value_eq(a, v), u => Laws.run_before_go(es, o, f, Some{b}), u => Some{v})(Unit{}), Some{v}, L.pick_f(Maybe<&2, K.Value>, Laws.run_before_go(es, o, f, Some{b}), Some{v}, K.origin_eq(eo, o) && K.value_eq(a, v), no)))

def start(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +v: K.Value) -> {Some{K.run_start(K.field_hits(es, f), o, v)} == Laws.run_before_go(es, o, f, Some{v}) : Maybe<&2, K.Value>}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      %Equal.sym(Maybe<&2, K.Change>, K.change_of(cs, f), Laws.change_at(cs, f), E.change_of(cs, f)) : {Some{K.run_start(K.hit_onto(_, eo, K.field_hits(rest, f)), o, v)} == Laws.run_before_go(K.Entry{i, eo, t, k, cs} <> rest, o, f, Some{v}) : Maybe<&2, K.Value>}
      start_step(Laws.change_at(cs, f), eo, K.field_hits(rest, f), rest, o, f, v, start(rest, o, f, v), start(rest, o, f, before(Laws.change_at(cs, f), v)))

def put_value(v: K.Verdict) -> Maybe<&2, K.Value>:
  match v:
    case K.Keep{}: None{}
    case K.Skip{}: None{}
    case K.Put{w}: Some{w}

def rule_step(c: Maybe<&2, K.Change>, +eo: K.Origin, +hits: List<&2, K.Hit>, +es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +now: K.Value, ih: {Laws.changer_is(es, f, o) == True{} : Bool} -> {Laws.is_newest_after(es, f, now) == True{} : Bool} -> {put_value(K.run_rule(hits, o, now)) == Laws.run_before(es, o, f) : Maybe<&2, K.Value>}, run: {Some{K.run_start(hits, o, before(c, now))} == Laws.run_before_go(es, o, f, Some{before(c, now)}) : Maybe<&2, K.Value>}, +owned: {Laws.changer_match(Bool.pick(Unit -> Maybe<&2, K.Origin>, Maybe.is_some(&2, K.Change, c), u => Some{eo}, u => Laws.newest_changer(es, f))(Unit{}), o) == True{} : Bool}, +still: {Laws.holds_value(Laws.after_or(c, Laws.newest_after(es, f)), now) == True{} : Bool}) -> {put_value(K.run_rule(K.hit_onto(c, eo, hits), o, now)) == Bool.pick(Unit -> Maybe<&2, K.Value>, Laws.run_goes_on(c, eo, o, None{}), u => Laws.run_before_go(es, o, f, Laws.run_acc(c, None{})), u => None{})(Unit{}) : Maybe<&2, K.Value>}:
  match c:
    case None{}: ih(owned)(still)
    case Some{K.Change{g, +b, +a}}:
      +co = Equal.trans(Bool, K.origin_eq(o, eo), K.origin_eq(eo, o), True{}, E.origin_sym(o, eo), owned)
      +cv = Equal.trans(Bool, K.value_eq(now, a), K.value_eq(a, now), True{}, E.value_sym(now, a), still)
      %Equal.sym(Bool, K.origin_eq(o, eo), True{}, co) : {put_value(Bool.pick(Unit -> K.Verdict, _, u => Bool.pick(K.Verdict, K.value_eq(now, a), K.Put{K.run_start(hits, o, b)}, K.Skip{}), u => K.Keep{})(Unit{})) == Bool.pick(Unit -> Maybe<&2, K.Value>, K.origin_eq(eo, o) && True{}, u => Laws.run_before_go(es, o, f, Some{b}), u => None{})(Unit{}) : Maybe<&2, K.Value>}
      %Equal.sym(Bool, K.value_eq(now, a), True{}, cv) : {put_value(Bool.pick(K.Verdict, _, K.Put{K.run_start(hits, o, b)}, K.Skip{})) == Bool.pick(Unit -> Maybe<&2, K.Value>, K.origin_eq(eo, o) && True{}, u => Laws.run_before_go(es, o, f, Some{b}), u => None{})(Unit{}) : Maybe<&2, K.Value>}
      %Equal.sym(Bool, K.origin_eq(eo, o), True{}, owned) : {Some{K.run_start(hits, o, b)} == Bool.pick(Unit -> Maybe<&2, K.Value>, _ && True{}, u => Laws.run_before_go(es, o, f, Some{b}), u => None{})(Unit{}) : Maybe<&2, K.Value>}
      run

def rule(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +now: K.Value, +owned: {Laws.changer_is(es, f, o) == True{} : Bool}, +still: {Laws.is_newest_after(es, f, now) == True{} : Bool}) -> {put_value(K.run_rule(K.field_hits(es, f), o, now)) == Laws.run_before(es, o, f) : Maybe<&2, K.Value>}:
  match es:
    case Nil{}: L.absurd_ft({None{} == None{} : Maybe<&2, K.Value>}, owned)
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      %Equal.sym(Maybe<&2, K.Change>, K.change_of(cs, f), Laws.change_at(cs, f), E.change_of(cs, f)) : {put_value(K.run_rule(K.hit_onto(_, eo, K.field_hits(rest, f)), o, now)) == Laws.run_before(K.Entry{i, eo, t, k, cs} <> rest, o, f) : Maybe<&2, K.Value>}
      rule_step(Laws.change_at(cs, f), eo, K.field_hits(rest, f), rest, o, f, now, ho => hs => rule(rest, o, f, now, ho, hs), start(rest, o, f, before(Laws.change_at(cs, f), now)), owned, still)

def fields_member(fs: List<&2, Nat>, +base: List<&2, Nat>, +f: Nat, +h: {S.fields(fs, base) == True{} : Bool}, +named: {K.mem(fs, f) == True{} : Bool}) -> {K.mem(base, f) == True{} : Bool}:
  match fs:
    case Nil{}: L.absurd_ft({K.mem(base, f) == True{} : Bool}, named)
    case Con{+g, +rest}:
      L.or_cases({K.mem(base, f) == True{} : Bool}, Nat.is_eq(g, f), K.mem(rest, f), named,
        +yes => L.subst(Nat, g, f, x => {K.mem(base, x) == True{} : Bool}, N.eq_of_is_eq(g, f, yes), L.and_l(K.mem(base, g), S.fields(rest, base), h)),
        +tail => fields_member(rest, base, f, L.and_r(K.mem(base, g), S.fields(rest, base), h), tail))

def any_supported(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +base: List<&2, Nat>, +h: {Sh.entries(es, base) == True{} : Bool}, +named: {C.any(es, o, f) == True{} : Bool}) -> {K.mem(base, f) == True{} : Bool}:
  match es:
    case Nil{}: L.absurd_ft({K.mem(base, f) == True{} : Bool}, named)
    case Con{K.Entry{+i, +eo, +t, +k, +cs}, +rest}:
      +he = L.and_l(Sh.entry(K.Entry{i, eo, t, k, cs}, base), Sh.entries(rest, base), h)
      L.or_cases({K.mem(base, f) == True{} : Bool}, K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f), C.any(rest, o, f), named,
        +head => fields_member(Laws.change_names(cs), base, f, L.and_l(S.changes(cs, base), Laws.distinct(Laws.change_names(cs)), he), L.and_r(K.origin_eq(eo, o), K.mem(Laws.change_names(cs), f), head)),
        +tail => any_supported(rest, o, f, base, L.and_r(Sh.entry(K.Entry{i, eo, t, k, cs}, base), Sh.entries(rest, base), h), tail))

def apply_append(xs: List<&2, K.Slot>, +ys: List<&2, K.Slot>, +ui: List<&2, K.Slot>) -> {K.apply(List.append(&2, K.Slot, xs, ys), ui) == K.apply(ys, K.apply(xs, ui)) : List<&2, K.Slot>}:
  match xs:
    case Nil{}: {==}
    case Con{K.Slot{+g, +v}, +rest}: apply_append(rest, ys, K.set_slot(ui, g, v))

def read(+acc: K.FieldAcc, +ui: List<&2, K.Slot>, +f: Nat) -> K.Value:
  K.lookup(K.apply(A.patch_of(acc), ui), f)

def put_other(+patch: List<&2, K.Slot>, +ui: List<&2, K.Slot>, +g: Nat, +w: K.Value, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}) -> {K.lookup(K.apply(K.put_slot(patch, g, w), ui), f) == K.lookup(K.apply(patch, ui), f) : K.Value}:
  Equal.trans(K.Value, K.lookup(K.apply(K.put_slot(patch, g, w), ui), f), K.lookup(K.set_slot(K.apply(patch, ui), g, w), f), K.lookup(K.apply(patch, ui), f), Equal.cong(List<&2, K.Slot>, K.Value, x => K.lookup(x, f), K.apply(K.put_slot(patch, g, w), ui), K.set_slot(K.apply(patch, ui), g, w), apply_append(patch, [K.Slot{g, w}], ui)), Ui.lookup_set_other(K.apply(patch, ui), g, w, f, ne))

def put_self(+patch: List<&2, K.Slot>, +ui: List<&2, K.Slot>, +f: Nat, +v: K.Value, +present: {K.mem(S.domain(ui), f) == True{} : Bool}) -> {K.lookup(K.apply(K.put_slot(patch, f, v), ui), f) == v : K.Value}:
  +hf = L.subst(List<&2, Nat>, S.domain(ui), S.domain(K.apply(patch, ui)), x => {K.mem(x, f) == True{} : Bool}, Equal.sym(List<&2, Nat>, S.domain(K.apply(patch, ui)), S.domain(ui), S.slot_fields_apply(patch, ui, Nil{})), present)
  Equal.trans(K.Value, K.lookup(K.apply(K.put_slot(patch, f, v), ui), f), K.lookup(K.set_slot(K.apply(patch, ui), f, v), f), v, Equal.cong(List<&2, K.Slot>, K.Value, x => K.lookup(x, f), K.apply(K.put_slot(patch, f, v), ui), K.set_slot(K.apply(patch, ui), f, v), apply_append(patch, [K.Slot{f, v}], ui)), Ui.set_present(K.apply(patch, ui), Nil{}, f, v, {==}, hf))

def whole_other(acc: K.FieldAcc, verdict: K.Verdict, +ui: List<&2, K.Slot>, +g: Nat, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}) -> {read(K.whole_apply(acc, verdict, g), ui, f) == read(acc, ui, f) : K.Value}:
  match acc verdict:
    case K.FieldAcc{p, s} K.Keep{}: {==}
    case K.FieldAcc{p, s} K.Skip{}: {==}
    case K.FieldAcc{+p, s} K.Put{+v}: put_other(p, ui, g, v, f, ne)

def set_other(r: K.SetAcc, acc: K.FieldAcc, +ui: List<&2, K.Slot>, +g: Nat, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}) -> {read(K.set_finish(r, g, acc), ui, f) == read(acc, ui, f) : K.Value}:
  match r acc:
    case K.SetAcc{+res, True{}, skip} K.FieldAcc{+p, s}: put_other(p, ui, g, K.Arr{res}, f, ne)
    case K.SetAcc{res, False{}, skip} K.FieldAcc{p, s}: {==}

def choice_other(c: Bool, +r: K.SetAcc, +verdict: K.Verdict, +acc: K.FieldAcc, +ui: List<&2, K.Slot>, +g: Nat, +f: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}) -> {read(Bool.pick(Unit -> K.FieldAcc, c, u => K.set_finish(r, g, acc), u => K.whole_apply(acc, verdict, g))(Unit{}), ui, f) == read(acc, ui, f) : K.Value}:
  match c:
    case True{}: set_other(r, acc, ui, g, f, ne)
    case False{}: whole_other(acc, verdict, ui, g, f, ne)

def self(acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +f: Nat, +v: K.Value, +whole: {K.mem(sets, f) == False{} : Bool}, +restore: {K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)) == K.Put{v} : K.Verdict}, +present: {K.mem(S.domain(ui), f) == True{} : Bool}) -> {read(K.field_go([f], o, done, oldest, ui, sets, acc), ui, f) == v : K.Value}:
  match acc:
    case K.FieldAcc{+p, +s}:
      +acc = {K.FieldAcc{p, s} : K.FieldAcc}
      +r = K.set_go(K.touched_members(oldest, o, f, Nil{}), o, f, done, K.members(K.lookup(ui, f)), K.SetAcc{K.members(K.lookup(ui, f)), False{}, False{}})
      +verdict = K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))
      %Equal.sym(K.FieldAcc, K.field_go([f], o, done, oldest, ui, sets, acc), K.whole_apply(acc, verdict, f), L.pick_f(K.FieldAcc, K.set_finish(r, f, acc), K.whole_apply(acc, verdict, f), K.mem(sets, f), whole)) : {read(_, ui, f) == v : K.Value}
      %Equal.sym(K.Verdict, verdict, K.Put{v}, restore) : {read(K.whole_apply(acc, _, f), ui, f) == v : K.Value}
      put_self(p, ui, f, v, present)

def step(+g: Nat, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +v: K.Value, +whole: {K.mem(sets, f) == False{} : Bool}, +restore: {K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)) == K.Put{v} : K.Verdict}, +present: {K.mem(S.domain(ui), f) == True{} : Bool}) -> {read(K.field_go([g], o, done, oldest, ui, sets, acc), ui, f) == Bool.pick(K.Value, Nat.is_eq(g, f), v, read(acc, ui, f)) : K.Value}:
  L.bool_cases({read(K.field_go([g], o, done, oldest, ui, sets, acc), ui, f) == Bool.pick(K.Value, Nat.is_eq(g, f), v, read(acc, ui, f)) : K.Value}, Nat.is_eq(g, f),
    +yes =>
      %Equal.sym(Nat, g, f, N.eq_of_is_eq(g, f, yes)) : {read(K.field_go([_], o, done, oldest, ui, sets, acc), ui, f) == Bool.pick(K.Value, Nat.is_eq(g, f), v, read(acc, ui, f)) : K.Value}
      %Equal.sym(Bool, Nat.is_eq(g, f), True{}, yes) : {read(K.field_go([f], o, done, oldest, ui, sets, acc), ui, f) == Bool.pick(K.Value, _, v, read(acc, ui, f)) : K.Value}
      self(acc, o, done, oldest, ui, sets, f, v, whole, restore, present),
    +no =>
      %Equal.sym(Bool, Nat.is_eq(g, f), False{}, no) : {read(K.field_go([g], o, done, oldest, ui, sets, acc), ui, f) == Bool.pick(K.Value, _, v, read(acc, ui, f)) : K.Value}
      choice_other(K.mem(sets, g), K.set_go(K.touched_members(oldest, o, g, Nil{}), o, g, done, K.members(K.lookup(ui, g)), K.SetAcc{K.members(K.lookup(ui, g)), False{}, False{}}), K.run_rule(K.field_hits(done, g), o, K.lookup(ui, g)), acc, ui, g, f, no))

def choose(a: Bool, b: Bool, +v: K.Value, +w: K.Value) -> {Bool.pick(K.Value, b, v, Bool.pick(K.Value, a, v, w)) == Bool.pick(K.Value, a || b, v, w) : K.Value}:
  match a b:
    case True{} True{}: {==}
    case True{} False{}: {==}
    case False{} True{}: {==}
    case False{} False{}: {==}

def fields(fs: List<&2, Nat>, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +v: K.Value, +whole: {K.mem(sets, f) == False{} : Bool}, +restore: {K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)) == K.Put{v} : K.Verdict}, +present: {K.mem(S.domain(ui), f) == True{} : Bool}) -> {read(K.field_go(fs, o, done, oldest, ui, sets, acc), ui, f) == Bool.pick(K.Value, K.mem(fs, f), v, read(acc, ui, f)) : K.Value}:
  match fs:
    case Nil{}: {==}
    case Con{+g, +rest}:
      +next = K.field_go([g], o, done, oldest, ui, sets, acc)
      %Equal.sym(K.Value, read(K.field_go(rest, o, done, oldest, ui, sets, next), ui, f), Bool.pick(K.Value, K.mem(rest, f), v, read(next, ui, f)), fields(rest, o, done, oldest, ui, sets, next, f, v, whole, restore, present)) : {_ == Bool.pick(K.Value, Nat.is_eq(g, f) || K.mem(rest, f), v, read(acc, ui, f)) : K.Value}
      %Equal.sym(K.Value, read(next, ui, f), Bool.pick(K.Value, Nat.is_eq(g, f), v, read(acc, ui, f)), step(g, o, done, oldest, ui, sets, acc, f, v, whole, restore, present)) : {Bool.pick(K.Value, K.mem(rest, f), v, _) == Bool.pick(K.Value, Nat.is_eq(g, f) || K.mem(rest, f), v, read(acc, ui, f)) : K.Value}
      choose(Nat.is_eq(g, f), K.mem(rest, f), v, read(acc, ui, f))

def result_read(acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +clock: Nat, +f: Nat) -> {K.lookup(Laws.ui_of(K.origin_session(K.origin_result(acc, o, done), ui, clock)), f) == read(acc, ui, f) : K.Value}:
  match acc:
    case K.FieldAcc{+patch, skipped}:
      Equal.cong(List<&2, K.Slot>, K.Value, x => K.lookup(x, f), K.apply_maybe(K.some_patch(patch), ui), K.apply(patch, ui), A.some_apply(patch, ui))

def origin_read(+done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +clock: Nat, +f: Nat, +v: K.Value, +whole: {K.mem(sets, f) == False{} : Bool}, +restore: {K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)) == K.Put{v} : K.Verdict}, +present: {K.mem(S.domain(ui), f) == True{} : Bool}, +owned: {Laws.changer_is(done, f, o) == True{} : Bool}) -> {K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f) == v : K.Value}:
  +oldest = List.reverse(&2, K.Entry, done)
  +fs = K.origin_fields(oldest, o, Nil{})
  +acc = K.field_go(fs, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}})
  +h = C.owned(done, o, f, owned)
  +candidate = Equal.trans(Bool, K.mem(fs, f), C.any(done, o, f), True{}, C.reversed_candidates(done, o, f), L.and_l(C.any(done, o, f), K.has_origin(done, o), h))
  +has = L.and_r(C.any(done, o, f), K.has_origin(done, o), h)
  %Equal.sym(K.OriginUndo, K.undo_origin(K.Stack{done, undone}, o, ui, sets), K.origin_result(acc, o, done), L.pick_t(K.OriginUndo, K.origin_result(acc, o, done), K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}}, K.has_origin(done, o), has)) : {K.lookup(Laws.ui_of(K.origin_session(_, ui, clock)), f) == v : K.Value}
  %Equal.sym(K.Value, K.lookup(Laws.ui_of(K.origin_session(K.origin_result(acc, o, done), ui, clock)), f), read(acc, ui, f), result_read(acc, o, done, ui, clock, f)) : {_ == v : K.Value}
  Equal.trans(K.Value, read(acc, ui, f), Bool.pick(K.Value, K.mem(fs, f), v, K.lookup(ui, f)), v, fields(fs, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}}, f, v, whole, restore, present), L.bpick_t(K.Value, v, K.lookup(ui, f), K.mem(fs, f), candidate))

def verdict(vd: K.Verdict, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +clock: Nat, +f: Nat, +whole: {K.mem(sets, f) == False{} : Bool}, +present: {K.mem(S.domain(ui), f) == True{} : Bool}, +owned: {Laws.changer_is(done, f, o) == True{} : Bool}, +still: {Laws.is_newest_after(done, f, K.lookup(ui, f)) == True{} : Bool}, +eq: {K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)) == vd : K.Verdict}, +np: {A.no_put(vd) == False{} : Bool}) -> {Some{K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f)} == Laws.run_before(done, o, f) : Maybe<&2, K.Value>}:
  match vd:
    case K.Keep{}: L.absurd({Some{K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f)} == Laws.run_before(done, o, f) : Maybe<&2, K.Value>}, np)
    case K.Skip{}: L.absurd({Some{K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f)} == Laws.run_before(done, o, f) : Maybe<&2, K.Value>}, np)
    case K.Put{+v}:
      +hrun = L.subst(K.Verdict, K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)), K.Put{v}, x => {put_value(x) == Laws.run_before(done, o, f) : Maybe<&2, K.Value>}, eq, rule(done, o, f, K.lookup(ui, f), owned, still))
      Equal.trans(Maybe<&2, K.Value>, Some{K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f)}, Some{v}, Laws.run_before(done, o, f), Equal.cong(K.Value, Maybe<&2, K.Value>, x => Some{x}, K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f), v, origin_read(done, undone, o, ui, sets, clock, f, v, whole, eq, present, owned)), hrun)

def session(s: K.Session, +o: K.Origin, +sets: List<&2, Nat>, +f: Nat, +base: List<&2, Nat>, +domain: {S.domain(Laws.ui_of(s)) == base : List<&2, Nat>}, +shape: {Sh.stack(Laws.session_stack(s), base) == True{} : Bool}, +whole: {K.mem(sets, f) == False{} : Bool}, +owned: {Laws.changer_is(Laws.done_of(s), f, o) == True{} : Bool}, +still: {Laws.is_newest_after(Laws.done_of(s), f, K.lookup(Laws.ui_of(s), f)) == True{} : Bool}) -> {Some{K.lookup(Laws.ui_of(K.step_session(s, K.UndoBy{o, sets}, 0n)), f)} == Laws.run_before(Laws.done_of(s), o, f) : Maybe<&2, K.Value>}:
  match s:
    case K.Session{+ui, K.Stack{+done, +undone}, +clock}:
      +np = Equal.trans(Bool, A.no_put(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))), Bool.not(Laws.changer_is(done, f, o) && Laws.is_newest_after(done, f, K.lookup(ui, f))), False{}, D.decision(done, o, f, K.lookup(ui, f)), Equal.cong(Bool, Bool, x => Bool.not(x), Laws.changer_is(done, f, o) && Laws.is_newest_after(done, f, K.lookup(ui, f)), True{}, L.and_i(Laws.changer_is(done, f, o), Laws.is_newest_after(done, f, K.lookup(ui, f)), owned, still)))
      +h = C.owned(done, o, f, owned)
      +support = any_supported(done, o, f, base, L.and_l(Sh.entries(done, base), Sh.entries(undone, base), shape), L.and_l(C.any(done, o, f), K.has_origin(done, o), h))
      +present = L.subst(List<&2, Nat>, base, S.domain(ui), x => {K.mem(x, f) == True{} : Bool}, Equal.sym(List<&2, Nat>, S.domain(ui), base, domain), support)
      verdict(K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f)), done, undone, o, ui, sets, clock, f, whole, present, owned, still, {==}, np)
