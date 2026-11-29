import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/seed.bend as Seed
import ../kernel/reachability.bend as RC
import ./logic.bend as L
import ./proj.bend as P
import ./outcomes.bend as Ox
import ./inv-groups.bend as G
import ./inv-groups-new.bend as GN
import ./inv-groups-step.bend as GS

def df_nil(users: List<&2, Nat>) -> {P.proj(G.gcodes(), R.directory_facts(users)) == Nil{} : List<&2, T.Fact>}:
  match users:
    case Nil{}:
      {==}
    case u <> +rest:
      df_nil(rest)

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {G.IG(R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  +g2 = GN.gen(seed, seed, a, users, v)
  %Equal.sym(List<&2, T.Fact>, P.proj(G.gcodes(), List.append(&2, T.Fact, R.directory_facts(users), seed)), List.append(&2, T.Fact, P.proj(G.gcodes(), R.directory_facts(users)), P.proj(G.gcodes(), seed)), P.proj_append(G.gcodes(), R.directory_facts(users), seed)) : {G.ig(_) == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(G.gcodes(), R.directory_facts(users)), Nil{}, df_nil(users)) : {G.ig(List.append(&2, T.Fact, _, P.proj(G.gcodes(), seed))) == True{} : Bool}
  Ox.and_true(G.allg(P.proj(G.gcodes(), seed)), G.excl(P.proj(G.gcodes(), seed), P.proj(G.gcodes(), seed)), L.and_l(G.allg(P.proj(G.gcodes(), seed)), GN.noloc(P.proj(G.gcodes(), seed)), g2), GN.excl_noloc(P.proj(G.gcodes(), seed), P.proj(G.gcodes(), seed), L.and_r(G.allg(P.proj(G.gcodes(), seed)), GN.noloc(P.proj(G.gcodes(), seed)), g2)))

# Every reachable state satisfies the group invariant.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {G.IG(R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      GS.step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))

def flag_gt(+xs: List<&2, T.Fact>, +R0: T.Relation, +g: Nat, inv: {G.IG(xs) == True{} : Bool}, k: {P.in_fact(G.gcodes(), T.Fact{R0, g, 0n, 0n}) == True{} : Bool}, e: {F.flag(xs, R0, g) == True{} : Bool}) -> {Nat.is_gt(g, 0n) == True{} : Bool}:
  G.gok_pos(g, 0n, 0n, R0, G.allg_mem(P.proj(G.gcodes(), xs), T.Fact{R0, g, 0n, 0n}, L.and_l(G.allg(P.proj(G.gcodes(), xs)), G.excl(P.proj(G.gcodes(), xs), P.proj(G.gcodes(), xs)), inv), G.in_proj(xs, T.Fact{R0, g, 0n, 0n}, e, k)))
