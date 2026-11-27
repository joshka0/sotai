import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/mutations.bend as M
import ../kernel/admission.bend as Adm
import ./logic.bend as L
import ./proj.bend as P

def tr(-A: List<&2, T.Fact>, -B: List<&2, T.Fact>, -C: List<&2, T.Fact>, e1: {A == B : List<&2, T.Fact>}, e2: {B == C : List<&2, T.Fact>}) -> {A == C : List<&2, T.Fact>}:
  Equal.trans(List<&2, T.Fact>, A, B, C, e1, e2)

def wg_base(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +CO: List<&2, T.Fact>, +G: T.Fact, +rank: Nat, eco: {P.proj(codes, CO) == P.proj(codes, xs) : List<&2, T.Fact>}, ng: {P.in_fact(codes, G) == False{} : Bool}) -> {P.proj(codes, Bool.pick(List<&2, T.Fact>, Nat.is_eq(rank, 0n), F.drop_key(CO, G), F.put(F.drop_key(CO, G), G))) == P.proj(codes, xs) : List<&2, T.Fact>}:
  +ng2 = ng
  +eb = tr(P.proj(codes, F.drop_key(CO, G)), P.proj(codes, CO), P.proj(codes, xs), P.proj_drop_key_out(codes, CO, G, ng2), eco)
  P.pick_proj(Nat.is_eq(rank, 0n), codes, F.drop_key(CO, G), F.put(F.drop_key(CO, G), G), P.proj(codes, xs), eb, tr(P.proj(codes, F.put(F.drop_key(CO, G), G)), P.proj(codes, F.drop_key(CO, G)), P.proj(codes, xs), P.proj_put_out(codes, F.drop_key(CO, G), G, ng2), eb))

# Grant writes stay inside the grant relations.
def proj_write_grant(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, g: T.Subject, +r: Nat, +rank: Nat, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}) -> {P.proj(codes, M.write_grant(xs, g, r, rank)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match g:
    case T.User{+u}:
      wg_base(codes, xs, F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, rank}, rank, P.proj_drop_key_out(codes, xs, T.Fact{T.RestrictGrant{}, r, u, 0n}, n28), n14)
    case T.Group{+h}:
      wg_base(codes, xs, xs, T.Fact{T.GrantGroup{}, r, h, rank}, rank, {==}, n15)
    case T.Agent{+a}:
      wg_base(codes, xs, xs, T.Fact{T.GrantAgent{}, r, a, rank}, rank, {==}, n27)
    case T.Anonymous{}:
      wg_base(codes, xs, xs, T.Fact{T.GrantUser{}, r, 0n, rank}, rank, {==}, n14)

def proj_manager_grant(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, owner: Maybe<&2, Nat>, +r: Nat, +origin: Bool, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}) -> {P.proj(codes, M.manager_grant(xs, owner, r, origin)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match owner:
    case None{}:
      {==}
    case Some{+u}:
      +wg = proj_write_grant(codes, xs, T.User{u}, r, T.manager(), n14, n15, n27, n28)
      P.pick_proj(origin && Nat.is_eq(F.grant_value(xs, T.User{u}, r), T.manager()), codes, xs, Bool.pick(List<&2, T.Fact>, origin, F.set_field(M.write_grant(xs, T.User{u}, r, T.manager()), T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)), M.write_grant(xs, T.User{u}, r, T.manager())), P.proj(codes, xs), {==}, P.pick_proj(origin, codes, F.set_field(M.write_grant(xs, T.User{u}, r, T.manager()), T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)), M.write_grant(xs, T.User{u}, r, T.manager()), P.proj(codes, xs), tr(P.proj(codes, F.set_field(M.write_grant(xs, T.User{u}, r, T.manager()), T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r))), P.proj(codes, M.write_grant(xs, T.User{u}, r, T.manager())), P.proj(codes, xs), P.proj_set_field_out(codes, M.write_grant(xs, T.User{u}, r, T.manager()), T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r), n28), wg), wg))

def proj_restore(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +r: Nat, owner: Maybe<&2, Nat>, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}) -> {P.proj(codes, M.restore_origin(xs, r, owner)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match owner:
    case None{}:
      {==}
    case Some{+u}:
      proj_write_grant(codes, xs, T.User{u}, r, M.previous_role(xs, r, u), n14, n15, n27, n28)

def proj_unrestrict(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +r: Nat, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}, +n16: {Sub.nat_member(codes, 16n) == False{} : Bool}) -> {P.proj(codes, M.unrestrict(xs, r)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  tr(P.proj(codes, M.unrestrict(xs, r)), P.proj(codes, M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r))), P.proj(codes, xs), P.proj_remove_out(codes, M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), T.Fact{T.Restricted{}, r, 0n, 0n}, n16), proj_restore(codes, xs, r, F.field(xs, T.RestrictGrant{}, r), n14, n15, n27, n28))

