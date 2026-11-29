import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./lists2.bend as M
import ./sets.bend as T
import ./card.bend as C
import ./sched4.bend as F
import ./run1.bend as R
import ./run2.bend as R2
import ./run3.bend as R3
import ./revs.bend as V
import ./revs2.bend as V2
import ./reachtab.bend as RT
import ./sched5.bend as Q
import ./runat1.bend as A1
import ./runat2.bend as B
import ./runat3.bend as D
import ./runat4.bend as E
import ./runat5.bend as G

def rev_append(-A: Data, +xs: List<&2, A>, +ys: List<&2, A>) -> {List.reverse(&2, A, List.append(&2, A, xs, ys)) == List.append(&2, A, List.reverse(&2, A, ys), List.reverse(&2, A, xs)) : List<&2, A>}:
  Equal.trans(List<&2, A>, List.reverse(&2, A, List.append(&2, A, xs, ys)), List.reverse.go(&2, A, ys, List.reverse.go(&2, A, xs, Nil{})), List.append(&2, A, List.reverse(&2, A, ys), List.reverse(&2, A, xs)),
    V.rev_go_append(A, xs, ys, Nil{}),
    M.rev_go(A, ys, List.reverse.go(&2, A, xs, Nil{})))

def snoc_assoc(-A: Data, +xs: List<&2, A>, +x: A, +ys: List<&2, A>) -> {List.append(&2, A, xs, x <> ys) == List.append(&2, A, List.append(&2, A, xs, [x]), ys) : List<&2, A>}:
  Equal.sym(List<&2, A>, List.append(&2, A, List.append(&2, A, xs, [x]), ys), List.append(&2, A, xs, x <> ys), M.append_snoc(A, xs, x, ys))

def CFrame(-W: Data, +st: K.Row<W>, +out: K.Row<W>) -> Data:
  Sigma<&2, &2, List<&2, K.Cell<W>>, y => {Laws.cells(W, out) == List.append(&2, K.Cell<W>, y, Laws.cells(W, st)) : List<&2, K.Cell<W>>}>

def KFrame(-W: Data, +st: K.Row<W>, +out: K.Row<W>) -> Data:
  Sigma<&2, &2, List<&2, K.Call<W>>, y => {Laws.calls(W, out) == List.append(&2, K.Call<W>, y, Laws.calls(W, st)) : List<&2, K.Call<W>>}>

def cframe_step(-W: Data, +id: Nat, +cells: List<&2, K.Cell<W>>, +calls: List<&2, K.Call<W>>, +st2: K.Row<W>, +fin: K.Row<W>, +sh: R.OutShape(W, id, cells, st2), +f: CFrame(W, st2, fin)) -> CFrame(W, K.Row{cells, calls}, fin):
  match sh:
    case Tuple{o, e}:
      match f:
        case Tuple{y, ey}:
          Tuple{List.append(&2, K.Cell<W>, y, [K.Cell{id, o}]),
            Equal.trans(List<&2, K.Cell<W>>, Laws.cells(W, fin), List.append(&2, K.Cell<W>, y, Laws.cells(W, st2)), List.append(&2, K.Cell<W>, List.append(&2, K.Cell<W>, y, [K.Cell{id, o}]), cells), ey,
              Equal.trans(List<&2, K.Cell<W>>, List.append(&2, K.Cell<W>, y, Laws.cells(W, st2)), List.append(&2, K.Cell<W>, y, K.Cell{id, o} <> cells), List.append(&2, K.Cell<W>, List.append(&2, K.Cell<W>, y, [K.Cell{id, o}]), cells),
                Equal.cong(List<&2, K.Cell<W>>, List<&2, K.Cell<W>>, w => List.append(&2, K.Cell<W>, y, w), Laws.cells(W, st2), K.Cell{id, o} <> cells, e),
                snoc_assoc(K.Cell<W>, y, K.Cell{id, o}, cells)))}

def cells_frame(-W: Data, +plan: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +st: K.Row<W>) -> CFrame(W, st, R.run_st(W, plan, evals, st)):
  match plan:
    case Nil{}:
      Tuple{Nil{}, {==}}
    case K.PlanColumn{+id, +deps, +fixed} <> +rest:
      match st:
        case K.Row{+cells, +calls}:
          cframe_step(W, id, cells, calls, K.step(W, id, fixed, deps, evals, cells, calls), R.run_st(W, rest, evals, K.step(W, id, fixed, deps, evals, cells, calls)), R.step_shape(W, id, fixed, deps, evals, cells, calls), cells_frame(W, rest, evals, K.step(W, id, fixed, deps, evals, cells, calls)))

