import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./equality.bend as E
import ./member-candidates.bend as C
import ./origin-candidates.bend as F
import ./member-avoid.bend as A
import ./origin-skipped.bend as Sk
import ./set-shape.bend as S
import ./fields.bend as Fields

def skip(v: K.MVerdict) -> Bool:
  match v:
    case K.MKeep{}: False{}
    case K.MSkip{}: True{}
    case K.MPut{b}: False{}

def branch(co: Bool, cv: Bool, +v: Bool) -> {skip(Bool.pick(Unit -> K.MVerdict, co, u => Bool.pick(K.MVerdict, cv, K.MPut{v}, K.MSkip{}), u => K.MKeep{})(Unit{})) == co && Bool.not(cv) : Bool}:
  match co cv:
    case True{} True{}: {==}
    case True{} False{}: {==}
    case False{} True{}: {==}
    case False{} False{}: {==}

def owner(c: Bool, +eo: K.Origin, +tail: Maybe<&2, K.Origin>) -> Maybe<&2, K.Origin>:
  Bool.pick(Unit -> Maybe<&2, K.Origin>, c, u => Some{eo}, u => tail)(Unit{})

def after(c: Bool, +a: Bool, +tail: Bool) -> Bool:
  Bool.pick(Unit -> Bool, c, u => a, u => tail)(Unit{})

def toggle(same: Bool, +eo: K.Origin, +b: Bool, +a: Bool, +hits: List<&2, K.MHit>, +tailowner: Maybe<&2, K.Origin>, +tailafter: Bool, +o: K.Origin, +now: Bool, +ih: {skip(K.member_rule(hits, o, now)) == Laws.changer_match(tailowner, o) && Bool.not(K.bool_eq(now, tailafter)) : Bool}) -> {skip(K.member_rule(Bool.pick(List<&2, K.MHit>, same, hits, K.MHit{eo, b, a} <> hits), o, now)) == Laws.changer_match(owner(Bool.not(same), eo, tailowner), o) && Bool.not(K.bool_eq(now, after(Bool.not(same), a, tailafter))) : Bool}:
  match same:
    case True{}: ih
    case False{}:
      Equal.trans(Bool, skip(K.member_rule(K.MHit{eo, b, a} <> hits, o, now)), K.origin_eq(o, eo) && Bool.not(K.bool_eq(now, a)), K.origin_eq(eo, o) && Bool.not(K.bool_eq(now, a)), branch(K.origin_eq(o, eo), K.bool_eq(now, a), K.member_start(hits, o, b)), Equal.cong(Bool, Bool, x => x && Bool.not(K.bool_eq(now, a)), K.origin_eq(o, eo), K.origin_eq(eo, o), E.origin_sym(o, eo)))

def step(c: Maybe<&2, K.Change>, +eo: K.Origin, +m: Nat, +hits: List<&2, K.MHit>, +tailowner: Maybe<&2, K.Origin>, +tailafter: Bool, +o: K.Origin, +now: Bool, +ih: {skip(K.member_rule(hits, o, now)) == Laws.changer_match(tailowner, o) && Bool.not(K.bool_eq(now, tailafter)) : Bool}) -> {skip(K.member_rule(K.mhit_onto(c, eo, m, hits), o, now)) == Laws.changer_match(owner(Bool.not(K.bool_eq(Laws.in_before(c, m), Laws.in_after(c, m))), eo, tailowner), o) && Bool.not(K.bool_eq(now, after(Bool.not(K.bool_eq(Laws.in_before(c, m), Laws.in_after(c, m))), Laws.in_after(c, m), tailafter))) : Bool}:
  match c:
    case None{}: ih
    case Some{K.Change{f, +b, +a}}: toggle(K.bool_eq(Laws.in_set(b, m), Laws.in_set(a, m)), eo, Laws.in_set(b, m), Laws.in_set(a, m), hits, tailowner, tailafter, o, now, ih)

