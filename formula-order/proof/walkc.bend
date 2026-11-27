import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C
import ./disc.bend as D
import ./expand.bend as E
import ./graph.bend as G
import ./clo.bend as O

def cnt_step(+pn: List<&2, Nat>, +seen: List<&2, Nat>, +ns: List<&2, Nat>, +j: Nat, +hj: {Nat.is_le(j, List.length(&2, Nat, seen)) == True{} : Bool}, +hu: {K.unique(seen) == True{} : Bool}, +hsub: {K.subset(pn, ns) == True{} : Bool}, +hss: {K.subset(seen, ns) == True{} : Bool}, nw: @x: Nat -> {K.has(pn, x) == True{} : Bool} -> {K.has(seen, x) == False{} : Bool}) -> {List.is_empty(&2, Nat, pn) || Nat.is_le(1n+j, List.length(&2, Nat, ns)) == True{} : Bool}:
  match pn:
    case Nil{}:
      {==}
    case +c <> +t:
      N.le_trans(1n+j, 1n+List.length(&2, Nat, seen), List.length(&2, Nat, ns), N.le_succ_mono(j, List.length(&2, Nat, seen), hj),
        C.card_le(c <> seen, ns, C.unique_cons(c, seen, nw(c, S.has_here(c, t, c, N.is_eq_refl(c))), hu), T.sub_cons(c, seen, ns, S.subset_has(c <> t, ns, c, hsub, S.has_here(c, t, c, N.is_eq_refl(c))), hss)))

def has_of_full(+y: Nat, +ys: List<&2, Nat>, +zs: List<&2, Nat>, +hy: {K.has(ys, y) == True{} : Bool}, +hu: {K.unique(zs) == True{} : Bool}, +hs: {K.subset(zs, ys) == True{} : Bool}, +hl: {Nat.is_le(List.length(&2, Nat, ys), List.length(&2, Nat, zs)) == True{} : Bool}) -> {K.has(zs, y) == True{} : Bool}:
  D.bool_dec({K.has(zs, y) == True{} : Bool}, K.has(zs, y),
    +t => t,
    +f => L.clash({K.has(zs, y) == True{} : Bool}, Nat.is_le(1n+List.length(&2, Nat, zs), List.length(&2, Nat, zs)),
      N.le_trans(1n+List.length(&2, Nat, zs), List.length(&2, Nat, ys), List.length(&2, Nat, zs), C.card_le(y <> zs, ys, C.unique_cons(y, zs, f, hu), T.sub_cons(y, zs, ys, hy, hs)), hl),
      N.not_le_succ(List.length(&2, Nat, zs))))

def deps_sub_ids(+fr: List<&2, Nat>, +g: List<&2, K.Column>, +v: {K.columns_valid(g, K.ids(g)) == True{} : Bool}, +hf: {K.subset(fr, K.ids(g)) == True{} : Bool}) -> {E.deps_sub(fr, g, K.ids(g)) == True{} : Bool}:
  match fr:
    case Nil{}:
      {==}
    case +h <> +rest:
      L.and_i(K.subset(K.deps_of(g, h), K.ids(g)), E.deps_sub(rest, g, K.ids(g)), G.deps_in(g, K.ids(g), h, v, L.and_l(K.has(K.ids(g), h), K.subset(rest, K.ids(g)), hf)), deps_sub_ids(rest, g, v, L.and_r(K.has(K.ids(g), h), K.subset(rest, K.ids(g)), hf)))

def closed_end(+seen: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +t: Nat, +p: List<&2, Nat>, +hc: O.Clo(seen, g, seen, Nil{}), +hz: Either<&2, &2, {K.has(Nil{}, src) == True{} : Bool}, {K.subset(K.deps_of(g, src), seen) == True{} : Bool}>, +wit: {Laws.positive(p) && Laws.path_follows(p, g, src, t) == True{} : Bool}) -> {K.has(seen, t) == True{} : Bool}:
  match hz:
    case Inl{h}:
      L.absurd_ft({K.has(seen, t) == True{} : Bool}, h)
    case Inr{s}:
      O.path_in(p, g, seen, src, t, O.clo_closed(seen, g, seen, hc), s, wit)

