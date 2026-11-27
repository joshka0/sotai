import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./lists2.bend as M
import ./sets.bend as T
import ./card.bend as C
import ./sched4.bend as F
import ./sched5.bend as Q
import ./run1.bend as R
import ./run2.bend as R2
import ./run3.bend as R3
import ./revs.bend as V
import ./runat1.bend as A
import ./runat2.bend as B

def ids_pre(-W: Data, +pre: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>) -> {K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))) == F.place(pre, Nil{}) : List<&2, Nat>}:
  R.run_ids(W, pre, evals, K.Row{Nil{}, Nil{}})

def ids_fin(-W: Data, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +o: K.Outcome<W>, +hs: {Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))) == K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)) : List<&2, K.Cell<W>>}) -> {K.cell_ids(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))) == F.place(post, id <> F.place(pre, Nil{})) : List<&2, Nat>}:
  Equal.trans(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), F.place(post, K.cell_ids(W, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))))), F.place(post, id <> F.place(pre, Nil{})),
    R.run_ids(W, post, evals, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))),
    Equal.cong(List<&2, Nat>, List<&2, Nat>, w => F.place(post, w), K.cell_ids(W, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals)))), id <> F.place(pre, Nil{}),
      Equal.trans(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals)))), id <> K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))), id <> F.place(pre, Nil{}),
        Equal.cong(List<&2, K.Cell<W>>, List<&2, Nat>, w => K.cell_ids(W, w), Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))), K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)), hs),
        Equal.cong(List<&2, Nat>, List<&2, Nat>, w => id <> w, K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))), F.place(pre, Nil{}), ids_pre(W, pre, evals)))))

def result_at(-W: Data, +g: List<&2, K.Column>, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +o: K.Outcome<W>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +hs: {Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))) == K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)) : List<&2, K.Cell<W>>}) -> {Laws.result(W, g, evals, id) == Some{o} : Maybe<&2, K.Outcome<W>>}:
  Equal.trans(Maybe<&2, K.Outcome<W>>, Laws.result(W, g, evals, id), K.lookup(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals)), id), Some{o},
    Equal.trans(Maybe<&2, K.Outcome<W>>, Laws.result(W, g, evals, id), K.lookup(W, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), id), K.lookup(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals)), id),
      Equal.cong(List<&2, K.Cell<W>>, Maybe<&2, K.Outcome<W>>, w => K.lookup(W, w, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), List.reverse(&2, K.Cell<W>, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), B.row_cells_eq(W, g, pre, id, deps, f0, post, evals, eq)),
      R3.lookup_rev_in(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals)), Nil{}, id,
        L.subst(List<&2, Nat>, F.place(post, id <> F.place(pre, Nil{})), K.cell_ids(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), w => {K.unique(w) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), F.place(post, id <> F.place(pre, Nil{})), ids_fin(W, pre, id, deps, f0, post, evals, o, hs)), uq),
        L.subst(List<&2, Nat>, F.place(post, id <> F.place(pre, Nil{})), K.cell_ids(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), w => {K.has(w, id) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), F.place(post, id <> F.place(pre, Nil{})), ids_fin(W, pre, id, deps, f0, post, evals, o, hs)), A.place_mono(post, id <> F.place(pre, Nil{}), id, S.has_here(id, F.place(pre, Nil{}), id, N.is_eq_refl(id)))))),
    Equal.trans(Maybe<&2, K.Outcome<W>>, K.lookup(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals)), id), K.lookup(W, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))), id), Some{o},
      R2.run_lstable(W, post, evals, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals)), id, Q.place_disj(post, id <> F.place(pre, Nil{}), id, uq, S.has_here(id, F.place(pre, Nil{}), id, N.is_eq_refl(id)))),
      Equal.trans(Maybe<&2, K.Outcome<W>>, K.lookup(W, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))), id), K.lookup(W, K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)), id), Some{o},
        Equal.cong(List<&2, K.Cell<W>>, Maybe<&2, K.Outcome<W>>, w => K.lookup(W, w, id), Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))), K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)), hs),
        L.pick_t(Maybe<&2, K.Outcome<W>>, Some{o}, K.lookup(W, Laws.cells(W, B.spre(W, pre, evals)), id), Nat.is_eq(id, id), N.is_eq_refl(id)))))
