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
import ./run1.bend as R

def CallShape(-V: Data, +id: Nat, +cells: List<&2, K.Cell<V>>, +calls: List<&2, K.Call<V>>, +row: K.Row<V>) -> Data:
  Either<&2, &2, {Laws.calls(V, row) == calls : List<&2, K.Call<V>>}, {Laws.calls(V, row) == K.Call{id, List.reverse(&2, K.Cell<V>, cells)} <> calls : List<&2, K.Call<V>>}>

def eof_cshape(-V: Data, +id: Nat, +de: Maybe<&2, K.Error>, +evals: List<&2, K.Cell<V>>, +cells: List<&2, K.Cell<V>>, +calls: List<&2, K.Call<V>>) -> CallShape(V, id, cells, calls, K.evaluate_or_fail(V, id, de, evals, cells, calls)):
  match de:
    case Some{+e}:
      Inl{{==}}
    case None{}:
      Inr{{==}}

def step_cshape(-V: Data, +id: Nat, +fixed: Maybe<&2, K.Error>, +deps: List<&2, Nat>, +evals: List<&2, K.Cell<V>>, +cells: List<&2, K.Cell<V>>, +calls: List<&2, K.Call<V>>) -> CallShape(V, id, cells, calls, K.step(V, id, fixed, deps, evals, cells, calls)):
  match fixed:
    case Some{+e}:
      Inl{{==}}
    case None{}:
      eof_cshape(V, id, K.first_failure(V, deps, cells), evals, cells, calls)

# A step does not change the call ids other than its own.
def cs_has(-V: Data, +id: Nat, +cells: List<&2, K.Cell<V>>, +calls: List<&2, K.Call<V>>, +row: K.Row<V>, +cs: CallShape(V, id, cells, calls, row), +x: Nat, +nx: {Nat.is_eq(id, x) == False{} : Bool}) -> {K.has(Laws.call_ids(V, Laws.calls(V, row)), x) == K.has(Laws.call_ids(V, calls), x) : Bool}:
  match cs:
    case Inl{e}:
      Equal.cong(List<&2, K.Call<V>>, Bool, w => K.has(Laws.call_ids(V, w), x), Laws.calls(V, row), calls, e)
    case Inr{e}:
      Equal.trans(Bool, K.has(Laws.call_ids(V, Laws.calls(V, row)), x), K.has(id <> Laws.call_ids(V, calls), x), K.has(Laws.call_ids(V, calls), x), Equal.cong(List<&2, K.Call<V>>, Bool, w => K.has(Laws.call_ids(V, w), x), Laws.calls(V, row), K.Call{id, List.reverse(&2, K.Cell<V>, cells)} <> calls, e), S.has_skip(id, Laws.call_ids(V, calls), x, nx))

def run_cstable(-V: Data, +plan: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<V>>, +st: K.Row<V>, +x: Nat, +hx: {K.has(Laws.plan_ids(plan), x) == False{} : Bool}) -> {K.has(Laws.call_ids(V, Laws.calls(V, R.run_st(V, plan, evals, st))), x) == K.has(Laws.call_ids(V, Laws.calls(V, st)), x) : Bool}:
  match plan:
    case Nil{}:
      {==}
    case K.PlanColumn{+id, +deps, +fixed} <> rest:
      match st:
        case K.Row{+cells, +calls}:
          Equal.trans(Bool, K.has(Laws.call_ids(V, Laws.calls(V, R.run_st(V, rest, evals, K.step(V, id, fixed, deps, evals, cells, calls)))), x), K.has(Laws.call_ids(V, Laws.calls(V, K.step(V, id, fixed, deps, evals, cells, calls))), x), K.has(Laws.call_ids(V, calls), x),
            run_cstable(V, rest, evals, K.step(V, id, fixed, deps, evals, cells, calls), x, C.not_has_tail(id, Laws.plan_ids(rest), x, hx)),
            cs_has(V, id, cells, calls, K.step(V, id, fixed, deps, evals, cells, calls), step_cshape(V, id, fixed, deps, evals, cells, calls), x, C.not_has_head(id, Laws.plan_ids(rest), x, hx)))

# A step does not change the lookup of other ids.
def os_lookup(-V: Data, +id: Nat, +cells: List<&2, K.Cell<V>>, +row: K.Row<V>, +s: R.OutShape(V, id, cells, row), +x: Nat, +nx: {Nat.is_eq(id, x) == False{} : Bool}) -> {K.lookup(V, Laws.cells(V, row), x) == K.lookup(V, cells, x) : Maybe<&2, K.Outcome<V>>}:
  match s:
    case Tuple{o, e}:
      Equal.trans(Maybe<&2, K.Outcome<V>>, K.lookup(V, Laws.cells(V, row), x), K.lookup(V, K.Cell{id, o} <> cells, x), K.lookup(V, cells, x),
        Equal.cong(List<&2, K.Cell<V>>, Maybe<&2, K.Outcome<V>>, w => K.lookup(V, w, x), Laws.cells(V, row), K.Cell{id, o} <> cells, e),
        L.pick_f(Maybe<&2, K.Outcome<V>>, Some{o}, K.lookup(V, cells, x), Nat.is_eq(id, x), nx))

def run_lstable(-V: Data, +plan: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<V>>, +st: K.Row<V>, +x: Nat, +hx: {K.has(Laws.plan_ids(plan), x) == False{} : Bool}) -> {K.lookup(V, Laws.cells(V, R.run_st(V, plan, evals, st)), x) == K.lookup(V, Laws.cells(V, st), x) : Maybe<&2, K.Outcome<V>>}:
  match plan:
    case Nil{}:
      {==}
    case K.PlanColumn{+id, +deps, +fixed} <> rest:
      match st:
        case K.Row{+cells, +calls}:
          Equal.trans(Maybe<&2, K.Outcome<V>>, K.lookup(V, Laws.cells(V, R.run_st(V, rest, evals, K.step(V, id, fixed, deps, evals, cells, calls))), x), K.lookup(V, Laws.cells(V, K.step(V, id, fixed, deps, evals, cells, calls)), x), K.lookup(V, cells, x),
            run_lstable(V, rest, evals, K.step(V, id, fixed, deps, evals, cells, calls), x, C.not_has_tail(id, Laws.plan_ids(rest), x, hx)),
            os_lookup(V, id, cells, K.step(V, id, fixed, deps, evals, cells, calls), R.step_shape(V, id, fixed, deps, evals, cells, calls), x, C.not_has_head(id, Laws.plan_ids(rest), x, hx)))