def proj_grants(+codes: List<&2, Nat>, entries: List<&2, T.InvitationGrant>, +prefix: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +inviter: Nat, +user: Nat, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}) -> {P.proj(codes, Adm.grants(entries, prefix, acc, inviter, user)) == P.proj(codes, acc) : List<&2, T.Fact>}:
  match entries:
    case Nil{}:
      {==}
    case T.InvitationGrant{+r, +rank} <> +rest:
      tr(P.proj(codes, Adm.grants(rest, prefix, Bool.pick(List<&2, T.Fact>, Adm.can_give(prefix, inviter, r, rank), M.write_grant(acc, T.User{user}, r, rank), acc), inviter, user)), P.proj(codes, Bool.pick(List<&2, T.Fact>, Adm.can_give(prefix, inviter, r, rank), M.write_grant(acc, T.User{user}, r, rank), acc)), P.proj(codes, acc), proj_grants(codes, rest, prefix, Bool.pick(List<&2, T.Fact>, Adm.can_give(prefix, inviter, r, rank), M.write_grant(acc, T.User{user}, r, rank), acc), inviter, user, n14, n15, n27, n28), P.pick_proj(Adm.can_give(prefix, inviter, r, rank), codes, M.write_grant(acc, T.User{user}, r, rank), acc, P.proj(codes, acc), proj_write_grant(codes, acc, T.User{user}, r, rank, n14, n15, n27, n28), {==}))

def proj_redeem(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +u: Nat, invite: Maybe<&2, T.Invitation>, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}) -> {P.proj(codes, Adm.redeem(xs, acc, u, invite)) == P.proj(codes, acc) : List<&2, T.Fact>}:
  match invite:
    case None{}:
      {==}
    case Some{inv}:
      match inv:
        case T.Invitation{+inviter, +entries}:
          proj_grants(codes, entries, xs, acc, inviter, u, n14, n15, n27, n28)

def put3(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +a: T.Fact, +b: T.Fact, +c: T.Fact, na: {P.in_fact(codes, a) == False{} : Bool}, nb: {P.in_fact(codes, b) == False{} : Bool}, nc: {P.in_fact(codes, c) == False{} : Bool}) -> {P.proj(codes, F.put(F.put(F.put(xs, a), b), c)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  tr(P.proj(codes, F.put(F.put(F.put(xs, a), b), c)), P.proj(codes, F.put(F.put(xs, a), b)), P.proj(codes, xs), P.proj_put_out(codes, F.put(F.put(xs, a), b), c, nc), tr(P.proj(codes, F.put(F.put(xs, a), b)), P.proj(codes, F.put(xs, a)), P.proj(codes, xs), P.proj_put_out(codes, F.put(xs, a), b, nb), P.proj_put_out(codes, xs, a, na)))

def proj_admit(+codes: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat, synced: Bool, +invite: Maybe<&2, T.Invitation>, +n0: {Sub.nat_member(codes, 0n) == False{} : Bool}, +n1: {Sub.nat_member(codes, 1n) == False{} : Bool}, +n30: {Sub.nat_member(codes, 30n) == False{} : Bool}, +n14: {Sub.nat_member(codes, 14n) == False{} : Bool}, +n15: {Sub.nat_member(codes, 15n) == False{} : Bool}, +n27: {Sub.nat_member(codes, 27n) == False{} : Bool}, +n28: {Sub.nat_member(codes, 28n) == False{} : Bool}) -> {P.proj(codes, Adm.admit(xs, u, synced, invite)) == P.proj(codes, xs) : List<&2, T.Fact>}:
  match synced:
    case True{}:
      tr(P.proj(codes, Adm.admit(xs, u, True{}, invite)), P.proj(codes, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n})), P.proj(codes, xs), proj_redeem(codes, xs, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), u, invite, n14, n15, n27, n28), put3(codes, xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, T.Fact{T.Active{}, u, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n}, n0, n1, n30))
    case False{}:
      tr(P.proj(codes, Adm.admit(xs, u, False{}, invite)), P.proj(codes, F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), P.proj(codes, xs), proj_redeem(codes, xs, F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), u, invite, n14, n15, n27, n28), tr(P.proj(codes, F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), P.proj(codes, F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n})), P.proj(codes, xs), P.proj_put_out(codes, F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, n1), P.proj_put_out(codes, xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, n0)))
