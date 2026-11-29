import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./equality.bend as E
import ./member-decision.bend as D
import ./member-avoid.bend as A
import ./member-candidates.bend as C
import ./set-shape.bend as S
import ./origin-restore.bend as R
import ./origin-candidates.bend as F
import ./origin-avoid.bend as Avoid
import ./support.bend as Support
import ./session-shape.bend as Shape

def select(c: Bool, +a: Bool, +b: Bool, +x: Maybe<&2, Bool>, +y: Maybe<&2, Bool>, +ha: {Some{a} == x : Maybe<&2, Bool>}, +hb: {Some{b} == y : Maybe<&2, Bool>}) -> {Some{Bool.pick(Unit -> Bool, c, u => a, u => b)(Unit{})} == Bool.pick(Unit -> Maybe<&2, Bool>, c, u => x, u => y)(Unit{}) : Maybe<&2, Bool>}:
  match c:
    case True{}: ha
    case False{}: hb

def start_toggle(same: Bool, +eo: K.Origin, +b: Bool, +a: Bool, +hits: List<&2, K.MHit>, +es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +v: Bool, +ih: {Some{K.member_start(hits, o, v)} == Laws.member_before_go(es, o, f, m, Some{v}) : Maybe<&2, Bool>}, +ib: {Some{K.member_start(hits, o, b)} == Laws.member_before_go(es, o, f, m, Some{b}) : Maybe<&2, Bool>}) -> {Some{K.member_start(Bool.pick(List<&2, K.MHit>, same, hits, K.MHit{eo, b, a} <> hits), o, v)} == Bool.pick(Unit -> Maybe<&2, Bool>, Bool.not(Bool.not(same)), u => Laws.member_before_go(es, o, f, m, Some{v}), u => Bool.pick(Unit -> Maybe<&2, Bool>, K.origin_eq(eo, o) && K.bool_eq(a, v), z => Laws.member_before_go(es, o, f, m, Some{b}), z => Some{v})(Unit{}))(Unit{}) : Maybe<&2, Bool>}:
  match same:
    case True{}: ih
    case False{}:
      %Equal.sym(Bool, K.origin_eq(o, eo), K.origin_eq(eo, o), E.origin_sym(o, eo)) : {Some{Bool.pick(Unit -> Bool, _ && K.bool_eq(a, v), u => K.member_start(hits, o, b), u => v)(Unit{})} == Bool.pick(Unit -> Maybe<&2, Bool>, K.origin_eq(eo, o) && K.bool_eq(a, v), u => Laws.member_before_go(es, o, f, m, Some{b}), u => Some{v})(Unit{}) : Maybe<&2, Bool>}
      select(K.origin_eq(eo, o) && K.bool_eq(a, v), K.member_start(hits, o, b), v, Laws.member_before_go(es, o, f, m, Some{b}), Some{v}, ib, {==})

def start_step(c: Maybe<&2, K.Change>, +eo: K.Origin, +hits: List<&2, K.MHit>, +es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +v: Bool, +ih: {Some{K.member_start(hits, o, v)} == Laws.member_before_go(es, o, f, m, Some{v}) : Maybe<&2, Bool>}, +ib: {Some{K.member_start(hits, o, Laws.in_before(c, m))} == Laws.member_before_go(es, o, f, m, Some{Laws.in_before(c, m)}) : Maybe<&2, Bool>}) -> {Some{K.member_start(K.mhit_onto(c, eo, m, hits), o, v)} == Bool.pick(Unit -> Maybe<&2, Bool>, Bool.not(Bool.not(K.bool_eq(Laws.in_before(c, m), Laws.in_after(c, m)))), u => Laws.member_before_go(es, o, f, m, Some{v}), u => Bool.pick(Unit -> Maybe<&2, Bool>, K.origin_eq(eo, o) && K.bool_eq(Laws.in_after(c, m), v), z => Laws.member_before_go(es, o, f, m, Some{Laws.in_before(c, m)}), z => Some{v})(Unit{}))(Unit{}) : Maybe<&2, Bool>}:
  match c:
    case None{}: ih
    case Some{K.Change{g, +b, +a}}: start_toggle(K.bool_eq(Laws.in_set(b, m), Laws.in_set(a, m)), eo, Laws.in_set(b, m), Laws.in_set(a, m), hits, es, o, f, m, v, ih, ib)

def start(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +v: Bool) -> {Some{K.member_start(K.member_hits(es, f, m), o, v)} == Laws.member_before_go(es, o, f, m, Some{v}) : Maybe<&2, Bool>}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      %Equal.sym(Maybe<&2, K.Change>, K.change_of(cs, f), Laws.change_at(cs, f), E.change_of(cs, f)) : {Some{K.member_start(K.mhit_onto(_, eo, m, K.member_hits(rest, f, m)), o, v)} == Laws.member_before_go(K.Entry{i, eo, t, k, cs} <> rest, o, f, m, Some{v}) : Maybe<&2, Bool>}
      start_step(Laws.change_at(cs, f), eo, K.member_hits(rest, f, m), rest, o, f, m, v, start(rest, o, f, m, v), start(rest, o, f, m, Laws.in_before(Laws.change_at(cs, f), m)))

