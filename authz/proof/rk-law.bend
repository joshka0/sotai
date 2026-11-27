import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/views.bend as V
import ../kernel/mutations.bend as M
import ../kernel/delegation.bend as D
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/authority.bend as Auth
import ../laws/support.bend as S
import ../laws/tree-restrictions.bend as TreeLaws
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./frame.bend as FR
import ./admin-facts.bend as AF
import ./space-creator.bend as SC
import ./sc-facts.bend as SCF
import ./ni-move.bend as NM
import ./gk.bend as GK
import ./uq-lib.bend as U
import ./uq-reach.bend as UR
import ./rr-norg.bend as NG
import ./rr-lib.bend as RR
import ./rr-norg2.bend as N2
import ./rr-reach.bend as RRR
import ./ap-lib.bend as AL
import ./ap-lib2.bend as AL2
import ./ul-a.bend as UA
import ./ul-b.bend as UB
import ./ul-dec.bend as UD
import ./rk-len2.bend as RL2
import ./rk-has.bend as RH

def tr_y(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +cs: List<&2, Nat>, op: {F.flag(xs, T.Restricted{}, r) == False{} : Bool}, act: {Sub.active(xs, u) == True{} : Bool}, f: {P.proj(cs, R.evolve(xs, T.Person{u}, T.Restrict{r})) == P.proj(cs, xs) : List<&2, T.Fact>}) -> {P.proj(cs, Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r))) == P.proj(cs, xs) : List<&2, T.Fact>}:
  %UA.y1_eq(xs, u, r, op, act) : {P.proj(cs, _) == P.proj(cs, xs) : List<&2, T.Fact>}
  f

def al_y(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +op: {F.flag(xs, T.Restricted{}, r) == False{} : Bool}, +act: {Sub.active(xs, u) == True{} : Bool}, al: {Tree.alive(xs, r) == True{} : Bool}, +nx: {NG.norg(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), r) == True{} : Bool}, uq: {U.uq(True{}, GK.GC(), xs) == True{} : Bool}) -> {Tree.alive(Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), r) == True{} : Bool}:
  %Equal.sym(Bool, Tree.alive_path(1n+List.length(&2, T.Fact, Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r))), Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), r), Tree.alive_path(1n+List.length(&2, T.Fact, Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r))), xs, r), AL2.ap_eq(1n+List.length(&2, T.Fact, Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r))), Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), xs, r, tr_y(xs, u, r, AL.TRC(), op, act, FR.frame(AL.TRC(), xs, T.Person{u}, T.Restrict{r}, {==})))) : {_ == True{} : Bool}
  AL2.ap_mono(1n+List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r))), xs, r, RL2.y1_len(xs, u, r, op, nx, uq), al)

def ge4(+x: Nat, e: {Nat.is_eq(x, 4n) == True{} : Bool}) -> {Nat.is_ge(x, 4n) == True{} : Bool}:
  %Equal.sym(Nat, x, 4n, N.eq_of_is_eq(x, 4n, e)) : {Nat.is_ge(_, 4n) == True{} : Bool}
  {==}

def closed_bool(a: Bool, -b: Bool, -c: Bool) -> {a && False{} && b && c == False{} : Bool}:
  match a:
    case True{}: {==}
    case False{}: {==}

def or_right_false(a: Bool, b: Bool, e: {a || b == True{} : Bool}, eb: {b == False{} : Bool}) -> {a == True{} : Bool}:
  match a b:
    case True{} _: {==}
    case False{} True{}: L.absurd({False{} == True{} : Bool}, eb)
    case False{} False{}: e

def creator_closed(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, flag: {F.flag(xs, T.Restricted{}, r) == True{} : Bool}) -> {C.creator_restricts(xs, u, r) == False{} : Bool}:
  %Equal.sym(Bool, F.flag(xs, T.Restricted{}, r), True{}, flag) : {Nat.is_eq(Tree.node_kind(xs, r), 3n) && F.exists(F.field(xs, T.FolderCreator{}, r)) && Nat.is_eq(F.number(F.field(xs, T.FolderCreator{}, r)), u) && Bool.not(_) && Bool.not(Tree.live_child(xs, xs, r)) && Auth.can(xs, T.Person{u}, T.Create{}, Tree.parent(xs, r)) == False{} : Bool}
  closed_bool(Nat.is_eq(Tree.node_kind(xs, r), 3n) && F.exists(F.field(xs, T.FolderCreator{}, r)) && Nat.is_eq(F.number(F.field(xs, T.FolderCreator{}, r)), u), Bool.not(Tree.live_child(xs, xs, r)), Auth.can(xs, T.Person{u}, T.Create{}, Tree.parent(xs, r)))