def full_end(+seen: List<&2, Nat>, +g: List<&2, K.Column>, +j: Nat, +t: Nat, +lst: {K.has(K.ids(g), t) == True{} : Bool}, +hu: {K.unique(seen) == True{} : Bool}, +hi: {K.subset(seen, K.ids(g)) == True{} : Bool}, +hj: {Nat.is_le(j, List.length(&2, Nat, seen)) == True{} : Bool}, +hf: {j == List.length(&2, K.Column, g) : Nat}) -> {K.has(seen, t) == True{} : Bool}:
  has_of_full(t, K.ids(g), seen, lst, hu, hi, L.subst(Nat, List.length(&2, K.Column, g), List.length(&2, Nat, K.ids(g)), w => {Nat.is_le(w, List.length(&2, Nat, seen)) == True{} : Bool}, Equal.sym(Nat, List.length(&2, Nat, K.ids(g)), List.length(&2, K.Column, g), G.len_ids(g)), L.subst(Nat, j, List.length(&2, K.Column, g), w => {Nat.is_le(w, List.length(&2, Nat, seen)) == True{} : Bool}, hf, hj)))

def fresh_new(+seen: List<&2, Nat>, +fr: List<&2, Nat>, +g: List<&2, K.Column>, +x: Nat, +hx: {K.has(D.fnext(O.ex(fr, g, seen)), x) == True{} : Bool}) -> {K.has(seen, x) == False{} : Bool}:
  D.bool_dec({K.has(seen, x) == False{} : Bool}, K.has(seen, x),
    +t => L.absurd_ft({K.has(seen, x) == False{} : Bool}, E.e_nnew(fr, g, K.Frontier{seen, Nil{}}, x, hx, t)),
    +f => f)

def walk_c(+f: Nat, +g: List<&2, K.Column>, +st: K.Frontier, +j: Nat, +src: Nat, +t: Nat, +p: List<&2, Nat>, +v: {K.columns_valid(g, K.ids(g)) == True{} : Bool}, +lst: {K.has(K.ids(g), t) == True{} : Bool}, +wit: {Laws.positive(p) && Laws.path_follows(p, g, src, t) == True{} : Bool}, +hc: O.Clo(D.fseen(st), g, D.fseen(st), D.fnext(st)), +hz: Either<&2, &2, {K.has(D.fnext(st), src) == True{} : Bool}, {K.subset(K.deps_of(g, src), D.fseen(st)) == True{} : Bool}>, +hu: {K.unique(D.fseen(st)) == True{} : Bool}, +hi: {K.subset(D.fseen(st), K.ids(g)) == True{} : Bool}, +hp: {K.subset(D.fnext(st), D.fseen(st)) == True{} : Bool}, +hn: {List.is_empty(&2, Nat, D.fnext(st)) || Nat.is_le(j, List.length(&2, Nat, D.fseen(st))) == True{} : Bool}, +hf: {Nat.add(f, j) == List.length(&2, K.Column, g) : Nat}) -> {K.has(K.walk(f, g, st), t) == True{} : Bool}:
  match f st:
    case 0n K.Frontier{+seen, +pend}:
      match pend:
        case Nil{}:
          closed_end(seen, g, src, t, p, hc, hz, wit)
        case +c <> +tl:
          full_end(seen, g, j, t, lst, hu, hi, hn, hf)
    case 1n+(+q) K.Frontier{+seen, +pend}:
      match pend:
        case Nil{}:
          closed_end(seen, g, src, t, p, hc, hz, wit)
        case +h <> +rest:
          walk_c(q, g, O.ex(h <> rest, g, seen), 1n+j, src, t, p, v, lst, wit,
            O.clo_new(D.fseen(O.ex(h <> rest, g, seen)), g, seen, h <> rest, hc, T.subset_refl(D.fseen(O.ex(h <> rest, g, seen)))),
            Inr{O.clo_elem(src, g, seen, h <> rest, hz)},
            E.e_unique(h <> rest, g, K.Frontier{seen, Nil{}}, hu),
            E.e_sub(h <> rest, g, K.Frontier{seen, Nil{}}, K.ids(g), hi, deps_sub_ids(h <> rest, g, v, T.subset_trans(h <> rest, seen, K.ids(g), hp, hi))),
            E.e_nsub(h <> rest, g, K.Frontier{seen, Nil{}}, {==}),
            cnt_step(D.fnext(O.ex(h <> rest, g, seen)), seen, D.fseen(O.ex(h <> rest, g, seen)), j, hn, hu, E.e_nsub(h <> rest, g, K.Frontier{seen, Nil{}}, {==}), E.e_subs(seen, h <> rest, g, K.Frontier{seen, Nil{}}, T.subset_refl(seen)), x => hx => fresh_new(seen, h <> rest, g, x, hx)),
            Equal.trans(Nat, Nat.add(q, 1n+j), Nat.add(1n+q, j), List.length(&2, K.Column, g), N.add_succ_r(q, j), hf))