def put_value(v: K.MVerdict) -> Maybe<&2, Bool>:
  match v:
    case K.MPut{b}: Some{b}
    case _: None{}

def rule_toggle(same: Bool, +eo: K.Origin, +b: Bool, +a: Bool, +hits: List<&2, K.MHit>, +es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +now: Bool, ih: {Laws.toggler_is(es, f, m, o) == True{} : Bool} -> {K.bool_eq(now, Laws.toggler_after(es, f, m)) == True{} : Bool} -> {put_value(K.member_rule(hits, o, now)) == Laws.member_before(es, o, f, m) : Maybe<&2, Bool>}, +run: {Some{K.member_start(hits, o, b)} == Laws.member_before_go(es, o, f, m, Some{b}) : Maybe<&2, Bool>}, +owned: {Laws.changer_match(D.owner(Bool.not(same), eo, Laws.newest_toggler(es, f, m)), o) == True{} : Bool}, +still: {K.bool_eq(now, D.after(Bool.not(same), a, Laws.toggler_after(es, f, m))) == True{} : Bool}) -> {put_value(K.member_rule(Bool.pick(List<&2, K.MHit>, same, hits, K.MHit{eo, b, a} <> hits), o, now)) == Bool.pick(Unit -> Maybe<&2, Bool>, Bool.not(Bool.not(same)), u => Laws.member_before(es, o, f, m), u => Bool.pick(Unit -> Maybe<&2, Bool>, K.origin_eq(eo, o) && True{}, z => Laws.member_before_go(es, o, f, m, Some{b}), z => None{})(Unit{}))(Unit{}) : Maybe<&2, Bool>}:
  match same:
    case True{}: ih(owned)(still)
    case False{}:
      +co = Equal.trans(Bool, K.origin_eq(o, eo), K.origin_eq(eo, o), True{}, E.origin_sym(o, eo), owned)
      %Equal.sym(Bool, K.origin_eq(o, eo), True{}, co) : {put_value(Bool.pick(Unit -> K.MVerdict, _, u => Bool.pick(K.MVerdict, K.bool_eq(now, a), K.MPut{K.member_start(hits, o, b)}, K.MSkip{}), u => K.MKeep{})(Unit{})) == Bool.pick(Unit -> Maybe<&2, Bool>, K.origin_eq(eo, o) && True{}, u => Laws.member_before_go(es, o, f, m, Some{b}), u => None{})(Unit{}) : Maybe<&2, Bool>}
      %Equal.sym(Bool, K.bool_eq(now, a), True{}, still) : {put_value(Bool.pick(K.MVerdict, _, K.MPut{K.member_start(hits, o, b)}, K.MSkip{})) == Bool.pick(Unit -> Maybe<&2, Bool>, K.origin_eq(eo, o) && True{}, u => Laws.member_before_go(es, o, f, m, Some{b}), u => None{})(Unit{}) : Maybe<&2, Bool>}
      %Equal.sym(Bool, K.origin_eq(eo, o), True{}, owned) : {Some{K.member_start(hits, o, b)} == Bool.pick(Unit -> Maybe<&2, Bool>, _ && True{}, u => Laws.member_before_go(es, o, f, m, Some{b}), u => None{})(Unit{}) : Maybe<&2, Bool>}
      run

def rule_step(c: Maybe<&2, K.Change>, +eo: K.Origin, +hits: List<&2, K.MHit>, +es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +now: Bool, ih: {Laws.toggler_is(es, f, m, o) == True{} : Bool} -> {K.bool_eq(now, Laws.toggler_after(es, f, m)) == True{} : Bool} -> {put_value(K.member_rule(hits, o, now)) == Laws.member_before(es, o, f, m) : Maybe<&2, Bool>}, +run: {Some{K.member_start(hits, o, Laws.in_before(c, m))} == Laws.member_before_go(es, o, f, m, Some{Laws.in_before(c, m)}) : Maybe<&2, Bool>}, +owned: {Laws.changer_match(D.owner(Bool.not(K.bool_eq(Laws.in_before(c, m), Laws.in_after(c, m))), eo, Laws.newest_toggler(es, f, m)), o) == True{} : Bool}, +still: {K.bool_eq(now, D.after(Bool.not(K.bool_eq(Laws.in_before(c, m), Laws.in_after(c, m))), Laws.in_after(c, m), Laws.toggler_after(es, f, m))) == True{} : Bool}) -> {put_value(K.member_rule(K.mhit_onto(c, eo, m, hits), o, now)) == Bool.pick(Unit -> Maybe<&2, Bool>, Bool.not(Bool.not(K.bool_eq(Laws.in_before(c, m), Laws.in_after(c, m)))), u => Laws.member_before(es, o, f, m), u => Bool.pick(Unit -> Maybe<&2, Bool>, K.origin_eq(eo, o) && True{}, z => Laws.member_before_go(es, o, f, m, Some{Laws.in_before(c, m)}), z => None{})(Unit{}))(Unit{}) : Maybe<&2, Bool>}:
  match c:
    case None{}: ih(owned)(still)
    case Some{K.Change{g, +b, +a}}: rule_toggle(K.bool_eq(Laws.in_set(b, m), Laws.in_set(a, m)), eo, Laws.in_set(b, m), Laws.in_set(a, m), hits, es, o, f, m, now, ih, run, owned, still)

