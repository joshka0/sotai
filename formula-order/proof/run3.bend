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
import ./sched4.bend as F
import ./run1.bend as R
import ./run2.bend as R2
import ./sched5.bend as Q

def stepR(-V: Data, +e: K.PlanColumn, +evals: List<&2, K.Cell<V>>, +st: K.Row<V>) -> K.Row<V>:
  match e:
    case K.PlanColumn{+id, +deps, +fixed}:
      match st:
        case K.Row{+cells, +calls}:
          K.step(V, id, fixed, deps, evals, cells, calls)

def run_cons(-V: Data, +e: K.PlanColumn, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<V>>, +st: K.Row<V>) -> {R.run_st(V, e <> post, evals, st) == R.run_st(V, post, evals, stepR(V, e, evals, st)) : K.Row<V>}:
  match e:
    case K.PlanColumn{+id, +deps, +fixed}:
      match st:
        case K.Row{+cells, +calls}:
          {==}

def run_append(-V: Data, +pre: List<&2, K.PlanColumn>, +k: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<V>>, +st: K.Row<V>) -> {R.run_st(V, List.append(&2, K.PlanColumn, pre, k), evals, st) == R.run_st(V, k, evals, R.run_st(V, pre, evals, st)) : K.Row<V>}:
  match pre:
    case Nil{}:
      {==}
    case K.PlanColumn{+id, +deps, +fixed} <> +rest:
      match st:
        case K.Row{+cells, +calls}:
          run_append(V, rest, k, evals, K.step(V, id, fixed, deps, evals, cells, calls))

def split_fin(-V: Data, +pre: List<&2, K.PlanColumn>, +e: K.PlanColumn, +post: List<&2, K.PlanColumn>, +evals: List<&2, K.Cell<V>>, +st: K.Row<V>) -> {R.run_st(V, List.append(&2, K.PlanColumn, pre, e <> post), evals, st) == R.run_st(V, post, evals, stepR(V, e, evals, R.run_st(V, pre, evals, st))) : K.Row<V>}:
  Equal.trans(K.Row<V>, R.run_st(V, List.append(&2, K.PlanColumn, pre, e <> post), evals, st), R.run_st(V, e <> post, evals, R.run_st(V, pre, evals, st)), R.run_st(V, post, evals, stepR(V, e, evals, R.run_st(V, pre, evals, st))), run_append(V, pre, e <> post, evals, st), run_cons(V, e, post, evals, R.run_st(V, pre, evals, st)))

def stepR_shape(-V: Data, +e: K.PlanColumn, +evals: List<&2, K.Cell<V>>, +st: K.Row<V>) -> R.OutShape(V, Q.pcid(e), Laws.cells(V, st), stepR(V, e, evals, st)):
  match e:
    case K.PlanColumn{+id, +deps, +fixed}:
      match st:
        case K.Row{+cells, +calls}:
          R.step_shape(V, id, fixed, deps, evals, cells, calls)

def stepR_cshape(-V: Data, +e: K.PlanColumn, +evals: List<&2, K.Cell<V>>, +st: K.Row<V>) -> R2.CallShape(V, Q.pcid(e), Laws.cells(V, st), Laws.calls(V, st), stepR(V, e, evals, st)):
  match e:
    case K.PlanColumn{+id, +deps, +fixed}:
      match st:
        case K.Row{+cells, +calls}:
          R2.step_cshape(V, id, fixed, deps, evals, cells, calls)

def rev_cells(-V: Data, +st: K.Row<V>) -> {Laws.cells(V, R.rev_row(V, st)) == List.reverse(&2, K.Cell<V>, Laws.cells(V, st)) : List<&2, K.Cell<V>>}:
  match st:
    case K.Row{+cells, +calls}:
      {==}

def rev_calls(-V: Data, +st: K.Row<V>) -> {Laws.calls(V, R.rev_row(V, st)) == List.reverse(&2, K.Call<V>, Laws.calls(V, st)) : List<&2, K.Call<V>>}:
  match st:
    case K.Row{+cells, +calls}:
      {==}