def kframe_step(-W: Data, +id: Nat, +cells: List<&2, K.Cell<W>>, +calls: List<&2, K.Call<W>>, +st2: K.Row<W>, +fin: K.Row<W>, +cs: R2.CallShape(W, id, cells, calls, st2), +f: KFrame(W, st2, fin)) -> KFrame(W, K.Row{cells, calls}, fin):
  match cs:
    case Inl{e}:
      match f:
        case Tuple{y, ey}:
          Tuple{y, Equal.trans(List<&2, K.Call<W>>, Laws.calls(W, fin), List.append(&2, K.Call<W>, y, Laws.calls(W, st2)), List.append(&2, K.Call<W>, y, calls), ey, Equal.cong(List<&2, K.Call<W>>, List<&2, K.Call<W>>, w => List.append(&2, K.Call<W>, y, w), Laws.calls(W, st2), calls, e))}
    case Inr{e}:
      match f:
        case Tuple{y, ey}:
          Tuple{List.append(&2, K.Call<W>, y, [K.Call{id, List.reverse(&2, K.Cell<W>, cells)}]),
            Equal.trans(List<&2, K.Call<W>>, Laws.calls(W, fin), List.append(&2, K.Call<W>, y, Laws.calls(W, st2)), List.append(&2, K.Call<W>, List.append(&2, K.Call<W>, y, [K.Call{id, List.reverse(&2, K.Cell<W>, cells)}]), calls), ey,
              Equal.trans(List<&2, K.Call<W>>, List.append(&2, K.Call<W>, y, Laws.calls(W, st2)), List.append(&2, K.Call<W>, y, K.Call{id, List.reverse(&2, K.Cell<W>, cells)} <> calls), List.append(&2, K.Call<W>, List.append(&2, K.Call<W>, y, [K.Call{id, List.reverse(&2, K.Cell<W>, cells)}]), calls),
                Equal.cong(List<&2, K.Call<W>>, List<&2, K.Call<W>>, w => List.append(&2, K.Call<W>, y, w), Laws.calls(W, st2), K.Call{id, List.reverse(&2, K.Cell<W>, cells)} <> calls, e),
                snoc_assoc(K.Call<W>, y, K.Call{id, List.reverse(&2, K.Cell<W>, cells)}, calls)))}

def calls_frame(-W: Data, +plan: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<W>>, +st: K.Row<W>) -> KFrame(W, st, R.run_st(W, plan, evals, st)):
  match plan:
    case Nil{}:
      Tuple{Nil{}, {==}}
    case K.PlanColumn{+id, +deps, +fixed} <> +rest:
      match st:
        case K.Row{+cells, +calls}:
          kframe_step(W, id, cells, calls, K.step(W, id, fixed, deps, evals, cells, calls), R.run_st(W, rest, evals, K.step(W, id, fixed, deps, evals, cells, calls)), R2.step_cshape(W, id, fixed, deps, evals, cells, calls), calls_frame(W, rest, evals, K.step(W, id, fixed, deps, evals, cells, calls)))

def cons_hd(-A: Data, +x: A, +y: A, +xs: List<&2, A>, +ys: List<&2, A>, +e: {x <> xs == y <> ys : List<&2, A>}) -> {x == y : A}:
  Equal.cong(List<&2, A>, A, w => Maybe.default(&2, A, List.head(&2, A, w), x), x <> xs, y <> ys, e)

def cons_tl(-A: Data, +x: A, +y: A, +xs: List<&2, A>, +ys: List<&2, A>, +e: {x <> xs == y <> ys : List<&2, A>}) -> {xs == ys : List<&2, A>}:
  Equal.cong(List<&2, A>, List<&2, A>, w => List.tail(&2, A, w), x <> xs, y <> ys, e)

def csnap(-W: Data, +c: K.Call<W>) -> List<&2, K.Cell<W>>:
  match c:
    case K.Call{id, computed}:
      computed

def cid(-W: Data, +c: K.Call<W>) -> Nat:
  match c:
    case K.Call{id, computed}:
      id

