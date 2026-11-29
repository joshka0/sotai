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
import ./sched4.bend as F
import ./sched5.bend as Q
import ./sched6.bend as Y
import ./sched7.bend as Z
import ./run1.bend as R
import ./run2.bend as R2
import ./run3.bend as R3
import ./runat1.bend as A
import ./runat2.bend as B
import ./runat3.bend as D
import ./runat4.bend as E
import ./runat5.bend as G

def tup3(-A: Data, -B: Data, -C: Data, +a: A, +a2: A, +b: B, +b2: B, +c: C, +c2: C, +ea: {a == a2 : A}, +eb: {b == b2 : B}, +ec: {c == c2 : C}) -> {(a, b, c) == (a2, b2, c2) : A & B & C}:
  L.subst(C, c, c2, w => {(a, b, c) == (a2, b2, w) : A & B & C}, ec,
    L.subst(B, b, b2, w => {(a, b, c) == (a2, w, c) : A & B & C}, eb,
      L.subst(A, a, a2, w => {(a, b, c) == (w, b, c) : A & B & C}, ea, {==})))

def pb_move(+g: List<&2, K.Column>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +f0: Maybe<&2, K.Error>, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +hfx: {Y.fx(g, id, own) == f0 : Maybe<&2, K.Error>}, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, Y.fx(g, id, own)} <> post) : List<&2, K.PlanColumn>}) -> {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post) : List<&2, K.PlanColumn>}:
  L.subst(Maybe<&2, K.Error>, Y.fx(g, id, own), f0, w => {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, w} <> post) : List<&2, K.PlanColumn>}, hfx, eq)

def fx_loop(+g: List<&2, K.Column>, +id: Nat, +own: Maybe<&2, K.Error>, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +lp: {K.on_loop(g, id) == True{} : Bool}) -> {Y.fx(g, id, own) == Some{K.Cycle{}} : Maybe<&2, K.Error>}:
  L.bpick_t(Maybe<&2, K.Error>, Some{K.Cycle{}}, own, K.reaches(K.reach_table(g, g), id, id), Equal.trans(Bool, K.reaches(K.reach_table(g, g), id, id), K.on_loop(g, id), True{}, RT.loop_reaches(g, id, lid), lp))

def fx_non(+g: List<&2, K.Column>, +id: Nat, +own: Maybe<&2, K.Error>, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}) -> {Y.fx(g, id, own) == own : Maybe<&2, K.Error>}:
  L.bpick_f(Maybe<&2, K.Error>, Some{K.Cycle{}}, own, K.reaches(K.reach_table(g, g), id, id), Equal.trans(Bool, K.reaches(K.reach_table(g, g), id, id), K.on_loop(g, id), False{}, RT.loop_reaches(g, id, lid), nl))

def pb_eq(-W: Data, +g: List<&2, K.Column>, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}) -> {Laws.planned_column(K.planColumns(g), id) == Some{K.PlanColumn{id, deps, f0}} : Maybe<&2, K.PlanColumn>}:
  Equal.trans(Maybe<&2, K.PlanColumn>, Laws.planned_column(K.planColumns(g), id), Laws.planned_column(List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post), id), Some{K.PlanColumn{id, deps, f0}},
    Equal.cong(List<&2, K.PlanColumn>, Maybe<&2, K.PlanColumn>, w => Laws.planned_column(w, id), K.planColumns(g), List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post), eq),
    G.planned_append(pre, post, id, deps, f0, G.pre_not_has(pre, post, id, uq)))

def tup2(-A: Data, -B: Data, +a: A, +a2: A, +b: B, +b2: B, +ea: {a == a2 : A}, +eb: {b == b2 : B}) -> {(a, b) == (a2, b2) : A & B}:
  L.subst(B, b, b2, w => {(a, b) == (a2, w) : A & B}, eb,
    L.subst(A, a, a2, w => {(a, b) == (w, b) : A & B}, ea, {==}))

def loop_a(-W: Data, +g: List<&2, K.Column>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +evals: List<&2, K.Cell<W>>, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +lp: {K.on_loop(g, id) == True{} : Bool}, +pbx: Z.PB(g, id, deps, own)) -> {(Laws.planned_column(K.planColumns(g), id), Laws.result(W, g, evals, id), Laws.evaluated(W, g, evals, id)) == (Some{K.PlanColumn{id, deps, Some{K.Cycle{}}}}, Some{K.Failed{K.Cycle{}}}, False{}) : Maybe<&2, K.PlanColumn> & Maybe<&2, K.Outcome<W>> & Bool}:
  match pbx:
    case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
      tup3(Maybe<&2, K.PlanColumn>, Maybe<&2, K.Outcome<W>>, Bool, Laws.planned_column(K.planColumns(g), id), Some{K.PlanColumn{id, deps, Some{K.Cycle{}}}}, Laws.result(W, g, evals, id), Some{K.Failed{K.Cycle{}}}, Laws.evaluated(W, g, evals, id), False{},
        pb_eq(W, g, pre, id, deps, Some{K.Cycle{}}, post, pb_move(g, id, deps, own, Some{K.Cycle{}}, pre, post, fx_loop(g, id, own, lid, lp), eq), uq),
        D.result_at(W, g, pre, id, deps, Some{K.Cycle{}}, post, evals, K.Failed{K.Cycle{}}, pb_move(g, id, deps, own, Some{K.Cycle{}}, pre, post, fx_loop(g, id, own, lid, lp), eq), uq, G.stepA_cells(W, id, deps, K.Cycle{}, evals, B.spre(W, pre, evals))),
        E.eval_false(W, g, pre, id, deps, Some{K.Cycle{}}, post, evals, pb_move(g, id, deps, own, Some{K.Cycle{}}, pre, post, fx_loop(g, id, own, lid, lp), eq), uq, G.stepA_calls(W, id, deps, K.Cycle{}, evals, B.spre(W, pre, evals))))

