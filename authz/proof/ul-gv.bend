import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./nat.bend as N
import ./facts-lib.bend as FL

def fe_code(+q: T.Relation, +o: Nat, +s: Nat, +v: Nat, +r: Nat, +u: Nat, +x: Nat, e: {F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.GrantUser{}, r, u, v}) == True{} : Bool}) -> {F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.Restricted{}, x, 0n, 0n}) == False{} : Bool}:
  %Equal.sym(Nat, F.relation_code(q), 14n, N.eq_of_is_eq(F.relation_code(q), 14n, L.and_l(Nat.is_eq(F.relation_code(q), 14n), Nat.is_eq(o, r), L.and_l(Nat.is_eq(F.relation_code(q), 14n) && Nat.is_eq(o, r), Nat.is_eq(s, u), L.and_l(Nat.is_eq(F.relation_code(q), 14n) && Nat.is_eq(o, r) && Nat.is_eq(s, u), Nat.is_eq(v, v), e))))) : {Nat.is_eq(_, 16n) && Nat.is_eq(o, x) && Nat.is_eq(s, 0n) && Nat.is_eq(v, 0n) == False{} : Bool}
  {==}

def k1(K: Bool, +q: T.Relation, +o: Nat, +s: Nat, +v: Nat, -t: List<&2, T.Fact>, -D: List<&2, T.Fact>, +r: Nat, +u: Nat, em: {F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.GrantUser{}, r, u, v}) == False{} : Bool}, ih: {F.grant_value(D, T.User{u}, r) == F.grant_value(t, T.User{u}, r) : Nat}) -> {F.grant_value(List.filter.put(T.Fact, T.Fact{q, o, s, v}, D, K), T.User{u}, r) == F.grant_value(t, T.User{u}, r) : Nat}:
  match K:
    case True{}:
      %Equal.sym(Bool, F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.GrantUser{}, r, u, v}), False{}, em) : {Bool.pick(Nat, _ || False{}, v, F.grant_value(D, T.User{u}, r)) == F.grant_value(t, T.User{u}, r) : Nat}
      ih
    case False{}:
      ih

def g1(m: Bool, +q: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +r: Nat, +u: Nat, +x: Nat, em: {F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.GrantUser{}, r, u, v}) == m : Bool}, ih: {F.grant_value(F.remove(t, T.Fact{T.Restricted{}, x, 0n, 0n}), T.User{u}, r) == F.grant_value(t, T.User{u}, r) : Nat}) -> {F.grant_value(F.remove(T.Fact{q, o, s, v} <> t, T.Fact{T.Restricted{}, x, 0n, 0n}), T.User{u}, r) == F.grant_value(T.Fact{q, o, s, v} <> t, T.User{u}, r) : Nat}:
  match m:
    case True{}:
      +em2 = em
      %Equal.sym(Bool, F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.Restricted{}, x, 0n, 0n}), False{}, fe_code(q, o, s, v, r, u, x, em2)) : {F.grant_value(List.filter.put(T.Fact, T.Fact{q, o, s, v}, F.remove(t, T.Fact{T.Restricted{}, x, 0n, 0n}), Bool.not(_)), T.User{u}, r) == F.grant_value(T.Fact{q, o, s, v} <> t, T.User{u}, r) : Nat}
      %Equal.sym(Bool, F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.GrantUser{}, r, u, v}), True{}, em2) : {Bool.pick(Nat, _ || False{}, v, F.grant_value(F.remove(t, T.Fact{T.Restricted{}, x, 0n, 0n}), T.User{u}, r)) == Bool.pick(Nat, _ || False{}, v, F.grant_value(t, T.User{u}, r)) : Nat}
      {==}
    case False{}:
      +em2 = em
      %Equal.sym(Bool, F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.GrantUser{}, r, u, v}), False{}, em2) : {F.grant_value(List.filter.put(T.Fact, T.Fact{q, o, s, v}, F.remove(t, T.Fact{T.Restricted{}, x, 0n, 0n}), Bool.not(F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.Restricted{}, x, 0n, 0n}))), T.User{u}, r) == Bool.pick(Nat, _ || False{}, v, F.grant_value(t, T.User{u}, r)) : Nat}
      k1(Bool.not(F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.Restricted{}, x, 0n, 0n})), q, o, s, v, t, F.remove(t, T.Fact{T.Restricted{}, x, 0n, 0n}), r, u, em2, ih)

# Removing a restriction fact keeps every user grant value.
def gv_rmR(xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +x: Nat) -> {F.grant_value(F.remove(xs, T.Fact{T.Restricted{}, x, 0n, 0n}), T.User{u}, r) == F.grant_value(xs, T.User{u}, r) : Nat}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      g1(F.fact_eq(T.Fact{q, o, s, v}, T.Fact{T.GrantUser{}, r, u, v}), q, o, s, v, t, r, u, x, {==}, gv_rmR(t, u, r, x))

def gv_putR(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +x: Nat) -> {F.grant_value(F.put(xs, T.Fact{T.Restricted{}, x, 0n, 0n}), T.User{u}, r) == F.grant_value(xs, T.User{u}, r) : Nat}:
  gv_rmR(xs, u, r, x)

def gv_head(-t: List<&2, T.Fact>, +u: Nat, +r: Nat, +v: Nat) -> {F.grant_value(T.Fact{T.GrantUser{}, r, u, v} <> t, T.User{u}, r) == v : Nat}:
  %Equal.sym(Bool, F.fact_eq(T.Fact{T.GrantUser{}, r, u, v}, T.Fact{T.GrantUser{}, r, u, v}), True{}, FL.fact_eq_refl(T.Fact{T.GrantUser{}, r, u, v})) : {Bool.pick(Nat, _ || False{}, v, F.grant_value(t, T.User{u}, r)) == v : Nat}
  {==}
