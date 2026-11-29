import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ni-lib.bend as NL
import ./uq-lib.bend as U
import ./uq-filt.bend as UF

def nk_dk(+w: Bool, xs: List<&2, T.Fact>, key: T.Fact, +x: T.Fact, e: {U.nk(w, xs, x) == True{} : Bool}) -> {U.nk(w, F.drop_key(xs, key), x) == True{} : Bool}:
  match xs key:
    case Nil{} +k:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t T.Fact{+r, +o, +u, +v}:
      +e2 = e
      U.nk_fp(w, T.Fact{a, b, c, d}, F.drop_key(t, T.Fact{r, o, u, v}), Bool.not(F.same_relation(r, a) && Nat.is_eq(o, b) && Nat.is_eq(u, c)), x, L.and_l(Bool.not(U.sk(w, T.Fact{a, b, c, d}, x)), U.nk(w, t, x), e2), nk_dk(w, t, T.Fact{r, o, u, v}, x, L.and_r(Bool.not(U.sk(w, T.Fact{a, b, c, d}, x)), U.nk(w, t, x), e2)))

def uq_dk(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>, key: T.Fact, e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, F.drop_key(xs, key)) == True{} : Bool}:
  match xs key:
    case Nil{} +k:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t T.Fact{+r, +o, +u, +v}:
      +e2 = e
      U.uq_fp(w, cs, T.Fact{a, b, c, d}, F.drop_key(t, T.Fact{r, o, u, v}), Bool.not(F.same_relation(r, a) && Nat.is_eq(o, b) && Nat.is_eq(u, c)), NL.om(P.in_fact(cs, T.Fact{a, b, c, d}), U.nk(w, t, T.Fact{a, b, c, d}), U.nk(w, F.drop_key(t, T.Fact{r, o, u, v}), T.Fact{a, b, c, d}), L.and_l(Bool.not(P.in_fact(cs, T.Fact{a, b, c, d})) || U.nk(w, t, T.Fact{a, b, c, d}), U.uq(w, cs, t), e2), y => nk_dk(w, t, T.Fact{r, o, u, v}, T.Fact{a, b, c, d}, y)), uq_dk(w, cs, t, T.Fact{r, o, u, v}, L.and_r(Bool.not(P.in_fact(cs, T.Fact{a, b, c, d})) || U.nk(w, t, T.Fact{a, b, c, d}), U.uq(w, cs, t), e2)))

def nk_fp2(+w: Bool, +f: T.Fact, -D: List<&2, T.Fact>, K: Bool, +h: T.Fact, ef: {K == True{} : Bool} -> {Bool.not(U.sk(w, f, h)) == True{} : Bool}, ed: {U.nk(w, D, h) == True{} : Bool}) -> {U.nk(w, List.filter.put(T.Fact, f, D, K), h) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(Bool.not(U.sk(w, f, h)), U.nk(w, D, h), ef({==}), ed)
    case False{}:
      ed

def sk_kp(+r: T.Relation, +o: Nat, +u: Nat, -v: Nat, +a: T.Relation, +b: Nat, +c: Nat, -d: Nat, k: {Bool.not(F.same_relation(r, a) && Nat.is_eq(o, b) && Nat.is_eq(u, c)) == True{} : Bool}) -> {Bool.not(U.sk(True{}, T.Fact{a, b, c, d}, T.Fact{r, o, u, v})) == True{} : Bool}:
  %N.is_eq_sym(F.relation_code(r), F.relation_code(a)) : {Bool.not(_ && Nat.is_eq(b, o) && Nat.is_eq(c, u)) == True{} : Bool}
  %N.is_eq_sym(o, b) : {Bool.not(Nat.is_eq(F.relation_code(r), F.relation_code(a)) && _ && Nat.is_eq(c, u)) == True{} : Bool}
  %N.is_eq_sym(u, c) : {Bool.not(Nat.is_eq(F.relation_code(r), F.relation_code(a)) && Nat.is_eq(o, b) && _) == True{} : Bool}
  k

# No fact left by drop_key shares the dropped key.
def nk_self(xs: List<&2, T.Fact>, key: T.Fact) -> {U.nk(True{}, F.drop_key(xs, key), key) == True{} : Bool}:
  match xs key:
    case Nil{} +k:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t T.Fact{+r, +o, +u, +v}:
      nk_fp2(True{}, T.Fact{a, b, c, d}, F.drop_key(t, T.Fact{r, o, u, v}), Bool.not(F.same_relation(r, a) && Nat.is_eq(o, b) && Nat.is_eq(u, c)), T.Fact{r, o, u, v}, k => sk_kp(r, o, u, v, a, b, c, d, k), nk_self(t, T.Fact{r, o, u, v}))

def uq_put(+w: Bool, +cs: List<&2, Nat>, +xs: List<&2, T.Fact>, +f: T.Fact, eh: {Bool.not(P.in_fact(cs, f)) || U.nk(w, xs, f) == True{} : Bool}, +e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, F.put(xs, f)) == True{} : Bool}:
  Ox.and_true(Bool.not(P.in_fact(cs, f)) || U.nk(w, F.remove(xs, f), f), U.uq(w, cs, F.remove(xs, f)), NL.om(P.in_fact(cs, f), U.nk(w, xs, f), U.nk(w, F.remove(xs, f), f), eh, y => UF.nk_rm(w, xs, f, f, y)), UF.uq_rm(w, cs, xs, f, e))

def uq_out(+w: Bool, +cs: List<&2, Nat>, +f: T.Fact, -xs: List<&2, T.Fact>, ni: {P.in_fact(cs, f) == False{} : Bool}, e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, f <> xs) == True{} : Bool}:
  %Equal.sym(Bool, P.in_fact(cs, f), False{}, ni) : {(Bool.not(_) || U.nk(w, xs, f)) && U.uq(w, cs, xs) == True{} : Bool}
  e

def put_out(+w: Bool, +cs: List<&2, Nat>, +xs: List<&2, T.Fact>, +f: T.Fact, ni: {P.in_fact(cs, f) == False{} : Bool}, +e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, F.put(xs, f)) == True{} : Bool}:
  uq_out(w, cs, f, F.remove(xs, f), ni, UF.uq_rm(w, cs, xs, f, e))
