import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C
import ./sched3.bend as H3
import ./sched4.bend as F
import ./sched7.bend as Z
import ./run1.bend as R
import ./run3.bend as R3
import ./runat1.bend as A1
import ./runat2.bend as B
import ./runat5.bend as G
import ./revs2.bend as V2
import ./dep.bend as DP
import ./dep2.bend as DQ
import ./lawsD.bend as LD
import ./lawsG.bend as LG
import ./lawsH.bend as LH
import ./law-once.bend as O

def id_listed2(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +p3: O.PF3(g, Laws.plan_ids(K.planColumns(g))), +h: {K.has(Laws.plan_ids(K.planColumns(g)), id) == True{} : Bool}) -> {K.has(K.ids(g), id) == True{} : Bool}:
  match p3:
    case Tuple{u, Tuple{a, b}}:
      S.subset_has(Laws.plan_ids(K.planColumns(g)), K.ids(g), id, b, h)

def id_listed(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +ran: {Laws.evaluated(W, g, evals, id) == True{} : Bool}) -> {K.has(K.ids(g), id) == True{} : Bool}:
  id_listed2(W, g, v, evals, id, O.plan_facts(g, v),
    L.or_cases({K.has(Laws.plan_ids(K.planColumns(g)), id) == True{} : Bool}, K.has(Laws.plan_ids(K.planColumns(g)), id), K.has(Nil{}, id),
      Z.place_has(K.planColumns(g), Nil{}, id,
        L.subst(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))), F.place(K.planColumns(g), Nil{}), w => {K.has(w, id) == True{} : Bool}, R.run_ids(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}),
          S.subset_has(Laws.call_ids(W, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))), K.cell_ids(W, Laws.cells(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))), id, A1.calls_sub(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}, {==}),
            Equal.trans(Bool, K.has(Laws.call_ids(W, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))), id), K.has(Laws.call_ids(W, List.reverse(&2, K.Call<W>, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})))), id), True{},
              Equal.sym(Bool, K.has(Laws.call_ids(W, List.reverse(&2, K.Call<W>, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})))), id), K.has(Laws.call_ids(W, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))), id), A1.call_rev(W, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})), id)),
              Equal.trans(Bool, K.has(Laws.call_ids(W, List.reverse(&2, K.Call<W>, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})))), id), K.has(Laws.call_ids(W, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals))), id), True{},
                Equal.cong(List<&2, K.Call<W>>, Bool, w => K.has(Laws.call_ids(W, w), id), List.reverse(&2, K.Call<W>, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))), Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)),
                  Equal.sym(List<&2, K.Call<W>>, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)), List.reverse(&2, K.Call<W>, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))),
                    Equal.trans(List<&2, K.Call<W>>, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)), Laws.calls(W, R.rev_row(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))), List.reverse(&2, K.Call<W>, Laws.calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))),
                      Equal.cong(K.Row<W>, List<&2, K.Call<W>>, w => Laws.calls(W, w), K.cellOutcomes(W, K.planColumns(g), evals), R.rev_row(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})), R.run_eq(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}})),
                      R3.rev_calls(W, R.run_st(W, K.planColumns(g), evals, K.Row{Nil{}, Nil{}}))))),
                ran))))),
      +l => l,
      +r => L.absurd_ft({K.has(Laws.plan_ids(K.planColumns(g)), id) == True{} : Bool}, r)))


def snap_b(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +id: Nat, +deps: List<&2, Nat>, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, None{}} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +o: K.Outcome<W>, +hs: {Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))) == K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)) : List<&2, K.Cell<W>>}, +ffS: {K.first_failure(W, deps, Laws.cells(W, B.spre(W, pre, evals))) == None{} : Maybe<&2, K.Error>}, +hsub: {K.subset(K.deps_of(g, id), F.place(pre, Nil{})) == True{} : Bool}, +s: List<&2, K.Cell<W>>, +a_: List<&2, K.Call<W>>, +b_: List<&2, K.Call<W>>, +e: {Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)) == List.append(&2, K.Call<W>, a_, K.Call{id, s} <> b_) : List<&2, K.Call<W>>}, +u: {K.unique(Laws.call_ids(W, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)))) == True{} : Bool}, +cfr: LH.CFrame(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)), B.sfin(W, pre, id, deps, None{}, post, evals)), +kfr: LH.KFrame(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)), B.sfin(W, pre, id, deps, None{}, post, evals))) -> {K.subset(K.deps_of(g, id), K.cell_ids(W, s)) == True{} : Bool} & {s == Laws.prefix_before(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), id) : List<&2, K.Cell<W>>}:
  match cfr:
    case Tuple{y, cf}:
      match kfr:
        case Tuple{yc, kf}:
          LH.snap_fin(W, g, evals, id, deps, pre, post, eq, uq, o, hs, G.stepC_calls(W, id, deps, evals, B.spre(W, pre, evals), ffS), y, cf, yc, kf, s, a_, b_, e, u, hsub)

