import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ../kernel/admission.bend as Adm
import ../kernel/replay.bend as R
import ./logic.bend as L
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Public
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./proj-grants.bend as PG
import ./inv-rank.bend as IR
import ./inv-rank-ops.bend as ROps

def ar_eq(-xs: List<&2, T.Fact>, -ys: List<&2, T.Fact>, eq: {P.proj(IR.rcodes(), ys) == P.proj(IR.rcodes(), xs) : List<&2, T.Fact>}, e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), ys)) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, P.proj(IR.rcodes(), ys), P.proj(IR.rcodes(), xs), eq) : {IR.allr(_) == True{} : Bool}
  e

def ar_pick(c: Bool, -A: List<&2, T.Fact>, -B: List<&2, T.Fact>, ea: {IR.allr(P.proj(IR.rcodes(), A)) == True{} : Bool}, eb: {IR.allr(P.proj(IR.rcodes(), B)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), Bool.pick(List<&2, T.Fact>, c, A, B))) == True{} : Bool}:
  match c:
    case True{}:
      ea
    case False{}:
      eb

def ar_pick2(c: Bool, -A: List<&2, T.Fact>, -B: List<&2, T.Fact>, ea: {c == True{} : Bool} -> {IR.allr(P.proj(IR.rcodes(), A)) == True{} : Bool}, eb: {IR.allr(P.proj(IR.rcodes(), B)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), Bool.pick(List<&2, T.Fact>, c, A, B))) == True{} : Bool}:
  match c:
    case True{}:
      ea({==})
    case False{}:
      eb

# Writing a grant of rank at most manager keeps the grant invariant.
def write_grant_r(+xs: List<&2, T.Fact>, g: T.Subject, +r: Nat, +rank: Nat, +rk: {Nat.is_le(rank, 4n) == True{} : Bool}, +e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), M.write_grant(xs, g, r, rank))) == True{} : Bool}:
  match g:
    case T.User{+u}:
      +eb = ROps.ar_drop_key(F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, rank}, ROps.ar_drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}, e))
      ar_pick(Nat.is_eq(rank, 0n), F.drop_key(F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, rank}), F.put(F.drop_key(F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, rank}), T.Fact{T.GrantUser{}, r, u, rank}), eb, ROps.ar_put(F.drop_key(F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, rank}), T.Fact{T.GrantUser{}, r, u, rank}, rk, eb))
    case T.Group{+h}:
      +eb = ROps.ar_drop_key(xs, T.Fact{T.GrantGroup{}, r, h, rank}, e)
      ar_pick(Nat.is_eq(rank, 0n), F.drop_key(xs, T.Fact{T.GrantGroup{}, r, h, rank}), F.put(F.drop_key(xs, T.Fact{T.GrantGroup{}, r, h, rank}), T.Fact{T.GrantGroup{}, r, h, rank}), eb, ROps.ar_put(F.drop_key(xs, T.Fact{T.GrantGroup{}, r, h, rank}), T.Fact{T.GrantGroup{}, r, h, rank}, rk, eb))
    case T.Agent{+a}:
      +eb = ROps.ar_drop_key(xs, T.Fact{T.GrantAgent{}, r, a, rank}, e)
      ar_pick(Nat.is_eq(rank, 0n), F.drop_key(xs, T.Fact{T.GrantAgent{}, r, a, rank}), F.put(F.drop_key(xs, T.Fact{T.GrantAgent{}, r, a, rank}), T.Fact{T.GrantAgent{}, r, a, rank}), eb, ROps.ar_put(F.drop_key(xs, T.Fact{T.GrantAgent{}, r, a, rank}), T.Fact{T.GrantAgent{}, r, a, rank}, rk, eb))
    case T.Anonymous{}:
      +eb = ROps.ar_drop_key(xs, T.Fact{T.GrantUser{}, r, 0n, rank}, e)
      ar_pick(Nat.is_eq(rank, 0n), F.drop_key(xs, T.Fact{T.GrantUser{}, r, 0n, rank}), F.put(F.drop_key(xs, T.Fact{T.GrantUser{}, r, 0n, rank}), T.Fact{T.GrantUser{}, r, 0n, rank}), eb, ROps.ar_put(F.drop_key(xs, T.Fact{T.GrantUser{}, r, 0n, rank}), T.Fact{T.GrantUser{}, r, 0n, rank}, rk, eb))

