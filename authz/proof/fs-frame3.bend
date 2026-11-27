import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ../kernel/admission.bend as Adm
import ../laws/intent-admission.bend as IA
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./has.bend as H
import ./facts-lib.bend as FL
import ./lk-gen.bend as LG
import ./uk-lib.bend as UL
import ./fs-base.bend as FB
import ./fs-frame.bend as FR1
import ./fs-frame2.bend as FR2

def hd(+X: List<&2, T.Fact>, +key: T.Fact, +x: T.Fact, e: {F.has(X, x) == False{} : Bool}) -> {F.has(F.drop_key(X, key), x) == False{} : Bool}:
  %Equal.sym(Bool, F.has(F.drop_key(X, key), x), F.has(X, x) && H.keep_dk(key, x), H.has_drop_key(X, key, x)) : {_ == False{} : Bool}
  %Equal.sym(Bool, F.has(X, x), False{}, e) : {_ && H.keep_dk(key, x) == False{} : Bool}
  {==}

def nr_wg(rank: Nat, +acc: List<&2, T.Fact>, +u: Nat, +rp: Nat, +b: Nat, +d: Nat, e: {F.has(acc, T.Fact{T.RestrictGrant{}, b, u, d}) == False{} : Bool}) -> {F.has(M.write_grant(acc, T.User{u}, rp, rank), T.Fact{T.RestrictGrant{}, b, u, d}) == False{} : Bool}:
  match rank:
    case 0n:
      hd(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 0n}, T.Fact{T.RestrictGrant{}, b, u, d}, hd(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}, T.Fact{T.RestrictGrant{}, b, u, d}, e))
    case 1n+(+p):
      %Equal.sym(Bool, F.has(F.put(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.Fact{T.RestrictGrant{}, b, u, d}), F.fact_eq(T.Fact{T.GrantUser{}, rp, u, 1n+p}, T.Fact{T.RestrictGrant{}, b, u, d}) || (F.has(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.Fact{T.RestrictGrant{}, b, u, d}) && Bool.not(F.fact_eq(T.Fact{T.RestrictGrant{}, b, u, d}, T.Fact{T.GrantUser{}, rp, u, 1n+p}))), H.has_put(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.Fact{T.GrantUser{}, rp, u, 1n+p}, T.Fact{T.RestrictGrant{}, b, u, d})) : {_ == False{} : Bool}
      %Equal.sym(Bool, F.has(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.Fact{T.RestrictGrant{}, b, u, d}), False{}, hd(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}, T.Fact{T.RestrictGrant{}, b, u, d}, hd(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}, T.Fact{T.RestrictGrant{}, b, u, d}, e))) : {False{} || (_ && Bool.not(F.fact_eq(T.Fact{T.RestrictGrant{}, b, u, d}, T.Fact{T.GrantUser{}, rp, u, 1n+p}))) == False{} : Bool}
      {==}

def npk(c: Bool, +acc: List<&2, T.Fact>, +u: Nat, +rp: Nat, +rank: Nat, +b: Nat, +d: Nat, e: {F.has(acc, T.Fact{T.RestrictGrant{}, b, u, d}) == False{} : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, c, M.write_grant(acc, T.User{u}, rp, rank), acc), T.Fact{T.RestrictGrant{}, b, u, d}) == False{} : Bool}:
  match c:
    case True{}:
      nr_wg(rank, acc, u, rp, b, d, e)
    case False{}:
      e

def nr_gr(entries: List<&2, T.InvitationGrant>, +xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +inv: Nat, +u: Nat, +b: Nat, +d: Nat, e: {F.has(acc, T.Fact{T.RestrictGrant{}, b, u, d}) == False{} : Bool}) -> {F.has(Adm.grants(entries, xs, acc, inv, u), T.Fact{T.RestrictGrant{}, b, u, d}) == False{} : Bool}:
  match entries:
    case Nil{}:
      e
    case T.InvitationGrant{+rp, +rank} <> +rest:
      nr_gr(rest, xs, Bool.pick(List<&2, T.Fact>, Adm.can_give(xs, inv, rp, rank), M.write_grant(acc, T.User{u}, rp, rank), acc), inv, u, b, d, npk(Adm.can_give(xs, inv, rp, rank), acc, u, rp, rank, b, d, e))

def nr_red(+xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +u: Nat, invite: Maybe<&2, T.Invitation>, +b: Nat, +d: Nat, e: {F.has(acc, T.Fact{T.RestrictGrant{}, b, u, d}) == False{} : Bool}) -> {F.has(Adm.redeem(xs, acc, u, invite), T.Fact{T.RestrictGrant{}, b, u, d}) == False{} : Bool}:
  match invite:
    case None{}:
      e
    case Some{T.Invitation{+inv, +entries}}:
      nr_gr(entries, xs, acc, inv, u, b, d, e)

def tf(-a: Bool, -c: Bool, eq: {a == c : Bool}, e: {c == False{} : Bool}) -> {a == False{} : Bool}:
  %Equal.sym(Bool, a, c, eq) : {_ == False{} : Bool}
  e

