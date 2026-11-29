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
import ./reachc.bend as RC
import ./sched3.bend as H3
import ./sched4.bend as F
import ./sched5.bend as Q
import ./sched6.bend as Y
import ./sched7.bend as Z
import ./run1.bend as R
import ./run2.bend as R2
import ./run3.bend as R3
import ./runat1.bend as A1
import ./runat2.bend as B
import ./runat3.bend as D
import ./runat4.bend as E
import ./runat5.bend as G
import ./lawsA.bend as A
import ./law-once.bend as O
import ./revs.bend as V
import ./revs2.bend as V2
import ./dep.bend as DP
import ./dep2.bend as DQ
import ./ff.bend as FF
import ./graph.bend as GR
import ./lawsF.bend as LF

# The data of a column that ran: no loop, no own error, no failing dependency.
def BC(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +id: Nat, +deps: List<&2, Nat>) -> Data:
  Sigma<&2, &2, List<&2, K.PlanColumn>, pre => Sigma<&2, &2, List<&2, K.PlanColumn>, post => Sigma<&2, &2, {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, None{}} <> post) : List<&2, K.PlanColumn>}, eq => Sigma<&2, &2, {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, uq => Sigma<&2, &2, {K.ready(deps, id, K.reach_table(g, g), F.place(pre, Nil{})) == True{} : Bool}, rd => Sigma<&2, &2, K.Outcome<W>, o => Sigma<&2, &2, {Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))) == K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)) : List<&2, K.Cell<W>>}, hs => {K.first_failure(W, deps, Laws.cells(W, B.spre(W, pre, evals))) == None{} : Maybe<&2, K.Error>}>>>>>>>

def bc_ff(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +deps: List<&2, Nat>, +hin: {Laws.input_column(g, id) == Some{K.Column{id, deps, None{}}} : Maybe<&2, K.Column>}, +ran: {Laws.evaluated(W, g, evals, id) == True{} : Bool}, +m: Maybe<&2, K.Error>, +hm: {K.first_failure(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) == m : Maybe<&2, K.Error>}, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, Y.fx(g, id, None{})} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +rdy: {K.ready(deps, id, K.reach_table(g, g), F.place(pre, Nil{})) == True{} : Bool}, +sh: R.OutShape(W, id, Laws.cells(W, B.spre(W, pre, evals)), R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))) -> BC(W, g, evals, id, deps):
  match m:
    case None{}:
      match sh:
        case Tuple{o, hs}:
          Tuple{pre, Tuple{post, Tuple{A.pb_move(g, id, deps, None{}, None{}, pre, post, A.fx_non(g, id, None{}, lid, nl), eq), Tuple{uq, Tuple{rdy, Tuple{o, Tuple{hs, Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, deps, Laws.cells(W, B.spre(W, pre, evals))), K.first_failure(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), None{}, DQ.ff_pre(W, g, pre, id, deps, None{}, post, evals, o, A.pb_move(g, id, deps, None{}, None{}, pre, post, A.fx_non(g, id, None{}, lid, nl), eq), uq, hs, DQ.dep_pre(g, v, id, deps, lid, nl, H3.deps_of_input(g, id, deps, None{}, hin), F.place(pre, Nil{}), rdy)), hm)}}}}}}}
    case Some{+err}:
      match sh:
        case Tuple{o, hs}:
          L.clash(BC(W, g, evals, id, deps), Laws.evaluated(W, g, evals, id), ran,
            E.eval_false(W, g, pre, id, deps, None{}, post, evals, A.pb_move(g, id, deps, None{}, None{}, pre, post, A.fx_non(g, id, None{}, lid, nl), eq), uq,
              G.stepB_calls(W, id, deps, err, evals, B.spre(W, pre, evals), Equal.trans(Maybe<&2, K.Error>, K.first_failure(W, deps, Laws.cells(W, B.spre(W, pre, evals))), K.first_failure(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), Some{err},
                DQ.ff_pre(W, g, pre, id, deps, None{}, post, evals, o, A.pb_move(g, id, deps, None{}, None{}, pre, post, A.fx_non(g, id, None{}, lid, nl), eq), uq, hs, DQ.dep_pre(g, v, id, deps, lid, nl, H3.deps_of_input(g, id, deps, None{}, hin), F.place(pre, Nil{}), rdy)),
                hm))))

def bc_own(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +hin: {Laws.input_column(g, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}, +ran: {Laws.evaluated(W, g, evals, id) == True{} : Bool}, +pbx: Z.PB(g, id, deps, own)) -> BC(W, g, evals, id, deps):
  match own:
    case Some{+err}:
      match pbx:
        case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
          L.clash(BC(W, g, evals, id, deps), Laws.evaluated(W, g, evals, id), ran,
            E.eval_false(W, g, pre, id, deps, Some{err}, post, evals, A.pb_move(g, id, deps, Some{err}, Some{err}, pre, post, A.fx_non(g, id, Some{err}, lid, nl), eq), uq, G.stepA_calls(W, id, deps, err, evals, B.spre(W, pre, evals))))
    case None{}:
      match pbx:
        case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
          bc_ff(W, g, v, evals, id, lid, nl, deps, hin, ran, K.first_failure(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), {==}, pre, post, eq, uq, rdy, R3.stepR_shape(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))

def bc_loop(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +hin: {Laws.input_column(g, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}, +ran: {Laws.evaluated(W, g, evals, id) == True{} : Bool}, +lp: {K.on_loop(g, id) == True{} : Bool}, +pbx: Z.PB(g, id, deps, own)) -> Sigma<&2, &2, {K.on_loop(g, id) == False{} : Bool}, nl => BC(W, g, evals, id, deps)>:
  match pbx:
    case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
      L.clash(Sigma<&2, &2, {K.on_loop(g, id) == False{} : Bool}, nl => BC(W, g, evals, id, deps)>, Laws.evaluated(W, g, evals, id), ran,
        E.eval_false(W, g, pre, id, deps, Some{K.Cycle{}}, post, evals, A.pb_move(g, id, deps, own, Some{K.Cycle{}}, pre, post, A.fx_loop(g, id, own, lid, lp), eq), uq, G.stepA_calls(W, id, deps, K.Cycle{}, evals, B.spre(W, pre, evals))))

def bc_ex(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +ran: {Laws.evaluated(W, g, evals, id) == True{} : Bool}, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +hin: {Laws.input_column(g, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}) -> Sigma<&2, &2, {K.on_loop(g, id) == False{} : Bool}, nl => BC(W, g, evals, id, deps)>:
  RT.bdec(Sigma<&2, &2, {K.on_loop(g, id) == False{} : Bool}, nl => BC(W, g, evals, id, deps)>, K.on_loop(g, id),
    +lp => bc_loop(W, g, v, evals, id, lid, deps, own, hin, ran, lp, Z.plan_bundle(g, v, id, deps, own, hin)),
    +nl => Tuple{nl, bc_own(W, g, v, evals, id, lid, nl, deps, own, hin, ran, Z.plan_bundle(g, v, id, deps, own, hin))})
