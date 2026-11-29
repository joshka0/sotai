import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ni-lib2.bend as NL2
import ./ni-lib3.bend as NL3
import ./gk.bend as GK
import ./uq-lib.bend as U
import ./len-dk.bend as LD

def dl(K: Bool, +a: T.Relation, +b: Nat, +c: Nat, +d: Nat, +t: List<&2, T.Fact>, +x1: T.Relation, +x2: Nat, +x3: Nat, +x4: Nat, ek: {Bool.not(F.same_relation(x1, a) && Nat.is_eq(x2, b) && Nat.is_eq(x3, c)) == K : Bool}, hk: {Sub.nat_member(GK.GC(), F.relation_code(x1)) == True{} : Bool}, hd: {Bool.not(P.in_fact(GK.GC(), T.Fact{a, b, c, d})) || U.nk(True{}, t, T.Fact{a, b, c, d}) == True{} : Bool}, ih: {Nat.is_ge(1n+List.length(&2, T.Fact, F.drop_key(t, T.Fact{x1, x2, x3, x4})), List.length(&2, T.Fact, t)) == True{} : Bool}) -> {Nat.is_ge(1n+List.length(&2, T.Fact, List.filter.put(T.Fact, T.Fact{a, b, c, d}, F.drop_key(t, T.Fact{x1, x2, x3, x4}), K)), 1n+List.length(&2, T.Fact, t)) == True{} : Bool}:
  match K:
    case True{}:
      ih
    case False{}:
      +m = L.not_true_t(F.same_relation(x1, a) && Nat.is_eq(x2, b) && Nat.is_eq(x3, c), ek)
      %Equal.sym(List<&2, T.Fact>, F.drop_key(t, T.Fact{x1, x2, x3, x4}), t, LD.dk_nk(t, x1, x2, x3, x4, a, b, c, d, NL3.ont(P.in_fact(GK.GC(), T.Fact{a, b, c, d}), U.nk(True{}, t, T.Fact{a, b, c, d}), hd, NL2.nm_t(GK.GC(), F.relation_code(a), F.relation_code(x1), Equal.sym(Nat, F.relation_code(x1), F.relation_code(a), N.eq_of_is_eq(F.relation_code(x1), F.relation_code(a), L.and_l(F.same_relation(x1, a), Nat.is_eq(x2, b), L.and_l(F.same_relation(x1, a) && Nat.is_eq(x2, b), Nat.is_eq(x3, c), m)))), hk)), m)) : {Nat.is_ge(1n+List.length(&2, T.Fact, _), 1n+List.length(&2, T.Fact, t)) == True{} : Bool}
      Nat.ge_refl(1n+List.length(&2, T.Fact, t))

# With unique grant keys, drop_key removes at most one fact.
def dk_len(xs: List<&2, T.Fact>, key: T.Fact, +hk: {P.in_fact(GK.GC(), key) == True{} : Bool}, uq: {U.uq(True{}, GK.GC(), xs) == True{} : Bool}) -> {Nat.is_ge(1n+List.length(&2, T.Fact, F.drop_key(xs, key)), List.length(&2, T.Fact, xs)) == True{} : Bool}:
  match xs key:
    case Nil{} +k:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t T.Fact{+x1, +x2, +x3, +x4}:
      +u2 = uq
      dl(Bool.not(F.same_relation(x1, a) && Nat.is_eq(x2, b) && Nat.is_eq(x3, c)), a, b, c, d, t, x1, x2, x3, x4, {==}, hk, L.and_l(Bool.not(P.in_fact(GK.GC(), T.Fact{a, b, c, d})) || U.nk(True{}, t, T.Fact{a, b, c, d}), U.uq(True{}, GK.GC(), t), u2), dk_len(t, T.Fact{x1, x2, x3, x4}, hk, L.and_r(Bool.not(P.in_fact(GK.GC(), T.Fact{a, b, c, d})) || U.nk(True{}, t, T.Fact{a, b, c, d}), U.uq(True{}, GK.GC(), t), u2)))
