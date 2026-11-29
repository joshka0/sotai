import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./lists2.bend as M
import ./sets.bend as T
import ./card.bend as C
import ./reachtab.bend as RT
import ./sched4.bend as F
import ./sched5.bend as Q
import ./sched7.bend as Z
import ./run1.bend as R
import ./run2.bend as R2
import ./run3.bend as R3
import ./runat1.bend as A
import ./revs.bend as V

def cs_unique(-W: Data, +id: Nat, +cells: List<&2, K.Cell<W>>, +calls: List<&2, K.Call<W>>, +row: K.Row<W>, +cs: R2.CallShape(W, id, cells, calls, row), +sub: {K.subset(Laws.call_ids(W, calls), K.cell_ids(W, cells)) == True{} : Bool}, +nm: {K.has(K.cell_ids(W, cells), id) == False{} : Bool}, +uc: {K.unique(Laws.call_ids(W, calls)) == True{} : Bool}) -> {K.unique(Laws.call_ids(W, Laws.calls(W, row))) == True{} : Bool}:
  match cs:
    case Inl{e}:
      L.subst(List<&2, K.Call<W>>, calls, Laws.calls(W, row), w => {K.unique(Laws.call_ids(W, w)) == True{} : Bool}, Equal.sym(List<&2, K.Call<W>>, Laws.calls(W, row), calls, e), uc)
    case Inr{e}:
      L.subst(List<&2, K.Call<W>>, K.Call{id, List.reverse(&2, K.Cell<W>, cells)} <> calls, Laws.calls(W, row), w => {K.unique(Laws.call_ids(W, w)) == True{} : Bool}, Equal.sym(List<&2, K.Call<W>>, Laws.calls(W, row), K.Call{id, List.reverse(&2, K.Cell<W>, cells)} <> calls, e),
        C.unique_cons(id, Laws.call_ids(W, calls), RT.bdec({K.has(Laws.call_ids(W, calls), id) == False{} : Bool}, K.has(Laws.call_ids(W, calls), id), +t => L.clash({K.has(Laws.call_ids(W, calls), id) == False{} : Bool}, K.has(K.cell_ids(W, cells), id), S.subset_has(Laws.call_ids(W, calls), K.cell_ids(W, cells), id, sub, t), nm), +n => n), uc))

def run_cu(-W: Data, +plan: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +st: K.Row<W>, +u: {K.unique(F.place(plan, K.cell_ids(W, Laws.cells(W, st)))) == True{} : Bool}, +sub: {K.subset(Laws.call_ids(W, Laws.calls(W, st)), K.cell_ids(W, Laws.cells(W, st))) == True{} : Bool}, +uc: {K.unique(Laws.call_ids(W, Laws.calls(W, st))) == True{} : Bool}) -> {K.unique(Laws.call_ids(W, Laws.calls(W, R.run_st(W, plan, evals, st)))) == True{} : Bool}:
  match plan:
    case Nil{}:
      uc
    case K.PlanColumn{+id, +deps, +fixed} <> +rest:
      match st:
        case K.Row{+cells, +calls}:
          run_cu(W, rest, evals, K.step(W, id, fixed, deps, evals, cells, calls),
            L.subst(List<&2, Nat>, id <> K.cell_ids(W, cells), K.cell_ids(W, Laws.cells(W, K.step(W, id, fixed, deps, evals, cells, calls))), w => {K.unique(F.place(rest, w)) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, K.step(W, id, fixed, deps, evals, cells, calls))), id <> K.cell_ids(W, cells), R.out_cells(W, id, cells, K.step(W, id, fixed, deps, evals, cells, calls), R.step_shape(W, id, fixed, deps, evals, cells, calls))), u),
            A.os_sub(W, id, cells, calls, K.step(W, id, fixed, deps, evals, cells, calls), R.step_shape(W, id, fixed, deps, evals, cells, calls), R2.step_cshape(W, id, fixed, deps, evals, cells, calls), sub),
            cs_unique(W, id, cells, calls, K.step(W, id, fixed, deps, evals, cells, calls), R2.step_cshape(W, id, fixed, deps, evals, cells, calls), sub, C.unique_head(id, K.cell_ids(W, cells), Q.place_unique_tail(rest, id <> K.cell_ids(W, cells), u)), uc))

def call_ids_rev(-W: Data, +cl: List<&2, K.Call<W>>) -> {Laws.call_ids(W, List.reverse(&2, K.Call<W>, cl)) == List.reverse(&2, Nat, Laws.call_ids(W, cl)) : List<&2, Nat>}:
  A.cl_ids_rev_go(W, cl, Nil{})

def calls_unique(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +u: {K.unique(F.place(K.planColumns(g), Nil{})) == True{} : Bool}) -> {K.unique(Laws.call_ids(W, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)))) == True{} : Bool}:
  L.subst(List<&2, Nat>, List.reverse(&2, Nat, Laws.call_ids(W, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})))), Laws.call_ids(W, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals))), w => {K.unique(w) == True{} : Bool},
    Equal.sym(List<&2, Nat>, Laws.call_ids(W, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals))), List.reverse(&2, Nat, Laws.call_ids(W, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})))),
      Equal.trans(List<&2, Nat>, Laws.call_ids(W, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals))), Laws.call_ids(W, List.reverse(&2, K.Call<W>, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})))), List.reverse(&2, Nat, Laws.call_ids(W, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})))),
        Equal.cong(List<&2, K.Call<W>>, List<&2, Nat>, w => Laws.call_ids(W, w), Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)), List.reverse(&2, K.Call<W>, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))),
          Equal.trans(List<&2, K.Call<W>>, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)), Laws.calls(W, R.rev_row(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))), List.reverse(&2, K.Call<W>, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))),
            Equal.cong(K.Row<W>, List<&2, K.Call<W>>, w => Laws.calls(W, w), K.cellOutcomes(W, K.planColumns(g), evals), R.rev_row(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})), R.run_eq(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})),
            R3.rev_calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})))),
        call_ids_rev(W, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))))),
    V.unique_rev(Laws.call_ids(W, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))), run_cu(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}, u, {==}, {==})))

def sf_a(+g: List<&2, K.Column>, +pf: List<&2, K.PlanColumn>, +pl: List<&2, Nat>, +a: F.SF(g, pf, pl)) -> {K.unique(F.place(pf, pl)) == True{} : Bool}:
  match a:
    case Tuple{x, Tuple{y, Tuple{z, o}}}:
      x

def plan_unique(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}) -> {K.unique(F.place(K.planColumns(g), Nil{})) == True{} : Bool}:
  L.subst(List<&2, K.PlanColumn>, Z.plan_of(g), K.planColumns(g), w => {K.unique(F.place(w, Nil{})) == True{} : Bool}, Equal.sym(List<&2, K.PlanColumn>, K.planColumns(g), Z.plan_of(g), Z.plan_eq(g)), sf_a(g, Z.plan_of(g), Nil{}, Z.plan_sf(g, v)))

def Laws.evaluation_call_ids_are_unique(V, graph, valid, evals, outcomes_valid):
  calls_unique(V, graph, evals, plan_unique(graph, valid))
