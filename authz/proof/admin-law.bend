import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/seed.bend as Seed
import ../kernel/reachability.bend as RC
import ../laws/support.bend as S
import ../laws/admin.bend as Admin
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./inv-users-new.bend as UN
import ./inv-admin.bend as IA
import ./admin-facts.bend as AF
import ./admin-gen-z.bend as GZ
import ./admin-gen-sd.bend as GSD
import ./admin-gen-ld.bend as GLD
import ./admin-reach.bend as AR

def gz(+users: List<&2, Nat>, +seed: List<&2, T.Fact>, +a: Nat, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {IA.alla(P.proj(IA.zcodes(), List.append(&2, T.Fact, R.directory_facts(users), seed))) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, P.proj(IA.zcodes(), List.append(&2, T.Fact, R.directory_facts(users), seed)), List.append(&2, T.Fact, P.proj(IA.zcodes(), R.directory_facts(users)), P.proj(IA.zcodes(), seed)), P.proj_append(IA.zcodes(), R.directory_facts(users), seed)) : {IA.alla(_) == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(IA.zcodes(), R.directory_facts(users)), Nil{}, GZ.dir_z(users)) : {IA.alla(List.append(&2, T.Fact, _, P.proj(IA.zcodes(), seed))) == True{} : Bool}
  GZ.seed_z(seed, seed, a, users, v)

# The initial admin is active, and the seed adds no admin facts.
def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, +v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {IA.IA(R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  Ox.and_true(S.has_admin(R.snapshot(T.Genesis{a, users, seed}), R.snapshot(T.Genesis{a, users, seed})), IA.alla(P.proj(IA.zcodes(), R.snapshot(T.Genesis{a, users, seed}))), IA.ha_intro(R.snapshot(T.Genesis{a, users, seed}), R.snapshot(T.Genesis{a, users, seed}), a, UN.has_head(T.Fact{T.Admin{}, a, 0n, 0n}, T.Fact{T.KnownUser{}, a, 0n, 0n} <> T.Fact{T.Active{}, a, 0n, 0n} <> List.append(&2, T.Fact, R.directory_facts(users), seed)), AF.act4(F.has(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.KnownUser{}, a, 0n, 0n}), F.has(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.Active{}, a, 0n, 0n}), F.has(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.SyncDisabled{}, a, 0n, 0n}), F.has(R.snapshot(T.Genesis{a, users, seed}), T.Fact{T.LocalDisabled{}, a, 0n, 0n}), UN.has_head(T.Fact{T.KnownUser{}, a, 0n, 0n}, T.Fact{T.Active{}, a, 0n, 0n} <> List.append(&2, T.Fact, R.directory_facts(users), seed)), UN.has_head(T.Fact{T.Active{}, a, 0n, 0n}, List.append(&2, T.Fact, R.directory_facts(users), seed)), GSD.app_f(R.directory_facts(users), seed, T.Fact{T.SyncDisabled{}, a, 0n, 0n}, GSD.dir_sd(users, a), GSD.seed_sd(seed, seed, a, users, v)), GSD.app_f(R.directory_facts(users), seed, T.Fact{T.LocalDisabled{}, a, 0n, 0n}, GLD.dir_ld(users, a), GLD.seed_ld(seed, seed, a, users, v)))), gz(users, seed, a, v))

# Every reachable state keeps the admin invariant.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {IA.IA(R.snapshot(s)) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      AR.step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))

def Admin.active_admin_always_exists(s, valid):
  L.and_l(S.has_admin(R.snapshot(s), R.snapshot(s)), IA.alla(P.proj(IA.zcodes(), R.snapshot(s))), reach(s, valid))
