import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/authority.bend as Auth
import ./support.bend as S
import ./intent-predicates.bend as P

def forbidden(+out: T.Outcome) -> Bool:
  match out:
    case T.Rejected{T.Forbidden{}}: True{}
    case other: False{}

def move_shape(+xs: List<&2, T.Fact>, +root: Nat, +destination: Nat) -> Bool:
  Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, destination, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, destination))

# R66: quantify the gained reader, not the kernel's Exposure.widens helper.
law moves_do_not_widen_without_manager:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: T.Actor
  for +root: Nat
  for +destination: Nat
  for +who: T.Subject
  for human_or_anonymous: {S.human_or_anonymous(who) == True{} : Bool}
  for +link: Maybe<&2, Nat>
  for +r: Nat
  {S.implies(Tree.beneath(R.snapshot(s), root, r) && S.succeeds(K.apply(s, actor, T.MoveResource{root, destination}, at)) && Bool.not(K.check(s, T.Request{who, at, link}, T.Read{}, r)) && K.check(T.Event{s, actor, T.MoveResource{root, destination}, at}, T.Request{who, at, link}, T.Read{}, r), K.check(s, Auth.request(actor), T.Manage{}, root)) && S.implies(P.active_actor(R.snapshot(s), actor) && move_shape(R.snapshot(s), root, destination) && K.check(s, Auth.request(actor), T.Edit{}, root) && K.check(s, Auth.request(actor), T.Create{}, destination) && Bool.not(S.succeeds(K.apply(s, actor, T.MoveResource{root, destination}, at))), forbidden(K.apply(s, actor, T.MoveResource{root, destination}, at))) == True{} : Bool}
