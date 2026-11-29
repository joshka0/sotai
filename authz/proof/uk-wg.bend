import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ../kernel/admission.bend as Adm
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./uk-lib.bend as UL

def uk_co(+acc: List<&2, T.Fact>, g: T.Subject, +r: Nat, +L0: List<&2, T.Fact>, e: {UL.uk(acc, L0) == True{} : Bool}) -> {UL.uk(M.clear_origin(acc, g, r), L0) == True{} : Bool}:
  match g:
    case T.User{+u}:
      UL.uk_dk(acc, T.Fact{T.RestrictGrant{}, r, u, 0n}, L0, e)
    case T.Group{h}:
      e
    case T.Agent{a}:
      e
    case T.Anonymous{}:
      e

def wg_pick(b: Bool, +B: List<&2, T.Fact>, +G: T.Fact, +L0: List<&2, T.Fact>, okg: {UL.uok(L0, G) == True{} : Bool}, e: {UL.uk(B, L0) == True{} : Bool}) -> {UL.uk(Bool.pick(List<&2, T.Fact>, b, B, F.put(B, G)), L0) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      UL.uk_put(B, G, L0, okg, e)

# Writing a grant to a known subject keeps the invariant.
def uk_wg(+acc: List<&2, T.Fact>, +g: T.Subject, +r: Nat, +rank: Nat, +L0: List<&2, T.Fact>, okg: {UL.uok(L0, F.numbered_grant(g, r, rank)) == True{} : Bool}, e: {UL.uk(acc, L0) == True{} : Bool}) -> {UL.uk(M.write_grant(acc, g, r, rank), L0) == True{} : Bool}:
  wg_pick(Nat.is_eq(rank, 0n), F.drop_key(M.clear_origin(acc, g, r), F.numbered_grant(g, r, rank)), F.numbered_grant(g, r, rank), L0, okg, UL.uk_dk(M.clear_origin(acc, g, r), F.numbered_grant(g, r, rank), L0, uk_co(acc, g, r, L0, e)))

def okm(+L0: List<&2, T.Fact>, owner: Maybe<&2, Nat>) -> Bool:
  match owner:
    case None{}:
      True{}
    case Some{u}:
      F.flag(L0, T.KnownUser{}, u)

def mg_b(b1: Bool, b2: Bool, +xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +prev: Nat, +L0: List<&2, T.Fact>, +ku: {F.flag(L0, T.KnownUser{}, u) == True{} : Bool}, +e: {UL.uk(xs, L0) == True{} : Bool}) -> {UL.uk(Bool.pick(List<&2, T.Fact>, b1, xs, Bool.pick(List<&2, T.Fact>, b2, F.set_field(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r, u, prev), M.write_grant(xs, T.User{u}, r, 4n))), L0) == True{} : Bool}:
  match b1 b2:
    case True{} _:
      e
    case False{} True{}:
      Ox.and_true(UL.uok(L0, T.Fact{T.RestrictGrant{}, r, u, prev}), UL.uk(F.drop_field(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r), L0), ku, UL.uk_df(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r, L0, uk_wg(xs, T.User{u}, r, 4n, L0, ku, e)))
    case False{} False{}:
      uk_wg(xs, T.User{u}, r, 4n, L0, ku, e)

# A manager grant to a known owner keeps the invariant.
def uk_mg(+xs: List<&2, T.Fact>, owner: Maybe<&2, Nat>, +r: Nat, +origin: Bool, +L0: List<&2, T.Fact>, ko: {okm(L0, owner) == True{} : Bool}, +e: {UL.uk(xs, L0) == True{} : Bool}) -> {UL.uk(M.manager_grant(xs, owner, r, origin), L0) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      mg_b(origin && Nat.is_eq(F.grant_value(xs, T.User{u}, r), 4n), origin, xs, u, r, F.grant_value(xs, T.User{u}, r), L0, ko, e)

def gp(b: Bool, +acc: List<&2, T.Fact>, +nu: Nat, +r: Nat, +rank: Nat, +L0: List<&2, T.Fact>, ku: {F.flag(L0, T.KnownUser{}, nu) == True{} : Bool}, +e: {UL.uk(acc, L0) == True{} : Bool}) -> {UL.uk(Bool.pick(List<&2, T.Fact>, b, M.write_grant(acc, T.User{nu}, r, rank), acc), L0) == True{} : Bool}:
  match b:
    case True{}:
      uk_wg(acc, T.User{nu}, r, rank, L0, ku, e)
    case False{}:
      e

def uk_grants(entries: List<&2, T.InvitationGrant>, +prefix: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +inviter: Nat, +nu: Nat, +L0: List<&2, T.Fact>, +ku: {F.flag(L0, T.KnownUser{}, nu) == True{} : Bool}, +e: {UL.uk(acc, L0) == True{} : Bool}) -> {UL.uk(Adm.grants(entries, prefix, acc, inviter, nu), L0) == True{} : Bool}:
  match entries:
    case Nil{}:
      e
    case T.InvitationGrant{+r, +rank} <> +rest:
      uk_grants(rest, prefix, Bool.pick(List<&2, T.Fact>, Adm.can_give(prefix, inviter, r, rank), M.write_grant(acc, T.User{nu}, r, rank), acc), inviter, nu, L0, ku, gp(Adm.can_give(prefix, inviter, r, rank), acc, nu, r, rank, L0, ku, e))

# Invitation grants go to the newly known user.
def uk_redeem(+xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +nu: Nat, invite: Maybe<&2, T.Invitation>, +L0: List<&2, T.Fact>, +ku: {F.flag(L0, T.KnownUser{}, nu) == True{} : Bool}, +e: {UL.uk(acc, L0) == True{} : Bool}) -> {UL.uk(Adm.redeem(xs, acc, nu, invite), L0) == True{} : Bool}:
  match invite:
    case None{}:
      e
    case Some{T.Invitation{+inviter, +entries}}:
      uk_grants(entries, xs, acc, inviter, nu, L0, ku, e)
