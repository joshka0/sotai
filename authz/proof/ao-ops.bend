import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./has.bend as H
import ./proj.bend as P
import ./uq-lib.bend as U
import ./uq-filt.bend as UF
import ./uq-ops.bend as UO
import ./seed-out.bend as SO

def dfs_k(+r: T.Relation, +o: Nat, -s: Nat, -v: Nat, +a: Nat, -u: Nat, k: {Bool.not(F.same_relation(r, T.AgentOwner{}) && Nat.is_eq(o, a)) == True{} : Bool}) -> {Bool.not(U.sk(False{}, T.Fact{r, o, s, v}, T.Fact{T.AgentOwner{}, a, u, 0n})) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 18n) && Nat.is_eq(o, a) && True{}, Nat.is_eq(F.relation_code(r), 18n) && Nat.is_eq(o, a), H.andt(Nat.is_eq(F.relation_code(r), 18n) && Nat.is_eq(o, a))) : {Bool.not(_) == True{} : Bool}
  k

# After set_field the owner fact is the only one for its agent.
def nk_dfs(xs: List<&2, T.Fact>, +a: Nat, +u: Nat) -> {U.nk(False{}, F.drop_field(xs, T.AgentOwner{}, a), T.Fact{T.AgentOwner{}, a, u, 0n}) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      UO.nk_fp2(False{}, T.Fact{r, o, s, v}, F.drop_field(t, T.AgentOwner{}, a), Bool.not(F.same_relation(r, T.AgentOwner{}) && Nat.is_eq(o, a)), T.Fact{T.AgentOwner{}, a, u, 0n}, k => dfs_k(r, o, s, v, a, u, k), nk_dfs(t, a, u))

def ao_own(+xs: List<&2, T.Fact>, +a: Nat, owner: Maybe<&2, Nat>, +e: {U.uq(False{}, [18n], xs) == True{} : Bool}) -> {U.uq(False{}, [18n], R.agent_owner(xs, a, owner)) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      Ox.and_true(Bool.not(P.in_fact([18n], T.Fact{T.AgentOwner{}, a, u, 0n})) || U.nk(False{}, F.drop_field(xs, T.AgentOwner{}, a), T.Fact{T.AgentOwner{}, a, u, 0n}), U.uq(False{}, [18n], F.drop_field(xs, T.AgentOwner{}, a)), L.or_true_r2(Bool.not(P.in_fact([18n], T.Fact{T.AgentOwner{}, a, u, 0n})), U.nk(False{}, F.drop_field(xs, T.AgentOwner{}, a), T.Fact{T.AgentOwner{}, a, u, 0n}), nk_dfs(xs, a, u)), UF.uq_df(False{}, [18n], xs, T.AgentOwner{}, a, e))

def out_fp(+cs: List<&2, Nat>, +h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {Bool.not(P.in_fact(cs, h)) == True{} : Bool}, ed: {SO.allout(cs, D) == True{} : Bool}) -> {SO.allout(cs, List.filter.put(T.Fact, h, D, K)) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(Bool.not(P.in_fact(cs, h)), SO.allout(cs, D), eh, ed)
    case False{}:
      ed

def out_rm(+cs: List<&2, Nat>, xs: List<&2, T.Fact>, +g: T.Fact, e: {SO.allout(cs, xs) == True{} : Bool}) -> {SO.allout(cs, F.remove(xs, g)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      out_fp(cs, h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), L.and_l(Bool.not(P.in_fact(cs, h)), SO.allout(cs, t), e2), out_rm(cs, t, g, L.and_r(Bool.not(P.in_fact(cs, h)), SO.allout(cs, t), e2)))

def out_se(ss: List<&2, Nat>, +a: Nat) -> {SO.allout([18n], R.scope_entries(ss, a)) == True{} : Bool}:
  match ss:
    case Nil{}:
      {==}
    case +x <> +rest:
      Ox.and_true(True{}, SO.allout([18n], F.remove(R.scope_entries(rest, a), T.Fact{T.AgentScope{}, a, x, 0n})), {==}, out_rm([18n], R.scope_entries(rest, a), T.Fact{T.AgentScope{}, a, x, 0n}, out_se(rest, a)))

def out_sf(+a: Nat, sc: Maybe<&2, List<&2, Nat>>) -> {SO.allout([18n], R.scope_facts(a, sc)) == True{} : Bool}:
  match sc:
    case None{}:
      {==}
    case Some{+ss}:
      out_se(ss, a)

def uq_app_out(+w: Bool, +cs: List<&2, Nat>, I: List<&2, T.Fact>, +Y: List<&2, T.Fact>, ei: {SO.allout(cs, I) == True{} : Bool}, ey: {U.uq(w, cs, Y) == True{} : Bool}) -> {U.uq(w, cs, List.append(&2, T.Fact, I, Y)) == True{} : Bool}:
  match I:
    case Nil{}:
      ey
    case +h <> +t:
      +e2 = ei
      Ox.and_true(Bool.not(P.in_fact(cs, h)) || U.nk(w, List.append(&2, T.Fact, t, Y), h), U.uq(w, cs, List.append(&2, T.Fact, t, Y)), L.or_true_l(Bool.not(P.in_fact(cs, h)), U.nk(w, List.append(&2, T.Fact, t, Y), h), L.and_l(Bool.not(P.in_fact(cs, h)), SO.allout(cs, t), e2)), uq_app_out(w, cs, t, Y, L.and_r(Bool.not(P.in_fact(cs, h)), SO.allout(cs, t), e2), ey))
