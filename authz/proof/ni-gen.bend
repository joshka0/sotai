import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./ni-lib.bend as NL

def allr_app(+n: Nat, X: List<&2, T.Fact>, +B: List<&2, T.Fact>, ea: {NL.allr(n, X) == True{} : Bool}, eb: {NL.allr(n, B) == True{} : Bool}) -> {NL.allr(n, List.append(&2, T.Fact, X, B)) == True{} : Bool}:
  match X:
    case Nil{}:
      eb
    case +h <> +t:
      +e2 = ea
      Ox.and_true(NL.ok(n, h), NL.allr(n, List.append(&2, T.Fact, t, B)), L.and_l(NL.ok(n, h), NL.allr(n, t), e2), allr_app(n, t, B, L.and_r(NL.ok(n, h), NL.allr(n, t), e2), eb))

def dir_ok(+n: Nat, users: List<&2, Nat>) -> {NL.allr(n, R.directory_facts(users)) == True{} : Bool}:
  match users:
    case Nil{}:
      {==}
    case u <> rest:
      dir_ok(n, rest)

def gs_step(r: T.Relation, -u: Nat, -z: Nat, -w: Nat, -rest: List<&2, T.Fact>, -all: List<&2, T.Fact>, -a: Nat, -users: List<&2, Nat>, +n: Nat, ef: {Seed.seed_fact(all, a, users, T.Fact{r, u, z, w}) == True{} : Bool}, ih: {NL.allr(n, rest) == True{} : Bool}) -> {NL.allr(n, T.Fact{r, u, z, w} <> rest) == True{} : Bool}:
  match r:
    case T.KnownUser{}:
      ih
    case T.Active{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.Active{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Admin{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.Admin{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.CreatorUser{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.CreatorUser{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.CreatorGroup{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.CreatorGroup{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.LocalGroup{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.LocalGroup{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.SyncedGroup{}:
      ih
    case T.MemberUser{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.MemberUser{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.MemberGroup{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.MemberGroup{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.GroupManager{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.GroupManager{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Space{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.Space{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Folder{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.Folder{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Page{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.Page{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Tombstone{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.Tombstone{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.GrantUser{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.GrantUser{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.GrantGroup{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.GrantGroup{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Restricted{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.Restricted{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.Published{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.Published{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.AgentOwner{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.AgentOwner{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.AgentMaximum{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.AgentMaximum{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.AgentScope{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.AgentScope{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.AgentBounded{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.AgentBounded{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.AgentRevoked{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.AgentRevoked{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.LinkTarget{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.LinkTarget{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.LinkCreator{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.LinkCreator{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.LinkExpiry{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.LinkExpiry{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.LinkRevoked{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.LinkRevoked{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.FolderCreator{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.FolderCreator{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.GrantAgent{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.GrantAgent{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.RestrictGrant{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.RestrictGrant{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.UsedId{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.UsedId{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.SyncedUser{}:
      ih
    case T.GroupDeleted{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.GroupDeleted{}, u, z, w} <> rest) == True{} : Bool}, ef)
    case T.SyncDisabled{}:
      ih
    case T.LocalDisabled{}:
      ih
    case T.UserDeleted{}:
      L.absurd_ft({NL.allr(n, T.Fact{T.UserDeleted{}, u, z, w} <> rest) == True{} : Bool}, ef)

def seed_ok(+n: Nat, scan: List<&2, T.Fact>, +all: List<&2, T.Fact>, +a: Nat, +users: List<&2, Nat>, e: {Seed.seed_valid(scan, all, a, users) == True{} : Bool}) -> {NL.allr(n, scan) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +u, +z, +w} <> +rest:
      +e2 = e
      gs_step(r, u, z, w, rest, all, a, users, n, L.and_l(Seed.seed_fact(all, a, users, T.Fact{r, u, z, w}), Seed.seed_valid(rest, all, a, users), e2), seed_ok(n, rest, all, a, users, L.and_r(Seed.seed_fact(all, a, users, T.Fact{r, u, z, w}), Seed.seed_valid(rest, all, a, users), e2)))

# The initial state holds no nodes and no reserved ids.
def ni_genesis(+a: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, v: {Seed.seed_valid(seed, seed, a, users) == True{} : Bool}) -> {NL.NI(R.snapshot(T.Genesis{a, users, seed})) == True{} : Bool}:
  allr_app(A.next_id(R.snapshot(T.Genesis{a, users, seed})), R.directory_facts(users), seed, dir_ok(A.next_id(R.snapshot(T.Genesis{a, users, seed})), users), seed_ok(A.next_id(R.snapshot(T.Genesis{a, users, seed})), seed, seed, a, users, v))
