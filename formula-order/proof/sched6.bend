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
import ./sched1.bend as P1
import ./sched2.bend as D
import ./sched3.bend as H
import ./sched4.bend as F
import ./sched5.bend as Q

def fr_input_here(+i0: Nat, +d0: List<&2, Nat>, +o0: Maybe<&2, K.Error>, +rest: List<&2, K.Column>, +kid: Nat, +kdeps: List<&2, Nat>, +kown: Maybe<&2, K.Error>, +ec: {K.Column{i0, d0, o0} == K.Column{kid, kdeps, kown} : K.Column}) -> {Laws.input_column(K.Column{i0, d0, o0} <> rest, kid) == Some{K.Column{kid, kdeps, kown}} : Maybe<&2, K.Column>}:
  Equal.trans(Maybe<&2, K.Column>, Laws.input_column(K.Column{i0, d0, o0} <> rest, kid), Some{K.Column{i0, d0, o0}}, Some{K.Column{kid, kdeps, kown}},
    L.pick_t(Maybe<&2, K.Column>, Some{K.Column{i0, d0, o0}}, Laws.input_column(rest, kid), Nat.is_eq(i0, kid), N.is_eq_of_eq(i0, kid, Equal.cong(K.Column, Nat, w => D.colid(w), K.Column{i0, d0, o0}, K.Column{kid, kdeps, kown}, ec))),
    Equal.cong(K.Column, Maybe<&2, K.Column>, w => Some{w}, K.Column{i0, d0, o0}, K.Column{kid, kdeps, kown}, ec))


def frf_ids(+xs: List<&2, K.Column>, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>, +id: Nat, +deps: List<&2, Nat>, +a: D.FRF(xs, rs, pl, id, deps)) -> {K.has(K.ids(xs), id) == True{} : Bool}:
  match a:
    case Tuple{x, Tuple{y, z}}:
      z

def fr_input_skip(+i0: Nat, +d0: List<&2, Nat>, +o0: Maybe<&2, K.Error>, +rest: List<&2, K.Column>, +kid: Nat, +kdeps: List<&2, Nat>, +kown: Maybe<&2, K.Error>, +nm: {K.has(K.ids(rest), i0) == False{} : Bool}, +hk: {K.has(K.ids(rest), kid) == True{} : Bool}, +ih: {Laws.input_column(rest, kid) == Some{K.Column{kid, kdeps, kown}} : Maybe<&2, K.Column>}) -> {Laws.input_column(K.Column{i0, d0, o0} <> rest, kid) == Some{K.Column{kid, kdeps, kown}} : Maybe<&2, K.Column>}:
  N.eq_dec({Laws.input_column(K.Column{i0, d0, o0} <> rest, kid) == Some{K.Column{kid, kdeps, kown}} : Maybe<&2, K.Column>}, i0, kid,
    +y => L.absurd({Laws.input_column(K.Column{i0, d0, o0} <> rest, kid) == Some{K.Column{kid, kdeps, kown}} : Maybe<&2, K.Column>}, L.clash({True{} == False{} : Bool}, K.has(K.ids(rest), i0), L.subst(Nat, kid, i0, w => {K.has(K.ids(rest), w) == True{} : Bool}, Equal.sym(Nat, i0, kid, N.eq_of_is_eq(i0, kid, y)), hk), nm)),
    +n => Equal.trans(Maybe<&2, K.Column>, Laws.input_column(K.Column{i0, d0, o0} <> rest, kid), Laws.input_column(rest, kid), Some{K.Column{kid, kdeps, kown}}, L.pick_f(Maybe<&2, K.Column>, Some{K.Column{i0, d0, o0}}, Laws.input_column(rest, kid), Nat.is_eq(i0, kid), n), ih))