def decision(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +now: Bool) -> {skip(K.member_rule(K.member_hits(es, f, m), o, now)) == Laws.toggler_is(es, f, m, o) && Bool.not(K.bool_eq(now, Laws.toggler_after(es, f, m))) : Bool}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      %Equal.sym(Maybe<&2, K.Change>, K.change_of(cs, f), Laws.change_at(cs, f), E.change_of(cs, f)) : {skip(K.member_rule(K.mhit_onto(_, eo, m, K.member_hits(rest, f, m)), o, now)) == Laws.toggler_is(K.Entry{i, eo, t, k, cs} <> rest, f, m, o) && Bool.not(K.bool_eq(now, Laws.toggler_after(K.Entry{i, eo, t, k, cs} <> rest, f, m))) : Bool}
      step(Laws.change_at(cs, f), eo, m, K.member_hits(rest, f, m), Laws.newest_toggler(rest, f, m), Laws.toggler_after(rest, f, m), o, now, decision(rest, o, f, m, now))

def predicate(+es: List<&2, K.Entry>, +f: Nat, +o: K.Origin, +now: K.Value, +m: Nat) -> Bool:
  Laws.toggler_is(es, f, m, o) && Bool.not(K.bool_eq(Laws.in_set(now, m), Laws.toggler_after(es, f, m)))

def exists_member(xs: List<&2, Nat>, +es: List<&2, K.Entry>, +f: Nat, +o: K.Origin, +now: K.Value, +m: Nat, +hm: {K.mem(xs, m) == True{} : Bool}, +hp: {predicate(es, f, o, now, m) == True{} : Bool}) -> {Laws.some_member_skips(xs, es, f, o, now) == True{} : Bool}:
  match xs:
    case Nil{}: L.absurd_ft({False{} == True{} : Bool}, hm)
    case Con{+x, +rest}:
      L.or_cases({Laws.some_member_skips(x <> rest, es, f, o, now) == True{} : Bool}, Nat.is_eq(x, m), K.mem(rest, m), hm,
        +head => L.or_true_l(predicate(es, f, o, now, x), Laws.some_member_skips(rest, es, f, o, now), L.subst(Nat, m, x, z => {predicate(es, f, o, now, z) == True{} : Bool}, Equal.sym(Nat, x, m, N.eq_of_is_eq(x, m, head)), hp)),
        +tail => L.or_true_r(predicate(es, f, o, now, x), Laws.some_member_skips(rest, es, f, o, now), exists_member(rest, es, f, o, now, m, tail, hp)))

def toggle_names(c: Maybe<&2, K.Change>, +m: Nat, +h: {Bool.not(K.bool_eq(Laws.in_before(c, m), Laws.in_after(c, m))) == True{} : Bool}) -> {K.mem(Laws.names_in(c), m) == True{} : Bool}:
  match c:
    case None{}: L.absurd_ft({False{} == True{} : Bool}, h)
    case Some{K.Change{f, +b, +a}}:
      +bs = K.members(b)
      +as = K.members(a)
      +union = L.bool_cases({K.mem(bs, m) || K.mem(as, m) == True{} : Bool}, K.mem(bs, m),
        +yes => L.or_true_l(K.mem(bs, m), K.mem(as, m), yes),
        +no => L.bool_cases({K.mem(bs, m) || K.mem(as, m) == True{} : Bool}, K.mem(as, m),
          +yes => L.or_true_r(K.mem(bs, m), K.mem(as, m), yes),
          +no2 =>
            +bad = L.subst(Bool, K.mem(bs, m), False{}, x => {Bool.not(K.bool_eq(x, K.mem(as, m))) == True{} : Bool}, no, h)
            +bad2 = L.subst(Bool, K.mem(as, m), False{}, x => {Bool.not(K.bool_eq(False{}, x)) == True{} : Bool}, no2, bad)
            L.absurd_ft({K.mem(bs, m) || K.mem(as, m) == True{} : Bool}, bad2)))
      Equal.trans(Bool, K.mem(List.append(&2, Nat, bs, as), m), K.mem(bs, m) || K.mem(as, m), True{}, A.mem_append(bs, as, m), union)

def any_named(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +h: {C.any(es, o, f, m) == True{} : Bool}) -> {K.mem(Laws.named_members(es, f), m) == True{} : Bool}:
  match es:
    case Nil{}: L.absurd_ft({False{} == True{} : Bool}, h)
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      L.or_cases({K.mem(Laws.named_members(K.Entry{i, eo, t, k, cs} <> rest, f), m) == True{} : Bool}, K.origin_eq(eo, o) && Laws.toggles(cs, f, m), C.any(rest, o, f, m), h,
        +head => Fields.mem_append_left(Laws.names_in(Laws.change_at(cs, f)), Laws.named_members(rest, f), m, toggle_names(Laws.change_at(cs, f), m, L.and_r(K.origin_eq(eo, o), Laws.toggles(cs, f, m), head))),
        +tail => Fields.mem_append_right(Laws.names_in(Laws.change_at(cs, f)), Laws.named_members(rest, f), m, any_named(rest, o, f, m, tail)))

