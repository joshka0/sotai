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
import ./sched2.bend as D

def RFE(+deps: List<&2, Nat>, +id: Nat, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>) -> Data:
  Sigma<&2, &2, Nat, d => Sigma<&2, &2, {K.has(deps, d) == True{} : Bool}, a => Sigma<&2, &2, {K.has(pl, d) == False{} : Bool}, b => {K.same_loop(rs, id, d) == False{} : Bool}>>>

def rfe_cons(+dep: Nat, +rest: List<&2, Nat>, +id: Nat, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>, +a: RFE(rest, id, rs, pl)) -> RFE(dep <> rest, id, rs, pl):
  match a:
    case Tuple{d, Tuple{x, Tuple{y, z}}}:
      Tuple{d, Tuple{S.has_there(dep, rest, d, x), Tuple{y, z}}}

def ready_false_ex(+deps: List<&2, Nat>, +id: Nat, +rs: List<&2, K.Reach>, +pl: List<&2, Nat>, +e: {K.ready(deps, id, rs, pl) == False{} : Bool}) -> RFE(deps, id, rs, pl):
  match deps:
    case Nil{}:
      L.absurd(RFE(Nil{}, id, rs, pl), e)
    case +dep <> +rest:
      RT.bdec(RFE(dep <> rest, id, rs, pl), K.has(pl, dep) || K.same_loop(rs, id, dep),
        +t => rfe_cons(dep, rest, id, rs, pl, ready_false_ex(rest, id, rs, pl, L.and_t_r(K.has(pl, dep) || K.same_loop(rs, id, dep), K.ready(rest, id, rs, pl), t, e))),
        +n => Tuple{dep, Tuple{S.has_here(dep, rest, dep, N.is_eq_refl(dep)), Tuple{L.or_f_l(K.has(pl, dep), K.same_loop(rs, id, dep), n), L.or_f_r(K.has(pl, dep), K.same_loop(rs, id, dep), n)}}})

def deps_of_input(+xs: List<&2, K.Column>, +id: Nat, +d: List<&2, Nat>, +o: Maybe<&2, K.Error>, +e: {Laws.input_column(xs, id) == Some{K.Column{id, d, o}} : Maybe<&2, K.Column>}) -> {K.deps_of(xs, id) == d : List<&2, Nat>}:
  match xs:
    case Nil{}:
      L.none_not_some(K.Column, {K.deps_of(Nil{}, id) == d : List<&2, Nat>}, K.Column{id, d, o}, e)
    case K.Column{+kid, +kdeps, +kown} <> +rest:
      N.eq_dec({K.deps_of(K.Column{kid, kdeps, kown} <> rest, id) == d : List<&2, Nat>}, kid, id,
        +y => Equal.trans(List<&2, Nat>, K.deps_of(K.Column{kid, kdeps, kown} <> rest, id), kdeps, d, G.pick_deps_t(kid, id, kdeps, K.deps_of(rest, id), Nat.is_eq(kid, id), y), Equal.cong(K.Column, List<&2, Nat>, w => D.coldeps(w), K.Column{kid, kdeps, kown}, K.Column{id, d, o}, L.some_inj(K.Column, K.Column{kid, kdeps, kown}, K.Column{id, d, o}, Equal.trans(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, Laws.input_column(K.Column{kid, kdeps, kown} <> rest, id), Some{K.Column{id, d, o}}, Equal.sym(Maybe<&2, K.Column>, Laws.input_column(K.Column{kid, kdeps, kown} <> rest, id), Some{K.Column{kid, kdeps, kown}}, L.pick_t(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, Laws.input_column(rest, id), Nat.is_eq(kid, id), y)), e)))),
        +n => Equal.trans(List<&2, Nat>, K.deps_of(K.Column{kid, kdeps, kown} <> rest, id), K.deps_of(rest, id), d, G.pick_deps_f(kdeps, K.deps_of(rest, id), Nat.is_eq(kid, id), n), deps_of_input(rest, id, d, o, Equal.trans(Maybe<&2, K.Column>, Laws.input_column(rest, id), Laws.input_column(K.Column{kid, kdeps, kown} <> rest, id), Some{K.Column{id, d, o}}, Equal.sym(Maybe<&2, K.Column>, Laws.input_column(K.Column{kid, kdeps, kown} <> rest, id), Laws.input_column(rest, id), L.pick_f(Maybe<&2, K.Column>, Some{K.Column{kid, kdeps, kown}}, Laws.input_column(rest, id), Nat.is_eq(kid, id), n)), e))))

