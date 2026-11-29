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
import ./paths.bend as P

def PairP(+g: List<&2, K.Column>, +src: Nat, +k: Nat, +st: K.Frontier) -> Data:
  Sigma<&2, &2, P.AllPP(D.fseen(st), g, src, k), c => P.AllPZ(D.fnext(st), g, src, k)>

def pair_cons(+g: List<&2, K.Column>, +src: Nat, +k: Nat, +h: Nat, +seen: List<&2, Nat>, +next: List<&2, Nat>, +pr: PairP(g, src, k, K.Frontier{seen, next}), +pph: P.PP(g, src, h, k)) -> PairP(g, src, k, K.Frontier{h <> seen, h <> next}):
  match pr:
    case Tuple{a, b}:
      Tuple{Tuple{pph, a}, Tuple{P.pp_pz(g, src, h, k, pph), b}}

def d_paths(+xs: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +k: Nat, +seen: List<&2, Nat>, +next: List<&2, Nat>, +pr: PairP(g, src, k, K.Frontier{seen, next}), +c: P.AllPP(xs, g, src, k)) -> PairP(g, src, k, K.discover(xs, K.Frontier{seen, next})):
  match xs:
    case Nil{}:
      pr
    case +h <> +rest:
      match c:
        case Tuple{+pph, +ctail}:
          D.disc_dec(w => PairP(g, src, k, w), h, rest, seen, next,
            +t => d_paths(rest, g, src, k, seen, next, pr, ctail),
            +f => d_paths(rest, g, src, k, h <> seen, h <> next, pair_cons(g, src, k, h, seen, next, pr, pph), ctail))

def d_paths_st(+xs: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +k: Nat, +st: K.Frontier, +pr: PairP(g, src, k, st), +c: P.AllPP(xs, g, src, k)) -> PairP(g, src, k, K.discover(xs, st)):
  match st:
    case K.Frontier{+seen, +next}:
      d_paths(xs, g, src, k, seen, next, pr, c)

# Expanding a frontier whose paths have at most j edges gives paths with at most 1+j edges.
def e_paths(+fr: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +j: Nat, +st: K.Frontier, +pr: PairP(g, src, 1n+j, st), +c: P.AllPZ(fr, g, src, j)) -> PairP(g, src, 1n+j, K.expand(fr, g, st)):
  match fr:
    case Nil{}:
      pr
    case +h <> +rest:
      match c:
        case Tuple{+pz, +crest}:
          e_paths(rest, g, src, j, K.discover(K.deps_of(g, h), st), d_paths_st(K.deps_of(g, h), g, src, 1n+j, st, pr, P.deps_pp(K.deps_of(g, h), g, src, h, j, pz, T.subset_refl(K.deps_of(g, h)))), crest)

def pr_start(+g: List<&2, K.Column>, +src: Nat, +k: Nat, +seen: List<&2, Nat>, +a: P.AllPP(seen, g, src, k)) -> PairP(g, src, k, K.Frontier{seen, Nil{}}):
  Tuple{a, Unit{}}

def bound_le(+f: Nat, +j: Nat, +n: Nat, +hf: {Nat.is_le(Nat.add(f, j), n) == True{} : Bool}) -> {Nat.is_le(j, n) == True{} : Bool}:
  N.le_trans(j, Nat.add(f, j), n, N.le_add_l(f, j), hf)

def walk_b(+f: Nat, +g: List<&2, K.Column>, +st: K.Frontier, +j: Nat, +src: Nat, +t: Nat, +pr: PairP(g, src, j, st), +hf: {Nat.is_le(Nat.add(f, j), List.length(&2, K.Column, g)) == True{} : Bool}, +e: {K.has(K.walk(f, g, st), t) == True{} : Bool}) -> P.PP(g, src, t, List.length(&2, K.Column, g)):
  match f st:
    case 0n K.Frontier{+seen, +pend}:
      match pr:
        case Tuple{hs, hq}:
          P.pp_mono(g, src, t, j, List.length(&2, K.Column, g), bound_le(0n, j, List.length(&2, K.Column, g), hf), P.allpp_get(seen, g, src, j, t, hs, e))
    case 1n+(+q) K.Frontier{+seen, +pend}:
      match pend:
        case Nil{}:
          match pr:
            case Tuple{hs, hq}:
              P.pp_mono(g, src, t, j, List.length(&2, K.Column, g), bound_le(1n+q, j, List.length(&2, K.Column, g), hf), P.allpp_get(seen, g, src, j, t, hs, e))
        case +h <> +rest:
          match pr:
            case Tuple{hs, hq}:
              walk_b(q, g, K.expand(h <> rest, g, K.Frontier{seen, Nil{}}), 1n+j, src, t, e_paths(h <> rest, g, src, j, K.Frontier{seen, Nil{}}, pr_start(g, src, 1n+j, seen, P.allpp_mono(seen, g, src, j, hs)), hq), Equal.trans(Bool, Nat.is_le(Nat.add(q, 1n+j), List.length(&2, K.Column, g)), Nat.is_le(Nat.add(1n+q, j), List.length(&2, K.Column, g)), True{}, Equal.cong(Nat, Bool, w => Nat.is_le(w, List.length(&2, K.Column, g)), Nat.add(q, 1n+j), Nat.add(1n+q, j), N.add_succ_r(q, j)), hf), e)
