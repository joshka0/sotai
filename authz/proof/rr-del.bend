import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./has.bend as H
import ./rr-lib.bend as RR
import ./rr-filt.bend as RF

def same_kd(+h: T.Fact, +f: T.Fact, +xs: List<&2, T.Fact>, +root: Nat, e: {F.fact_eq(h, f) == True{} : Bool}) -> {M.keep_after_delete(xs, root, h) == M.keep_after_delete(xs, root, f) : Bool}:
  %Equal.sym(T.Fact, h, f, FL.fact_eq_eq(h, f, e)) : {M.keep_after_delete(xs, root, _) == M.keep_after_delete(xs, root, f) : Bool}
  {==}

def has_pt(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat, +f: T.Fact) -> {F.has(M.prune_subtree(scan, xs, root), f) == F.has(scan, f) && M.keep_after_delete(xs, root, f) : Bool}:
  match scan:
    case Nil{}:
      {==}
    case +h <> +t:
      H.fstep(h, M.prune_subtree(t, xs, root), f, M.keep_after_delete(xs, root, h), F.fact_eq(h, f), F.has(t, f), M.keep_after_delete(xs, root, f), {==}, has_pt(t, xs, root, f), e => same_kd(h, f, xs, root, e))

def tbm(c: Bool, +acc: List<&2, T.Fact>, +o: Nat, +x: T.Fact, +e: {F.has(acc, x) == True{} : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, c, F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), x) == True{} : Bool}:
  match c:
    case True{}:
      H.put_mono(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}, x, e)
    case False{}:
      e

