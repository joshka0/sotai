import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./fields.bend as F
import ./equality.bend as E
import ./ui.bend as Ui

def or_assoc(a: Bool, b: Bool, c: Bool) -> {a || (b || c) == (a || b) || c : Bool}:
  match a:
    case True{}: {==}
    case False{}: {==}

def or_swap(a: Bool, b: Bool) -> {a || b == b || a : Bool}:
  match a b:
    case True{} True{}: {==}
    case True{} False{}: {==}
    case False{} True{}: {==}
    case False{} False{}: {==}

def or_right(a: Bool) -> {a || False{} == a : Bool}:
  match a:
    case True{}: {==}
    case False{}: {==}

def mem_append(xs: List<&2, Nat>, +ys: List<&2, Nat>, +f: Nat) -> {K.mem(List.append(&2, Nat, xs, ys), f) == K.mem(xs, f) || K.mem(ys, f) : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{+g, +rest}:
      %Equal.sym(Bool, K.mem(List.append(&2, Nat, rest, ys), f), K.mem(rest, f) || K.mem(ys, f), mem_append(rest, ys, f)) : {Nat.is_eq(g, f) || _ == (Nat.is_eq(g, f) || K.mem(rest, f)) || K.mem(ys, f) : Bool}
      or_assoc(Nat.is_eq(g, f), K.mem(rest, f), K.mem(ys, f))

def mem_snoc(+acc: List<&2, Nat>, +g: Nat, +f: Nat) -> {K.mem(K.snoc_new(acc, g), f) == K.mem(acc, f) || Nat.is_eq(g, f) : Bool}:
  L.bool_cases({K.mem(K.snoc_new(acc, g), f) == K.mem(acc, f) || Nat.is_eq(g, f) : Bool}, Nat.is_eq(g, f),
    +yes =>
      +same = N.eq_of_is_eq(g, f, yes)
      +h = L.subst(Nat, g, f, x => {K.mem(K.snoc_new(acc, g), x) == True{} : Bool}, same, F.snoc_has(acc, g))
      Equal.trans(Bool, K.mem(K.snoc_new(acc, g), f), True{}, K.mem(acc, f) || Nat.is_eq(g, f), h, Equal.sym(Bool, K.mem(acc, f) || Nat.is_eq(g, f), True{}, L.or_true_r(K.mem(acc, f), Nat.is_eq(g, f), yes))),
    +no =>
      L.bool_cases({K.mem(K.snoc_new(acc, g), f) == K.mem(acc, f) || Nat.is_eq(g, f) : Bool}, K.mem(acc, f),
        +present => Equal.trans(Bool, K.mem(K.snoc_new(acc, g), f), True{}, K.mem(acc, f) || Nat.is_eq(g, f), F.snoc_keeps(acc, g, f, present), Equal.sym(Bool, K.mem(acc, f) || Nat.is_eq(g, f), True{}, L.or_true_l(K.mem(acc, f), Nat.is_eq(g, f), present))),
        +absent =>
          %Equal.sym(Bool, K.mem(acc, f), False{}, absent) : {K.mem(K.snoc_new(acc, g), f) == _ || Nat.is_eq(g, f) : Bool}
          %Equal.sym(Bool, Nat.is_eq(g, f), False{}, no) : {K.mem(K.snoc_new(acc, g), f) == False{} || _ : Bool}
          Ui.snoc_absent(acc, g, f, absent, no)))

def or_reorder(a: Bool, b: Bool, c: Bool) -> {(a || b) || c == (a || c) || b : Bool}:
  match a b c:
    case True{} _ _: {==}
    case False{} True{} True{}: {==}
    case False{} True{} False{}: {==}
    case False{} False{} True{}: {==}
    case False{} False{} False{}: {==}

def changes(cs: List<&2, K.Change>, +acc: List<&2, Nat>, +f: Nat) -> {K.mem(K.change_fields(cs, acc), f) == K.mem(acc, f) || K.mem(Laws.change_names(cs), f) : Bool}:
  match cs:
    case Nil{}:
      Equal.sym(Bool, K.mem(acc, f) || False{}, K.mem(acc, f), or_swap(K.mem(acc, f), False{}))
    case Con{K.Change{+g, b, a}, +rest}:
      %Equal.sym(Bool, K.mem(K.change_fields(rest, K.snoc_new(acc, g)), f), K.mem(K.snoc_new(acc, g), f) || K.mem(Laws.change_names(rest), f), changes(rest, K.snoc_new(acc, g), f)) : {_ == K.mem(acc, f) || (Nat.is_eq(g, f) || K.mem(Laws.change_names(rest), f)) : Bool}
      %Equal.sym(Bool, K.mem(K.snoc_new(acc, g), f), K.mem(acc, f) || Nat.is_eq(g, f), mem_snoc(acc, g, f)) : {_ || K.mem(Laws.change_names(rest), f) == K.mem(acc, f) || (Nat.is_eq(g, f) || K.mem(Laws.change_names(rest), f)) : Bool}
      Equal.sym(Bool, K.mem(acc, f) || (Nat.is_eq(g, f) || K.mem(Laws.change_names(rest), f)), (K.mem(acc, f) || Nat.is_eq(g, f)) || K.mem(Laws.change_names(rest), f), or_assoc(K.mem(acc, f), Nat.is_eq(g, f), K.mem(Laws.change_names(rest), f)))

def any(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat) -> Bool:
  match es:
    case Nil{}: False{}
    case Con{K.Entry{i, eo, t, k, cs}, rest}: (K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f)) || any(rest, o, f)

