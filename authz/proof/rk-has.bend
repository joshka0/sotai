import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./facts-lib.bend as FL
import ./has.bend as H

def z_eq(+v: Nat, e: {0n == v : Nat}) -> {Nat.is_eq(v, 0n) == True{} : Bool}:
  %e : {Nat.is_eq(_, 0n) == True{} : Bool}
  {==}

def hv_hit(+q: T.Relation, +o: Nat, +s: Nat, +w: Nat, -t: List<&2, T.Fact>, +u: Nat, +r: Nat, +v: Nat, em: {F.fact_eq(T.Fact{q, o, s, w}, T.Fact{T.GrantUser{}, r, u, w}) == True{} : Bool}, ev: {w == v : Nat}) -> {F.has(T.Fact{q, o, s, w} <> t, T.Fact{T.GrantUser{}, r, u, v}) == True{} : Bool}:
  %ev : {F.fact_eq(T.Fact{q, o, s, w}, T.Fact{T.GrantUser{}, r, u, _}) || F.has(t, T.Fact{T.GrantUser{}, r, u, _}) == True{} : Bool}
  L.or_true_l(F.fact_eq(T.Fact{q, o, s, w}, T.Fact{T.GrantUser{}, r, u, w}), F.has(t, T.Fact{T.GrantUser{}, r, u, w}), em)

def hv_pick(m: Bool, +q: T.Relation, +o: Nat, +s: Nat, +w: Nat, +t: List<&2, T.Fact>, +u: Nat, +r: Nat, +v: Nat, em: {F.fact_eq(T.Fact{q, o, s, w}, T.Fact{T.GrantUser{}, r, u, w}) == m : Bool}, e: {Bool.pick(Nat, m || False{}, w, F.grant_value(t, T.User{u}, r)) == v : Nat}, ih: {F.grant_value(t, T.User{u}, r) == v : Nat} -> {F.has(t, T.Fact{T.GrantUser{}, r, u, v}) == True{} : Bool}) -> {F.has(T.Fact{q, o, s, w} <> t, T.Fact{T.GrantUser{}, r, u, v}) == True{} : Bool}:
  match m:
    case True{}:
      hv_hit(q, o, s, w, t, u, r, v, em, e)
    case False{}:
      L.or_true_r2(F.fact_eq(T.Fact{q, o, s, w}, T.Fact{T.GrantUser{}, r, u, v}), F.has(t, T.Fact{T.GrantUser{}, r, u, v}), ih(e))

# A nonzero grant value comes from a matching grant fact.
def gv_has(xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +v: Nat, e: {F.grant_value(xs, T.User{u}, r) == v : Nat}, +nz: {Nat.is_eq(v, 0n) == False{} : Bool}) -> {F.has(xs, T.Fact{T.GrantUser{}, r, u, v}) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.clash({F.has(Nil{}, T.Fact{T.GrantUser{}, r, u, v}) == True{} : Bool}, Nat.is_eq(v, 0n), z_eq(v, e), nz)
    case T.Fact{+q, +o, +s, +w} <> +t:
      hv_pick(F.fact_eq(T.Fact{q, o, s, w}, T.Fact{T.GrantUser{}, r, u, w}), q, o, s, w, t, u, r, v, {==}, e, x => gv_has(t, u, r, v, x, nz))

def ne4(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, eb: {Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n) == True{} : Bool}) -> {Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 0n) == False{} : Bool}:
  %Equal.sym(Nat, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n, N.eq_of_is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n, eb)) : {Nat.is_eq(_, 0n) == False{} : Bool}
  {==}

def has_y1(b: Bool, +xs: List<&2, T.Fact>, +u: Nat, +r: Nat, eb: {Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n) == b : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, b, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), T.Fact{T.GrantUser{}, r, u, 4n}) == True{} : Bool}:
  match b:
    case True{}:
      +eb2 = eb
      %N.eq_of_is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n, eb2) : {F.has(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.GrantUser{}, r, u, _}) == True{} : Bool}
      gv_has(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), u, r, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), {==}, ne4(xs, u, r, eb2))
    case False{}:
      L.or_true_r2(F.fact_eq(T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)}, T.Fact{T.GrantUser{}, r, u, 4n}), F.has(F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r), T.Fact{T.GrantUser{}, r, u, 4n}), H.df_keep(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r, T.Fact{T.GrantUser{}, r, u, 4n}, H.put_self(F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}), T.Fact{T.GrantUser{}, r, u, 4n}), {==}))