def rule(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +now: Bool, +owned: {Laws.toggler_is(es, f, m, o) == True{} : Bool}, +still: {K.bool_eq(now, Laws.toggler_after(es, f, m)) == True{} : Bool}) -> {put_value(K.member_rule(K.member_hits(es, f, m), o, now)) == Laws.member_before(es, o, f, m) : Maybe<&2, Bool>}:
  match es:
    case Nil{}: L.absurd_ft({None{} == None{} : Maybe<&2, Bool>}, owned)
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      %Equal.sym(Maybe<&2, K.Change>, K.change_of(cs, f), Laws.change_at(cs, f), E.change_of(cs, f)) : {put_value(K.member_rule(K.mhit_onto(_, eo, m, K.member_hits(rest, f, m)), o, now)) == Laws.member_before(K.Entry{i, eo, t, k, cs} <> rest, o, f, m) : Maybe<&2, Bool>}
      rule_step(Laws.change_at(cs, f), eo, K.member_hits(rest, f, m), rest, o, f, m, now, ho => hs => rule(rest, o, f, m, now, ho, hs), start(rest, o, f, m, Laws.in_before(Laws.change_at(cs, f), m)), owned, still)

def remove_self(xs: List<&2, Nat>, +m: Nat, +h: {Laws.distinct(xs) == True{} : Bool}) -> {K.mem(K.remove_first(xs, m), m) == False{} : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      L.bool_cases({K.mem(K.remove_first(x <> rest, m), m) == False{} : Bool}, Nat.is_eq(x, m),
        +yes =>
          %Equal.sym(List<&2, Nat>, K.remove_first(x <> rest, m), rest, L.pick_t(List<&2, Nat>, rest, x <> K.remove_first(rest, m), Nat.is_eq(x, m), yes)) : {K.mem(_, m) == False{} : Bool}
          L.subst(Nat, x, m, z => {K.mem(rest, z) == False{} : Bool}, N.eq_of_is_eq(x, m, yes), L.not_true(K.mem(rest, x), L.and_l(Bool.not(K.mem(rest, x)), Laws.distinct(rest), h))),
        +no =>
          %Equal.sym(List<&2, Nat>, K.remove_first(x <> rest, m), x <> K.remove_first(rest, m), L.pick_f(List<&2, Nat>, rest, x <> K.remove_first(rest, m), Nat.is_eq(x, m), no)) : {K.mem(_, m) == False{} : Bool}
          %Equal.sym(Bool, Nat.is_eq(x, m), False{}, no) : {_ || K.mem(K.remove_first(rest, m), m) == False{} : Bool}
          remove_self(rest, m, L.and_r(Bool.not(K.mem(rest, x)), Laws.distinct(rest), h)))

def apply_self(acc: K.SetAcc, v: Bool, +m: Nat, +h: {Laws.distinct(A.result(acc)) == True{} : Bool}) -> {K.mem(A.result(K.set_apply(acc, K.MPut{v}, m)), m) == v : Bool}:
  match acc v:
    case K.SetAcc{+r, +c, +s} True{}:
      L.bool_cases({K.mem(A.result(K.set_apply(K.SetAcc{r, c, s}, K.MPut{True{}}, m)), m) == True{} : Bool}, K.mem(r, m),
        +yes =>
          %Equal.sym(K.SetAcc, K.set_apply(K.SetAcc{r, c, s}, K.MPut{True{}}, m), K.SetAcc{r, c, s}, L.bpick_t(K.SetAcc, K.SetAcc{r, c, s}, K.SetAcc{List.append(&2, Nat, r, [m]), True{}, s}, K.mem(r, m), yes)) : {K.mem(A.result(_), m) == True{} : Bool}
          yes,
        +no =>
          %Equal.sym(K.SetAcc, K.set_apply(K.SetAcc{r, c, s}, K.MPut{True{}}, m), K.SetAcc{List.append(&2, Nat, r, [m]), True{}, s}, L.bpick_f(K.SetAcc, K.SetAcc{r, c, s}, K.SetAcc{List.append(&2, Nat, r, [m]), True{}, s}, K.mem(r, m), no)) : {K.mem(A.result(_), m) == True{} : Bool}
          %Equal.sym(Bool, K.mem(List.append(&2, Nat, r, [m]), m), K.mem(r, m) || (Nat.is_eq(m, m) || False{}), A.mem_append(r, [m], m)) : {_ == True{} : Bool}
          L.or_true_r(K.mem(r, m), Nat.is_eq(m, m) || False{}, L.or_true_l(Nat.is_eq(m, m), False{}, N.is_eq_refl(m))))
    case K.SetAcc{+r, +c, +s} False{}:
      L.bool_cases({K.mem(A.result(K.set_apply(K.SetAcc{r, c, s}, K.MPut{False{}}, m)), m) == False{} : Bool}, K.mem(r, m),
        +yes =>
          %Equal.sym(K.SetAcc, K.set_apply(K.SetAcc{r, c, s}, K.MPut{False{}}, m), K.SetAcc{K.remove_first(r, m), True{}, s}, L.bpick_t(K.SetAcc, K.SetAcc{K.remove_first(r, m), True{}, s}, K.SetAcc{r, c, s}, K.mem(r, m), yes)) : {K.mem(A.result(_), m) == False{} : Bool}
          remove_self(r, m, h),
        +no =>
          %Equal.sym(K.SetAcc, K.set_apply(K.SetAcc{r, c, s}, K.MPut{False{}}, m), K.SetAcc{r, c, s}, L.bpick_f(K.SetAcc, K.SetAcc{K.remove_first(r, m), True{}, s}, K.SetAcc{r, c, s}, K.mem(r, m), no)) : {K.mem(A.result(_), m) == False{} : Bool}
          no)

def apply_step(+x: Nat, +o: K.Origin, +f: Nat, +done: List<&2, K.Entry>, +now: List<&2, Nat>, +acc: K.SetAcc, +m: Nat, +v: Bool, +restore: {K.member_rule(K.member_hits(done, f, m), o, K.mem(now, m)) == K.MPut{v} : K.MVerdict}, +hd: {Laws.distinct(A.result(acc)) == True{} : Bool}) -> {K.mem(A.result(K.set_apply(acc, K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x)), x)), m) == Bool.pick(Bool, Nat.is_eq(x, m), v, K.mem(A.result(acc), m)) : Bool}:
  L.bool_cases({K.mem(A.result(K.set_apply(acc, K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x)), x)), m) == Bool.pick(Bool, Nat.is_eq(x, m), v, K.mem(A.result(acc), m)) : Bool}, Nat.is_eq(x, m),
    +yes =>
      %Equal.sym(Nat, x, m, N.eq_of_is_eq(x, m, yes)) : {K.mem(A.result(K.set_apply(acc, K.member_rule(K.member_hits(done, f, _), o, K.mem(now, x)), x)), m) == Bool.pick(Bool, Nat.is_eq(x, m), v, K.mem(A.result(acc), m)) : Bool}
      %Equal.sym(Nat, x, m, N.eq_of_is_eq(x, m, yes)) : {K.mem(A.result(K.set_apply(acc, K.member_rule(K.member_hits(done, f, m), o, K.mem(now, _)), x)), m) == Bool.pick(Bool, Nat.is_eq(x, m), v, K.mem(A.result(acc), m)) : Bool}
      %Equal.sym(Nat, x, m, N.eq_of_is_eq(x, m, yes)) : {K.mem(A.result(K.set_apply(acc, K.member_rule(K.member_hits(done, f, m), o, K.mem(now, m)), _)), m) == Bool.pick(Bool, Nat.is_eq(x, m), v, K.mem(A.result(acc), m)) : Bool}
      %Equal.sym(Bool, Nat.is_eq(x, m), True{}, yes) : {K.mem(A.result(K.set_apply(acc, K.member_rule(K.member_hits(done, f, m), o, K.mem(now, m)), m)), m) == Bool.pick(Bool, _, v, K.mem(A.result(acc), m)) : Bool}
      %Equal.sym(K.MVerdict, K.member_rule(K.member_hits(done, f, m), o, K.mem(now, m)), K.MPut{v}, restore) : {K.mem(A.result(K.set_apply(acc, _, m)), m) == v : Bool}
      apply_self(acc, v, m, hd),
    +no =>
      %Equal.sym(Bool, Nat.is_eq(x, m), False{}, no) : {K.mem(A.result(K.set_apply(acc, K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x)), x)), m) == Bool.pick(Bool, _, v, K.mem(A.result(acc), m)) : Bool}
      A.apply_other(acc, K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x)), x, m, no))