def into_named(xs: List<&2, Nat>, +es: List<&2, K.Entry>, +f: Nat, +o: K.Origin, +now: K.Value, +h: {Laws.some_member_skips(xs, es, f, o, now) == True{} : Bool}) -> {Laws.some_member_skips(Laws.named_members(es, f), es, f, o, now) == True{} : Bool}:
  match xs:
    case Nil{}: L.absurd_ft({Laws.some_member_skips(Laws.named_members(es, f), es, f, o, now) == True{} : Bool}, h)
    case Con{+m, +rest}:
      L.or_cases({Laws.some_member_skips(Laws.named_members(es, f), es, f, o, now) == True{} : Bool}, predicate(es, f, o, now, m), Laws.some_member_skips(rest, es, f, o, now), h,
        +head => exists_member(Laws.named_members(es, f), es, f, o, now, m, any_named(es, o, f, m, C.owned(es, o, f, m, L.and_l(Laws.toggler_is(es, f, m, o), Bool.not(K.bool_eq(Laws.in_set(now, m), Laws.toggler_after(es, f, m))), head))), head),
        +tail => into_named(rest, es, f, o, now, tail))

def into_touched(xs: List<&2, Nat>, +es: List<&2, K.Entry>, +f: Nat, +o: K.Origin, +now: K.Value, +h: {Laws.some_member_skips(xs, es, f, o, now) == True{} : Bool}) -> {Laws.some_member_skips(K.touched_members(List.reverse(&2, K.Entry, es), o, f, Nil{}), es, f, o, now) == True{} : Bool}:
  match xs:
    case Nil{}: L.absurd_ft({Laws.some_member_skips(K.touched_members(List.reverse(&2, K.Entry, es), o, f, Nil{}), es, f, o, now) == True{} : Bool}, h)
    case Con{+m, +rest}:
      L.or_cases({Laws.some_member_skips(K.touched_members(List.reverse(&2, K.Entry, es), o, f, Nil{}), es, f, o, now) == True{} : Bool}, predicate(es, f, o, now, m), Laws.some_member_skips(rest, es, f, o, now), h,
        +head =>
          +hm = Equal.trans(Bool, K.mem(K.touched_members(List.reverse(&2, K.Entry, es), o, f, Nil{}), m), C.any(es, o, f, m), True{}, C.reversed(es, o, f, m), C.owned(es, o, f, m, L.and_l(Laws.toggler_is(es, f, m, o), Bool.not(K.bool_eq(Laws.in_set(now, m), Laws.toggler_after(es, f, m))), head)))
          exists_member(K.touched_members(List.reverse(&2, K.Entry, es), o, f, Nil{}), es, f, o, now, m, hm, head),
        +tail => into_touched(rest, es, f, o, now, tail))

def candidates(+es: List<&2, K.Entry>, +f: Nat, +o: K.Origin, +now: K.Value) -> {Laws.some_member_skips(K.touched_members(List.reverse(&2, K.Entry, es), o, f, Nil{}), es, f, o, now) == Laws.some_member_skips(Laws.named_members(es, f), es, f, o, now) : Bool}:
  +xs = K.touched_members(List.reverse(&2, K.Entry, es), o, f, Nil{})
  +ys = Laws.named_members(es, f)
  L.bool_cases({Laws.some_member_skips(xs, es, f, o, now) == Laws.some_member_skips(ys, es, f, o, now) : Bool}, Laws.some_member_skips(xs, es, f, o, now),
    +yes => Equal.trans(Bool, Laws.some_member_skips(xs, es, f, o, now), True{}, Laws.some_member_skips(ys, es, f, o, now), yes, Equal.sym(Bool, Laws.some_member_skips(ys, es, f, o, now), True{}, into_named(xs, es, f, o, now, yes))),
    +no => L.bool_cases({Laws.some_member_skips(xs, es, f, o, now) == Laws.some_member_skips(ys, es, f, o, now) : Bool}, Laws.some_member_skips(ys, es, f, o, now),
      +yes => L.clash({Laws.some_member_skips(xs, es, f, o, now) == Laws.some_member_skips(ys, es, f, o, now) : Bool}, Laws.some_member_skips(xs, es, f, o, now), into_touched(ys, es, f, o, now, yes), no),
      +no2 => Equal.trans(Bool, Laws.some_member_skips(xs, es, f, o, now), False{}, Laws.some_member_skips(ys, es, f, o, now), no, Equal.sym(Bool, Laws.some_member_skips(ys, es, f, o, now), False{}, no2))))

