import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C
import ./reachtab.bend as RT

def colid(+c: K.Column) -> Nat:
  match c:
    case K.Column{id, deps, own}:
      id

def coldeps(+c: K.Column) -> List<&2, Nat>:
  match c:
    case K.Column{id, deps, own}:
      deps

def colown(+c: K.Column) -> Maybe<&2, K.Error>:
  match c:
    case K.Column{id, deps, own}:
      own

def FRF(+xs: List<&2, K.Column>, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>, +id: Nat, +deps: List<&2, Nat>) -> Data:
  Sigma<&2, &2, {K.has(pl, id) == False{} : Bool}, a => Sigma<&2, &2, {K.ready(deps, id, rs, pl) == True{} : Bool}, b => {K.has(K.ids(xs), id) == True{} : Bool}>>

def frf_move(+xs: List<&2, K.Column>, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>, +kid: Nat, +kdeps: List<&2, Nat>, +id: Nat, +deps: List<&2, Nat>, +ei: {kid == id : Nat}, +ed: {kdeps == deps : List<&2, Nat>}, +a: FRF(xs, rs, pl, kid, kdeps)) -> FRF(xs, rs, pl, id, deps):
  L.subst(List<&2, Nat>, kdeps, deps, w => FRF(xs, rs, pl, id, w), ed, L.subst(Nat, kid, id, w => FRF(xs, rs, pl, w, kdeps), ei, a))

def frf_cons(+kid: Nat, +kdeps: List<&2, Nat>, +kown: Maybe<&2, K.Error>, +rest: List<&2, K.Column>, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>, +id: Nat, +deps: List<&2, Nat>, +a: FRF(rest, rs, pl, id, deps)) -> FRF(K.Column{kid, kdeps, kown} <> rest, rs, pl, id, deps):
  match a:
    case Tuple{x, Tuple{y, z}}:
      Tuple{x, Tuple{y, S.has_there(kid, K.ids(rest), id, z)}}

def fr_facts(+xs: List<&2, K.Column>, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +e: {K.first_ready(xs, rs, pl) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}) -> FRF(xs, rs, pl, id, deps):
  match xs:
    case Nil{}:
      L.none_not_some(K.Column, FRF(Nil{}, rs, pl, id, deps), K.Column{id, deps, own}, e)
    case K.Column{+kid, +kdeps, +kown} <> +rest:
      RT.bdec(FRF(K.Column{kid, kdeps, kown} <> rest, rs, pl, id, deps), Bool.not(K.has(pl, kid)) && K.ready(kdeps, kid, rs, pl),
        +t => frf_move(K.Column{kid, kdeps, kown} <> rest, rs, pl, kid, kdeps, id, deps,
          Equal.cong(K.Column, Nat, w => colid(w), K.Column{kid, kdeps, kown}, K.Column{id, deps, own}, L.some_inj(K.Column, K.Column{kid, kdeps, kown}, K.Column{id, deps, own}, Equal.trans(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, K.first_ready(K.Column{kid, kdeps, kown} <> rest, rs, pl), Some{K.Column{id, deps, own}}, Equal.sym(Maybe<&2, K.Column>, K.first_ready(K.Column{kid, kdeps, kown} <> rest, rs, pl), Some{K.Column{kid, kdeps, kown}}, L.pick_t(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, K.first_ready(rest, rs, pl), Bool.not(K.has(pl, kid)) && K.ready(kdeps, kid, rs, pl), t)), e))),
          Equal.cong(K.Column, List<&2, Nat>, w => coldeps(w), K.Column{kid, kdeps, kown}, K.Column{id, deps, own}, L.some_inj(K.Column, K.Column{kid, kdeps, kown}, K.Column{id, deps, own}, Equal.trans(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, K.first_ready(K.Column{kid, kdeps, kown} <> rest, rs, pl), Some{K.Column{id, deps, own}}, Equal.sym(Maybe<&2, K.Column>, K.first_ready(K.Column{kid, kdeps, kown} <> rest, rs, pl), Some{K.Column{kid, kdeps, kown}}, L.pick_t(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, K.first_ready(rest, rs, pl), Bool.not(K.has(pl, kid)) && K.ready(kdeps, kid, rs, pl), t)), e))),
          Tuple{L.not_true(K.has(pl, kid), L.and_l(Bool.not(K.has(pl, kid)), K.ready(kdeps, kid, rs, pl), t)), Tuple{L.and_r(Bool.not(K.has(pl, kid)), K.ready(kdeps, kid, rs, pl), t), S.has_here(kid, K.ids(rest), kid, N.is_eq_refl(kid))}}),
        +n => frf_cons(kid, kdeps, kown, rest, rs, pl, id, deps, fr_facts(rest, rs, pl, id, deps, own, Equal.trans(Maybe<&2, K.Column>, K.first_ready(rest, rs, pl), K.first_ready(K.Column{kid, kdeps, kown} <> rest, rs, pl), Some{K.Column{id, deps, own}}, Equal.sym(Maybe<&2, K.Column>, K.first_ready(K.Column{kid, kdeps, kown} <> rest, rs, pl), K.first_ready(rest, rs, pl), L.pick_f(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, K.first_ready(rest, rs, pl), Bool.not(K.has(pl, kid)) && K.ready(kdeps, kid, rs, pl), n)), e))))

