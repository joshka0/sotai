import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C
import ./reachtab.bend as RT
import ./reachc.bend as RC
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
import ./law-once.bend as O
import ./revs2.bend as V2
import ./dep.bend as DP
import ./dep2.bend as DQ
import ./ff.bend as FF
import ./graph.bend as GR

def deps_pids(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +ds: List<&2, Nat>, +hd: {K.deps_of(g, id) == ds : List<&2, Nat>}, +p3: O.PF3(g, Laws.plan_ids(K.planColumns(g)))) -> {K.subset(ds, Laws.plan_ids(K.planColumns(g))) == True{} : Bool}:
  match p3:
    case Tuple{u, Tuple{a, b}}:
      T.subset_trans(ds, K.ids(g), Laws.plan_ids(K.planColumns(g)), L.subst(List<&2, Nat>, K.deps_of(g, id), ds, w => {K.subset(w, K.ids(g)) == True{} : Bool}, hd, GR.deps_in(g, K.ids(g), id, RC.vi_cols(g, v), lid)), a)

# Dependencies of a listed column are ids of the computed map.
def deps_cells(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +ds: List<&2, Nat>, +hd: {K.deps_of(g, id) == ds : List<&2, Nat>}) -> {K.subset(ds, K.cell_ids(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)))) == True{} : Bool}:
  L.subst(List<&2, Nat>, Laws.plan_ids(K.planColumns(g)), K.cell_ids(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), w => {K.subset(ds, w) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), Laws.plan_ids(K.planColumns(g)), V2.row_ids(W, K.planColumns(g), evals)),
    deps_pids(g, v, id, lid, ds, hd, O.plan_facts(g, v)))


