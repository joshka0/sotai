import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/reachability.bend as RC
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./inv-admin.bend as IA
import ./zg-step.bend as ZS

def dir_z(users: List<&2, Nat>) -> {P.proj([5n, 6n], R.directory_facts(users)) == Nil{} : List<&2, T.Fact>}:
  match users:
    case Nil{}:
      {==}
    case u <> rest:
      dir_z(rest)

def sz_step(r: T.Relation, +u: Nat, +z: Nat, +w: Nat, -rest: List<&2, T.Fact>, -all: List<&2, T.Fact>, -a: Nat, -users: List<&2, Nat>, ef: {Seed.seed_fact(all, a, users, T.Fact{r, u, z, w}) == True{} : Bool}, ih: {IA.alla(P.proj([5n, 6n], rest)) == True{} : Bool}) -> {IA.alla(P.proj([5n, 6n], T.Fact{r, u, z, w} <> rest)) == True{} : Bool}:
  match r:
    case T.KnownUser{}:
      ih
    case T.Active{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.Active{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.Admin{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.Admin{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.CreatorUser{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.CreatorUser{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.CreatorGroup{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.CreatorGroup{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.LocalGroup{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.LocalGroup{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.SyncedGroup{}:
      +ef2 = ef
      Ox.and_true(Nat.is_eq(z, 0n) && Nat.is_eq(w, 0n), IA.alla(P.proj([5n, 6n], rest)), Ox.and_true(Nat.is_eq(z, 0n), Nat.is_eq(w, 0n), L.and_r(Nat.is_gt(u, 0n), Nat.is_eq(z, 0n), L.and_l(Nat.is_gt(u, 0n) && Nat.is_eq(z, 0n), Nat.is_eq(w, 0n), ef2)), L.and_r(Nat.is_gt(u, 0n) && Nat.is_eq(z, 0n), Nat.is_eq(w, 0n), ef2)), ih)
    case T.MemberUser{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.MemberUser{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.MemberGroup{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.MemberGroup{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.GroupManager{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.GroupManager{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.Space{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.Space{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.Folder{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.Folder{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.Page{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.Page{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.Tombstone{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.Tombstone{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.GrantUser{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.GrantUser{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.GrantGroup{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.GrantGroup{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.Restricted{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.Restricted{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.Published{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.Published{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.AgentOwner{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.AgentOwner{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.AgentMaximum{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.AgentMaximum{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.AgentScope{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.AgentScope{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.AgentBounded{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.AgentBounded{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.AgentRevoked{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.AgentRevoked{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.LinkTarget{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.LinkTarget{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.LinkCreator{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.LinkCreator{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.LinkExpiry{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.LinkExpiry{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.LinkRevoked{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.LinkRevoked{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.FolderCreator{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.FolderCreator{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.GrantAgent{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.GrantAgent{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.RestrictGrant{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.RestrictGrant{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.UsedId{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.UsedId{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.SyncedUser{}:
      ih
    case T.GroupDeleted{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.GroupDeleted{}, u, z, w} <> rest)) == True{} : Bool}, ef)
    case T.SyncDisabled{}:
      ih
    case T.LocalDisabled{}:
      ih
    case T.UserDeleted{}:
      L.absurd_ft({IA.alla(P.proj([5n, 6n], T.Fact{T.UserDeleted{}, u, z, w} <> rest)) == True{} : Bool}, ef)

def seed_z(scan: List<&2, T.Fact>, +all: List<&2, T.Fact>, +a: Nat, +users: List<&2, Nat>, e: {Seed.seed_valid(scan, all, a, users) == True{} : Bool}) -> {IA.alla(P.proj([5n, 6n], scan)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +u, +z, +w} <> +rest:
      +e2 = e
      sz_step(r, u, z, w, rest, all, a, users, L.and_l(Seed.seed_fact(all, a, users, T.Fact{r, u, z, w}), Seed.seed_valid(rest, all, a, users), e2), seed_z(rest, all, a, users, L.and_r(Seed.seed_fact(all, a, users, T.Fact{r, u, z, w}), Seed.seed_valid(rest, all, a, users), e2)))

def genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {IA.alla(P.proj([5n, 6n], R.snapshot(T.Genesis{a, users, seed}))) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, P.proj([5n, 6n], List.append(&2, T.Fact, R.directory_facts(users), seed)), List.append(&2, T.Fact, P.proj([5n, 6n], R.directory_facts(users)), P.proj([5n, 6n], seed)), P.proj_append([5n, 6n], R.directory_facts(users), seed)) : {IA.alla(_) == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj([5n, 6n], R.directory_facts(users)), Nil{}, dir_z(users)) : {IA.alla(List.append(&2, T.Fact, _, P.proj([5n, 6n], seed))) == True{} : Bool}
  seed_z(seed, seed, a, users, v)

# Group facts in every reachable state carry no subject or value.
def reach(s: T.State, valid: {RC.reachable(s) == True{} : Bool}) -> {IA.alla(P.proj([5n, 6n], R.snapshot(s))) == True{} : Bool}:
  match s:
    case T.Genesis{+a, +users, +seed}:
      genesis(a, users, seed, valid)
    case T.Event{+before, +actor, +cmd, +at}:
      +v = valid
      ZS.step(R.snapshot(before), actor, cmd, at, reach(before, L.and_l(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v)), L.and_r(RC.reachable(before), RC.permitted(C.decision(R.snapshot(before), actor, cmd, at)), v))
