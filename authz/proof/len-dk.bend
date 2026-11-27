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

def b3(x: Bool, y: Bool, z: Bool, m: {x && y && z == True{} : Bool}, n: {Bool.not(x && y && z) == True{} : Bool}) -> {True{} == False{} : Bool}:
  match x y z:
    case True{} True{} True{}:
      Equal.sym(Bool, False{}, True{}, n)
    case True{} True{} False{}:
      Equal.sym(Bool, False{}, True{}, m)
    case True{} False{} True{}:
      Equal.sym(Bool, False{}, True{}, m)
    case True{} False{} False{}:
      Equal.sym(Bool, False{}, True{}, m)
    case False{} True{} True{}:
      Equal.sym(Bool, False{}, True{}, m)
    case False{} True{} False{}:
      Equal.sym(Bool, False{}, True{}, m)
    case False{} False{} True{}:
      Equal.sym(Bool, False{}, True{}, m)
    case False{} False{} False{}:
      Equal.sym(Bool, False{}, True{}, m)

def ab(a: Bool, b: Bool, -c: Bool, -d: Bool, e1: {a == b : Bool}, e2: {c == d : Bool}) -> {a && c == b && d : Bool}:
  %e1 : {a && c == _ && d : Bool}
  %e2 : {a && c == a && _ : Bool}
  {==}

def skm(+a: T.Relation, +b: Nat, +c: Nat, +a2: T.Relation, +b2: Nat, +c2: Nat, +k1: Nat, +k2: Nat, +k3: Nat, ca: {k1 == F.relation_code(a) : Nat}, ca2: {k1 == F.relation_code(a2) : Nat}, ob: {k2 == b : Nat}, ob2: {k2 == b2 : Nat}, sc: {k3 == c : Nat}, sc2: {k3 == c2 : Nat}) -> {Nat.is_eq(F.relation_code(a2), F.relation_code(a)) && Nat.is_eq(b2, b) && Nat.is_eq(c2, c) == True{} : Bool}:
  %ca : {Nat.is_eq(F.relation_code(a2), _) && Nat.is_eq(b2, b) && Nat.is_eq(c2, c) == True{} : Bool}
  %ca2 : {Nat.is_eq(_, k1) && Nat.is_eq(b2, b) && Nat.is_eq(c2, c) == True{} : Bool}
  %ob : {Nat.is_eq(k1, k1) && Nat.is_eq(b2, _) && Nat.is_eq(c2, c) == True{} : Bool}
  %ob2 : {Nat.is_eq(k1, k1) && Nat.is_eq(_, k2) && Nat.is_eq(c2, c) == True{} : Bool}
  %sc : {Nat.is_eq(k1, k1) && Nat.is_eq(k2, k2) && Nat.is_eq(c2, _) == True{} : Bool}
  %sc2 : {Nat.is_eq(k1, k1) && Nat.is_eq(k2, k2) && Nat.is_eq(_, k3) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(k1, k1), True{}, N.is_eq_refl(k1)) : {_ && Nat.is_eq(k2, k2) && Nat.is_eq(k3, k3) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(k2, k2), True{}, N.is_eq_refl(k2)) : {True{} && _ && Nat.is_eq(k3, k3) == True{} : Bool}
  N.is_eq_refl(k3)

