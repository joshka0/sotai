import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./has.bend as H
import ./gk.bend as GK
import ./uq-lib.bend as U
import ./uq-ops.bend as UO
import ./rr-norg.bend as NG
import ./rr-norg2.bend as N2
import ./rc-inh.bend as RI
import ./len-dk2.bend as LD2
import ./rk-len.bend as RL

def b1_no(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat) -> {F.has(F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}), T.Fact{T.GrantUser{}, r, u, 4n}) == False{} : Bool}:
  %Equal.sym(Bool, F.has(F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}), T.Fact{T.GrantUser{}, r, u, 4n}), F.has(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}) && H.keep_dk(T.Fact{T.GrantUser{}, r, u, 4n}, T.Fact{T.GrantUser{}, r, u, 4n}), H.has_drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}, T.Fact{T.GrantUser{}, r, u, 4n})) : {_ == False{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(r, r), True{}, N.is_eq_refl(r)) : {F.has(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}) && Bool.not(True{} && _ && Nat.is_eq(u, u)) == False{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(u, u), True{}, N.is_eq_refl(u)) : {F.has(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}) && Bool.not(True{} && True{} && _) == False{} : Bool}
  L.and_false_r(F.has(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}), False{}, {==})

def len_x(+xs: List<&2, T.Fact>, +r: Nat, op: {F.flag(xs, T.Restricted{}, r) == False{} : Bool}) -> {List.length(&2, T.Fact, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n})) == 1n+List.length(&2, T.Fact, xs) : Nat}:
  %Equal.sym(List<&2, T.Fact>, F.remove(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), xs, H.remove_absent(xs, T.Fact{T.Restricted{}, r, 0n, 0n}, op)) : {1n+List.length(&2, T.Fact, _) == 1n+List.length(&2, T.Fact, xs) : Nat}
  {==}

def len_wg(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat) -> {List.length(&2, T.Fact, M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n)) == 1n+List.length(&2, T.Fact, F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n})) : Nat}:
  %Equal.sym(List<&2, T.Fact>, F.remove(F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}), T.Fact{T.GrantUser{}, r, u, 4n}), F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}), H.remove_absent(F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}), T.Fact{T.GrantUser{}, r, u, 4n}, b1_no(xs, u, r))) : {1n+List.length(&2, T.Fact, _) == 1n+List.length(&2, T.Fact, F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n})) : Nat}
  {==}

def ge_b1(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, nx: {NG.norg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r) == True{} : Bool}, uq: {U.uq(True{}, GK.GC(), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n})) == True{} : Bool}) -> {Nat.is_ge(1n+List.length(&2, T.Fact, F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n})), List.length(&2, T.Fact, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}))) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), RL.dkr_absent(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r, u, nx)) : {Nat.is_ge(1n+List.length(&2, T.Fact, F.drop_key(_, T.Fact{T.GrantUser{}, r, u, 4n})), List.length(&2, T.Fact, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}))) == True{} : Bool}
  LD2.dk_len(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}, {==}, uq)

def ge2(+n: Nat) -> {Nat.is_ge(2n+n, n) == True{} : Bool}:
  N.ge_trans(2n+n, 1n+n, n, RI.ge_s1(1n+n), RI.ge_s1(n))

def gb1(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, op: {F.flag(xs, T.Restricted{}, r) == False{} : Bool}, nx: {NG.norg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r) == True{} : Bool}, uq: {U.uq(True{}, GK.GC(), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n})) == True{} : Bool}) -> {Nat.is_ge(1n+List.length(&2, T.Fact, F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n})), 1n+List.length(&2, T.Fact, xs)) == True{} : Bool}:
  %len_x(xs, r, op) : {Nat.is_ge(1n+List.length(&2, T.Fact, F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n})), _) == True{} : Bool}
  ge_b1(xs, u, r, nx, uq)

def yl(b: Bool, +xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +op: {F.flag(xs, T.Restricted{}, r) == False{} : Bool}, +nx: {NG.norg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r) == True{} : Bool}, uq: {U.uq(True{}, GK.GC(), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n})) == True{} : Bool}) -> {Nat.is_ge(List.length(&2, T.Fact, Bool.pick(List<&2, T.Fact>, b, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r))), List.length(&2, T.Fact, xs)) == True{} : Bool}:
  match b:
    case True{}:
      %Equal.sym(Nat, List.length(&2, T.Fact, F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n})), 1n+List.length(&2, T.Fact, xs), len_x(xs, r, op)) : {Nat.is_ge(_, List.length(&2, T.Fact, xs)) == True{} : Bool}
      RI.ge_s1(List.length(&2, T.Fact, xs))
    case False{}:
      %Equal.sym(List<&2, T.Fact>, F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r), M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), RL.df_absent(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), r, N2.ng_wg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n, r, nx))) : {Nat.is_ge(1n+List.length(&2, T.Fact, _), List.length(&2, T.Fact, xs)) == True{} : Bool}
      %Equal.sym(Nat, List.length(&2, T.Fact, M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n)), 1n+List.length(&2, T.Fact, F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n})), len_wg(xs, u, r)) : {Nat.is_ge(1n+_, List.length(&2, T.Fact, xs)) == True{} : Bool}
      N.ge_trans(2n+List.length(&2, T.Fact, F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n})), List.length(&2, T.Fact, F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n})), List.length(&2, T.Fact, xs), ge2(List.length(&2, T.Fact, F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}))), gb1(xs, u, r, op, nx, uq))

# Restricting an open resource never shortens the fact list.
def y1_len(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +op: {F.flag(xs, T.Restricted{}, r) == False{} : Bool}, +nx: {NG.norg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r) == True{} : Bool}, uq: {U.uq(True{}, GK.GC(), xs) == True{} : Bool}) -> {Nat.is_ge(List.length(&2, T.Fact, Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r))), List.length(&2, T.Fact, xs)) == True{} : Bool}:
  yl(Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), xs, u, r, op, nx, UO.put_out(True{}, GK.GC(), xs, T.Fact{T.Restricted{}, r, 0n, 0n}, {==}, uq))