def rtrans(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +a: Nat, +b: Nat, +c: Nat, +la: {K.has(K.ids(g), a) == True{} : Bool}, +lb: {K.has(K.ids(g), b) == True{} : Bool}, +lc: {K.has(K.ids(g), c) == True{} : Bool}, +hab: {K.reaches(K.reach_table(g, g), a, b) == True{} : Bool}, +hbc: {K.reaches(K.reach_table(g, g), b, c) == True{} : Bool}) -> {K.reaches(K.reach_table(g, g), a, c) == True{} : Bool}:
  L.subst(Bool, K.has(K.reachable(g, a), c), K.reaches(K.reach_table(g, g), a, c), w => {w == True{} : Bool}, Equal.sym(Bool, K.reaches(K.reach_table(g, g), a, c), K.has(K.reachable(g, a), c), RT.reaches_g(g, a, c, la)),
    RT.reach_trans(g, v, a, b, c, L.and_i(K.has(K.ids(g), a), K.has(K.ids(g), c), la, lc),
      L.subst(Bool, K.reaches(K.reach_table(g, g), a, b), K.has(K.reachable(g, a), b), w => {w == True{} : Bool}, RT.reaches_g(g, a, b, la), hab),
      L.subst(Bool, K.reaches(K.reach_table(g, g), b, c), K.has(K.reachable(g, b), c), w => {w == True{} : Bool}, RT.reaches_g(g, b, c, lb), hbc)))

def rtrans_false(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +x: Nat, +u: Nat, +dep: Nat, +lx: {K.has(K.ids(g), x) == True{} : Bool}, +lu: {K.has(K.ids(g), u) == True{} : Bool}, +ldep: {K.has(K.ids(g), dep) == True{} : Bool}, +hxu: {K.reaches(K.reach_table(g, g), x, u) == True{} : Bool}, +hud: {K.reaches(K.reach_table(g, g), u, dep) == True{} : Bool}) -> {K.reaches(K.reach_table(g, g), x, dep) == True{} : Bool}:
  rtrans(g, v, x, u, dep, lx, lu, ldep, hxu, hud)

def chain_ok(+l: List<&2, Nat>, +rs: List<&2, K.Reach>, +u: Nat) -> Bool:
  match l:
    case Nil{}:
      True{}
    case +x <> +rest:
      K.reaches(rs, u, x) && Bool.not(K.reaches(rs, x, u)) && chain_ok(rest, rs, u)

def chain_tail(+x: Nat, +rest: List<&2, Nat>, +rs: List<&2, K.Reach>, +u: Nat, +e: {chain_ok(x <> rest, rs, u) == True{} : Bool}) -> {chain_ok(rest, rs, u) == True{} : Bool}:
  L.and_r(K.reaches(rs, u, x) && Bool.not(K.reaches(rs, x, u)), chain_ok(rest, rs, u), e)

def chain_head_a(+x: Nat, +rest: List<&2, Nat>, +rs: List<&2, K.Reach>, +u: Nat, +e: {chain_ok(x <> rest, rs, u) == True{} : Bool}) -> {K.reaches(rs, u, x) == True{} : Bool}:
  L.and_l(K.reaches(rs, u, x), Bool.not(K.reaches(rs, x, u)), L.and_l(K.reaches(rs, u, x) && Bool.not(K.reaches(rs, x, u)), chain_ok(rest, rs, u), e))

def chain_head_b(+x: Nat, +rest: List<&2, Nat>, +rs: List<&2, K.Reach>, +u: Nat, +e: {chain_ok(x <> rest, rs, u) == True{} : Bool}) -> {Bool.not(K.reaches(rs, x, u)) == True{} : Bool}:
  L.and_r(K.reaches(rs, u, x), Bool.not(K.reaches(rs, x, u)), L.and_l(K.reaches(rs, u, x) && Bool.not(K.reaches(rs, x, u)), chain_ok(rest, rs, u), e))

