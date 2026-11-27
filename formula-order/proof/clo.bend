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

# Every listed id is pending or has all its dependencies in rs.
def Clo(l: List<&2, Nat>, +g: List<&2, K.Column>, +rs: List<&2, Nat>, +pend: List<&2, Nat>) -> Data:
  match l:
    case Nil{}:
      Unit
    case +x <> +t:
      Sigma<&2, &2, Either<&2, &2, {K.has(pend, x) == True{} : Bool}, {K.subset(K.deps_of(g, x), rs) == True{} : Bool}>, c => Clo(t, g, rs, pend)>

def clo_get(+l: List<&2, Nat>, +g: List<&2, K.Column>, +rs: List<&2, Nat>, +pend: List<&2, Nat>, +x: Nat, +c: Clo(l, g, rs, pend), +h: {K.has(l, x) == True{} : Bool}) -> Either<&2, &2, {K.has(pend, x) == True{} : Bool}, {K.subset(K.deps_of(g, x), rs) == True{} : Bool}>:
  match l:
    case Nil{}:
      L.absurd_ft(Either<&2, &2, {K.has(pend, x) == True{} : Bool}, {K.subset(K.deps_of(g, x), rs) == True{} : Bool}>, h)
    case +k <> +t:
      match c:
        case Tuple{ek, rest}:
          S.has_split(Either<&2, &2, {K.has(pend, x) == True{} : Bool}, {K.subset(K.deps_of(g, x), rs) == True{} : Bool}>, k, t, x, h,
            +y => L.subst(Nat, k, x, w => Either<&2, &2, {K.has(pend, w) == True{} : Bool}, {K.subset(K.deps_of(g, w), rs) == True{} : Bool}>, N.eq_of_is_eq(k, x, y), ek),
            +r => clo_get(t, g, rs, pend, x, rest, r))

# Every listed id has all its dependencies in rs.
def Closed(l: List<&2, Nat>, +g: List<&2, K.Column>, +rs: List<&2, Nat>) -> Data:
  match l:
    case Nil{}:
      Unit
    case +x <> +t:
      Sigma<&2, &2, {K.subset(K.deps_of(g, x), rs) == True{} : Bool}, c => Closed(t, g, rs)>

def closed_get(+l: List<&2, Nat>, +g: List<&2, K.Column>, +rs: List<&2, Nat>, +x: Nat, +c: Closed(l, g, rs), +h: {K.has(l, x) == True{} : Bool}) -> {K.subset(K.deps_of(g, x), rs) == True{} : Bool}:
  match l:
    case Nil{}:
      L.absurd_ft({K.subset(K.deps_of(g, x), rs) == True{} : Bool}, h)
    case +k <> +t:
      match c:
        case Tuple{ek, rest}:
          S.has_split({K.subset(K.deps_of(g, x), rs) == True{} : Bool}, k, t, x, h,
            +y => L.subst(Nat, k, x, w => {K.subset(K.deps_of(g, w), rs) == True{} : Bool}, N.eq_of_is_eq(k, x, y), ek),
            +r => closed_get(t, g, rs, x, rest, r))

def clo_closed(+l: List<&2, Nat>, +g: List<&2, K.Column>, +rs: List<&2, Nat>, +c: Clo(l, g, rs, Nil{})) -> Closed(l, g, rs):
  match l:
    case Nil{}:
      Unit{}
    case +x <> +t:
      match c:
        case Tuple{ek, rest}:
          match ek:
            case Inl{a}:
              L.absurd_ft(Closed(x <> t, g, rs), a)
            case Inr{b}:
              Tuple{b, clo_closed(t, g, rs, rest)}

# In a closed set, every path from a covered node stays inside.
def path_in_aux(+p: List<&2, Nat>, +g: List<&2, K.Column>, +rs: List<&2, Nat>, +node: Nat, +t: Nat, +c: Closed(rs, g, rs), +cov: {K.has(rs, node) == True{} : Bool}, +pf: {Laws.path_follows(p, g, node, t) == True{} : Bool}) -> {K.has(rs, t) == True{} : Bool}:
  match p:
    case Nil{}:
      L.subst(Nat, node, t, w => {K.has(rs, w) == True{} : Bool}, N.eq_of_is_eq(node, t, pf), cov)
    case +k <> +r:
      path_in_aux(r, g, rs, k, t, c, S.subset_has(K.deps_of(g, node), rs, k, closed_get(rs, g, rs, node, c, cov), L.and_l(K.has(K.deps_of(g, node), k), Laws.path_follows(r, g, k, t), pf)), L.and_r(K.has(K.deps_of(g, node), k), Laws.path_follows(r, g, k, t), pf))

