import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C
import ./graph.bend as G
import ./reachtab.bend as RT
import ./sched4.bend as F
import ./sched5.bend as Q
import ./run1.bend as R
import ./run2.bend as R2
import ./run3.bend as R3
import ./runat1.bend as A
import ./runat2.bend as B
import ./runat3.bend as D
import ./runat4.bend as E
import ./ff.bend as FF

def nsl(+ds: List<&2, Nat>, +id: Nat, +rs: List<&2, K.Reach>) -> Bool:
  match ds:
    case Nil{}:
      True{}
    case +d <> +t:
      Bool.not(K.same_loop(rs, id, d)) && nsl(t, id, rs)

def or_t_nf(a: Bool, +b: Bool, +e: {a || b == True{} : Bool}, +nb: {b == False{} : Bool}) -> {a == True{} : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      L.clash({False{} == True{} : Bool}, b, e, nb)

def ready_sub(+ds: List<&2, Nat>, +id: Nat, +rs: List<&2, K.Reach>, +st: List<&2, Nat>, +rdy: {K.ready(ds, id, rs, st) == True{} : Bool}, +ns: {nsl(ds, id, rs) == True{} : Bool}) -> {K.subset(ds, st) == True{} : Bool}:
  match ds:
    case Nil{}:
      {==}
    case +d <> +t:
      T.sub_cons(d, t, st,
        or_t_nf(K.has(st, d), K.same_loop(rs, id, d), L.and_l(K.has(st, d) || K.same_loop(rs, id, d), K.ready(t, id, rs, st), rdy), L.not_true(K.same_loop(rs, id, d), L.and_l(Bool.not(K.same_loop(rs, id, d)), nsl(t, id, rs), ns))),
        ready_sub(t, id, rs, st, L.and_r(K.has(st, d) || K.same_loop(rs, id, d), K.ready(t, id, rs, st), rdy), L.and_r(Bool.not(K.same_loop(rs, id, d)), nsl(t, id, rs), ns)))

def nsl_of(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +id: Nat, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +ds: List<&2, Nat>, +hs: {K.subset(ds, K.deps_of(g, id)) == True{} : Bool}) -> {nsl(ds, id, K.reach_table(g, g)) == True{} : Bool}:
  match ds:
    case Nil{}:
      {==}
    case +d <> +t:
      L.and_i(Bool.not(K.same_loop(K.reach_table(g, g), id, d)), nsl(t, id, K.reach_table(g, g)),
        L.not_false(K.same_loop(K.reach_table(g, g), id, d), RT.nonloop_not_same(g, v, id, d, lid, RT.dep_listed(g, v, id, d, lid, L.and_l(K.has(K.deps_of(g, id), d), K.subset(t, K.deps_of(g, id)), hs)), nl)),
        nsl_of(g, v, id, lid, nl, t, L.and_r(K.has(K.deps_of(g, id), d), K.subset(t, K.deps_of(g, id)), hs)))

# Dependencies of a column off every loop are already placed.
def dep_pre(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +id: Nat, +ds: List<&2, Nat>, +lid: {K.has(K.ids(g), id) == True{} : Bool}, +nl: {K.on_loop(g, id) == False{} : Bool}, +hd: {K.deps_of(g, id) == ds : List<&2, Nat>}, +st: List<&2, Nat>, +rdy: {K.ready(ds, id, K.reach_table(g, g), st) == True{} : Bool}) -> {K.subset(ds, st) == True{} : Bool}:
  ready_sub(ds, id, K.reach_table(g, g), st, rdy, nsl_of(g, v, id, lid, nl, ds, L.subst(List<&2, Nat>, K.deps_of(g, id), ds, w => {K.subset(w, K.deps_of(g, id)) == True{} : Bool}, hd, T.subset_refl(K.deps_of(g, id)))))

# A column placed before keeps its final lookup.
def look_at(-W: Data, +g: List<&2, K.Column>, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +o: K.Outcome<W>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +hs: {Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))) == K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)) : List<&2, K.Cell<W>>}, +d: Nat, +hd: {K.has(F.place(pre, Nil{}), d) == True{} : Bool}) -> {K.lookup(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), d) == K.lookup(W, Laws.cells(W, B.spre(W, pre, evals)), d) : Maybe<&2, K.Outcome<W>>}:
  Equal.trans(Maybe<&2, K.Outcome<W>>, K.lookup(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), d), K.lookup(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals)), d), K.lookup(W, Laws.cells(W, B.spre(W, pre, evals)), d),
    Equal.trans(Maybe<&2, K.Outcome<W>>, K.lookup(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), d), K.lookup(W, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), d), K.lookup(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals)), d),
      Equal.cong(List<&2, K.Cell<W>>, Maybe<&2, K.Outcome<W>>, w => K.lookup(W, w, d), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), List.reverse(&2, K.Cell<W>, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), B.row_cells_eq(W, g, pre, id, deps, f0, post, evals, eq)),
      R3.lookup_rev_in(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals)), Nil{}, d,
        L.subst(List<&2, Nat>, F.place(post, id <> F.place(pre, Nil{})), K.cell_ids(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), w => {K.unique(w) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), F.place(post, id <> F.place(pre, Nil{})), D.ids_fin(W, pre, id, deps, f0, post, evals, o, hs)), uq),
        L.subst(List<&2, Nat>, F.place(post, id <> F.place(pre, Nil{})), K.cell_ids(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), w => {K.has(w, d) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals))), F.place(post, id <> F.place(pre, Nil{})), D.ids_fin(W, pre, id, deps, f0, post, evals, o, hs)), A.place_mono(post, id <> F.place(pre, Nil{}), d, S.has_there(id, F.place(pre, Nil{}), d, hd))))),
    Equal.trans(Maybe<&2, K.Outcome<W>>, K.lookup(W, Laws.cells(W, B.sfin(W, pre, id, deps, f0, post, evals)), d), K.lookup(W, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))), d), K.lookup(W, Laws.cells(W, B.spre(W, pre, evals)), d),
      R2.run_lstable(W, post, evals, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals)), d, Q.place_disj(post, id <> F.place(pre, Nil{}), d, uq, S.has_there(id, F.place(pre, Nil{}), d, hd))),
      Equal.trans(Maybe<&2, K.Outcome<W>>, K.lookup(W, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))), d), K.lookup(W, K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)), d), K.lookup(W, Laws.cells(W, B.spre(W, pre, evals)), d),
        Equal.cong(List<&2, K.Cell<W>>, Maybe<&2, K.Outcome<W>>, w => K.lookup(W, w, d), Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))), K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)), hs),
        L.pick_f(Maybe<&2, K.Outcome<W>>, Some{o}, K.lookup(W, Laws.cells(W, B.spre(W, pre, evals)), d), Nat.is_eq(id, d), N.eq_dec({Nat.is_eq(id, d) == False{} : Bool}, id, d, +y => L.absurd({Nat.is_eq(id, d) == False{} : Bool}, E.not_in_pre_clash(pre, post, id, d, uq, hd, y)), +n => n)))))

