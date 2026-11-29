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

def hBk(+acc: List<&2, T.Fact>, +u: Nat, +rp: Nat, +k: Nat, +fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, +af: {IA.admission_fact(T.Fact{fa, fb, fc, fd}, u) == False{} : Bool}, +rf: {F.same_relation(fa, T.RestrictGrant{}) && Nat.is_eq(fc, u) == False{} : Bool}) -> {F.has(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, k}), T.Fact{fa, fb, fc, fd}) == F.has(acc, T.Fact{fa, fb, fc, fd}) : Bool}:
  %Equal.sym(Bool, F.has(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, k}), T.Fact{fa, fb, fc, fd}), F.has(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{fa, fb, fc, fd}) && H.keep_dk(T.Fact{T.GrantUser{}, rp, u, k}, T.Fact{fa, fb, fc, fd}), H.has_drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, k}, T.Fact{fa, fb, fc, fd})) : {_ == F.has(acc, T.Fact{fa, fb, fc, fd}) : Bool}
  %Equal.sym(Bool, H.keep_dk(T.Fact{T.GrantUser{}, rp, u, k}, T.Fact{fa, fb, fc, fd}), True{}, FR1.kd_gu(fa, fb, fc, fd, u, rp, k, af)) : {F.has(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{fa, fb, fc, fd}) && _ == F.has(acc, T.Fact{fa, fb, fc, fd}) : Bool}
  %Equal.sym(Bool, F.has(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{fa, fb, fc, fd}) && True{}, F.has(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{fa, fb, fc, fd}), H.andt(F.has(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{fa, fb, fc, fd}))) : {_ == F.has(acc, T.Fact{fa, fb, fc, fd}) : Bool}
  %Equal.sym(Bool, F.has(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{fa, fb, fc, fd}), F.has(acc, T.Fact{fa, fb, fc, fd}) && H.keep_dk(T.Fact{T.RestrictGrant{}, rp, u, 0n}, T.Fact{fa, fb, fc, fd}), H.has_drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}, T.Fact{fa, fb, fc, fd})) : {_ == F.has(acc, T.Fact{fa, fb, fc, fd}) : Bool}
  %Equal.sym(Bool, H.keep_dk(T.Fact{T.RestrictGrant{}, rp, u, 0n}, T.Fact{fa, fb, fc, fd}), True{}, FR1.kd_rg(fa, fb, fc, fd, u, rp, rf)) : {F.has(acc, T.Fact{fa, fb, fc, fd}) && _ == F.has(acc, T.Fact{fa, fb, fc, fd}) : Bool}
  %Equal.sym(Bool, F.has(acc, T.Fact{fa, fb, fc, fd}) && True{}, F.has(acc, T.Fact{fa, fb, fc, fd}), H.andt(F.has(acc, T.Fact{fa, fb, fc, fd}))) : {_ == F.has(acc, T.Fact{fa, fb, fc, fd}) : Bool}
  {==}

def hwg(rank: Nat, +acc: List<&2, T.Fact>, +u: Nat, +rp: Nat, +fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, +af: {IA.admission_fact(T.Fact{fa, fb, fc, fd}, u) == False{} : Bool}, +rf: {F.same_relation(fa, T.RestrictGrant{}) && Nat.is_eq(fc, u) == False{} : Bool}) -> {F.has(M.write_grant(acc, T.User{u}, rp, rank), T.Fact{fa, fb, fc, fd}) == F.has(acc, T.Fact{fa, fb, fc, fd}) : Bool}:
  match rank:
    case 0n:
      hBk(acc, u, rp, 0n, fa, fb, fc, fd, af, rf)
    case 1n+(+p):
      FR1.btr(F.has(F.put(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.Fact{fa, fb, fc, fd}), F.has(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.Fact{fa, fb, fc, fd}), F.has(acc, T.Fact{fa, fb, fc, fd}), FR1.hp_o(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.Fact{T.GrantUser{}, rp, u, 1n+p}, T.Fact{fa, fb, fc, fd}, u, FR1.ad_gu(u, rp, 1n+p), af), hBk(acc, u, rp, 1n+p, fa, fb, fc, fd, af, rf))

def pk(c: Bool, +acc: List<&2, T.Fact>, +u: Nat, +rp: Nat, +rank: Nat, +fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, +af: {IA.admission_fact(T.Fact{fa, fb, fc, fd}, u) == False{} : Bool}, +rf: {F.same_relation(fa, T.RestrictGrant{}) && Nat.is_eq(fc, u) == False{} : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, c, M.write_grant(acc, T.User{u}, rp, rank), acc), T.Fact{fa, fb, fc, fd}) == F.has(acc, T.Fact{fa, fb, fc, fd}) : Bool}:
  match c:
    case True{}:
      hwg(rank, acc, u, rp, fa, fb, fc, fd, af, rf)
    case False{}:
      {==}

def hgr(entries: List<&2, T.InvitationGrant>, +xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +inv: Nat, +u: Nat, +fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, +af: {IA.admission_fact(T.Fact{fa, fb, fc, fd}, u) == False{} : Bool}, +rf: {F.same_relation(fa, T.RestrictGrant{}) && Nat.is_eq(fc, u) == False{} : Bool}) -> {F.has(Adm.grants(entries, xs, acc, inv, u), T.Fact{fa, fb, fc, fd}) == F.has(acc, T.Fact{fa, fb, fc, fd}) : Bool}:
  match entries:
    case Nil{}:
      {==}
    case T.InvitationGrant{+rp, +rank} <> +rest:
      FR1.btr(F.has(Adm.grants(rest, xs, Bool.pick(List<&2, T.Fact>, Adm.can_give(xs, inv, rp, rank), M.write_grant(acc, T.User{u}, rp, rank), acc), inv, u), T.Fact{fa, fb, fc, fd}), F.has(Bool.pick(List<&2, T.Fact>, Adm.can_give(xs, inv, rp, rank), M.write_grant(acc, T.User{u}, rp, rank), acc), T.Fact{fa, fb, fc, fd}), F.has(acc, T.Fact{fa, fb, fc, fd}), hgr(rest, xs, Bool.pick(List<&2, T.Fact>, Adm.can_give(xs, inv, rp, rank), M.write_grant(acc, T.User{u}, rp, rank), acc), inv, u, fa, fb, fc, fd, af, rf), pk(Adm.can_give(xs, inv, rp, rank), acc, u, rp, rank, fa, fb, fc, fd, af, rf))

def hred(+xs: List<&2, T.Fact>, +acc: List<&2, T.Fact>, +u: Nat, invite: Maybe<&2, T.Invitation>, +fa: T.Relation, +fb: Nat, +fc: Nat, +fd: Nat, +af: {IA.admission_fact(T.Fact{fa, fb, fc, fd}, u) == False{} : Bool}, +rf: {F.same_relation(fa, T.RestrictGrant{}) && Nat.is_eq(fc, u) == False{} : Bool}) -> {F.has(Adm.redeem(xs, acc, u, invite), T.Fact{fa, fb, fc, fd}) == F.has(acc, T.Fact{fa, fb, fc, fd}) : Bool}:
  match invite:
    case None{}:
      {==}
    case Some{T.Invitation{+inv, +entries}}:
      hgr(entries, xs, acc, inv, u, fa, fb, fc, fd, af, rf)
