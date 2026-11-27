import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./set-shape.bend as C
import ./world-projection.bend as V
import ./order-projection.bend as P
import ./order-local.bend as Local
import ./indexes.bend as I
import ./order-bounds.bend as B

def tail(xs: List<&2, Nat>) -> List<&2, Nat>:
  match xs:
    case Nil{}: Nil{}
    case Con{x, rest}: rest

def head(xs: List<&2, Nat>) -> Nat:
  match xs:
    case Nil{}: 0n
    case Con{x, rest}: x

def nil_clash(-G: Type, +i: Nat, +xs: List<&2, Nat>, +h: {i <> xs == Nil{} : List<&2, Nat>}) -> G:
  L.absurd_ft(G, Equal.cong(List<&2, Nat>, Bool, z => List.is_empty(&2, Nat, z), i <> xs, Nil{}, h))

def absent_head(d: List<&2, K.Entry>, +i: Nat, +ha: {K.mem(Laws.entry_indexes(d), i) == False{} : Bool}) -> {K.maybe_nat_eq(Some{i}, K.index_of(d)) == False{} : Bool}:
  match d:
    case Nil{}: {==}
    case Con{K.Entry{+j, eo, tag, ek, cs}, +rest}: Equal.trans(Bool, Nat.is_eq(i, j), Nat.is_eq(j, i), False{}, N.is_eq_sym(i, j), L.or_f_l(Nat.is_eq(j, i), K.mem(Laws.entry_indexes(rest), i), ha))

def undo_order(restore: Bool, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +eo: K.Origin, +tag: Nat, +ek: K.EntryKind, +cs: List<&2, K.Change>, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +ha: {K.mem(Laws.items_of(di, s), i) == False{} : Bool}) -> {K.after_undo(K.Order{K.Item{s, i} <> di, ui}, s, K.summarize(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}), K.summarize(K.Stack{d, Bool.pick(List<&2, K.Entry>, restore, K.Entry{i, eo, tag, ek, cs} <> u, u)})) == K.Order{di, Bool.pick(List<&2, K.Item>, restore, K.Item{s, i} <> ui, ui)} : K.Order}:
  match restore:
    case True{}:
      %Equal.sym(Bool, Nat.is_ge(List.length(&2, K.Entry, d), 1n+List.length(&2, K.Entry, d)), False{}, Local.ge_prev(List.length(&2, K.Entry, d))) : {Bool.pick(Unit -> K.Order, _ || False{}, v => K.Order{K.Item{s, i} <> di, ui}, v => K.move_undo(K.find_item(K.Item{s, i} <> di, s, Some{i}), K.Order{K.Item{s, i} <> di, ui}, Nat.is_gt(1n+List.length(&2, K.Entry, u), List.length(&2, K.Entry, u))))(Unit{}) == K.Order{di, K.Item{s, i} <> ui} : K.Order}
      %Equal.sym(Bool, Nat.is_gt(1n+List.length(&2, K.Entry, u), List.length(&2, K.Entry, u)), True{}, Local.gt_next(List.length(&2, K.Entry, u))) : {K.move_undo(K.find_item(K.Item{s, i} <> di, s, Some{i}), K.Order{K.Item{s, i} <> di, ui}, _) == K.Order{di, K.Item{s, i} <> ui} : K.Order}
      %Equal.sym(Maybe<&2, K.Item>, K.find_item(K.Item{s, i} <> di, s, Some{i}), Some{K.Item{s, i}}, P.find_head(s, i, di)) : {K.move_undo(_, K.Order{K.Item{s, i} <> di, ui}, True{}) == K.Order{di, K.Item{s, i} <> ui} : K.Order}
      Equal.cong(List<&2, K.Item>, K.Order, z => K.Order{z, K.Item{s, i} <> ui}, K.remove_item(K.Item{s, i} <> di, K.Item{s, i}), di, P.remove_head(s, i, di, ha))
    case False{}:
      %Equal.sym(Bool, Nat.is_ge(List.length(&2, K.Entry, d), 1n+List.length(&2, K.Entry, d)), False{}, Local.ge_prev(List.length(&2, K.Entry, d))) : {Bool.pick(Unit -> K.Order, _ || False{}, v => K.Order{K.Item{s, i} <> di, ui}, v => K.move_undo(K.find_item(K.Item{s, i} <> di, s, Some{i}), K.Order{K.Item{s, i} <> di, ui}, Nat.is_gt(List.length(&2, K.Entry, u), List.length(&2, K.Entry, u))))(Unit{}) == K.Order{di, ui} : K.Order}
      %Equal.sym(Bool, Nat.is_gt(List.length(&2, K.Entry, u), List.length(&2, K.Entry, u)), False{}, Local.gt_self(List.length(&2, K.Entry, u))) : {K.move_undo(K.find_item(K.Item{s, i} <> di, s, Some{i}), K.Order{K.Item{s, i} <> di, ui}, _) == K.Order{di, ui} : K.Order}
      %Equal.sym(Maybe<&2, K.Item>, K.find_item(K.Item{s, i} <> di, s, Some{i}), Some{K.Item{s, i}}, P.find_head(s, i, di)) : {K.move_undo(_, K.Order{K.Item{s, i} <> di, ui}, False{}) == K.Order{di, ui} : K.Order}
      Equal.cong(List<&2, K.Item>, K.Order, z => K.Order{z, ui}, K.remove_item(K.Item{s, i} <> di, K.Item{s, i}), di, P.remove_head(s, i, di, ha))

