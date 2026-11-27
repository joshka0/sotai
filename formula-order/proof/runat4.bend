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
import ./run1.bend as R
import ./run2.bend as R2
import ./run3.bend as R3
import ./runat1.bend as A
import ./runat2.bend as B
import ./runat3.bend as D

def eval_se(-W: Data, +g: List<&2, K.Column>, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}) -> {Laws.evaluated(W, g, evals, id) == K.has(Laws.call_ids(W, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals)))), id) : Bool}:
  Equal.trans(Bool, Laws.evaluated(W, g, evals, id), K.has(Laws.call_ids(W, Laws.calls(W, B.sfin(W, pre, id, deps, f0, post, evals))), id), K.has(Laws.call_ids(W, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals)))), id),
    Equal.trans(Bool, Laws.evaluated(W, g, evals, id), K.has(Laws.call_ids(W, List.reverse(&2, K.Call<W>, Laws.calls(W, B.sfin(W, pre, id, deps, f0, post, evals)))), id), K.has(Laws.call_ids(W, Laws.calls(W, B.sfin(W, pre, id, deps, f0, post, evals))), id),
      Equal.cong(List<&2, K.Call<W>>, Bool, w => K.has(Laws.call_ids(W, w), id), Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)), List.reverse(&2, K.Call<W>, Laws.calls(W, B.sfin(W, pre, id, deps, f0, post, evals))), B.row_calls_eq(W, g, pre, id, deps, f0, post, evals, eq)),
      A.call_rev(W, Laws.calls(W, B.sfin(W, pre, id, deps, f0, post, evals)), id)),
    R2.run_cstable(W, post, evals, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals)), id, Q.place_disj(post, id <> F.place(pre, Nil{}), id, uq, S.has_here(id, F.place(pre, Nil{}), id, N.is_eq_refl(id)))))

def not_in_pre(+pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +id: Nat, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}) -> {K.has(F.place(pre, Nil{}), id) == False{} : Bool}:
  C.unique_head(id, F.place(pre, Nil{}), Q.place_unique_tail(post, id <> F.place(pre, Nil{}), uq))

def eval_false(-W: Data, +g: List<&2, K.Column>, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +hk: {Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))) == Laws.calls(W, B.spre(W, pre, evals)) : List<&2, K.Call<W>>}) -> {Laws.evaluated(W, g, evals, id) == False{} : Bool}:
  Equal.trans(Bool, Laws.evaluated(W, g, evals, id), K.has(Laws.call_ids(W, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals)))), id), False{},
    eval_se(W, g, pre, id, deps, f0, post, evals, eq, uq),
    Equal.trans(Bool, K.has(Laws.call_ids(W, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals)))), id), K.has(Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), id), False{},
      Equal.cong(List<&2, K.Call<W>>, Bool, w => K.has(Laws.call_ids(W, w), id), Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))), Laws.calls(W, B.spre(W, pre, evals)), hk),
      RT.bdec({K.has(Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), id) == False{} : Bool}, K.has(Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), id),
        +t => L.clash({K.has(Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), id) == False{} : Bool}, K.has(F.place(pre, Nil{}), id),
          L.subst(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))), F.place(pre, Nil{}), w => {K.has(w, id) == True{} : Bool}, D.ids_pre(W, pre, evals), S.subset_has(Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))), id, A.calls_sub(W, pre, evals, K.Row{Nil{}, Nil{}}, {==}), t)),
          not_in_pre(pre, post, id, uq)),
        +n => n)))

def eval_true(-W: Data, +g: List<&2, K.Column>, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +snap: List<&2, K.Cell<W>>, +hk: {Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))) == K.Call{id, snap} <> Laws.calls(W, B.spre(W, pre, evals)) : List<&2, K.Call<W>>}) -> {Laws.evaluated(W, g, evals, id) == True{} : Bool}:
  Equal.trans(Bool, Laws.evaluated(W, g, evals, id), K.has(Laws.call_ids(W, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals)))), id), True{},
    eval_se(W, g, pre, id, deps, f0, post, evals, eq, uq),
    L.subst(List<&2, K.Call<W>>, K.Call{id, snap} <> Laws.calls(W, B.spre(W, pre, evals)), Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))), w => {K.has(Laws.call_ids(W, w), id) == True{} : Bool}, Equal.sym(List<&2, K.Call<W>>, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))), K.Call{id, snap} <> Laws.calls(W, B.spre(W, pre, evals)), hk), S.has_here(id, Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), id, N.is_eq_refl(id))))


def not_in_pre_clash(+pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +id: Nat, +d: Nat, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +hd: {K.has(F.place(pre, Nil{}), d) == True{} : Bool}, +y: {Nat.is_eq(id, d) == True{} : Bool}) -> {True{} == False{} : Bool}:
  L.clash({True{} == False{} : Bool}, K.has(F.place(pre, Nil{}), id), L.subst(Nat, d, id, w => {K.has(F.place(pre, Nil{}), w) == True{} : Bool}, Equal.sym(Nat, id, d, N.eq_of_is_eq(id, d, y)), hd), not_in_pre(pre, post, id, uq))
