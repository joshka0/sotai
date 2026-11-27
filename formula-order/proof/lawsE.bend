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
import ./runat5.bend as G
import ./lawsA.bend as A
import ./dep.bend as DP
import ./dep2.bend as DQ
import ./ff.bend as FF
import ./graph.bend as GR
import ./reachc.bend as RCm

def res_cycle(-W: Data, +m: Maybe<&2, K.Outcome<W>>) -> Bool:
  match m:
    case Some{K.Failed{K.Cycle{}}}:
      True{}
    case other:
      False{}

def ownerr(-W: Data, +err: K.Error, +h: {K.own_valid(Some{err}) == True{} : Bool}) -> {res_cycle(W, Some{K.Failed{err}}) == False{} : Bool}:
  match err:
    case K.Error{}:
      {==}
    case K.Ref{}:
      {==}
    case K.Unsupported{}:
      {==}
    case K.Budget{}:
      L.absurd_ft({res_cycle(W, Some{K.Failed{K.Budget{}}}) == False{} : Bool}, h)
    case K.Cycle{}:
      L.absurd_ft({res_cycle(W, Some{K.Failed{K.Cycle{}}}) == False{} : Bool}, h)

def evok(-W: Data, +o: K.Outcome<W>, +h: {K.evaluation_valid(W, o) == True{} : Bool}) -> {res_cycle(W, Some{o}) == False{} : Bool}:
  match o:
    case K.Value{+v}:
      {==}
    case K.Failed{+e}:
      match e:
        case K.Error{}:
          {==}
        case K.Ref{}:
          L.absurd_ft({res_cycle(W, Some{K.Failed{K.Ref{}}}) == False{} : Bool}, h)
        case K.Unsupported{}:
          {==}
        case K.Budget{}:
          {==}
        case K.Cycle{}:
          L.absurd_ft({res_cycle(W, Some{K.Failed{K.Cycle{}}}) == False{} : Bool}, h)

def ev_get(-W: Data, +evals: List<&2, K.Cell<W>>, +id: Nat, +o: K.Outcome<W>, +e: {K.lookup(W, evals, id) == Some{o} : Maybe<&2, K.Outcome<W>>}, +h: {K.evaluations_valid(W, evals) == True{} : Bool}) -> {K.evaluation_valid(W, o) == True{} : Bool}:
  match evals:
    case Nil{}:
      L.none_not_some(K.Outcome<W>, {K.evaluation_valid(W, o) == True{} : Bool}, o, e)
    case K.Cell{+k, +o2} <> +rest:
      N.eq_dec({K.evaluation_valid(W, o) == True{} : Bool}, k, id,
        +y => L.subst(K.Outcome<W>, o2, o, w => {K.evaluation_valid(W, w) == True{} : Bool}, L.some_inj(K.Outcome<W>, o2, o, Equal.trans(Maybe<&2, K.Outcome<W>>, Some{o2}, K.lookup(W, K.Cell{k, o2} <> rest, id), Some{o}, Equal.sym(Maybe<&2, K.Outcome<W>>, K.lookup(W, K.Cell{k, o2} <> rest, id), Some{o2}, L.pick_t(Maybe<&2, K.Outcome<W>>, Some{o2}, K.lookup(W, rest, id), Nat.is_eq(k, id), y)), e)), L.and_l(K.evaluation_valid(W, o2), K.evaluations_valid(W, rest), h)),
        +n => ev_get(W, rest, id, o, Equal.trans(Maybe<&2, K.Outcome<W>>, K.lookup(W, rest, id), K.lookup(W, K.Cell{k, o2} <> rest, id), Some{o}, Equal.sym(Maybe<&2, K.Outcome<W>>, K.lookup(W, K.Cell{k, o2} <> rest, id), K.lookup(W, rest, id), L.pick_f(Maybe<&2, K.Outcome<W>>, Some{o2}, K.lookup(W, rest, id), Nat.is_eq(k, id), n)), e), L.and_r(K.evaluation_valid(W, o2), K.evaluations_valid(W, rest), h)))

def supp_ok(-W: Data, +evals: List<&2, K.Cell<W>>, +id: Nat, +ex: Sigma<&2, &2, K.Outcome<W>, o => {K.lookup(W, evals, id) == Some{o} : Maybe<&2, K.Outcome<W>>}>, +h: {K.evaluations_valid(W, evals) == True{} : Bool}) -> {res_cycle(W, Some{K.supplied(W, K.lookup(W, evals, id))}) == False{} : Bool}:
  match ex:
    case Tuple{o, e}:
      L.subst(Maybe<&2, K.Outcome<W>>, Some{o}, K.lookup(W, evals, id), w => {res_cycle(W, Some{K.supplied(W, w)}) == False{} : Bool}, Equal.sym(Maybe<&2, K.Outcome<W>>, K.lookup(W, evals, id), Some{o}, e), evok(W, o, ev_get(W, evals, id, o, e, h)))

def nsc_some(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +id: Nat, +deps: List<&2, Nat>, +err: K.Error, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +ok: {K.own_valid(Some{err}) == True{} : Bool}, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, Y.fx(g, id, Some{err})} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}) -> {res_cycle(W, Laws.result(W, g, evals, id)) == False{} : Bool}:
  Equal.trans(Bool, res_cycle(W, Laws.result(W, g, evals, id)), res_cycle(W, Some{K.Failed{err}}), False{},
    Equal.cong(Maybe<&2, K.Outcome<W>>, Bool, w => res_cycle(W, w), Laws.result(W, g, evals, id), Some{K.Failed{err}}, D.result_at(W, g, pre, id, deps, Some{err}, post, evals, K.Failed{err}, A.pb_move(g, id, deps, Some{err}, Some{err}, pre, post, A.fx_non(g, id, Some{err}, lid, nl), eq), uq, G.stepA_cells(W, id, deps, err, evals, B.spre(W, pre, evals)))),
    ownerr(W, err, ok))