def fr_input(+xs: List<&2, K.Column>, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>, +kid: Nat, +kdeps: List<&2, Nat>, +kown: Maybe<&2, K.Error>, +e: {K.first_ready(xs, rs, pl) == Some{K.Column{kid, kdeps, kown}} : Maybe<&2, K.Column>}, +u: {K.unique(K.ids(xs)) == True{} : Bool}) -> {Laws.input_column(xs, kid) == Some{K.Column{kid, kdeps, kown}} : Maybe<&2, K.Column>}:
  match xs:
    case Nil{}:
      L.none_not_some(K.Column, {Laws.input_column(Nil{}, kid) == Some{K.Column{kid, kdeps, kown}} : Maybe<&2, K.Column>}, K.Column{kid, kdeps, kown}, e)
    case K.Column{+i0, +d0, +o0} <> +rest:
      RT.bdec({Laws.input_column(K.Column{i0, d0, o0} <> rest, kid) == Some{K.Column{kid, kdeps, kown}} : Maybe<&2, K.Column>}, Bool.not(K.has(pl, i0)) && K.ready(d0, i0, rs, pl),
        +t => fr_input_here(i0, d0, o0, rest, kid, kdeps, kown, L.some_inj(K.Column, K.Column{i0, d0, o0}, K.Column{kid, kdeps, kown}, Equal.trans(Maybe<&2, K.Column>, Some{K.Column{i0, d0, o0}}, K.first_ready(K.Column{i0, d0, o0} <> rest, rs, pl), Some{K.Column{kid, kdeps, kown}}, Equal.sym(Maybe<&2, K.Column>, K.first_ready(K.Column{i0, d0, o0} <> rest, rs, pl), Some{K.Column{i0, d0, o0}}, L.pick_t(Maybe<&2, K.Column>, Some{K.Column{i0, d0, o0}}, K.first_ready(rest, rs, pl), Bool.not(K.has(pl, i0)) && K.ready(d0, i0, rs, pl), t)), e))),
        +n => fr_input_skip(i0, d0, o0, rest, kid, kdeps, kown, C.unique_head(i0, K.ids(rest), u), frf_ids(rest, rs, pl, kid, kdeps, D.fr_facts(rest, rs, pl, kid, kdeps, kown, Equal.trans(Maybe<&2, K.Column>, K.first_ready(rest, rs, pl), K.first_ready(K.Column{i0, d0, o0} <> rest, rs, pl), Some{K.Column{kid, kdeps, kown}}, Equal.sym(Maybe<&2, K.Column>, K.first_ready(K.Column{i0, d0, o0} <> rest, rs, pl), K.first_ready(rest, rs, pl), L.pick_f(Maybe<&2, K.Column>, Some{K.Column{i0, d0, o0}}, K.first_ready(rest, rs, pl), Bool.not(K.has(pl, i0)) && K.ready(d0, i0, rs, pl), n)), e))),
          fr_input(rest, rs, pl, kid, kdeps, kown, Equal.trans(Maybe<&2, K.Column>, K.first_ready(rest, rs, pl), K.first_ready(K.Column{i0, d0, o0} <> rest, rs, pl), Some{K.Column{kid, kdeps, kown}}, Equal.sym(Maybe<&2, K.Column>, K.first_ready(K.Column{i0, d0, o0} <> rest, rs, pl), K.first_ready(rest, rs, pl), L.pick_f(Maybe<&2, K.Column>, Some{K.Column{i0, d0, o0}}, K.first_ready(rest, rs, pl), Bool.not(K.has(pl, i0)) && K.ready(d0, i0, rs, pl), n)), e), C.unique_tail(i0, K.ids(rest), u))))


def fx(+g: List<&2, K.Column>, +id: Nat, +own: Maybe<&2, K.Error>) -> Maybe<&2, K.Error>:
  Bool.pick(Maybe<&2, K.Error>, K.reaches(K.reach_table(g, g), id, id), Some{K.Cycle{}}, own)

def PS(+g: List<&2, K.Column>, +pf: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>) -> Data:
  Sigma<&2, &2, List<&2, K.PlanColumn>, pre => Sigma<&2, &2, List<&2, K.PlanColumn>, post => {pf == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, fx(g, id, own)} <> post) : List<&2, K.PlanColumn>}>>

def plan_split_cons(+g: List<&2, K.Column>, +hd: K.PlanColumn, +pf: List<&2, K.PlanColumn>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +ps: PS(g, pf, id, deps, own)) -> PS(g, hd <> pf, id, deps, own):
  match ps:
    case Tuple{pre, Tuple{post, e}}:
      Tuple{hd <> pre, Tuple{post, Equal.cong(List<&2, K.PlanColumn>, List<&2, K.PlanColumn>, w => hd <> w, pf, List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, fx(g, id, own)} <> post), e)}}

