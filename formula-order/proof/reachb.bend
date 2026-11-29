import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./paths.bend as P
import ./walkb.bend as B

def pack(+graph: List<&2, K.Column>, +source: Nat, +target: Nat, +reached: {K.has(K.walk(List.length(&2, K.Column, graph), graph, K.Frontier{Nil{}, [source]}), target) == True{} : Bool}) -> P.PP(graph, source, target, List.length(&2, K.Column, graph)):
  B.walk_b(List.length(&2, K.Column, graph), graph, K.Frontier{Nil{}, [source]}, 0n, source, target,
    Tuple{Unit{}, Tuple{Tuple{Nil{}, L.and_i(Laws.path_follows(Nil{}, graph, source, source), Nat.is_le(0n, 0n), N.is_eq_refl(source), {==})}, Unit{}}},
    L.subst(Nat, List.length(&2, K.Column, graph), Nat.add(List.length(&2, K.Column, graph), 0n), w => {Nat.is_le(w, List.length(&2, K.Column, graph)) == True{} : Bool}, Equal.sym(Nat, Nat.add(List.length(&2, K.Column, graph), 0n), List.length(&2, K.Column, graph), N.add_zero_r(List.length(&2, K.Column, graph))), N.le_refl(List.length(&2, K.Column, graph))),
    reached)

def repack(+graph: List<&2, K.Column>, +source: Nat, +target: Nat, +a: P.PP(graph, source, target, List.length(&2, K.Column, graph))) -> &path: List<&2, Nat> -> {Bool.and(Bool.and(Laws.positive(path), Laws.path_follows(path, graph, source, target)), Nat.is_le(List.length(&2, Nat, path), List.length(&2, K.Column, graph))) == True{} : Bool}:
  match a:
    case Tuple{p, e}:
      (p, e)

def reach_path(+graph: List<&2, K.Column>, +source: Nat, +target: Nat, +reached: {K.has(K.reachable(graph, source), target) == True{} : Bool}) -> &path: List<&2, Nat> -> {Bool.and(Bool.and(Laws.positive(path), Laws.path_follows(path, graph, source, target)), Nat.is_le(List.length(&2, Nat, path), List.length(&2, K.Column, graph))) == True{} : Bool}:
  repack(graph, source, target, pack(graph, source, target, reached))

def Laws.reachable_has_positive_path(graph, valid, source, target, listed, reached):
  reach_path(graph, source, target, reached)