def has_call_mid(-W: Data, +a: List<&2, K.Call<W>>, +b: List<&2, K.Call<W>>, +id: Nat, +s: List<&2, K.Cell<W>>) -> {K.has(Laws.call_ids(W, List.append(&2, K.Call<W>, a, K.Call{id, s} <> b)), id) == True{} : Bool}:
  match a:
    case Nil{}:
      S.has_here(id, Laws.call_ids(W, b), id, N.is_eq_refl(id))
    case K.Call{+k, +c} <> +t:
      S.has_there(k, Laws.call_ids(W, List.append(&2, K.Call<W>, t, K.Call{id, s} <> b)), id, has_call_mid(W, t, b, id, s))

def dec2(-W: Data, +a: List<&2, K.Call<W>>, +a2: List<&2, K.Call<W>>, +b: List<&2, K.Call<W>>, +b2: List<&2, K.Call<W>>, +id: Nat, +s: List<&2, K.Cell<W>>, +s2: List<&2, K.Cell<W>>, +e: {List.append(&2, K.Call<W>, a, K.Call{id, s} <> b) == List.append(&2, K.Call<W>, a2, K.Call{id, s2} <> b2) : List<&2, K.Call<W>>}, +na: {K.has(Laws.call_ids(W, a2), id) == False{} : Bool}, +u: {K.unique(Laws.call_ids(W, List.append(&2, K.Call<W>, a, K.Call{id, s} <> b))) == True{} : Bool}) -> {s == s2 : List<&2, K.Cell<W>>}:
  match a a2:
    case Nil{} Nil{}:
      Equal.cong(K.Call<W>, List<&2, K.Cell<W>>, w => csnap(W, w), K.Call{id, s}, K.Call{id, s2}, cons_hd(K.Call<W>, K.Call{id, s}, K.Call{id, s2}, b, b2, e))
    case Nil{} K.Call{+k2, +c2} <> +t2:
      L.absurd({s == s2 : List<&2, K.Cell<W>>}, L.clash({True{} == False{} : Bool}, K.has(Laws.call_ids(W, K.Call{k2, c2} <> t2), id), S.has_here(k2, Laws.call_ids(W, t2), id, N.is_eq_of_eq(k2, id, Equal.sym(Nat, id, k2, Equal.cong(K.Call<W>, Nat, w => cid(W, w), K.Call{id, s}, K.Call{k2, c2}, cons_hd(K.Call<W>, K.Call{id, s}, K.Call{k2, c2}, b, List.append(&2, K.Call<W>, t2, K.Call{id, s2} <> b2), e))))), na))
    case K.Call{+k, +c} <> +t Nil{}:
      L.absurd({s == s2 : List<&2, K.Cell<W>>}, L.clash({True{} == False{} : Bool}, K.has(Laws.call_ids(W, List.append(&2, K.Call<W>, t, K.Call{id, s} <> b)), k),
        L.subst(Nat, id, k, w => {K.has(Laws.call_ids(W, List.append(&2, K.Call<W>, t, K.Call{id, s} <> b)), w) == True{} : Bool}, Equal.sym(Nat, k, id, Equal.cong(K.Call<W>, Nat, w => cid(W, w), K.Call{k, c}, K.Call{id, s2}, cons_hd(K.Call<W>, K.Call{k, c}, K.Call{id, s2}, List.append(&2, K.Call<W>, t, K.Call{id, s} <> b), b2, e))), has_call_mid(W, t, b, id, s)),
        C.unique_head(k, Laws.call_ids(W, List.append(&2, K.Call<W>, t, K.Call{id, s} <> b)), u)))
    case K.Call{+k, +c} <> +t K.Call{+k2, +c2} <> +t2:
      dec2(W, t, t2, b, b2, id, s, s2, cons_tl(K.Call<W>, K.Call{k, c}, K.Call{k2, c2}, List.append(&2, K.Call<W>, t, K.Call{id, s} <> b), List.append(&2, K.Call<W>, t2, K.Call{id, s2} <> b2), e), C.not_has_tail(k2, Laws.call_ids(W, t2), id, na), C.unique_tail(k, Laws.call_ids(W, List.append(&2, K.Call<W>, t, K.Call{id, s} <> b)), u))

