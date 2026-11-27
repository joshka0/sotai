import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/mutations.bend as M
import ../kernel/admission.bend as Adm
import ./logic.bend as L
import ./proj.bend as P
import ./uq-lib.bend as U
import ./uq-filt.bend as UF
import ./uq-ops.bend as UO

def uq_co(+w: Bool, +cs: List<&2, Nat>, +xs: List<&2, T.Fact>, g: T.Subject, +r: Nat, e: {U.uq(w, cs, xs) == True{} : Bool}) -> {U.uq(w, cs, M.clear_origin(xs, g, r)) == True{} : Bool}:
  match g:
    case T.User{+u}:
      UO.uq_dk(w, cs, xs, T.Fact{T.RestrictGrant{}, r, u, 0n}, e)
    case T.Group{h}:
      e
    case T.Agent{a}:
      e
    case T.Anonymous{}:
      e

def wg_pick(b: Bool, +cs: List<&2, Nat>, +base: List<&2, T.Fact>, +ng: T.Fact, eb: {U.uq(True{}, cs, base) == True{} : Bool}, eh: {Bool.not(P.in_fact(cs, ng)) || U.nk(True{}, base, ng) == True{} : Bool}) -> {U.uq(True{}, cs, Bool.pick(List<&2, T.Fact>, b, base, F.put(base, ng))) == True{} : Bool}:
  match b:
    case True{}:
      eb
    case False{}:
      UO.uq_put(True{}, cs, base, ng, eh, eb)

# Writing a grant replaces every fact with its key.
def uq_wg(+cs: List<&2, Nat>, +xs: List<&2, T.Fact>, +g: T.Subject, +r: Nat, +rank: Nat, e: {U.uq(True{}, cs, xs) == True{} : Bool}) -> {U.uq(True{}, cs, M.write_grant(xs, g, r, rank)) == True{} : Bool}:
  wg_pick(Nat.is_eq(rank, 0n), cs, F.drop_key(M.clear_origin(xs, g, r), F.numbered_grant(g, r, rank)), F.numbered_grant(g, r, rank), UO.uq_dk(True{}, cs, M.clear_origin(xs, g, r), F.numbered_grant(g, r, rank), uq_co(True{}, cs, xs, g, r, e)), L.or_true_r2(Bool.not(P.in_fact(cs, F.numbered_grant(g, r, rank))), U.nk(True{}, F.drop_key(M.clear_origin(xs, g, r), F.numbered_grant(g, r, rank)), F.numbered_grant(g, r, rank)), UO.nk_self(M.clear_origin(xs, g, r), F.numbered_grant(g, r, rank))))

def mg_prev(b: Bool, +cs: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +n28: {Sub.nat_member(cs, 28n) == False{} : Bool}, +e: {U.uq(True{}, cs, xs) == True{} : Bool}) -> {U.uq(True{}, cs, Bool.pick(List<&2, T.Fact>, b, xs, F.set_field(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)))) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      UO.uq_out(True{}, cs, T.Fact{T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)}, F.drop_field(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r), n28, UF.uq_df(True{}, cs, M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r, uq_wg(cs, xs, T.User{u}, r, 4n, e)))

def uq_mg(+cs: List<&2, Nat>, +xs: List<&2, T.Fact>, owner: Maybe<&2, Nat>, +r: Nat, origin: Bool, +n28: {Sub.nat_member(cs, 28n) == False{} : Bool}, +e: {U.uq(True{}, cs, xs) == True{} : Bool}) -> {U.uq(True{}, cs, M.manager_grant(xs, owner, r, origin)) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      match origin:
        case True{}:
          mg_prev(Nat.is_eq(F.grant_value(xs, T.User{u}, r), 4n), cs, xs, u, r, n28, e)
        case False{}:
          uq_wg(cs, xs, T.User{u}, r, 4n, e)

def uq_ro(+cs: List<&2, Nat>, +xs: List<&2, T.Fact>, +r: Nat, owner: Maybe<&2, Nat>, e: {U.uq(True{}, cs, xs) == True{} : Bool}) -> {U.uq(True{}, cs, M.restore_origin(xs, r, owner)) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      uq_wg(cs, xs, T.User{u}, r, M.previous_role(xs, r, u), e)

def uq_unr(+cs: List<&2, Nat>, +xs: List<&2, T.Fact>, +r: Nat, e: {U.uq(True{}, cs, xs) == True{} : Bool}) -> {U.uq(True{}, cs, M.unrestrict(xs, r)) == True{} : Bool}:
  UF.uq_rm(True{}, cs, M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), T.Fact{T.Restricted{}, r, 0n, 0n}, uq_ro(cs, xs, r, F.field(xs, T.RestrictGrant{}, r), e))

def gpick(b: Bool, +cs: List<&2, Nat>, +acc: List<&2, T.Fact>, +u: Nat, +r: Nat, +rank: Nat, +e: {U.uq(True{}, cs, acc) == True{} : Bool}) -> {U.uq(True{}, cs, Bool.pick(List<&2, T.Fact>, b, M.write_grant(acc, T.User{u}, r, rank), acc)) == True{} : Bool}:
  match b:
    case True{}:
      uq_wg(cs, acc, T.User{u}, r, rank, e)
    case False{}:
      e

def uq_grants(+cs: List<&2, Nat>, entries: List<&2, T.InvitationGrant>, +prefix: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +inviter: Nat, +user: Nat, e: {U.uq(True{}, cs, acc) == True{} : Bool}) -> {U.uq(True{}, cs, Adm.grants(entries, prefix, acc, inviter, user)) == True{} : Bool}:
  match entries:
    case Nil{}:
      e
    case T.InvitationGrant{+r, +rank} <> +rest:
      uq_grants(cs, rest, prefix, Bool.pick(List<&2, T.Fact>, Adm.can_give(prefix, inviter, r, rank), M.write_grant(acc, T.User{user}, r, rank), acc), inviter, user, gpick(Adm.can_give(prefix, inviter, r, rank), cs, acc, user, r, rank, e))

def uq_redeem(+cs: List<&2, Nat>, +xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +u: Nat, invite: Maybe<&2, T.Invitation>, e: {U.uq(True{}, cs, acc) == True{} : Bool}) -> {U.uq(True{}, cs, Adm.redeem(xs, acc, u, invite)) == True{} : Bool}:
  match invite:
    case None{}:
      e
    case Some{T.Invitation{+inviter, +entries}}:
      uq_grants(cs, entries, xs, acc, inviter, u, e)