def pick_mem(c: Bool, +a: List<&2, Nat>, +b: List<&2, Nat>, +f: Nat, +x: Bool, +h: {K.mem(a, f) == K.mem(b, f) || x : Bool}) -> {K.mem(Bool.pick(List<&2, Nat>, c, a, b), f) == K.mem(b, f) || (c && x) : Bool}:
  match c:
    case True{}: h
    case False{}: Equal.sym(Bool, K.mem(b, f) || False{}, K.mem(b, f), or_swap(K.mem(b, f), False{}))

def candidates(es: List<&2, K.Entry>, +o: K.Origin, +acc: List<&2, Nat>, +f: Nat) -> {K.mem(K.origin_fields(es, o, acc), f) == K.mem(acc, f) || any(es, o, f) : Bool}:
  match es:
    case Nil{}: Equal.sym(Bool, K.mem(acc, f) || False{}, K.mem(acc, f), or_swap(K.mem(acc, f), False{}))
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      +next = Bool.pick(List<&2, Nat>, K.origin_eq(eo, o), K.change_fields(cs, acc), acc)
      %Equal.sym(Bool, K.mem(K.origin_fields(rest, o, next), f), K.mem(next, f) || any(rest, o, f), candidates(rest, o, next, f)) : {_ == K.mem(acc, f) || ((K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f)) || any(rest, o, f)) : Bool}
      %Equal.sym(Bool, K.mem(next, f), K.mem(acc, f) || (K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f)), pick_mem(K.origin_eq(eo, o), K.change_fields(cs, acc), acc, f, K.mem(Laws.change_names(cs), f), changes(cs, acc, f))) : {_ || any(rest, o, f) == K.mem(acc, f) || ((K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f)) || any(rest, o, f)) : Bool}
      Equal.sym(Bool, K.mem(acc, f) || ((K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f)) || any(rest, o, f)), (K.mem(acc, f) || (K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f))) || any(rest, o, f), or_assoc(K.mem(acc, f), K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f), any(rest, o, f)))

def reverse_any(es: List<&2, K.Entry>, +acc: List<&2, K.Entry>, +o: K.Origin, +f: Nat) -> {any(List.reverse.go(&2, K.Entry, es, acc), o, f) == any(es, o, f) || any(acc, o, f) : Bool}:
  match es:
    case Nil{}: {==}
    case Con{K.Entry{+i, +eo, +t, +k, +cs}, +rest}:
      %Equal.sym(Bool, any(List.reverse.go(&2, K.Entry, rest, K.Entry{i, eo, t, k, cs} <> acc), o, f), any(rest, o, f) || any(K.Entry{i, eo, t, k, cs} <> acc, o, f), reverse_any(rest, K.Entry{i, eo, t, k, cs} <> acc, o, f)) : {_ == any(K.Entry{i, eo, t, k, cs} <> rest, o, f) || any(acc, o, f) : Bool}
      Equal.trans(Bool, any(rest, o, f) || ((K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f)) || any(acc, o, f)), (any(rest, o, f) || (K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f))) || any(acc, o, f), ((K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f)) || any(rest, o, f)) || any(acc, o, f), or_assoc(any(rest, o, f), K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f), any(acc, o, f)), Equal.cong(Bool, Bool, x => x || any(acc, o, f), any(rest, o, f) || (K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f)), (K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f)) || any(rest, o, f), or_swap(any(rest, o, f), K.origin_eq(eo, o) && K.mem(Laws.change_names(cs), f))))

def reversed_candidates(+es: List<&2, K.Entry>, +o: K.Origin, +f: Nat) -> {K.mem(K.origin_fields(List.reverse(&2, K.Entry, es), o, Nil{}), f) == any(es, o, f) : Bool}:
  Equal.trans(Bool, K.mem(K.origin_fields(List.reverse(&2, K.Entry, es), o, Nil{}), f), any(List.reverse(&2, K.Entry, es), o, f), any(es, o, f), candidates(List.reverse(&2, K.Entry, es), o, Nil{}, f), Equal.trans(Bool, any(List.reverse(&2, K.Entry, es), o, f), any(es, o, f) || False{}, any(es, o, f), reverse_any(es, Nil{}, o, f), or_swap(any(es, o, f), False{})))

