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

def run_st(-V: Data, plan: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<V>>, st: K.Row<V>) -> K.Row<V>:
  match plan:
    case Nil{}:
      st
    case K.PlanColumn{+id, +deps, +fixed} <> rest:
      match st:
        case K.Row{+cells, +calls}:
          run_st(V, rest, evals, K.step(V, id, fixed, deps, evals, cells, calls))

def rev_row(-V: Data, row: K.Row<V>) -> K.Row<V>:
  match row:
    case K.Row{+cells, +calls}:
      K.Row{List.reverse(&2, K.Cell<V>, cells), List.reverse(&2, K.Call<V>, calls)}

def run_eq(-V: Data, plan: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<V>>, st: K.Row<V>) -> {K.run(V, plan, evals, st) == rev_row(V, run_st(V, plan, evals, st)) : K.Row<V>}:
  match plan:
    case Nil{}:
      match st:
        case K.Row{+cells, +calls}:
          {==}
    case K.PlanColumn{+id, +deps, +fixed} <> rest:
      match st:
        case K.Row{+cells, +calls}:
          run_eq(V, rest, evals, K.step(V, id, fixed, deps, evals, cells, calls))

def OutShape(-V: Data, +id: Nat, +cells: List<&2, K.Cell<V>>, +row: K.Row<V>) -> Data:
  Sigma<&2, &2, K.Outcome<V>, o => {Laws.cells(V, row) == K.Cell{id, o} <> cells : List<&2, K.Cell<V>>}>

def eof_shape(-V: Data, +id: Nat, +de: Maybe<&2, K.Error>, +evals: List<&2, K.Cell<V>>, +cells: List<&2, K.Cell<V>>, +calls: List<&2, K.Call<V>>) -> OutShape(V, id, cells, K.evaluate_or_fail(V, id, de, evals, cells, calls)):
  match de:
    case Some{+e}:
      Tuple{K.Failed{e}, {==}}
    case None{}:
      Tuple{K.supplied(V, K.lookup(V, evals, id)), {==}}

def step_shape(-V: Data, +id: Nat, +fixed: Maybe<&2, K.Error>, +deps: List<&2, Nat>, +evals: List<&2, K.Cell<V>>, +cells: List<&2, K.Cell<V>>, +calls: List<&2, K.Call<V>>) -> OutShape(V, id, cells, K.step(V, id, fixed, deps, evals, cells, calls)):
  match fixed:
    case Some{+e}:
      Tuple{K.Failed{e}, {==}}
    case None{}:
      eof_shape(V, id, K.first_failure(V, deps, cells), evals, cells, calls)

def out_cells(-V: Data, +id: Nat, +cells: List<&2, K.Cell<V>>, +row: K.Row<V>, +s: OutShape(V, id, cells, row)) -> {K.cell_ids(V, Laws.cells(V, row)) == id <> K.cell_ids(V, cells) : List<&2, Nat>}:
  match s:
    case Tuple{o, e}:
      Equal.cong(List<&2, K.Cell<V>>, List<&2, Nat>, w => K.cell_ids(V, w), Laws.cells(V, row), K.Cell{id, o} <> cells, e)

def run_ids(-V: Data, plan: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<V>>, st: K.Row<V>) -> {K.cell_ids(V, Laws.cells(V, run_st(V, plan, evals, st))) == F.place(plan, K.cell_ids(V, Laws.cells(V, st))) : List<&2, Nat>}:
  match plan:
    case Nil{}:
      {==}
    case K.PlanColumn{+id, +deps, +fixed} <> rest:
      match st:
        case K.Row{+cells, +calls}:
          Equal.trans(List<&2, Nat>, K.cell_ids(V, Laws.cells(V, run_st(V, rest, evals, K.step(V, id, fixed, deps, evals, cells, calls)))), F.place(rest, K.cell_ids(V, Laws.cells(V, K.step(V, id, fixed, deps, evals, cells, calls)))), F.place(rest, id <> K.cell_ids(V, cells)),
            run_ids(V, rest, evals, K.step(V, id, fixed, deps, evals, cells, calls)),
            Equal.cong(List<&2, Nat>, List<&2, Nat>, w => F.place(rest, w), K.cell_ids(V, Laws.cells(V, K.step(V, id, fixed, deps, evals, cells, calls))), id <> K.cell_ids(V, cells), out_cells(V, id, cells, K.step(V, id, fixed, deps, evals, cells, calls), step_shape(V, id, fixed, deps, evals, cells, calls))))