def only_done(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +deps: List<&2, Nat>, +hin: {Laws.input_column(g, id) == Some{K.Column{id, deps, None{}}} : Maybe<&2, K.Column>}, +ff0: {K.first_failure(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == None{} : Maybe<&2, K.Error>}) -> {K.on_loop(g, id) == False{} : Bool} & {Laws.input_column(g, id) == Some{K.Column{id, K.deps_of(g, id), None{}}} : Maybe<&2, K.Column>} & {Laws.all_values(W, K.deps_of(g, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}:
  (nl,
    L.subst(List<&2, Nat>, deps, K.deps_of(g, id), w => {Laws.input_column(g, id) == Some{K.Column{id, w, None{}}} : Maybe<&2, K.Column>}, Equal.sym(List<&2, Nat>, K.deps_of(g, id), deps, H3.deps_of_input(g, id, deps, None{}, hin)), hin),
    L.subst(List<&2, Nat>, deps, K.deps_of(g, id), w => {Laws.all_values(W, w, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.deps_of(g, id), deps, H3.deps_of_input(g, id, deps, None{}, hin)), FF.all_of_ff(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), deps_cells(W, g, v, evals, id, lid, deps, H3.deps_of_input(g, id, deps, None{}, hin)), ff0)))


def only_ff(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +deps: List<&2, Nat>, +hin: {Laws.input_column(g, id) == Some{K.Column{id, deps, None{}}} : Maybe<&2, K.Column>}, +ran: {Laws.evaluated(W, g, evals, id) == True{} : Bool}, +m: Maybe<&2, K.Error>, +hm: {K.first_failure(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == m : Maybe<&2, K.Error>}, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, Y.fx(g, id, None{})} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +rdy: {K.ready(deps, id, K.reach_table(g, g), F.place(pre, Nil{})) == True{} : Bool}, +sh: R.OutShape(W, id, Laws.cells(W, B.spre(W, pre, evals)), R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))) -> {K.on_loop(g, id) == False{} : Bool} & {Laws.input_column(g, id) == Some{K.Column{id, K.deps_of(g, id), None{}}} : Maybe<&2, K.Column>} & {Laws.all_values(W, K.deps_of(g, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}:
  match m:
    case None{}:
      only_done(W, g, v, evals, id, lid, nl, deps, hin, hm)
    case Some{+err}:
      match sh:
        case Tuple{o, hs}:
          L.clash({K.on_loop(g, id) == False{} : Bool} & {Laws.input_column(g, id) == Some{K.Column{id, K.deps_of(g, id), None{}}} : Maybe<&2, K.Column>} & {Laws.all_values(W, K.deps_of(g, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, Laws.evaluated(W, g, evals, id), ran,
            E.eval_false(W, g, pre, id, deps, None{}, post, evals, A.pb_move(g, id, deps, None{}, None{}, pre, post, A.fx_non(g, id, None{}, lid, nl), eq), uq,
              G.stepB_calls(W, id, deps, err, evals, B.spre(W, pre, evals), Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, deps, Laws.cells(W, B.spre(W, pre, evals))), K.first_failure(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), Some{err},
                DQ.ff_pre(W, g, pre, id, deps, None{}, post, evals, o, A.pb_move(g, id, deps, None{}, None{}, pre, post, A.fx_non(g, id, None{}, lid, nl), eq), uq, hs, DQ.dep_pre(g, v, id, deps, lid, nl, H3.deps_of_input(g, id, deps, None{}, hin), F.place(pre, Nil{}), rdy)),
                hm))))

def only_own(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +hin: {Laws.input_column(g, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}, +ran: {Laws.evaluated(W, g, evals, id) == True{} : Bool}, +pbx: Z.PB(g, id, deps, own)) -> {K.on_loop(g, id) == False{} : Bool} & {Laws.input_column(g, id) == Some{K.Column{id, K.deps_of(g, id), None{}}} : Maybe<&2, K.Column>} & {Laws.all_values(W, K.deps_of(g, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}:
  match own:
    case Some{+err}:
      match pbx:
        case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
          L.clash({K.on_loop(g, id) == False{} : Bool} & {Laws.input_column(g, id) == Some{K.Column{id, K.deps_of(g, id), None{}}} : Maybe<&2, K.Column>} & {Laws.all_values(W, K.deps_of(g, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, Laws.evaluated(W, g, evals, id), ran,
            E.eval_false(W, g, pre, id, deps, Some{err}, post, evals, A.pb_move(g, id, deps, Some{err}, Some{err}, pre, post, A.fx_non(g, id, Some{err}, lid, nl), eq), uq, G.stepA_calls(W, id, deps, err, evals, B.spre(W, pre, evals))))
    case None{}:
      match pbx:
        case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
          only_ff(W, g, v, evals, id, lid, nl, deps, hin, ran, K.first_failure(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), {==}, pre, post, eq, uq, rdy, R3.stepR_shape(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))

def loop_clash(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +hin: {Laws.input_column(g, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}, +ran: {Laws.evaluated(W, g, evals, id) == True{} : Bool}, +lp: {K.on_loop(g, id) == True{} : Bool}, +pbx: Z.PB(g, id, deps, own)) -> {K.on_loop(g, id) == False{} : Bool} & {Laws.input_column(g, id) == Some{K.Column{id, K.deps_of(g, id), None{}}} : Maybe<&2, K.Column>} & {Laws.all_values(W, K.deps_of(g, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}:
  match pbx:
    case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
      L.clash({K.on_loop(g, id) == False{} : Bool} & {Laws.input_column(g, id) == Some{K.Column{id, K.deps_of(g, id), None{}}} : Maybe<&2, K.Column>} & {Laws.all_values(W, K.deps_of(g, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, Laws.evaluated(W, g, evals, id), ran,
        E.eval_false(W, g, pre, id, deps, Some{K.Cycle{}}, post, evals, A.pb_move(g, id, deps, own, Some{K.Cycle{}}, pre, post, A.fx_loop(g, id, own, lid, lp), eq), uq, G.stepA_calls(W, id, deps, K.Cycle{}, evals, B.spre(W, pre, evals))))

def only_ex(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +ran: {Laws.evaluated(W, g, evals, id) == True{} : Bool}, +ex: Sigma<&2, &2, List<&2, Nat>, d => Sigma<&2, &2, Maybe<&2, K.Error>, o => {Laws.input_column(g, id) == Some{K.Column{id, d, o}} : Maybe<&2, K.Column>}>>) -> {K.on_loop(g, id) == False{} : Bool} & {Laws.input_column(g, id) == Some{K.Column{id, K.deps_of(g, id), None{}}} : Maybe<&2, K.Column>} & {Laws.all_values(W, K.deps_of(g, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}:
  match ex:
    case Tuple{deps, Tuple{own, hin}}:
      RT.bdec({K.on_loop(g, id) == False{} : Bool} & {Laws.input_column(g, id) == Some{K.Column{id, K.deps_of(g, id), None{}}} : Maybe<&2, K.Column>} & {Laws.all_values(W, K.deps_of(g, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, K.on_loop(g, id),
        +lp => loop_clash(W, g, v, evals, id, lid, deps, own, hin, ran, lp, Z.plan_bundle(g, v, id, deps, own, hin)),
        +nl => only_own(W, g, v, evals, id, lid, nl, deps, own, hin, ran, Z.plan_bundle(g, v, id, deps, own, hin)))

def only_top(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +ran: {Laws.evaluated(W, g, evals, id) == True{} : Bool}) -> {K.on_loop(g, id) == False{} : Bool} & {Laws.input_column(g, id) == Some{K.Column{id, K.deps_of(g, id), None{}}} : Maybe<&2, K.Column>} & {Laws.all_values(W, K.deps_of(g, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}:
  only_ex(W, g, v, evals, id, lid, ran, DP.input_of_ids(g, id, lid))

def Laws.only_error_free_columns_evaluate(V, graph, valid, evals, outcomes_valid, id, listed, ran):
  only_top(V, graph, valid, evals, id, listed, ran)
