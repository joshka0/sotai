import Base
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox

# One step of a filter over a list of ids keeps uniqueness.
def g_un(+id: Nat, +rest: List<&2, Nat>, +Y: List<&2, Nat>, K: Bool, ih: {S.unique_ids(Y) == True{} : Bool}, f: {V.listed(rest, id) == False{} : Bool} -> {V.listed(Y, id) == False{} : Bool}, u: {S.unique_ids(id <> rest) == True{} : Bool}) -> {S.unique_ids(List.filter.put(Nat, id, Y, K)) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(Bool.not(V.listed(Y, id)), S.unique_ids(Y), L.not_false(V.listed(Y, id), f(L.not_true(V.listed(rest, id), L.and_l(Bool.not(V.listed(rest, id)), S.unique_ids(rest), u)))), ih)
    case False{}:
      ih

def g_nl(+id: Nat, +rest: List<&2, Nat>, +Y: List<&2, Nat>, K: Bool, +x: Nat, ih: {V.listed(Y, x) == False{} : Bool}, e: {V.listed(id <> rest, x) == False{} : Bool}) -> {V.listed(List.filter.put(Nat, id, Y, K), x) == False{} : Bool}:
  match K:
    case True{}:
      Ox.or_false(Nat.is_eq(id, x), V.listed(Y, x), L.or_false_l(Nat.is_eq(id, x), V.listed(rest, x), e), ih)
    case False{}:
      ih

def eq_hit(+x: Nat, +rest: List<&2, Nat>, +Y: List<&2, Nat>, K: Bool, kx: Bool, ek: {K == kx : Bool}, ih: {V.listed(Y, x) == V.listed(rest, x) && kx : Bool}) -> {V.listed(List.filter.put(Nat, x, Y, K), x) == (True{} || V.listed(rest, x)) && kx : Bool}:
  match K kx:
    case True{} True{}:
      %Equal.sym(Bool, Nat.is_eq(x, x), True{}, N.is_eq_refl(x)) : {_ || V.listed(Y, x) == True{} : Bool}
      {==}
    case True{} False{}:
      L.absurd({V.listed(x <> Y, x) == False{} : Bool}, ek)
    case False{} True{}:
      L.absurd_ft({V.listed(Y, x) == True{} : Bool}, ek)
    case False{} False{}:
      %Equal.sym(Bool, V.listed(Y, x), V.listed(rest, x) && False{}, ih) : {_ == False{} : Bool}
      L.and_false_r(V.listed(rest, x), False{}, {==})

def eq_miss(+id: Nat, +x: Nat, +rest: List<&2, Nat>, +Y: List<&2, Nat>, K: Bool, -kx: Bool, eb: {Nat.is_eq(id, x) == False{} : Bool}, ih: {V.listed(Y, x) == V.listed(rest, x) && kx : Bool}) -> {V.listed(List.filter.put(Nat, id, Y, K), x) == (False{} || V.listed(rest, x)) && kx : Bool}:
  match K:
    case True{}:
      %Equal.sym(Bool, Nat.is_eq(id, x), False{}, eb) : {_ || V.listed(Y, x) == V.listed(rest, x) && kx : Bool}
      ih
    case False{}:
      ih

# One step of a filter: an id is listed afterwards when it was listed and passes.
def g_eq(+id: Nat, +x: Nat, +rest: List<&2, Nat>, +Y: List<&2, Nat>, K: Bool, kx: Bool, b: Bool, eb: {Nat.is_eq(id, x) == b : Bool}, link: {id == x : Nat} -> {K == kx : Bool}, ih: {V.listed(Y, x) == V.listed(rest, x) && kx : Bool}) -> {V.listed(List.filter.put(Nat, id, Y, K), x) == (Nat.is_eq(id, x) || V.listed(rest, x)) && kx : Bool}:
  match b:
    case True{}:
      +eb2 = eb
      +e = N.eq_of_is_eq(id, x, eb2)
      %Equal.sym(Bool, Nat.is_eq(id, x), True{}, eb2) : {V.listed(List.filter.put(Nat, id, Y, K), x) == (_ || V.listed(rest, x)) && kx : Bool}
      %Equal.sym(Nat, id, x, e) : {V.listed(List.filter.put(Nat, _, Y, K), x) == (True{} || V.listed(rest, x)) && kx : Bool}
      eq_hit(x, rest, Y, K, kx, link(e), ih)
    case False{}:
      +eb2 = eb
      %Equal.sym(Bool, Nat.is_eq(id, x), False{}, eb2) : {V.listed(List.filter.put(Nat, id, Y, K), x) == (_ || V.listed(rest, x)) && kx : Bool}
      eq_miss(id, x, rest, Y, K, kx, eb2, ih)

def bs_refl(a: Bool) -> {S.bool_same(a, a) == True{} : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      {==}

def or_r_of(a: Bool, -b: Bool, ea: {a == False{} : Bool}, e: {a || b == True{} : Bool}) -> {b == True{} : Bool}:
  match a:
    case True{}:
      L.absurd({b == True{} : Bool}, ea)
    case False{}:
      e