def choose(a: Bool, b: Bool, +v: Bool, +w: Bool) -> {Bool.pick(Bool, b, v, Bool.pick(Bool, a, v, w)) == Bool.pick(Bool, a || b, v, w) : Bool}:
  match a b:
    case True{} True{}: {==}
    case True{} False{}: {==}
    case False{} True{}: {==}
    case False{} False{}: {==}

def go(xs: List<&2, Nat>, +o: K.Origin, +f: Nat, +done: List<&2, K.Entry>, +now: List<&2, Nat>, +acc: K.SetAcc, +m: Nat, +v: Bool, +restore: {K.member_rule(K.member_hits(done, f, m), o, K.mem(now, m)) == K.MPut{v} : K.MVerdict}, +hd: {Laws.distinct(A.result(acc)) == True{} : Bool}) -> {K.mem(A.result(K.set_go(xs, o, f, done, now, acc)), m) == Bool.pick(Bool, K.mem(xs, m), v, K.mem(A.result(acc), m)) : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      +next = K.set_apply(acc, K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x)), x)
      %Equal.sym(Bool, K.mem(A.result(K.set_go(rest, o, f, done, now, next)), m), Bool.pick(Bool, K.mem(rest, m), v, K.mem(A.result(next), m)), go(rest, o, f, done, now, next, m, v, restore, S.set_apply(acc, K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x)), x, hd))) : {_ == Bool.pick(Bool, Nat.is_eq(x, m) || K.mem(rest, m), v, K.mem(A.result(acc), m)) : Bool}
      %Equal.sym(Bool, K.mem(A.result(next), m), Bool.pick(Bool, Nat.is_eq(x, m), v, K.mem(A.result(acc), m)), apply_step(x, o, f, done, now, acc, m, v, restore, hd)) : {Bool.pick(Bool, K.mem(rest, m), v, _) == Bool.pick(Bool, Nat.is_eq(x, m) || K.mem(rest, m), v, K.mem(A.result(acc), m)) : Bool}
      choose(Nat.is_eq(x, m), K.mem(rest, m), v, K.mem(A.result(acc), m))