def change_named(cs: List<&2, K.Change>, +f: Nat) -> {Maybe.is_some(&2, K.Change, Laws.change_at(cs, f)) == K.mem(Laws.change_names(cs), f) : Bool}:
  match cs:
    case Nil{}: {==}
    case Con{K.Change{+g, +b, +a}, +rest}:
      L.bool_cases({Maybe.is_some(&2, K.Change, Laws.change_at(K.Change{g, b, a} <> rest, f)) == K.mem(g <> Laws.change_names(rest), f) : Bool}, Nat.is_eq(f, g),
        +yes =>
          %Equal.sym(Maybe<&2, K.Change>, Laws.change_at(K.Change{g, b, a} <> rest, f), Some{K.Change{g, b, a}}, L.pick_t(Maybe<&2, K.Change>, Some{K.Change{g, b, a}}, Laws.change_at(rest, f), Nat.is_eq(f, g), yes)) : {Maybe.is_some(&2, K.Change, _) == Nat.is_eq(g, f) || K.mem(Laws.change_names(rest), f) : Bool}
          Equal.sym(Bool, Nat.is_eq(g, f) || K.mem(Laws.change_names(rest), f), True{}, L.or_true_l(Nat.is_eq(g, f), K.mem(Laws.change_names(rest), f), Equal.trans(Bool, Nat.is_eq(g, f), Nat.is_eq(f, g), True{}, N.is_eq_sym(g, f), yes))),
        +no =>
          %Equal.sym(Maybe<&2, K.Change>, Laws.change_at(K.Change{g, b, a} <> rest, f), Laws.change_at(rest, f), L.pick_f(Maybe<&2, K.Change>, Some{K.Change{g, b, a}}, Laws.change_at(rest, f), Nat.is_eq(f, g), no)) : {Maybe.is_some(&2, K.Change, _) == Nat.is_eq(g, f) || K.mem(Laws.change_names(rest), f) : Bool}
          %Equal.sym(Bool, Nat.is_eq(g, f), False{}, Equal.trans(Bool, Nat.is_eq(g, f), Nat.is_eq(f, g), False{}, N.is_eq_sym(g, f), no)) : {Maybe.is_some(&2, K.Change, Laws.change_at(rest, f)) == _ || K.mem(Laws.change_names(rest), f) : Bool}
          change_named(rest, f))

def owned_step(c: Maybe<&2, K.Change>, +eo: K.Origin, +older: Maybe<&2, K.Origin>, +o: K.Origin, +tailany: Bool, +tailorigin: Bool, ih: {Laws.changer_match(older, o) == True{} : Bool} -> {tailany && tailorigin == True{} : Bool}, +h: {Laws.changer_match(Bool.pick(Unit -> Maybe<&2, K.Origin>, Maybe.is_some(&2, K.Change, c), u => Some{eo}, u => older)(Unit{}), o) == True{} : Bool}) -> {((K.origin_eq(eo, o) && Maybe.is_some(&2, K.Change, c)) || tailany) && (K.origin_eq(eo, o) || tailorigin) == True{} : Bool}:
  match c:
    case None{}:
      +ht = ih(h)
      L.and_i((K.origin_eq(eo, o) && False{}) || tailany, K.origin_eq(eo, o) || tailorigin, L.or_true_r(K.origin_eq(eo, o) && False{}, tailany, L.and_l(tailany, tailorigin, ht)), L.or_true_r(K.origin_eq(eo, o), tailorigin, L.and_r(tailany, tailorigin, ht)))
    case Some{x}:
      L.and_i((K.origin_eq(eo, o) && True{}) || tailany, K.origin_eq(eo, o) || tailorigin, L.or_true_l(K.origin_eq(eo, o) && True{}, tailany, L.and_i(K.origin_eq(eo, o), True{}, h, {==})), L.or_true_l(K.origin_eq(eo, o), tailorigin, h))

def owned(es: List<&2, K.Entry>, +o: K.Origin, +f: Nat, +h: {Laws.changer_is(es, f, o) == True{} : Bool}) -> {any(es, o, f) && K.has_origin(es, o) == True{} : Bool}:
  match es:
    case Nil{}: L.absurd_ft({False{} == True{} : Bool}, h)
    case Con{K.Entry{i, +eo, t, k, +cs}, +rest}:
      %change_named(cs, f) : {((K.origin_eq(eo, o) && _) || any(rest, o, f)) && (K.origin_eq(eo, o) || K.has_origin(rest, o)) == True{} : Bool}
      owned_step(Laws.change_at(cs, f), eo, Laws.newest_changer(rest, f), o, any(rest, o, f), K.has_origin(rest, o), x => owned(rest, o, f, x), h)
