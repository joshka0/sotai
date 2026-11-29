import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ../kernel/admission.bend as Adm
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./rr-lib.bend as RR
import ./rr-filt.bend as RF

def ng_ok(g: T.Subject, +L0: List<&2, T.Fact>, -r: Nat, -rank: Nat) -> {RR.rrok(L0, F.numbered_grant(g, r, rank)) == True{} : Bool}:
  match g:
    case T.User{u}:
      {==}
    case T.Group{h}:
      {==}
    case T.Agent{a}:
      {==}
    case T.Anonymous{}:
      {==}

def rr_co(+xs: List<&2, T.Fact>, g: T.Subject, +r: Nat, +L0: List<&2, T.Fact>, e: {RR.rr(xs, L0) == True{} : Bool}) -> {RR.rr(M.clear_origin(xs, g, r), L0) == True{} : Bool}:
  match g:
    case T.User{+u}:
      RF.rr_dk(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}, L0, e)
    case T.Group{h}:
      e
    case T.Agent{a}:
      e
    case T.Anonymous{}:
      e

def wg_pick(b: Bool, +base: List<&2, T.Fact>, +g: T.Subject, +r: Nat, +rank: Nat, +L0: List<&2, T.Fact>, +eb: {RR.rr(base, L0) == True{} : Bool}) -> {RR.rr(Bool.pick(List<&2, T.Fact>, b, base, F.put(base, F.numbered_grant(g, r, rank))), L0) == True{} : Bool}:
  match b:
    case True{}:
      eb
    case False{}:
      RF.rr_put(base, F.numbered_grant(g, r, rank), L0, ng_ok(g, L0, r, rank), eb)

def rr_wg(+xs: List<&2, T.Fact>, +g: T.Subject, +r: Nat, +rank: Nat, +L0: List<&2, T.Fact>, e: {RR.rr(xs, L0) == True{} : Bool}) -> {RR.rr(M.write_grant(xs, g, r, rank), L0) == True{} : Bool}:
  wg_pick(Nat.is_eq(rank, 0n), F.drop_key(M.clear_origin(xs, g, r), F.numbered_grant(g, r, rank)), g, r, rank, L0, RF.rr_dk(M.clear_origin(xs, g, r), F.numbered_grant(g, r, rank), L0, rr_co(xs, g, r, L0, e)))

def mg_prev(b: Bool, +xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +L0: List<&2, T.Fact>, hr: {F.has(L0, T.Fact{T.Restricted{}, r, 0n, 0n}) == True{} : Bool}, +e: {RR.rr(xs, L0) == True{} : Bool}) -> {RR.rr(Bool.pick(List<&2, T.Fact>, b, xs, F.set_field(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r))), L0) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      Ox.and_true(RR.rrok(L0, T.Fact{T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)}), RR.rr(F.drop_field(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r), L0), hr, RF.rr_df(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r, L0, rr_wg(xs, T.User{u}, r, 4n, L0, e)))

# A recorded origin needs its resource restricted.
def rr_mgt(+xs: List<&2, T.Fact>, owner: Maybe<&2, Nat>, +r: Nat, +L0: List<&2, T.Fact>, hr: {F.has(L0, T.Fact{T.Restricted{}, r, 0n, 0n}) == True{} : Bool}, +e: {RR.rr(xs, L0) == True{} : Bool}) -> {RR.rr(M.manager_grant(xs, owner, r, True{}), L0) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      mg_prev(Nat.is_eq(F.grant_value(xs, T.User{u}, r), 4n), xs, u, r, L0, hr, e)

def rr_mgf(+xs: List<&2, T.Fact>, owner: Maybe<&2, Nat>, +r: Nat, +L0: List<&2, T.Fact>, +e: {RR.rr(xs, L0) == True{} : Bool}) -> {RR.rr(M.manager_grant(xs, owner, r, False{}), L0) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      rr_wg(xs, T.User{u}, r, 4n, L0, e)

def rr_ro(+xs: List<&2, T.Fact>, +r: Nat, owner: Maybe<&2, Nat>, +L0: List<&2, T.Fact>, e: {RR.rr(xs, L0) == True{} : Bool}) -> {RR.rr(M.restore_origin(xs, r, owner), L0) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      rr_wg(xs, T.User{u}, r, M.previous_role(xs, r, u), L0, e)

def gpick(b: Bool, +acc: List<&2, T.Fact>, +u: Nat, +r: Nat, +rank: Nat, +L0: List<&2, T.Fact>, +e: {RR.rr(acc, L0) == True{} : Bool}) -> {RR.rr(Bool.pick(List<&2, T.Fact>, b, M.write_grant(acc, T.User{u}, r, rank), acc), L0) == True{} : Bool}:
  match b:
    case True{}:
      rr_wg(acc, T.User{u}, r, rank, L0, e)
    case False{}:
      e

def rr_grants(entries: List<&2, T.InvitationGrant>, +prefix: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +inviter: Nat, +user: Nat, +L0: List<&2, T.Fact>, e: {RR.rr(acc, L0) == True{} : Bool}) -> {RR.rr(Adm.grants(entries, prefix, acc, inviter, user), L0) == True{} : Bool}:
  match entries:
    case Nil{}:
      e
    case T.InvitationGrant{+r, +rank} <> +rest:
      rr_grants(rest, prefix, Bool.pick(List<&2, T.Fact>, Adm.can_give(prefix, inviter, r, rank), M.write_grant(acc, T.User{user}, r, rank), acc), inviter, user, L0, gpick(Adm.can_give(prefix, inviter, r, rank), acc, user, r, rank, L0, e))

def rr_redeem(+xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +u: Nat, invite: Maybe<&2, T.Invitation>, +L0: List<&2, T.Fact>, e: {RR.rr(acc, L0) == True{} : Bool}) -> {RR.rr(Adm.redeem(xs, acc, u, invite), L0) == True{} : Bool}:
  match invite:
    case None{}:
      e
    case Some{T.Invitation{+inviter, +entries}}:
      rr_grants(entries, xs, acc, inviter, u, L0, e)