def pb_exact(-W: Data, +r: List<&2, K.Cell<W>>, +o: K.Outcome<W>, +t: List<&2, K.Cell<W>>, +id: Nat, +hn: {K.has(K.cell_ids(W, r), id) == False{} : Bool}) -> {Laws.prefix_before(W, List.append(&2, K.Cell<W>, r, K.Cell{id, o} <> t), id) == r : List<&2, K.Cell<W>>}:
  match r:
    case Nil{}:
      L.pick_t(List<&2, K.Cell<W>>, Nil{}, K.Cell{id, o} <> Laws.prefix_before(W, t, id), Nat.is_eq(id, id), N.is_eq_refl(id))
    case K.Cell{+k, +o2} <> +r2:
      Equal.trans(List<&2, K.Cell<W>>, Laws.prefix_before(W, K.Cell{k, o2} <> List.append(&2, K.Cell<W>, r2, K.Cell{id, o} <> t), id), K.Cell{k, o2} <> Laws.prefix_before(W, List.append(&2, K.Cell<W>, r2, K.Cell{id, o} <> t), id), K.Cell{k, o2} <> r2,
        L.pick_f(List<&2, K.Cell<W>>, Nil{}, K.Cell{k, o2} <> Laws.prefix_before(W, List.append(&2, K.Cell<W>, r2, K.Cell{id, o} <> t), id), Nat.is_eq(k, id), C.not_has_head(k, K.cell_ids(W, r2), id, hn)),
        Equal.cong(List<&2, K.Cell<W>>, List<&2, K.Cell<W>>, w => K.Cell{k, o2} <> w, Laws.prefix_before(W, List.append(&2, K.Cell<W>, r2, K.Cell{id, o} <> t), id), r2, pb_exact(W, r2, o, t, id, C.not_has_tail(k, K.cell_ids(W, r2), id, hn))))


def no_call_pre(-W: Data, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +id: Nat, +evals: List<&2, K.Cell<W>>, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}) -> {K.has(Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), id) == False{} : Bool}:
  RT.bdec({K.has(Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), id) == False{} : Bool}, K.has(Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), id),
    +t => L.clash({K.has(Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), id) == False{} : Bool}, K.has(F.place(pre, Nil{}), id),
      L.subst(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))), F.place(pre, Nil{}), w => {K.has(w, id) == True{} : Bool}, D.ids_pre(W, pre, evals), S.subset_has(Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))), id, A1.calls_sub(W, pre, evals, K.Row{Nil{}, Nil{}}, {==}), t)),
      E.not_in_pre(pre, post, id, uq)),
    +n => n)

