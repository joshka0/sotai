import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./nat.bend as N
import ./facts-lib.bend as FL
import ./has.bend as H
import ./proj.bend as P
import ./outcomes.bend as Ox

def gcodes() -> List<&2, Nat>:
  [5n, 6n]

def gok(h: T.Fact) -> Bool:
  match h:
    case T.Fact{r, o, s, v}:
      Nat.is_gt(o, 0n) && Nat.is_eq(s, 0n) && Nat.is_eq(v, 0n)

def allg(xs: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case h <> t:
      gok(h) && allg(t)

def clause(h: T.Fact, +L0: List<&2, T.Fact>) -> Bool:
  match h:
    case T.Fact{r, o, s, v}:
      Bool.not(F.same_relation(r, T.LocalGroup{})) || Bool.not(F.has(L0, T.Fact{T.SyncedGroup{}, o, 0n, 0n}))

def excl(xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case h <> t:
      clause(h, L0) && excl(t, L0)

# The group invariant over the group projection.
def ig(+P0: List<&2, T.Fact>) -> Bool:
  allg(P0) && excl(P0, P0)

def IG(+xs: List<&2, T.Fact>) -> Bool:
  ig(P.proj(gcodes(), xs))

def gok_at(+h: T.Fact, +x: T.Fact, e: {gok(h) == True{} : Bool}, he: {F.fact_eq(h, x) == True{} : Bool}) -> {gok(x) == True{} : Bool}:
  %FL.fact_eq_eq(h, x, he) : {gok(_) == True{} : Bool}
  e

def allg_mem(xs: List<&2, T.Fact>, +x: T.Fact, e: {allg(xs) == True{} : Bool}, m: {F.has(xs, x) == True{} : Bool}) -> {gok(x) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({gok(x) == True{} : Bool}, m)
    case +h <> +t:
      +e2 = e
      FL.or_elim(F.fact_eq(h, x), F.has(t, x), {gok(x) == True{} : Bool}, m, he => gok_at(h, x, L.and_l(gok(h), allg(t), e2), he), hr => allg_mem(t, x, L.and_r(gok(h), allg(t), e2), hr))

def clause_at(+h: T.Fact, +x: T.Fact, +L0: List<&2, T.Fact>, e: {clause(h, L0) == True{} : Bool}, he: {F.fact_eq(h, x) == True{} : Bool}) -> {clause(x, L0) == True{} : Bool}:
  %FL.fact_eq_eq(h, x, he) : {clause(_, L0) == True{} : Bool}
  e

def excl_mem(xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +x: T.Fact, e: {excl(xs, L0) == True{} : Bool}, m: {F.has(xs, x) == True{} : Bool}) -> {clause(x, L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({clause(x, L0) == True{} : Bool}, m)
    case +h <> +t:
      +e2 = e
      FL.or_elim(F.fact_eq(h, x), F.has(t, x), {clause(x, L0) == True{} : Bool}, m, he => clause_at(h, x, L0, L.and_l(clause(h, L0), excl(t, L0), e2), he), hr => excl_mem(t, L0, x, L.and_r(clause(h, L0), excl(t, L0), e2), hr))

def in_proj(+xs: List<&2, T.Fact>, +x: T.Fact, e: {F.has(xs, x) == True{} : Bool}, k: {P.in_fact(gcodes(), x) == True{} : Bool}) -> {F.has(P.proj(gcodes(), xs), x) == True{} : Bool}:
  %Equal.sym(Bool, F.has(P.proj(gcodes(), xs), x), F.has(xs, x) && P.in_fact(gcodes(), x), P.has_proj(gcodes(), xs, x)) : {_ == True{} : Bool}
  Ox.and_true(F.has(xs, x), P.in_fact(gcodes(), x), e, k)


def pos_eq(g: Nat, e: {Nat.is_gt(g, 0n) == True{} : Bool}) -> {Nat.is_eq(g, 0n) == False{} : Bool}:
  match g:
    case 0n:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case 1n+p:
      {==}

def gok_pos(+g: Nat, +s: Nat, +v: Nat, +R: T.Relation, e: {gok(T.Fact{R, g, s, v}) == True{} : Bool}) -> {Nat.is_gt(g, 0n) == True{} : Bool}:
  L.and_l(Nat.is_gt(g, 0n), Nat.is_eq(s, 0n), L.and_l(Nat.is_gt(g, 0n) && Nat.is_eq(s, 0n), Nat.is_eq(v, 0n), e))

# Group facts in a reachable state never name group 0.
def flag_pos(+xs: List<&2, T.Fact>, +R: T.Relation, +g: Nat, inv: {IG(xs) == True{} : Bool}, k: {P.in_fact(gcodes(), T.Fact{R, g, 0n, 0n}) == True{} : Bool}, e: {F.flag(xs, R, g) == True{} : Bool}) -> {Nat.is_eq(g, 0n) == False{} : Bool}:
  pos_eq(g, gok_pos(g, 0n, 0n, R, allg_mem(P.proj(gcodes(), xs), T.Fact{R, g, 0n, 0n}, L.and_l(allg(P.proj(gcodes(), xs)), excl(P.proj(gcodes(), xs), P.proj(gcodes(), xs)), inv), in_proj(xs, T.Fact{R, g, 0n, 0n}, e, k))))

def and_t_false(x: Bool, e: {x && True{} == False{} : Bool}) -> {x == False{} : Bool}:
  match x:
    case True{}:
      L.absurd({True{} == False{} : Bool}, e)
    case False{}:
      {==}

# A local group is never also synced.
def local_not_synced(+xs: List<&2, T.Fact>, +g: Nat, +inv: {IG(xs) == True{} : Bool}, e: {F.flag(xs, T.LocalGroup{}, g) == True{} : Bool}) -> {F.flag(xs, T.SyncedGroup{}, g) == False{} : Bool}:
  and_t_false(F.has(xs, T.Fact{T.SyncedGroup{}, g, 0n, 0n}), Equal.trans(Bool, F.has(xs, T.Fact{T.SyncedGroup{}, g, 0n, 0n}) && True{}, F.has(P.proj(gcodes(), xs), T.Fact{T.SyncedGroup{}, g, 0n, 0n}), False{}, Equal.sym(Bool, F.has(P.proj(gcodes(), xs), T.Fact{T.SyncedGroup{}, g, 0n, 0n}), F.has(xs, T.Fact{T.SyncedGroup{}, g, 0n, 0n}) && True{}, P.has_proj(gcodes(), xs, T.Fact{T.SyncedGroup{}, g, 0n, 0n})), L.not_true(F.has(P.proj(gcodes(), xs), T.Fact{T.SyncedGroup{}, g, 0n, 0n}), excl_mem(P.proj(gcodes(), xs), P.proj(gcodes(), xs), T.Fact{T.LocalGroup{}, g, 0n, 0n}, L.and_r(allg(P.proj(gcodes(), xs)), excl(P.proj(gcodes(), xs), P.proj(gcodes(), xs)), inv), in_proj(xs, T.Fact{T.LocalGroup{}, g, 0n, 0n}, e, {==})))))
