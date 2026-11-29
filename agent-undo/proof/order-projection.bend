import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./set-shape.bend as C
import ./order-bounds.bend as B


def self(+xs: List<&2, K.Item>, +s: Nat, +i: Nat) -> {Laws.items_of(K.Item{s, i} <> xs, s) == i <> Laws.items_of(xs, s) : List<&2, Nat>}:
  %Equal.sym(Bool, Nat.is_eq(s, s), True{}, N.is_eq_refl(s)) : {Bool.pick(List<&2, Nat>, _, i <> Laws.items_of(xs, s), Laws.items_of(xs, s)) == i <> Laws.items_of(xs, s) : List<&2, Nat>}
  {==}

def other(+xs: List<&2, K.Item>, +s: Nat, +i: Nat, +k: Nat, +h: {Nat.is_eq(s, k) == False{} : Bool}) -> {Laws.items_of(K.Item{s, i} <> xs, k) == Laws.items_of(xs, k) : List<&2, Nat>}:
  %Equal.sym(Bool, Nat.is_eq(s, k), False{}, h) : {Bool.pick(List<&2, Nat>, _, i <> Laws.items_of(xs, k), Laws.items_of(xs, k)) == Laws.items_of(xs, k) : List<&2, Nat>}
  {==}

def take_zero(xs: List<&2, Nat>) -> {List.take(&2, Nat, xs, 0n) == Nil{} : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{x, rest}: {==}

def bound_self(xs: List<&2, K.Item>, +s: Nat, n: Nat) -> {Laws.items_of(K.bound_go(xs, s, n), s) == List.take(&2, Nat, Laws.items_of(xs, s), n) : List<&2, Nat>}:
  match xs n:
    case Nil{} 0n: {==}
    case Nil{} 1n+p: {==}
    case Con{K.Item{+t, +i}, +rest} 0n:
      L.bool_cases({Laws.items_of(K.bound_go(K.Item{t, i} <> rest, s, 0n), s) == List.take(&2, Nat, Laws.items_of(K.Item{t, i} <> rest, s), 0n) : List<&2, Nat>}, Nat.is_eq(t, s),
        +yes =>
          %Equal.sym(List<&2, K.Item>, K.bound_go(K.Item{t, i} <> rest, s, 0n), K.bound_go(rest, s, 0n), L.pick_t(List<&2, K.Item>, K.bound_go(rest, s, 0n), K.Item{t, i} <> K.bound_go(rest, s, 0n), Nat.is_eq(t, s), yes)) : {Laws.items_of(_, s) == List.take(&2, Nat, Laws.items_of(K.Item{t, i} <> rest, s), 0n) : List<&2, Nat>}
          %Equal.sym(Bool, Nat.is_eq(t, s), True{}, yes) : {Laws.items_of(K.bound_go(rest, s, 0n), s) == List.take(&2, Nat, Bool.pick(List<&2, Nat>, _, i <> Laws.items_of(rest, s), Laws.items_of(rest, s)), 0n) : List<&2, Nat>}
          Equal.trans(List<&2, Nat>, Laws.items_of(K.bound_go(rest, s, 0n), s), List.take(&2, Nat, Laws.items_of(rest, s), 0n), Nil{}, bound_self(rest, s, 0n), take_zero(Laws.items_of(rest, s))),
        +no =>
          %Equal.sym(List<&2, K.Item>, K.bound_go(K.Item{t, i} <> rest, s, 0n), K.Item{t, i} <> K.bound_go(rest, s, 0n), L.pick_f(List<&2, K.Item>, K.bound_go(rest, s, 0n), K.Item{t, i} <> K.bound_go(rest, s, 0n), Nat.is_eq(t, s), no)) : {Laws.items_of(_, s) == List.take(&2, Nat, Laws.items_of(K.Item{t, i} <> rest, s), 0n) : List<&2, Nat>}
          %Equal.sym(Bool, Nat.is_eq(t, s), False{}, no) : {Bool.pick(List<&2, Nat>, _, i <> Laws.items_of(K.bound_go(rest, s, 0n), s), Laws.items_of(K.bound_go(rest, s, 0n), s)) == List.take(&2, Nat, Bool.pick(List<&2, Nat>, _, i <> Laws.items_of(rest, s), Laws.items_of(rest, s)), 0n) : List<&2, Nat>}
          bound_self(rest, s, 0n))
    case Con{K.Item{+t, +i}, +rest} 1n+(+p):
      L.bool_cases({Laws.items_of(K.bound_go(K.Item{t, i} <> rest, s, 1n+p), s) == List.take(&2, Nat, Laws.items_of(K.Item{t, i} <> rest, s), 1n+p) : List<&2, Nat>}, Nat.is_eq(t, s),
        +yes =>
          %Equal.sym(List<&2, K.Item>, K.bound_go(K.Item{t, i} <> rest, s, 1n+p), K.Item{t, i} <> K.bound_go(rest, s, p), L.pick_t(List<&2, K.Item>, K.Item{t, i} <> K.bound_go(rest, s, p), K.Item{t, i} <> K.bound_go(rest, s, 1n+p), Nat.is_eq(t, s), yes)) : {Laws.items_of(_, s) == List.take(&2, Nat, Laws.items_of(K.Item{t, i} <> rest, s), 1n+p) : List<&2, Nat>}
          %Equal.sym(Bool, Nat.is_eq(t, s), True{}, yes) : {Bool.pick(List<&2, Nat>, _, i <> Laws.items_of(K.bound_go(rest, s, p), s), Laws.items_of(K.bound_go(rest, s, p), s)) == List.take(&2, Nat, Bool.pick(List<&2, Nat>, _, i <> Laws.items_of(rest, s), Laws.items_of(rest, s)), 1n+p) : List<&2, Nat>}
          Equal.cong(List<&2, Nat>, List<&2, Nat>, z => i <> z, Laws.items_of(K.bound_go(rest, s, p), s), List.take(&2, Nat, Laws.items_of(rest, s), p), bound_self(rest, s, p)),
        +no =>
          %Equal.sym(List<&2, K.Item>, K.bound_go(K.Item{t, i} <> rest, s, 1n+p), K.Item{t, i} <> K.bound_go(rest, s, 1n+p), L.pick_f(List<&2, K.Item>, K.Item{t, i} <> K.bound_go(rest, s, p), K.Item{t, i} <> K.bound_go(rest, s, 1n+p), Nat.is_eq(t, s), no)) : {Laws.items_of(_, s) == List.take(&2, Nat, Laws.items_of(K.Item{t, i} <> rest, s), 1n+p) : List<&2, Nat>}
          %Equal.sym(Bool, Nat.is_eq(t, s), False{}, no) : {Bool.pick(List<&2, Nat>, _, i <> Laws.items_of(K.bound_go(rest, s, 1n+p), s), Laws.items_of(K.bound_go(rest, s, 1n+p), s)) == List.take(&2, Nat, Bool.pick(List<&2, Nat>, _, i <> Laws.items_of(rest, s), Laws.items_of(rest, s)), 1n+p) : List<&2, Nat>}
          bound_self(rest, s, 1n+p))

def item_refl(+s: Nat, +i: Nat) -> {K.item_eq(K.Item{s, i}, K.Item{s, i}) == True{} : Bool}:
  L.and_i(Nat.is_eq(s, s), Nat.is_eq(i, i), N.is_eq_refl(s), N.is_eq_refl(i))

def has_projection(xs: List<&2, K.Item>, +s: Nat, +i: Nat) -> {Laws.has_item(xs, K.Item{s, i}) == K.mem(Laws.items_of(xs, s), i) : Bool}:
  match xs:
    case Nil{}: {==}
    case Con{K.Item{+t, +j}, +rest}:
      L.bool_cases({Laws.has_item(K.Item{t, j} <> rest, K.Item{s, i}) == K.mem(Laws.items_of(K.Item{t, j} <> rest, s), i) : Bool}, Nat.is_eq(t, s),
        +yes =>
          %Equal.sym(Bool, Nat.is_eq(t, s), True{}, yes) : {(_ && Nat.is_eq(j, i)) || Laws.has_item(rest, K.Item{s, i}) == K.mem(Bool.pick(List<&2, Nat>, _, j <> Laws.items_of(rest, s), Laws.items_of(rest, s)), i) : Bool}
          Equal.cong(Bool, Bool, z => Nat.is_eq(j, i) || z, Laws.has_item(rest, K.Item{s, i}), K.mem(Laws.items_of(rest, s), i), has_projection(rest, s, i)),
        +no =>
          %Equal.sym(Bool, Nat.is_eq(t, s), False{}, no) : {(_ && Nat.is_eq(j, i)) || Laws.has_item(rest, K.Item{s, i}) == K.mem(Bool.pick(List<&2, Nat>, _, j <> Laws.items_of(rest, s), Laws.items_of(rest, s)), i) : Bool}
          has_projection(rest, s, i))

def remove_absent(xs: List<&2, K.Item>, +e: K.Item, +h: {Laws.has_item(xs, e) == False{} : Bool}) -> {K.remove_item(xs, e) == xs : List<&2, K.Item>}:
  match xs:
    case Nil{}: {==}
    case Con{+x, +rest}:
      %Equal.sym(Bool, K.item_eq(x, e), False{}, L.or_f_l(K.item_eq(x, e), Laws.has_item(rest, e), h)) : {Bool.pick(List<&2, K.Item>, _, K.remove_item(rest, e), x <> K.remove_item(rest, e)) == x <> rest : List<&2, K.Item>}
      Equal.cong(List<&2, K.Item>, List<&2, K.Item>, z => x <> z, K.remove_item(rest, e), rest, remove_absent(rest, e, L.or_f_r(K.item_eq(x, e), Laws.has_item(rest, e), h)))

def remove_head(+s: Nat, +i: Nat, +rest: List<&2, K.Item>, +h: {K.mem(Laws.items_of(rest, s), i) == False{} : Bool}) -> {K.remove_item(K.Item{s, i} <> rest, K.Item{s, i}) == rest : List<&2, K.Item>}:
  %Equal.sym(Bool, K.item_eq(K.Item{s, i}, K.Item{s, i}), True{}, item_refl(s, i)) : {Bool.pick(List<&2, K.Item>, _, K.remove_item(rest, K.Item{s, i}), K.Item{s, i} <> K.remove_item(rest, K.Item{s, i})) == rest : List<&2, K.Item>}
  remove_absent(rest, K.Item{s, i}, Equal.trans(Bool, Laws.has_item(rest, K.Item{s, i}), K.mem(Laws.items_of(rest, s), i), False{}, has_projection(rest, s, i), h))

def find_head(+s: Nat, +i: Nat, +rest: List<&2, K.Item>) -> {K.find_item(K.Item{s, i} <> rest, s, Some{i}) == Some{K.Item{s, i}} : Maybe<&2, K.Item>}:
  L.pick_t(Maybe<&2, K.Item>, Some{K.Item{s, i}}, K.find_item(rest, s, Some{i}), Nat.is_eq(s, s) && (False{} || Nat.is_eq(i, i)), item_refl(s, i))

def find_head_any(+s: Nat, +i: Nat, +rest: List<&2, K.Item>) -> {K.find_item(K.Item{s, i} <> rest, s, None{}) == Some{K.Item{s, i}} : Maybe<&2, K.Item>}:
  L.pick_t(Maybe<&2, K.Item>, Some{K.Item{s, i}}, K.find_item(rest, s, None{}), Nat.is_eq(s, s) && True{}, L.and_i(Nat.is_eq(s, s), True{}, N.is_eq_refl(s), {==}))

def drop_self(xs: List<&2, K.Item>, +s: Nat) -> {Laws.items_of(K.drop_screen(xs, s), s) == Nil{} : List<&2, Nat>}:
  match xs:
    case Nil{}: {==}
    case Con{K.Item{+t, +i}, +rest}:
      L.bool_cases({Laws.items_of(K.drop_screen(K.Item{t, i} <> rest, s), s) == Nil{} : List<&2, Nat>}, Nat.is_eq(t, s),
        +yes =>
          %Equal.sym(List<&2, K.Item>, K.drop_screen(K.Item{t, i} <> rest, s), K.drop_screen(rest, s), L.bpick_t(List<&2, K.Item>, K.drop_screen(rest, s), K.Item{t, i} <> K.drop_screen(rest, s), Nat.is_eq(t, s), yes)) : {Laws.items_of(_, s) == Nil{} : List<&2, Nat>}
          drop_self(rest, s),
        +no =>
          %Equal.sym(List<&2, K.Item>, K.drop_screen(K.Item{t, i} <> rest, s), K.Item{t, i} <> K.drop_screen(rest, s), L.bpick_f(List<&2, K.Item>, K.drop_screen(rest, s), K.Item{t, i} <> K.drop_screen(rest, s), Nat.is_eq(t, s), no)) : {Laws.items_of(_, s) == Nil{} : List<&2, Nat>}
          %Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{t, i} <> K.drop_screen(rest, s), s), Laws.items_of(K.drop_screen(rest, s), s), other(K.drop_screen(rest, s), t, i, s, no)) : {_ == Nil{} : List<&2, Nat>}
          drop_self(rest, s))