def redo_order(restore: Bool, +room: Nat, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +eo: K.Origin, +tag: Nat, +ek: K.EntryKind, +cs: List<&2, K.Change>, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +ha: {K.mem(Laws.items_of(ui, s), i) == False{} : Bool}, +hd: {K.mem(Laws.entry_indexes(d), i) == False{} : Bool}) -> {K.after_redo(1n+room, K.Order{di, K.Item{s, i} <> ui}, s, K.summarize(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}), K.summarize(K.Stack{Bool.pick(List<&2, K.Entry>, restore, List.take(&2, K.Entry, K.Entry{i, eo, tag, ek, cs} <> d, 1n+room), d), u})) == K.Order{Bool.pick(List<&2, K.Item>, restore, K.bounded(1n+room, s, K.Item{s, i} <> di), di), ui} : K.Order}:
  match restore:
    case True{}:
      %Equal.sym(Bool, Nat.is_ge(List.length(&2, K.Entry, u), 1n+List.length(&2, K.Entry, u)), False{}, Local.ge_prev(List.length(&2, K.Entry, u))) : {Bool.pick(Unit -> K.Order, _, v => K.Order{di, K.Item{s, i} <> ui}, v => K.move_redo(K.find_item(K.Item{s, i} <> ui, s, Bool.pick(Maybe<&2, Nat>, Bool.not(K.maybe_nat_eq(Some{i}, K.index_of(d))) && True{}, Some{i}, None{})), 1n+room, K.Order{di, K.Item{s, i} <> ui}, s, Bool.not(K.maybe_nat_eq(Some{i}, K.index_of(d))) && True{}))(Unit{}) == K.Order{K.bounded(1n+room, s, K.Item{s, i} <> di), ui} : K.Order}
      %Equal.sym(Bool, K.maybe_nat_eq(Some{i}, K.index_of(d)), False{}, absent_head(d, i, hd)) : {K.move_redo(K.find_item(K.Item{s, i} <> ui, s, Bool.pick(Maybe<&2, Nat>, Bool.not(_) && True{}, Some{i}, None{})), 1n+room, K.Order{di, K.Item{s, i} <> ui}, s, Bool.not(_) && True{}) == K.Order{K.bounded(1n+room, s, K.Item{s, i} <> di), ui} : K.Order}
      %Equal.sym(Maybe<&2, K.Item>, K.find_item(K.Item{s, i} <> ui, s, Some{i}), Some{K.Item{s, i}}, P.find_head(s, i, ui)) : {K.move_redo(_, 1n+room, K.Order{di, K.Item{s, i} <> ui}, s, True{}) == K.Order{K.bounded(1n+room, s, K.Item{s, i} <> di), ui} : K.Order}
      Equal.cong(List<&2, K.Item>, K.Order, z => K.Order{K.bounded(1n+room, s, K.Item{s, i} <> di), z}, K.remove_item(K.Item{s, i} <> ui, K.Item{s, i}), ui, P.remove_head(s, i, ui, ha))
    case False{}:
      %Equal.sym(Bool, Nat.is_ge(List.length(&2, K.Entry, u), 1n+List.length(&2, K.Entry, u)), False{}, Local.ge_prev(List.length(&2, K.Entry, u))) : {Bool.pick(Unit -> K.Order, _, v => K.Order{di, K.Item{s, i} <> ui}, v => K.move_redo(K.find_item(K.Item{s, i} <> ui, s, Bool.pick(Maybe<&2, Nat>, Bool.not(K.maybe_nat_eq(K.index_of(d), K.index_of(d))) && Maybe.is_some(&2, Nat, K.index_of(d)), K.index_of(d), None{})), 1n+room, K.Order{di, K.Item{s, i} <> ui}, s, Bool.not(K.maybe_nat_eq(K.index_of(d), K.index_of(d))) && Maybe.is_some(&2, Nat, K.index_of(d))))(Unit{}) == K.Order{di, ui} : K.Order}
      %Equal.sym(Bool, K.maybe_nat_eq(K.index_of(d), K.index_of(d)), True{}, Local.maybe_refl(K.index_of(d))) : {K.move_redo(K.find_item(K.Item{s, i} <> ui, s, Bool.pick(Maybe<&2, Nat>, Bool.not(_) && Maybe.is_some(&2, Nat, K.index_of(d)), K.index_of(d), None{})), 1n+room, K.Order{di, K.Item{s, i} <> ui}, s, Bool.not(_) && Maybe.is_some(&2, Nat, K.index_of(d))) == K.Order{di, ui} : K.Order}
      %Equal.sym(Maybe<&2, K.Item>, K.find_item(K.Item{s, i} <> ui, s, None{}), Some{K.Item{s, i}}, P.find_head_any(s, i, ui)) : {K.move_redo(_, 1n+room, K.Order{di, K.Item{s, i} <> ui}, s, False{}) == K.Order{di, ui} : K.Order}
      Equal.cong(List<&2, K.Item>, K.Order, z => K.Order{di, z}, K.remove_item(K.Item{s, i} <> ui, K.Item{s, i}), ui, P.remove_head(s, i, ui, ha))