def flag(acc: K.SetAcc) -> Bool:
  match acc:
    case K.SetAcc{r, c, s}: s

def apply_flag(acc: K.SetAcc, v: K.MVerdict, +m: Nat) -> {flag(K.set_apply(acc, v, m)) == flag(acc) || skip(v) : Bool}:
  match acc v:
    case K.SetAcc{r, c, +s} K.MKeep{}: Equal.sym(Bool, s || False{}, s, F.or_swap(s, False{}))
    case K.SetAcc{r, c, +s} K.MSkip{}: Equal.sym(Bool, s || True{}, True{}, L.or_true_r(s, True{}, {==}))
    case K.SetAcc{+r, +c, +s} K.MPut{True{}}: S.choose(K.SetAcc, z => {flag(z) == s || False{} : Bool}, K.mem(r, m), K.SetAcc{r, c, s}, K.SetAcc{List.append(&2, Nat, r, [m]), True{}, s}, Equal.sym(Bool, s || False{}, s, F.or_swap(s, False{})), Equal.sym(Bool, s || False{}, s, F.or_swap(s, False{})))
    case K.SetAcc{+r, +c, +s} K.MPut{False{}}: S.choose(K.SetAcc, z => {flag(z) == s || False{} : Bool}, K.mem(r, m), K.SetAcc{K.remove_first(r, m), True{}, s}, K.SetAcc{r, c, s}, Equal.sym(Bool, s || False{}, s, F.or_swap(s, False{})), Equal.sym(Bool, s || False{}, s, F.or_swap(s, False{})))

def go(xs: List<&2, Nat>, +o: K.Origin, +f: Nat, +es: List<&2, K.Entry>, +now: List<&2, Nat>, +acc: K.SetAcc) -> {flag(K.set_go(xs, o, f, es, now, acc)) == flag(acc) || Laws.some_member_skips(xs, es, f, o, K.Arr{now}) : Bool}:
  match xs:
    case Nil{}: Equal.sym(Bool, flag(acc) || False{}, flag(acc), F.or_swap(flag(acc), False{}))
    case Con{+m, +rest}:
      +v = K.member_rule(K.member_hits(es, f, m), o, K.mem(now, m))
      +next = K.set_apply(acc, v, m)
      %Equal.sym(Bool, flag(K.set_go(rest, o, f, es, now, next)), flag(next) || Laws.some_member_skips(rest, es, f, o, K.Arr{now}), go(rest, o, f, es, now, next)) : {_ == flag(acc) || (predicate(es, f, o, K.Arr{now}, m) || Laws.some_member_skips(rest, es, f, o, K.Arr{now})) : Bool}
      %Equal.sym(Bool, flag(next), flag(acc) || skip(v), apply_flag(acc, v, m)) : {_ || Laws.some_member_skips(rest, es, f, o, K.Arr{now}) == flag(acc) || (predicate(es, f, o, K.Arr{now}, m) || Laws.some_member_skips(rest, es, f, o, K.Arr{now})) : Bool}
      %Equal.sym(Bool, skip(v), predicate(es, f, o, K.Arr{now}, m), decision(es, o, f, m, K.mem(now, m))) : {(flag(acc) || _) || Laws.some_member_skips(rest, es, f, o, K.Arr{now}) == flag(acc) || (predicate(es, f, o, K.Arr{now}, m) || Laws.some_member_skips(rest, es, f, o, K.Arr{now})) : Bool}
      Equal.sym(Bool, flag(acc) || (predicate(es, f, o, K.Arr{now}, m) || Laws.some_member_skips(rest, es, f, o, K.Arr{now})), (flag(acc) || predicate(es, f, o, K.Arr{now}, m)) || Laws.some_member_skips(rest, es, f, o, K.Arr{now}), F.or_assoc(flag(acc), predicate(es, f, o, K.Arr{now}, m), Laws.some_member_skips(rest, es, f, o, K.Arr{now})))

