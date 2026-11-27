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
import ./sched7.bend as Z
import ./run1.bend as R
import ./run3.bend as R3
import ./revs.bend as V

def place_rev(+pl: List<&2, K.PlanColumn>, +st: List<&2, Nat>) -> {F.place(pl, st) == List.append(&2, Nat, List.reverse(&2, Nat, Laws.plan_ids(pl)), st) : List<&2, Nat>}:
  match pl:
    case Nil{}:
      {==}
    case K.PlanColumn{+id, +deps, +fixed} <> +rest:
      Equal.trans(List<&2, Nat>, F.place(rest, id <> st), List.append(&2, Nat, List.reverse(&2, Nat, Laws.plan_ids(rest)), id <> st), List.append(&2, Nat, List.reverse(&2, Nat, id <> Laws.plan_ids(rest)), st),
        place_rev(rest, id <> st),
        Equal.trans(List<&2, Nat>, List.append(&2, Nat, List.reverse(&2, Nat, Laws.plan_ids(rest)), id <> st), List.append(&2, Nat, List.append(&2, Nat, List.reverse(&2, Nat, Laws.plan_ids(rest)), [id]), st), List.append(&2, Nat, List.reverse(&2, Nat, id <> Laws.plan_ids(rest)), st),
          Equal.sym(List<&2, Nat>, List.append(&2, Nat, List.append(&2, Nat, List.reverse(&2, Nat, Laws.plan_ids(rest)), [id]), st), List.append(&2, Nat, List.reverse(&2, Nat, Laws.plan_ids(rest)), id <> st), M.append_snoc(Nat, List.reverse(&2, Nat, Laws.plan_ids(rest)), id, st)),
          Equal.cong(List<&2, Nat>, List<&2, Nat>, w => List.append(&2, Nat, w, st), List.append(&2, Nat, List.reverse(&2, Nat, Laws.plan_ids(rest)), [id]), List.reverse(&2, Nat, id <> Laws.plan_ids(rest)), Equal.sym(List<&2, Nat>, List.reverse(&2, Nat, id <> Laws.plan_ids(rest)), List.append(&2, Nat, List.reverse(&2, Nat, Laws.plan_ids(rest)), [id]), M.rev_go(Nat, Laws.plan_ids(rest), [id])))))

def place_nil(+pl: List<&2, K.PlanColumn>) -> {F.place(pl, Nil{}) == List.reverse(&2, Nat, Laws.plan_ids(pl)) : List<&2, Nat>}:
  Equal.trans(List<&2, Nat>, F.place(pl, Nil{}), List.append(&2, Nat, List.reverse(&2, Nat, Laws.plan_ids(pl)), Nil{}), List.reverse(&2, Nat, Laws.plan_ids(pl)), place_rev(pl, Nil{}), M.append_nil(Nat, List.reverse(&2, Nat, Laws.plan_ids(pl))))

def cids_rev_go(-W: Data, +xs: List<&2, K.Cell<W>>, +acc: List<&2, K.Cell<W>>) -> {K.cell_ids(W, List.reverse.go(&2, K.Cell<W>, xs, acc)) == List.reverse.go(&2, Nat, K.cell_ids(W, xs), K.cell_ids(W, acc)) : List<&2, Nat>}:
  match xs:
    case Nil{}:
      {==}
    case K.Cell{+k, +o} <> +t:
      cids_rev_go(W, t, K.Cell{k, o} <> acc)

def cids_rev(-W: Data, +xs: List<&2, K.Cell<W>>) -> {K.cell_ids(W, List.reverse(&2, K.Cell<W>, xs)) == List.reverse(&2, Nat, K.cell_ids(W, xs)) : List<&2, Nat>}:
  cids_rev_go(W, xs, Nil{})

# The ids of the computed map are the plan ids, in plan order.
def row_ids(-W: Data, +plan: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>) -> {K.cell_ids(W, Laws.cells(W, K.run(W, plan, evals, K.Row{Nil{}, Nil{}}))) == Laws.plan_ids(plan) : List<&2, Nat>}:
  Equal.trans(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, K.run(W, plan, evals, K.Row{Nil{}, Nil{}}))), List.reverse(&2, Nat, F.place(plan, Nil{})), Laws.plan_ids(plan),
    Equal.trans(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, K.run(W, plan, evals, K.Row{Nil{}, Nil{}}))), K.cell_ids(W, Laws.cells(W, R.rev_row(W, R.run_st(W, plan, evals, K.Row{Nil{}, Nil{}})))), List.reverse(&2, Nat, F.place(plan, Nil{})),
      Equal.cong(K.Row<W>, List<&2, Nat>, w => K.cell_ids(W, Laws.cells(W, w)), K.run(W, plan, evals, K.Row{Nil{}, Nil{}}), R.rev_row(W, R.run_st(W, plan, evals, K.Row{Nil{}, Nil{}})), R.run_eq(W, plan, evals, K.Row{Nil{}, Nil{}})),
      Equal.trans(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, R.rev_row(W, R.run_st(W, plan, evals, K.Row{Nil{}, Nil{}})))), K.cell_ids(W, List.reverse(&2, K.Cell<W>, Laws.cells(W, R.run_st(W, plan, evals, K.Row{Nil{}, Nil{}})))), List.reverse(&2, Nat, F.place(plan, Nil{})),
        Equal.cong(List<&2, K.Cell<W>>, List<&2, Nat>, w => K.cell_ids(W, w), Laws.cells(W, R.rev_row(W, R.run_st(W, plan, evals, K.Row{Nil{}, Nil{}}))), List.reverse(&2, K.Cell<W>, Laws.cells(W, R.run_st(W, plan, evals, K.Row{Nil{}, Nil{}}))), R3.rev_cells(W, R.run_st(W, plan, evals, K.Row{Nil{}, Nil{}}))),
        Equal.trans(List<&2, Nat>, K.cell_ids(W, List.reverse(&2, K.Cell<W>, Laws.cells(W, R.run_st(W, plan, evals, K.Row{Nil{}, Nil{}})))), List.reverse(&2, Nat, K.cell_ids(W, Laws.cells(W, R.run_st(W, plan, evals, K.Row{Nil{}, Nil{}})))), List.reverse(&2, Nat, F.place(plan, Nil{})),
          cids_rev(W, Laws.cells(W, R.run_st(W, plan, evals, K.Row{Nil{}, Nil{}}))),
          Equal.cong(List<&2, Nat>, List<&2, Nat>, w => List.reverse(&2, Nat, w), K.cell_ids(W, Laws.cells(W, R.run_st(W, plan, evals, K.Row{Nil{}, Nil{}}))), F.place(plan, Nil{}), R.run_ids(W, plan, evals, K.Row{Nil{}, Nil{}}))))),
    Equal.trans(List<&2, Nat>, List.reverse(&2, Nat, F.place(plan, Nil{})), List.reverse(&2, Nat, List.reverse(&2, Nat, Laws.plan_ids(plan))), Laws.plan_ids(plan),
      Equal.cong(List<&2, Nat>, List<&2, Nat>, w => List.reverse(&2, Nat, w), F.place(plan, Nil{}), List.reverse(&2, Nat, Laws.plan_ids(plan)), place_nil(plan)),
      V.rev_rev(Nat, Laws.plan_ids(plan))))
