import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./origin-candidates.bend as C
import ./member-avoid.bend as A
import ./member-decision.bend as D
import ./set-shape.bend as S
import ./equality.bend as E
import ./origin-skipped.bend as Sk

# A member is a candidate exactly when this origin toggled it somewhere.
def any(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat) -> Bool:
  match es:
    case Nil{}: False{}
    case Con{K.Entry{i, eo, t, k, cs}, rest}: (K.origin_eq(eo, o) && Laws.toggles(cs, f, m)) || any(rest, o, f, m)

def toggled_self(same: Bool, +acc: List<&2, Nat>, +m: Nat) -> {K.mem(Bool.pick(List<&2, Nat>, same, acc, K.snoc_new(acc, m)), m) == K.mem(acc, m) || Bool.not(same) : Bool}:
  match same:
    case True{}: Equal.sym(Bool, K.mem(acc, m) || False{}, K.mem(acc, m), C.or_swap(K.mem(acc, m), False{}))
    case False{}:
      Equal.trans(Bool, K.mem(K.snoc_new(acc, m), m), True{}, K.mem(acc, m) || True{}, Equal.trans(Bool, K.mem(K.snoc_new(acc, m), m), K.mem(acc, m) || Nat.is_eq(m, m), True{}, C.mem_snoc(acc, m, m), L.or_true_r(K.mem(acc, m), Nat.is_eq(m, m), N.is_eq_refl(m))), Equal.sym(Bool, K.mem(acc, m) || True{}, True{}, L.or_true_r(K.mem(acc, m), True{}, {==})))

def toggled_step(+x: Nat, +b: List<&2, Nat>, +a: List<&2, Nat>, +acc: List<&2, Nat>, +m: Nat) -> {K.mem(Bool.pick(List<&2, Nat>, K.bool_eq(K.mem(b, x), K.mem(a, x)), acc, K.snoc_new(acc, x)), m) == K.mem(acc, m) || (Nat.is_eq(x, m) && Bool.not(K.bool_eq(K.mem(b, m), K.mem(a, m)))) : Bool}:
  L.bool_cases({K.mem(Bool.pick(List<&2, Nat>, K.bool_eq(K.mem(b, x), K.mem(a, x)), acc, K.snoc_new(acc, x)), m) == K.mem(acc, m) || (Nat.is_eq(x, m) && Bool.not(K.bool_eq(K.mem(b, m), K.mem(a, m)))) : Bool}, Nat.is_eq(x, m),
    +yes =>
      %Equal.sym(Nat, x, m, N.eq_of_is_eq(x, m, yes)) : {K.mem(Bool.pick(List<&2, Nat>, K.bool_eq(K.mem(b, _), K.mem(a, x)), acc, K.snoc_new(acc, x)), m) == K.mem(acc, m) || (Nat.is_eq(x, m) && Bool.not(K.bool_eq(K.mem(b, m), K.mem(a, m)))) : Bool}
      %Equal.sym(Nat, x, m, N.eq_of_is_eq(x, m, yes)) : {K.mem(Bool.pick(List<&2, Nat>, K.bool_eq(K.mem(b, m), K.mem(a, _)), acc, K.snoc_new(acc, x)), m) == K.mem(acc, m) || (Nat.is_eq(x, m) && Bool.not(K.bool_eq(K.mem(b, m), K.mem(a, m)))) : Bool}
      %Equal.sym(Nat, x, m, N.eq_of_is_eq(x, m, yes)) : {K.mem(Bool.pick(List<&2, Nat>, K.bool_eq(K.mem(b, m), K.mem(a, m)), acc, K.snoc_new(acc, _)), m) == K.mem(acc, m) || (Nat.is_eq(x, m) && Bool.not(K.bool_eq(K.mem(b, m), K.mem(a, m)))) : Bool}
      %Equal.sym(Bool, Nat.is_eq(x, m), True{}, yes) : {K.mem(Bool.pick(List<&2, Nat>, K.bool_eq(K.mem(b, m), K.mem(a, m)), acc, K.snoc_new(acc, m)), m) == K.mem(acc, m) || (_ && Bool.not(K.bool_eq(K.mem(b, m), K.mem(a, m)))) : Bool}
      toggled_self(K.bool_eq(K.mem(b, m), K.mem(a, m)), acc, m),
    +no =>
      %Equal.sym(Bool, Nat.is_eq(x, m), False{}, no) : {K.mem(Bool.pick(List<&2, Nat>, K.bool_eq(K.mem(b, x), K.mem(a, x)), acc, K.snoc_new(acc, x)), m) == K.mem(acc, m) || (_ && Bool.not(K.bool_eq(K.mem(b, m), K.mem(a, m)))) : Bool}
      +hs = Equal.trans(Bool, K.mem(K.snoc_new(acc, x), m), K.mem(acc, m) || Nat.is_eq(x, m), K.mem(acc, m), C.mem_snoc(acc, x, m), Equal.trans(Bool, K.mem(acc, m) || Nat.is_eq(x, m), K.mem(acc, m) || False{}, K.mem(acc, m), Equal.cong(Bool, Bool, z => K.mem(acc, m) || z, Nat.is_eq(x, m), False{}, no), C.or_swap(K.mem(acc, m), False{})))
      S.choose(List<&2, Nat>, z => {K.mem(z, m) == K.mem(acc, m) || False{} : Bool}, K.bool_eq(K.mem(b, x), K.mem(a, x)), acc, K.snoc_new(acc, x), Equal.sym(Bool, K.mem(acc, m) || False{}, K.mem(acc, m), C.or_swap(K.mem(acc, m), False{})), Equal.trans(Bool, K.mem(K.snoc_new(acc, x), m), K.mem(acc, m), K.mem(acc, m) || False{}, hs, Equal.sym(Bool, K.mem(acc, m) || False{}, K.mem(acc, m), C.or_swap(K.mem(acc, m), False{})))))

