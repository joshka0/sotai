import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/admission.bend as Adm
import ../laws/intent-admission.bend as IA
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./has.bend as H
import ./proj-grants.bend as PG
import ./inv-rank.bend as IR
import ./lm-gw.bend as LG2
import ./uk-lib.bend as UL
import ./uk-si.bend as US
import ./fs-base.bend as FB
import ./fs-fold.bend as FF
import ./fs-frame.bend as FR1
import ./fs-parts.bend as FP

def su_b(sy: Bool, +xs: List<&2, T.Fact>, +u: Nat, +ukx: {UL.UK(xs) == True{} : Bool}, +nk: {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}) -> {S.bool_same(F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), T.Fact{T.SyncedUser{}, u, 0n, 0n}), sy) == True{} : Bool}:
  match sy:
    case True{}:
      %Equal.sym(Bool, F.has(F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), True{}, H.put_self(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n})) : {S.bool_same(_, True{}) == True{} : Bool}
      {==}
    case False{}:
      %Equal.sym(Bool, F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), False{}, FP.tf2(F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), FR1.btr(F.has(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.has(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.has(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), H.has_put_other(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n}, {==}, {==}), H.has_put_other(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}, T.Fact{T.SyncedUser{}, u, 0n, 0n}, {==}, {==})), FB.no_has(xs, xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}, nk, ukx))) : {S.bool_same(_, False{}) == True{} : Bool}
      {==}

def su_y(+sy: Bool, +xs: List<&2, T.Fact>, +u: Nat, +invite: Maybe<&2, T.Invitation>, +ukx: {UL.UK(xs) == True{} : Bool}, +nk: {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}) -> {S.bool_same(F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), T.Fact{T.SyncedUser{}, u, 0n, 0n}), sy) == True{} : Bool}:
  %Equal.sym(Bool, F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), T.Fact{T.SyncedUser{}, u, 0n, 0n}), LG2.has_eq([30n], Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), T.Fact{T.SyncedUser{}, u, 0n, 0n}, {==}, PG.proj_redeem([30n], xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite, {==}, {==}, {==}, {==}))) : {S.bool_same(_, sy) == True{} : Bool}
  su_b(sy, xs, u, ukx, nk)

def ku_y(+sy: Bool, +xs: List<&2, T.Fact>, +u: Nat, +invite: Maybe<&2, T.Invitation>) -> {F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), T.Fact{T.KnownUser{}, u, 0n, 0n}) == True{} : Bool}:
  %Equal.sym(Bool, F.has(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), T.Fact{T.KnownUser{}, u, 0n, 0n}), F.has(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), T.Fact{T.KnownUser{}, u, 0n, 0n}), LG2.has_eq([0n], Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), T.Fact{T.KnownUser{}, u, 0n, 0n}, {==}, PG.proj_redeem([0n], xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite, {==}, {==}, {==}, {==}))) : {_ == True{} : Bool}
  US.kself(sy, xs, u)

# The new user's grants are exactly the currently allowed invitation grants.
def gv_y(+sy: Bool, +xs: List<&2, T.Fact>, +u: Nat, invite: Maybe<&2, T.Invitation>, +r: Nat, +ukx: {UL.UK(xs) == True{} : Bool}, +nk: {F.flag(xs, T.KnownUser{}, u) == False{} : Bool}, +ir: {IR.IR(xs) == True{} : Bool}) -> {Nat.is_eq(F.grant_value(Adm.redeem(xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), u, invite), T.User{u}, r), IA.expected_role(xs, invite, r)) == True{} : Bool}:
  match invite:
    case None{}:
      %Equal.sym(Nat, F.grant_value(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), T.User{u}, r), 0n, FB.gv_base(sy, xs, u, r, FF.gv0(xs, xs, u, r, ukx, nk))) : {Nat.is_eq(_, 0n) == True{} : Bool}
      {==}
    case Some{T.Invitation{+inv, +entries}}:
      %Equal.sym(Nat, F.grant_value(Adm.grants(entries, xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), inv, u), T.User{u}, r), IA.last_role(entries, xs, inv, r, F.grant_value(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), T.User{u}, r)), FF.gv_fold(entries, xs, Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), inv, u, r, ir)) : {Nat.is_eq(_, IA.last_role(entries, xs, inv, r, 0n)) == True{} : Bool}
      %Equal.sym(Nat, F.grant_value(Bool.pick(List<&2, T.Fact>, sy, F.put(F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n}), T.Fact{T.SyncedUser{}, u, 0n, 0n}), F.put(F.put(xs, T.Fact{T.KnownUser{}, u, 0n, 0n}), T.Fact{T.Active{}, u, 0n, 0n})), T.User{u}, r), 0n, FB.gv_base(sy, xs, u, r, FF.gv0(xs, xs, u, r, ukx, nk))) : {Nat.is_eq(IA.last_role(entries, xs, inv, r, _), IA.last_role(entries, xs, inv, r, 0n)) == True{} : Bool}
      N.is_eq_refl(IA.last_role(entries, xs, inv, r, 0n))