def projected_tail(+s: Nat, +i: Nat, +di: List<&2, K.Item>, +ds: List<&2, Nat>, +h: {Laws.items_of(K.Item{s, i} <> di, s) == i <> ds : List<&2, Nat>}) -> {Laws.items_of(di, s) == ds : List<&2, Nat>}:
  Equal.cong(List<&2, Nat>, List<&2, Nat>, z => tail(z), i <> Laws.items_of(di, s), i <> ds, Equal.trans(List<&2, Nat>, i <> Laws.items_of(di, s), Laws.items_of(K.Item{s, i} <> di, s), i <> ds, Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> di, s), i <> Laws.items_of(di, s), P.self(di, s, i)), h))

def projected_head(+s: Nat, +i: Nat, +di: List<&2, K.Item>, +j: Nat, +ds: List<&2, Nat>, +h: {Laws.items_of(K.Item{s, i} <> di, s) == j <> ds : List<&2, Nat>}) -> {i == j : Nat}:
  Equal.cong(List<&2, Nat>, Nat, z => head(z), i <> Laws.items_of(di, s), j <> ds, Equal.trans(List<&2, Nat>, i <> Laws.items_of(di, s), Laws.items_of(K.Item{s, i} <> di, s), j <> ds, Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> di, s), i <> Laws.items_of(di, s), P.self(di, s, i)), h))

def undo_other(restore: Bool, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +k: Nat, +ne: {Nat.is_eq(s, k) == False{} : Bool}) -> {V.order(K.Order{di, Bool.pick(List<&2, K.Item>, restore, K.Item{s, i} <> ui, ui)}, k) == V.order(K.Order{K.Item{s, i} <> di, ui}, k) : V.Views}:
  match restore:
    case True{}: V.eq_views(V.order(K.Order{di, K.Item{s, i} <> ui}, k), V.order(K.Order{K.Item{s, i} <> di, ui}, k), Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> di, k), Laws.items_of(di, k), P.other(di, s, i, k, ne)), P.other(ui, s, i, k, ne))
    case False{}: V.eq_views(V.order(K.Order{di, ui}, k), V.order(K.Order{K.Item{s, i} <> di, ui}, k), Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> di, k), Laws.items_of(di, k), P.other(di, s, i, k, ne)), {==})