# Lookup survives reversal when the ids are unique.
def lookup_rev_out(-V: Data, +xs: List<&2, K.Cell<V>>, +acc: List<&2, K.Cell<V>>, +id: Nat, +hid: {K.has(K.cell_ids(V, xs), id) == False{} : Bool}) -> {K.lookup(V, List.reverse.go(&2, K.Cell<V>, xs, acc), id) == K.lookup(V, acc, id) : Maybe<&2, K.Outcome<V>>}:
  match xs:
    case Nil{}:
      {==}
    case K.Cell{+k, +o} <> +t:
      Equal.trans(Maybe<&2, K.Outcome<V>>, K.lookup(V, List.reverse.go(&2, K.Cell<V>, t, K.Cell{k, o} <> acc), id), K.lookup(V, K.Cell{k, o} <> acc, id), K.lookup(V, acc, id),
        lookup_rev_out(V, t, K.Cell{k, o} <> acc, id, C.not_has_tail(k, K.cell_ids(V, t), id, hid)),
        L.pick_f(Maybe<&2, K.Outcome<V>>, Some{o}, K.lookup(V, acc, id), Nat.is_eq(k, id), C.not_has_head(k, K.cell_ids(V, t), id, hid)))

def lookup_rev_in(-V: Data, +xs: List<&2, K.Cell<V>>, +acc: List<&2, K.Cell<V>>, +id: Nat, +u: {K.unique(K.cell_ids(V, xs)) == True{} : Bool}, +hid: {K.has(K.cell_ids(V, xs), id) == True{} : Bool}) -> {K.lookup(V, List.reverse.go(&2, K.Cell<V>, xs, acc), id) == K.lookup(V, xs, id) : Maybe<&2, K.Outcome<V>>}:
  match xs:
    case Nil{}:
      L.absurd_ft({K.lookup(V, List.reverse.go(&2, K.Cell<V>, Nil{}, acc), id) == K.lookup(V, Nil{}, id) : Maybe<&2, K.Outcome<V>>}, hid)
    case K.Cell{+k, +o} <> +t:
      N.eq_dec({K.lookup(V, List.reverse.go(&2, K.Cell<V>, K.Cell{k, o} <> t, acc), id) == K.lookup(V, K.Cell{k, o} <> t, id) : Maybe<&2, K.Outcome<V>>}, k, id,
        +y => Equal.trans(Maybe<&2, K.Outcome<V>>, K.lookup(V, List.reverse.go(&2, K.Cell<V>, t, K.Cell{k, o} <> acc), id), K.lookup(V, K.Cell{k, o} <> acc, id), K.lookup(V, K.Cell{k, o} <> t, id),
          lookup_rev_out(V, t, K.Cell{k, o} <> acc, id, L.subst(Nat, k, id, w => {K.has(K.cell_ids(V, t), w) == False{} : Bool}, N.eq_of_is_eq(k, id, y), C.unique_head(k, K.cell_ids(V, t), u))),
          Equal.trans(Maybe<&2, K.Outcome<V>>, K.lookup(V, K.Cell{k, o} <> acc, id), Some{o}, K.lookup(V, K.Cell{k, o} <> t, id), L.pick_t(Maybe<&2, K.Outcome<V>>, Some{o}, K.lookup(V, acc, id), Nat.is_eq(k, id), y), Equal.sym(Maybe<&2, K.Outcome<V>>, K.lookup(V, K.Cell{k, o} <> t, id), Some{o}, L.pick_t(Maybe<&2, K.Outcome<V>>, Some{o}, K.lookup(V, t, id), Nat.is_eq(k, id), y)))),
        +n => Equal.trans(Maybe<&2, K.Outcome<V>>, K.lookup(V, List.reverse.go(&2, K.Cell<V>, t, K.Cell{k, o} <> acc), id), K.lookup(V, t, id), K.lookup(V, K.Cell{k, o} <> t, id),
          lookup_rev_in(V, t, K.Cell{k, o} <> acc, id, C.unique_tail(k, K.cell_ids(V, t), u), S.has_split_tail(k, K.cell_ids(V, t), id, n, hid)),
          Equal.sym(Maybe<&2, K.Outcome<V>>, K.lookup(V, K.Cell{k, o} <> t, id), K.lookup(V, t, id), L.pick_f(Maybe<&2, K.Outcome<V>>, Some{o}, K.lookup(V, t, id), Nat.is_eq(k, id), n))))
