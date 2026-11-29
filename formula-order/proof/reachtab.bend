import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C
import ./graph.bend as G
import ./paths.bend as P
import ./reachc.bend as RC
import ./reachb.bend as RB

def reaches_tab(+xs: List<&2, K.Column>, +g: List<&2, K.Column>, +a: Nat, +b: Nat, +h: {K.has(K.ids(xs), a) == True{} : Bool}) -> {K.reaches(K.reach_table(xs, g), a, b) == K.has(K.reachable(g, a), b) : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({K.reaches(K.reach_table(Nil{}, g), a, b) == K.has(K.reachable(g, a), b) : Bool}, h)
    case K.Column{+id, deps, own} <> +rest:
      N.eq_dec({K.reaches(K.reach_table(K.Column{id, deps, own} <> rest, g), a, b) == K.has(K.reachable(g, a), b) : Bool}, id, a,
        +y => Equal.trans(Bool, K.reaches(K.reach_table(K.Column{id, deps, own} <> rest, g), a, b), K.has(K.reachable(g, id), b), K.has(K.reachable(g, a), b), L.pick_t(Bool, K.has(K.reachable(g, id), b), K.reaches(K.reach_table(rest, g), a, b), Nat.is_eq(id, a), y), Equal.cong(Nat, Bool, w => K.has(K.reachable(g, w), b), id, a, N.eq_of_is_eq(id, a, y))),
        +n => Equal.trans(Bool, K.reaches(K.reach_table(K.Column{id, deps, own} <> rest, g), a, b), K.reaches(K.reach_table(rest, g), a, b), K.has(K.reachable(g, a), b), L.pick_f(Bool, K.has(K.reachable(g, id), b), K.reaches(K.reach_table(rest, g), a, b), Nat.is_eq(id, a), n), reaches_tab(rest, g, a, b, S.has_split_tail(id, K.ids(rest), a, n, h))))

def reaches_g(+g: List<&2, K.Column>, +a: Nat, +b: Nat, +h: {K.has(K.ids(g), a) == True{} : Bool}) -> {K.reaches(K.reach_table(g, g), a, b) == K.has(K.reachable(g, a), b) : Bool}:
  reaches_tab(g, g, a, b, h)

def pos_cat(+p1: List<&2, Nat>, +p2: List<&2, Nat>, +hp: {Laws.positive(p1) == True{} : Bool}) -> {Laws.positive(List.append(&2, Nat, p1, p2)) == True{} : Bool}:
  match p1:
    case Nil{}:
      L.absurd_ft({Laws.positive(List.append(&2, Nat, Nil{}, p2)) == True{} : Bool}, hp)
    case +k <> +r:
      {==}

def path_cat(+p1: List<&2, Nat>, +p2: List<&2, Nat>, +g: List<&2, K.Column>, +a: Nat, +b: Nat, +c: Nat, +e1: {Laws.path_follows(p1, g, a, b) == True{} : Bool}, +e2: {Laws.path_follows(p2, g, b, c) == True{} : Bool}) -> {Laws.path_follows(List.append(&2, Nat, p1, p2), g, a, c) == True{} : Bool}:
  match p1:
    case Nil{}:
      L.subst(Nat, b, a, w => {Laws.path_follows(p2, g, w, c) == True{} : Bool}, Equal.sym(Nat, a, b, N.eq_of_is_eq(a, b, e1)), e2)
    case +k <> +r:
      L.and_i(K.has(K.deps_of(g, a), k), Laws.path_follows(List.append(&2, Nat, r, p2), g, k, c), L.and_l(K.has(K.deps_of(g, a), k), Laws.path_follows(r, g, k, b), e1), path_cat(r, p2, g, k, b, c, L.and_r(K.has(K.deps_of(g, a), k), Laws.path_follows(r, g, k, b), e1), e2))

def trans_aux(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +a: Nat, +b: Nat, +c: Nat, +lac: {K.has(K.ids(g), a) && K.has(K.ids(g), c) == True{} : Bool}, +pa: P.PP(g, a, b, List.length(&2, K.Column, g)), +pb: P.PP(g, b, c, List.length(&2, K.Column, g))) -> {K.has(K.reachable(g, a), c) == True{} : Bool}:
  match pa:
    case Tuple{p1, e1}:
      match pb:
        case Tuple{p2, e2}:
          RC.pos_reach(g, v, a, c, lac, List.append(&2, Nat, p1, p2),
            L.and_i(Laws.positive(List.append(&2, Nat, p1, p2)), Laws.path_follows(List.append(&2, Nat, p1, p2), g, a, c),
              pos_cat(p1, p2, L.and_l(Laws.positive(p1), Laws.path_follows(p1, g, a, b), L.and_l(Bool.and(Laws.positive(p1), Laws.path_follows(p1, g, a, b)), Nat.is_le(List.length(&2, Nat, p1), List.length(&2, K.Column, g)), e1))),
              path_cat(p1, p2, g, a, b, c, L.and_r(Laws.positive(p1), Laws.path_follows(p1, g, a, b), L.and_l(Bool.and(Laws.positive(p1), Laws.path_follows(p1, g, a, b)), Nat.is_le(List.length(&2, Nat, p1), List.length(&2, K.Column, g)), e1)), L.and_r(Laws.positive(p2), Laws.path_follows(p2, g, b, c), L.and_l(Bool.and(Laws.positive(p2), Laws.path_follows(p2, g, b, c)), Nat.is_le(List.length(&2, Nat, p2), List.length(&2, K.Column, g)), e2)))))

def reach_trans(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +a: Nat, +b: Nat, +c: Nat, +lac: {K.has(K.ids(g), a) && K.has(K.ids(g), c) == True{} : Bool}, +hab: {K.has(K.reachable(g, a), b) == True{} : Bool}, +hbc: {K.has(K.reachable(g, b), c) == True{} : Bool}) -> {K.has(K.reachable(g, a), c) == True{} : Bool}:
  trans_aux(g, v, a, b, c, lac, RB.pack(g, a, b, hab), RB.pack(g, b, c, hbc))

def bdec(-G: Type, b: Bool, yes: {b == True{} : Bool} -> G, no: {b == False{} : Bool} -> G) -> G:
  match b:
    case True{}:
      yes({==})
    case False{}:
      no({==})

def dep_listed(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +c: Nat, +d: Nat, +lc: {K.has(K.ids(g), c) == True{} : Bool}, +hd: {K.has(K.deps_of(g, c), d) == True{} : Bool}) -> {K.has(K.ids(g), d) == True{} : Bool}:
  S.subset_has(K.deps_of(g, c), K.ids(g), d, G.deps_in(g, K.ids(g), c, RC.vi_cols(g, v), lc), hd)

def dep_reach(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +c: Nat, +d: Nat, +lc: {K.has(K.ids(g), c) == True{} : Bool}, +hd: {K.has(K.deps_of(g, c), d) == True{} : Bool}) -> {K.has(K.reachable(g, c), d) == True{} : Bool}:
  RC.pos_reach(g, v, c, d, L.and_i(K.has(K.ids(g), c), K.has(K.ids(g), d), lc, dep_listed(g, v, c, d, lc, hd)), [d], L.and_i(K.has(K.deps_of(g, c), d), Nat.is_eq(d, d), hd, N.is_eq_refl(d)))

def same_loop_loop(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +c: Nat, +d: Nat, +lc: {K.has(K.ids(g), c) == True{} : Bool}, +ld: {K.has(K.ids(g), d) == True{} : Bool}, +h: {K.same_loop(K.reach_table(g, g), c, d) == True{} : Bool}) -> {K.on_loop(g, c) == True{} : Bool}:
  reach_trans(g, v, c, d, c, L.and_i(K.has(K.ids(g), c), K.has(K.ids(g), c), lc, lc),
    L.subst(Bool, K.reaches(K.reach_table(g, g), c, d), K.has(K.reachable(g, c), d), w => {w == True{} : Bool}, reaches_g(g, c, d, lc), L.and_l(K.reaches(K.reach_table(g, g), c, d), K.reaches(K.reach_table(g, g), d, c), h)),
    L.subst(Bool, K.reaches(K.reach_table(g, g), d, c), K.has(K.reachable(g, d), c), w => {w == True{} : Bool}, reaches_g(g, d, c, ld), L.and_r(K.reaches(K.reach_table(g, g), c, d), K.reaches(K.reach_table(g, g), d, c), h)))

def nonloop_not_same(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +c: Nat, +d: Nat, +lc: {K.has(K.ids(g), c) == True{} : Bool}, +ld: {K.has(K.ids(g), d) == True{} : Bool}, +nl: {K.on_loop(g, c) == False{} : Bool}) -> {K.same_loop(K.reach_table(g, g), c, d) == False{} : Bool}:
  bdec({K.same_loop(K.reach_table(g, g), c, d) == False{} : Bool}, K.same_loop(K.reach_table(g, g), c, d),
    +y => L.clash({K.same_loop(K.reach_table(g, g), c, d) == False{} : Bool}, K.on_loop(g, c), same_loop_loop(g, v, c, d, lc, ld, y), nl),
    +n => n)

def outside_not_same(+g: List<&2, K.Column>, +c: Nat, +d: Nat, +ld: {K.has(K.ids(g), d) == True{} : Bool}, +out: {K.has(K.reachable(g, d), c) == False{} : Bool}) -> {K.same_loop(K.reach_table(g, g), c, d) == False{} : Bool}:
  L.and_f_r(K.reaches(K.reach_table(g, g), c, d), K.reaches(K.reach_table(g, g), d, c), Equal.trans(Bool, K.reaches(K.reach_table(g, g), d, c), K.has(K.reachable(g, d), c), False{}, reaches_g(g, d, c, ld), out))

def loop_reaches(+g: List<&2, K.Column>, +c: Nat, +lc: {K.has(K.ids(g), c) == True{} : Bool}) -> {K.reaches(K.reach_table(g, g), c, c) == K.on_loop(g, c) : Bool}:
  reaches_g(g, c, c, lc)