def path_in(+p: List<&2, Nat>, +g: List<&2, K.Column>, +rs: List<&2, Nat>, +from: Nat, +t: Nat, +c: Closed(rs, g, rs), +s: {K.subset(K.deps_of(g, from), rs) == True{} : Bool}, +ok: {Laws.positive(p) && Laws.path_follows(p, g, from, t) == True{} : Bool}) -> {K.has(rs, t) == True{} : Bool}:
  match p:
    case Nil{}:
      L.absurd_ft({K.has(rs, t) == True{} : Bool}, L.and_l(False{}, Laws.path_follows(Nil{}, g, from, t), ok))
    case +next <> +rest:
      path_in_aux(rest, g, rs, next, t, c, S.subset_has(K.deps_of(g, from), rs, next, s, L.and_l(K.has(K.deps_of(g, from), next), Laws.path_follows(rest, g, next, t), L.and_r(True{}, Laws.path_follows(next <> rest, g, from, t), ok))), L.and_r(K.has(K.deps_of(g, from), next), Laws.path_follows(rest, g, next, t), L.and_r(True{}, Laws.path_follows(next <> rest, g, from, t), ok)))

# One layer of the walk: expand the frontier from the seen list.
def ex(+fr: List<&2, Nat>, +g: List<&2, K.Column>, +seen: List<&2, Nat>) -> K.Frontier:
  K.expand(fr, g, K.Frontier{seen, Nil{}})

def clo_elem(+x: Nat, +g: List<&2, K.Column>, +seen: List<&2, Nat>, +fr: List<&2, Nat>, +e: Either<&2, &2, {K.has(fr, x) == True{} : Bool}, {K.subset(K.deps_of(g, x), seen) == True{} : Bool}>) -> {K.subset(K.deps_of(g, x), D.fseen(ex(fr, g, seen))) == True{} : Bool}:
  match e:
    case Inl{hf}:
      E.e_cover_sub(K.deps_of(g, x), fr, g, K.Frontier{seen, Nil{}}, x, hf, T.subset_refl(K.deps_of(g, x)))
    case Inr{s}:
      T.subset_trans(K.deps_of(g, x), seen, D.fseen(ex(fr, g, seen)), s, E.e_subs(seen, fr, g, K.Frontier{seen, Nil{}}, T.subset_refl(seen)))

def clo_new(+l: List<&2, Nat>, +g: List<&2, K.Column>, +seen: List<&2, Nat>, +fr: List<&2, Nat>, +old: Clo(seen, g, seen, fr), +hl: {K.subset(l, D.fseen(ex(fr, g, seen))) == True{} : Bool}) -> Clo(l, g, D.fseen(ex(fr, g, seen)), D.fnext(ex(fr, g, seen))):
  match l:
    case Nil{}:
      Unit{}
    case +x <> +t:
      Tuple{
        L.or_cases(Either<&2, &2, {K.has(D.fnext(ex(fr, g, seen)), x) == True{} : Bool}, {K.subset(K.deps_of(g, x), D.fseen(ex(fr, g, seen))) == True{} : Bool}>, K.has(seen, x), K.has(D.fnext(ex(fr, g, seen)), x), E.e_newor(fr, g, K.Frontier{seen, Nil{}}, x, L.and_l(K.has(D.fseen(ex(fr, g, seen)), x), K.subset(t, D.fseen(ex(fr, g, seen))), hl)),
          +a => Inr{clo_elem(x, g, seen, fr, clo_get(seen, g, seen, fr, x, old, a))},
          +b => Inl{b}),
        clo_new(t, g, seen, fr, old, L.and_r(K.has(D.fseen(ex(fr, g, seen)), x), K.subset(t, D.fseen(ex(fr, g, seen))), hl))}