def plan_split_head(+g: List<&2, K.Column>, +pf: List<&2, K.PlanColumn>, +kid: Nat, +kdeps: List<&2, Nat>, +kown: Maybe<&2, K.Error>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +ei: {kid == id : Nat}, +ec: {K.Column{id, deps, own} == K.Column{id, kdeps, kown} : K.Column}) -> PS(g, K.PlanColumn{kid, kdeps, fx(g, kid, kown)} <> pf, id, deps, own):
  Tuple{Nil{}, Tuple{pf,
    L.subst(Maybe<&2, K.Error>, kown, own, w => {K.PlanColumn{kid, kdeps, fx(g, kid, kown)} <> pf == K.PlanColumn{id, deps, fx(g, id, w)} <> pf : List<&2, K.PlanColumn>},
      Equal.sym(Maybe<&2, K.Error>, own, kown, Equal.cong(K.Column, Maybe<&2, K.Error>, w => D.colown(w), K.Column{id, deps, own}, K.Column{id, kdeps, kown}, ec)),
      L.subst(List<&2, Nat>, kdeps, deps, w => {K.PlanColumn{kid, kdeps, fx(g, kid, kown)} <> pf == K.PlanColumn{id, w, fx(g, id, kown)} <> pf : List<&2, K.PlanColumn>},
        Equal.sym(List<&2, Nat>, deps, kdeps, Equal.cong(K.Column, List<&2, Nat>, w => D.coldeps(w), K.Column{id, deps, own}, K.Column{id, kdeps, kown}, ec)),
        L.subst(Nat, kid, id, w => {K.PlanColumn{kid, kdeps, fx(g, kid, kown)} <> pf == K.PlanColumn{w, kdeps, fx(g, w, kown)} <> pf : List<&2, K.PlanColumn>}, ei, {==})))}}


def plan_split(+f: Nat, ch: Maybe<&2, K.Column>, +g: List<&2, K.Column>, +u: {K.unique(K.ids(g)) == True{} : Bool}, +pl: List<&2, Nat>, +hch: {ch == K.first_ready(g, K.reach_table(g, g), pl) : Maybe<&2, K.Column>}, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +hin: {Laws.input_column(g, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}, +hm: {K.has(Laws.plan_ids(P1.plan_fwd(f, ch, g, K.reach_table(g, g), pl)), id) == True{} : Bool}) -> PS(g, P1.plan_fwd(f, ch, g, K.reach_table(g, g), pl), id, deps, own):
  match f ch:
    case 0n _:
      L.absurd_ft(PS(g, Nil{}, id, deps, own), hm)
    case 1n+(+p) None{}:
      L.absurd_ft(PS(g, Nil{}, id, deps, own), hm)
    case 1n+(+p) Some{K.Column{+kid, +kdeps, +kown}}:
      S.has_split(PS(g, K.PlanColumn{kid, kdeps, fx(g, kid, kown)} <> P1.plan_fwd(p, K.first_ready(g, K.reach_table(g, g), kid <> pl), g, K.reach_table(g, g), kid <> pl), id, deps, own), kid, Laws.plan_ids(P1.plan_fwd(p, K.first_ready(g, K.reach_table(g, g), kid <> pl), g, K.reach_table(g, g), kid <> pl)), id, hm,
        +y => plan_split_head(g, P1.plan_fwd(p, K.first_ready(g, K.reach_table(g, g), kid <> pl), g, K.reach_table(g, g), kid <> pl), kid, kdeps, kown, id, deps, own, N.eq_of_is_eq(kid, id, y),
          Equal.cong(Maybe<&2, K.Column>, K.Column, w => Maybe.default(&2, K.Column, w, K.Column{id, deps, own}), Some{K.Column{id, deps, own}}, Some{K.Column{id, kdeps, kown}},
            Equal.trans(Maybe<&2, K.Column>, Some{K.Column{id, deps, own}}, Laws.input_column(g, id), Some{K.Column{id, kdeps, kown}}, Equal.sym(Maybe<&2, K.Column>, Laws.input_column(g, id), Some{K.Column{id, deps, own}}, hin),
              L.subst(Nat, kid, id, w => {Laws.input_column(g, w) == Some{K.Column{w, kdeps, kown}} : Maybe<&2, K.Column>}, N.eq_of_is_eq(kid, id, y), fr_input(g, K.reach_table(g, g), pl, kid, kdeps, kown, Equal.sym(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, K.first_ready(g, K.reach_table(g, g), pl), hch), u))))),
        +r => plan_split_cons(g, K.PlanColumn{kid, kdeps, fx(g, kid, kown)}, P1.plan_fwd(p, K.first_ready(g, K.reach_table(g, g), kid <> pl), g, K.reach_table(g, g), kid <> pl), id, deps, own,
          plan_split(p, K.first_ready(g, K.reach_table(g, g), kid <> pl), g, u, kid <> pl, {==}, id, deps, own, hin, r)))