def snap_a(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +deps: List<&2, Nat>, +hdeps: {K.deps_of(g, id) == deps : List<&2, Nat>}, +bcx: LG.BC(W, g, evals, id, deps), +s: List<&2, K.Cell<W>>, +a_: List<&2, K.Call<W>>, +b_: List<&2, K.Call<W>>, +e: {Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)) == List.append(&2, K.Call<W>, a_, K.Call{id, s} <> b_) : List<&2, K.Call<W>>}, +u: {K.unique(Laws.call_ids(W, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)))) == True{} : Bool}) -> {K.subset(K.deps_of(g, id), K.cell_ids(W, s)) == True{} : Bool} & {s == Laws.prefix_before(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), id) : List<&2, K.Cell<W>>}:
  match bcx:
    case Tuple{pre, Tuple{post, Tuple{eq, Tuple{uq, Tuple{rd, Tuple{o, Tuple{hs, ffS}}}}}}}:
      snap_b(W, g, evals, id, deps, pre, post, eq, uq, o, hs, ffS,
        L.subst(List<&2, Nat>, deps, K.deps_of(g, id), w => {K.subset(w, F.place(pre, Nil{})) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.deps_of(g, id), deps, hdeps), DQ.dep_pre(g, v, id, deps, lid, nl, hdeps, F.place(pre, Nil{}), rd)),
        s, a_, b_, e, u, LH.cells_frame(W, post, evals, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))), LH.calls_frame(W, post, evals, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))))

def snap_c(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +deps: List<&2, Nat>, +hdeps: {K.deps_of(g, id) == deps : List<&2, Nat>}, +bcx: Sigma<&2, &2, {K.on_loop(g, id) == False{} : Bool}, nl => LG.BC(W, g, evals, id, deps)>, +s: List<&2, K.Cell<W>>, +a_: List<&2, K.Call<W>>, +b_: List<&2, K.Call<W>>, +e: {Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)) == List.append(&2, K.Call<W>, a_, K.Call{id, s} <> b_) : List<&2, K.Call<W>>}, +u: {K.unique(Laws.call_ids(W, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)))) == True{} : Bool}) -> {K.subset(K.deps_of(g, id), K.cell_ids(W, s)) == True{} : Bool} & {s == Laws.prefix_before(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), id) : List<&2, K.Cell<W>>}:
  match bcx:
    case Tuple{nl, bc}:
      snap_a(W, g, v, evals, id, lid, nl, deps, hdeps, bc, s, a_, b_, e, u)

def snap_ex(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +ran: {Laws.evaluated(W, g, evals, id) == True{} : Bool}, +s: List<&2, K.Cell<W>>, +a_: List<&2, K.Call<W>>, +b_: List<&2, K.Call<W>>, +e: {Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)) == List.append(&2, K.Call<W>, a_, K.Call{id, s} <> b_) : List<&2, K.Call<W>>}, +u: {K.unique(Laws.call_ids(W, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)))) == True{} : Bool}, +ex: Sigma<&2, &2, List<&2, Nat>, d => Sigma<&2, &2, Maybe<&2, K.Error>, o => {Laws.input_column(g, id) == Some{K.Column{id, d, o}} : Maybe<&2, K.Column>}>>) -> {K.subset(K.deps_of(g, id), K.cell_ids(W, s)) == True{} : Bool} & {s == Laws.prefix_before(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), id) : List<&2, K.Cell<W>>}:
  match ex:
    case Tuple{deps, Tuple{own, hin}}:
      snap_c(W, g, v, evals, id, lid, deps, H3.deps_of_input(g, id, deps, own, hin), LG.bc_ex(W, g, v, evals, id, lid, ran, deps, own, hin), s, a_, b_, e, u)

def snap_ran(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +id: Nat, +s: List<&2, K.Cell<W>>, +a_: List<&2, K.Call<W>>, +b_: List<&2, K.Call<W>>, +e: {Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)) == List.append(&2, K.Call<W>, a_, K.Call{id, s} <> b_) : List<&2, K.Call<W>>}) -> {Laws.evaluated(W, g, evals, id) == True{} : Bool}:
  L.subst(List<&2, K.Call<W>>, List.append(&2, K.Call<W>, a_, K.Call{id, s} <> b_), Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)), w => {K.has(Laws.call_ids(W, w), id) == True{} : Bool}, Equal.sym(List<&2, K.Call<W>>, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)), List.append(&2, K.Call<W>, a_, K.Call{id, s} <> b_), e), LH.has_call_mid(W, a_, b_, id, s))

def snap_top(-W: Data, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +evals: List<&2, K.Cell<W>>, +id: Nat, +s: List<&2, K.Cell<W>>, +a_: List<&2, K.Call<W>>, +b_: List<&2, K.Call<W>>, +e: {Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)) == List.append(&2, K.Call<W>, a_, K.Call{id, s} <> b_) : List<&2, K.Call<W>>}) -> {K.subset(K.deps_of(g, id), K.cell_ids(W, s)) == True{} : Bool} & {s == Laws.prefix_before(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), id) : List<&2, K.Cell<W>>}:
  snap_ex(W, g, v, evals, id, id_listed(W, g, v, evals, id, snap_ran(W, g, evals, id, s, a_, b_, e)), snap_ran(W, g, evals, id, s, a_, b_, e), s, a_, b_, e, LD.calls_unique(W, g, evals, LD.plan_unique(g, v)), DP.input_of_ids(g, id, id_listed(W, g, v, evals, id, snap_ran(W, g, evals, id, s, a_, b_, e))))

def Laws.evaluation_reads_only_computed_dependencies(V, graph, valid, evals, outcomes_valid, id, snapshot, earlier_calls, later_calls, call_recorded):
  snap_top(V, graph, valid, evals, id, snapshot, earlier_calls, later_calls, call_recorded)