def manager_grant_r(+xs: List<&2, T.Fact>, owner: Maybe<&2, Nat>, +r: Nat, +origin: Bool, +e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), M.manager_grant(xs, owner, r, origin))) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      +wg = write_grant_r(xs, T.User{u}, r, T.manager(), {==}, e)
      ar_pick(origin && Nat.is_eq(F.grant_value(xs, T.User{u}, r), T.manager()), xs, Bool.pick(List<&2, T.Fact>, origin, F.set_field(M.write_grant(xs, T.User{u}, r, T.manager()), T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)), M.write_grant(xs, T.User{u}, r, T.manager())), e, ar_pick(origin, F.set_field(M.write_grant(xs, T.User{u}, r, T.manager()), T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)), M.write_grant(xs, T.User{u}, r, T.manager()), Ox.and_true(IR.rok(T.Fact{T.RestrictGrant{}, r, u, F.grant_value(xs, T.User{u}, r)}), IR.allr(P.proj(IR.rcodes(), F.drop_field(M.write_grant(xs, T.User{u}, r, T.manager()), T.RestrictGrant{}, r))), ROps.gv_le4(xs, T.User{u}, r, e), IR.ar_drop_field(M.write_grant(xs, T.User{u}, r, T.manager()), T.RestrictGrant{}, r, wg)), wg))

def restore_r(+xs: List<&2, T.Fact>, +r: Nat, owner: Maybe<&2, Nat>, +e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), M.restore_origin(xs, r, owner))) == True{} : Bool}:
  match owner:
    case None{}:
      e
    case Some{+u}:
      write_grant_r(xs, T.User{u}, r, M.previous_role(xs, r, u), ROps.pr_le4(xs, r, u, e), e)

def unrestrict_r(+xs: List<&2, T.Fact>, +r: Nat, +e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), M.unrestrict(xs, r))) == True{} : Bool}:
  IR.ar_remove(M.restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), T.Fact{T.Restricted{}, r, 0n, 0n}, restore_r(xs, r, F.field(xs, T.RestrictGrant{}, r), e))

def cg_rank(+prefix: List<&2, T.Fact>, +inviter: Nat, +r: Nat, +rank: Nat, h: {Adm.can_give(prefix, inviter, r, rank) == True{} : Bool}) -> {Nat.is_le(rank, 4n) == True{} : Bool}:
  L.and_r(Sub.active(prefix, inviter) && Tree.alive(prefix, r) && Nat.is_ge(Tree.node_kind(prefix, r), 2n) && Nat.is_ge(rank, T.viewer()), Nat.is_le(rank, T.manager()), L.and_l(Sub.active(prefix, inviter) && Tree.alive(prefix, r) && Nat.is_ge(Tree.node_kind(prefix, r), 2n) && Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()), Nat.is_eq(Roles.private_role(prefix, inviter, r), T.manager()) || (Sub.admin(prefix, inviter) && Nat.is_eq(Tree.node_kind(prefix, r), 2n)), h))

def grants_r(entries: List<&2, T.InvitationGrant>, +prefix: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +inviter: Nat, +user: Nat, +e: {IR.allr(P.proj(IR.rcodes(), acc)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), Adm.grants(entries, prefix, acc, inviter, user))) == True{} : Bool}:
  match entries:
    case Nil{}:
      e
    case T.InvitationGrant{+r, +rank} <> +rest:
      grants_r(rest, prefix, Bool.pick(List<&2, T.Fact>, Adm.can_give(prefix, inviter, r, rank), M.write_grant(acc, T.User{user}, r, rank), acc), inviter, user, ar_pick2(Adm.can_give(prefix, inviter, r, rank), M.write_grant(acc, T.User{user}, r, rank), acc, h => write_grant_r(acc, T.User{user}, r, rank, cg_rank(prefix, inviter, r, rank, h), e), e))

def redeem_r(+xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +u: Nat, invite: Maybe<&2, T.Invitation>, +e: {IR.allr(P.proj(IR.rcodes(), acc)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), Adm.redeem(xs, acc, u, invite))) == True{} : Bool}:
  match invite:
    case None{}:
      e
    case Some{inv}:
      match inv:
        case T.Invitation{+inviter, +entries}:
          grants_r(entries, xs, acc, inviter, u, e)

def admit_r(+xs: List<&2, T.Fact>, +u: Nat, synced: Bool, +invite: Maybe<&2, T.Invitation>, +e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {IR.allr(P.proj(IR.rcodes(), Adm.admit(xs, u, synced, invite))) == True{} : Bool}:
  match synced:
    case True{}:
      redeem_r(xs, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), u, invite, ar_eq(xs, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), PG.put3(IR.rcodes(), xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, T.Fact{T.Active{}, u, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n}, {==}, {==}, {==}), e))
    case False{}:
      redeem_r(xs, F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), u, invite, ar_eq(xs, F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), PG.tr(P.proj(IR.rcodes(), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), P.proj(IR.rcodes(), F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n})), P.proj(IR.rcodes(), xs), P.proj_put_out(IR.rcodes(), F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, {==}), P.proj_put_out(IR.rcodes(), xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, {==})), e))