def arr(xs: List<&2, Nat>, +es: List<&2, K.Entry>, +f: Nat, +o: K.Origin, +now: K.Value) -> {Laws.some_member_skips(xs, es, f, o, K.Arr{K.members(now)}) == Laws.some_member_skips(xs, es, f, o, now) : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+m, +rest}: Equal.cong(Bool, Bool, z => predicate(es, f, o, now, m) || z, Laws.some_member_skips(rest, es, f, o, K.Arr{K.members(now)}), Laws.some_member_skips(rest, es, f, o, now), arr(rest, es, f, o, now))

def set_flag(+o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +f: Nat) -> Bool:
  flag(K.set_go(K.touched_members(oldest, o, f, Nil{}), o, f, done, K.members(K.lookup(ui, f)), K.SetAcc{K.members(K.lookup(ui, f)), False{}, False{}}))

def flag_named(+done: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +f: Nat) -> {set_flag(o, done, List.reverse(&2, K.Entry, done), ui, f) == Laws.some_member_skips(Laws.named_members(done, f), done, f, o, K.lookup(ui, f)) : Bool}:
  +xs = K.touched_members(List.reverse(&2, K.Entry, done), o, f, Nil{})
  +now = K.lookup(ui, f)
  Equal.trans(Bool, set_flag(o, done, List.reverse(&2, K.Entry, done), ui, f), Laws.some_member_skips(xs, done, f, o, K.Arr{K.members(now)}), Laws.some_member_skips(Laws.named_members(done, f), done, f, o, now), go(xs, o, f, done, K.members(now), K.SetAcc{K.members(now), False{}, False{}}), Equal.trans(Bool, Laws.some_member_skips(xs, done, f, o, K.Arr{K.members(now)}), Laws.some_member_skips(xs, done, f, o, now), Laws.some_member_skips(Laws.named_members(done, f), done, f, o, now), arr(xs, done, f, o, now), candidates(done, f, o, now)))

def finish(r: K.SetAcc, +f: Nat, acc: K.FieldAcc) -> {K.mem(Sk.skipped(K.set_finish(r, f, acc)), f) == K.mem(Sk.skipped(acc), f) || flag(r) : Bool}:
  match r acc:
    case K.SetAcc{res, changed, True{}} K.FieldAcc{p, +s}: Equal.trans(Bool, K.mem(List.append(&2, Nat, s, [f]), f), True{}, K.mem(s, f) || True{}, Sk.append_self(s, f), Equal.sym(Bool, K.mem(s, f) || True{}, True{}, L.or_true_r(K.mem(s, f), True{}, {==})))
    case K.SetAcc{res, changed, False{}} K.FieldAcc{p, +s}: Equal.sym(Bool, K.mem(s, f) || False{}, K.mem(s, f), F.or_swap(K.mem(s, f), False{}))

def step_self(+f: Nat, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +set: {K.mem(sets, f) == True{} : Bool}) -> {K.mem(Sk.skipped(K.field_go([f], o, done, oldest, ui, sets, acc)), f) == K.mem(Sk.skipped(acc), f) || set_flag(o, done, oldest, ui, f) : Bool}:
  +r = K.set_go(K.touched_members(oldest, o, f, Nil{}), o, f, done, K.members(K.lookup(ui, f)), K.SetAcc{K.members(K.lookup(ui, f)), False{}, False{}})
  +v = K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))
  %Equal.sym(K.FieldAcc, K.field_go([f], o, done, oldest, ui, sets, acc), K.set_finish(r, f, acc), L.pick_t(K.FieldAcc, K.set_finish(r, f, acc), K.whole_apply(acc, v, f), K.mem(sets, f), set)) : {K.mem(Sk.skipped(_), f) == K.mem(Sk.skipped(acc), f) || flag(r) : Bool}
  finish(r, f, acc)

