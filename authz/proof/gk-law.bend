import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../laws/support.bend as S
import ../laws/transition-effects.bend as Effects
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./gk.bend as GK
import ./uq-reach.bend as UR
import ./rv-lib.bend as RV
import ./rv-reach.bend as RVR
import ./gk-count.bend as GC

def rok_f(+L0: List<&2, T.Fact>, +q: T.Relation, -o: Nat, +u: Nat, -v: Nat, +a: Nat, eq: {Nat.is_eq(F.relation_code(q), 27n) == True{} : Bool}, eu: {u == a : Nat}, har: {F.has(L0, T.Fact{T.AgentRevoked{}, a, 0n, 0n}) == True{} : Bool}) -> {RV.rok(L0, T.Fact{q, o, u, v}) == False{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), 27n), True{}, eq) : {Bool.not(_) || Bool.not(F.has(L0, T.Fact{T.AgentRevoked{}, u, 0n, 0n})) == False{} : Bool}
  %Equal.sym(Nat, u, a, eu) : {False{} || Bool.not(F.has(L0, T.Fact{T.AgentRevoked{}, _, 0n, 0n})) == False{} : Bool}
  %Equal.sym(Bool, F.has(L0, T.Fact{T.AgentRevoked{}, a, 0n, 0n}), True{}, har) : {False{} || Bool.not(_) == False{} : Bool}
  {==}

def gv_pick(m: Bool, +q: T.Relation, +o: Nat, +u: Nat, +v: Nat, +t: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +a: Nat, +r: Nat, em: {F.fact_eq(T.Fact{q, o, u, v}, T.Fact{T.GrantAgent{}, r, a, v}) == m : Bool}, eh: {RV.rok(L0, T.Fact{q, o, u, v}) == True{} : Bool}, +har: {F.has(L0, T.Fact{T.AgentRevoked{}, a, 0n, 0n}) == True{} : Bool}, ih: {F.grant_value(t, T.Agent{a}, r) == 0n : Nat}) -> {Bool.pick(Nat, F.fact_eq(T.Fact{q, o, u, v}, T.Fact{T.GrantAgent{}, r, a, v}) || False{}, v, F.grant_value(t, T.Agent{a}, r)) == 0n : Nat}:
  match m:
    case True{}:
      +em2 = em
      +h1 = L.and_l(Nat.is_eq(F.relation_code(q), 27n) && Nat.is_eq(o, r) && Nat.is_eq(u, a), Nat.is_eq(v, v), em2)
      L.clash({Bool.pick(Nat, F.fact_eq(T.Fact{q, o, u, v}, T.Fact{T.GrantAgent{}, r, a, v}) || False{}, v, F.grant_value(t, T.Agent{a}, r)) == 0n : Nat}, RV.rok(L0, T.Fact{q, o, u, v}), eh, rok_f(L0, q, o, u, v, a, L.and_l(Nat.is_eq(F.relation_code(q), 27n), Nat.is_eq(o, r), L.and_l(Nat.is_eq(F.relation_code(q), 27n) && Nat.is_eq(o, r), Nat.is_eq(u, a), h1)), N.eq_of_is_eq(u, a, L.and_r(Nat.is_eq(F.relation_code(q), 27n) && Nat.is_eq(o, r), Nat.is_eq(u, a), h1)), har))
    case False{}:
      %Equal.sym(Bool, F.fact_eq(T.Fact{q, o, u, v}, T.Fact{T.GrantAgent{}, r, a, v}), False{}, em) : {Bool.pick(Nat, _ || False{}, v, F.grant_value(t, T.Agent{a}, r)) == 0n : Nat}
      ih

# A revoked agent's grant value is zero.
def gv0(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +a: Nat, +r: Nat, e: {RV.rv(scan, L0) == True{} : Bool}, +har: {F.has(L0, T.Fact{T.AgentRevoked{}, a, 0n, 0n}) == True{} : Bool}) -> {F.grant_value(scan, T.Agent{a}, r) == 0n : Nat}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +u, +v} <> +t:
      +e2 = e
      gv_pick(F.fact_eq(T.Fact{q, o, u, v}, T.Fact{T.GrantAgent{}, r, a, v}), q, o, u, v, t, L0, a, r, {==}, L.and_l(RV.rok(L0, T.Fact{q, o, u, v}), RV.rv(t, L0), e2), har, gv0(t, L0, a, r, L.and_r(RV.rok(L0, T.Fact{q, o, u, v}), RV.rv(t, L0), e2), har))

def imp(b: Bool, +xs: List<&2, T.Fact>, +a: Nat, +r: Nat, eb: {F.has(xs, T.Fact{T.AgentRevoked{}, a, 0n, 0n}) == b : Bool}, e: {RV.rv(xs, xs) == True{} : Bool}) -> {S.implies(b, Nat.is_eq(F.grant_value(xs, T.Agent{a}, r), 0n)) == True{} : Bool}:
  match b:
    case True{}:
      %Equal.sym(Nat, F.grant_value(xs, T.Agent{a}, r), 0n, gv0(xs, xs, a, r, e, eb)) : {Bool.not(True{}) || Nat.is_eq(_, 0n) == True{} : Bool}
      {==}
    case False{}:
      {==}

def Effects.grant_keys_are_unique(s, valid, g, r, a):
  +v2 = valid
  Ox.and_true(Nat.is_le(Effects.grant_count(R.snapshot(s), g, r), 1n), S.implies(F.flag(R.snapshot(s), T.AgentRevoked{}, a), Nat.is_eq(F.grant_value(R.snapshot(s), T.Agent{a}, r), 0n)), GC.count_le(R.snapshot(s), g, r, UR.reach(s, v2)), imp(F.flag(R.snapshot(s), T.AgentRevoked{}, a), R.snapshot(s), a, r, {==}, RVR.reach(s, v2)))
