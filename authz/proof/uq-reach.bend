import Base
import ../kernel/types.bend as T
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./gk.bend as GK
import ./uq-lib.bend as U
import ./uq-frame.bend as UFr
import ./uq-step.bend as US
import ./seed-out.bend as SO

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {U.uq(True{}, GK.GC(), R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  UFr.uq_allout(True{}, GK.GC(), R.snapshot(T.Genesis{a, users, seed}), SO.out_app(GK.GC(), R.directory_facts(users), seed, SO.dir_out(GK.GC(), users, {==}, {==}), SO.seed_out(GK.GC(), seed, seed, a, users, {==}, {==}, {==}, {==}, {==}, v)))

# Every reachable state has distinct grant keys.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {U.uq(True{}, GK.GC(), R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      US.step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
