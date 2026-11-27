import Base
import ./types.bend as T
import ./facts.bend as F
import ./subjects.bend as S

def seed_count(+scan: List<&2, T.Fact>, +rel: T.Relation, +id: Nat) -> Nat:
  match scan:
    case Nil{}: 0n
    case T.Fact{r, o, u, v} <> rest:
      Nat.add(Bool.pick(Nat, F.same_relation(r, rel) && Nat.is_eq(o, id), 1n, 0n), seed_count(rest, rel, id))

def directory_valid(+users: List<&2, Nat>) -> Bool:
  match users:
    case Nil{}: True{}
    case u <> rest: Nat.is_gt(u, 0n) && directory_valid(rest)

def seed_user(+admin: Nat, +users: List<&2, Nat>, +seed: List<&2, T.Fact>, +u: Nat) -> Bool:
  Nat.is_gt(u, 0n) && (Nat.is_eq(admin, u) || S.nat_member(users, u) || F.flag(seed, T.KnownUser{}, u))

def seed_fact(+all: List<&2, T.Fact>, +admin: Nat, +users: List<&2, Nat>, +fact: T.Fact) -> Bool:
  match fact:
    case T.Fact{T.KnownUser{}, u, z, v}: Nat.is_gt(u, 0n) && Nat.is_eq(z, 0n) && Nat.is_eq(v, 0n)
    case T.Fact{T.SyncedGroup{}, g, z, v}: Nat.is_gt(g, 0n) && Nat.is_eq(z, 0n) && Nat.is_eq(v, 0n)
    case T.Fact{T.SyncedUser{}, u, z, v}: seed_user(admin, users, all, u) && Nat.is_eq(z, 0n) && Nat.is_eq(v, 0n)
    case T.Fact{T.SyncDisabled{}, u, z, v}: seed_user(admin, users, all, u) && F.flag(all, T.SyncedUser{}, u) && Nat.is_ne(u, admin) && Nat.is_eq(z, 0n) && Nat.is_eq(v, 0n)
    case T.Fact{T.LocalDisabled{}, u, z, v}: seed_user(admin, users, all, u) && Nat.is_ne(u, admin) && Nat.is_eq(z, 0n) && Nat.is_eq(v, 0n)
    case other: False{}

def seed_valid(+scan: List<&2, T.Fact>, +all: List<&2, T.Fact>, +admin: Nat, +users: List<&2, Nat>) -> Bool:
  match scan:
    case Nil{}: Nat.is_gt(admin, 0n) && directory_valid(users)
    case h <> rest: seed_fact(all, admin, users, h) && seed_valid(rest, all, admin, users)
