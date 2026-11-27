import Base
import ../Kernel.bend as K
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T

# has(h <> t, x) == False splits into two facts.
def not_has_head(+h: Nat, +t: List<&2, Nat>, +x: Nat, +e: {K.has(h <> t, x) == False{} : Bool}) -> {Nat.is_eq(h, x) == False{} : Bool}:
  N.eq_dec({Nat.is_eq(h, x) == False{} : Bool}, h, x,
    +yes => L.clash({Nat.is_eq(h, x) == False{} : Bool}, K.has(h <> t, x), S.has_here(h, t, x, yes), e),
    +no => no)

def not_has_tail(+h: Nat, +t: List<&2, Nat>, +x: Nat, +e: {K.has(h <> t, x) == False{} : Bool}) -> {K.has(t, x) == False{} : Bool}:
  Equal.trans(Bool, K.has(t, x), K.has(h <> t, x), False{}, Equal.sym(Bool, K.has(h <> t, x), K.has(t, x), S.has_skip(h, t, x, not_has_head(h, t, x, e))), e)

def subset_del(+t: List<&2, Nat>, +ys: List<&2, Nat>, +x: Nat, +s: {K.subset(t, ys) == True{} : Bool}, +n: {K.has(t, x) == False{} : Bool}) -> {K.subset(t, T.del(ys, x)) == True{} : Bool}:
  match t:
    case Nil{}:
      {==}
    case +h <> +r:
      T.sub_cons(h, r, T.del(ys, x), T.has_del(ys, x, h, L.and_l(K.has(ys, h), K.subset(r, ys), s), not_has_head(h, r, x, n)), subset_del(r, ys, x, L.and_r(K.has(ys, h), K.subset(r, ys), s), not_has_tail(h, r, x, n)))

def unique_head(+h: Nat, +t: List<&2, Nat>, +u: {K.unique(h <> t) == True{} : Bool}) -> {K.has(t, h) == False{} : Bool}:
  L.not_true(K.has(t, h), L.and_l(Bool.not(K.has(t, h)), K.unique(t), u))

def unique_tail(+h: Nat, +t: List<&2, Nat>, +u: {K.unique(h <> t) == True{} : Bool}) -> {K.unique(t) == True{} : Bool}:
  L.and_r(Bool.not(K.has(t, h)), K.unique(t), u)

def unique_cons(+h: Nat, +t: List<&2, Nat>, +n: {K.has(t, h) == False{} : Bool}, +u: {K.unique(t) == True{} : Bool}) -> {K.unique(h <> t) == True{} : Bool}:
  L.and_i(Bool.not(K.has(t, h)), K.unique(t), L.not_false(K.has(t, h), n), u)

def le_of_eq(+a: Nat, +b: Nat, +e: {a == b : Nat}) -> {Nat.is_le(a, b) == True{} : Bool}:
  %e : {Nat.is_le(a, _) == True{} : Bool}
  N.le_refl(a)

# A unique list inside another list is no longer.
def card_le(+xs: List<&2, Nat>, +ys: List<&2, Nat>, +u: {K.unique(xs) == True{} : Bool}, +s: {K.subset(xs, ys) == True{} : Bool}) -> {Nat.is_le(List.length(&2, Nat, xs), List.length(&2, Nat, ys)) == True{} : Bool}:
  match xs:
    case Nil{}:
      N.le_zero(List.length(&2, Nat, ys))
    case +h <> +t:
      L.subst(Nat, 1n+List.length(&2, Nat, T.del(ys, h)), List.length(&2, Nat, ys), w => {Nat.is_le(1n+List.length(&2, Nat, t), w) == True{} : Bool}, Equal.sym(Nat, List.length(&2, Nat, ys), 1n+List.length(&2, Nat, T.del(ys, h)), T.len_del(ys, h, L.and_l(K.has(ys, h), K.subset(t, ys), s))), card_le(t, T.del(ys, h), unique_tail(h, t, u), subset_del(t, ys, h, L.and_r(K.has(ys, h), K.subset(t, ys), s), unique_head(h, t, u))))
