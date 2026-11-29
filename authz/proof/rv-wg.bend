import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ../kernel/admission.bend as Adm
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./rv-lib.bend as RV
import ./rv-filt.bend as RF

def rv_co(+xs: List<&2, T.Fact>, g: T.Subject, +r: Nat, +L0: List<&2, T.Fact>, e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(M.clear_origin(xs, g, r), L0) == True{} : Bool}:
  match g:
    case T.User{+u}:
      RF.rv_dk(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}, L0, e)
    case T.Group{h}:
      e
    case T.Agent{a}:
      e
    case T.Anonymous{}:
      e

def wg_pick(b: Bool, +base: List<&2, T.Fact>, +ng: T.Fact, +L0: List<&2, T.Fact>, hg: {RV.rok(L0, ng) == True{} : Bool}, +eb: {RV.rv(base, L0) == True{} : Bool}) -> {RV.rv(Bool.pick(List<&2, T.Fact>, b, base, F.put(base, ng)), L0) == True{} : Bool}:
  match b:
    case True{}:
      eb
    case False{}:
      RF.rv_put(base, ng, L0, hg, eb)

# A written grant must name an agent that L does not revoke.
def rv_wg(+xs: List<&2, T.Fact>, +g: T.Subject, +r: Nat, +rank: Nat, +L0: List<&2, T.Fact>, hg: {RV.rok(L0, F.numbered_grant(g, r, rank)) == True{} : Bool}, e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(M.write_grant(xs, g, r, rank), L0) == True{} : Bool}:
  wg_pick(Nat.is_eq(rank, 0n), F.drop_key(M.clear_origin(xs, g, r), F.numbered_grant(g, r, rank)), F.numbered_grant(g, r, rank), L0, hg, RF.rv_dk(M.clear_origin(xs, g, r), F.numbered_grant(g, r, rank), L0, rv_co(xs, g, r, L0, e)))

def mg_prev(b: Bool, +xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +L0: List<&2, T.Fact>, +e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(Bool.pick(List<&2, T.Fact>, b, xs, F.set_field(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r))), L0) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      Ox.and_true(RV.rok(L0, T.Fact{T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)}), RV.rv(F.drop_field(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r), L0), {==}, RF.rv_df(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r, L0, rv_wg(xs, T.User{u}, r, 4n, L0, {==}, e)))

def rv_mg(+xs: List<&2, T.Fact>, owner: Maybe<&2, Nat>, +r: Nat, origin: Bool, +L0: List<&2, T.Fact>, +e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(M.manager_grant(xs, owner, r, origin), L0) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      match origin:
        case True{}:
          mg_prev(Nat.is_eq(F.grant_value(xs, T.User{u}, r), 4n), xs, u, r, L0, e)
        case False{}:
          rv_wg(xs, T.User{u}, r, 4n, L0, {==}, e)

def rv_ro(+xs: List<&2, T.Fact>, +r: Nat, owner: Maybe<&2, Nat>, +L0: List<&2, T.Fact>, e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(M.restore_origin(xs, r, owner), L0) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      rv_wg(xs, T.User{u}, r, M.previous_role(xs, r, u), L0, {==}, e)

def rv_unr(+xs: List<&2, T.Fact>, +r: Nat, +L0: List<&2, T.Fact>, e: {RV.rv(xs, L0) == True{} : Bool}) -> {RV.rv(M.unrestrict(xs, r), L0) == True{} : Bool}:
  RF.rv_rm(M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), T.Fact{T.Restricted{}, r, 0n, 0n}, L0, rv_ro(xs, r, F.field(xs, T.RestrictGrant{}, r), L0, e))

def gpick(b: Bool, +acc: List<&2, T.Fact>, +u: Nat, +r: Nat, +rank: Nat, +L0: List<&2, T.Fact>, +e: {RV.rv(acc, L0) == True{} : Bool}) -> {RV.rv(Bool.pick(List<&2, T.Fact>, b, M.write_grant(acc, T.User{u}, r, rank), acc), L0) == True{} : Bool}:
  match b:
    case True{}:
      rv_wg(acc, T.User{u}, r, rank, L0, {==}, e)
    case False{}:
      e

def rv_grants(entries: List<&2, T.InvitationGrant>, +prefix: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +inviter: Nat, +user: Nat, +L0: List<&2, T.Fact>, e: {RV.rv(acc, L0) == True{} : Bool}) -> {RV.rv(Adm.grants(entries, prefix, acc, inviter, user), L0) == True{} : Bool}:
  match entries:
    case Nil{}:
      e
    case T.InvitationGrant{+r, +rank} <> +rest:
      rv_grants(rest, prefix, Bool.pick(List<&2, T.Fact>, Adm.can_give(prefix, inviter, r, rank), M.write_grant(acc, T.User{user}, r, rank), acc), inviter, user, L0, gpick(Adm.can_give(prefix, inviter, r, rank), acc, user, r, rank, L0, e))

def rv_redeem(+xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +u: Nat, invite: Maybe<&2, T.Invitation>, +L0: List<&2, T.Fact>, e: {RV.rv(acc, L0) == True{} : Bool}) -> {RV.rv(Adm.redeem(xs, acc, u, invite), L0) == True{} : Bool}:
  match invite:
    case None{}:
      e
    case Some{T.Invitation{+inviter, +entries}}:
      rv_grants(entries, xs, acc, inviter, u, L0, e)
