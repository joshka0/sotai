import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./uq-lib.bend as U
import ./admin-facts.bend as AF

def ko(p: Bool, q: Bool, r: Bool, s: Bool, e: {Bool.not((p && False{}) || (q && False{}) || (r && False{}) || s) == True{} : Bool}) -> {s == False{} : Bool}:
  match p q r s:
    case True{} True{} True{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case True{} True{} True{} False{}:
      {==}
    case True{} True{} False{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case True{} True{} False{} False{}:
      {==}
    case True{} False{} True{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case True{} False{} True{} False{}:
      {==}
    case True{} False{} False{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case True{} False{} False{} False{}:
      {==}
    case False{} True{} True{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case False{} True{} True{} False{}:
      {==}
    case False{} True{} False{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case False{} True{} False{} False{}:
      {==}
    case False{} False{} True{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case False{} False{} True{} False{}:
      {==}
    case False{} False{} False{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case False{} False{} False{} False{}:
      {==}

# No owner fact names agent b with owner v.
def noao(scan: List<&2, T.Fact>, +b: Nat, +v: Nat) -> Bool:
  match scan:
    case Nil{}:
      True{}
    case T.Fact{r, o, s, w} <> t:
      Bool.not(Nat.is_eq(F.relation_code(r), 18n) && Nat.is_eq(o, b) && Nat.is_eq(s, v)) && noao(t, b, v)

def nt(x: Bool, e: {Bool.not(x && True{}) == True{} : Bool}) -> {x == False{} : Bool}:
  match x:
    case True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case False{}:
      {==}

def ra_put(c: Bool, +acc: List<&2, T.Fact>, +a: Nat, +b: Nat, ec: {Bool.not(Nat.is_eq(a, b) && c) == True{} : Bool}, +e1: {F.has(acc, T.Fact{T.AgentRevoked{}, b, 0n, 0n}) == False{} : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, c, F.put(acc, T.Fact{T.AgentRevoked{}, a, 0n, 0n}), acc), T.Fact{T.AgentRevoked{}, b, 0n, 0n}) == False{} : Bool}:
  match c:
    case True{}:
      AF.put_down(acc, T.Fact{T.AgentRevoked{}, a, 0n, 0n}, T.Fact{T.AgentRevoked{}, b, 0n, 0n}, e1, AF.fe_ne(T.AgentRevoked{}, a, b, nt(Nat.is_eq(a, b), ec)))
    case False{}:
      e1

def rd_step(rel: T.Relation, +a: Nat, +owner: Nat, -v: Nat, -rest: List<&2, T.Fact>, +u: Nat, +acc: List<&2, T.Fact>, +b: Nat, +e1: {F.has(acc, T.Fact{T.AgentRevoked{}, b, 0n, 0n}) == False{} : Bool}, eh: {Bool.not(Nat.is_eq(F.relation_code(rel), 18n) && Nat.is_eq(a, b) && Nat.is_eq(owner, u)) == True{} : Bool}, ih: @acc2: List<&2, T.Fact> -> {F.has(acc2, T.Fact{T.AgentRevoked{}, b, 0n, 0n}) == False{} : Bool} -> {F.has(Users.reserve_agents(rest, u, acc2), T.Fact{T.AgentRevoked{}, b, 0n, 0n}) == False{} : Bool}) -> {F.has(Users.reserve_agents(T.Fact{rel, a, owner, v} <> rest, u, acc), T.Fact{T.AgentRevoked{}, b, 0n, 0n}) == False{} : Bool}:
  match rel:
    case T.KnownUser{}:
      ih(acc, e1)
    case T.Active{}:
      ih(acc, e1)
    case T.Admin{}:
      ih(acc, e1)
    case T.CreatorUser{}:
      ih(acc, e1)
    case T.CreatorGroup{}:
      ih(acc, e1)
    case T.LocalGroup{}:
      ih(acc, e1)
    case T.SyncedGroup{}:
      ih(acc, e1)
    case T.MemberUser{}:
      ih(acc, e1)
    case T.MemberGroup{}:
      ih(acc, e1)
    case T.GroupManager{}:
      ih(acc, e1)
    case T.Space{}:
      ih(acc, e1)
    case T.Folder{}:
      ih(acc, e1)
    case T.Page{}:
      ih(acc, e1)
    case T.Tombstone{}:
      ih(acc, e1)
    case T.GrantUser{}:
      ih(acc, e1)
    case T.GrantGroup{}:
      ih(acc, e1)
    case T.Restricted{}:
      ih(acc, e1)
    case T.Published{}:
      ih(acc, e1)
    case T.AgentOwner{}:
      ih(Bool.pick(List<&2, T.Fact>, Nat.is_eq(owner, u), F.put(acc, T.Fact{T.AgentRevoked{}, a, 0n, 0n}), acc), ra_put(Nat.is_eq(owner, u), acc, a, b, eh, e1))
    case T.AgentMaximum{}:
      ih(acc, e1)
    case T.AgentScope{}:
      ih(acc, e1)
    case T.AgentBounded{}:
      ih(acc, e1)
    case T.AgentRevoked{}:
      ih(acc, e1)
    case T.LinkTarget{}:
      ih(acc, e1)
    case T.LinkCreator{}:
      ih(acc, e1)
    case T.LinkExpiry{}:
      ih(acc, e1)
    case T.LinkRevoked{}:
      ih(acc, e1)
    case T.FolderCreator{}:
      ih(acc, e1)
    case T.GrantAgent{}:
      ih(acc, e1)
    case T.RestrictGrant{}:
      ih(acc, e1)
    case T.UsedId{}:
      ih(acc, e1)
    case T.SyncedUser{}:
      ih(acc, e1)
    case T.GroupDeleted{}:
      ih(acc, e1)
    case T.SyncDisabled{}:
      ih(acc, e1)
    case T.LocalDisabled{}:
      ih(acc, e1)
    case T.UserDeleted{}:
      ih(acc, e1)

# Reservation revokes only agents that v owns.
def ra_down(scan: List<&2, T.Fact>, +u: Nat, +acc: List<&2, T.Fact>, +b: Nat, e1: {F.has(acc, T.Fact{T.AgentRevoked{}, b, 0n, 0n}) == False{} : Bool}, e2: {noao(scan, b, u) == True{} : Bool}) -> {F.has(Users.reserve_agents(scan, u, acc), T.Fact{T.AgentRevoked{}, b, 0n, 0n}) == False{} : Bool}:
  match scan:
    case Nil{}:
      e1
    case T.Fact{+rel, +a, +owner, +v} <> +rest:
      +e3 = e2
      rd_step(rel, a, owner, v, rest, u, acc, b, e1, L.and_l(Bool.not(Nat.is_eq(F.relation_code(rel), 18n) && Nat.is_eq(a, b) && Nat.is_eq(owner, u)), noao(rest, b, u), e3), acc2 => x => ra_down(rest, u, acc2, b, x, L.and_r(Bool.not(Nat.is_eq(F.relation_code(rel), 18n) && Nat.is_eq(a, b) && Nat.is_eq(owner, u)), noao(rest, b, u), e3)))
