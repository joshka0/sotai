import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C
import ./reachtab.bend as RT
import ./sched3.bend as H3
import ./sched4.bend as F
import ./sched6.bend as Y
import ./sched7.bend as Z
import ./run1.bend as R
import ./run3.bend as R3
import ./runat2.bend as B
import ./runat3.bend as D
import ./runat4.bend as E
import ./runat5.bend as G
import ./lawsA.bend as A
import ./dep.bend as DP
import ./dep2.bend as DQ
import ./ff.bend as FF

def first_fin(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +earlier: List<&2, Nat>, +failed: Nat, +later: List<&2, Nat>, +error: K.Error, +listed: {Laws.input_column(g, id) == Some{K.Column{id, List.append(&2, Nat, earlier, failed <> later), None{}}} : Maybe<&2, K.Column>}, +nl: {K.on_loop(g, id) == False{} : Bool}, +es: {Laws.all_values(W, earlier, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, +df: {Laws.result(W, g, evals, failed) == Some{K.Failed{error}} : Maybe<&2, K.Outcome<W>>}, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, List.append(&2, Nat, earlier, failed <> later), Y.fx(g, id, None{})} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +rdy: {K.ready(List.append(&2, Nat, earlier, failed <> later), id, K.reach_table(g, g), F.place(pre, Nil{})) == True{} : Bool}, +sh: R.OutShape(W, id, Laws.cells(W, B.spre(W, pre, evals)), R3.stepR(W, K.PlanColumn{id, List.append(&2, Nat, earlier, failed <> later), None{}}, evals, B.spre(W, pre, evals)))) -> {(Laws.result(W, g, evals, id), Laws.evaluated(W, g, evals, id)) == (Some{K.Failed{error}}, False{}) : Maybe<&2, K.Outcome<W>> & Bool}:
  match sh:
    case Tuple{o, hs}:
      A.tup2(Maybe<&2, K.Outcome<W>>, Bool, Laws.result(W, g, evals, id), Some{K.Failed{error}}, Laws.evaluated(W, g, evals, id), False{},
        D.result_at(W, g, pre, id, List.append(&2, Nat, earlier, failed <> later), None{}, post, evals, K.Failed{error}, A.pb_move(g, id, List.append(&2, Nat, earlier, failed <> later), None{}, None{}, pre, post, A.fx_non(g, id, None{}, DP.input_in_ids(g, id, List.append(&2, Nat, earlier, failed <> later), listed), nl), eq), uq,
          G.stepB_cells(W, id, List.append(&2, Nat, earlier, failed <> later), error, evals, B.spre(W, pre, evals), Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, List.append(&2, Nat, earlier, failed <> later), Laws.cells(W, B.spre(W, pre, evals))), K.first_failure(W, List.append(&2, Nat, earlier, failed <> later), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), Some{error},
            DQ.ff_pre(W, g, pre, id, List.append(&2, Nat, earlier, failed <> later), None{}, post, evals, o, A.pb_move(g, id, List.append(&2, Nat, earlier, failed <> later), None{}, None{}, pre, post, A.fx_non(g, id, None{}, DP.input_in_ids(g, id, List.append(&2, Nat, earlier, failed <> later), listed), nl), eq), uq, hs, DQ.dep_pre(g, v, id, List.append(&2, Nat, earlier, failed <> later), DP.input_in_ids(g, id, List.append(&2, Nat, earlier, failed <> later), listed), nl, H3.deps_of_input(g, id, List.append(&2, Nat, earlier, failed <> later), None{}, listed), F.place(pre, Nil{}), rdy)),
            FF.ff_some(W, earlier, failed, later, error, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), es, df)))),
        E.eval_false(W, g, pre, id, List.append(&2, Nat, earlier, failed <> later), None{}, post, evals, A.pb_move(g, id, List.append(&2, Nat, earlier, failed <> later), None{}, None{}, pre, post, A.fx_non(g, id, None{}, DP.input_in_ids(g, id, List.append(&2, Nat, earlier, failed <> later), listed), nl), eq), uq,
          G.stepB_calls(W, id, List.append(&2, Nat, earlier, failed <> later), error, evals, B.spre(W, pre, evals), Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, List.append(&2, Nat, earlier, failed <> later), Laws.cells(W, B.spre(W, pre, evals))), K.first_failure(W, List.append(&2, Nat, earlier, failed <> later), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), Some{error},
            DQ.ff_pre(W, g, pre, id, List.append(&2, Nat, earlier, failed <> later), None{}, post, evals, o, A.pb_move(g, id, List.append(&2, Nat, earlier, failed <> later), None{}, None{}, pre, post, A.fx_non(g, id, None{}, DP.input_in_ids(g, id, List.append(&2, Nat, earlier, failed <> later), listed), nl), eq), uq, hs, DQ.dep_pre(g, v, id, List.append(&2, Nat, earlier, failed <> later), DP.input_in_ids(g, id, List.append(&2, Nat, earlier, failed <> later), listed), nl, H3.deps_of_input(g, id, List.append(&2, Nat, earlier, failed <> later), None{}, listed), F.place(pre, Nil{}), rdy)),
            FF.ff_some(W, earlier, failed, later, error, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), es, df)))))