def loop_top(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +listed: {Laws.input_column(g, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}, +lp: {K.on_loop(g, id) == True{} : Bool}) -> {(Laws.planned_column(K.planColumns(g), id), Laws.result(W, g, evals, id), Laws.evaluated(W, g, evals, id)) == (Some{K.PlanColumn{id, deps, Some{K.Cycle{}}}}, Some{K.Failed{K.Cycle{}}}, False{}) : Maybe<&2, K.PlanColumn> & Maybe<&2, K.Outcome<W>> & Bool}:
  loop_a(W, g, id, deps, own, evals, Z.input_in(g, id, deps, own, listed), lp, Z.plan_bundle(g, v, id, deps, own, listed))

def Laws.loop_columns_are_cycle(V, graph, valid, evals, outcomes_valid, id, deps, own, listed, loop):
  loop_top(V, graph, valid, evals, id, deps, own, listed, loop)

def nonloop_a(+g: List<&2, K.Column>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +pbx: Z.PB(g, id, deps, own)) -> {Laws.planned_column(K.planColumns(g), id) == Some{K.PlanColumn{id, deps, own}} : Maybe<&2, K.PlanColumn>}:
  match pbx:
    case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
      pb_eq(Unit, g, pre, id, deps, own, post, pb_move(g, id, deps, own, own, pre, post, fx_non(g, id, own, lid, nl), eq), uq)

def nonloop_top(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +listed: {Laws.input_column(g, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}, +nl: {K.on_loop(g, id) == False{} : Bool}) -> {Laws.planned_column(K.planColumns(g), id) == Some{K.PlanColumn{id, deps, own}} : Maybe<&2, K.PlanColumn>}:
  nonloop_a(g, id, deps, own, Z.input_in(g, id, deps, own, listed), nl, Z.plan_bundle(g, v, id, deps, own, listed))

def Laws.nonloop_plan_keeps_own_error(graph, valid, id, deps, own, listed, no_loop):
  nonloop_top(graph, valid, id, deps, own, listed, no_loop)

def own_a(-W: Data, +g: List<&2, K.Column>, +id: Nat, +deps: List<&2, Nat>, +error: K.Error, +evals: List<&2, K.Cell<W>>, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +pbx: Z.PB(g, id, deps, Some{error})) -> {(Laws.result(W, g, evals, id), Laws.evaluated(W, g, evals, id)) == (Some{K.Failed{error}}, False{}) : Maybe<&2, K.Outcome<W>> & Bool}:
  match pbx:
    case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, rdy}}}}:
      tup2(Maybe<&2, K.Outcome<W>>, Bool, Laws.result(W, g, evals, id), Some{K.Failed{error}}, Laws.evaluated(W, g, evals, id), False{},
        D.result_at(W, g, pre, id, deps, Some{error}, post, evals, K.Failed{error}, pb_move(g, id, deps, Some{error}, Some{error}, pre, post, fx_non(g, id, Some{error}, lid, nl), eq), uq, G.stepA_cells(W, id, deps, error, evals, B.spre(W, pre, evals))),
        E.eval_false(W, g, pre, id, deps, Some{error}, post, evals, pb_move(g, id, deps, Some{error}, Some{error}, pre, post, fx_non(g, id, Some{error}, lid, nl), eq), uq, G.stepA_calls(W, id, deps, error, evals, B.spre(W, pre, evals))))

def own_top(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +deps: List<&2, Nat>, +error: K.Error, +listed: {Laws.input_column(g, id) == Some{K.Column{id, deps, Some{error}}} : Maybe<&2, K.Column>}, +nl: {K.on_loop(g, id) == False{} : Bool}) -> {(Laws.result(W, g, evals, id), Laws.evaluated(W, g, evals, id)) == (Some{K.Failed{error}}, False{}) : Maybe<&2, K.Outcome<W>> & Bool}:
  own_a(W, g, id, deps, error, evals, Z.input_in(g, id, deps, Some{error}, listed), nl, Z.plan_bundle(g, v, id, deps, Some{error}, listed))

def Laws.own_error_wins_off_loop(V, graph, valid, evals, outcomes_valid, id, deps, error, listed, no_loop):
  own_top(V, graph, valid, evals, id, deps, error, listed, no_loop)
