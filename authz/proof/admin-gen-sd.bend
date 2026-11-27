import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/seed.bend as Seed
import ./logic.bend as L
import ./proj.bend as P
import ./inv-admin.bend as IA

def app_f(A: List<&2, T.Fact>, +B: List<&2, T.Fact>, +x: T.Fact, ea: {F.has(A, x) == False{} : Bool}, eb: {F.has(B, x) == False{} : Bool}) -> {F.has(List.append(&2, T.Fact, A, B), x) == False{} : Bool}:
  match A:
    case Nil{}:
      eb
    case +h <> +t:
      +ea2 = ea
      %Equal.sym(Bool, F.fact_eq(h, x), False{}, L.or_false_l(F.fact_eq(h, x), F.has(t, x), ea2)) : {_ || F.has(List.append(&2, T.Fact, t, B), x) == False{} : Bool}
      app_f(t, B, x, L.or_false_r(F.fact_eq(h, x), F.has(t, x), ea2), eb)

def dir_sd(users: List<&2, Nat>, +a: Nat) -> {F.has(R.directory_facts(users), T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}:
  match users:
    case Nil{}:
      {==}
    case u <> rest:
      dir_sd(rest, a)

def ssd_step(r: T.Relation, +u: Nat, +z: Nat, +w: Nat, -rest: List<&2, T.Fact>, +all: List<&2, T.Fact>, +a: Nat, +users: List<&2, Nat>, ef: {Seed.seed_fact(all, a, users, T.Fact{r, u, z, w}) == True{} : Bool}, ih: {F.has(rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}) -> {F.has(T.Fact{r, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}:
  match r:
    case T.KnownUser{}:
      ih
    case T.Active{}:
      L.absurd_ft({F.has(T.Fact{T.Active{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.Admin{}:
      L.absurd_ft({F.has(T.Fact{T.Admin{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.CreatorUser{}:
      L.absurd_ft({F.has(T.Fact{T.CreatorUser{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.CreatorGroup{}:
      L.absurd_ft({F.has(T.Fact{T.CreatorGroup{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.LocalGroup{}:
      L.absurd_ft({F.has(T.Fact{T.LocalGroup{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.SyncedGroup{}:
      ih
    case T.MemberUser{}:
      L.absurd_ft({F.has(T.Fact{T.MemberUser{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.MemberGroup{}:
      L.absurd_ft({F.has(T.Fact{T.MemberGroup{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.GroupManager{}:
      L.absurd_ft({F.has(T.Fact{T.GroupManager{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.Space{}:
      L.absurd_ft({F.has(T.Fact{T.Space{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.Folder{}:
      L.absurd_ft({F.has(T.Fact{T.Folder{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.Page{}:
      L.absurd_ft({F.has(T.Fact{T.Page{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.Tombstone{}:
      L.absurd_ft({F.has(T.Fact{T.Tombstone{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.GrantUser{}:
      L.absurd_ft({F.has(T.Fact{T.GrantUser{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.GrantGroup{}:
      L.absurd_ft({F.has(T.Fact{T.GrantGroup{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.Restricted{}:
      L.absurd_ft({F.has(T.Fact{T.Restricted{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.Published{}:
      L.absurd_ft({F.has(T.Fact{T.Published{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.AgentOwner{}:
      L.absurd_ft({F.has(T.Fact{T.AgentOwner{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.AgentMaximum{}:
      L.absurd_ft({F.has(T.Fact{T.AgentMaximum{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.AgentScope{}:
      L.absurd_ft({F.has(T.Fact{T.AgentScope{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.AgentBounded{}:
      L.absurd_ft({F.has(T.Fact{T.AgentBounded{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.AgentRevoked{}:
      L.absurd_ft({F.has(T.Fact{T.AgentRevoked{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.LinkTarget{}:
      L.absurd_ft({F.has(T.Fact{T.LinkTarget{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.LinkCreator{}:
      L.absurd_ft({F.has(T.Fact{T.LinkCreator{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.LinkExpiry{}:
      L.absurd_ft({F.has(T.Fact{T.LinkExpiry{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.LinkRevoked{}:
      L.absurd_ft({F.has(T.Fact{T.LinkRevoked{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.FolderCreator{}:
      L.absurd_ft({F.has(T.Fact{T.FolderCreator{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.GrantAgent{}:
      L.absurd_ft({F.has(T.Fact{T.GrantAgent{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.RestrictGrant{}:
      L.absurd_ft({F.has(T.Fact{T.RestrictGrant{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.UsedId{}:
      L.absurd_ft({F.has(T.Fact{T.UsedId{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.SyncedUser{}:
      ih
    case T.GroupDeleted{}:
      L.absurd_ft({F.has(T.Fact{T.GroupDeleted{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)
    case T.SyncDisabled{}:
      %Equal.sym(Bool, Nat.is_eq(u, a), False{}, L.not_true(Nat.is_eq(u, a), L.and_r(Seed.seed_user(a, users, all, u) && F.flag(all, T.SyncedUser{}, u), Nat.is_ne(u, a), L.and_l(Seed.seed_user(a, users, all, u) && F.flag(all, T.SyncedUser{}, u) && Nat.is_ne(u, a), Nat.is_eq(z, 0n), L.and_l(Seed.seed_user(a, users, all, u) && F.flag(all, T.SyncedUser{}, u) && Nat.is_ne(u, a) && Nat.is_eq(z, 0n), Nat.is_eq(w, 0n), ef))))) : {_ && Nat.is_eq(z, 0n) && Nat.is_eq(w, 0n) || F.has(rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}
      ih
    case T.LocalDisabled{}:
      ih
    case T.UserDeleted{}:
      L.absurd_ft({F.has(T.Fact{T.UserDeleted{}, u, z, w} <> rest, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}, ef)

def seed_sd(scan: List<&2, T.Fact>, +all: List<&2, T.Fact>, +a: Nat, +users: List<&2, Nat>, e: {Seed.seed_valid(scan, all, a, users) == True{} : Bool}) -> {F.has(scan, T.Fact{T.SyncDisabled{}, a, 0n, 0n}) == False{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +u, +z, +w} <> +rest:
      +e2 = e
      ssd_step(r, u, z, w, rest, all, a, users, L.and_l(Seed.seed_fact(all, a, users, T.Fact{r, u, z, w}), Seed.seed_valid(rest, all, a, users), e2), seed_sd(rest, all, a, users, L.and_r(Seed.seed_fact(all, a, users, T.Fact{r, u, z, w}), Seed.seed_valid(rest, all, a, users), e2)))

