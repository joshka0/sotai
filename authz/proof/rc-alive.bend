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

def as_step(b0: Bool, b2: Bool, +p: Nat, +g: Nat, +xs: List<&2, T.Fact>, +id: Nat, eb0: {Nat.is_eq(id, 0n) == b0 : Bool}, eb2: {Nat.is_eq(Tree.node_kind(xs, id), 2n) == b2 : Bool}, e: {Nat.is_gt(Tree.node_kind(xs, id), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, id)) && Bool.pick(Unit -> Bool, b0 || b2, u => True{}, u => Tree.alive_path(p, xs, Tree.parent(xs, id)))(Unit{}) == True{} : Bool}, ih: {Tree.alive_path(p, xs, Tree.parent(xs, id)) == True{} : Bool} -> {Tree.alive_path(1n+g, xs, Tree.space_of(p, xs, Tree.parent(xs, id))) == True{} : Bool}) -> {Tree.alive_path(1n+g, xs, Bool.pick(Unit -> Nat, b2 || b0, u => id, u => Tree.space_of(p, xs, Tree.parent(xs, id)))(Unit{})) == True{} : Bool}:
  match b0 b2:
    case True{} True{}:
      %Equal.sym(Bool, Nat.is_eq(id, 0n), True{}, eb0) : {Nat.is_gt(Tree.node_kind(xs, id), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, id)) && Bool.pick(Unit -> Bool, _ || Nat.is_eq(Tree.node_kind(xs, id), 2n), u => True{}, u => Tree.alive_path(g, xs, Tree.parent(xs, id)))(Unit{}) == True{} : Bool}
      e
    case True{} False{}:
      %Equal.sym(Bool, Nat.is_eq(id, 0n), True{}, eb0) : {Nat.is_gt(Tree.node_kind(xs, id), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, id)) && Bool.pick(Unit -> Bool, _ || Nat.is_eq(Tree.node_kind(xs, id), 2n), u => True{}, u => Tree.alive_path(g, xs, Tree.parent(xs, id)))(Unit{}) == True{} : Bool}
      e
    case False{} True{}:
      %Equal.sym(Bool, Nat.is_eq(id, 0n), False{}, eb0) : {Nat.is_gt(Tree.node_kind(xs, id), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, id)) && Bool.pick(Unit -> Bool, _ || Nat.is_eq(Tree.node_kind(xs, id), 2n), u => True{}, u => Tree.alive_path(g, xs, Tree.parent(xs, id)))(Unit{}) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, id), 2n), True{}, eb2) : {Nat.is_gt(Tree.node_kind(xs, id), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, id)) && Bool.pick(Unit -> Bool, False{} || _, u => True{}, u => Tree.alive_path(g, xs, Tree.parent(xs, id)))(Unit{}) == True{} : Bool}
      e
    case False{} False{}:
      ih(L.and_r(Nat.is_gt(Tree.node_kind(xs, id), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, id)), Tree.alive_path(p, xs, Tree.parent(xs, id)), e))

# The space of an alive node is alive.
def alive_sp(f: Nat, +xs: List<&2, T.Fact>, +id: Nat, +g: Nat, e: {Tree.alive_path(f, xs, id) == True{} : Bool}) -> {Tree.alive_path(1n+g, xs, Tree.space_of(f, xs, id)) == True{} : Bool}:
  match f:
    case 0n:
      L.absurd_ft({Tree.alive_path(1n+g, xs, Tree.space_of(0n, xs, id)) == True{} : Bool}, e)
    case 1n+(+p):
      as_step(Nat.is_eq(id, 0n), Nat.is_eq(Tree.node_kind(xs, id), 2n), p, g, xs, id, {==}, {==}, e, h => alive_sp(p, xs, Tree.parent(xs, id), g, h))
