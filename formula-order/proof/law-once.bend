import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./sched4.bend as F
import ./sched7.bend as Z
import ./revs.bend as V
import ./revs2.bend as V2

def PF3(+g: List<&2, K.Column>, +pids: List<&2, Nat>) -> Data:
  Sigma<&2, &2, {K.unique(pids) == True{} : Bool}, a => Sigma<&2, &2, {K.subset(K.ids(g), pids) == True{} : Bool}, b => {K.subset(pids, K.ids(g)) == True{} : Bool}>>

def plan_facts2(+g: List<&2, K.Column>, +sf: F.SF(g, Z.plan_of(g), Nil{})) -> PF3(g, Laws.plan_ids(Z.plan_of(g))):
  match sf:
    case Tuple{a, Tuple{b, Tuple{c, o}}}:
      Tuple{
        L.subst(List<&2, Nat>, List.reverse(&2, Nat, List.reverse(&2, Nat, Laws.plan_ids(Z.plan_of(g)))), Laws.plan_ids(Z.plan_of(g)), w => {K.unique(w) == True{} : Bool}, V.rev_rev(Nat, Laws.plan_ids(Z.plan_of(g))),
          V.unique_rev(List.reverse(&2, Nat, Laws.plan_ids(Z.plan_of(g))), L.subst(List<&2, Nat>, F.place(Z.plan_of(g), Nil{}), List.reverse(&2, Nat, Laws.plan_ids(Z.plan_of(g))), w => {K.unique(w) == True{} : Bool}, V2.place_nil(Z.plan_of(g)), a))),
        Tuple{V.sub_from_rev(K.ids(g), Laws.plan_ids(Z.plan_of(g)), L.subst(List<&2, Nat>, F.place(Z.plan_of(g), Nil{}), List.reverse(&2, Nat, Laws.plan_ids(Z.plan_of(g))), w => {K.subset(K.ids(g), w) == True{} : Bool}, V2.place_nil(Z.plan_of(g)), c)),
          T.subset_trans(Laws.plan_ids(Z.plan_of(g)), List.reverse(&2, Nat, Laws.plan_ids(Z.plan_of(g))), K.ids(g), V.sub_to_rev(Laws.plan_ids(Z.plan_of(g)), Laws.plan_ids(Z.plan_of(g)), T.subset_refl(Laws.plan_ids(Z.plan_of(g)))), L.subst(List<&2, Nat>, F.place(Z.plan_of(g), Nil{}), List.reverse(&2, Nat, Laws.plan_ids(Z.plan_of(g))), w => {K.subset(w, K.ids(g)) == True{} : Bool}, V2.place_nil(Z.plan_of(g)), b))}}

def conj6(+u: Bool, +a: Bool, +b: Bool, +x: Bool, +y: Bool, +z: Bool, +hu: {u == True{} : Bool}, +ha: {a == True{} : Bool}, +hb: {b == True{} : Bool}, +hx: {x == True{} : Bool}, +hy: {y == True{} : Bool}, +hz: {z == True{} : Bool}) -> {u && a && b && x && y && z == True{} : Bool}:
  L.and_i(u && a && b && x && y, z, L.and_i(u && a && b && x, y, L.and_i(u && a && b, x, L.and_i(u && a, b, L.and_i(u, a, hu, ha), hb), hx), hy), hz)

def plan_facts(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}) -> PF3(g, Laws.plan_ids(K.planColumns(g))):
  L.subst(List<&2, K.PlanColumn>, Z.plan_of(g), K.planColumns(g), w => PF3(g, Laws.plan_ids(w)), Equal.sym(List<&2, K.PlanColumn>, K.planColumns(g), Z.plan_of(g), Z.plan_eq(g)), plan_facts2(g, Z.plan_sf(g, v)))

def once_aux(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +p3: PF3(g, Laws.plan_ids(K.planColumns(g)))) -> {K.unique(Laws.plan_ids(K.planColumns(g))) && K.subset(K.ids(g), Laws.plan_ids(K.planColumns(g))) && K.subset(Laws.plan_ids(K.planColumns(g)), K.ids(g)) && K.unique(K.cell_ids(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)))) && K.subset(K.ids(g), K.cell_ids(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)))) && K.subset(K.cell_ids(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), K.ids(g)) == True{} : Bool}:
  match p3:
    case Tuple{u, Tuple{a, b}}:
      L.subst(List<&2, Nat>, Laws.plan_ids(K.planColumns(g)), K.cell_ids(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), w => {K.unique(Laws.plan_ids(K.planColumns(g))) && K.subset(K.ids(g), Laws.plan_ids(K.planColumns(g))) && K.subset(Laws.plan_ids(K.planColumns(g)), K.ids(g)) && K.unique(w) && K.subset(K.ids(g), w) && K.subset(w, K.ids(g)) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))), Laws.plan_ids(K.planColumns(g)), V2.row_ids(W, K.planColumns(g), evals)),
        conj6(K.unique(Laws.plan_ids(K.planColumns(g))), K.subset(K.ids(g), Laws.plan_ids(K.planColumns(g))), K.subset(Laws.plan_ids(K.planColumns(g)), K.ids(g)), K.unique(Laws.plan_ids(K.planColumns(g))), K.subset(K.ids(g), Laws.plan_ids(K.planColumns(g))), K.subset(Laws.plan_ids(K.planColumns(g)), K.ids(g)), u, a, b, u, a, b))

def Laws.every_column_exactly_once(V, graph, valid, evals, outcomes_valid):
  once_aux(V, graph, evals, plan_facts(graph, valid))