def stable(acc: K.SetAcc, +now: List<&2, Nat>) -> Type:
  match acc:
    case K.SetAcc{r, True{}, s}: Unit
    case K.SetAcc{r, False{}, s}: {r == now : List<&2, Nat>}

def stable_apply(acc: K.SetAcc, verdict: K.MVerdict, +x: Nat, +now: List<&2, Nat>, h: stable(acc, now)) -> stable(K.set_apply(acc, verdict, x), now):
  match acc verdict:
    case K.SetAcc{r, c, s} K.MKeep{}: h
    case K.SetAcc{r, True{}, s} K.MSkip{}: Unit{}
    case K.SetAcc{r, False{}, s} K.MSkip{}: h
    case K.SetAcc{+r, +c, +s} K.MPut{True{}}: S.choose(K.SetAcc, z => stable(z, now), K.mem(r, x), K.SetAcc{r, c, s}, K.SetAcc{List.append(&2, Nat, r, [x]), True{}, s}, h, Unit{})
    case K.SetAcc{+r, +c, +s} K.MPut{False{}}: S.choose(K.SetAcc, z => stable(z, now), K.mem(r, x), K.SetAcc{K.remove_first(r, x), True{}, s}, K.SetAcc{r, c, s}, Unit{}, h)

def stable_go(xs: List<&2, Nat>, +o: K.Origin, +f: Nat, +done: List<&2, K.Entry>, +now: List<&2, Nat>, +acc: K.SetAcc, h: stable(acc, now)) -> stable(K.set_go(xs, o, f, done, now, acc), now):
  match xs:
    case Nil{}: h
    case Con{+x, +rest}: stable_go(rest, o, f, done, now, K.set_apply(acc, K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x)), x), stable_apply(acc, K.member_rule(K.member_hits(done, f, x), o, K.mem(now, x)), x, now, h))

def finish(r: K.SetAcc, acc: K.FieldAcc, +ui: List<&2, K.Slot>, +f: Nat, +m: Nat, +v: Bool, +hv: {K.mem(A.result(r), m) == v : Bool}, hs: stable(r, K.members(K.lookup(ui, f))), +ha: {A.read(acc, ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}, +present: {K.mem(Support.domain(ui), f) == True{} : Bool}) -> {A.read(K.set_finish(r, f, acc), ui, f, m) == v : Bool}:
  match r acc:
    case K.SetAcc{+res, True{}, s} K.FieldAcc{+p, sk}:
      Equal.trans(Bool, Laws.in_set(K.lookup(K.apply(K.put_slot(p, f, K.Arr{res}), ui), f), m), K.mem(res, m), v, Equal.cong(K.Value, Bool, z => Laws.in_set(z, m), K.lookup(K.apply(K.put_slot(p, f, K.Arr{res}), ui), f), K.Arr{res}, R.put_self(p, ui, f, K.Arr{res}, present)), hv)
    case K.SetAcc{+res, False{}, s} K.FieldAcc{+p, sk}:
      Equal.trans(Bool, A.read(K.FieldAcc{p, sk}, ui, f, m), Laws.in_set(K.lookup(ui, f), m), v, ha, Equal.trans(Bool, K.mem(K.members(K.lookup(ui, f)), m), K.mem(res, m), v, Equal.cong(List<&2, Nat>, Bool, z => K.mem(z, m), K.members(K.lookup(ui, f)), res, Equal.sym(List<&2, Nat>, res, K.members(K.lookup(ui, f)), hs)), hv))

def finish_keeps(r: K.SetAcc, acc: K.FieldAcc, +ui: List<&2, K.Slot>, +f: Nat, +m: Nat, +v: Bool, +hv: {K.mem(A.result(r), m) == v : Bool}, +ha: {A.read(acc, ui, f, m) == v : Bool}, +present: {K.mem(Support.domain(ui), f) == True{} : Bool}) -> {A.read(K.set_finish(r, f, acc), ui, f, m) == v : Bool}:
  match r acc:
    case K.SetAcc{+res, True{}, s} K.FieldAcc{+p, sk}:
      Equal.trans(Bool, Laws.in_set(K.lookup(K.apply(K.put_slot(p, f, K.Arr{res}), ui), f), m), K.mem(res, m), v, Equal.cong(K.Value, Bool, z => Laws.in_set(z, m), K.lookup(K.apply(K.put_slot(p, f, K.Arr{res}), ui), f), K.Arr{res}, R.put_self(p, ui, f, K.Arr{res}, present)), hv)
    case K.SetAcc{res, False{}, s} K.FieldAcc{p, sk}: ha

def self(+acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +f: Nat, +m: Nat, +v: Bool, +set: {K.mem(sets, f) == True{} : Bool}, +hr: {K.mem(A.result(K.set_go(K.touched_members(oldest, o, f, Nil{}), o, f, done, K.members(K.lookup(ui, f)), K.SetAcc{K.members(K.lookup(ui, f)), False{}, False{}})), m) == v : Bool}, +ha: {A.read(acc, ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}, +present: {K.mem(Support.domain(ui), f) == True{} : Bool}) -> {A.read(K.field_go([f], o, done, oldest, ui, sets, acc), ui, f, m) == v : Bool}:
  +now = K.members(K.lookup(ui, f))
  +xs = K.touched_members(oldest, o, f, Nil{})
  +r = K.set_go(xs, o, f, done, now, K.SetAcc{now, False{}, False{}})
  +vd = K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))
  %Equal.sym(K.FieldAcc, K.field_go([f], o, done, oldest, ui, sets, acc), K.set_finish(r, f, acc), L.pick_t(K.FieldAcc, K.set_finish(r, f, acc), K.whole_apply(acc, vd, f), K.mem(sets, f), set)) : {A.read(_, ui, f, m) == v : Bool}
  finish(r, acc, ui, f, m, v, hr, stable_go(xs, o, f, done, now, K.SetAcc{now, False{}, False{}}, {==}), ha, present)