def toggled(xs: List<&2, Nat>, +b: List<&2, Nat>, +a: List<&2, Nat>, +acc: List<&2, Nat>, +m: Nat) -> {K.mem(K.toggled(xs, b, a, acc), m) == K.mem(acc, m) || (K.mem(xs, m) && Bool.not(K.bool_eq(K.mem(b, m), K.mem(a, m)))) : Bool}:
  match xs:
    case Nil{}: Equal.sym(Bool, K.mem(acc, m) || False{}, K.mem(acc, m), C.or_swap(K.mem(acc, m), False{}))
    case Con{+x, +rest}:
      +next = Bool.pick(List<&2, Nat>, K.bool_eq(K.mem(b, x), K.mem(a, x)), acc, K.snoc_new(acc, x))
      +v = Bool.not(K.bool_eq(K.mem(b, m), K.mem(a, m)))
      %Equal.sym(Bool, K.mem(K.toggled(rest, b, a, next), m), K.mem(next, m) || (K.mem(rest, m) && v), toggled(rest, b, a, next, m)) : {_ == K.mem(acc, m) || ((Nat.is_eq(x, m) || K.mem(rest, m)) && v) : Bool}
      %Equal.sym(Bool, K.mem(next, m), K.mem(acc, m) || (Nat.is_eq(x, m) && v), toggled_step(x, b, a, acc, m)) : {_ || (K.mem(rest, m) && v) == K.mem(acc, m) || ((Nat.is_eq(x, m) || K.mem(rest, m)) && v) : Bool}
      Sk.distribute(K.mem(acc, m), Nat.is_eq(x, m), K.mem(rest, m), v)

def covers(b: Bool, a: Bool, +v: Bool) -> {v || ((b || a) && Bool.not(K.bool_eq(b, a))) == v || Bool.not(K.bool_eq(b, a)) : Bool}:
  match b a:
    case True{} True{}: {==}
    case True{} False{}: {==}
    case False{} True{}: {==}
    case False{} False{}: {==}

def moved(c: Maybe<&2, K.Change>, +acc: List<&2, Nat>, +m: Nat) -> {K.mem(K.moved_members(c, acc), m) == K.mem(acc, m) || Bool.not(K.bool_eq(Laws.in_before(c, m), Laws.in_after(c, m))) : Bool}:
  match c:
    case None{}: Equal.sym(Bool, K.mem(acc, m) || False{}, K.mem(acc, m), C.or_swap(K.mem(acc, m), False{}))
    case Some{K.Change{f, +b, +a}}:
      +bs = K.members(b)
      +as = K.members(a)
      %Equal.sym(Bool, K.mem(K.toggled(List.append(&2, Nat, bs, as), bs, as, acc), m), K.mem(acc, m) || (K.mem(List.append(&2, Nat, bs, as), m) && Bool.not(K.bool_eq(K.mem(bs, m), K.mem(as, m)))), toggled(List.append(&2, Nat, bs, as), bs, as, acc, m)) : {_ == K.mem(acc, m) || Bool.not(K.bool_eq(K.mem(bs, m), K.mem(as, m))) : Bool}
      %Equal.sym(Bool, K.mem(List.append(&2, Nat, bs, as), m), K.mem(bs, m) || K.mem(as, m), A.mem_append(bs, as, m)) : {K.mem(acc, m) || (_ && Bool.not(K.bool_eq(K.mem(bs, m), K.mem(as, m)))) == K.mem(acc, m) || Bool.not(K.bool_eq(K.mem(bs, m), K.mem(as, m))) : Bool}
      covers(K.mem(bs, m), K.mem(as, m), K.mem(acc, m))