def field_step(+g: Nat, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +set: {K.mem(sets, f) == True{} : Bool}) -> {K.mem(Sk.skipped(K.field_go([g], o, done, oldest, ui, sets, acc)), f) == K.mem(Sk.skipped(acc), f) || (Nat.is_eq(g, f) && set_flag(o, done, oldest, ui, f)) : Bool}:
  L.bool_cases({K.mem(Sk.skipped(K.field_go([g], o, done, oldest, ui, sets, acc)), f) == K.mem(Sk.skipped(acc), f) || (Nat.is_eq(g, f) && set_flag(o, done, oldest, ui, f)) : Bool}, Nat.is_eq(g, f),
    +yes =>
      %Equal.sym(Nat, g, f, N.eq_of_is_eq(g, f, yes)) : {K.mem(Sk.skipped(K.field_go([_], o, done, oldest, ui, sets, acc)), f) == K.mem(Sk.skipped(acc), f) || (Nat.is_eq(g, f) && set_flag(o, done, oldest, ui, f)) : Bool}
      %Equal.sym(Bool, Nat.is_eq(g, f), True{}, yes) : {K.mem(Sk.skipped(K.field_go([f], o, done, oldest, ui, sets, acc)), f) == K.mem(Sk.skipped(acc), f) || (_ && set_flag(o, done, oldest, ui, f)) : Bool}
      step_self(f, o, done, oldest, ui, sets, acc, set),
    +no =>
      %Equal.sym(Bool, Nat.is_eq(g, f), False{}, no) : {K.mem(Sk.skipped(K.field_go([g], o, done, oldest, ui, sets, acc)), f) == K.mem(Sk.skipped(acc), f) || (_ && set_flag(o, done, oldest, ui, f)) : Bool}
      %Equal.sym(Bool, K.mem(Sk.skipped(acc), f) || False{}, K.mem(Sk.skipped(acc), f), F.or_swap(K.mem(Sk.skipped(acc), f), False{})) : {K.mem(Sk.skipped(K.field_go([g], o, done, oldest, ui, sets, acc)), f) == _ : Bool}
      Sk.choice_other(K.mem(sets, g), K.set_go(K.touched_members(oldest, o, g, Nil{}), o, g, done, K.members(K.lookup(ui, g)), K.SetAcc{K.members(K.lookup(ui, g)), False{}, False{}}), K.run_rule(K.field_hits(done, g), o, K.lookup(ui, g)), acc, g, f, no))

def fields(fs: List<&2, Nat>, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +set: {K.mem(sets, f) == True{} : Bool}) -> {K.mem(Sk.skipped(K.field_go(fs, o, done, oldest, ui, sets, acc)), f) == K.mem(Sk.skipped(acc), f) || (K.mem(fs, f) && set_flag(o, done, oldest, ui, f)) : Bool}:
  match fs:
    case Nil{}: Equal.sym(Bool, K.mem(Sk.skipped(acc), f) || False{}, K.mem(Sk.skipped(acc), f), F.or_swap(K.mem(Sk.skipped(acc), f), False{}))
    case Con{+g, +rest}:
      +next = K.field_go([g], o, done, oldest, ui, sets, acc)
      +q = set_flag(o, done, oldest, ui, f)
      %Equal.sym(Bool, K.mem(Sk.skipped(K.field_go(rest, o, done, oldest, ui, sets, next)), f), K.mem(Sk.skipped(next), f) || (K.mem(rest, f) && q), fields(rest, o, done, oldest, ui, sets, next, f, set)) : {_ == K.mem(Sk.skipped(acc), f) || ((Nat.is_eq(g, f) || K.mem(rest, f)) && q) : Bool}
      %Equal.sym(Bool, K.mem(Sk.skipped(next), f), K.mem(Sk.skipped(acc), f) || (Nat.is_eq(g, f) && q), field_step(g, o, done, oldest, ui, sets, acc, f, set)) : {_ || (K.mem(rest, f) && q) == K.mem(Sk.skipped(acc), f) || ((Nat.is_eq(g, f) || K.mem(rest, f)) && q) : Bool}
      Sk.distribute(K.mem(Sk.skipped(acc), f), Nat.is_eq(g, f), K.mem(rest, f), q)