def chain_nomem(+l: List<&2, Nat>, +rs: List<&2, K.Reach>, +u: Nat, +ok: {chain_ok(l, rs, u) == True{} : Bool}, +h: {K.has(l, u) == True{} : Bool}) -> {True{} == False{} : Bool}:
  match l:
    case Nil{}:
      L.absurd_ft({True{} == False{} : Bool}, h)
    case +x <> +rest:
      S.has_split({True{} == False{} : Bool}, x, rest, u, h,
        +y => L.clash({True{} == False{} : Bool}, K.reaches(rs, u, u), L.subst(Nat, x, u, w => {K.reaches(rs, u, w) == True{} : Bool}, N.eq_of_is_eq(x, u, y), chain_head_a(x, rest, rs, u, ok)), L.not_true(K.reaches(rs, u, u), L.subst(Nat, x, u, w => {Bool.not(K.reaches(rs, w, u)) == True{} : Bool}, N.eq_of_is_eq(x, u, y), chain_head_b(x, rest, rs, u, ok)))),
        +r => chain_nomem(rest, rs, u, chain_tail(x, rest, rs, u, ok), r))

def chain_lift(+l: List<&2, Nat>, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +dep: Nat, +u: Nat, +ldep: {K.has(K.ids(g), dep) == True{} : Bool}, +lu: {K.has(K.ids(g), u) == True{} : Bool}, +lsub: {K.subset(l, K.ids(g)) == True{} : Bool}, +hud: {K.reaches(K.reach_table(g, g), u, dep) == True{} : Bool}, +ok: {chain_ok(l, K.reach_table(g, g), dep) == True{} : Bool}) -> {chain_ok(l, K.reach_table(g, g), u) == True{} : Bool}:
  match l:
    case Nil{}:
      {==}
    case +x <> +rest:
      L.and_i(K.reaches(K.reach_table(g, g), u, x) && Bool.not(K.reaches(K.reach_table(g, g), x, u)), chain_ok(rest, K.reach_table(g, g), u),
        L.and_i(K.reaches(K.reach_table(g, g), u, x), Bool.not(K.reaches(K.reach_table(g, g), x, u)),
          rtrans(g, v, u, dep, x, lu, ldep, L.and_l(K.has(K.ids(g), x), K.subset(rest, K.ids(g)), lsub), hud, chain_head_a(x, rest, K.reach_table(g, g), dep, ok)),
          RT.bdec({Bool.not(K.reaches(K.reach_table(g, g), x, u)) == True{} : Bool}, K.reaches(K.reach_table(g, g), x, u),
            +t => L.clash({Bool.not(K.reaches(K.reach_table(g, g), x, u)) == True{} : Bool}, Bool.not(K.reaches(K.reach_table(g, g), x, dep)), chain_head_b(x, rest, K.reach_table(g, g), dep, ok), L.subst(Bool, True{}, K.reaches(K.reach_table(g, g), x, dep), w => {Bool.not(w) == False{} : Bool}, Equal.sym(Bool, K.reaches(K.reach_table(g, g), x, dep), True{}, rtrans_false(g, v, x, u, dep, L.and_l(K.has(K.ids(g), x), K.subset(rest, K.ids(g)), lsub), lu, ldep, t, hud)), {==})),
            +n => L.not_false(K.reaches(K.reach_table(g, g), x, u), n))),
        chain_lift(rest, g, v, dep, u, ldep, lu, L.and_r(K.has(K.ids(g), x), K.subset(rest, K.ids(g)), lsub), hud, chain_tail(x, rest, K.reach_table(g, g), dep, ok)))

def CH(+g: List<&2, K.Column>, +u: Nat, +k: Nat) -> Data:
  Sigma<&2, &2, List<&2, Nat>, l => Sigma<&2, &2, {List.length(&2, Nat, l) == k : Nat}, a => Sigma<&2, &2, {K.unique(l) == True{} : Bool}, b => Sigma<&2, &2, {K.subset(l, K.ids(g)) == True{} : Bool}, c => {chain_ok(l, K.reach_table(g, g), u) == True{} : Bool}>>>>