def self_keeps(+acc: K.FieldAcc, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +f: Nat, +m: Nat, +v: Bool, +set: {K.mem(sets, f) == True{} : Bool}, +hr: {K.mem(A.result(K.set_go(K.touched_members(oldest, o, f, Nil{}), o, f, done, K.members(K.lookup(ui, f)), K.SetAcc{K.members(K.lookup(ui, f)), False{}, False{}})), m) == v : Bool}, +ha: {A.read(acc, ui, f, m) == v : Bool}, +present: {K.mem(Support.domain(ui), f) == True{} : Bool}) -> {A.read(K.field_go([f], o, done, oldest, ui, sets, acc), ui, f, m) == v : Bool}:
  +now = K.members(K.lookup(ui, f))
  +r = K.set_go(K.touched_members(oldest, o, f, Nil{}), o, f, done, now, K.SetAcc{now, False{}, False{}})
  +vd = K.run_rule(K.field_hits(done, f), o, K.lookup(ui, f))
  %Equal.sym(K.FieldAcc, K.field_go([f], o, done, oldest, ui, sets, acc), K.set_finish(r, f, acc), L.pick_t(K.FieldAcc, K.set_finish(r, f, acc), K.whole_apply(acc, vd, f), K.mem(sets, f), set)) : {A.read(_, ui, f, m) == v : Bool}
  finish_keeps(r, acc, ui, f, m, v, hr, ha, present)

def other(+g: Nat, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +m: Nat, +ne: {Nat.is_eq(g, f) == False{} : Bool}) -> {A.read(K.field_go([g], o, done, oldest, ui, sets, acc), ui, f, m) == A.read(acc, ui, f, m) : Bool}:
  Equal.cong(K.Value, Bool, z => Laws.in_set(z, m), R.read(K.field_go([g], o, done, oldest, ui, sets, acc), ui, f), R.read(acc, ui, f), R.choice_other(K.mem(sets, g), K.set_go(K.touched_members(oldest, o, g, Nil{}), o, g, done, K.members(K.lookup(ui, g)), K.SetAcc{K.members(K.lookup(ui, g)), False{}, False{}}), K.run_rule(K.field_hits(done, g), o, K.lookup(ui, g)), acc, ui, g, f, ne))

def keeps(fs: List<&2, Nat>, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +m: Nat, +v: Bool, +set: {K.mem(sets, f) == True{} : Bool}, +hr: {K.mem(A.result(K.set_go(K.touched_members(oldest, o, f, Nil{}), o, f, done, K.members(K.lookup(ui, f)), K.SetAcc{K.members(K.lookup(ui, f)), False{}, False{}})), m) == v : Bool}, +ha: {A.read(acc, ui, f, m) == v : Bool}, +present: {K.mem(Support.domain(ui), f) == True{} : Bool}) -> {A.read(K.field_go(fs, o, done, oldest, ui, sets, acc), ui, f, m) == v : Bool}:
  match fs:
    case Nil{}: ha
    case Con{+g, +rest}:
      +next = K.field_go([g], o, done, oldest, ui, sets, acc)
      +hn = L.bool_cases({A.read(next, ui, f, m) == v : Bool}, Nat.is_eq(g, f),
        +yes =>
          %Equal.sym(Nat, g, f, N.eq_of_is_eq(g, f, yes)) : {A.read(K.field_go([_], o, done, oldest, ui, sets, acc), ui, f, m) == v : Bool}
          self_keeps(acc, o, done, oldest, ui, sets, f, m, v, set, hr, ha, present),
        +no => Equal.trans(Bool, A.read(next, ui, f, m), A.read(acc, ui, f, m), v, other(g, o, done, oldest, ui, sets, acc, f, m, no), ha))
      keeps(rest, o, done, oldest, ui, sets, next, f, m, v, set, hr, hn, present)

