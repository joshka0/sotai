import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as R
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P

# No fact of xs belongs to the listed relations.
def allout(+cs: List<&2, Nat>, xs: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case +h <> t:
      Bool.not(P.in_fact(cs, h)) && allout(cs, t)

def out_app(+cs: List<&2, Nat>, X: List<&2, T.Fact>, +B: List<&2, T.Fact>, ea: {allout(cs, X) == True{} : Bool}, eb: {allout(cs, B) == True{} : Bool}) -> {allout(cs, List.append(&2, T.Fact, X, B)) == True{} : Bool}:
  match X:
    case Nil{}:
      eb
    case +h <> +t:
      +e2 = ea
      Ox.and_true(Bool.not(P.in_fact(cs, h)), allout(cs, List.append(&2, T.Fact, t, B)), L.and_l(Bool.not(P.in_fact(cs, h)), allout(cs, t), e2), out_app(cs, t, B, L.and_r(Bool.not(P.in_fact(cs, h)), allout(cs, t), e2), eb))

def dir_out(+cs: List<&2, Nat>, users: List<&2, Nat>, +n0: {Sub.nat_member(cs, 0n) == False{} : Bool}, +n1: {Sub.nat_member(cs, 1n) == False{} : Bool}) -> {allout(cs, R.directory_facts(users)) == True{} : Bool}:
  match users:
    case Nil{}:
      {==}
    case u <> rest:
      Ox.and_true(Bool.not(Sub.nat_member(cs, 0n)), Bool.not(Sub.nat_member(cs, 1n)) && allout(cs, R.directory_facts(rest)), L.not_false(Sub.nat_member(cs, 0n), n0), Ox.and_true(Bool.not(Sub.nat_member(cs, 1n)), allout(cs, R.directory_facts(rest)), L.not_false(Sub.nat_member(cs, 1n), n1), dir_out(cs, rest, n0, n1)))

def so_step(r: T.Relation, -u: Nat, -z: Nat, -w: Nat, -rest: List<&2, T.Fact>, -all: List<&2, T.Fact>, -a: Nat, -users: List<&2, Nat>, +cs: List<&2, Nat>, +n0: {Sub.nat_member(cs, 0n) == False{} : Bool}, +n6: {Sub.nat_member(cs, 6n) == False{} : Bool}, +n30: {Sub.nat_member(cs, 30n) == False{} : Bool}, +n32: {Sub.nat_member(cs, 32n) == False{} : Bool}, +n33: {Sub.nat_member(cs, 33n) == False{} : Bool}, ef: {Seed.seed_fact(all, a, users, T.Fact{r, u, z, w}) == True{} : Bool}, ih: {allout(cs, rest) == True{} : Bool}) -> {allout(cs, T.Fact{r, u, z, w} <> rest) == True{} : Bool}:
  match r:
    case T.KnownUser{}:
      Ox.and_true(Bool.not(Sub.nat_member(cs, 0n)), allout(cs, rest), L.not_false(Sub.nat_member(cs, 0n), n0), ih)
    case T.Active{}:
      L.absurd_ft({allout(cs, T.Fact{T.Active{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Admin{}:
      L.absurd_ft({allout(cs, T.Fact{T.Admin{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.CreatorUser{}:
      L.absurd_ft({allout(cs, T.Fact{T.CreatorUser{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.CreatorGroup{}:
      L.absurd_ft({allout(cs, T.Fact{T.CreatorGroup{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.LocalGroup{}:
      L.absurd_ft({allout(cs, T.Fact{T.LocalGroup{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.SyncedGroup{}:
      Ox.and_true(Bool.not(Sub.nat_member(cs, 6n)), allout(cs, rest), L.not_false(Sub.nat_member(cs, 6n), n6), ih)
    case T.MemberUser{}:
      L.absurd_ft({allout(cs, T.Fact{T.MemberUser{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.MemberGroup{}:
      L.absurd_ft({allout(cs, T.Fact{T.MemberGroup{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.GroupManager{}:
      L.absurd_ft({allout(cs, T.Fact{T.GroupManager{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Space{}:
      L.absurd_ft({allout(cs, T.Fact{T.Space{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Folder{}:
      L.absurd_ft({allout(cs, T.Fact{T.Folder{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Page{}:
      L.absurd_ft({allout(cs, T.Fact{T.Page{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Tombstone{}:
      L.absurd_ft({allout(cs, T.Fact{T.Tombstone{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.GrantUser{}:
      L.absurd_ft({allout(cs, T.Fact{T.GrantUser{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.GrantGroup{}:
      L.absurd_ft({allout(cs, T.Fact{T.GrantGroup{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Restricted{}:
      L.absurd_ft({allout(cs, T.Fact{T.Restricted{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Published{}:
      L.absurd_ft({allout(cs, T.Fact{T.Published{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.AgentOwner{}:
      L.absurd_ft({allout(cs, T.Fact{T.AgentOwner{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.AgentMaximum{}:
      L.absurd_ft({allout(cs, T.Fact{T.AgentMaximum{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.AgentScope{}:
      L.absurd_ft({allout(cs, T.Fact{T.AgentScope{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.AgentBounded{}:
      L.absurd_ft({allout(cs, T.Fact{T.AgentBounded{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.AgentRevoked{}:
      L.absurd_ft({allout(cs, T.Fact{T.AgentRevoked{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.LinkTarget{}:
      L.absurd_ft({allout(cs, T.Fact{T.LinkTarget{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.LinkCreator{}:
      L.absurd_ft({allout(cs, T.Fact{T.LinkCreator{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.LinkExpiry{}:
      L.absurd_ft({allout(cs, T.Fact{T.LinkExpiry{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.LinkRevoked{}:
      L.absurd_ft({allout(cs, T.Fact{T.LinkRevoked{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.FolderCreator{}:
      L.absurd_ft({allout(cs, T.Fact{T.FolderCreator{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.GrantAgent{}:
      L.absurd_ft({allout(cs, T.Fact{T.GrantAgent{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.RestrictGrant{}:
      L.absurd_ft({allout(cs, T.Fact{T.RestrictGrant{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.UsedId{}:
      L.absurd_ft({allout(cs, T.Fact{T.UsedId{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.SyncedUser{}:
      Ox.and_true(Bool.not(Sub.nat_member(cs, 30n)), allout(cs, rest), L.not_false(Sub.nat_member(cs, 30n), n30), ih)
    case T.GroupDeleted{}:
      L.absurd_ft({allout(cs, T.Fact{T.GroupDeleted{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.SyncDisabled{}:
      Ox.and_true(Bool.not(Sub.nat_member(cs, 32n)), allout(cs, rest), L.not_false(Sub.nat_member(cs, 32n), n32), ih)
    case T.LocalDisabled{}:
      Ox.and_true(Bool.not(Sub.nat_member(cs, 33n)), allout(cs, rest), L.not_false(Sub.nat_member(cs, 33n), n33), ih)
    case T.UserDeleted{}:
      L.absurd_ft({allout(cs, T.Fact{T.UserDeleted{}, u, z, w} <> rest) == True{} : Bool}, ef)

def seed_out(+cs: List<&2, Nat>, scan: List<&2, T.Fact>, +all: List<&2, T.Fact>, +a: Nat, +users: List<&2, Nat>, +n0: {Sub.nat_member(cs, 0n) == False{} : Bool}, +n6: {Sub.nat_member(cs, 6n) == False{} : Bool}, +n30: {Sub.nat_member(cs, 30n) == False{} : Bool}, +n32: {Sub.nat_member(cs, 32n) == False{} : Bool}, +n33: {Sub.nat_member(cs, 33n) == False{} : Bool}, e: {Seed.seed_valid(scan, all, a, users) == True{} : Bool}) -> {allout(cs, scan) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +u, +z, +w} <> +rest:
      +e2 = e
      so_step(r, u, z, w, rest, all, a, users, cs, n0, n6, n30, n32, n33, L.and_l(Seed.seed_fact(all, a, users, T.Fact{r, u, z, w}), Seed.seed_valid(rest, all, a, users), e2), seed_out(cs, rest, all, a, users, n0, n6, n30, n32, n33, L.and_r(Seed.seed_fact(all, a, users, T.Fact{r, u, z, w}), Seed.seed_valid(rest, all, a, users), e2)))
