import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ../kernel/admission.bend as Adm
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./has.bend as H
import ./proj.bend as P
import ./uq-lib.bend as U
import ./uq-filt.bend as UF
import ./uq-ops.bend as UO
import ./uq-wg.bend as UW

def ng_out(g: T.Subject, -r: Nat, -rank: Nat) -> {P.in_fact([28n], F.numbered_grant(g, r, rank)) == False{} : Bool}:
  match g:
    case T.User{u}:
      {==}
    case T.Group{h}:
      {==}
    case T.Agent{a}:
      {==}
    case T.Anonymous{}:
      {==}

def wg_pick(b: Bool, +base: List<&2, T.Fact>, +g: T.Subject, +r: Nat, +rank: Nat, +eb: {U.uq(False{}, [28n], base) == True{} : Bool}) -> {U.uq(False{}, [28n], Bool.pick(List<&2, T.Fact>, b, base, F.put(base, F.numbered_grant(g, r, rank)))) == True{} : Bool}:
  match b:
    case True{}:
      eb
    case False{}:
      UO.put_out(False{}, [28n], base, F.numbered_grant(g, r, rank), ng_out(g, r, rank), eb)

def ru_wg(+xs: List<&2, T.Fact>, +g: T.Subject, +r: Nat, +rank: Nat, e: {U.uq(False{}, [28n], xs) == True{} : Bool}) -> {U.uq(False{}, [28n], M.write_grant(xs, g, r, rank)) == True{} : Bool}:
  wg_pick(Nat.is_eq(rank, 0n), F.drop_key(M.clear_origin(xs, g, r), F.numbered_grant(g, r, rank)), g, r, rank, UO.uq_dk(False{}, [28n], M.clear_origin(xs, g, r), F.numbered_grant(g, r, rank), UW.uq_co(False{}, [28n], xs, g, r, e)))

def dfg_k(+q: T.Relation, +o: Nat, -s: Nat, -v: Nat, +rel: T.Relation, +a: Nat, -u: Nat, -w: Nat, k: {Bool.not(F.same_relation(q, rel) && Nat.is_eq(o, a)) == True{} : Bool}) -> {Bool.not(U.sk(False{}, T.Fact{q, o, s, v}, T.Fact{rel, a, u, w})) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, a) && True{}, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, a), H.andt(Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, a))) : {Bool.not(_) == True{} : Bool}
  k

# After set_field the field fact is the only one for its object.
def nk_dfg(xs: List<&2, T.Fact>, +rel: T.Relation, +a: Nat, +u: Nat, +w: Nat) -> {U.nk(False{}, F.drop_field(xs, rel, a), T.Fact{rel, a, u, w}) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      UO.nk_fp2(False{}, T.Fact{q, o, s, v}, F.drop_field(t, rel, a), Bool.not(F.same_relation(q, rel) && Nat.is_eq(o, a)), T.Fact{rel, a, u, w}, k => dfg_k(q, o, s, v, rel, a, u, w, k), nk_dfg(t, rel, a, u, w))

def mg_prev(b: Bool, +xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +e: {U.uq(False{}, [28n], xs) == True{} : Bool}) -> {U.uq(False{}, [28n], Bool.pick(List<&2, T.Fact>, b, xs, F.set_field(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)))) == True{} : Bool}:
  match b:
    case True{}:
      e
    case False{}:
      Ox.and_true(Bool.not(P.in_fact([28n], T.Fact{T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)})) || U.nk(False{}, F.drop_field(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)}), U.uq(False{}, [28n], F.drop_field(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r)), L.or_true_r2(Bool.not(P.in_fact([28n], T.Fact{T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)})), U.nk(False{}, F.drop_field(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)}), nk_dfg(M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r))), UF.uq_df(False{}, [28n], M.write_grant(xs, T.User{u}, r, 4n), T.RestrictGrant{}, r, ru_wg(xs, T.User{u}, r, 4n, e)))

def ru_mg(+xs: List<&2, T.Fact>, owner: Maybe<&2, Nat>, +r: Nat, origin: Bool, +e: {U.uq(False{}, [28n], xs) == True{} : Bool}) -> {U.uq(False{}, [28n], M.manager_grant(xs, owner, r, origin)) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      match origin:
        case True{}:
          mg_prev(Nat.is_eq(F.grant_value(xs, T.User{u}, r), 4n), xs, u, r, e)
        case False{}:
          ru_wg(xs, T.User{u}, r, 4n, e)

def ru_ro(+xs: List<&2, T.Fact>, +r: Nat, owner: Maybe<&2, Nat>, e: {U.uq(False{}, [28n], xs) == True{} : Bool}) -> {U.uq(False{}, [28n], M.restore_origin(xs, r, owner)) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      ru_wg(xs, T.User{u}, r, M.previous_role(xs, r, u), e)

def gpick(b: Bool, +acc: List<&2, T.Fact>, +u: Nat, +r: Nat, +rank: Nat, +e: {U.uq(False{}, [28n], acc) == True{} : Bool}) -> {U.uq(False{}, [28n], Bool.pick(List<&2, T.Fact>, b, M.write_grant(acc, T.User{u}, r, rank), acc)) == True{} : Bool}:
  match b:
    case True{}:
      ru_wg(acc, T.User{u}, r, rank, e)
    case False{}:
      e

def ru_grants(entries: List<&2, T.InvitationGrant>, +prefix: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +inviter: Nat, +user: Nat, e: {U.uq(False{}, [28n], acc) == True{} : Bool}) -> {U.uq(False{}, [28n], Adm.grants(entries, prefix, acc, inviter, user)) == True{} : Bool}:
  match entries:
    case Nil{}:
      e
    case T.InvitationGrant{+r, +rank} <> +rest:
      ru_grants(rest, prefix, Bool.pick(List<&2, T.Fact>, Adm.can_give(prefix, inviter, r, rank), M.write_grant(acc, T.User{user}, r, rank), acc), inviter, user, gpick(Adm.can_give(prefix, inviter, r, rank), acc, user, r, rank, e))

def ru_redeem(+xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +u: Nat, invite: Maybe<&2, T.Invitation>, e: {U.uq(False{}, [28n], acc) == True{} : Bool}) -> {U.uq(False{}, [28n], Adm.redeem(xs, acc, u, invite)) == True{} : Bool}:
  match invite:
    case None{}:
      e
    case Some{T.Invitation{+inviter, +entries}}:
      ru_grants(entries, xs, acc, inviter, u, e)