def calls_row_dec(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +id: Nat, +deps: List<&2, Nat>, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, None{}} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +hk: {Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))) == K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))} <> Laws.calls(W, B.spre(W, pre, evals)) : List<&2, K.Call<W>>}, +yc: List<&2, K.Call<W>>, +kf: {Laws.calls(W, B.sfin(W, pre, id, deps, None{}, post, evals)) == List.append(&2, K.Call<W>, yc, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))) : List<&2, K.Call<W>>}) -> {Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)) == List.append(&2, K.Call<W>, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals))), K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))} <> List.reverse(&2, K.Call<W>, yc)) : List<&2, K.Call<W>>}:
  Equal.trans(List<&2, K.Call<W>>, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)), List.reverse(&2, K.Call<W>, Laws.calls(W, B.sfin(W, pre, id, deps, None{}, post, evals))), List.append(&2, K.Call<W>, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals))), K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))} <> List.reverse(&2, K.Call<W>, yc)),
    B.row_calls_eq(W, g, pre, id, deps, None{}, post, evals, eq),
    Equal.trans(List<&2, K.Call<W>>, List.reverse(&2, K.Call<W>, Laws.calls(W, B.sfin(W, pre, id, deps, None{}, post, evals))), List.reverse(&2, K.Call<W>, List.append(&2, K.Call<W>, yc, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))))), List.append(&2, K.Call<W>, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals))), K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))} <> List.reverse(&2, K.Call<W>, yc)),
      Equal.cong(List<&2, K.Call<W>>, List<&2, K.Call<W>>, w => List.reverse(&2, K.Call<W>, w), Laws.calls(W, B.sfin(W, pre, id, deps, None{}, post, evals)), List.append(&2, K.Call<W>, yc, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))), kf),
      Equal.trans(List<&2, K.Call<W>>, List.reverse(&2, K.Call<W>, List.append(&2, K.Call<W>, yc, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))))), List.append(&2, K.Call<W>, List.reverse(&2, K.Call<W>, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))), List.reverse(&2, K.Call<W>, yc)), List.append(&2, K.Call<W>, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals))), K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))} <> List.reverse(&2, K.Call<W>, yc)),
        rev_append(K.Call<W>, yc, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))),
        Equal.trans(List<&2, K.Call<W>>, List.append(&2, K.Call<W>, List.reverse(&2, K.Call<W>, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))), List.reverse(&2, K.Call<W>, yc)), List.append(&2, K.Call<W>, List.append(&2, K.Call<W>, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals))), [K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))}]), List.reverse(&2, K.Call<W>, yc)), List.append(&2, K.Call<W>, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals))), K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))} <> List.reverse(&2, K.Call<W>, yc)),
          Equal.cong(List<&2, K.Call<W>>, List<&2, K.Call<W>>, w => List.append(&2, K.Call<W>, w, List.reverse(&2, K.Call<W>, yc)), List.reverse(&2, K.Call<W>, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))), List.append(&2, K.Call<W>, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals))), [K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))}]),
            Equal.trans(List<&2, K.Call<W>>, List.reverse(&2, K.Call<W>, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))), List.reverse(&2, K.Call<W>, K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))} <> Laws.calls(W, B.spre(W, pre, evals))), List.append(&2, K.Call<W>, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals))), [K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))}]),
              Equal.cong(List<&2, K.Call<W>>, List<&2, K.Call<W>>, w => List.reverse(&2, K.Call<W>, w), Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))), K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))} <> Laws.calls(W, B.spre(W, pre, evals)), hk),
              M.rev_go(K.Call<W>, Laws.calls(W, B.spre(W, pre, evals)), [K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))}]))),
          M.append_snoc(K.Call<W>, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals))), K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))}, List.reverse(&2, K.Call<W>, yc))))))


def cells_row_dec(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +id: Nat, +deps: List<&2, Nat>, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, None{}} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +o: K.Outcome<W>, +hs: {Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))) == K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)) : List<&2, K.Cell<W>>}, +y: List<&2, K.Cell<W>>, +cf: {Laws.cells(W, B.sfin(W, pre, id, deps, None{}, post, evals)) == List.append(&2, K.Cell<W>, y, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))) : List<&2, K.Cell<W>>}) -> {Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)) == List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), K.Cell{id, o} <> List.reverse(&2, K.Cell<W>, y)) : List<&2, K.Cell<W>>}:
  Equal.trans(List<&2, K.Cell<W>>, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), List.reverse(&2, K.Cell<W>, Laws.cells(W, B.sfin(W, pre, id, deps, None{}, post, evals))), List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), K.Cell{id, o} <> List.reverse(&2, K.Cell<W>, y)),
    B.row_cells_eq(W, g, pre, id, deps, None{}, post, evals, eq),
    Equal.trans(List<&2, K.Cell<W>>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.sfin(W, pre, id, deps, None{}, post, evals))), List.reverse(&2, K.Cell<W>, List.append(&2, K.Cell<W>, y, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))))), List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), K.Cell{id, o} <> List.reverse(&2, K.Cell<W>, y)),
      Equal.cong(List<&2, K.Cell<W>>, List<&2, K.Cell<W>>, w => List.reverse(&2, K.Cell<W>, w), Laws.cells(W, B.sfin(W, pre, id, deps, None{}, post, evals)), List.append(&2, K.Cell<W>, y, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))), cf),
      Equal.trans(List<&2, K.Cell<W>>, List.reverse(&2, K.Cell<W>, List.append(&2, K.Cell<W>, y, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))))), List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))), List.reverse(&2, K.Cell<W>, y)), List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), K.Cell{id, o} <> List.reverse(&2, K.Cell<W>, y)),
        rev_append(K.Cell<W>, y, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))),
        Equal.trans(List<&2, K.Cell<W>>, List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))), List.reverse(&2, K.Cell<W>, y)), List.append(&2, K.Cell<W>, List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), [K.Cell{id, o}]), List.reverse(&2, K.Cell<W>, y)), List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), K.Cell{id, o} <> List.reverse(&2, K.Cell<W>, y)),
          Equal.cong(List<&2, K.Cell<W>>, List<&2, K.Cell<W>>, w => List.append(&2, K.Cell<W>, w, List.reverse(&2, K.Cell<W>, y)), List.reverse(&2, K.Cell<W>, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))), List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), [K.Cell{id, o}]),
            Equal.trans(List<&2, K.Cell<W>>, List.reverse(&2, K.Cell<W>, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))), List.reverse(&2, K.Cell<W>, K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals))), List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), [K.Cell{id, o}]),
              Equal.cong(List<&2, K.Cell<W>>, List<&2, K.Cell<W>>, w => List.reverse(&2, K.Cell<W>, w), Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))), K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)), hs),
              M.rev_go(K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)), [K.Cell{id, o}]))),
          M.append_snoc(K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), K.Cell{id, o}, List.reverse(&2, K.Cell<W>, y))))))