def fields(fs: List<&2, Nat>, +o: K.Origin, +done: List<&2, K.Entry>, +oldest: List<&2, K.Entry>, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +acc: K.FieldAcc, +f: Nat, +m: Nat, +v: Bool, +set: {K.mem(sets, f) == True{} : Bool}, +hr: {K.mem(A.result(K.set_go(K.touched_members(oldest, o, f, Nil{}), o, f, done, K.members(K.lookup(ui, f)), K.SetAcc{K.members(K.lookup(ui, f)), False{}, False{}})), m) == v : Bool}, +ha: {A.read(acc, ui, f, m) == Laws.in_set(K.lookup(ui, f), m) : Bool}, +present: {K.mem(Support.domain(ui), f) == True{} : Bool}, +named: {K.mem(fs, f) == True{} : Bool}) -> {A.read(K.field_go(fs, o, done, oldest, ui, sets, acc), ui, f, m) == v : Bool}:
  match fs:
    case Nil{}: L.absurd_ft({A.read(acc, ui, f, m) == v : Bool}, named)
    case Con{+g, +rest}:
      +next = K.field_go([g], o, done, oldest, ui, sets, acc)
      L.bool_cases({A.read(K.field_go(rest, o, done, oldest, ui, sets, next), ui, f, m) == v : Bool}, Nat.is_eq(g, f),
        +yes =>
          +hn = L.subst(Nat, f, g, x => {A.read(K.field_go([x], o, done, oldest, ui, sets, acc), ui, f, m) == v : Bool}, Equal.sym(Nat, g, f, N.eq_of_is_eq(g, f, yes)), self(acc, o, done, oldest, ui, sets, f, m, v, set, hr, ha, present))
          keeps(rest, o, done, oldest, ui, sets, next, f, m, v, set, hr, hn, present),
        +no => fields(rest, o, done, oldest, ui, sets, next, f, m, v, set, hr, Equal.trans(Bool, A.read(next, ui, f, m), A.read(acc, ui, f, m), Laws.in_set(K.lookup(ui, f), m), other(g, o, done, oldest, ui, sets, acc, f, m, no), ha), present, L.or_tail(Nat.is_eq(g, f), K.mem(rest, f), no, named)))

def origin(+done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +clock: Nat, +f: Nat, +m: Nat, +v: Bool, +set: {K.mem(sets, f) == True{} : Bool}, +restore: {K.member_rule(K.member_hits(done, f, m), o, Laws.in_set(K.lookup(ui, f), m)) == K.MPut{v} : K.MVerdict}, +present: {K.mem(Support.domain(ui), f) == True{} : Bool}, +owned: {Laws.toggler_is(done, f, m, o) == True{} : Bool}, +distinct: {Laws.distinct(K.members(K.lookup(ui, f))) == True{} : Bool}) -> {Laws.in_set(K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f), m) == v : Bool}:
  +oldest = List.reverse(&2, K.Entry, done)
  +fs = K.origin_fields(oldest, o, Nil{})
  +xs = K.touched_members(oldest, o, f, Nil{})
  +now = K.members(K.lookup(ui, f))
  +acc = K.field_go(fs, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}})
  +hm = C.owned(done, o, f, m, owned)
  +hf = C.any_field(done, o, f, m, hm)
  +candidate = Equal.trans(Bool, K.mem(fs, f), F.any(done, o, f), True{}, F.reversed_candidates(done, o, f), L.and_l(F.any(done, o, f), K.has_origin(done, o), hf))
  +member = Equal.trans(Bool, K.mem(xs, m), C.any(done, o, f, m), True{}, C.reversed(done, o, f, m), hm)
  +hr = Equal.trans(Bool, K.mem(A.result(K.set_go(xs, o, f, done, now, K.SetAcc{now, False{}, False{}})), m), Bool.pick(Bool, K.mem(xs, m), v, K.mem(now, m)), v, go(xs, o, f, done, now, K.SetAcc{now, False{}, False{}}, m, v, restore, distinct), L.bpick_t(Bool, v, K.mem(now, m), K.mem(xs, m), member))
  +has = L.and_r(F.any(done, o, f), K.has_origin(done, o), hf)
  %Equal.sym(K.OriginUndo, K.undo_origin(K.Stack{done, undone}, o, ui, sets), K.origin_result(acc, o, done), L.pick_t(K.OriginUndo, K.origin_result(acc, o, done), K.OriginUndo{K.Stack{done, undone}, None{}, 0n, 0n, Nil{}}, K.has_origin(done, o), has)) : {Laws.in_set(K.lookup(Laws.ui_of(K.origin_session(_, ui, clock)), f), m) == v : Bool}
  %Equal.sym(K.Value, K.lookup(Laws.ui_of(K.origin_session(K.origin_result(acc, o, done), ui, clock)), f), R.read(acc, ui, f), R.result_read(acc, o, done, ui, clock, f)) : {Laws.in_set(_, m) == v : Bool}
  fields(fs, o, done, oldest, ui, sets, K.FieldAcc{Nil{}, Nil{}}, f, m, v, set, hr, {==}, present, candidate)