def nr_base(sy: Bool, +xs: List<&2, T.Fact>, +u: Nat, +b: Nat, +d: Nat, +e: {F.has(xs, T.Fact{T.RestrictGrant{}, b, u, d}) == False{} : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), T.Fact{T.RestrictGrant{}, b, u, d}) == False{} : Bool}:
  match sy:
    case True{}:
      tf(F.has(F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), T.Fact{T.RestrictGrant{}, b, u, d}), F.has(xs, T.Fact{T.RestrictGrant{}, b, u, d}), FR1.btr(F.has(F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), T.Fact{T.RestrictGrant{}, b, u, d}), F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.RestrictGrant{}, b, u, d}), F.has(xs, T.Fact{T.RestrictGrant{}, b, u, d}), H.has_put_other(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}, T.Fact{T.RestrictGrant{}, b, u, d}, {==}, {==}), FR1.btr(F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.RestrictGrant{}, b, u, d}), F.has(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.RestrictGrant{}, b, u, d}), F.has(xs, T.Fact{T.RestrictGrant{}, b, u, d}), H.has_put_other(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, T.Fact{T.RestrictGrant{}, b, u, d}, {==}, {==}), H.has_put_other(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, T.Fact{T.RestrictGrant{}, b, u, d}, {==}, {==}))), e)
    case False{}:
      tf(F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.RestrictGrant{}, b, u, d}), F.has(xs, T.Fact{T.RestrictGrant{}, b, u, d}), FR1.btr(F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.RestrictGrant{}, b, u, d}), F.has(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.RestrictGrant{}, b, u, d}), F.has(xs, T.Fact{T.RestrictGrant{}, b, u, d}), H.has_put_other(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, T.Fact{T.RestrictGrant{}, b, u, d}, {==}, {==}), H.has_put_other(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, T.Fact{T.RestrictGrant{}, b, u, d}, {==}, {==})), e)

def fm(rgv: Bool, +xs: List<&2, T.Fact>, +u: Nat, +sy: Bool, +invite: Maybe<&2, T.Invitation>, +fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, erg: {F.same_relation(fa, T.RestrictGrant{}) && Nat.is_eq(fc, u) == rgv : Bool}, +ukx: {UL.UK(xs) == True{} : Bool}, +nk: {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}, +af: {IA.admission_fact(T.Fact{fa, fb, fc, fd}, u) == False{} : Bool}) -> {S.bool_same(F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), T.Fact{fa, fb, fc, fd}), F.has(xs, T.Fact{fa, fb, fc, fd})) == True{} : Bool}:
  match rgv:
    case True{}:
      +e2 = erg
      %Equal.sym(T.Relation, fa, T.RestrictGrant{}, FL.code_inj(fa, T.RestrictGrant{}, N.eq_of_is_eq(F.relation_code(fa), 28n, L.and_l(Nat.is_eq(F.relation_code(fa), 28n), Nat.is_eq(fc, u), e2)))) : {S.bool_same(F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), T.Fact{_, fb, fc, fd}), F.has(xs, T.Fact{_, fb, fc, fd})) == True{} : Bool}
      %Equal.sym(Nat, fc, u, N.eq_of_is_eq(fc, u, L.and_r(Nat.is_eq(F.relation_code(fa), 28n), Nat.is_eq(fc, u), e2))) : {S.bool_same(F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), T.Fact{T.RestrictGrant{}, fb, _, fd}), F.has(xs, T.Fact{T.RestrictGrant{}, fb, _, fd})) == True{} : Bool}
      %Equal.sym(Bool, F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), T.Fact{T.RestrictGrant{}, fb, u, fd}), False{}, nr_red(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite, fb, fd, nr_base(sy, xs, u, fb, fd, FB.no_has(xs, xs, T.Fact{T.RestrictGrant{}, fb, u, fd}, nk, ukx)))) : {S.bool_same(_, F.has(xs, T.Fact{T.RestrictGrant{}, fb, u, fd})) == True{} : Bool}
      %Equal.sym(Bool, F.has(xs, T.Fact{T.RestrictGrant{}, fb, u, fd}), False{}, FB.no_has(xs, xs, T.Fact{T.RestrictGrant{}, fb, u, fd}, nk, ukx)) : {S.bool_same(False{}, _) == True{} : Bool}
      {==}
    case False{}:
      %Equal.sym(Bool, F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), T.Fact{fa, fb, fc, fd}), F.has(xs, T.Fact{fa, fb, fc, fd}), FR1.btr(F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), T.Fact{fa, fb, fc, fd}), F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), T.Fact{fa, fb, fc, fd}), F.has(xs, T.Fact{fa, fb, fc, fd}), FR2.hred(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite, fa, fb, fc, fd, af, erg), FR1.hb(sy, xs, u, T.Fact{fa, fb, fc, fd}, af))) : {S.bool_same(_, F.has(xs, T.Fact{fa, fb, fc, fd})) == True{} : Bool}
      LG.bs_refl(F.has(xs, T.Fact{fa, fb, fc, fd}))
