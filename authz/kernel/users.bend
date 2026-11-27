import Base
import ./types.bend as T
import ./facts.bend as F

# Disable causes are independent; sync can clear only its own cause.
def disable(+xs: List<&2, T.Fact>, +actor: T.Actor, +u: Nat) -> List<&2, T.Fact>:
  match actor:
    case T.Sync{}: F.put(xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n})
    case other: F.put(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n})

def enable(+xs: List<&2, T.Fact>, +actor: T.Actor, +u: Nat) -> List<&2, T.Fact>:
  match actor:
    case T.Sync{}: F.put(F.remove(xs, T.Fact{T.SyncDisabled{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})
    case other: F.put(F.remove(xs, T.Fact{T.LocalDisabled{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})

# R94/95: Entra `active: false` provisions a user that only the sync can enable.
def provision(+xs: List<&2, T.Fact>, +u: Nat, +active: Bool) -> List<&2, T.Fact>:
  +known = F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n})
  Bool.pick(List<&2, T.Fact>, active, known, F.put(known, T.Fact{T.SyncDisabled{}, u, 0n, 0n}))

def owned(+xs: List<&2, T.Fact>, +a: Nat, +u: Nat) -> Bool:
  F.exists(F.field(xs, T.AgentOwner{}, a)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, a)), u)

def keep(+xs: List<&2, T.Fact>, +u: Nat, +f: T.Fact) -> Bool:
  match f:
    case T.Fact{r, o, who, v}:
      Bool.not((Nat.is_eq(o, u) && (F.same_relation(r, T.KnownUser{}) || F.same_relation(r, T.Active{}) || F.same_relation(r, T.Admin{}) || F.same_relation(r, T.CreatorUser{}) || F.same_relation(r, T.SyncedUser{}) || F.same_relation(r, T.SyncDisabled{}) || F.same_relation(r, T.LocalDisabled{}))) ||
        (Nat.is_eq(who, u) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.RestrictGrant{}) || F.same_relation(r, T.FolderCreator{}))) ||
        (owned(xs, o, u) && (F.same_relation(r, T.AgentOwner{}) || F.same_relation(r, T.AgentMaximum{}) || F.same_relation(r, T.AgentScope{}) || F.same_relation(r, T.AgentBounded{}))) ||
        (F.same_relation(r, T.GrantAgent{}) && owned(xs, who, u)))

def prune(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat) -> List<&2, T.Fact>:
  match scan:
    case Nil{}: Nil{}
    case h <> rest: List.filter.put(T.Fact, h, prune(rest, xs, u), keep(xs, u, h))

def reserve_agents(+scan: List<&2, T.Fact>, +u: Nat, +acc: List<&2, T.Fact>) -> List<&2, T.Fact>:
  match scan:
    case Nil{}: acc
    case T.Fact{T.AgentOwner{}, a, owner, v} <> rest:
      reserve_agents(rest, u, Bool.pick(List<&2, T.Fact>, Nat.is_eq(owner, u), F.put(acc, T.Fact{T.AgentRevoked{}, a, 0n, 0n}), acc))
    case h <> rest: reserve_agents(rest, u, acc)

def delete(+xs: List<&2, T.Fact>, +u: Nat) -> List<&2, T.Fact>:
  F.put(reserve_agents(xs, u, prune(xs, xs, u)), T.Fact{T.UserDeleted{}, u, 0n, 0n})

# Revoke retains owner/ceiling history but removes all unusable grant tuples.
def drop_agent_grants(+xs: List<&2, T.Fact>, +a: Nat) -> List<&2, T.Fact>:
  match xs:
    case Nil{}: Nil{}
    case +h <> rest:
      T.Fact{rel, object, who, rank} = h
      List.filter.put(T.Fact, h, drop_agent_grants(rest, a), Bool.not(F.same_relation(rel, T.GrantAgent{}) && Nat.is_eq(who, a)))
