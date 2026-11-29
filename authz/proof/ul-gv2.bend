import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./rr-norg.bend as NG
import ./rr-norg2.bend as N2
import ./rr-dk.bend as RDK

def fe_k(+a: T.Relation, +b: Nat, +c: Nat, +d: Nat, +r: Nat, +u: Nat, k: {Bool.not(F.same_relation(T.GrantUser{}, a) && Nat.is_eq(r, b) && Nat.is_eq(u, c)) == True{} : Bool}) -> {F.fact_eq(T.Fact{a, b, c, d}, T.Fact{T.GrantUser{}, r, u, d}) == False{} : Bool}:
  %N.is_eq_sym(F.relation_code(T.GrantUser{}), F.relation_code(a)) : {_ && Nat.is_eq(b, r) && Nat.is_eq(c, u) && Nat.is_eq(d, d) == False{} : Bool}
  %N.is_eq_sym(r, b) : {Nat.is_eq(F.relation_code(T.GrantUser{}), F.relation_code(a)) && _ && Nat.is_eq(c, u) && Nat.is_eq(d, d) == False{} : Bool}
  %N.is_eq_sym(u, c) : {Nat.is_eq(F.relation_code(T.GrantUser{}), F.relation_code(a)) && Nat.is_eq(r, b) && _ && Nat.is_eq(d, d) == False{} : Bool}
  L.and_false_l(Nat.is_eq(F.relation_code(T.GrantUser{}), F.relation_code(a)) && Nat.is_eq(r, b) && Nat.is_eq(u, c), Nat.is_eq(d, d), L.not_true(Nat.is_eq(F.relation_code(T.GrantUser{}), F.relation_code(a)) && Nat.is_eq(r, b) && Nat.is_eq(u, c), k))

def dk1(K: Bool, +a: T.Relation, +b: Nat, +c: Nat, +d: Nat, -D: List<&2, T.Fact>, +r: Nat, +u: Nat, ek: {Bool.not(F.same_relation(T.GrantUser{}, a) && Nat.is_eq(r, b) && Nat.is_eq(u, c)) == K : Bool}, ih: {F.grant_value(D, T.User{u}, r) == 0n : Nat}) -> {F.grant_value(List.filter.put(T.Fact, T.Fact{a, b, c, d}, D, K), T.User{u}, r) == 0n : Nat}:
  match K:
    case True{}:
      %Equal.sym(Bool, F.fact_eq(T.Fact{a, b, c, d}, T.Fact{T.GrantUser{}, r, u, d}), False{}, fe_k(a, b, c, d, r, u, ek)) : {Bool.pick(Nat, _ || False{}, d, F.grant_value(D, T.User{u}, r)) == 0n : Nat}
      ih
    case False{}:
      ih

# After dropping a user's grant key, the user has no grant there.
def gv_dk0(xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +w: Nat) -> {F.grant_value(F.drop_key(xs, T.Fact{T.GrantUser{}, r, u, w}), T.User{u}, r) == 0n : Nat}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t:
      dk1(Bool.not(F.same_relation(T.GrantUser{}, a) && Nat.is_eq(r, b) && Nat.is_eq(u, c)), a, b, c, d, F.drop_key(t, T.Fact{T.GrantUser{}, r, u, w}), r, u, {==}, gv_dk0(t, u, r, w))

# drop_field on origins removes every origin of its resource.
def ng_dfself(xs: List<&2, T.Fact>, +r: Nat) -> {NG.norg(F.drop_field(xs, T.RestrictGrant{}, r), r) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      RDK.ng_fp2(T.Fact{q, o, s, v}, F.drop_field(t, T.RestrictGrant{}, r), Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), r, k => Ox.and_true(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), True{}, k, {==}), ng_dfself(t, r))

# Clearing u's origin removes the head origin of u.
def cl_norg(+D: List<&2, T.Fact>, +r: Nat, +u: Nat, +p: Nat, e: {NG.norg(D, r) == True{} : Bool}) -> {NG.norg(F.drop_key(T.Fact{T.RestrictGrant{}, r, u, p} <> D, T.Fact{T.RestrictGrant{}, r, u, 0n}), r) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(r, r), True{}, N.is_eq_refl(r)) : {NG.norg(List.filter.put(T.Fact, T.Fact{T.RestrictGrant{}, r, u, p}, F.drop_key(D, T.Fact{T.RestrictGrant{}, r, u, 0n}), Bool.not(True{} && _ && Nat.is_eq(u, u))), r) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(u, u), True{}, N.is_eq_refl(u)) : {NG.norg(List.filter.put(T.Fact, T.Fact{T.RestrictGrant{}, r, u, p}, F.drop_key(D, T.Fact{T.RestrictGrant{}, r, u, 0n}), Bool.not(True{} && True{} && _)), r) == True{} : Bool}
  N2.ng_dk(D, T.Fact{T.RestrictGrant{}, r, u, 0n}, r, e)
