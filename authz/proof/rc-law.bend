import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/replay.bend as Replay
import ../laws/support.bend as S
import ../laws/tree-restrictions.bend as TreeLaws
import ./logic.bend as L
import ./nat.bend as N
import ./order.bend as O
import ./space-creator.bend as SC
import ./rc-inh2.bend as RI2
import ./rc-alive.bend as RAl

def ge4(+x: Nat, e: {x == 4n : Nat}) -> {Nat.is_ge(x, 4n) == True{} : Bool}:
  %Equal.sym(Nat, x, 4n, e) : {Nat.is_ge(_, 4n) == True{} : Bool}
  {==}

def bon(cb: Bool, +xs: List<&2, T.Fact>, +u: Nat, +barrier: Nat, +r: Nat, ecb: {Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n) == cb : Bool}, nsm: {Nat.is_lt(Roles.private_role(xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n) == True{} : Bool}, act: {Sub.active(xs, u) == True{} : Bool}, al: {Tree.alive(xs, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)) == True{} : Bool}) -> {Nat.is_le(Bool.pick(Nat, cb, 4n, 0n), S.below_grants(xs, xs, u, barrier, r)) == True{} : Bool}:
  match cb:
    case True{}:
      L.clash({Nat.is_le(4n, S.below_grants(xs, xs, u, barrier, r)) == True{} : Bool}, Nat.is_lt(Roles.private_role(xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), nsm, N.cmp_lt_of_ge(Nat.cmp(Roles.private_role(xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), SC.pr_ge(xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), act, al, ge4(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), N.eq_of_is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n, L.and_r(Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n), Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), ecb))))))
    case False{}:
      O.le_zero(S.below_grants(xs, xs, u, barrier, r))

def pr_cut(c: Bool, +xs: List<&2, T.Fact>, +u: Nat, +barrier: Nat, +r: Nat, ec: {Sub.active(xs, u) && Tree.alive(xs, r) == c : Bool}, below: {Tree.beneath(xs, barrier, r) == True{} : Bool}, hr: {F.flag(xs, T.Restricted{}, barrier) == True{} : Bool}, nsm: {Nat.is_lt(Roles.private_role(xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n) == True{} : Bool}) -> {Nat.is_le(Bool.pick(Nat, c, Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), 4n, 0n)), 0n), S.below_grants(xs, xs, u, barrier, r)) == True{} : Bool}:
  match c:
    case True{}:
      +ec2 = ec
      O.max_le(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), 4n, 0n), S.below_grants(xs, xs, u, barrier, r), RI2.inh_top(xs, u, barrier, r, below, hr), bon(Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), 4n), xs, u, barrier, r, {==}, nsm, L.and_l(Sub.active(xs, u), Tree.alive(xs, r), ec2), RAl.alive_sp(1n+List.length(&2, T.Fact, xs), xs, r, List.length(&2, T.Fact, xs), L.and_r(Sub.active(xs, u), Tree.alive(xs, r), ec2))))
    case False{}:
      O.le_zero(S.below_grants(xs, xs, u, barrier, r))

def TreeLaws.restriction_cuts_above(s, valid, u, barrier, r, restricted, below, not_space_manager):
  pr_cut(Sub.active(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), r), Replay.snapshot(s), u, barrier, r, {==}, below, restricted, not_space_manager)
