import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/audits.bend as AK
import ../laws/intent-audits.bend as IAu
import ./logic.bend as L
import ./nat.bend as N
import ./ep-mv2.bend as MV2
import ./sa-del.bend as SD

def fpk(I: Bool, -h: T.Fact, -P2: List<&2, T.Fact>) -> {List.filter.put(T.Fact, h, P2, I) == Bool.pick(List<&2, T.Fact>, I, h <> P2, P2) : List<&2, T.Fact>}:
  match I:
    case True{}:
      {==}
    case False{}:
      {==}

def fpF(+K: Bool, +I: Bool, -h: T.Fact, -P1: List<&2, T.Fact>, -P2: List<&2, T.Fact>, ek: {K == I : Bool}, ep: {P1 == P2 : List<&2, T.Fact>}) -> {List.filter.put(T.Fact, h, P1, K) == Bool.pick(List<&2, T.Fact>, I, h <> P2, P2) : List<&2, T.Fact>}:
  %Equal.sym(Bool, K, I, ek) : {List.filter.put(T.Fact, h, P1, _) == Bool.pick(List<&2, T.Fact>, I, h <> P2, P2) : List<&2, T.Fact>}
  %Equal.sym(List<&2, T.Fact>, P1, P2, ep) : {List.filter.put(T.Fact, h, _, I) == Bool.pick(List<&2, T.Fact>, I, h <> P2, P2) : List<&2, T.Fact>}
  fpk(I, h, P2)

def andc(a: Bool, b: Bool) -> {a && b == b && a : Bool}:
  match a b:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} True{}:
      {==}
    case False{} False{}:
      {==}

def mgr(rel: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +item: Nat, ih: {AK.moved_admin_grants(t, xs, item) == IAu.subtree_admin_grants(t, xs, item) : List<&2, T.Fact>}) -> {AK.moved_admin_grants(T.Fact{rel, o, s, v} <> t, xs, item) == IAu.subtree_admin_grants(T.Fact{rel, o, s, v} <> t, xs, item) : List<&2, T.Fact>}:
  match rel:
    case T.KnownUser{}:
      ih
    case T.Active{}:
      ih
    case T.Admin{}:
      ih
    case T.CreatorUser{}:
      ih
    case T.CreatorGroup{}:
      ih
    case T.LocalGroup{}:
      ih
    case T.SyncedGroup{}:
      ih
    case T.MemberUser{}:
      ih
    case T.MemberGroup{}:
      ih
    case T.GroupManager{}:
      ih
    case T.Space{}:
      ih
    case T.Folder{}:
      ih
    case T.Page{}:
      ih
    case T.Tombstone{}:
      ih
    case T.GrantUser{}:
      fpF(F.flag(xs, T.Admin{}, s) && Tree.beneath(xs, item, o), Tree.beneath(xs, item, o) && F.flag(xs, T.Admin{}, s), T.Fact{T.GrantUser{}, o, s, v}, AK.moved_admin_grants(t, xs, item), IAu.subtree_admin_grants(t, xs, item), andc(F.flag(xs, T.Admin{}, s), Tree.beneath(xs, item, o)), ih)
    case T.GrantGroup{}:
      ih
    case T.Restricted{}:
      ih
    case T.Published{}:
      ih
    case T.AgentOwner{}:
      ih
    case T.AgentMaximum{}:
      ih
    case T.AgentScope{}:
      ih
    case T.AgentBounded{}:
      ih
    case T.AgentRevoked{}:
      ih
    case T.LinkTarget{}:
      ih
    case T.LinkCreator{}:
      ih
    case T.LinkExpiry{}:
      ih
    case T.LinkRevoked{}:
      ih
    case T.FolderCreator{}:
      ih
    case T.GrantAgent{}:
      ih
    case T.RestrictGrant{}:
      ih
    case T.UsedId{}:
      ih
    case T.SyncedUser{}:
      ih
    case T.GroupDeleted{}:
      ih
    case T.SyncDisabled{}:
      ih
    case T.LocalDisabled{}:
      ih
    case T.UserDeleted{}:
      ih

# The kernel and the intent collect the same admin grants under a moved node.
def mgs(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +item: Nat) -> {AK.moved_admin_grants(scan, xs, item) == IAu.subtree_admin_grants(scan, xs, item) : List<&2, T.Fact>}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+rel, +o, +s, +v} <> +t:
      mgr(rel, o, s, v, t, xs, item, mgs(t, xs, item))

def mcb(b: Bool, +src: Nat, +dst: Nat, +space: Nat, eb: {Nat.is_eq(dst, space) == b : Bool}) -> {Bool.not(Nat.is_eq(src, dst)) && Nat.is_eq(space, dst) == b && Bool.not(Nat.is_eq(src, space)) : Bool}:
  match b:
    case True{}:
      %Equal.sym(Nat, dst, space, N.eq_of_is_eq(dst, space, eb)) : {Bool.not(Nat.is_eq(src, _)) && Nat.is_eq(space, _) == Bool.not(Nat.is_eq(src, space)) : Bool}
      %Equal.sym(Bool, Nat.is_eq(space, space), True{}, N.is_eq_refl(space)) : {Bool.not(Nat.is_eq(src, space)) && _ == Bool.not(Nat.is_eq(src, space)) : Bool}
      SD.ak(Bool.not(Nat.is_eq(src, space)))
    case False{}:
      L.and_false_r(Bool.not(Nat.is_eq(src, dst)), Nat.is_eq(space, dst), MV2.nes(space, dst, eb))

# A move is audited in the destination space when it leaves another space.
def mc(+src: Nat, +dst: Nat, +space: Nat) -> {Bool.not(Nat.is_eq(src, dst)) && Nat.is_eq(space, dst) == Nat.is_eq(dst, space) && Bool.not(Nat.is_eq(src, space)) : Bool}:
  mcb(Nat.is_eq(dst, space), src, dst, space, {==})