def first_pb(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +earlier: List<&2, Nat>, +failed: Nat, +later: List<&2, Nat>, +error: K.Error, +listed: {Laws.input_column(g, id) == Some{K.Column{id, List.append(&2, Nat, earlier, failed <> later), None{}}} : Maybe<&2, K.Column>}, +nl: {K.on_loop(g, id) == False{} : Bool}, +es: {Laws.all_values(W, earlier, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, +df: {Laws.result(W, g, evals, failed) == Some{K.Failed{error}} : Maybe<&2, K.Outcome<W>>}, +pbx: Z.PB(g, id, List.append(&2, Nat, earlier, failed <> later), None{})) -> {(Laws.result(W, g, evals, id), Laws.evaluated(W, g, evals, id)) == (Some{K.Failed{error}}, False{}) : Maybe<&2, K.Outcome<W>> & Bool}:
  match pbx:
    case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
      first_fin(W, g, v, evals, id, earlier, failed, later, error, listed, nl, es, df, pre, post, eq, uq, rdy, R3.stepR_shape(W, K.PlanColumn{id, List.append(&2, Nat, earlier, failed <> later), None{}}, evals, B.spre(W, pre, evals)))

def first_top(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +earlier: List<&2, Nat>, +failed: Nat, +later: List<&2, Nat>, +error: K.Error, +listed: {Laws.input_column(g, id) == Some{K.Column{id, List.append(&2, Nat, earlier, failed <> later), None{}}} : Maybe<&2, K.Column>}, +nl: {K.on_loop(g, id) == False{} : Bool}, +es: {Laws.all_values(W, earlier, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, +df: {Laws.result(W, g, evals, failed) == Some{K.Failed{error}} : Maybe<&2, K.Outcome<W>>}) -> {(Laws.result(W, g, evals, id), Laws.evaluated(W, g, evals, id)) == (Some{K.Failed{error}}, False{}) : Maybe<&2, K.Outcome<W>> & Bool}:
  first_pb(W, g, v, evals, id, earlier, failed, later, error, listed, nl, es, df, Z.plan_bundle(g, v, id, List.append(&2, Nat, earlier, failed <> later), None{}, listed))

def Laws.first_failing_dependency_wins(V, graph, valid, evals, outcomes_valid, id, earlier, failed, later, error, listed, no_loop, earlier_succeeded, dependency_failed):
  first_top(V, graph, valid, evals, id, earlier, failed, later, error, listed, no_loop, earlier_succeeded, dependency_failed)

def ready_fin(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +ov: {K.valid_evaluations(W, g, evals) == True{} : Bool}, +id: Nat, +deps: List<&2, Nat>, +listed: {Laws.input_column(g, id) == Some{K.Column{id, deps, None{}}} : Maybe<&2, K.Column>}, +nl: {K.on_loop(g, id) == False{} : Bool}, +ds: {Laws.all_values(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, Y.fx(g, id, None{})} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +rdy: {K.ready(deps, id, K.reach_table(g, g), F.place(pre, Nil{})) == True{} : Bool}, +sh: R.OutShape(W, id, Laws.cells(W, B.spre(W, pre, evals)), R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))) -> {(Laws.result(W, g, evals, id), Laws.evaluated(W, g, evals, id)) == (K.lookup(W, evals, id), True{}) : Maybe<&2, K.Outcome<W>> & Bool}:
  match sh:
    case Tuple{o, hs}:
      A.tup2(Maybe<&2, K.Outcome<W>>, Bool, Laws.result(W, g, evals, id), K.lookup(W, evals, id), Laws.evaluated(W, g, evals, id), True{},
        Equal.trans(Maybe<&2, K.Outcome<W>>, Laws.result(W, g, evals, id), Some{K.supplied(W, K.lookup(W, evals, id))}, K.lookup(W, evals, id),
          D.result_at(W, g, pre, id, deps, None{}, post, evals, K.supplied(W, K.lookup(W, evals, id)), A.pb_move(g, id, deps, None{}, None{}, pre, post, A.fx_non(g, id, None{}, DP.input_in_ids(g, id, deps, listed), nl), eq), uq,
            G.stepC_cells(W, id, deps, evals, B.spre(W, pre, evals), Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, deps, Laws.cells(W, B.spre(W, pre, evals))), K.first_failure(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), None{},
              DQ.ff_pre(W, g, pre, id, deps, None{}, post, evals, o, A.pb_move(g, id, deps, None{}, None{}, pre, post, A.fx_non(g, id, None{}, DP.input_in_ids(g, id, deps, listed), nl), eq), uq, hs, DQ.dep_pre(g, v, id, deps, DP.input_in_ids(g, id, deps, listed), nl, H3.deps_of_input(g, id, deps, None{}, listed), F.place(pre, Nil{}), rdy)),
              FF.ff_none(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), ds)))),
          DP.supp_eq(W, evals, id, FF.lookup_some(W, evals, id, S.subset_has(K.ids(g), K.cell_ids(W, evals), id, DP.ve_sub1(W, g, evals, ov), DP.input_in_ids(g, id, deps, listed))))),
        E.eval_true(W, g, pre, id, deps, None{}, post, evals, A.pb_move(g, id, deps, None{}, None{}, pre, post, A.fx_non(g, id, None{}, DP.input_in_ids(g, id, deps, listed), nl), eq), uq, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))),
          G.stepC_calls(W, id, deps, evals, B.spre(W, pre, evals), Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, deps, Laws.cells(W, B.spre(W, pre, evals))), K.first_failure(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), None{},
            DQ.ff_pre(W, g, pre, id, deps, None{}, post, evals, o, A.pb_move(g, id, deps, None{}, None{}, pre, post, A.fx_non(g, id, None{}, DP.input_in_ids(g, id, deps, listed), nl), eq), uq, hs, DQ.dep_pre(g, v, id, deps, DP.input_in_ids(g, id, deps, listed), nl, H3.deps_of_input(g, id, deps, None{}, listed), F.place(pre, Nil{}), rdy)),
            FF.ff_none(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), ds)))))