def undo_target(restore: Bool, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +eo: K.Origin, +tag: Nat, +ek: K.EntryKind, +cs: List<&2, K.Change>, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +hs: {V.order(K.Order{K.Item{s, i} <> di, ui}, s) == V.stack(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}) : V.Views}) -> {V.order(K.Order{di, Bool.pick(List<&2, K.Item>, restore, K.Item{s, i} <> ui, ui)}, s) == V.stack(K.Stack{d, Bool.pick(List<&2, K.Entry>, restore, K.Entry{i, eo, tag, ek, cs} <> u, u)}) : V.Views}:
  match restore:
    case True{}:
      V.eq_views(V.order(K.Order{di, K.Item{s, i} <> ui}, s), V.stack(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}), projected_tail(s, i, di, Laws.entry_indexes(d), V.done_eq(V.order(K.Order{K.Item{s, i} <> di, ui}, s), V.stack(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}), hs)), Equal.trans(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> ui, s), i <> Laws.items_of(ui, s), i <> Laws.entry_indexes(u), P.self(ui, s, i), Equal.cong(List<&2, Nat>, List<&2, Nat>, z => i <> z, Laws.items_of(ui, s), Laws.entry_indexes(u), V.undone_eq(V.order(K.Order{K.Item{s, i} <> di, ui}, s), V.stack(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}), hs))))
    case False{}:
      V.eq_views(V.order(K.Order{di, ui}, s), V.stack(K.Stack{d, u}), projected_tail(s, i, di, Laws.entry_indexes(d), V.done_eq(V.order(K.Order{K.Item{s, i} <> di, ui}, s), V.stack(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}), hs)), V.undone_eq(V.order(K.Order{K.Item{s, i} <> di, ui}, s), V.stack(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}), hs))

def undo_local(+restore: Bool, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +eo: K.Origin, +tag: Nat, +ek: K.EntryKind, +cs: List<&2, K.Change>, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +k: Nat, +hs: {V.order(K.Order{K.Item{s, i} <> di, ui}, s) == V.stack(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}) : V.Views}) -> {V.order(K.Order{di, Bool.pick(List<&2, K.Item>, restore, K.Item{s, i} <> ui, ui)}, k) == V.expected(V.order(K.Order{K.Item{s, i} <> di, ui}, k), s, k, K.Stack{d, Bool.pick(List<&2, K.Entry>, restore, K.Entry{i, eo, tag, ek, cs} <> u, u)}, K.Order{di, Bool.pick(List<&2, K.Item>, restore, K.Item{s, i} <> ui, ui)}) : V.Views}:
  +next = {K.Order{di, Bool.pick(List<&2, K.Item>, restore, K.Item{s, i} <> ui, ui)} : K.Order}
  V.finish(K.Order{K.Item{s, i} <> di, ui}, next, s, k, K.Stack{d, Bool.pick(List<&2, K.Entry>, restore, K.Entry{i, eo, tag, ek, cs} <> u, u)}, undo_target(restore, s, i, di, ui, eo, tag, ek, cs, d, u, hs), no => V.settled_preserved(K.Order{K.Item{s, i} <> di, ui}, next, k, undo_other(restore, s, i, di, ui, k, no)))

