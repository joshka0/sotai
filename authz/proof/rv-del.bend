import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/users.bend as Users
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./uq-lib.bend as U
import ./admin-facts.bend as AF
import ./delete-user.bend as DU
import ./rv-lib.bend as RV
import ./rv-filt.bend as RF
import ./rv-ao.bend as RA
import ./rv-noao.bend as NO

def rv_fp2(+L0: List<&2, T.Fact>, +h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {K == True{} : Bool} -> {RV.rok(L0, h) == True{} : Bool}, ed: {RV.rv(D, L0) == True{} : Bool}) -> {RV.rv(List.filter.put(T.Fact, h, D, K), L0) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(RV.rok(L0, h), RV.rv(D, L0), eh({==}), ed)
    case False{}:
      ed

def pr_ar(+xs: List<&2, T.Fact>, +v: Nat, +b: Nat, hx: {F.has(xs, T.Fact{T.AgentRevoked{}, b, 0n, 0n}) == False{} : Bool}) -> {F.has(Users.prune(xs, xs, v), T.Fact{T.AgentRevoked{}, b, 0n, 0n}) == False{} : Bool}:
  %Equal.sym(Bool, F.has(Users.prune(xs, xs, v), T.Fact{T.AgentRevoked{}, b, 0n, 0n}), F.has(xs, T.Fact{T.AgentRevoked{}, b, 0n, 0n}) && Users.keep(xs, v, T.Fact{T.AgentRevoked{}, b, 0n, 0n}), DU.has_prune(xs, xs, v, T.Fact{T.AgentRevoked{}, b, 0n, 0n})) : {_ == False{} : Bool}
  L.and_false_l(F.has(xs, T.Fact{T.AgentRevoked{}, b, 0n, 0n}), Users.keep(xs, v, T.Fact{T.AgentRevoked{}, b, 0n, 0n}), hx)

def okd(+xs: List<&2, T.Fact>, +v: Nat, +o: Nat, +b: Nat, +w: Nat, k: {Users.keep(xs, v, T.Fact{T.GrantAgent{}, o, b, w}) == True{} : Bool}, eh: {RV.rok(xs, T.Fact{T.GrantAgent{}, o, b, w}) == True{} : Bool}, ao: {U.uq(False{}, [18n], xs) == True{} : Bool}) -> {RV.rok(Users.delete(xs, v), T.Fact{T.GrantAgent{}, o, b, w}) == True{} : Bool}:
  L.not_false(F.has(Users.delete(xs, v), T.Fact{T.AgentRevoked{}, b, 0n, 0n}), AF.put_down(Users.reserve_agents(xs, v, Users.prune(xs, xs, v)), T.Fact{T.UserDeleted{}, v, 0n, 0n}, T.Fact{T.AgentRevoked{}, b, 0n, 0n}, RA.ra_down(xs, v, Users.prune(xs, xs, v), b, pr_ar(xs, v, b, L.not_true(F.has(xs, T.Fact{T.AgentRevoked{}, b, 0n, 0n}), eh)), NO.ao_noao(xs, b, v, ao, RA.ko(Nat.is_eq(o, v), Nat.is_eq(b, v), F.exists(F.field(xs, T.AgentOwner{}, o)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, o)), v), F.exists(F.field(xs, T.AgentOwner{}, b)) && Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, b)), v), k))), {==}))