def nsc_none(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +ov: {K.valid_evaluations(W, g, evals) == True{} : Bool}, +id: Nat, +deps: List<&2, Nat>, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +hdeps: {K.deps_of(g, id) == deps : List<&2, Nat>}, +ds: {Laws.all_values(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, Y.fx(g, id, None{})} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +rdy: {K.ready(deps, id, K.reach_table(g, g), F.place(pre, Nil{})) == True{} : Bool}, +sh: R.OutShape(W, id, Laws.cells(W, B.spre(W, pre, evals)), R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))) -> {res_cycle(W, Laws.result(W, g, evals, id)) == False{} : Bool}:
  match sh:
    case Tuple{o, hs}:
      Equal.trans(Bool, res_cycle(W, Laws.result(W, g, evals, id)), res_cycle(W, Some{K.supplied(W, K.lookup(W, evals, id))}), False{},
        Equal.cong(Maybe<&2, K.Outcome<W>>, Bool, w => res_cycle(W, w), Laws.result(W, g, evals, id), Some{K.supplied(W, K.lookup(W, evals, id))},
          D.result_at(W, g, pre, id, deps, None{}, post, evals, K.supplied(W, K.lookup(W, evals, id)), A.pb_move(g, id, deps, None{}, None{}, pre, post, A.fx_non(g, id, None{}, lid, nl), eq), uq,
            G.stepC_cells(W, id, deps, evals, B.spre(W, pre, evals), Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, deps, Laws.cells(W, B.spre(W, pre, evals))), K.first_failure(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), None{},
              DQ.ff_pre(W, g, pre, id, deps, None{}, post, evals, o, A.pb_move(g, id, deps, None{}, None{}, pre, post, A.fx_non(g, id, None{}, lid, nl), eq), uq, hs, DQ.dep_pre(g, v, id, deps, lid, nl, hdeps, F.place(pre, Nil{}), rdy)),
              FF.ff_none(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), ds))))),
        supp_ok(W, evals, id, FF.lookup_some(W, evals, id, S.subset_has(K.ids(g), K.cell_ids(W, evals), id, DP.ve_sub1(W, g, evals, ov), lid)), DP.ve_valid(W, g, evals, ov)))

def nsc_pb(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +ov: {K.valid_evaluations(W, g, evals) == True{} : Bool}, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +deps: List<&2, Nat>, +hdeps: {K.deps_of(g, id) == deps : List<&2, Nat>}, +own: Maybe<&2, K.Error>, +ok: {K.own_valid(own) == True{} : Bool}, +ds: {Laws.all_values(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, +pbx: Z.PB(g, id, deps, own)) -> {res_cycle(W, Laws.result(W, g, evals, id)) == False{} : Bool}:
  match own:
    case Some{+err}:
      match pbx:
        case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
          nsc_some(W, g, evals, id, deps, err, lid, nl, ok, pre, post, eq, uq)
    case None{}:
      match pbx:
        case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
          nsc_none(W, g, v, evals, ov, id, deps, lid, nl, hdeps, ds, pre, post, eq, uq, rdy, R3.stepR_shape(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))

def nsc_ex(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +ov: {K.valid_evaluations(W, g, evals) == True{} : Bool}, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +ds: {Laws.all_values(W, K.deps_of(g, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, +ex: Sigma<&2, &2, List<&2, Nat>, d => Sigma<&2, &2, Maybe<&2, K.Error>, o => {Laws.input_column(g, id) == Some{K.Column{id, d, o}} : Maybe<&2, K.Column>}>>) -> {res_cycle(W, Laws.result(W, g, evals, id)) == False{} : Bool}:
  match ex:
    case Tuple{deps, Tuple{own, hin}}:
      nsc_pb(W, g, v, evals, ov, id, lid, nl, deps, H3.deps_of_input(g, id, deps, own, hin), own, DP.own_in(g, K.ids(g), id, deps, own, RCm.vi_cols(g, v), hin),
        L.subst(List<&2, Nat>, K.deps_of(g, id), deps, w => {Laws.all_values(W, w, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}, H3.deps_of_input(g, id, deps, own, hin), ds),
        Z.plan_bundle(g, v, id, deps, own, hin))

def nsc_top(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +ov: {K.valid_evaluations(W, g, evals) == True{} : Bool}, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +ds: {Laws.all_values(W, K.deps_of(g, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == True{} : Bool}) -> {Laws.result(W, g, evals, id) != Some{K.Failed{K.Cycle{}}} : Maybe<&2, K.Outcome<W>>}:
  e => L.clash(Empty, res_cycle(W, Laws.result(W, g, evals, id)), Equal.cong(Maybe<&2, K.Outcome<W>>, Bool, w => res_cycle(W, w), Laws.result(W, g, evals, id), Some{K.Failed{K.Cycle{}}}, e), nsc_ex(W, g, v, evals, ov, id, lid, nl, ds, DP.input_of_ids(g, id, lid)))

def Laws.no_spontaneous_cycle(V, graph, valid, evals, outcomes_valid, id, listed, no_loop, dependencies_succeeded):
  nsc_top(V, graph, valid, evals, outcomes_valid, id, listed, no_loop, dependencies_succeeded)