def touched(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +acc: List<&2, Nat>, +m: Nat) -> {K.mem(K.touched_members(es, o, f, acc), m) == K.mem(acc, m) || any(es, o, f, m) : Bool}:
  match es:
    case Nil{}: Equal.sym(Bool, K.mem(acc, m) || False{}, K.mem(acc, m), C.or_swap(K.mem(acc, m), False{}))
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      +next = Bool.pick(List<&2, Nat>, K.origin_eq(eo, o), K.moved_members(K.change_of(cs, f), acc), acc)
      %Equal.sym(Bool, K.mem(K.touched_members(rest, o, f, next), m), K.mem(next, m) || any(rest, o, f, m), touched(rest, o, f, next, m)) : {_ == K.mem(acc, m) || ((K.origin_eq(eo, o) && Laws.toggles(cs, f, m)) || any(rest, o, f, m)) : Bool}
      +hm = L.subst(Maybe<&2, K.Change>, K.change_of(cs, f), Laws.change_at(cs, f), c => {K.mem(K.moved_members(K.change_of(cs, f), acc), m) == K.mem(acc, m) || Bool.not(K.bool_eq(Laws.in_before(c, m), Laws.in_after(c, m))) : Bool}, E.change_of(cs, f), moved(K.change_of(cs, f), acc, m))
      %Equal.sym(Bool, K.mem(next, m), K.mem(acc, m) || (K.origin_eq(eo, o) && Laws.toggles(cs, f, m)), C.pick_mem(K.origin_eq(eo, o), K.moved_members(K.change_of(cs, f), acc), acc, m, Laws.toggles(cs, f, m), hm)) : {_ || any(rest, o, f, m) == K.mem(acc, m) || ((K.origin_eq(eo, o) && Laws.toggles(cs, f, m)) || any(rest, o, f, m)) : Bool}
      Equal.sym(Bool, K.mem(acc, m) || ((K.origin_eq(eo, o) && Laws.toggles(cs, f, m)) || any(rest, o, f, m)), (K.mem(acc, m) || (K.origin_eq(eo, o) && Laws.toggles(cs, f, m))) || any(rest, o, f, m), C.or_assoc(K.mem(acc, m), K.origin_eq(eo, o) && Laws.toggles(cs, f, m), any(rest, o, f, m)))

def reverse_any(es: List<&2, K.Entry>, +acc: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat) -> {any(List.reverse.go(&2, K.Entry, es, acc), o, f, m) == any(es, o, f, m) || any(acc, o, f, m) : Bool}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{+i, +eo, +t, +k, +cs}, +rest}:
      +x = K.origin_eq(eo, o) && Laws.toggles(cs, f, m)
      +a = any(rest, o, f, m)
      +b = any(acc, o, f, m)
      %Equal.sym(Bool, any(List.reverse.go(&2, K.Entry, rest, K.Entry{i, eo, t, k, cs} <> acc), o, f, m), a || (x || b), reverse_any(rest, K.Entry{i, eo, t, k, cs} <> acc, o, f, m)) : {_ == (x || a) || b : Bool}
      Equal.trans(Bool, a || (x || b), (a || x) || b, (x || a) || b, C.or_assoc(a, x, b), Equal.cong(Bool, Bool, z => z || b, a || x, x || a, C.or_swap(a, x)))