def rk_case(b: Bool, +xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +eb: {F.flag(xs, T.Restricted{}, r) == b : Bool}, +act: {Sub.active(xs, u) == True{} : Bool}, al: {Tree.alive(xs, r) == True{} : Bool}, mg: {F.flag(xs, T.Restricted{}, r) == True{} : Bool} -> {Nat.is_eq(Roles.private_role(xs, u, r), 4n) == True{} : Bool}, rrv: {RR.rr(xs, xs) == True{} : Bool}, uq: {U.uq(True{}, GK.GC(), xs) == True{} : Bool}) -> {V.can(R.evolve(xs, T.Person{u}, T.Restrict{r}), S.request(u), T.Manage{}, r) == True{} : Bool}:
  match b:
    case True{}:
      %Equal.sym(Bool, F.flag(xs, T.Restricted{}, r), True{}, eb) : {V.can(Bool.pick(List<&2, T.Fact>, _, xs, M.manager_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), Bool.pick(Maybe<&2, Nat>, Sub.active(xs, u), Some{u}, None{}), r, True{})), S.request(u), T.Manage{}, r) == True{} : Bool}
      SC.can_ge(xs, u, r, act, ge4(Roles.private_role(xs, u, r), mg(eb)))
    case False{}:
      +op = eb
      +nx = N2.ng_put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}, r, {==}, UB.norg_rr(xs, xs, r, rrv, op))
      +ay = SCF.act_tr(xs, Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), u, tr_y(xs, u, r, AF.AC(), op, act, FR.frame(AF.AC(), xs, T.Person{u}, T.Restrict{r}, {==})), act)
      %Equal.sym(List<&2, T.Fact>, R.evolve(xs, T.Person{u}, T.Restrict{r}), Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), UA.y1_eq(xs, u, r, op, act)) : {V.can(_, S.request(u), T.Manage{}, r) == True{} : Bool}
      SC.can_ge(Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), u, r, ay, SC.pr_ge(Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), u, r, ay, al_y(xs, u, r, op, act, al, nx, uq), SC.inh_ge(Bool.pick(List<&2, T.Fact>, Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.Fact{T.RestrictGrant{}, r, u, F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r)} <> F.drop_field(M.write_grant(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r, 4n), T.RestrictGrant{}, r)), u, r, RH.has_y1(Nat.is_eq(F.grant_value(F.put(xs, T.Fact{T.Restricted{}, r, 0n, 0n}), T.User{u}, r), 4n), xs, u, r, {==}))))

def TreeLaws.restrictor_keeps_manager(s, valid, at, u, r, accepted):
  +v2 = valid
  +dec = Ox.dec_of_succ(s, T.Person{u}, T.Restrict{r}, at, accepted)
  +pd = Ox.gate_inv(Sub.active(R.snapshot(s), u), C.person_decision(R.snapshot(s), u, T.Restrict{r}, at), T.Forbidden{}, dec)
  +cond = NM.vt_k(Tree.alive(R.snapshot(s), r) && Nat.is_ge(Tree.node_kind(R.snapshot(s), r), 3n), D.require(D.manages(R.snapshot(s), u, r) || C.creator_restricts(R.snapshot(s), u, r)), pd)
  rk_case(F.flag(R.snapshot(s), T.Restricted{}, r), R.snapshot(s), u, r, {==}, UD.gate_b(Sub.active(R.snapshot(s), u), C.person_decision(R.snapshot(s), u, T.Restrict{r}, at), T.Forbidden{}, dec), L.and_l(Tree.alive(R.snapshot(s), r), Nat.is_ge(Tree.node_kind(R.snapshot(s), r), 3n), cond), flag => or_right_false(D.manages(R.snapshot(s), u, r), C.creator_restricts(R.snapshot(s), u, r), UD.gate_b(D.manages(R.snapshot(s), u, r) || C.creator_restricts(R.snapshot(s), u, r), T.Permit{}, T.Forbidden{}, Ox.gate_inv(Tree.alive(R.snapshot(s), r) && Nat.is_ge(Tree.node_kind(R.snapshot(s), r), 3n), D.require(D.manages(R.snapshot(s), u, r) || C.creator_restricts(R.snapshot(s), u, r)), T.Invalid{}, pd)), creator_closed(R.snapshot(s), u, r, flag)), RRR.reach(s, v2), UR.reach(s, v2))
