import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anonymous
import ../kernel/replay.bend as Replay
import ../kernel/views.bend as V
import ../kernel/space-directory.bend as Directory
import ../laws/support.bend as S
import ../laws/admin.bend as Admin
import ../laws/revocation.bend as Revocation
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./roles-basic.bend as RB
import ./no-grants.bend as NG
import ./directory.bend as Dir

def eq0(-x: Nat, e: {x == 0n : Nat}) -> {Nat.is_eq(x, 0n) == True{} : Bool}:
  %Equal.sym(Nat, x, 0n, e) : {Nat.is_eq(_, 0n) == True{} : Bool}
  {==}

def admin_visible(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, e: {Sub.admin(xs, u) && Tree.alive(xs, r) == True{} : Bool}) -> {V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r) == True{} : Bool}:
  %Equal.sym(Bool, Sub.admin(xs, u) && Tree.alive(xs, r), True{}, e) : {Nat.is_ge(Nat.max(Anonymous.user_role(xs, u, 0n, None{}, r), Bool.pick(Nat, _, 1n, 0n)), 1n) == True{} : Bool}
  N.ge_max_r(Anonymous.user_role(xs, u, 0n, None{}, r), 1n, 1n, {==})

def Admin.admin_adds_only_read(s, valid, u, now, link, r):
  O.and_true(Nat.is_eq(K.recheck(s, T.Request{T.User{u}, now, link}, r), Nat.max(S.user_rank(s, u, now, link, r), Bool.pick(Nat, Sub.admin(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), r), T.viewer(), 0n))), S.implies(Sub.admin(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), r) && Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), V.listed(Directory.ids(K.space_directory(s, S.request(u))), r)), N.is_eq_refl(V.role(Replay.snapshot(s), T.Request{T.User{u}, now, link}, r)), L.impl_intro(Sub.admin(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), r) && Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), V.listed(Directory.ids(K.space_directory(s, S.request(u))), r), +h => Dir.listed_scan(V.candidates(Replay.snapshot(s)), Replay.snapshot(s), S.request(u), r, Dir.cand_of_space(Replay.snapshot(s), r, Dir.space_of_kind(Replay.snapshot(s), r, L.and_r(Sub.admin(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), r), Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), h))), O.and_true(Tree.alive(Replay.snapshot(s), r) && Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), V.visible(Replay.snapshot(s), S.request(u), r), O.and_true(Tree.alive(Replay.snapshot(s), r), Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), L.and_r(Sub.admin(Replay.snapshot(s), u), Tree.alive(Replay.snapshot(s), r), L.and_l(Sub.admin(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), r), Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), h)), L.and_r(Sub.admin(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), r), Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), h)), admin_visible(Replay.snapshot(s), u, r, L.and_l(Sub.admin(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), r), Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), h))))))

def ur_zero(A: Bool, -P: Nat, -PB: Nat, e1: {P == 0n : Nat}, e2: {PB == 0n : Nat}) -> {Bool.pick(Nat, A, Nat.max(P, PB), 0n) == 0n : Nat}:
  match A:
    case True{}:
      %Equal.sym(Nat, P, 0n, e1) : {Nat.max(_, PB) == 0n : Nat}
      %Equal.sym(Nat, PB, 0n, e2) : {Nat.max(0n, _) == 0n : Nat}
      {==}
    case False{}:
      {==}

def pub0(al: Bool, pp: Bool, e: {pp == False{} : Bool}) -> {Bool.pick(Nat, al && (pp || False{}), 1n, 0n) == 0n : Nat}:
  match al pp:
    case True{} True{}:
      L.absurd({1n == 0n : Nat}, e)
    case True{} False{}:
      {==}
    case False{} _:
      {==}

def read_floor(b: Bool) -> {Nat.is_ge(Nat.max(0n, Bool.pick(Nat, b, 1n, 0n)), 1n) == b : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def rev_read(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, zero: {Anonymous.user_role(xs, u, 0n, None{}, r) == 0n : Nat}) -> {V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Read{}, r) == (Sub.admin(xs, u) && Tree.alive(xs, r)) : Bool}:
  %Equal.sym(Nat, Anonymous.user_role(xs, u, 0n, None{}, r), 0n, zero) : {Nat.is_ge(Nat.max(_, Bool.pick(Nat, Sub.admin(xs, u) && Tree.alive(xs, r), 1n, 0n)), 1n) == (Sub.admin(xs, u) && Tree.alive(xs, r)) : Bool}
  read_floor(Sub.admin(xs, u) && Tree.alive(xs, r))

def Revocation.membership_revocation_is_current(s, valid, at, actor, g, u, r, accepted, no_remaining_grants, not_published):
  rev_read(Replay.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}), u, r, ur_zero(Sub.active(Replay.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}), u), Roles.private_role(Replay.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}), u, r), Anonymous.public_role(Replay.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}), 0n, None{}, r), NG.private_zero(Replay.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}), u, r, no_remaining_grants), pub0(Tree.alive(Replay.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}), r), Anonymous.public_path(1n+List.length(&2, T.Fact, Replay.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at})), Replay.snapshot(T.Event{s, actor, T.RemoveMember{g, T.User{u}}, at}), r), not_published)))
