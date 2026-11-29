import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C
import ./reachtab.bend as RT
import ./sched4.bend as F
import ./sched5.bend as Q
import ./sched6.bend as Y
import ./run1.bend as R
import ./run3.bend as R3
import ./runat1.bend as A

def stepA_cells(-W: Data, +id: Nat, +deps: List<&2, Nat>, +err: K.Error, +evals: List<&2, K.Cell<W>>, +st: K.Row<W>) -> {Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, Some{err}}, evals, st)) == K.Cell{id, K.Failed{err}} <> Laws.cells(W, st) : List<&2, K.Cell<W>>}:
  match st:
    case K.Row{+cells, +calls}:
      {==}

def stepA_calls(-W: Data, +id: Nat, +deps: List<&2, Nat>, +err: K.Error, +evals: List<&2, K.Cell<W>>, +st: K.Row<W>) -> {Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, Some{err}}, evals, st)) == Laws.calls(W, st) : List<&2, K.Call<W>>}:
  match st:
    case K.Row{+cells, +calls}:
      {==}

def stepB_cells(-W: Data, +id: Nat, +deps: List<&2, Nat>, +err: K.Error, +evals: List<&2, K.Cell<W>>, +st: K.Row<W>, +ff: {K.first_failure(W, deps, Laws.cells(W, st)) == Some{err} : Maybe<&2, K.Error>}) -> {Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, st)) == K.Cell{id, K.Failed{err}} <> Laws.cells(W, st) : List<&2, K.Cell<W>>}:
  match st:
    case K.Row{+cells, +calls}:
      L.subst(Maybe<&2, K.Error>, Some{err}, K.first_failure(W, deps, cells), w => {Laws.cells(W, K.evaluate_or_fail(W, id, w, evals, cells, calls)) == K.Cell{id, K.Failed{err}} <> cells : List<&2, K.Cell<W>>}, Equal.sym(Maybe<&2, K.Error>, K.first_failure(W, deps, cells), Some{err}, ff), {==})

def stepB_calls(-W: Data, +id: Nat, +deps: List<&2, Nat>, +err: K.Error, +evals: List<&2, K.Cell<W>>, +st: K.Row<W>, +ff: {K.first_failure(W, deps, Laws.cells(W, st)) == Some{err} : Maybe<&2, K.Error>}) -> {Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, st)) == Laws.calls(W, st) : List<&2, K.Call<W>>}:
  match st:
    case K.Row{+cells, +calls}:
      L.subst(Maybe<&2, K.Error>, Some{err}, K.first_failure(W, deps, cells), w => {Laws.calls(W, K.evaluate_or_fail(W, id, w, evals, cells, calls)) == calls : List<&2, K.Call<W>>}, Equal.sym(Maybe<&2, K.Error>, K.first_failure(W, deps, cells), Some{err}, ff), {==})

def stepC_cells(-W: Data, +id: Nat, +deps: List<&2, Nat>, +evals: List<&2, K.Cell<W>>, +st: K.Row<W>, +ff: {K.first_failure(W, deps, Laws.cells(W, st)) == None{} : Maybe<&2, K.Error>}) -> {Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, st)) == K.Cell{id, K.supplied(W, K.lookup(W, evals, id))} <> Laws.cells(W, st) : List<&2, K.Cell<W>>}:
  match st:
    case K.Row{+cells, +calls}:
      L.subst(Maybe<&2, K.Error>, None{}, K.first_failure(W, deps, cells), w => {Laws.cells(W, K.evaluate_or_fail(W, id, w, evals, cells, calls)) == K.Cell{id, K.supplied(W, K.lookup(W, evals, id))} <> cells : List<&2, K.Cell<W>>}, Equal.sym(Maybe<&2, K.Error>, K.first_failure(W, deps, cells), None{}, ff), {==})

def stepC_calls(-W: Data, +id: Nat, +deps: List<&2, Nat>, +evals: List<&2, K.Cell<W>>, +st: K.Row<W>, +ff: {K.first_failure(W, deps, Laws.cells(W, st)) == None{} : Maybe<&2, K.Error>}) -> {Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, st)) == K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, st))} <> Laws.calls(W, st) : List<&2, K.Call<W>>}:
  match st:
    case K.Row{+cells, +calls}:
      L.subst(Maybe<&2, K.Error>, None{}, K.first_failure(W, deps, cells), w => {Laws.calls(W, K.evaluate_or_fail(W, id, w, evals, cells, calls)) == K.Call{id, List.reverse(&2, K.Cell<W>, cells)} <> calls : List<&2, K.Call<W>>}, Equal.sym(Maybe<&2, K.Error>, K.first_failure(W, deps, cells), None{}, ff), {==})

def pids_place(+pl: List<&2, K.PlanColumn>, +st: List<&2, Nat>, +x: Nat, +h: {K.has(Laws.plan_ids(pl), x) == True{} : Bool}) -> {K.has(F.place(pl, st), x) == True{} : Bool}:
  match pl:
    case Nil{}:
      L.absurd_ft({K.has(F.place(Nil{}, st), x) == True{} : Bool}, h)
    case K.PlanColumn{+id, deps, fixed} <> +rest:
      S.has_split({K.has(F.place(rest, id <> st), x) == True{} : Bool}, id, Laws.plan_ids(rest), x, h,
        +y => A.place_mono(rest, id <> st, x, S.has_here(id, st, x, y)),
        +r => pids_place(rest, id <> st, x, r))

def planned_append(+pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +hpre: {K.has(Laws.plan_ids(pre), id) == False{} : Bool}) -> {Laws.planned_column(List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post), id) == Some{K.PlanColumn{id, deps, f0}} : Maybe<&2, K.PlanColumn>}:
  match pre:
    case Nil{}:
      L.pick_t(Maybe<&2, K.PlanColumn>, Some{K.PlanColumn{id, deps, f0}}, Laws.planned_column(post, id), Nat.is_eq(id, id), N.is_eq_refl(id))
    case K.PlanColumn{+k, +kd, +kf} <> +rest:
      Equal.trans(Maybe<&2, K.PlanColumn>, Laws.planned_column(List.append(&2, K.PlanColumn, K.PlanColumn{k, kd, kf} <> rest, K.PlanColumn{id, deps, f0} <> post), id), Laws.planned_column(List.append(&2, K.PlanColumn, rest, K.PlanColumn{id, deps, f0} <> post), id), Some{K.PlanColumn{id, deps, f0}},
        L.pick_f(Maybe<&2, K.PlanColumn>, Some{K.PlanColumn{k, kd, kf}}, Laws.planned_column(List.append(&2, K.PlanColumn, rest, K.PlanColumn{id, deps, f0} <> post), id), Nat.is_eq(k, id), C.not_has_head(k, Laws.plan_ids(rest), id, hpre)),
        planned_append(rest, post, id, deps, f0, C.not_has_tail(k, Laws.plan_ids(rest), id, hpre)))

def pre_not_has(+pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +id: Nat, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}) -> {K.has(Laws.plan_ids(pre), id) == False{} : Bool}:
  RT.bdec({K.has(Laws.plan_ids(pre), id) == False{} : Bool}, K.has(Laws.plan_ids(pre), id),
    +t => L.clash({K.has(Laws.plan_ids(pre), id) == False{} : Bool}, K.has(F.place(pre, Nil{}), id), pids_place(pre, Nil{}, id, t), C.unique_head(id, F.place(pre, Nil{}), Q.place_unique_tail(post, id <> F.place(pre, Nil{}), uq))),
    +n => n)
