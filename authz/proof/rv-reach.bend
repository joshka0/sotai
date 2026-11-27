import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./seed-out.bend as SO
import ./uq-lib.bend as U
import ./ao-reach.bend as AOR
import ./rv-lib.bend as RV
import ./rv-step.bend as RS

def ro_out(+L0: List<&2, T.Fact>, +r: T.Relation, -o: Nat, +u: Nat, -v: Nat, e: {Bool.not(P.in_fact([27n], T.Fact{r, o, u, v})) == True{} : Bool}) -> {RV.rok(L0, T.Fact{r, o, u, v}) == True{} : Bool}:
  %N.is_eq_sym(27n, F.relation_code(r)) : {Bool.not(_) || Bool.not(F.has(L0, T.Fact{T.AgentRevoked{}, u, 0n, 0n})) == True{} : Bool}
  L.or_true_l(Bool.not(Nat.is_eq(27n, F.relation_code(r))), Bool.not(F.has(L0, T.Fact{T.AgentRevoked{}, u, 0n, 0n})), L.not_false(Nat.is_eq(27n, F.relation_code(r)), L.or_false_l(Nat.is_eq(27n, F.relation_code(r)), False{}, L.not_true(Nat.is_eq(27n, F.relation_code(r)) || False{}, e))))

def rv_out(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, e: {SO.allout([27n], scan) == True{} : Bool}) -> {RV.rv(scan, L0) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      Ox.and_true(RV.rok(L0, T.Fact{r, o, u, v}), RV.rv(t, L0), ro_out(L0, r, o, u, v, L.and_l(Bool.not(P.in_fact([27n], T.Fact{r, o, u, v})), SO.allout([27n], t), e2)), rv_out(t, L0, L.and_r(Bool.not(P.in_fact([27n], T.Fact{r, o, u, v})), SO.allout([27n], t), e2)))

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {RV.rv(R.snapshot(T.Genesis{a, users, seed}), R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  rv_out(R.snapshot(T.Genesis{a, users, seed}), R.snapshot(T.Genesis{a, users, seed}), SO.out_app([27n], R.directory_facts(users), seed, SO.dir_out([27n], users, {==}, {==}), SO.seed_out([27n], seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, v)))

# In every reachable state a revoked agent holds no grant.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {RV.rv(R.snapshot(s), R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      +vb = L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)
      RS.step(R.snapshot(before), actor, cmd, at, reach(before, vb), AOR.reach(before, vb), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
