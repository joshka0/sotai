import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./has.bend as H
import ./proj.bend as P

def ucodes() -> List<&2, Nat>:
  [0n, 30n]

def uok(h: T.Fact) -> Bool:
  match h:
    case T.Fact{r, o, s, v}:
      Nat.is_eq(s, 0n) && Nat.is_eq(v, 0n)

def allu(xs: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case h <> t:
      uok(h) && allu(t)

def uclause(h: T.Fact, +L0: List<&2, T.Fact>) -> Bool:
  match h:
    case T.Fact{r, o, s, v}:
      Bool.not(F.same_relation(r, T.SyncedUser{})) || F.has(L0, T.Fact{T.KnownUser{}, o, 0n, 0n})

def uex(xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case h <> t:
      uclause(h, L0) && uex(t, L0)

def iu(+P0: List<&2, T.Fact>) -> Bool:
  allu(P0) && uex(P0, P0)

# Every synced user is a known user.
def IU(+xs: List<&2, T.Fact>) -> Bool:
  iu(P.proj(ucodes(), xs))

def uclause_at(+h: T.Fact, +x: T.Fact, +L0: List<&2, T.Fact>, e: {uclause(h, L0) == True{} : Bool}, he: {F.fact_eq(h, x) == True{} : Bool}) -> {uclause(x, L0) == True{} : Bool}:
  %FL.fact_eq_eq(h, x, he) : {uclause(_, L0) == True{} : Bool}
  e

def uex_mem(xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +x: T.Fact, e: {uex(xs, L0) == True{} : Bool}, m: {F.has(xs, x) == True{} : Bool}) -> {uclause(x, L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({uclause(x, L0) == True{} : Bool}, m)
    case +h <> +t:
      +e2 = e
      FL.or_elim(F.fact_eq(h, x), F.has(t, x), {uclause(x, L0) == True{} : Bool}, m, he => uclause_at(h, x, L0, L.and_l(uclause(h, L0), uex(t, L0), e2), he), hr => uex_mem(t, L0, x, L.and_r(uclause(h, L0), uex(t, L0), e2), hr))

def in_u(+xs: List<&2, T.Fact>, +x: T.Fact, e: {F.has(xs, x) == True{} : Bool}, k: {P.in_fact(ucodes(), x) == True{} : Bool}) -> {F.has(P.proj(ucodes(), xs), x) == True{} : Bool}:
  %Equal.sym(Bool, F.has(P.proj(ucodes(), xs), x), F.has(xs, x) && P.in_fact(ucodes(), x), P.has_proj(ucodes(), xs, x)) : {_ == True{} : Bool}
  Ox.and_true(F.has(xs, x), P.in_fact(ucodes(), x), e, k)

def out_u(+xs: List<&2, T.Fact>, +x: T.Fact, e: {F.has(P.proj(ucodes(), xs), x) == True{} : Bool}) -> {F.has(xs, x) == True{} : Bool}:
  L.and_l(F.has(xs, x), P.in_fact(ucodes(), x), Equal.trans(Bool, F.has(xs, x) && P.in_fact(ucodes(), x), F.has(P.proj(ucodes(), xs), x), True{}, Equal.sym(Bool, F.has(P.proj(ucodes(), xs), x), F.has(xs, x) && P.in_fact(ucodes(), x), P.has_proj(ucodes(), xs, x)), e))

# A synced user flag implies the known user flag.
def su_known(+xs: List<&2, T.Fact>, +u: Nat, inv: {IU(xs) == True{} : Bool}, e: {F.flag(xs, T.SyncedUser{}, u) == True{} : Bool}) -> {F.flag(xs, T.KnownUser{}, u) == True{} : Bool}:
  out_u(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, uex_mem(P.proj(ucodes(), xs), P.proj(ucodes(), xs), T.Fact{T.SyncedUser{}, u, 0n, 0n}, L.and_r(allu(P.proj(ucodes(), xs)), uex(P.proj(ucodes(), xs), P.proj(ucodes(), xs)), inv), in_u(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}, e, {==})))
