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
import ./walkc.bend as W
import ./sched1.bend as P1
import ./sched2.bend as D
import ./sched3.bend as H

def place(+pl: List<&2, K.PlanColumn>, +st: List<&2, Nat>) -> List<&2, Nat>:
  match pl:
    case Nil{}:
      st
    case K.PlanColumn{+id, deps, fixed} <> +rest:
      place(rest, id <> st)

def ord(+pl: List<&2, K.PlanColumn>, +rs: List<&2, K.Reach>, +st: List<&2, Nat>) -> Bool:
  match pl:
    case Nil{}:
      True{}
    case K.PlanColumn{+id, +deps, fixed} <> +rest:
      K.ready(deps, id, rs, st) && ord(rest, rs, id <> st)

def SF(+g: List<&2, K.Column>, +pf: List<&2, K.PlanColumn>, +pl: List<&2, Nat>) -> Data:
  Sigma<&2, &2, {K.unique(place(pf, pl)) == True{} : Bool}, a => Sigma<&2, &2, {K.subset(place(pf, pl), K.ids(g)) == True{} : Bool}, b => Sigma<&2, &2, {K.subset(K.ids(g), place(pf, pl)) == True{} : Bool}, c => {ord(pf, K.reach_table(g, g), pl) == True{} : Bool}>>>

def full_subset(+l: List<&2, Nat>, +ys: List<&2, Nat>, +zs: List<&2, Nat>, +hl: {K.subset(l, ys) == True{} : Bool}, +hu: {K.unique(zs) == True{} : Bool}, +hs: {K.subset(zs, ys) == True{} : Bool}, +hlen: {Nat.is_le(List.length(&2, Nat, ys), List.length(&2, Nat, zs)) == True{} : Bool}) -> {K.subset(l, zs) == True{} : Bool}:
  match l:
    case Nil{}:
      {==}
    case +x <> +rest:
      T.sub_cons(x, rest, zs, W.has_of_full(x, ys, zs, L.and_l(K.has(ys, x), K.subset(rest, ys), hl), hu, hs, hlen), full_subset(rest, ys, zs, L.and_r(K.has(ys, x), K.subset(rest, ys), hl), hu, hs, hlen))

def sf_zero(+g: List<&2, K.Column>, +pl: List<&2, Nat>, +hu: {K.unique(pl) == True{} : Bool}, +hi: {K.subset(pl, K.ids(g)) == True{} : Bool}, +hf: {Nat.add(List.length(&2, Nat, pl), 0n) == List.length(&2, K.Column, g) : Nat}) -> SF(g, Nil{}, pl):
  Tuple{hu, Tuple{hi, Tuple{full_subset(K.ids(g), K.ids(g), pl, T.subset_refl(K.ids(g)), hu, hi,
    L.subst(Nat, List.length(&2, K.Column, g), List.length(&2, Nat, K.ids(g)), w => {Nat.is_le(w, List.length(&2, Nat, pl)) == True{} : Bool}, Equal.sym(Nat, List.length(&2, Nat, K.ids(g)), List.length(&2, K.Column, g), G.len_ids(g)),
      L.subst(Nat, List.length(&2, Nat, pl), List.length(&2, K.Column, g), w => {Nat.is_le(w, List.length(&2, Nat, pl)) == True{} : Bool}, Equal.trans(Nat, List.length(&2, Nat, pl), Nat.add(List.length(&2, Nat, pl), 0n), List.length(&2, K.Column, g), Equal.sym(Nat, Nat.add(List.length(&2, Nat, pl), 0n), List.length(&2, Nat, pl), N.add_zero_r(List.length(&2, Nat, pl))), hf), N.le_refl(List.length(&2, Nat, pl))))), {==}}}}

def sf_none(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +pl: List<&2, Nat>, +hu: {K.unique(pl) == True{} : Bool}, +hi: {K.subset(pl, K.ids(g)) == True{} : Bool}, +e: {None{} == K.first_ready(g, K.reach_table(g, g), pl) : Maybe<&2, K.Column>}) -> SF(g, Nil{}, pl):
  Tuple{hu, Tuple{hi, Tuple{H.all_placed(K.ids(g), g, v, pl, D.fr_none(g, K.reach_table(g, g), pl, Equal.sym(Maybe<&2, K.Column>, None{}, K.first_ready(g, K.reach_table(g, g), pl), e)), T.subset_refl(K.ids(g))), {==}}}}

