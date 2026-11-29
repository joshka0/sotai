import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ni-lib.bend as NL

# Same key: relation and object, and the subject when w holds.
def sk(+w: Bool, h: T.Fact, f: T.Fact) -> Bool:
  match h f:
    case T.Fact{r, o, s, v} T.Fact{r2, o2, s2, v2}:
      Nat.is_eq(F.relation_code(r), F.relation_code(r2)) && Nat.is_eq(o, o2) && (Bool.not(w) || Nat.is_eq(s, s2))

def nk(+w: Bool, xs: List<&2, T.Fact>, +h: T.Fact) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case +f <> t:
      Bool.not(sk(w, f, h)) && nk(w, t, h)

# Facts of the listed relations have pairwise distinct keys.
def uq(+w: Bool, +cs: List<&2, Nat>, xs: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case +h <> +t:
      (Bool.not(P.in_fact(cs, h)) || nk(w, t, h)) && uq(w, cs, t)

def nk_fp(+w: Bool, +f: T.Fact, -D: List<&2, T.Fact>, K: Bool, +h: T.Fact, ef: {Bool.not(sk(w, f, h)) == True{} : Bool}, ed: {nk(w, D, h) == True{} : Bool}) -> {nk(w, List.filter.put(T.Fact, f, D, K), h) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(Bool.not(sk(w, f, h)), nk(w, D, h), ef, ed)
    case False{}:
      ed

def uq_fp(+w: Bool, +cs: List<&2, Nat>, +h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {Bool.not(P.in_fact(cs, h)) || nk(w, D, h) == True{} : Bool}, ed: {uq(w, cs, D) == True{} : Bool}) -> {uq(w, cs, List.filter.put(T.Fact, h, D, K)) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(Bool.not(P.in_fact(cs, h)) || nk(w, D, h), uq(w, cs, D), eh, ed)
    case False{}:
      ed
