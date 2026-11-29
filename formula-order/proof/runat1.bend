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

def place_mono(+pl: List<&2, K.PlanColumn>, +st: List<&2, Nat>, +x: Nat, +h: {K.has(st, x) == True{} : Bool}) -> {K.has(F.place(pl, st), x) == True{} : Bool}:
  match pl:
    case Nil{}:
      h
    case K.PlanColumn{+id, deps, fixed} <> +rest:
      place_mono(rest, id <> st, x, S.has_there(id, st, x, h))

def cl_ids_rev_go(-W: Data, +xs: List<&2, K.Call<W>>, +acc: List<&2, K.Call<W>>) -> {Laws.call_ids(W, List.reverse.go(&2, K.Call<W>, xs, acc)) == List.reverse.go(&2, Nat, Laws.call_ids(W, xs), Laws.call_ids(W, acc)) : List<&2, Nat>}:
  match xs:
    case Nil{}:
      {==}
    case K.Call{+k, +c} <> +t:
      cl_ids_rev_go(W, t, K.Call{k, c} <> acc)

def call_rev(-W: Data, +cl: List<&2, K.Call<W>>, +x: Nat) -> {K.has(Laws.call_ids(W, List.reverse(&2, K.Call<W>, cl)), x) == K.has(Laws.call_ids(W, cl), x) : Bool}:
  Equal.trans(Bool, K.has(Laws.call_ids(W, List.reverse(&2, K.Call<W>, cl)), x), K.has(List.reverse(&2, Nat, Laws.call_ids(W, cl)), x), K.has(Laws.call_ids(W, cl), x),
    Equal.cong(List<&2, Nat>, Bool, w => K.has(w, x), Laws.call_ids(W, List.reverse(&2, K.Call<W>, cl)), List.reverse(&2, Nat, Laws.call_ids(W, cl)), cl_ids_rev_go(W, cl, Nil{})),
    V.has_rev(Laws.call_ids(W, cl), x))

def os_sub_calls(-W: Data, +id: Nat, +cells: List<&2, K.Cell<W>>, +calls: List<&2, K.Call<W>>, +row: K.Row<W>, +c: R2.CallShape(W, id, cells, calls, row), +h: {K.subset(Laws.call_ids(W, calls), K.cell_ids(W, cells)) == True{} : Bool}) -> {K.subset(Laws.call_ids(W, Laws.calls(W, row)), id <> K.cell_ids(W, cells)) == True{} : Bool}:
  match c:
    case Inl{e}:
      L.subst(List<&2, K.Call<W>>, calls, Laws.calls(W, row), w => {K.subset(Laws.call_ids(W, w), id <> K.cell_ids(W, cells)) == True{} : Bool}, Equal.sym(List<&2, K.Call<W>>, Laws.calls(W, row), calls, e), T.subset_cons_r(Laws.call_ids(W, calls), K.cell_ids(W, cells), id, h))
    case Inr{e}:
      L.subst(List<&2, K.Call<W>>, K.Call{id, List.reverse(&2, K.Cell<W>, cells)} <> calls, Laws.calls(W, row), w => {K.subset(Laws.call_ids(W, w), id <> K.cell_ids(W, cells)) == True{} : Bool}, Equal.sym(List<&2, K.Call<W>>, Laws.calls(W, row), K.Call{id, List.reverse(&2, K.Cell<W>, cells)} <> calls, e), T.sub_cons(id, Laws.call_ids(W, calls), id <> K.cell_ids(W, cells), S.has_here(id, K.cell_ids(W, cells), id, N.is_eq_refl(id)), T.subset_cons_r(Laws.call_ids(W, calls), K.cell_ids(W, cells), id, h)))

def os_sub(-W: Data, +id: Nat, +cells: List<&2, K.Cell<W>>, +calls: List<&2, K.Call<W>>, +row: K.Row<W>, +s: R.OutShape(W, id, cells, row), +c: R2.CallShape(W, id, cells, calls, row), +h: {K.subset(Laws.call_ids(W, calls), K.cell_ids(W, cells)) == True{} : Bool}) -> {K.subset(Laws.call_ids(W, Laws.calls(W, row)), K.cell_ids(W, Laws.cells(W, row))) == True{} : Bool}:
  L.subst(List<&2, Nat>, id <> K.cell_ids(W, cells), K.cell_ids(W, Laws.cells(W, row)), w => {K.subset(Laws.call_ids(W, Laws.calls(W, row)), w) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, row)), id <> K.cell_ids(W, cells), R.out_cells(W, id, cells, row, s)),
    os_sub_calls(W, id, cells, calls, row, c, h))

def calls_sub(-W: Data, +plan: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +st: K.Row<W>, +h: {K.subset(Laws.call_ids(W, Laws.calls(W, st)), K.cell_ids(W, Laws.cells(W, st))) == True{} : Bool}) -> {K.subset(Laws.call_ids(W, Laws.calls(W, R.run_st(W, plan, evals, st))), K.cell_ids(W, Laws.cells(W, R.run_st(W, plan, evals, st)))) == True{} : Bool}:
  match plan:
    case Nil{}:
      h
    case K.PlanColumn{+id, +deps, +fixed} <> rest:
      match st:
        case K.Row{+cells, +calls}:
          calls_sub(W, rest, evals, K.step(W, id, fixed, deps, evals, cells, calls), os_sub(W, id, cells, calls, K.step(W, id, fixed, deps, evals, cells, calls), R.step_shape(W, id, fixed, deps, evals, cells, calls), R2.step_cshape(W, id, fixed, deps, evals, cells, calls), h))
