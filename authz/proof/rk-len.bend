import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./has.bend as H
import ./gk.bend as GK
import ./uq-lib.bend as U
import ./uq-ops.bend as UO
import ./rr-norg.bend as NG
import ./rr-norg2.bend as N2
import ./rc-inh.bend as RI
import ./len-dk2.bend as LD2

def df_absent(xs: List<&2, T.Fact>, +r: Nat, e: {NG.norg(xs, r) == True{} : Bool}) -> {F.drop_field(xs, T.RestrictGrant{}, r) == xs : List<&2, T.Fact>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      +e2 = e
      %Equal.sym(Bool, Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), True{}, L.and_l(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), NG.norg(t, r), e2)) : {List.filter.put(T.Fact, T.Fact{q, o, s, v}, F.drop_field(t, T.RestrictGrant{}, r), _) == T.Fact{q, o, s, v} <> t : List<&2, T.Fact>}
      %Equal.sym(List<&2, T.Fact>, F.drop_field(t, T.RestrictGrant{}, r), t, df_absent(t, r, L.and_r(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), NG.norg(t, r), e2))) : {T.Fact{q, o, s, v} <> _ == T.Fact{q, o, s, v} <> t : List<&2, T.Fact>}
      {==}

def nb2(x: Bool, y: Bool, -z: Bool, e: {Bool.not(x && y) == True{} : Bool}) -> {Bool.not(x && y && z) == True{} : Bool}:
  match x y:
    case True{} True{}:
      L.absurd_ft({Bool.not(True{} && True{} && z) == True{} : Bool}, e)
    case True{} False{}:
      {==}
    case False{} _:
      {==}

def kr(+a: T.Relation, +b: Nat, +c: Nat, +r: Nat, +u: Nat, e: {Bool.not(F.same_relation(a, T.RestrictGrant{}) && Nat.is_eq(b, r)) == True{} : Bool}) -> {Bool.not(F.same_relation(T.RestrictGrant{}, a) && Nat.is_eq(r, b) && Nat.is_eq(u, c)) == True{} : Bool}:
  %N.is_eq_sym(F.relation_code(a), F.relation_code(T.RestrictGrant{})) : {Bool.not(_ && Nat.is_eq(r, b) && Nat.is_eq(u, c)) == True{} : Bool}
  %N.is_eq_sym(b, r) : {Bool.not(Nat.is_eq(F.relation_code(a), F.relation_code(T.RestrictGrant{})) && _ && Nat.is_eq(u, c)) == True{} : Bool}
  nb2(F.same_relation(a, T.RestrictGrant{}), Nat.is_eq(b, r), Nat.is_eq(u, c), e)

# Without an origin for r, clearing an origin of r changes nothing.
def dkr_absent(xs: List<&2, T.Fact>, +r: Nat, +u: Nat, e: {NG.norg(xs, r) == True{} : Bool}) -> {F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}) == xs : List<&2, T.Fact>}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t:
      +e2 = e
      %Equal.sym(Bool, Bool.not(F.same_relation(T.RestrictGrant{}, a) && Nat.is_eq(r, b) && Nat.is_eq(u, c)), True{}, kr(a, b, c, r, u, L.and_l(Bool.not(F.same_relation(a, T.RestrictGrant{}) && Nat.is_eq(b, r)), NG.norg(t, r), e2))) : {List.filter.put(T.Fact, T.Fact{a, b, c, d}, F.drop_key(t, T.Fact{T.RestrictGrant{}, r, u, 0n}), _) == T.Fact{a, b, c, d} <> t : List<&2, T.Fact>}
      %Equal.sym(List<&2, T.Fact>, F.drop_key(t, T.Fact{T.RestrictGrant{}, r, u, 0n}), t, dkr_absent(t, r, u, L.and_r(Bool.not(F.same_relation(a, T.RestrictGrant{}) && Nat.is_eq(b, r)), NG.norg(t, r), e2))) : {T.Fact{a, b, c, d} <> _ == T.Fact{a, b, c, d} <> t : List<&2, T.Fact>}
      {==}
