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
import ./sched2.bend as D2
import ./sched3.bend as H3
import ./sched4.bend as F
import ./sched5.bend as Q
import ./sched7.bend as Z

def input_of_ids_tail(+kid: Nat, +kd: List<&2, Nat>, +ko: Maybe<&2, K.Error>, +rest: List<&2, K.Column>, +id: Nat, +n: {Nat.is_eq(kid, id) == False{} : Bool}, +r: Sigma<&2, &2, List<&2, Nat>, d => Sigma<&2, &2, Maybe<&2, K.Error>, o => {Laws.input_column(rest, id) == Some{K.Column{id, d, o}} : Maybe<&2, K.Column>}>>) -> Sigma<&2, &2, List<&2, Nat>, d => Sigma<&2, &2, Maybe<&2, K.Error>, o => {Laws.input_column(K.Column{kid, kd, ko} <> rest, id) == Some{K.Column{id, d, o}} : Maybe<&2, K.Column>}>>:
  match r:
    case Tuple{d, Tuple{o, e}}:
      Tuple{d, Tuple{o, Equal.trans(Maybe<&2, K.Column>, Laws.input_column(K.Column{kid, kd, ko} <> rest, id), Laws.input_column(rest, id), Some{K.Column{id, d, o}}, L.pick_f(Maybe<&2, K.Column>, Some{K.Column{kid, kd, ko}}, Laws.input_column(rest, id), Nat.is_eq(kid, id), n), e)}}

def input_of_ids(+xs: List<&2, K.Column>, +id: Nat, +h: {K.has(K.ids(xs), id) == True{} : Bool}) -> Sigma<&2, &2, List<&2, Nat>, d => Sigma<&2, &2, Maybe<&2, K.Error>, o => {Laws.input_column(xs, id) == Some{K.Column{id, d, o}} : Maybe<&2, K.Column>}>>:
  match xs:
    case Nil{}:
      L.absurd_ft(Sigma<&2, &2, List<&2, Nat>, d => Sigma<&2, &2, Maybe<&2, K.Error>, o => {Laws.input_column(Nil{}, id) == Some{K.Column{id, d, o}} : Maybe<&2, K.Column>}>>, h)
    case K.Column{+kid, +kd, +ko} <> +rest:
      N.eq_dec(Sigma<&2, &2, List<&2, Nat>, d => Sigma<&2, &2, Maybe<&2, K.Error>, o => {Laws.input_column(K.Column{kid, kd, ko} <> rest, id) == Some{K.Column{id, d, o}} : Maybe<&2, K.Column>}>>, kid, id,
        +y => Tuple{kd, Tuple{ko, Equal.trans(Maybe<&2, K.Column>, Laws.input_column(K.Column{kid, kd, ko} <> rest, id), Some{K.Column{kid, kd, ko}}, Some{K.Column{id, kd, ko}}, L.pick_t(Maybe<&2, K.Column>, Some{K.Column{kid, kd, ko}}, Laws.input_column(rest, id), Nat.is_eq(kid, id), y), Equal.cong(Nat, Maybe<&2, K.Column>, w => Some{K.Column{w, kd, ko}}, kid, id, N.eq_of_is_eq(kid, id, y)))}},
        +n => input_of_ids_tail(kid, kd, ko, rest, id, n, input_of_ids(rest, id, S.has_split_tail(kid, K.ids(rest), id, n, h))))