def redo_other(restore: Bool, +room: Nat, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +k: Nat, +ne: {Nat.is_eq(s, k) == False{} : Bool}) -> {V.order(K.Order{Bool.pick(List<&2, K.Item>, restore, K.bounded(1n+room, s, K.Item{s, i} <> di), di), ui}, k) == V.order(K.Order{di, K.Item{s, i} <> ui}, k) : V.Views}:
  match restore:
    case True{}: V.eq_views(V.order(K.Order{K.bounded(1n+room, s, K.Item{s, i} <> di), ui}, k), V.order(K.Order{di, K.Item{s, i} <> ui}, k), Equal.trans(List<&2, Nat>, Laws.items_of(K.bounded(1n+room, s, K.Item{s, i} <> di), k), Laws.items_of(K.Item{s, i} <> di, k), Laws.items_of(di, k), B.bounded_other(K.Item{s, i} <> di, s, 1n+room, k, ne), P.other(di, s, i, k, ne)), Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> ui, k), Laws.items_of(ui, k), P.other(ui, s, i, k, ne)))
    case False{}: V.eq_views(V.order(K.Order{di, ui}, k), V.order(K.Order{di, K.Item{s, i} <> ui}, k), {==}, Equal.sym(List<&2, Nat>, Laws.items_of(K.Item{s, i} <> ui, k), Laws.items_of(ui, k), P.other(ui, s, i, k, ne)))

def redo_target(restore: Bool, +room: Nat, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +eo: K.Origin, +tag: Nat, +ek: K.EntryKind, +cs: List<&2, K.Change>, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +hs: {V.order(K.Order{di, K.Item{s, i} <> ui}, s) == V.stack(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}) : V.Views}) -> {V.order(K.Order{Bool.pick(List<&2, K.Item>, restore, K.bounded(1n+room, s, K.Item{s, i} <> di), di), ui}, s) == V.stack(K.Stack{Bool.pick(List<&2, K.Entry>, restore, List.take(&2, K.Entry, K.Entry{i, eo, tag, ek, cs} <> d, 1n+room), d), u}) : V.Views}:
  match restore:
    case True{}:
      +old = {K.Order{di, K.Item{s, i} <> ui} : K.Order}
      +st2 = K.push(1n+room, K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}, K.Entry{i, eo, tag, ek, cs})
      +next = K.record_push(Some{i}, 1n+room, old, s)
      +target = Equal.trans(V.Views, V.order(next, s), V.expected(V.order(old, s), s, s, st2, next), V.stack(st2), Local.pushed_local(old, 1n+room, s, s, i, eo, tag, ek, cs, d, K.Entry{i, eo, tag, ek, cs} <> u, hs), V.expected_self(V.order(old, s), s, st2, next))
      V.eq_views(V.order(K.Order{K.bounded(1n+room, s, K.Item{s, i} <> di), ui}, s), V.stack(K.Stack{List.take(&2, K.Entry, K.Entry{i, eo, tag, ek, cs} <> d, 1n+room), u}), V.done_eq(V.order(next, s), V.stack(st2), target), projected_tail(s, i, ui, Laws.entry_indexes(u), V.undone_eq(V.order(old, s), V.stack(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}), hs)))
    case False{}:
      V.eq_views(V.order(K.Order{di, ui}, s), V.stack(K.Stack{d, u}), V.done_eq(V.order(K.Order{di, K.Item{s, i} <> ui}, s), V.stack(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}), hs), projected_tail(s, i, ui, Laws.entry_indexes(u), V.undone_eq(V.order(K.Order{di, K.Item{s, i} <> ui}, s), V.stack(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}), hs)))

def redo_local(+restore: Bool, +room: Nat, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +eo: K.Origin, +tag: Nat, +ek: K.EntryKind, +cs: List<&2, K.Change>, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +k: Nat, +hs: {V.order(K.Order{di, K.Item{s, i} <> ui}, s) == V.stack(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}) : V.Views}) -> {V.order(K.Order{Bool.pick(List<&2, K.Item>, restore, K.bounded(1n+room, s, K.Item{s, i} <> di), di), ui}, k) == V.expected(V.order(K.Order{di, K.Item{s, i} <> ui}, k), s, k, K.Stack{Bool.pick(List<&2, K.Entry>, restore, List.take(&2, K.Entry, K.Entry{i, eo, tag, ek, cs} <> d, 1n+room), d), u}, K.Order{Bool.pick(List<&2, K.Item>, restore, K.bounded(1n+room, s, K.Item{s, i} <> di), di), ui}) : V.Views}:
  +next = {K.Order{Bool.pick(List<&2, K.Item>, restore, K.bounded(1n+room, s, K.Item{s, i} <> di), di), ui} : K.Order}
  V.finish(K.Order{di, K.Item{s, i} <> ui}, next, s, k, K.Stack{Bool.pick(List<&2, K.Entry>, restore, List.take(&2, K.Entry, K.Entry{i, eo, tag, ek, cs} <> d, 1n+room), d), u}, redo_target(restore, room, s, i, di, ui, eo, tag, ek, cs, d, u, hs), no => V.settled_preserved(K.Order{di, K.Item{s, i} <> ui}, next, k, redo_other(restore, room, s, i, di, ui, k, no)))

