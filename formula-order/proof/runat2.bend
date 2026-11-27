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

def spre(-W: Data, +pre: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>) -> K.Row<W>:
  R.run_st(W, pre, evals, K.Row{Nil{}, Nil{}})

def sfin(-W: Data, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>) -> K.Row<W>:
  R.run_st(W, post, evals, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, spre(W, pre, evals)))

# The whole run, split at the column.
def whole_eq(-W: Data, +g: List<&2, K.Column>, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post) : List<&2, K.PlanColumn>}) -> {K.cellOutcomes(W, K.planColumns(g), evals) == R.rev_row(W, sfin(W, pre, id, deps, f0, post, evals)) : K.Row<W>}:
  Equal.trans(K.Row<W>, K.cellOutcomes(W, K.planColumns(g), evals), R.rev_row(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})), R.rev_row(W, sfin(W, pre, id, deps, f0, post, evals)),
    R.run_eq(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}),
    Equal.cong(K.Row<W>, K.Row<W>, w => R.rev_row(W, w), R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}), sfin(W, pre, id, deps, f0, post, evals),
      Equal.trans(K.Row<W>, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}), R.run_st(W, List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post), evals, K.Row{Nil{}, Nil{}}), sfin(W, pre, id, deps, f0, post, evals),
        Equal.cong(List<&2, K.PlanColumn>, K.Row<W>, w => R.run_st(W, w, evals, K.Row{Nil{}, Nil{}}), K.planColumns(g), List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post), eq),
        R3.split_fin(W, pre, K.PlanColumn{id, deps, f0}, post, evals, K.Row{Nil{}, Nil{}}))))

def row_cells_eq(-W: Data, +g: List<&2, K.Column>, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post) : List<&2, K.PlanColumn>}) -> {Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)) == List.reverse(&2, K.Cell<W>, Laws.cells(W, sfin(W, pre, id, deps, f0, post, evals))) : List<&2, K.Cell<W>>}:
  Equal.trans(List<&2, K.Cell<W>>, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), Laws.cells(W, R.rev_row(W, sfin(W, pre, id, deps, f0, post, evals))), List.reverse(&2, K.Cell<W>, Laws.cells(W, sfin(W, pre, id, deps, f0, post, evals))),
    Equal.cong(K.Row<W>, List<&2, K.Cell<W>>, w => Laws.cells(W, w), K.cellOutcomes(W, K.planColumns(g), evals), R.rev_row(W, sfin(W, pre, id, deps, f0, post, evals)), whole_eq(W, g, pre, id, deps, f0, post, evals, eq)),
    R3.rev_cells(W, sfin(W, pre, id, deps, f0, post, evals)))

def row_calls_eq(-W: Data, +g: List<&2, K.Column>, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post) : List<&2, K.PlanColumn>}) -> {Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)) == List.reverse(&2, K.Call<W>, Laws.calls(W, sfin(W, pre, id, deps, f0, post, evals))) : List<&2, K.Call<W>>}:
  Equal.trans(List<&2, K.Call<W>>, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)), Laws.calls(W, R.rev_row(W, sfin(W, pre, id, deps, f0, post, evals))), List.reverse(&2, K.Call<W>, Laws.calls(W, sfin(W, pre, id, deps, f0, post, evals))),
    Equal.cong(K.Row<W>, List<&2, K.Call<W>>, w => Laws.calls(W, w), K.cellOutcomes(W, K.planColumns(g), evals), R.rev_row(W, sfin(W, pre, id, deps, f0, post, evals)), whole_eq(W, g, pre, id, deps, f0, post, evals, eq)),
    R3.rev_calls(W, sfin(W, pre, id, deps, f0, post, evals)))