def rvd_step(rel: T.Relation, +o: Nat, +b: Nat, +w: Nat, -rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +v: Nat, eh: {RV.rok(xs, T.Fact{rel, o, b, w}) == True{} : Bool}, ih: {RV.rv(Users.prune(rest, xs, v), Users.delete(xs, v)) == True{} : Bool}, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}) -> {RV.rv(Users.prune(T.Fact{rel, o, b, w} <> rest, xs, v), Users.delete(xs, v)) == True{} : Bool}:
  match rel:
    case T.KnownUser{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.KnownUser{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.KnownUser{}, o, b, w}), {==}, ih)
    case T.Active{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.Active{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.Active{}, o, b, w}), {==}, ih)
    case T.Admin{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.Admin{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.Admin{}, o, b, w}), {==}, ih)
    case T.CreatorUser{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.CreatorUser{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.CreatorUser{}, o, b, w}), {==}, ih)
    case T.CreatorGroup{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.CreatorGroup{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.CreatorGroup{}, o, b, w}), {==}, ih)
    case T.LocalGroup{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.LocalGroup{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.LocalGroup{}, o, b, w}), {==}, ih)
    case T.SyncedGroup{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.SyncedGroup{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.SyncedGroup{}, o, b, w}), {==}, ih)
    case T.MemberUser{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.MemberUser{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.MemberUser{}, o, b, w}), {==}, ih)
    case T.MemberGroup{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.MemberGroup{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.MemberGroup{}, o, b, w}), {==}, ih)
    case T.GroupManager{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.GroupManager{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.GroupManager{}, o, b, w}), {==}, ih)
    case T.Space{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.Space{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.Space{}, o, b, w}), {==}, ih)
    case T.Folder{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.Folder{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.Folder{}, o, b, w}), {==}, ih)
    case T.Page{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.Page{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.Page{}, o, b, w}), {==}, ih)
    case T.Tombstone{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.Tombstone{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.Tombstone{}, o, b, w}), {==}, ih)
    case T.GrantUser{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.GrantUser{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.GrantUser{}, o, b, w}), {==}, ih)
    case T.GrantGroup{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.GrantGroup{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.GrantGroup{}, o, b, w}), {==}, ih)
    case T.Restricted{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.Restricted{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.Restricted{}, o, b, w}), {==}, ih)
    case T.Published{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.Published{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.Published{}, o, b, w}), {==}, ih)
    case T.AgentOwner{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.AgentOwner{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.AgentOwner{}, o, b, w}), {==}, ih)
    case T.AgentMaximum{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.AgentMaximum{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.AgentMaximum{}, o, b, w}), {==}, ih)
    case T.AgentScope{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.AgentScope{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.AgentScope{}, o, b, w}), {==}, ih)
    case T.AgentBounded{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.AgentBounded{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.AgentBounded{}, o, b, w}), {==}, ih)
    case T.AgentRevoked{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.AgentRevoked{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.AgentRevoked{}, o, b, w}), {==}, ih)
    case T.LinkTarget{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.LinkTarget{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.LinkTarget{}, o, b, w}), {==}, ih)
    case T.LinkCreator{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.LinkCreator{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.LinkCreator{}, o, b, w}), {==}, ih)
    case T.LinkExpiry{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.LinkExpiry{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.LinkExpiry{}, o, b, w}), {==}, ih)
    case T.LinkRevoked{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.LinkRevoked{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.LinkRevoked{}, o, b, w}), {==}, ih)
    case T.FolderCreator{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.FolderCreator{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.FolderCreator{}, o, b, w}), {==}, ih)
    case T.GrantAgent{}:
      rv_fp2(Users.delete(xs, v), T.Fact{T.GrantAgent{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.GrantAgent{}, o, b, w}), k => okd(xs, v, o, b, w, k, eh, ao), ih)
    case T.RestrictGrant{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.RestrictGrant{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.RestrictGrant{}, o, b, w}), {==}, ih)
    case T.UsedId{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.UsedId{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.UsedId{}, o, b, w}), {==}, ih)
    case T.SyncedUser{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.SyncedUser{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.SyncedUser{}, o, b, w}), {==}, ih)
    case T.GroupDeleted{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.GroupDeleted{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.GroupDeleted{}, o, b, w}), {==}, ih)
    case T.SyncDisabled{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.SyncDisabled{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.SyncDisabled{}, o, b, w}), {==}, ih)
    case T.LocalDisabled{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.LocalDisabled{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.LocalDisabled{}, o, b, w}), {==}, ih)
    case T.UserDeleted{}:
      RV.rv_fp(Users.delete(xs, v), T.Fact{T.UserDeleted{}, o, b, w}, Users.prune(rest, xs, v), Users.keep(xs, v, T.Fact{T.UserDeleted{}, o, b, w}), {==}, ih)

def rv_prd(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +v: Nat, +ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, e: {RV.rv(scan, xs) == True{} : Bool}) -> {RV.rv(Users.prune(scan, xs, v), Users.delete(xs, v)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+rel, +o, +b, +w} <> +rest:
      +e2 = e
      rvd_step(rel, o, b, w, rest, xs, v, L.and_l(RV.rok(xs, T.Fact{rel, o, b, w}), RV.rv(rest, xs), e2), rv_prd(rest, xs, v, ao, L.and_r(RV.rok(xs, T.Fact{rel, o, b, w}), RV.rv(rest, xs), e2)), ao)

# Deleting a user revokes exactly the agents whose grants it removes.
def rv_del(+xs: List<&2, T.Fact>, +v: Nat, ao: {U.uq(False{}, [18n], xs) == True{} : Bool}, e: {RV.rv(xs, xs) == True{} : Bool}) -> {RV.rv(Users.delete(xs, v), Users.delete(xs, v)) == True{} : Bool}:
  RF.rv_put(Users.reserve_agents(xs, v, Users.prune(xs, xs, v)), T.Fact{T.UserDeleted{}, v, 0n, 0n}, Users.delete(xs, v), {==}, RF.rv_ra(xs, v, Users.prune(xs, xs, v), Users.delete(xs, v), rv_prd(xs, xs, v, ao, e)))