def undo_bad_shape(bad: List<&2, Nat>, +e: K.Entry, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +patch: List<&2, K.Slot>) -> {Laws.stack_of(K.undo_local(bad, e, d, u, patch)) == K.Stack{d, Bool.pick(List<&2, K.Entry>, Laws.is_restore(Laws.outcome_of(K.undo_local(bad, e, d, u, patch))), e <> u, u)} : K.Stack}:
  match bad:
    case Nil{}: {==}
    case Con{x, xs}: {==}

def undo_shape(ek: K.EntryKind, +s: Nat, +i: Nat, +eo: K.Origin, +tag: Nat, +cs: List<&2, K.Change>, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +cur: List<&2, K.Slot>) -> {Laws.stack_of(K.undo(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}, cur)) == K.Stack{d, Bool.pick(List<&2, K.Entry>, Laws.is_restore(Laws.outcome_of(K.undo(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}, cur))), K.Entry{i, eo, tag, ek, cs} <> u, u)} : K.Stack}:
  match ek:
    case K.BarrierStep{}: {==}
    case K.LocalStep{}: undo_bad_shape(K.mismatches(cs, cur, True{}), K.Entry{i, eo, tag, K.LocalStep{}, cs}, d, u, K.patch_of(cs, True{}))

def redo_bad_shape(bad: List<&2, Nat>, +cap: Nat, +e: K.Entry, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +patch: List<&2, K.Slot>) -> {Laws.stack_of(K.redo_local(bad, cap, e, d, u, patch)) == K.Stack{Bool.pick(List<&2, K.Entry>, Laws.is_restore(Laws.outcome_of(K.redo_local(bad, cap, e, d, u, patch))), List.take(&2, K.Entry, e <> d, cap), d), u} : K.Stack}:
  match bad:
    case Nil{}: {==}
    case Con{x, xs}: {==}

def redo_shape(ek: K.EntryKind, +cap: Nat, +i: Nat, +eo: K.Origin, +tag: Nat, +cs: List<&2, K.Change>, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +cur: List<&2, K.Slot>) -> {Laws.stack_of(K.redo(cap, K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}, cur)) == K.Stack{Bool.pick(List<&2, K.Entry>, Laws.is_restore(Laws.outcome_of(K.redo(cap, K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}, cur))), List.take(&2, K.Entry, K.Entry{i, eo, tag, ek, cs} <> d, cap), d), u} : K.Stack}:
  match ek:
    case K.BarrierStep{}: {==}
    case K.LocalStep{}: redo_bad_shape(K.mismatches(cs, cur, False{}), cap, K.Entry{i, eo, tag, K.LocalStep{}, cs}, d, u, K.patch_of(cs, False{}))

