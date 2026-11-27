import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./admin-facts.bend as AF
import ./ap-lib.bend as AL

# Aliveness reads only node and tombstone facts.
def ap_eq(f: Nat, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +id: Nat, +fr: {P.proj(AL.TRC(), L1) == P.proj(AL.TRC(), L2) : List<&2, T.Fact>}) -> {Tree.alive_path(f, L1, id) == Tree.alive_path(f, L2, id) : Bool}:
  match f:
    case 0n:
      {==}
    case 1n+(+p):
      %Equal.sym(Nat, Tree.node_kind(L1, id), Tree.node_kind(L2, id), AL.kd_eq(L1, L2, id, fr)) : {Nat.is_gt(_, 0n) && Bool.not(F.has(L1, T.Fact{T.Tombstone{}, id, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(p, L1, Tree.parent(L1, id)))(Unit{}) == Tree.alive_path(1n+p, L2, id) : Bool}
      %Equal.sym(Bool, F.has(L1, T.Fact{T.Tombstone{}, id, 0n, 0n}), F.has(L2, T.Fact{T.Tombstone{}, id, 0n, 0n}), AF.has_tr(AL.TRC(), L2, L1, T.Fact{T.Tombstone{}, id, 0n, 0n}, fr, {==})) : {Nat.is_gt(Tree.node_kind(L2, id), 0n) && Bool.not(_) && Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || Nat.is_eq(Tree.node_kind(L2, id), 2n), u => True{}, u => Tree.alive_path(p, L1, Tree.parent(L1, id)))(Unit{}) == Tree.alive_path(1n+p, L2, id) : Bool}
      %Equal.sym(Nat, Tree.parent(L1, id), Tree.parent(L2, id), AL.pa_eq(L1, L2, id, fr)) : {Nat.is_gt(Tree.node_kind(L2, id), 0n) && Bool.not(F.has(L2, T.Fact{T.Tombstone{}, id, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || Nat.is_eq(Tree.node_kind(L2, id), 2n), u => True{}, u => Tree.alive_path(p, L1, _))(Unit{}) == Tree.alive_path(1n+p, L2, id) : Bool}
      %Equal.sym(Bool, Tree.alive_path(p, L1, Tree.parent(L2, id)), Tree.alive_path(p, L2, Tree.parent(L2, id)), ap_eq(p, L1, L2, Tree.parent(L2, id), fr)) : {Nat.is_gt(Tree.node_kind(L2, id), 0n) && Bool.not(F.has(L2, T.Fact{T.Tombstone{}, id, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || Nat.is_eq(Tree.node_kind(L2, id), 2n), u => True{}, u => _)(Unit{}) == Tree.alive_path(1n+p, L2, id) : Bool}
      {==}

def am(c: Bool, K: Bool, -A: Bool, -B: Bool, e: {K && Bool.pick(Unit -> Bool, c, u => True{}, u => A)(Unit{}) == True{} : Bool}, ih: {A == True{} : Bool} -> {B == True{} : Bool}) -> {K && Bool.pick(Unit -> Bool, c, u => True{}, u => B)(Unit{}) == True{} : Bool}:
  match c K:
    case True{} _:
      e
    case False{} True{}:
      ih(e)
    case False{} False{}:
      e

# More fuel never kills a node.
def ap_mono(f: Nat, g: Nat, +L0: List<&2, T.Fact>, +id: Nat, ge: {Nat.is_ge(g, f) == True{} : Bool}, e: {Tree.alive_path(f, L0, id) == True{} : Bool}) -> {Tree.alive_path(g, L0, id) == True{} : Bool}:
  match f g:
    case 0n _:
      L.absurd_ft({Tree.alive_path(g, L0, id) == True{} : Bool}, e)
    case 1n+p 0n:
      L.absurd_ft({Tree.alive_path(0n, L0, id) == True{} : Bool}, ge)
    case 1n+p 1n+q:
      am(Nat.is_eq(id, 0n) || Nat.is_eq(Tree.node_kind(L0, id), 2n), Nat.is_gt(Tree.node_kind(L0, id), 0n) && Bool.not(F.flag(L0, T.Tombstone{}, id)), Tree.alive_path(p, L0, Tree.parent(L0, id)), Tree.alive_path(q, L0, Tree.parent(L0, id)), e, h => ap_mono(p, q, L0, Tree.parent(L0, id), ge, h))
