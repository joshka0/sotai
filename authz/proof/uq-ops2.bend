import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/users.bend as Users
import ../kernel/mutations.bend as M
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ni-lib2.bend as NL2
import ./uq-lib.bend as U
import ./uq-filt.bend as UF
import ./uq-ops.bend as UO

def tbp(c: Bool, +w: Bool, +cs: List<&2, Nat>, +acc: List<&2, T.Fact>, +o: Nat, +n13: {Sub.nat_member(cs, 13n) == False{} : Bool}, +e: {U.uq(w, cs, acc) == True{} : Bool}) -> {U.uq(w, cs, Bool.pick(List<&2, T.Fact>, c, F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc)) == True{} : Bool}:
  match c:
    case True{}:
      UO.put_out(w, cs, acc, T.Fact{T.Tombstone{}, o, 0n, 0n}, n13, e)
    case False{}:
      e

def uq_tb(+w: Bool, +cs: List<&2, Nat>, scan: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +root: Nat, +acc: List<&2, T.Fact>, +n13: {Sub.nat_member(cs, 13n) == False{} : Bool}, e: {U.uq(w, cs, acc) == True{} : Bool}) -> {U.uq(w, cs, M.tombstones(scan, ys, root, acc)) == True{} : Bool}:
  match scan:
    case Nil{}:
      e
    case T.Fact{+rel, +o, +u, +v} <> +rest:
      uq_tb(w, cs, rest, ys, root, Bool.pick(List<&2, T.Fact>, (F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(ys, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), n13, tbp((F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(ys, root, o), w, cs, acc, o, n13, e))

def rap(c: Bool, +w: Bool, +cs: List<&2, Nat>, +acc: List<&2, T.Fact>, +a: Nat, +n22: {Sub.nat_member(cs, 22n) == False{} : Bool}, +e: {U.uq(w, cs, acc) == True{} : Bool}) -> {U.uq(w, cs, Bool.pick(List<&2, T.Fact>, c, F.put(acc, T.Fact{T.AgentRevoked{}, a, 0n, 0n}), acc)) == True{} : Bool}:
  match c:
    case True{}:
      UO.put_out(w, cs, acc, T.Fact{T.AgentRevoked{}, a, 0n, 0n}, n22, e)
    case False{}:
      e

def ra_step(rel: T.Relation, +a: Nat, +owner: Nat, -v: Nat, -rest: List<&2, T.Fact>, +u: Nat, +w: Bool, +cs: List<&2, Nat>, +acc: List<&2, T.Fact>, +n22: {Sub.nat_member(cs, 22n) == False{} : Bool}, +e: {U.uq(w, cs, acc) == True{} : Bool}, ih: @acc2: List<&2, T.Fact> -> {U.uq(w, cs, acc2) == True{} : Bool} -> {U.uq(w, cs, Users.reserve_agents(rest, u, acc2)) == True{} : Bool}) -> {U.uq(w, cs, Users.reserve_agents(T.Fact{rel, a, owner, v} <> rest, u, acc)) == True{} : Bool}:
  match rel:
    case T.KnownUser{}:
      ih(acc, e)
    case T.Active{}:
      ih(acc, e)
    case T.Admin{}:
      ih(acc, e)
    case T.CreatorUser{}:
      ih(acc, e)
    case T.CreatorGroup{}:
      ih(acc, e)
    case T.LocalGroup{}:
      ih(acc, e)
    case T.SyncedGroup{}:
      ih(acc, e)
    case T.MemberUser{}:
      ih(acc, e)
    case T.MemberGroup{}:
      ih(acc, e)
    case T.GroupManager{}:
      ih(acc, e)
    case T.Space{}:
      ih(acc, e)
    case T.Folder{}:
      ih(acc, e)
    case T.Page{}:
      ih(acc, e)
    case T.Tombstone{}:
      ih(acc, e)
    case T.GrantUser{}:
      ih(acc, e)
    case T.GrantGroup{}:
      ih(acc, e)
    case T.Restricted{}:
      ih(acc, e)
    case T.Published{}:
      ih(acc, e)
    case T.AgentOwner{}:
      ih(Bool.pick(List<&2, T.Fact>, Nat.is_eq(owner, u), F.put(acc, T.Fact{T.AgentRevoked{}, a, 0n, 0n}), acc), rap(Nat.is_eq(owner, u), w, cs, acc, a, n22, e))
    case T.AgentMaximum{}:
      ih(acc, e)
    case T.AgentScope{}:
      ih(acc, e)
    case T.AgentBounded{}:
      ih(acc, e)
    case T.AgentRevoked{}:
      ih(acc, e)
    case T.LinkTarget{}:
      ih(acc, e)
    case T.LinkCreator{}:
      ih(acc, e)
    case T.LinkExpiry{}:
      ih(acc, e)
    case T.LinkRevoked{}:
      ih(acc, e)
    case T.FolderCreator{}:
      ih(acc, e)
    case T.GrantAgent{}:
      ih(acc, e)
    case T.RestrictGrant{}:
      ih(acc, e)
    case T.UsedId{}:
      ih(acc, e)
    case T.SyncedUser{}:
      ih(acc, e)
    case T.GroupDeleted{}:
      ih(acc, e)
    case T.SyncDisabled{}:
      ih(acc, e)
    case T.LocalDisabled{}:
      ih(acc, e)
    case T.UserDeleted{}:
      ih(acc, e)

def uq_ra(+w: Bool, +cs: List<&2, Nat>, scan: List<&2, T.Fact>, +u: Nat, +acc: List<&2, T.Fact>, +n22: {Sub.nat_member(cs, 22n) == False{} : Bool}, e: {U.uq(w, cs, acc) == True{} : Bool}) -> {U.uq(w, cs, Users.reserve_agents(scan, u, acc)) == True{} : Bool}:
  match scan:
    case Nil{}:
      e
    case T.Fact{+rel, +a, +owner, +v} <> +rest:
      ra_step(rel, a, owner, v, rest, u, w, cs, acc, n22, e, acc2 => e2 => uq_ra(w, cs, rest, u, acc2, n22, e2))
