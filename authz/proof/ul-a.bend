import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/mutations.bend as M
import ../kernel/replay.bend as R
import ./logic.bend as L
import ./nat.bend as N
import ./has.bend as H
import ./rr-lib.bend as RR
import ./rr-norg.bend as NG
import ./rr-norg2.bend as N2
import ./ul-gv.bend as G1
import ./ul-gv2.bend as G2

# Restricting an open resource as an active user.
def y1_eq(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, op: {F.flag(xs, T.Restricted{}, r) == False{} : Bool}, act: {Sub.active(xs, u) == True{} : Bool}) -> {R.evolve(xs, T.Person{u}, T.Restrict{r}) == Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)) : List<&2, T.Fact>}:
  %Equal.sym(Bool, F.flag(xs, T.Restricted{}, r), False{}, op) : {Bool.pick(List<&2, T.Fact>, _, xs, M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), Bool.pick(Maybe<&2, Nat>, Sub.active(xs, u), Some{u}, None{}), r, True{})) == Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)) : List<&2, T.Fact>}
  %Equal.sym(Bool, Sub.active(xs, u), True{}, act) : {M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), Bool.pick(Maybe<&2, Nat>, _, Some{u}, None{}), r, True{}) == Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)) : List<&2, T.Fact>}
  {==}

def fl_y1f(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat) -> {F.flag(T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r), T.Restricted{}, r) == True{} : Bool}:
  L.or_true_r2(F.fact_eq(T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)}, T.Fact{T.Restricted{}, r, 0n, 0n}), F.has(F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r), T.Fact{T.Restricted{}, r, 0n, 0n}), H.df_keep(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r, T.Fact{T.Restricted{}, r, 0n, 0n}, H.put_mono(F.drop_key(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}), T.Fact{T.GrantUser{}, r, u, 4n}, T.Fact{T.Restricted{}, r, 0n, 0n}, H.dk_keep(F.drop_key(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 4n}, T.Fact{T.Restricted{}, r, 0n, 0n}, H.dk_keep(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, 0n}, T.Fact{T.Restricted{}, r, 0n, 0n}, H.put_self(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), {==}), {==})), {==}))

def a_open(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, nr: {NG.norg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r) == True{} : Bool}) -> {Nat.is_eq(F.grant_value(Bool.pick(List<&2, T.Fact>, F.flag(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Restricted{}, r), M.unrestrict(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n})), T.User{u}, r), F.grant_value(xs, T.User{u}, r)) == True{} : Bool}:
  %Equal.sym(Bool, F.flag(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Restricted{}, r), True{}, H.put_self(xs, T.Fact{T.Restricted{}, r, 0n, 0n})) : {Nat.is_eq(F.grant_value(Bool.pick(List<&2, T.Fact>, _, M.unrestrict(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n})), T.User{u}, r), F.grant_value(xs, T.User{u}, r)) == True{} : Bool}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.RestrictGrant{}, r), None{}, NG.norg_none(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r, nr)) : {Nat.is_eq(F.grant_value(F.remove(M.restore_origin(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r, _), T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), F.grant_value(xs, T.User{u}, r)) == True{} : Bool}
  %Equal.sym(Nat, F.grant_value(F.remove(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), G1.gv_rmR(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), u, r, r)) : {Nat.is_eq(_, F.grant_value(xs, T.User{u}, r)) == True{} : Bool}
  %Equal.sym(Nat, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), F.grant_value(xs, T.User{u}, r), G1.gv_putR(xs, u, r, r)) : {Nat.is_eq(_, F.grant_value(xs, T.User{u}, r)) == True{} : Bool}
  N.is_eq_refl(F.grant_value(xs, T.User{u}, r))
