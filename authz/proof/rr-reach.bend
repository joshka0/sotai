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
import ./ru-reach.bend as RUR
import ./rr-lib.bend as RR
import ./rr-step.bend as RS

def ro_out(+L0: List<&2, T.Fact>, +r: T.Relation, -o: Nat, -u: Nat, -v: Nat, e: {Bool.not(P.in_fact([28n], T.Fact{r, o, u, v})) == True{} : Bool}) -> {RR.rrok(L0, T.Fact{r, o, u, v}) == True{} : Bool}:
  %N.is_eq_sym(28n, F.relation_code(r)) : {Bool.not(_) || F.has(L0, T.Fact{T.Restricted{}, o, 0n, 0n}) == True{} : Bool}
  L.or_true_l(Bool.not(Nat.is_eq(28n, F.relation_code(r))), F.has(L0, T.Fact{T.Restricted{}, o, 0n, 0n}), L.not_false(Nat.is_eq(28n, F.relation_code(r)), L.or_false_l(Nat.is_eq(28n, F.relation_code(r)), False{}, L.not_true(Nat.is_eq(28n, F.relation_code(r)) || False{}, e))))

def rr_out(scan: List<&2, T.Fact>, +L0: List<&2, T.Fact>, e: {SO.allout([28n], scan) == True{} : Bool}) -> {RR.rr(scan, L0) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      Ox.and_true(RR.rrok(L0, T.Fact{r, o, u, v}), RR.rr(t, L0), ro_out(L0, r, o, u, v, L.and_l(Bool.not(P.in_fact([28n], T.Fact{r, o, u, v})), SO.allout([28n], t), e2)), rr_out(t, L0, L.and_r(Bool.not(P.in_fact([28n], T.Fact{r, o, u, v})), SO.allout([28n], t), e2)))

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {RR.rr(R.snapshot(T.Genesis{a, users, seed}), R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  rr_out(R.snapshot(T.Genesis{a, users, seed}), R.snapshot(T.Genesis{a, users, seed}), SO.out_app([28n], R.directory_facts(users), seed, SO.dir_out([28n], users, {==}, {==}), SO.seed_out([28n], seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, v)))

# In every reachable state a restriction origin names a restricted resource.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {RR.rr(R.snapshot(s), R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      +vb = L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)
      RS.step(R.snapshot(before), actor, cmd, at, reach(before, vb), RUR.reach(before, vb), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