def no_ready(+xs: List<&2, K.Column>, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case K.Column{+id, +deps, +own} <> +rest:
      (K.has(pl, id) || Bool.not(K.ready(deps, id, rs, pl))) && no_ready(rest, rs, pl)

def fr_none(+xs: List<&2, K.Column>, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>, +e: {K.first_ready(xs, rs, pl) == None{} : Maybe<&2, K.Column>}) -> {no_ready(xs, rs, pl) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case K.Column{+kid, +kdeps, +kown} <> +rest:
      RT.bdec({no_ready(K.Column{kid, kdeps, kown} <> rest, rs, pl) == True{} : Bool}, Bool.not(K.has(pl, kid)) && K.ready(kdeps, kid, rs, pl),
        +t => L.none_not_some(K.Column, {no_ready(K.Column{kid, kdeps, kown} <> rest, rs, pl) == True{} : Bool}, K.Column{kid, kdeps, kown}, Equal.sym(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, None{}, Equal.trans(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, K.first_ready(K.Column{kid, kdeps, kown} <> rest, rs, pl), None{}, Equal.sym(Maybe<&2, K.Column>, K.first_ready(K.Column{kid, kdeps, kown} <> rest, rs, pl), Some{K.Column{kid, kdeps, kown}}, L.pick_t(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, K.first_ready(rest, rs, pl), Bool.not(K.has(pl, kid)) && K.ready(kdeps, kid, rs, pl), t)), e))),
        +n => L.and_i(K.has(pl, kid) || Bool.not(K.ready(kdeps, kid, rs, pl)), no_ready(rest, rs, pl), L.demorgan(K.has(pl, kid), K.ready(kdeps, kid, rs, pl), n), fr_none(rest, rs, pl, Equal.trans(Maybe<&2, K.Column>, K.first_ready(rest, rs, pl), K.first_ready(K.Column{kid, kdeps, kown} <> rest, rs, pl), None{}, Equal.sym(Maybe<&2, K.Column>, K.first_ready(K.Column{kid, kdeps, kown} <> rest, rs, pl), K.first_ready(rest, rs, pl), L.pick_f(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, K.first_ready(rest, rs, pl), Bool.not(K.has(pl, kid)) && K.ready(kdeps, kid, rs, pl), n)), e))))

def NR(+xs: List<&2, K.Column>, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>, +u: Nat) -> Data:
  Sigma<&2, &2, List<&2, Nat>, d => Sigma<&2, &2, Maybe<&2, K.Error>, o => Sigma<&2, &2, {Laws.input_column(xs, u) == Some{K.Column{u, d, o}} : Maybe<&2, K.Column>}, a => {K.has(pl, u) || Bool.not(K.ready(d, u, rs, pl)) == True{} : Bool}>>>

def nr_cons(+kid: Nat, +kdeps: List<&2, Nat>, +kown: Maybe<&2, K.Error>, +rest: List<&2, K.Column>, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>, +u: Nat, +n: {Nat.is_eq(kid, u) == False{} : Bool}, +a: NR(rest, rs, pl, u)) -> NR(K.Column{kid, kdeps, kown} <> rest, rs, pl, u):
  match a:
    case Tuple{d, Tuple{o, Tuple{e, f}}}:
      Tuple{d, Tuple{o, Tuple{Equal.trans(Maybe<&2, K.Column>, Laws.input_column(K.Column{kid, kdeps, kown} <> rest, u), Laws.input_column(rest, u), Some{K.Column{u, d, o}}, L.pick_f(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, Laws.input_column(rest, u), Nat.is_eq(kid, u), n), e), f}}}

def nr_get(+xs: List<&2, K.Column>, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>, +u: Nat, +hin: {K.has(K.ids(xs), u) == True{} : Bool}, +nr: {no_ready(xs, rs, pl) == True{} : Bool}) -> NR(xs, rs, pl, u):
  match xs:
    case Nil{}:
      L.absurd_ft(NR(Nil{}, rs, pl, u), hin)
    case K.Column{+kid, +kdeps, +kown} <> +rest:
      N.eq_dec(NR(K.Column{kid, kdeps, kown} <> rest, rs, pl, u), kid, u,
        +y => Tuple{kdeps, Tuple{kown, Tuple{
          Equal.trans(Maybe<&2, K.Column>, Laws.input_column(K.Column{kid, kdeps, kown} <> rest, u), Some{K.Column{kid, kdeps, kown}}, Some{K.Column{u, kdeps, kown}}, L.pick_t(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, Laws.input_column(rest, u), Nat.is_eq(kid, u), y), Equal.cong(Nat, Maybe<&2, K.Column>, w => Some{K.Column{w, kdeps, kown}}, kid, u, N.eq_of_is_eq(kid, u, y))),
          L.subst(Nat, kid, u, w => {K.has(pl, w) || Bool.not(K.ready(kdeps, w, rs, pl)) == True{} : Bool}, N.eq_of_is_eq(kid, u, y), L.and_l(K.has(pl, kid) || Bool.not(K.ready(kdeps, kid, rs, pl)), no_ready(rest, rs, pl), nr))}}},
        +n => nr_cons(kid, kdeps, kown, rest, rs, pl, u, n, nr_get(rest, rs, pl, u, S.has_split_tail(kid, K.ids(rest), u, n, hin), L.and_r(K.has(pl, kid) || Bool.not(K.ready(kdeps, kid, rs, pl)), no_ready(rest, rs, pl), nr))))