def need(xs: List<&2, Nat>, +es: List<&2, K.Entry>, +f: Nat, +o: K.Origin, +now: K.Value, +h: {Laws.some_member_skips(xs, es, f, o, now) == True{} : Bool}) -> {F.any(es, o, f) && K.has_origin(es, o) == True{} : Bool}:
  match xs:
    case Nil{}: L.absurd_ft({F.any(es, o, f) && K.has_origin(es, o) == True{} : Bool}, h)
    case Con{+m, +rest}:
      L.or_cases({F.any(es, o, f) && K.has_origin(es, o) == True{} : Bool}, predicate(es, f, o, now, m), Laws.some_member_skips(rest, es, f, o, now), h,
        +head => C.any_field(es, o, f, m, C.owned(es, o, f, m, L.and_l(Laws.toggler_is(es, f, m, o), Bool.not(K.bool_eq(Laws.in_set(now, m), Laws.toggler_after(es, f, m))), head))),
        +tail => need(rest, es, f, o, now, tail))

def restrict(+c: Bool, q: Bool, h: {q == True{} : Bool} -> {c == True{} : Bool}) -> {c && q == q : Bool}:
  match q:
    case True{}: L.and_i(c, True{}, h({==}), {==})
    case False{}: L.and_f_r(c, False{}, {==})

def origin_choice(c: Bool, +acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +f: Nat, +q: Bool, +ha: {K.mem(Sk.skipped(acc), f) == q : Bool}, guard: {q == True{} : Bool} -> {c == True{} : Bool}) -> {K.mem(Laws.origin_skipped(Bool.pick(Unit -> K.OriginUndo, c, u => K.origin_result(acc, o, done), u => K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}})(Unit{})), f) == q : Bool}:
  match c:
    case True{}: Equal.trans(Bool, K.mem(Laws.origin_skipped(K.origin_result(acc, o, done)), f), K.mem(Sk.skipped(acc), f), q, Sk.result_member(acc, o, done, f), ha)
    case False{}:
      L.bool_cases({False{} == q : Bool}, q,
        +yes => L.absurd_ft({False{} == q : Bool}, guard(yes)),
        +no => Equal.sym(Bool, q, False{}, no))

def origin(+done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +f: Nat, +set: {K.mem(sets, f) == True{} : Bool}) -> {K.mem(Laws.origin_skipped(K.undo_origin(K.Stack{done, undone}, o, ui, sets)), f) == Laws.some_member_skips(Laws.named_members(done, f), done, f, o, K.lookup(ui, f)) : Bool}:
  +oldest = List.reverse(&2, K.Entry, done)
  +fs = K.origin_fields(oldest, o, Nil{})
  +acc = K.field_go(fs, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}})
  +q = Laws.some_member_skips(Laws.named_members(done, f), done, f, o, K.lookup(ui, f))
  +sq = set_flag(o, done, oldest, ui, f)
  +hfields = fields(fs, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}}, f, set)
  +hr = restrict(K.mem(fs, f), q, +yes =>
    +h = need(Laws.named_members(done, f), done, f, o, K.lookup(ui, f), yes)
    Equal.trans(Bool, K.mem(fs, f), F.any(done, o, f), True{}, F.reversed_candidates(done, o, f), L.and_l(F.any(done, o, f), K.has_origin(done, o), h)))
  +ha = Equal.trans(Bool, K.mem(Sk.skipped(acc), f), K.mem(fs, f) && sq, q, hfields, Equal.trans(Bool, K.mem(fs, f) && sq, K.mem(fs, f) && q, q, Equal.cong(Bool, Bool, z => K.mem(fs, f) && z, sq, q, flag_named(done, o, ui, f)), hr))
  origin_choice(K.has_origin(done, o), acc, o, done, undone, f, q, ha, +yes => L.and_r(F.any(done, o, f), K.has_origin(done, o), need(Laws.named_members(done, f), done, f, o, K.lookup(ui, f), yes)))

def session(s: K.Session, +o: K.Origin, +sets: List<&2, Nat>, +f: Nat, +set: {K.mem(sets, f) == True{} : Bool}) -> {K.mem(Laws.origin_skipped(K.undo_origin(Laws.session_stack(s), o, Laws.ui_of(s), sets)), f) == Laws.some_member_skips(Laws.named_members(Laws.done_of(s), f), Laws.done_of(s), f, o, K.lookup(Laws.ui_of(s), f)) : Bool}:
  match s:
    case K.Session{+ui, K.Stack{+done, +undone}, c}: origin(done, undone, o, ui, sets, f, set)