# Tombstones only add facts.
def tb_mono(scan: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +root: Nat, +acc: List<&2, T.Fact>, +x: T.Fact, e: {F.has(acc, x) == True{} : Bool}) -> {F.has(M.tombstones(scan, ys, root, acc), x) == True{} : Bool}:
  match scan:
    case Nil{}:
      e
    case T.Fact{+rel, +o, +u, +v} <> +rest:
      tb_mono(rest, ys, root, Bool.pick(List<&2, T.Fact>, (F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(ys, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc), x, tbm((F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(ys, root, o), acc, o, x, e))

def kd_has(+xs: List<&2, T.Fact>, +root: Nat, +o: Nat, eh: {F.has(xs, T.Fact{T.Restricted{}, o, 0n, 0n}) == True{} : Bool}, k: {M.keep_after_delete(xs, root, T.Fact{T.Restricted{}, o, 0n, 0n}) == True{} : Bool}) -> {F.has(M.prune_subtree(xs, xs, root), T.Fact{T.Restricted{}, o, 0n, 0n}) == True{} : Bool}:
  %Equal.sym(Bool, F.has(M.prune_subtree(xs, xs, root), T.Fact{T.Restricted{}, o, 0n, 0n}), F.has(xs, T.Fact{T.Restricted{}, o, 0n, 0n}) && M.keep_after_delete(xs, root, T.Fact{T.Restricted{}, o, 0n, 0n}), has_pt(xs, xs, root, T.Fact{T.Restricted{}, o, 0n, 0n})) : {_ == True{} : Bool}
  Ox.and_true(F.has(xs, T.Fact{T.Restricted{}, o, 0n, 0n}), M.keep_after_delete(xs, root, T.Fact{T.Restricted{}, o, 0n, 0n}), eh, k)

def okd(+xs: List<&2, T.Fact>, +root: Nat, +o: Nat, +s: Nat, +v: Nat, k: {M.keep_after_delete(xs, root, T.Fact{T.RestrictGrant{}, o, s, v}) == True{} : Bool}, eh: {RR.rrok(xs, T.Fact{T.RestrictGrant{}, o, s, v}) == True{} : Bool}) -> {RR.rrok(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.RestrictGrant{}, o, s, v}) == True{} : Bool}:
  tb_mono(xs, xs, root, M.prune_subtree(xs, xs, root), T.Fact{T.Restricted{}, o, 0n, 0n}, kd_has(xs, root, o, eh, k))

def rd_step(rel: T.Relation, +o: Nat, +s: Nat, +v: Nat, -rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat, eh: {RR.rrok(xs, T.Fact{rel, o, s, v}) == True{} : Bool}, ih: {RR.rr(M.prune_subtree(rest, xs, root), M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root))) == True{} : Bool}) -> {RR.rr(M.prune_subtree(T.Fact{rel, o, s, v} <> rest, xs, root), M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root))) == True{} : Bool}:
  match rel:
    case T.KnownUser{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.KnownUser{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.KnownUser{}, o, s, v}), {==}, ih)
    case T.Active{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.Active{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.Active{}, o, s, v}), {==}, ih)
    case T.Admin{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.Admin{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.Admin{}, o, s, v}), {==}, ih)
    case T.CreatorUser{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.CreatorUser{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.CreatorUser{}, o, s, v}), {==}, ih)
    case T.CreatorGroup{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.CreatorGroup{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.CreatorGroup{}, o, s, v}), {==}, ih)
    case T.LocalGroup{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.LocalGroup{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.LocalGroup{}, o, s, v}), {==}, ih)
    case T.SyncedGroup{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.SyncedGroup{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.SyncedGroup{}, o, s, v}), {==}, ih)
    case T.MemberUser{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.MemberUser{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.MemberUser{}, o, s, v}), {==}, ih)
    case T.MemberGroup{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.MemberGroup{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.MemberGroup{}, o, s, v}), {==}, ih)
    case T.GroupManager{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.GroupManager{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.GroupManager{}, o, s, v}), {==}, ih)
    case T.Space{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.Space{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.Space{}, o, s, v}), {==}, ih)
    case T.Folder{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.Folder{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.Folder{}, o, s, v}), {==}, ih)
    case T.Page{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.Page{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.Page{}, o, s, v}), {==}, ih)
    case T.Tombstone{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.Tombstone{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.Tombstone{}, o, s, v}), {==}, ih)
    case T.GrantUser{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.GrantUser{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.GrantUser{}, o, s, v}), {==}, ih)
    case T.GrantGroup{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.GrantGroup{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.GrantGroup{}, o, s, v}), {==}, ih)
    case T.Restricted{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.Restricted{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.Restricted{}, o, s, v}), {==}, ih)
    case T.Published{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.Published{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.Published{}, o, s, v}), {==}, ih)
    case T.AgentOwner{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.AgentOwner{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.AgentOwner{}, o, s, v}), {==}, ih)
    case T.AgentMaximum{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.AgentMaximum{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.AgentMaximum{}, o, s, v}), {==}, ih)
    case T.AgentScope{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.AgentScope{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.AgentScope{}, o, s, v}), {==}, ih)
    case T.AgentBounded{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.AgentBounded{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.AgentBounded{}, o, s, v}), {==}, ih)
    case T.AgentRevoked{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.AgentRevoked{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.AgentRevoked{}, o, s, v}), {==}, ih)
    case T.LinkTarget{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.LinkTarget{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.LinkTarget{}, o, s, v}), {==}, ih)
    case T.LinkCreator{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.LinkCreator{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.LinkCreator{}, o, s, v}), {==}, ih)
    case T.LinkExpiry{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.LinkExpiry{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.LinkExpiry{}, o, s, v}), {==}, ih)
    case T.LinkRevoked{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.LinkRevoked{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.LinkRevoked{}, o, s, v}), {==}, ih)
    case T.FolderCreator{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.FolderCreator{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.FolderCreator{}, o, s, v}), {==}, ih)
    case T.GrantAgent{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.GrantAgent{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.GrantAgent{}, o, s, v}), {==}, ih)
    case T.RestrictGrant{}:
      RR.rr_fp2(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.RestrictGrant{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.RestrictGrant{}, o, s, v}), k => okd(xs, root, o, s, v, k, eh), ih)
    case T.UsedId{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.UsedId{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.UsedId{}, o, s, v}), {==}, ih)
    case T.SyncedUser{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.SyncedUser{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.SyncedUser{}, o, s, v}), {==}, ih)
    case T.GroupDeleted{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.GroupDeleted{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.GroupDeleted{}, o, s, v}), {==}, ih)
    case T.SyncDisabled{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.SyncDisabled{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.SyncDisabled{}, o, s, v}), {==}, ih)
    case T.LocalDisabled{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.LocalDisabled{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.LocalDisabled{}, o, s, v}), {==}, ih)
    case T.UserDeleted{}:
      RR.rr_fp(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), T.Fact{T.UserDeleted{}, o, s, v}, M.prune_subtree(rest, xs, root), M.keep_after_delete(xs, root, T.Fact{T.UserDeleted{}, o, s, v}), {==}, ih)

def rr_pd(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat, e: {RR.rr(scan, xs) == True{} : Bool}) -> {RR.rr(M.prune_subtree(scan, xs, root), M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root))) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+rel, +o, +s, +v} <> +rest:
      +e2 = e
      rd_step(rel, o, s, v, rest, xs, root, L.and_l(RR.rrok(xs, T.Fact{rel, o, s, v}), RR.rr(rest, xs), e2), rr_pd(rest, xs, root, L.and_r(RR.rrok(xs, T.Fact{rel, o, s, v}), RR.rr(rest, xs), e2)))

# Deletion drops an origin exactly when it drops the restriction.
def rr_del(+xs: List<&2, T.Fact>, +root: Nat, e: {RR.rr(xs, xs) == True{} : Bool}) -> {RR.rr(M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root))) == True{} : Bool}:
  RF.rr_tb(xs, xs, root, M.prune_subtree(xs, xs, root), M.tombstones(xs, xs, root, M.prune_subtree(xs, xs, root)), rr_pd(xs, xs, root, e))