def chain_step3(+k2: Nat, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +u: Nat, +dep: Nat, +ldep: {K.has(K.ids(g), dep) == True{} : Bool}, +lu: {K.has(K.ids(g), u) == True{} : Bool}, +rud: {K.reaches(K.reach_table(g, g), u, dep) == True{} : Bool}, +rdu: {K.reaches(K.reach_table(g, g), dep, u) == False{} : Bool}, +ch: CH(g, dep, k2)) -> CH(g, u, 1n+k2):
  match ch:
    case Tuple{l, Tuple{hl, Tuple{hu2, Tuple{hs2, hok}}}}:
      Tuple{dep <> l, Tuple{Equal.cong(Nat, Nat, w => 1n+w, List.length(&2, Nat, l), k2, hl), Tuple{
        C.unique_cons(dep, l, RT.bdec({K.has(l, dep) == False{} : Bool}, K.has(l, dep), +t => L.absurd({K.has(l, dep) == False{} : Bool}, chain_nomem(l, K.reach_table(g, g), dep, hok, t)), +n => n), hu2),
        Tuple{T.sub_cons(dep, l, K.ids(g), ldep, hs2),
          L.and_i(K.reaches(K.reach_table(g, g), u, dep) && Bool.not(K.reaches(K.reach_table(g, g), dep, u)), chain_ok(l, K.reach_table(g, g), u),
            L.and_i(K.reaches(K.reach_table(g, g), u, dep), Bool.not(K.reaches(K.reach_table(g, g), dep, u)), rud, L.not_false(K.reaches(K.reach_table(g, g), dep, u), rdu)),
            chain_lift(l, g, v, dep, u, ldep, lu, hs2, rud, hok))}}}}

def chain_step2(+k2: Nat, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +pl: List<&2, Nat>, +u: Nat, +d: List<&2, Nat>, +lu: {K.has(K.ids(g), u) == True{} : Bool}, +dd: {K.deps_of(g, u) == d : List<&2, Nat>}, +rfe: RFE(d, u, K.reach_table(g, g), pl), rec: @x: Nat -> {K.has(pl, x) == False{} : Bool} -> {K.has(K.ids(g), x) == True{} : Bool} -> CH(g, x, k2)) -> CH(g, u, 1n+k2):
  match rfe:
    case Tuple{dep, Tuple{hdep, Tuple{hP, hs}}}:
      chain_step3(k2, g, v, u, dep,
        RT.dep_listed(g, v, u, dep, lu, L.subst(List<&2, Nat>, d, K.deps_of(g, u), w => {K.has(w, dep) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.deps_of(g, u), d, dd), hdep)),
        lu,
        L.subst(Bool, K.has(K.reachable(g, u), dep), K.reaches(K.reach_table(g, g), u, dep), w => {w == True{} : Bool}, Equal.sym(Bool, K.reaches(K.reach_table(g, g), u, dep), K.has(K.reachable(g, u), dep), RT.reaches_g(g, u, dep, lu)), RT.dep_reach(g, v, u, dep, lu, L.subst(List<&2, Nat>, d, K.deps_of(g, u), w => {K.has(w, dep) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.deps_of(g, u), d, dd), hdep))),
        L.and_t_r(K.reaches(K.reach_table(g, g), u, dep), K.reaches(K.reach_table(g, g), dep, u), L.subst(Bool, K.has(K.reachable(g, u), dep), K.reaches(K.reach_table(g, g), u, dep), w => {w == True{} : Bool}, Equal.sym(Bool, K.reaches(K.reach_table(g, g), u, dep), K.has(K.reachable(g, u), dep), RT.reaches_g(g, u, dep, lu)), RT.dep_reach(g, v, u, dep, lu, L.subst(List<&2, Nat>, d, K.deps_of(g, u), w => {K.has(w, dep) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.deps_of(g, u), d, dd), hdep))), hs),
        rec(dep, hP, RT.dep_listed(g, v, u, dep, lu, L.subst(List<&2, Nat>, d, K.deps_of(g, u), w => {K.has(w, dep) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.deps_of(g, u), d, dd), hdep))))

