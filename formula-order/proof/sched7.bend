import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C
import ./graph.bend as G
import ./reachc.bend as RC
import ./reachtab.bend as RT
import ./sched1.bend as P1
import ./sched2.bend as D
import ./sched4.bend as F
import ./sched5.bend as Q
import ./sched6.bend as R

def plan_of(+g: List<&2, K.Column>) -> List<&2, K.PlanColumn>:
  P1.plan_fwd(List.length(&2, K.Column, g), K.first_ready(g, K.reach_table(g, g), Nil{}), g, K.reach_table(g, g), Nil{})

def plan_eq(+g: List<&2, K.Column>) -> {K.planColumns(g) == plan_of(g) : List<&2, K.PlanColumn>}:
  P1.sched_fwd(List.length(&2, K.Column, g), K.first_ready(g, K.reach_table(g, g), Nil{}), g, K.reach_table(g, g), Nil{}, Nil{})

def plan_sf(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}) -> F.SF(g, plan_of(g), Nil{}):
  F.sf(List.length(&2, K.Column, g), K.first_ready(g, K.reach_table(g, g), Nil{}), g, v, Nil{}, {==}, {==}, {==}, {==})

def input_in(+xs: List<&2, K.Column>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +e: {Laws.input_column(xs, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}) -> {K.has(K.ids(xs), id) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.none_not_some(K.Column, {K.has(K.ids(Nil{}), id) == True{} : Bool}, K.Column{id, deps, own}, e)
    case K.Column{+kid, +kdeps, +kown} <> +rest:
      N.eq_dec({K.has(K.ids(K.Column{kid, kdeps, kown} <> rest), id) == True{} : Bool}, kid, id,
        +y => S.has_here(kid, K.ids(rest), id, y),
        +n => S.has_there(kid, K.ids(rest), id, input_in(rest, id, deps, own, Equal.trans(Maybe<&2, K.Column>, Laws.input_column(rest, id), Laws.input_column(K.Column{kid, kdeps, kown} <> rest, id), Some{K.Column{id, deps, own}}, Equal.sym(Maybe<&2, K.Column>, Laws.input_column(K.Column{kid, kdeps, kown} <> rest, id), Laws.input_column(rest, id), L.pick_f(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, Laws.input_column(rest, id), Nat.is_eq(kid, id), n)), e))))

def place_has(+pl: List<&2, K.PlanColumn>, +st: List<&2, Nat>, +x: Nat, +h: {K.has(F.place(pl, st), x) == True{} : Bool}) -> {K.has(Laws.plan_ids(pl), x) || K.has(st, x) == True{} : Bool}:
  match pl:
    case Nil{}:
      L.or_true_r(K.has(Nil{}, x), K.has(st, x), h)
    case K.PlanColumn{+id, deps, fixed} <> +rest:
      L.or_cases({K.has(id <> Laws.plan_ids(rest), x) || K.has(st, x) == True{} : Bool}, K.has(Laws.plan_ids(rest), x), K.has(id <> st, x), place_has(rest, id <> st, x, h),
        +a => L.or_true_l(K.has(id <> Laws.plan_ids(rest), x), K.has(st, x), S.has_there(id, Laws.plan_ids(rest), x, a)),
        +b => S.has_split({K.has(id <> Laws.plan_ids(rest), x) || K.has(st, x) == True{} : Bool}, id, st, x, b,
          +y => L.or_true_l(K.has(id <> Laws.plan_ids(rest), x), K.has(st, x), S.has_here(id, Laws.plan_ids(rest), x, y)),
          +r => L.or_true_r(K.has(id <> Laws.plan_ids(rest), x), K.has(st, x), r)))

def PB(+g: List<&2, K.Column>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>) -> Data:
  Sigma<&2, &2, List<&2, K.PlanColumn>, pre => Sigma<&2, &2, List<&2, K.PlanColumn>, post => Sigma<&2, &2, {K.planColumns(g) == List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, R.fx(g, id, own)} <> post) : List<&2, K.PlanColumn>}, eq => Sigma<&2, &2, {K.unique(F.place(post, id <> F.place(pre, Nil{}))) == True{} : Bool}, uq => {K.ready(deps, id, K.reach_table(g, g), F.place(pre, Nil{})) == True{} : Bool}>>>>

def sf_c(+g: List<&2, K.Column>, +pf: List<&2, K.PlanColumn>, +pl: List<&2, Nat>, +a: F.SF(g, pf, pl)) -> {K.subset(K.ids(g), F.place(pf, pl)) == True{} : Bool}:
  match a:
    case Tuple{x, Tuple{y, Tuple{z, o}}}:
      z

def hm_of(+g: List<&2, K.Column>, +id: Nat, +hid: {K.has(K.ids(g), id) == True{} : Bool}, +c: {K.subset(K.ids(g), F.place(plan_of(g), Nil{})) == True{} : Bool}) -> {K.has(Laws.plan_ids(plan_of(g)), id) == True{} : Bool}:
  L.or_cases({K.has(Laws.plan_ids(plan_of(g)), id) == True{} : Bool}, K.has(Laws.plan_ids(plan_of(g)), id), K.has(Nil{}, id), place_has(plan_of(g), Nil{}, id, S.subset_has(K.ids(g), F.place(plan_of(g), Nil{}), id, c, hid)),
    +l => l,
    +r => L.absurd_ft({K.has(Laws.plan_ids(plan_of(g)), id) == True{} : Bool}, r))

def plan_bundle2(+g: List<&2, K.Column>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +sf: F.SF(g, plan_of(g), Nil{}), +ps: R.PS(g, plan_of(g), id, deps, own)) -> PB(g, id, deps, own):
  match sf:
    case Tuple{a, Tuple{b, Tuple{c, o}}}:
      match ps:
        case Tuple{pre, Tuple{post, eq}}:
          Tuple{pre, Tuple{post, Tuple{Equal.trans(List<&2, K.PlanColumn>, K.planColumns(g), plan_of(g), List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, R.fx(g, id, own)} <> post), plan_eq(g), eq),
            Tuple{L.subst(List<&2, Nat>, F.place(List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, R.fx(g, id, own)} <> post), Nil{}), F.place(post, id <> F.place(pre, Nil{})), w => {K.unique(w) == True{} : Bool}, Q.place_append(pre, post, K.PlanColumn{id, deps, R.fx(g, id, own)}, Nil{}),
                L.subst(List<&2, K.PlanColumn>, plan_of(g), List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, R.fx(g, id, own)} <> post), w => {K.unique(F.place(w, Nil{})) == True{} : Bool}, eq, a)),
              Q.ord_split(pre, post, K.PlanColumn{id, deps, R.fx(g, id, own)}, K.reach_table(g, g), Nil{}, L.subst(List<&2, K.PlanColumn>, plan_of(g), List.append(&2, K.PlanColumn, pre, K.PlanColumn{id, deps, R.fx(g, id, own)} <> post), w => {F.ord(w, K.reach_table(g, g), Nil{}) == True{} : Bool}, eq, o))}}}}

def plan_bundle(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +hin: {Laws.input_column(g, id) == Some{K.Column{id, deps, own}} : Maybe<&2, K.Column>}) -> PB(g, id, deps, own):
  plan_bundle2(g, id, deps, own, plan_sf(g, v), R.plan_split(List.length(&2, K.Column, g), K.first_ready(g, K.reach_table(g, g), Nil{}), g, RC.vi_unique(g, v), Nil{}, {==}, id, deps, own, hin, hm_of(g, id, input_in(g, id, deps, own, hin), sf_c(g, plan_of(g), Nil{}, plan_sf(g, v)))))