def own_in(+xs: List<&2, K.Column>, +all: List<&2, Nat>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +v: {K.columns_valid(xs, all) == True{} : Bool}, +e: {Laws.input_column(xs, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}) -> {K.own_valid(own) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.none_not_some(K.Column, {K.own_valid(own) == True{} : Bool}, K.Column{id, deps, own}, e)
    case K.Column{+kid, +kd, +ko} <> +rest:
      N.eq_dec({K.own_valid(own) == True{} : Bool}, kid, id,
        +y => L.subst(Maybe<&2, K.Error>, ko, own, w => {K.own_valid(w) == True{} : Bool}, Equal.cong(K.Column, Maybe<&2, K.Error>, w => D2.colown(w), K.Column{kid, kd, ko}, K.Column{id, deps, own}, L.some_inj(K.Column, K.Column{kid, kd, ko}, K.Column{id, deps, own}, Equal.trans(Maybe<&2, K.Column>, Some{K.Column{kid, kd, ko}}, Laws.input_column(K.Column{kid, kd, ko} <> rest, id), Some{K.Column{id, deps, own}}, Equal.sym(Maybe<&2, K.Column>, Laws.input_column(K.Column{kid, kd, ko} <> rest, id), Some{K.Column{kid, kd, ko}}, L.pick_t(Maybe<&2, K.Column>, Some{K.Column{kid, kd, ko}}, Laws.input_column(rest, id), Nat.is_eq(kid, id), y)), e))), G.cv_own(kd, all, ko, rest, v)),
        +n => own_in(rest, all, id, deps, own, G.cv_rest(kd, all, ko, rest, v), Equal.trans(Maybe<&2, K.Column>, Laws.input_column(rest, id), Laws.input_column(K.Column{kid, kd, ko} <> rest, id), Some{K.Column{id, deps, own}}, Equal.sym(Maybe<&2, K.Column>, Laws.input_column(K.Column{kid, kd, ko} <> rest, id), Laws.input_column(rest, id), L.pick_f(Maybe<&2, K.Column>, Some{K.Column{kid, kd, ko}}, Laws.input_column(rest, id), Nat.is_eq(kid, id), n)), e)))

def input_in_ids(+xs: List<&2, K.Column>, +id: Nat, +deps: List<&2, Nat>, +e: {Laws.input_column(xs, id) == Some{K.Column{id, deps, None{}}} : Maybe<&2, K.Column>}) -> {K.has(K.ids(xs), id) == True{} : Bool}:
  Z.input_in(xs, id, deps, None{}, e)

def ve_sub1(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +ov: {K.valid_evaluations(W, g, evals) == True{} : Bool}) -> {K.subset(K.ids(g), K.cell_ids(W, evals)) == True{} : Bool}:
  L.and_r(K.unique(K.cell_ids(W, evals)), K.subset(K.ids(g), K.cell_ids(W, evals)), L.and_l(K.unique(K.cell_ids(W, evals)) && K.subset(K.ids(g), K.cell_ids(W, evals)), K.subset(K.cell_ids(W, evals), K.ids(g)), L.and_l(K.unique(K.cell_ids(W, evals)) && K.subset(K.ids(g), K.cell_ids(W, evals)) && K.subset(K.cell_ids(W, evals), K.ids(g)), K.evaluations_valid(W, evals), ov)))

def ve_valid(-W: Data, +g: List<&2, K.Column>, +evals: List<&2, K.Cell<W>>, +ov: {K.valid_evaluations(W, g, evals) == True{} : Bool}) -> {K.evaluations_valid(W, evals) == True{} : Bool}:
  L.and_r(K.unique(K.cell_ids(W, evals)) && K.subset(K.ids(g), K.cell_ids(W, evals)) && K.subset(K.cell_ids(W, evals), K.ids(g)), K.evaluations_valid(W, evals), ov)

def supp_eq(-W: Data, +evals: List<&2, K.Cell<W>>, +id: Nat, +ex: Sigma<&2, &2, K.Outcome<W>, o => {K.lookup(W, evals, id) == Some{o} : Maybe<&2, K.Outcome<W>>}>) -> {Some{K.supplied(W, K.lookup(W, evals, id))} == K.lookup(W, evals, id) : Maybe<&2, K.Outcome<W>>}:
  match ex:
    case Tuple{o, e}:
      L.subst(Maybe<&2, K.Outcome<W>>, Some{o}, K.lookup(W, evals, id), w => {Some{K.supplied(W, w)} == w : Maybe<&2, K.Outcome<W>>}, Equal.sym(Maybe<&2, K.Outcome<W>>, K.lookup(W, evals, id), Some{o}, e), {==})