def ready_pb(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +ov: {K.valid_evaluations(W, g, evals) == True{} : Bool}, +id: Nat, +deps: List<&2, Nat>, +listed: {Laws.input_column(g, id) == Some{K.Column{id, deps, None{}}} : Maybe<&2, K.Column>}, +nl: {K.on_loop(g, id) == False{} : Bool}, +ds: {Laws.all_values(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, +pbx: Z.PB(g, id, deps, None{})) -> {(Laws.result(W, g, evals, id), Laws.evaluated(W, g, evals, id)) == (K.lookup(W, evals, id), True{}) : Maybe<&2, K.Outcome<W>> & Bool}:
  match pbx:
    case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
      ready_fin(W, g, v, evals, ov, id, deps, listed, nl, ds, pre, post, eq, uq, rdy, R3.stepR_shape(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))

def ready_top(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +ov: {K.valid_evaluations(W, g, evals) == True{} : Bool}, +id: Nat, +deps: List<&2, Nat>, +listed: {Laws.input_column(g, id) == Some{K.Column{id, deps, None{}}} : Maybe<&2, K.Column>}, +nl: {K.on_loop(g, id) == False{} : Bool}, +ds: {Laws.all_values(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}) -> {(Laws.result(W, g, evals, id), Laws.evaluated(W, g, evals, id)) == (K.lookup(W, evals, id), True{}) : Maybe<&2, K.Outcome<W>> & Bool}:
  ready_pb(W, g, v, evals, ov, id, deps, listed, nl, ds, Z.plan_bundle(g, v, id, deps, None{}, listed))

def Laws.ready_column_uses_evaluation(V, graph, valid, evals, outcomes_valid, id, deps, listed, no_loop, dependencies_succeeded):
  ready_top(V, graph, valid, evals, outcomes_valid, id, deps, listed, no_loop, dependencies_succeeded)
