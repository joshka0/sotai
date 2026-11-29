import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./admin-facts.bend as AF
import ./rv-lib.bend as RV
import ./rv-filt.bend as RF
import ./rv-del.bend as RD

def fp_down(+h: T.Fact, -D: List<&2, T.Fact>, K: Bool, +x: T.Fact, efe: {F.fact_eq(h, x) == False{} : Bool}, ed: {F.has(D, x) == False{} : Bool}) -> {F.has(List.filter.put(T.Fact, h, D, K), x) == False{} : Bool}:
  match K:
    case True{}:
      %Equal.sym(Bool, F.fact_eq(h, x), False{}, efe) : {_ || F.has(D, x) == False{} : Bool}
      ed
    case False{}:
      ed

def dag_down(xs: List<&2, T.Fact>, +a: Nat, +x: T.Fact, e: {F.has(xs, x) == False{} : Bool}) -> {F.has(Users.drop_agent_grants(xs, a), x) == False{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      fp_down(T.Fact{r, o, u, v}, Users.drop_agent_grants(t, a), Bool.not(F.same_relation(r, T.GrantAgent{}) && Nat.is_eq(u, a)), x, L.or_false_l(F.fact_eq(T.Fact{r, o, u, v}, x), F.has(t, x), e2), dag_down(t, a, x, L.or_false_r(F.fact_eq(T.Fact{r, o, u, v}, x), F.has(t, x), e2)))

def ne_sym(+u: Nat, +a: Nat, e: {Nat.is_eq(u, a) == False{} : Bool}) -> {Nat.is_eq(a, u) == False{} : Bool}:
  %N.is_eq_sym(u, a) : {_ == False{} : Bool}
  e

def okr(sg: Bool, +r: T.Relation, +o: Nat, +u: Nat, +v: Nat, +xs: List<&2, T.Fact>, +a: Nat, esg: {F.same_relation(r, T.GrantAgent{}) == sg : Bool}, k: {Bool.not(sg && Nat.is_eq(u, a)) == True{} : Bool}, eh: {Bool.not(sg) || Bool.not(F.has(xs, T.Fact{T.AgentRevoked{}, u, 0n, 0n})) == True{} : Bool}) -> {RV.rok(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), T.Fact{r, o, u, v}) == True{} : Bool}:
  match sg:
    case True{}:
      %Equal.sym(Bool, F.same_relation(r, T.GrantAgent{}), True{}, esg) : {Bool.not(_) || Bool.not(F.has(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), T.Fact{T.AgentRevoked{}, u, 0n, 0n})) == True{} : Bool}
      L.not_false(F.has(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), T.Fact{T.AgentRevoked{}, u, 0n, 0n}), AF.put_down(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}, T.Fact{T.AgentRevoked{}, u, 0n, 0n}, dag_down(xs, a, T.Fact{T.AgentRevoked{}, u, 0n, 0n}, L.not_true(F.has(xs, T.Fact{T.AgentRevoked{}, u, 0n, 0n}), eh)), AF.fe_ne(T.AgentRevoked{}, a, u, ne_sym(u, a, L.not_true(Nat.is_eq(u, a), k)))))
    case False{}:
      %Equal.sym(Bool, F.same_relation(r, T.GrantAgent{}), False{}, esg) : {Bool.not(_) || Bool.not(F.has(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), T.Fact{T.AgentRevoked{}, u, 0n, 0n})) == True{} : Bool}
      {==}

def rv_rvk(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +a: Nat, e: {RV.rv(scan, xs) == True{} : Bool}) -> {RV.rv(Users.drop_agent_grants(scan, a), F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n})) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      RD.rv_fp2(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), T.Fact{r, o, u, v}, Users.drop_agent_grants(t, a), Bool.not(F.same_relation(r, T.GrantAgent{}) && Nat.is_eq(u, a)), k => okr(F.same_relation(r, T.GrantAgent{}), r, o, u, v, xs, a, {==}, k, L.and_l(RV.rok(xs, T.Fact{r, o, u, v}), RV.rv(t, xs), e2)), rv_rvk(t, xs, a, L.and_r(RV.rok(xs, T.Fact{r, o, u, v}), RV.rv(t, xs), e2)))

# Revoking an agent drops its grants first.
def rv_rev(+xs: List<&2, T.Fact>, +a: Nat, e: {RV.rv(xs, xs) == True{} : Bool}) -> {RV.rv(F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n})) == True{} : Bool}:
  RF.rv_put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}, F.put(Users.drop_agent_grants(xs, a), T.Fact{T.AgentRevoked{}, a, 0n, 0n}), {==}, rv_rvk(xs, xs, a, e))