def chain_step1(+k2: Nat, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +pl: List<&2, Nat>, +u: Nat, +hu: {K.has(pl, u) == False{} : Bool}, +lu: {K.has(K.ids(g), u) == True{} : Bool}, +nrg: D.NR(g, K.reach_table(g, g), pl, u), rec: @x: Nat -> {K.has(pl, x) == False{} : Bool} -> {K.has(K.ids(g), x) == True{} : Bool} -> CH(g, x, k2)) -> CH(g, u, 1n+k2):
  match nrg:
    case Tuple{d, Tuple{o, Tuple{e, f}}}:
      chain_step2(k2, g, v, pl, u, d, lu, deps_of_input(g, u, d, o, e),
        ready_false_ex(d, u, K.reach_table(g, g), pl,
          L.or_cases({K.ready(d, u, K.reach_table(g, g), pl) == False{} : Bool}, K.has(pl, u), Bool.not(K.ready(d, u, K.reach_table(g, g), pl)), f,
            +l => L.clash({K.ready(d, u, K.reach_table(g, g), pl) == False{} : Bool}, K.has(pl, u), l, hu),
            +r => L.not_true(K.ready(d, u, K.reach_table(g, g), pl), r))),
        rec)

def chain(+k: Nat, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +pl: List<&2, Nat>, +nr: {D.no_ready(g, K.reach_table(g, g), pl) == True{} : Bool}, +u: Nat, +hu: {K.has(pl, u) == False{} : Bool}, +lu: {K.has(K.ids(g), u) == True{} : Bool}) -> CH(g, u, k):
  match k:
    case 0n:
      Tuple{Nil{}, Tuple{{==}, Tuple{{==}, Tuple{{==}, {==}}}}}
    case 1n+(+k2):
      chain_step1(k2, g, v, pl, u, hu, lu, D.nr_get(g, K.reach_table(g, g), pl, u, lu, nr), x => hx => lx => chain(k2, g, v, pl, nr, x, hx, lx))

def no_unplaced2(+g: List<&2, K.Column>, +x: Nat, +ch: CH(g, x, 1n+List.length(&2, K.Column, g))) -> {True{} == False{} : Bool}:
  match ch:
    case Tuple{l, Tuple{hl, Tuple{hu, Tuple{hs, hok}}}}:
      L.clash({True{} == False{} : Bool}, Nat.is_le(1n+List.length(&2, K.Column, g), List.length(&2, K.Column, g)),
        L.subst(Nat, List.length(&2, Nat, l), 1n+List.length(&2, K.Column, g), w => {Nat.is_le(w, List.length(&2, K.Column, g)) == True{} : Bool}, hl,
          L.subst(Nat, List.length(&2, Nat, K.ids(g)), List.length(&2, K.Column, g), w => {Nat.is_le(List.length(&2, Nat, l), w) == True{} : Bool}, G.len_ids(g), C.card_le(l, K.ids(g), hu, hs))),
        N.not_le_succ(List.length(&2, K.Column, g)))

def no_unplaced(+g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +pl: List<&2, Nat>, +nr: {D.no_ready(g, K.reach_table(g, g), pl) == True{} : Bool}, +x: Nat, +hx: {K.has(pl, x) == False{} : Bool}, +lx: {K.has(K.ids(g), x) == True{} : Bool}) -> {True{} == False{} : Bool}:
  no_unplaced2(g, x, chain(1n+List.length(&2, K.Column, g), g, v, pl, nr, x, hx, lx))

# When no column is ready, every id is placed.
def all_placed(+l: List<&2, Nat>, +g: List<&2, K.Column>, +v: {K.valid_input(g) == True{} : Bool}, +pl: List<&2, Nat>, +nr: {D.no_ready(g, K.reach_table(g, g), pl) == True{} : Bool}, +hl: {K.subset(l, K.ids(g)) == True{} : Bool}) -> {K.subset(l, pl) == True{} : Bool}:
  match l:
    case Nil{}:
      {==}
    case +x <> +rest:
      T.sub_cons(x, rest, pl,
        RT.bdec({K.has(pl, x) == True{} : Bool}, K.has(pl, x), +t => t, +f => L.absurd({K.has(pl, x) == True{} : Bool}, no_unplaced(g, v, pl, nr, x, f, L.and_l(K.has(K.ids(g), x), K.subset(rest, K.ids(g)), hl)))),
        all_placed(rest, g, v, pl, nr, L.and_r(K.has(K.ids(g), x), K.subset(rest, K.ids(g)), hl)))