def rs_fresh(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +id: Nat, +deps: List<&2, Nat>, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, None{}} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}) -> {K.has(K.cell_ids(W, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))), id) == False{} : Bool}:
  Equal.trans(Bool, K.has(K.cell_ids(W, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))), id), K.has(List.reverse(&2, Nat, K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals)))), id), False{},
    Equal.cong(List<&2, Nat>, Bool, w => K.has(w, id), K.cell_ids(W, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))), List.reverse(&2, Nat, K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals)))), V2.cids_rev(W, Laws.cells(W, B.spre(W, pre, evals)))),
    Equal.trans(Bool, K.has(List.reverse(&2, Nat, K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals)))), id), K.has(K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))), id), False{}, V.has_rev(K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))), id),
      L.subst(List<&2, Nat>, F.place(pre, Nil{}), K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))), w => {K.has(w, id) == False{} : Bool}, Equal.sym(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))), F.place(pre, Nil{}), D.ids_pre(W, pre, evals)), E.not_in_pre(pre, post, id, uq))))


def snap_pair(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +id: Nat, +deps: List<&2, Nat>, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, None{}} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +o: K.Outcome<W>, +y: List<&2, K.Cell<W>>, +s: List<&2, K.Cell<W>>, +hsub: {K.subset(K.deps_of(g, id), F.place(pre, Nil{})) == True{} : Bool}, +se: {s == List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))) : List<&2, K.Cell<W>>}, +cd: {Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)) == List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), K.Cell{id, o} <> List.reverse(&2, K.Cell<W>, y)) : List<&2, K.Cell<W>>}, +fr: {K.has(K.cell_ids(W, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))), id) == False{} : Bool}) -> {K.subset(K.deps_of(g, id), K.cell_ids(W, s)) == True{} : Bool} & {s == Laws.prefix_before(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), id) : List<&2, K.Cell<W>>}:
  (L.subst(List<&2, K.Cell<W>>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), s, w => {K.subset(K.deps_of(g, id), K.cell_ids(W, w)) == True{} : Bool}, Equal.sym(List<&2, K.Cell<W>>, s, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), se),
      L.subst(List<&2, Nat>, List.reverse(&2, Nat, K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals)))), K.cell_ids(W, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))), w => {K.subset(K.deps_of(g, id), w) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.cell_ids(W, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))), List.reverse(&2, Nat, K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals)))), V2.cids_rev(W, Laws.cells(W, B.spre(W, pre, evals)))),
        L.subst(List<&2, Nat>, F.place(pre, Nil{}), K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))), w => {K.subset(K.deps_of(g, id), List.reverse(&2, Nat, w)) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.cell_ids(W, Laws.cells(W, B.spre(W, pre, evals))), F.place(pre, Nil{}), D.ids_pre(W, pre, evals)), V.sub_to_rev(K.deps_of(g, id), F.place(pre, Nil{}), hsub)))),
    Equal.trans(List<&2, K.Cell<W>>, s, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), Laws.prefix_before(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), id), se,
      Equal.sym(List<&2, K.Cell<W>>, Laws.prefix_before(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), id), List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))),
        Equal.trans(List<&2, K.Cell<W>>, Laws.prefix_before(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), id), Laws.prefix_before(W, List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), K.Cell{id, o} <> List.reverse(&2, K.Cell<W>, y)), id), List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))),
          Equal.cong(List<&2, K.Cell<W>>, List<&2, K.Cell<W>>, w => Laws.prefix_before(W, w, id), Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), List.append(&2, K.Cell<W>, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), K.Cell{id, o} <> List.reverse(&2, K.Cell<W>, y)), cd),
          pb_exact(W, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))), o, List.reverse(&2, K.Cell<W>, y), id, fr)))))

