import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ./logic.bend as L
import ./outcomes.bend as Ox

# The relations whose objects are lookup candidates.
def rg(+r: T.Relation) -> Bool:
  Nat.is_ge(F.relation_code(r), 10n) && Nat.is_le(F.relation_code(r), 12n)

# Instance id 0 and every candidate id are pairwise distinct.
def CU(+xs: List<&2, T.Fact>) -> Bool:
  S.unique_ids(0n <> V.candidates(xs))

def nl_drop(+o: Nat, +L0: List<&2, Nat>, K: Bool, +x: Nat, e: {V.listed(List.filter.put(Nat, o, L0, K), x) == False{} : Bool}) -> {V.listed(L0, x) == False{} : Bool}:
  match K:
    case True{}:
      L.or_false_r(Nat.is_eq(o, x), V.listed(L0, x), e)
    case False{}:
      e

def un_drop(+o: Nat, +L0: List<&2, Nat>, K: Bool, e: {S.unique_ids(List.filter.put(Nat, o, L0, K)) == True{} : Bool}) -> {S.unique_ids(L0) == True{} : Bool}:
  match K:
    case True{}:
      L.and_r(Bool.not(V.listed(L0, o)), S.unique_ids(L0), e)
    case False{}:
      e

def nl_keep(+o: Nat, +L1: List<&2, Nat>, +L2: List<&2, Nat>, K: Bool, +x: Nat, ih: {V.listed(L2, x) == False{} : Bool}, e: {V.listed(List.filter.put(Nat, o, L1, K), x) == False{} : Bool}) -> {V.listed(List.filter.put(Nat, o, L2, K), x) == False{} : Bool}:
  match K:
    case True{}:
      Ox.or_false(Nat.is_eq(o, x), V.listed(L2, x), L.or_false_l(Nat.is_eq(o, x), V.listed(L1, x), e), ih)
    case False{}:
      ih

def un_keep(+o: Nat, +L1: List<&2, Nat>, +L2: List<&2, Nat>, K: Bool, ih: {S.unique_ids(L2) == True{} : Bool}, f: {V.listed(L1, o) == False{} : Bool} -> {V.listed(L2, o) == False{} : Bool}, e: {S.unique_ids(List.filter.put(Nat, o, L1, K)) == True{} : Bool}) -> {S.unique_ids(List.filter.put(Nat, o, L2, K)) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(Bool.not(V.listed(L2, o)), S.unique_ids(L2), L.not_false(V.listed(L2, o), f(L.not_true(V.listed(L1, o), L.and_l(Bool.not(V.listed(L1, o)), S.unique_ids(L1), e)))), ih)
    case False{}:
      ih

def ck(+r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +D: List<&2, T.Fact>, +t: List<&2, T.Fact>, K: Bool, +x: Nat, ih: {V.listed(V.candidates(D), x) == False{} : Bool}, e: {V.listed(List.filter.put(Nat, o, V.candidates(t), rg(r)), x) == False{} : Bool}) -> {V.listed(V.candidates(List.filter.put(T.Fact, T.Fact{r, o, s, v}, D, K)), x) == False{} : Bool}:
  match K:
    case True{}:
      nl_keep(o, V.candidates(t), V.candidates(D), rg(r), x, ih, e)
    case False{}:
      ih

def uk(+r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +D: List<&2, T.Fact>, +t: List<&2, T.Fact>, K: Bool, ih: {S.unique_ids(V.candidates(D)) == True{} : Bool}, f: {V.listed(V.candidates(t), o) == False{} : Bool} -> {V.listed(V.candidates(D), o) == False{} : Bool}, e: {S.unique_ids(List.filter.put(Nat, o, V.candidates(t), rg(r))) == True{} : Bool}) -> {S.unique_ids(V.candidates(List.filter.put(T.Fact, T.Fact{r, o, s, v}, D, K))) == True{} : Bool}:
  match K:
    case True{}:
      un_keep(o, V.candidates(t), V.candidates(D), rg(r), ih, f, e)
    case False{}:
      ih

# Removing facts never adds a candidate.
def nl_rm(xs: List<&2, T.Fact>, +g: T.Fact, +x: Nat, e: {V.listed(V.candidates(xs), x) == False{} : Bool}) -> {V.listed(V.candidates(F.remove(xs, g)), x) == False{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      ck(r, o, s, v, F.remove(t, g), t, Bool.not(F.fact_eq(T.Fact{r, o, s, v}, g)), x, nl_rm(t, g, x, nl_drop(o, V.candidates(t), rg(r), x, e2)), e2)

def un_rm(xs: List<&2, T.Fact>, +g: T.Fact, e: {S.unique_ids(V.candidates(xs)) == True{} : Bool}) -> {S.unique_ids(V.candidates(F.remove(xs, g))) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      uk(r, o, s, v, F.remove(t, g), t, Bool.not(F.fact_eq(T.Fact{r, o, s, v}, g)), un_rm(t, g, un_drop(o, V.candidates(t), rg(r), e2)), y => nl_rm(t, g, o, y), e2)

def nl_df(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +x: Nat, e: {V.listed(V.candidates(xs), x) == False{} : Bool}) -> {V.listed(V.candidates(F.drop_field(xs, rel, id)), x) == False{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      ck(r, o, s, v, F.drop_field(t, rel, id), t, Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, id)), x, nl_df(t, rel, id, x, nl_drop(o, V.candidates(t), rg(r), x, e2)), e2)

def un_df(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, e: {S.unique_ids(V.candidates(xs)) == True{} : Bool}) -> {S.unique_ids(V.candidates(F.drop_field(xs, rel, id))) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      uk(r, o, s, v, F.drop_field(t, rel, id), t, Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, id)), un_df(t, rel, id, un_drop(o, V.candidates(t), rg(r), e2)), y => nl_df(t, rel, id, o, y), e2)