def frf_np(+g: List<&2, K.Column>, +pl: List<&2, Nat>, +id: Nat, +deps: List<&2, Nat>, +a: D.FRF(g, K.reach_table(g, g), pl, id, deps)) -> {K.has(pl, id) == False{} : Bool}:
  match a:
    case Tuple{x, Tuple{y, z}}:
      x

def frf_ready(+g: List<&2, K.Column>, +pl: List<&2, Nat>, +id: Nat, +deps: List<&2, Nat>, +a: D.FRF(g, K.reach_table(g, g), pl, id, deps)) -> {K.ready(deps, id, K.reach_table(g, g), pl) == True{} : Bool}:
  match a:
    case Tuple{x, Tuple{y, z}}:
      y

def frf_in(+g: List<&2, K.Column>, +pl: List<&2, Nat>, +id: Nat, +deps: List<&2, Nat>, +a: D.FRF(g, K.reach_table(g, g), pl, id, deps)) -> {K.has(K.ids(g), id) == True{} : Bool}:
  match a:
    case Tuple{x, Tuple{y, z}}:
      z

def sf_step(+g: List<&2, K.Column>, +pl: List<&2, Nat>, +id: Nat, +deps: List<&2, Nat>, +own: Maybe<&2, K.Error>, +pf: List<&2, K.PlanColumn>, +rdy: {K.ready(deps, id, K.reach_table(g, g), pl) == True{} : Bool}, +ih: SF(g, pf, id <> pl)) -> SF(g, K.fixed_column(K.reach_table(g, g), K.Column{id, deps, own}) <> pf, pl):
  match ih:
    case Tuple{a, Tuple{b, Tuple{c, o}}}:
      Tuple{a, Tuple{b, Tuple{c, L.and_i(K.ready(deps, id, K.reach_table(g, g), pl), ord(pf, K.reach_table(g, g), id <> pl), rdy, o)}}}

def sf(+f: Nat, ch: Maybe<&2, K.Column>, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +pl: List<&2, Nat>, +hch: {ch == K.first_ready(g, K.reach_table(g, g), pl) : Maybe<&2, K.Column>}, +hu: {K.unique(pl) == True{} : Bool}, +hi: {K.subset(pl, K.ids(g)) == True{} : Bool}, +hf: {Nat.add(List.length(&2, Nat, pl), f) == List.length(&2, K.Column, g) : Nat}) -> SF(g, P1.plan_fwd(f, ch, g, K.reach_table(g, g), pl), pl):
  match f ch:
    case 0n _:
      sf_zero(g, pl, hu, hi, hf)
    case 1n+(+p) None{}:
      sf_none(g, v, pl, hu, hi, hch)
    case 1n+(+p) Some{K.Column{+id, +deps, +own}}:
      sf_step(g, pl, id, deps, own,
        P1.plan_fwd(p, K.first_ready(g, K.reach_table(g, g), id <> pl), g, K.reach_table(g, g), id <> pl),
        frf_ready(g, pl, id, deps, D.fr_facts(g, K.reach_table(g, g), pl, id, deps, own, Equal.sym(Maybe<&2, K.Column>, Some{K.Column{id, deps, own}}, K.first_ready(g, K.reach_table(g, g), pl), hch))),
        sf(p, K.first_ready(g, K.reach_table(g, g), id <> pl), g, v, id <> pl, {==},
          C.unique_cons(id, pl, frf_np(g, pl, id, deps, D.fr_facts(g, K.reach_table(g, g), pl, id, deps, own, Equal.sym(Maybe<&2, K.Column>, Some{K.Column{id, deps, own}}, K.first_ready(g, K.reach_table(g, g), pl), hch))), hu),
          T.sub_cons(id, pl, K.ids(g), frf_in(g, pl, id, deps, D.fr_facts(g, K.reach_table(g, g), pl, id, deps, own, Equal.sym(Maybe<&2, K.Column>, Some{K.Column{id, deps, own}}, K.first_ready(g, K.reach_table(g, g), pl), hch))), hi),
          Equal.trans(Nat, Nat.add(1n+List.length(&2, Nat, pl), p), Nat.add(List.length(&2, Nat, pl), 1n+p), List.length(&2, K.Column, g), Equal.sym(Nat, Nat.add(List.length(&2, Nat, pl), 1n+p), 1n+Nat.add(List.length(&2, Nat, pl), p), N.add_succ_r(List.length(&2, Nat, pl), p)), hf)))
