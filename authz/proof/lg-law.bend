import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anonymous
import ../kernel/views.bend as V
import ../kernel/mutations.bend as M
import ../kernel/replay.bend as Replay
import ../laws/support.bend as S
import ../laws/roles-grants.bend as RolesGrants
import ./logic.bend as L
import ./nat.bend as N
import ./has.bend as H
import ./frame.bend as FR
import ./admin-facts.bend as AF
import ./walks.bend as W
import ./sc-facts.bend as SCF
import ./ap-lib.bend as AL
import ./ap-lib2.bend as AL2
import ./ph-cnt.bend as PN
import ./ph-main2.bend as PH

# A node alive under any fuel is alive in its own list.
def alive_of(+f: Nat, +L0: List<&2, T.Fact>, +x: Nat, a: {Tree.alive_path(f, L0, x) == True{} : Bool}) -> {Tree.alive(L0, x) == True{} : Bool}:
  AL2.ap_mono(1n+PN.cnt(L0), 1n+List.length(&2, T.Fact, L0), L0, x, PN.cnt_len(L0), PH.ph(f, PN.cnt(L0), L0, x, Nat.ge_refl(PN.cnt(L0)), a))

def inh3(+L0: List<&2, T.Fact>, +u: Nat, +n: Nat, m: {F.has(L0, T.Fact{T.GrantUser{}, n, u, 3n}) == True{} : Bool}) -> {Nat.is_ge(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, n), 3n) == True{} : Bool}:
  N.ge_max_l(Roles.direct(L0, L0, u, n), Bool.pick(Unit -> Nat, Nat.is_eq(n, 0n) || F.flag(L0, T.Restricted{}, n), x => 0n, x => Roles.inherited(List.length(&2, T.Fact, L0), L0, u, Tree.parent(L0, n)))(Unit{}), 3n, W.direct_ge(L0, L0, u, n, 3n, m))

def pr3(+L0: List<&2, T.Fact>, +u: Nat, +n: Nat, ea: {Sub.active(L0, u) == True{} : Bool}, eal: {Tree.alive(L0, n) == True{} : Bool}, ei: {Nat.is_ge(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, n), 3n) == True{} : Bool}) -> {Nat.is_ge(Roles.private_role(L0, u, n), 3n) == True{} : Bool}:
  %Equal.sym(Bool, Sub.active(L0, u), True{}, ea) : {Nat.is_ge(Bool.pick(Nat, _ && Tree.alive(L0, n), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, n), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, L0), L0, n), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, Tree.space_of(1n+List.length(&2, T.Fact, L0), L0, n)), 4n), 4n, 0n)), 0n), 3n) == True{} : Bool}
  %Equal.sym(Bool, Tree.alive(L0, n), True{}, eal) : {Nat.is_ge(Bool.pick(Nat, True{} && _, Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, n), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, L0), L0, n), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, Tree.space_of(1n+List.length(&2, T.Fact, L0), L0, n)), 4n), 4n, 0n)), 0n), 3n) == True{} : Bool}
  N.ge_max_l(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, n), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, L0), L0, n), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, Tree.space_of(1n+List.length(&2, T.Fact, L0), L0, n)), 4n), 4n, 0n), 3n, ei)

def can3(+L0: List<&2, T.Fact>, +u: Nat, +n: Nat, ea: {Sub.active(L0, u) == True{} : Bool}, ep: {Nat.is_ge(Roles.private_role(L0, u, n), 3n) == True{} : Bool}) -> {V.can(L0, S.request(u), T.Edit{}, n) == True{} : Bool}:
  %Equal.sym(Bool, Sub.active(L0, u), True{}, ea) : {Nat.is_ge(Nat.max(Bool.pick(Nat, _, Nat.max(Roles.private_role(L0, u, n), Anonymous.public_role(L0, 0n, None{}, n)), 0n), Bool.pick(Nat, Sub.admin(L0, u) && Tree.alive(L0, n), 1n, 0n)), 3n) == True{} : Bool}
  N.ge_max_l(Nat.max(Roles.private_role(L0, u, n), Anonymous.public_role(L0, 0n, None{}, n)), Bool.pick(Nat, Sub.admin(L0, u) && Tree.alive(L0, n), 1n, 0n), 3n, N.ge_max_l(Roles.private_role(L0, u, n), Anonymous.public_role(L0, 0n, None{}, n), 3n, ep))

def ap_t(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, e: {Tree.alive_path(1n+List.length(&2, T.Fact, xs), M.write_grant(xs, T.User{u}, r, 3n), r) == Tree.alive_path(1n+List.length(&2, T.Fact, xs), xs, r) : Bool}, al: {Tree.alive(xs, r) == True{} : Bool}) -> {Tree.alive_path(1n+List.length(&2, T.Fact, xs), M.write_grant(xs, T.User{u}, r, 3n), r) == True{} : Bool}:
  %Equal.sym(Bool, Tree.alive_path(1n+List.length(&2, T.Fact, xs), M.write_grant(xs, T.User{u}, r, 3n), r), Tree.alive_path(1n+List.length(&2, T.Fact, xs), xs, r), e) : {_ == True{} : Bool}
  al

def lg(+xs: List<&2, T.Fact>, +actor: T.Actor, +u: Nat, +r: Nat, +ea: {Sub.active(xs, u) == True{} : Bool}, al: {Tree.alive(xs, r) == True{} : Bool}) -> {V.can(M.write_grant(xs, T.User{u}, r, 3n), S.request(u), T.Edit{}, r) == True{} : Bool}:
  +ay = SCF.act_tr(xs, M.write_grant(xs, T.User{u}, r, 3n), u, FR.frame(AF.AC(), xs, actor, T.Grant{r, T.User{u}, 3n}, {==}), ea)
  +ap = AL2.ap_eq(1n+List.length(&2, T.Fact, xs), M.write_grant(xs, T.User{u}, r, 3n), xs, r, FR.frame(AL.TRC(), xs, actor, T.Grant{r, T.User{u}, 3n}, {==}))
  can3(M.write_grant(xs, T.User{u}, r, 3n), u, r, ay, pr3(M.write_grant(xs, T.User{u}, r, 3n), u, r, ay, alive_of(1n+List.length(&2, T.Fact, xs), M.write_grant(xs, T.User{u}, r, 3n), r, ap_t(xs, u, r, ap, al)), inh3(M.write_grant(xs, T.User{u}, r, 3n), u, r, H.put_self(F.drop_key(M.clear_origin(xs, T.User{u}, r), T.Fact{T.GrantUser{}, r, u, 3n}), T.Fact{T.GrantUser{}, r, u, 3n}))))

def RolesGrants.lower_grant_progress(s, valid, at, actor, u, r, enabled, alive, accepted):
  lg(Replay.snapshot(s), actor, u, r, enabled, alive)