def verdict(vd: K.MVerdict, +done: List<&2, K.Entry>, +undone: List<&2, K.Entry>, +o: K.Origin, +ui: List<&2, K.Slot>, +sets: List<&2, Nat>, +clock: Nat, +f: Nat, +m: Nat, +set: {K.mem(sets, f) == True{} : Bool}, +present: {K.mem(Support.domain(ui), f) == True{} : Bool}, +owned: {Laws.toggler_is(done, f, m, o) == True{} : Bool}, +still: {K.bool_eq(Laws.in_set(K.lookup(ui, f), m), Laws.toggler_after(done, f, m)) == True{} : Bool}, +distinct: {Laws.distinct(K.members(K.lookup(ui, f))) == True{} : Bool}, +eq: {K.member_rule(K.member_hits(done, f, m), o, Laws.in_set(K.lookup(ui, f), m)) == vd : K.MVerdict}, +np: {D.no_put(vd) == False{} : Bool}) -> {Some{Laws.in_set(K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f), m)} == Laws.member_before(done, o, f, m) : Maybe<&2, Bool>}:
  match vd:
    case K.MKeep{}: L.absurd({Some{Laws.in_set(K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f), m)} == Laws.member_before(done, o, f, m) : Maybe<&2, Bool>}, np)
    case K.MSkip{}: L.absurd({Some{Laws.in_set(K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f), m)} == Laws.member_before(done, o, f, m) : Maybe<&2, Bool>}, np)
    case K.MPut{+v}:
      +hr = L.subst(K.MVerdict, K.member_rule(K.member_hits(done, f, m), o, Laws.in_set(K.lookup(ui, f), m)), K.MPut{v}, x => {put_value(x) == Laws.member_before(done, o, f, m) : Maybe<&2, Bool>}, eq, rule(done, o, f, m, Laws.in_set(K.lookup(ui, f), m), owned, still))
      Equal.trans(Maybe<&2, Bool>, Some{Laws.in_set(K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f), m)}, Some{v}, Laws.member_before(done, o, f, m), Equal.cong(Bool, Maybe<&2, Bool>, x => Some{x}, Laws.in_set(K.lookup(Laws.ui_of(K.origin_session(K.undo_origin(K.Stack{done, undone}, o, ui, sets), ui, clock)), f), m), v, origin(done, undone, o, ui, sets, clock, f, m, v, set, eq, present, owned, distinct)), hr)

def session(s: K.Session, +o: K.Origin, +sets: List<&2, Nat>, +f: Nat, +m: Nat, +base: List<&2, Nat>, +domain: {Support.domain(Laws.ui_of(s)) == base : List<&2, Nat>}, +shape: {Shape.stack(Laws.session_stack(s), base) == True{} : Bool}, +good: {S.good(s, sets) == True{} : Bool}, +set: {K.mem(sets, f) == True{} : Bool}, +owned: {Laws.toggler_is(Laws.done_of(s), f, m, o) == True{} : Bool}, +still: {K.bool_eq(Laws.in_set(K.lookup(Laws.ui_of(s), f), m), Laws.toggler_after(Laws.done_of(s), f, m)) == True{} : Bool}) -> {Some{Laws.in_set(K.lookup(Laws.ui_of(K.step_session(s, K.UndoBy{o, sets}, 0n)), f), m)} == Laws.member_before(Laws.done_of(s), o, f, m) : Maybe<&2, Bool>}:
  match s:
    case K.Session{+ui, K.Stack{+done, +undone}, +clock}:
      +hfield = C.any_field(done, o, f, m, C.owned(done, o, f, m, owned))
      +hb = R.any_supported(done, o, f, base, L.and_l(Shape.entries(done, base), Shape.entries(undone, base), shape), L.and_l(F.any(done, o, f), K.has_origin(done, o), hfield))
      +present = L.subst(List<&2, Nat>, base, Support.domain(ui), x => {K.mem(x, f) == True{} : Bool}, Equal.sym(List<&2, Nat>, Support.domain(ui), base, domain), hb)
      +distinct = S.members(K.lookup(ui, f), sets, f, set, S.lookup(ui, sets, f, L.and_l(Laws.slots_ok(ui, sets), S.stack(K.Stack{done, undone}, sets), good)))
      +vd = K.member_rule(K.member_hits(done, f, m), o, Laws.in_set(K.lookup(ui, f), m))
      +np = Equal.trans(Bool, D.no_put(vd), Bool.not(Laws.toggler_is(done, f, m, o) && K.bool_eq(Laws.in_set(K.lookup(ui, f), m), Laws.toggler_after(done, f, m))), False{}, D.decision(done, o, f, m, Laws.in_set(K.lookup(ui, f), m)), Equal.cong(Bool, Bool, x => Bool.not(x), Laws.toggler_is(done, f, m, o) && K.bool_eq(Laws.in_set(K.lookup(ui, f), m), Laws.toggler_after(done, f, m)), True{}, L.and_i(Laws.toggler_is(done, f, m, o), K.bool_eq(Laws.in_set(K.lookup(ui, f), m), Laws.toggler_after(done, f, m)), owned, still)))
      verdict(vd, done, undone, o, ui, sets, clock, f, m, set, present, owned, still, distinct, {==}, np)