def kpf(+x1: T.Relation, +x2: Nat, +x3: Nat, +a: T.Relation, +b: Nat, +c: Nat, +a2: T.Relation, +b2: Nat, +c2: Nat, -d2: Nat, -d: Nat, m: {F.same_relation(x1, a) && Nat.is_eq(x2, b) && Nat.is_eq(x3, c) == True{} : Bool}, ns: {Bool.not(U.sk(True{}, T.Fact{a2, b2, c2, d2}, T.Fact{a, b, c, d})) == True{} : Bool}, k: Bool, ek: {F.same_relation(x1, a2) && Nat.is_eq(x2, b2) && Nat.is_eq(x3, c2) == k : Bool}) -> {k == False{} : Bool}:
  match k:
    case True{}:
      +m2 = m
      +k2 = ek
      +c1 = N.eq_of_is_eq(F.relation_code(x1), F.relation_code(a), L.and_l(F.same_relation(x1, a), Nat.is_eq(x2, b), L.and_l(F.same_relation(x1, a) && Nat.is_eq(x2, b), Nat.is_eq(x3, c), m2)))
      +c2_ = N.eq_of_is_eq(F.relation_code(x1), F.relation_code(a2), L.and_l(F.same_relation(x1, a2), Nat.is_eq(x2, b2), L.and_l(F.same_relation(x1, a2) && Nat.is_eq(x2, b2), Nat.is_eq(x3, c2), k2)))
      +o1 = N.eq_of_is_eq(x2, b, L.and_r(F.same_relation(x1, a), Nat.is_eq(x2, b), L.and_l(F.same_relation(x1, a) && Nat.is_eq(x2, b), Nat.is_eq(x3, c), m2)))
      +o2 = N.eq_of_is_eq(x2, b2, L.and_r(F.same_relation(x1, a2), Nat.is_eq(x2, b2), L.and_l(F.same_relation(x1, a2) && Nat.is_eq(x2, b2), Nat.is_eq(x3, c2), k2)))
      +s1 = N.eq_of_is_eq(x3, c, L.and_r(F.same_relation(x1, a) && Nat.is_eq(x2, b), Nat.is_eq(x3, c), m2))
      +s2 = N.eq_of_is_eq(x3, c2, L.and_r(F.same_relation(x1, a2) && Nat.is_eq(x2, b2), Nat.is_eq(x3, c2), k2))
      L.absurd({True{} == False{} : Bool}, b3(Nat.is_eq(F.relation_code(a2), F.relation_code(a)), Nat.is_eq(b2, b), Nat.is_eq(c2, c), skm(a, b, c, a2, b2, c2, F.relation_code(x1), x2, x3, c1, c2_, o1, o2, s1, s2), ns))
    case False{}:
      {==}

def kp_t(+x1: T.Relation, +x2: Nat, +x3: Nat, +a: T.Relation, +b: Nat, +c: Nat, +a2: T.Relation, +b2: Nat, +c2: Nat, -d2: Nat, -d: Nat, m: {F.same_relation(x1, a) && Nat.is_eq(x2, b) && Nat.is_eq(x3, c) == True{} : Bool}, ns: {Bool.not(U.sk(True{}, T.Fact{a2, b2, c2, d2}, T.Fact{a, b, c, d})) == True{} : Bool}) -> {Bool.not(F.same_relation(x1, a2) && Nat.is_eq(x2, b2) && Nat.is_eq(x3, c2)) == True{} : Bool}:
  L.not_false(F.same_relation(x1, a2) && Nat.is_eq(x2, b2) && Nat.is_eq(x3, c2), kpf(x1, x2, x3, a, b, c, a2, b2, c2, d2, d, m, ns, F.same_relation(x1, a2) && Nat.is_eq(x2, b2) && Nat.is_eq(x3, c2), {==}))

# A fact with the dropped key leaves no other fact with that key.
def dk_nk(t: List<&2, T.Fact>, +x1: T.Relation, +x2: Nat, +x3: Nat, +x4: Nat, +a: T.Relation, +b: Nat, +c: Nat, +d: Nat, nk: {U.nk(True{}, t, T.Fact{a, b, c, d}) == True{} : Bool}, +m: {F.same_relation(x1, a) && Nat.is_eq(x2, b) && Nat.is_eq(x3, c) == True{} : Bool}) -> {F.drop_key(t, T.Fact{x1, x2, x3, x4}) == t : List<&2, T.Fact>}:
  match t:
    case Nil{}:
      {==}
    case T.Fact{+a2, +b2, +c2, +d2} <> +t2:
      +nk2 = nk
      %Equal.sym(Bool, Bool.not(F.same_relation(x1, a2) && Nat.is_eq(x2, b2) && Nat.is_eq(x3, c2)), True{}, kp_t(x1, x2, x3, a, b, c, a2, b2, c2, d2, d, m, L.and_l(Bool.not(U.sk(True{}, T.Fact{a2, b2, c2, d2}, T.Fact{a, b, c, d})), U.nk(True{}, t2, T.Fact{a, b, c, d}), nk2))) : {List.filter.put(T.Fact, T.Fact{a2, b2, c2, d2}, F.drop_key(t2, T.Fact{x1, x2, x3, x4}), _) == T.Fact{a2, b2, c2, d2} <> t2 : List<&2, T.Fact>}
      %Equal.sym(List<&2, T.Fact>, F.drop_key(t2, T.Fact{x1, x2, x3, x4}), t2, dk_nk(t2, x1, x2, x3, x4, a, b, c, d, L.and_r(Bool.not(U.sk(True{}, T.Fact{a2, b2, c2, d2}, T.Fact{a, b, c, d})), U.nk(True{}, t2, T.Fact{a, b, c, d}), nk2), m)) : {T.Fact{a2, b2, c2, d2} <> _ == T.Fact{a2, b2, c2, d2} <> t2 : List<&2, T.Fact>}
      {==}
