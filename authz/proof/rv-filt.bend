import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/users.bend as Users
import ../kernel/mutations.bend as M
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./rv-lib.bend as RV

def rv_rm(xs: List<&2, T.Fact>, +g: T.Fact, +L0: List<&2, T.Fact>, e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(F.remove(xs, g), L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      RV.rv_fp(L0, h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), L.and_l(RV.rok(L0, h), RV.rv(t, L0), e2), rv_rm(t, g, L0, L.and_r(RV.rok(L0, h), RV.rv(t, L0), e2)))

def rv_df(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +L0: List<&2, T.Fact>, e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(F.drop_field(xs, rel, id), L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      RV.rv_fp(L0, T.Fact{r, o, u, v}, F.drop_field(t, rel, id), Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, id)), L.and_l(RV.rok(L0, T.Fact{r, o, u, v}), RV.rv(t, L0), e2), rv_df(t, rel, id, L0, L.and_r(RV.rok(L0, T.Fact{r, o, u, v}), RV.rv(t, L0), e2)))

def rv_pt(xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +root: Nat, +L0: List<&2, T.Fact>, e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(M.prune_subtree(xs, ys, root), L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      RV.rv_fp(L0, h, M.prune_subtree(t, ys, root), M.keep_after_delete(ys, root, h), L.and_l(RV.rok(L0, h), RV.rv(t, L0), e2), rv_pt(t, ys, root, L0, L.and_r(RV.rok(L0, h), RV.rv(t, L0), e2)))

def rv_pr(xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +v: Nat, +L0: List<&2, T.Fact>, e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(Users.prune(xs, ys, v), L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      RV.rv_fp(L0, h, Users.prune(t, ys, v), Users.keep(ys, v, h), L.and_l(RV.rok(L0, h), RV.rv(t, L0), e2), rv_pr(t, ys, v, L0, L.and_r(RV.rok(L0, h), RV.rv(t, L0), e2)))

def rv_dag(xs: List<&2, T.Fact>, +a: Nat, +L0: List<&2, T.Fact>, e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(Users.drop_agent_grants(xs, a), L0) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      RV.rv_fp(L0, T.Fact{r, o, u, v}, Users.drop_agent_grants(t, a), Bool.not(F.same_relation(r, T.GrantAgent{}) && Nat.is_eq(u, a)), L.and_l(RV.rok(L0, T.Fact{r, o, u, v}), RV.rv(t, L0), e2), rv_dag(t, a, L0, L.and_r(RV.rok(L0, T.Fact{r, o, u, v}), RV.rv(t, L0), e2)))

def rv_dk(xs: List<&2, T.Fact>, key: T.Fact, +L0: List<&2, T.Fact>, e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(F.drop_key(xs, key), L0) == True{} : Bool}:
  match xs key:
    case Nil{} +k:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t T.Fact{+r, +o, +u, +v}:
      +e2 = e
      RV.rv_fp(L0, T.Fact{a, b, c, d}, F.drop_key(t, T.Fact{r, o, u, v}), Bool.not(F.same_relation(r, a) && Nat.is_eq(o, b) && Nat.is_eq(u, c)), L.and_l(RV.rok(L0, T.Fact{a, b, c, d}), RV.rv(t, L0), e2), rv_dk(t, T.Fact{r, o, u, v}, L0, L.and_r(RV.rok(L0, T.Fact{a, b, c, d}), RV.rv(t, L0), e2)))

def rv_put(+xs: List<&2, T.Fact>, +f: T.Fact, +L0: List<&2, T.Fact>, ef: {RV.rok(L0, f) == True{} : Bool}, +e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(F.put(xs, f), L0) == True{} : Bool}:
  Ox.and_true(RV.rok(L0, f), RV.rv(F.remove(xs, f), L0), ef, rv_rm(xs, f, L0, e))

def tbp(c: Bool, +acc: List<&2, T.Fact>, +o: Nat, +L0: List<&2, T.Fact>, +e: {RV.rv(acc, L0) == True{} : Bool}) -> {RV.rv(Bool.pick(List<&2, T.Fact>, c, F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), L0) == True{} : Bool}:
  match c:
    case True{}:
      rv_put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}, L0, {==}, e)
    case False{}:
      e

def rv_tb(scan: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +root: Nat, +acc: List<&2, T.Fact>, +L0: List<&2, T.Fact>, e: {RV.rv(acc, L0) == True{} : Bool}) -> {RV.rv(M.tombstones(scan, ys, root, acc), L0) == True{} : Bool}:
  match scan:
    case Nil{}:
      e
    case T.Fact{+rel, +o, +u, +v} <> +rest:
      rv_tb(rest, ys, root, Bool.pick(List<&2, T.Fact>, (F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(ys, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), L0, tbp((F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(ys, root, o), acc, o, L0, e))

def rap(c: Bool, +acc: List<&2, T.Fact>, +a: Nat, +L0: List<&2, T.Fact>, +e: {RV.rv(acc, L0) == True{} : Bool}) -> {RV.rv(Bool.pick(List<&2, T.Fact>, c, F.put(acc, T.Fact{T.AgentRevoked{}, a, 0n, 0n}), acc), L0) == True{} : Bool}:
  match c:
    case True{}:
      rv_put(acc, T.Fact{T.AgentRevoked{}, a, 0n, 0n}, L0, {==}, e)
    case False{}:
      e

def ra_step(rel: T.Relation, +a: Nat, +owner: Nat, -v: Nat, -rest: List<&2, T.Fact>, +u: Nat, +acc: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +e: {RV.rv(acc, L0) == True{} : Bool}, ih: @acc2: List<&2, T.Fact> -> {RV.rv(acc2, L0) == True{} : Bool} -> {RV.rv(Users.reserve_agents(rest, u, acc2), L0) == True{} : Bool}) -> {RV.rv(Users.reserve_agents(T.Fact{rel, a, owner, v} <> rest, u, acc), L0) == True{} : Bool}:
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
      ih(Bool.pick(List<&2, T.Fact>, Nat.is_eq(owner, u), F.put(acc, T.Fact{T.AgentRevoked{}, a, 0n, 0n}), acc), rap(Nat.is_eq(owner, u), acc, a, L0, e))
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

def rv_ra(scan: List<&2, T.Fact>, +u: Nat, +acc: List<&2, T.Fact>, +L0: List<&2, T.Fact>, e: {RV.rv(acc, L0) == True{} : Bool}) -> {RV.rv(Users.reserve_agents(scan, u, acc), L0) == True{} : Bool}:
  match scan:
    case Nil{}:
      e
    case T.Fact{+rel, +a, +owner, +v} <> +rest:
      ra_step(rel, a, owner, v, rest, u, acc, L0, e, acc2 => e2 => rv_ra(rest, u, acc2, L0, e2))