def undo_actual(+s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +eo: K.Origin, +tag: Nat, +ek: K.EntryKind, +cs: List<&2, K.Change>, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +cur: List<&2, K.Slot>, +k: Nat, +hs: {V.order(K.Order{K.Item{s, i} <> di, ui}, s) == V.stack(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}) : V.Views}, +ha: {K.mem(Laws.items_of(di, s), i) == False{} : Bool}) -> {V.order(K.after_undo(K.Order{K.Item{s, i} <> di, ui}, s, K.summarize(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}), K.summarize(Laws.stack_of(K.undo(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}, cur)))), k) == V.expected(V.order(K.Order{K.Item{s, i} <> di, ui}, k), s, k, Laws.stack_of(K.undo(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}, cur)), K.after_undo(K.Order{K.Item{s, i} <> di, ui}, s, K.summarize(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}), K.summarize(Laws.stack_of(K.undo(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}, cur))))) : V.Views}:
  +p = K.undo(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}, cur)
  +r = Laws.is_restore(Laws.outcome_of(p))
  +st2 = {K.Stack{d, Bool.pick(List<&2, K.Entry>, r, K.Entry{i, eo, tag, ek, cs} <> u, u)} : K.Stack}
  +old = {K.Order{K.Item{s, i} <> di, ui} : K.Order}
  %Equal.sym(K.Stack, Laws.stack_of(p), st2, undo_shape(ek, s, i, eo, tag, cs, d, u, cur)) : {V.order(K.after_undo(old, s, K.summarize(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}), K.summarize(_)), k) == V.expected(V.order(old, k), s, k, _, K.after_undo(old, s, K.summarize(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}), K.summarize(_))) : V.Views}
  %Equal.sym(K.Order, K.after_undo(old, s, K.summarize(K.Stack{K.Entry{i, eo, tag, ek, cs} <> d, u}), K.summarize(st2)), K.Order{di, Bool.pick(List<&2, K.Item>, r, K.Item{s, i} <> ui, ui)}, undo_order(r, s, i, di, ui, eo, tag, ek, cs, d, u, ha)) : {V.order(_, k) == V.expected(V.order(old, k), s, k, st2, _) : V.Views}
  undo_local(r, s, i, di, ui, eo, tag, ek, cs, d, u, k, hs)

def redo_actual(+room: Nat, +s: Nat, +i: Nat, +di: List<&2, K.Item>, +ui: List<&2, K.Item>, +eo: K.Origin, +tag: Nat, +ek: K.EntryKind, +cs: List<&2, K.Change>, +d: List<&2, K.Entry>, +u: List<&2, K.Entry>, +cur: List<&2, K.Slot>, +k: Nat, +hs: {V.order(K.Order{di, K.Item{s, i} <> ui}, s) == V.stack(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}) : V.Views}, +ha: {K.mem(Laws.items_of(ui, s), i) == False{} : Bool}, +hd: {K.mem(Laws.entry_indexes(d), i) == False{} : Bool}) -> {V.order(K.after_redo(1n+room, K.Order{di, K.Item{s, i} <> ui}, s, K.summarize(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}), K.summarize(Laws.stack_of(K.redo(1n+room, K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}, cur)))), k) == V.expected(V.order(K.Order{di, K.Item{s, i} <> ui}, k), s, k, Laws.stack_of(K.redo(1n+room, K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}, cur)), K.after_redo(1n+room, K.Order{di, K.Item{s, i} <> ui}, s, K.summarize(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}), K.summarize(Laws.stack_of(K.redo(1n+room, K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}, cur))))) : V.Views}:
  +p = K.redo(1n+room, K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}, cur)
  +r = Laws.is_restore(Laws.outcome_of(p))
  +st2 = {K.Stack{Bool.pick(List<&2, K.Entry>, r, List.take(&2, K.Entry, K.Entry{i, eo, tag, ek, cs} <> d, 1n+room), d), u} : K.Stack}
  +old = {K.Order{di, K.Item{s, i} <> ui} : K.Order}
  %Equal.sym(K.Stack, Laws.stack_of(p), st2, redo_shape(ek, 1n+room, i, eo, tag, cs, d, u, cur)) : {V.order(K.after_redo(1n+room, old, s, K.summarize(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}), K.summarize(_)), k) == V.expected(V.order(old, k), s, k, _, K.after_redo(1n+room, old, s, K.summarize(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}), K.summarize(_))) : V.Views}
  %Equal.sym(K.Order, K.after_redo(1n+room, old, s, K.summarize(K.Stack{d, K.Entry{i, eo, tag, ek, cs} <> u}), K.summarize(st2)), K.Order{Bool.pick(List<&2, K.Item>, r, K.bounded(1n+room, s, K.Item{s, i} <> di), di), ui}, redo_order(r, room, s, i, di, ui, eo, tag, ek, cs, d, u, ha, hd)) : {V.order(_, k) == V.expected(V.order(old, k), s, k, st2, _) : V.Views}
  redo_local(r, room, s, i, di, ui, eo, tag, ek, cs, d, u, k, hs)
