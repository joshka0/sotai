import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C
import ./disc.bend as D
import ./expand.bend as E
import ./graph.bend as G
import ./clo.bend as O
import ./walkc.bend as W

def vi_cols(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}) -> {K.columns_valid(g, K.ids(g)) == True{} : Bool}:
  L.and_r(K.unique(K.ids(g)), K.columns_valid(g, K.ids(g)), v)

def vi_unique(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}) -> {K.unique(K.ids(g)) == True{} : Bool}:
  L.and_l(K.unique(K.ids(g)), K.columns_valid(g, K.ids(g)), v)

def has_self(+src: Nat) -> {K.has([src], src) == True{} : Bool}:
  S.has_here(src, Nil{}, src, N.is_eq_refl(src))

def reach_complete(+m: Nat, +g: List<&2, K.Column>, +src: Nat, +t: Nat, +p: List<&2, Nat>, +v: {K.columns_valid(g, K.ids(g)) == True{} : Bool}, +ls: {K.has(K.ids(g), src) == True{} : Bool}, +lt: {K.has(K.ids(g), t) == True{} : Bool}, +wit: {Laws.positive(p) && Laws.path_follows(p, g, src, t) == True{} : Bool}, +hlen: {List.length(&2, K.Column, g) == 1n+m : Nat}) -> {K.has(K.walk(1n+m, g, K.Frontier{Nil{}, [src]}), t) == True{} : Bool}:
  W.walk_c(m, g, O.ex([src], g, Nil{}), 1n, src, t, p, v, lt, wit,
    O.clo_new(D.fseen(O.ex([src], g, Nil{})), g, Nil{}, [src], Unit{}, T.subset_refl(D.fseen(O.ex([src], g, Nil{})))),
    Inr{O.clo_elem(src, g, Nil{}, [src], Inl{has_self(src)})},
    E.e_unique([src], g, K.Frontier{Nil{}, Nil{}}, {==}),
    E.e_sub([src], g, K.Frontier{Nil{}, Nil{}}, K.ids(g), {==}, W.deps_sub_ids([src], g, v, L.and_i(K.has(K.ids(g), src), K.subset(Nil{}, K.ids(g)), ls, {==}))),
    E.e_nsub([src], g, K.Frontier{Nil{}, Nil{}}, {==}),
    W.cnt_step(D.fnext(O.ex([src], g, Nil{})), Nil{}, D.fseen(O.ex([src], g, Nil{})), 0n, {==}, {==}, E.e_nsub([src], g, K.Frontier{Nil{}, Nil{}}, {==}), {==}, x => hx => W.fresh_new(Nil{}, [src], g, x, hx)),
    Equal.trans(Nat, Nat.add(m, 1n), 1n+m, List.length(&2, K.Column, g), Equal.trans(Nat, Nat.add(m, 1n), 1n+Nat.add(m, 0n), 1n+m, N.add_succ_r(m, 0n), Equal.cong(Nat, Nat, n => 1n+n, Nat.add(m, 0n), m, N.add_zero_r(m))), Equal.sym(Nat, List.length(&2, K.Column, g), 1n+m, hlen)))

def pos_reach(+graph: List<&2, K.Column>, +valid: {K.valid_input(graph) == True{} : Bool}, +source: Nat, +target: Nat, +listed: {K.has(K.ids(graph), source) && K.has(K.ids(graph), target) == True{} : Bool}, +path: List<&2, Nat>, +witness: {Laws.positive(path) && Laws.path_follows(path, graph, source, target) == True{} : Bool}) -> {K.has(K.reachable(graph, source), target) == True{} : Bool}:
  match graph:
    case Nil{}:
      L.absurd_ft({K.has(K.reachable(Nil{}, source), target) == True{} : Bool}, L.and_l(K.has(K.ids(Nil{}), source), K.has(K.ids(Nil{}), target), listed))
    case +k <> +rest:
      reach_complete(List.length(&2, K.Column, rest), k <> rest, source, target, path, vi_cols(k <> rest, valid), L.and_l(K.has(K.ids(k <> rest), source), K.has(K.ids(k <> rest), target), listed), L.and_r(K.has(K.ids(k <> rest), source), K.has(K.ids(k <> rest), target), listed), witness, {==})

def Laws.positive_path_is_reachable(graph, valid, source, target, listed, path, witness):
  pos_reach(graph, valid, source, target, listed, path, witness)