def snap_fin(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +id: Nat, +deps: List<&2, Nat>, +pre: List<&2, K.PlanColumn>, +post: List<&2, K.PlanColumn>, +eq: {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, None{}} <> post) : List<&2, K.PlanColumn>}, +uq: {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, +o: K.Outcome<W>, +hs: {Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))) == K.Cell{id, o} <> Laws.cells(W, B.spre(W, pre, evals)) : List<&2, K.Cell<W>>}, +hk: {Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals))) == K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))} <> Laws.calls(W, B.spre(W, pre, evals)) : List<&2, K.Call<W>>}, +y: List<&2, K.Cell<W>>, +cf: {Laws.cells(W, B.sfin(W, pre, id, deps, None{}, post, evals)) == List.append(&2, K.Cell<W>, y, Laws.cells(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))) : List<&2, K.Cell<W>>}, +yc: List<&2, K.Call<W>>, +kf: {Laws.calls(W, B.sfin(W, pre, id, deps, None{}, post, evals)) == List.append(&2, K.Call<W>, yc, Laws.calls(W, R3.stepR(W, K.PlanColumn{id, deps, None{}}, evals, B.spre(W, pre, evals)))) : List<&2, K.Call<W>>}, +s: List<&2, K.Cell<W>>, +a_: List<&2, K.Call<W>>, +b_: List<&2, K.Call<W>>, +e: {Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)) == List.append(&2, K.Call<W>, a_, K.Call{id, s} <> b_) : List<&2, K.Call<W>>}, +u: {K.unique(Laws.call_ids(W, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)))) == True{} : Bool}, +hsub: {K.subset(K.deps_of(g, id), F.place(pre, Nil{})) == True{} : Bool}) -> {K.subset(K.deps_of(g, id), K.cell_ids(W, s)) == True{} : Bool} & {s == Laws.prefix_before(W, Laws.cells(W, K.cellOutcomes(W, K.planColumns(g), evals)), id) : List<&2, K.Cell<W>>}:
  snap_pair(W, g, evals, id, deps, pre, post, eq, uq, o, y, s, hsub,
    dec2(W, a_, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals))), b_, List.reverse(&2, K.Call<W>, yc), id, s, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals))),
      Equal.trans(List<&2, K.Call<W>>, List.append(&2, K.Call<W>, a_, K.Call{id, s} <> b_), Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)), List.append(&2, K.Call<W>, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals))), K.Call{id, List.reverse(&2, K.Cell<W>, Laws.cells(W, B.spre(W, pre, evals)))} <> List.reverse(&2, K.Call<W>, yc)), Equal.sym(List<&2, K.Call<W>>, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)), List.append(&2, K.Call<W>, a_, K.Call{id, s} <> b_), e), calls_row_dec(W, g, evals, id, deps, pre, post, eq, uq, hk, yc, kf)),
      Equal.trans(Bool, K.has(Laws.call_ids(W, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals)))), id), K.has(List.reverse(&2, Nat, Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals)))), id), False{},
        Equal.cong(List<&2, Nat>, Bool, w => K.has(w, id), Laws.call_ids(W, List.reverse(&2, K.Call<W>, Laws.calls(W, B.spre(W, pre, evals)))), List.reverse(&2, Nat, Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals)))), A1.cl_ids_rev_go(W, Laws.calls(W, B.spre(W, pre, evals)), Nil{})),
        Equal.trans(Bool, K.has(List.reverse(&2, Nat, Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals)))), id), K.has(Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), id), False{}, V.has_rev(Laws.call_ids(W, Laws.calls(W, B.spre(W, pre, evals))), id), no_call_pre(W, pre, post, id, evals, uq))),
      L.subst(List<&2, K.Call<W>>, Laws.calls(W, K.cellOutcomes(W, K.planColumns(g), evals)), List.append(&2, K.Call<W>, a_, K.Call{id, s} <> b_), w => {K.unique(Laws.call_ids(W, w)) == True{} : Bool}, e, u)),
    cells_row_dec(W, g, evals, id, deps, pre, post, eq, uq, o, hs, y, cf),
    rs_fresh(W, g, evals, id, deps, pre, post, eq, uq))
