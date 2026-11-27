import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/views.bend as V
import ../kernel/subjects.bend as Subjects
import ./intent-predicates.bend as P

# A sufficient non-widening condition, independent of Exposure.widens.
# Both parent chains below their common space carry no read policy.
def on_parent_chains(+xs: List<&2, T.Fact>, +space: Nat, +root: Nat, +destination: Nat, +r: Nat) -> Bool:
  Nat.is_ne(r, space) && Tree.beneath(xs, space, r) && (Tree.beneath(xs, r, Tree.parent(xs, root)) || Tree.beneath(xs, r, destination))

def neutral_chains(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +space: Nat, +root: Nat, +destination: Nat) -> Bool:
  match scan:
    case Nil{}: True{}
    case T.Fact{rel, o, who, rank} <> rest:
      Bool.not(((F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{}) || F.same_relation(rel, T.Restricted{}) || F.same_relation(rel, T.Published{})) && on_parent_chains(xs, space, root, destination, o)) || (F.same_relation(rel, T.LinkTarget{}) && on_parent_chains(xs, space, root, destination, who))) && neutral_chains(rest, xs, space, root, destination)

def safe_move(+xs: List<&2, T.Fact>, +root: Nat, +destination: Nat) -> Bool:
  +space = Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root)
  Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, destination, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, destination)) && Nat.is_eq(space, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, destination)) && neutral_chains(xs, xs, space, root, destination)

# Scan structural facts directly; do not call authority.all_below.
def editable_subtree(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +q: T.Request, +root: Nat) -> Bool:
  match scan:
    case Nil{}: True{}
    case T.Fact{rel, r, parent, rank} <> rest:
      (Bool.not((F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.alive(xs, r) && Tree.beneath(xs, root, r)) || V.can(xs, q, T.Delete{}, r)) && editable_subtree(rest, xs, q, root)

def space_delete_authority(+xs: List<&2, T.Fact>, +actor: T.Actor, +space: Nat, +at: Nat) -> Bool:
  match actor:
    case T.Person{u}: Subjects.admin(xs, u) || V.can(xs, P.actor_request(actor, at), T.Manage{}, space)
    case other: False{}

def delete_authority(+xs: List<&2, T.Fact>, +actor: T.Actor, +root: Nat, +at: Nat) -> Bool:
  Tree.alive(xs, root) && Nat.is_gt(root, 0n) && Bool.pick(Bool, Nat.is_eq(Tree.node_kind(xs, root), 2n), space_delete_authority(xs, actor, root, at), Nat.is_ge(Tree.node_kind(xs, root), 3n) && V.can(xs, P.actor_request(actor, at), T.Delete{}, root) && editable_subtree(xs, xs, P.actor_request(actor, at), root))

law editor_safe_move_succeeds:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: T.Actor
  for +root: Nat
  for +destination: Nat
  for active: {P.active_actor(R.snapshot(s), actor) == True{} : Bool}
  for edit: {K.check(s, P.actor_request(actor, at), T.Edit{}, root) == True{} : Bool}
  for create: {K.check(s, P.actor_request(actor, at), T.Create{}, destination) == True{} : Bool}
  for neutral: {safe_move(R.snapshot(s), root, destination) == True{} : Bool}
  {K.apply(s, actor, T.MoveResource{root, destination}, at) == T.Accepted{T.Event{s, actor, T.MoveResource{root, destination}, at}} : T.Outcome}

# Rules 51/71: includes editor subtree deletion and manager/admin space deletion.
law authorized_deletion_succeeds:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: T.Actor
  for +root: Nat
  for active: {P.active_actor(R.snapshot(s), actor) == True{} : Bool}
  for authority: {delete_authority(R.snapshot(s), actor, root, at) == True{} : Bool}
  {K.apply(s, actor, T.DeleteResource{root}, at) == T.Accepted{T.Event{s, actor, T.DeleteResource{root}, at}} : T.Outcome}