def eql_of(-W: Data, +g: List<&2, K.Column>, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +o: K.Outcome<W>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +hs: {Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))) == K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)) : List<&2, K.Cell<W>>}, +ds: List<&2, Nat>, +hsub: {K.subset(ds, F.place(pre, Nil{})) == True{} : Bool}) -> FF.EqL(W, ds, Laws.cells(W, B.spre(W, pre, evals)), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))):
  match ds:
    case Nil{}:
      Unit{}
    case +d <> +t:
      Tuple{Equal.sym(Maybe<&2, K.Outcome<W>>, K.lookup(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), d), K.lookup(W, Laws.cells(W, B.spre(W, pre, evals)), d), look_at(W, g, pre, id, deps, f0, post, evals, o, eq, uq, hs, d, L.and_l(K.has(F.place(pre, Nil{}), d), K.subset(t, F.place(pre, Nil{})), hsub))),
        eql_of(W, g, pre, id, deps, f0, post, evals, o, eq, uq, hs, t, L.and_r(K.has(F.place(pre, Nil{}), d), K.subset(t, F.place(pre, Nil{})), hsub))}

def ff_pre(-W: Data, +g: List<&2, K.Column>, +pre: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +f0: Maybe<&2, K.Error>, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +o: K.Outcome<W>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, f0} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +hs: {Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, f0}, evals, B.spre(W, pre, evals))) == K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)) : List<&2, K.Cell<W>>}, +hsub: {K.subset(deps, F.place(pre, Nil{})) == True{} : Bool}) -> {K.first_failure(W, deps, Laws.cells(W, B.spre(W, pre, evals))) == K.first_failure(W, deps, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals))) : Maybe<&2, K.Error>}:
  FF.ff_congr(W, deps, Laws.cells(W, B.spre(W, pre, evals)), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), eql_of(W, g, pre, id, deps, f0, post, evals, o, eq, uq, hs, deps, hsub))
