import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./rr-norg.bend as NG
import ./rr-allsub.bend as AS

def bool3(x: Bool, y: Bool, z: Bool, k: {Bool.not(x && y && z) == True{} : Bool}, al: {Bool.not(x && y) || z == True{} : Bool}) -> {Bool.not(x && y) && True{} == True{} : Bool}:
  match x y z:
    case True{} True{} True{}:
      L.absurd_ft({Bool.not(True{} && True{}) && True{} == True{} : Bool}, k)
    case True{} True{} False{}:
      L.absurd_ft({Bool.not(True{} && True{}) && True{} == True{} : Bool}, al)
    case True{} False{} True{}:
      {==}
    case True{} False{} False{}:
      {==}
    case False{} True{} True{}:
      {==}
    case False{} True{} False{}:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} False{} False{}:
      {==}

def kk(+a: T.Relation, +b: Nat, +c: Nat, +r: Nat, +s0: Nat, k: {Bool.not(F.same_relation(T.RestrictGrant{}, a) && Nat.is_eq(r, b) && Nat.is_eq(s0, c)) == True{} : Bool}) -> {Bool.not(F.same_relation(a, T.RestrictGrant{}) && Nat.is_eq(b, r) && Nat.is_eq(c, s0)) == True{} : Bool}:
  %N.is_eq_sym(F.relation_code(T.RestrictGrant{}), F.relation_code(a)) : {Bool.not(_ && Nat.is_eq(b, r) && Nat.is_eq(c, s0)) == True{} : Bool}
  %N.is_eq_sym(r, b) : {Bool.not(Nat.is_eq(F.relation_code(T.RestrictGrant{}), F.relation_code(a)) && _ && Nat.is_eq(c, s0)) == True{} : Bool}
  %N.is_eq_sym(s0, c) : {Bool.not(Nat.is_eq(F.relation_code(T.RestrictGrant{}), F.relation_code(a)) && Nat.is_eq(r, b) && _) == True{} : Bool}
  k

def ng_fp2(+h: T.Fact, -D: List<&2, T.Fact>, K: Bool, +r: Nat, eh: {K == True{} : Bool} -> {NG.norg([h], r) == True{} : Bool}, ed: {NG.norg(D, r) == True{} : Bool}) -> {NG.norg(List.filter.put(T.Fact, h, D, K), r) == True{} : Bool}:
  match K:
    case True{}:
      NG.ng_cons(h, D, r, eh({==}), ed)
    case False{}:
      ed

# Dropping the origin key of its only subject removes every origin of r.
def dk_norg(scan: List<&2, T.Fact>, +r: Nat, +s0: Nat, e: {AS.allsub(scan, r, s0) == True{} : Bool}) -> {NG.norg(F.drop_key(scan, T.Fact{T.RestrictGrant{}, r, s0, 0n}), r) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t:
      +e2 = e
      ng_fp2(T.Fact{a, b, c, d}, F.drop_key(t, T.Fact{T.RestrictGrant{}, r, s0, 0n}), Bool.not(F.same_relation(T.RestrictGrant{}, a) && Nat.is_eq(r, b) && Nat.is_eq(s0, c)), r, k => bool3(F.same_relation(a, T.RestrictGrant{}), Nat.is_eq(b, r), Nat.is_eq(c, s0), kk(a, b, c, r, s0, k), L.and_l(Bool.not(F.same_relation(a, T.RestrictGrant{}) && Nat.is_eq(b, r)) || Nat.is_eq(c, s0), AS.allsub(t, r, s0), e2)), dk_norg(t, r, s0, L.and_r(Bool.not(F.same_relation(a, T.RestrictGrant{}) && Nat.is_eq(b, r)) || Nat.is_eq(c, s0), AS.allsub(t, r, s0), e2)))