def reversed(+es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat) -> {K.mem(K.touched_members(List.reverse(&2, K.Entry, es), o, f, Nil{}), m) == any(es, o, f, m) : Bool}:
  Equal.trans(Bool, K.mem(K.touched_members(List.reverse(&2, K.Entry, es), o, f, Nil{}), m), any(List.reverse(&2, K.Entry, es), o, f, m), any(es, o, f, m), touched(List.reverse(&2, K.Entry, es), o, f, Nil{}, m), Equal.trans(Bool, any(List.reverse(&2, K.Entry, es), o, f, m), any(es, o, f, m) || False{}, any(es, o, f, m), reverse_any(es, Nil{}, o, f, m), C.or_swap(any(es, o, f, m), False{})))

def owned_step(toggled: Bool, +eo: K.Origin, +older: Maybe<&2, K.Origin>, +o: K.Origin, +tail: Bool, ih: {Laws.changer_match(older, o) == True{} : Bool} -> {tail == True{} : Bool}, +h: {Laws.changer_match(D.owner(toggled, eo, older), o) == True{} : Bool}) -> {(K.origin_eq(eo, o) && toggled) || tail == True{} : Bool}:
  match toggled:
    case True{}: L.or_true_l(K.origin_eq(eo, o) && True{}, tail, L.and_i(K.origin_eq(eo, o), True{}, h, {==}))
    case False{}: L.or_true_r(K.origin_eq(eo, o) && False{}, tail, ih(h))

def owned(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +h: {Laws.toggler_is(es, f, m, o) == True{} : Bool}) -> {any(es, o, f, m) == True{} : Bool}:
  match es:
    case Nil{}: L.absurd_ft({False{} == True{} : Bool}, h)
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}: owned_step(Laws.toggles(cs, f, m), eo, Laws.newest_toggler(rest, f, m), o, any(rest, o, f, m), ht => owned(rest, o, f, m, ht), h)

def toggled_some(c: Maybe<&2, K.Change>, +m: Nat, +h: {Bool.not(K.bool_eq(Laws.in_before(c, m), Laws.in_after(c, m))) == True{} : Bool}) -> {Maybe.is_some(&2, K.Change, c) == True{} : Bool}:
  match c:
    case None{}: L.absurd_ft({False{} == True{} : Bool}, h)
    case Some{x}: {==}

def any_field(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +m: Nat, +h: {any(es, o, f, m) == True{} : Bool}) -> {C.any(es, o, f) && K.has_origin(es, o) == True{} : Bool}:
  match es:
    case Nil{}: L.absurd_ft({False{} == True{} : Bool}, h)
    case Con{K.Entry{+i, +eo, +t, +k, +cs}, +rest}:
      L.or_cases({C.any(K.Entry{i, eo, t, k, cs} <> rest, o, f) && K.has_origin(K.Entry{i, eo, t, k, cs} <> rest, o) == True{} : Bool}, K.origin_eq(eo, o) && Laws.toggles(cs, f, m), any(rest, o, f, m), h,
        +head =>
          +ho = L.and_l(K.origin_eq(eo, o), Laws.toggles(cs, f, m), head)
          +hn = Equal.trans(Bool, K.mem(Laws.change_names(cs), f), Maybe.is_some(&2, K.Change, Laws.change_at(cs, f)), True{}, Equal.sym(Bool, Maybe.is_some(&2, K.Change, Laws.change_at(cs, f)), K.mem(Laws.change_names(cs), f), C.change_named(cs, f)), toggled_some(Laws.change_at(cs, f), m, L.and_r(K.origin_eq(eo, o), Laws.toggles(cs, f, m), head)))
          L.and_i(C.any(K.Entry{i, eo, t, k, cs} <> rest, o, f), K.has_origin(K.Entry{i, eo, t, k, cs} <> rest, o), L.or_true_l(K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f), C.any(rest, o, f), L.and_i(K.origin_eq(eo, o), K.mem(Laws.change_names(cs), f), ho, hn)), L.or_true_l(K.origin_eq(eo, o), K.has_origin(rest, o), ho)),
        +tail =>
          +ht = any_field(rest, o, f, m, tail)
          L.and_i(C.any(K.Entry{i, eo, t, k, cs} <> rest, o, f), K.has_origin(K.Entry{i, eo, t, k, cs} <> rest, o), L.or_true_r(K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f), C.any(rest, o, f), L.and_l(C.any(rest, o, f), K.has_origin(rest, o), ht)), L.or_true_r(K.origin_eq(eo, o), K.has_origin(rest, o), L.and_r(C.any(rest, o, f), K.has_origin(rest, o), ht))))
