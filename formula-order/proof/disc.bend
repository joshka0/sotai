import Base
import ../Kernel.bend as K
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C

def fseen(+f: K.Frontier) -> List<&2, Nat>:
  match f:
    case K.Frontier{seen, next}:
      seen

def fnext(+f: K.Frontier) -> List<&2, Nat>:
  match f:
    case K.Frontier{seen, next}:
      next

def bool_dec(-G: Type, b: Bool, yes: {b == True{} : Bool} -> G, no: {b == False{} : Bool} -> G) -> G:
  match b:
    case True{}:
      yes({==})
    case False{}:
      no({==})

def disc_t(+h: Nat, +rest: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, +e: {K.has(seen, h) == True{} : Bool}) -> {K.discover(h <> rest, K.Frontier{seen, next}) == K.discover(rest, K.Frontier{seen, next}) : K.Frontier}:
  L.subst(Bool, True{}, K.has(seen, h), w => {K.discover(rest, K.Frontier{Bool.pick(List<&2, Nat>, Bool.not(w), h <> seen, seen), Bool.pick(List<&2, Nat>, Bool.not(w), h <> next, next)}) == K.discover(rest, K.Frontier{seen, next}) : K.Frontier}, Equal.sym(Bool, K.has(seen, h), True{}, e), {==})

def disc_f(+h: Nat, +rest: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, +e: {K.has(seen, h) == False{} : Bool}) -> {K.discover(h <> rest, K.Frontier{seen, next}) == K.discover(rest, K.Frontier{h <> seen, h <> next}) : K.Frontier}:
  L.subst(Bool, False{}, K.has(seen, h), w => {K.discover(rest, K.Frontier{Bool.pick(List<&2, Nat>, Bool.not(w), h <> seen, seen), Bool.pick(List<&2, Nat>, Bool.not(w), h <> next, next)}) == K.discover(rest, K.Frontier{h <> seen, h <> next}) : K.Frontier}, Equal.sym(Bool, K.has(seen, h), False{}, e), {==})

def disc_dec(-P: K.Frontier -> Type, +h: Nat, +rest: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, on_t: {K.has(seen, h) == True{} : Bool} -> P(K.discover(rest, K.Frontier{seen, next})), on_f: {K.has(seen, h) == False{} : Bool} -> P(K.discover(rest, K.Frontier{h <> seen, h <> next}))) -> P(K.discover(h <> rest, K.Frontier{seen, next})):
  bool_dec(P(K.discover(h <> rest, K.Frontier{seen, next})), K.has(seen, h),
    +t => L.subst(K.Frontier, K.discover(rest, K.Frontier{seen, next}), K.discover(h <> rest, K.Frontier{seen, next}), P, Equal.sym(K.Frontier, K.discover(h <> rest, K.Frontier{seen, next}), K.discover(rest, K.Frontier{seen, next}), disc_t(h, rest, seen, next, t)), on_t(t)),
    +f => L.subst(K.Frontier, K.discover(rest, K.Frontier{h <> seen, h <> next}), K.discover(h <> rest, K.Frontier{seen, next}), P, Equal.sym(K.Frontier, K.discover(h <> rest, K.Frontier{seen, next}), K.discover(rest, K.Frontier{h <> seen, h <> next}), disc_f(h, rest, seen, next, f)), on_f(f)))

def d_mono(+xs: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, +x: Nat, +e: {K.has(seen, x) == True{} : Bool}) -> {K.has(fseen(K.discover(xs, K.Frontier{seen, next})), x) == True{} : Bool}:
  match xs:
    case Nil{}:
      e
    case +h <> +rest:
      disc_dec(w => {K.has(fseen(w), x) == True{} : Bool}, h, rest, seen, next,
        +t => d_mono(rest, seen, next, x, e),
        +f => d_mono(rest, h <> seen, h <> next, x, S.has_there(h, seen, x, e)))

def d_nmono(+xs: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, +x: Nat, +e: {K.has(next, x) == True{} : Bool}) -> {K.has(fnext(K.discover(xs, K.Frontier{seen, next})), x) == True{} : Bool}:
  match xs:
    case Nil{}:
      e
    case +h <> +rest:
      disc_dec(w => {K.has(fnext(w), x) == True{} : Bool}, h, rest, seen, next,
        +t => d_nmono(rest, seen, next, x, e),
        +f => d_nmono(rest, h <> seen, h <> next, x, S.has_there(h, next, x, e)))

def d_cover(+xs: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, +x: Nat, +e: {K.has(xs, x) == True{} : Bool}) -> {K.has(fseen(K.discover(xs, K.Frontier{seen, next})), x) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({K.has(fseen(K.discover(Nil{}, K.Frontier{seen, next})), x) == True{} : Bool}, e)
    case +h <> +rest:
      disc_dec(w => {K.has(fseen(w), x) == True{} : Bool}, h, rest, seen, next,
        +t => S.has_split({K.has(fseen(K.discover(rest, K.Frontier{seen, next})), x) == True{} : Bool}, h, rest, x, e,
          +y => d_mono(rest, seen, next, x, L.subst(Nat, h, x, w => {K.has(seen, w) == True{} : Bool}, N.eq_of_is_eq(h, x, y), t)),
          +r => d_cover(rest, seen, next, x, r)),
        +f => S.has_split({K.has(fseen(K.discover(rest, K.Frontier{h <> seen, h <> next})), x) == True{} : Bool}, h, rest, x, e,
          +y => d_mono(rest, h <> seen, h <> next, x, S.has_here(h, seen, x, y)),
          +r => d_cover(rest, h <> seen, h <> next, x, r)))

def or_weak_r(+a: Bool, +b: Bool, +c: Bool, +e: {a || b == True{} : Bool}, f: {b == True{} : Bool} -> {c == True{} : Bool}) -> {a || c == True{} : Bool}:
  L.or_cases({a || c == True{} : Bool}, a, b, e, +l => L.or_true_l(a, c, l), +r => L.or_true_r(a, c, f(r)))

def d_origin(+xs: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, +x: Nat, +e: {K.has(fseen(K.discover(xs, K.Frontier{seen, next})), x) == True{} : Bool}) -> {K.has(seen, x) || K.has(xs, x) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.or_true_l(K.has(seen, x), False{}, e)
    case +h <> +rest:
      disc_dec(w => {K.has(fseen(w), x) == True{} : Bool} -> {K.has(seen, x) || K.has(h <> rest, x) == True{} : Bool}, h, rest, seen, next,
        +t => hx => or_weak_r(K.has(seen, x), K.has(rest, x), K.has(h <> rest, x), d_origin(rest, seen, next, x, hx), +r => S.has_there(h, rest, x, r)),
        +f => hx => L.or_cases({K.has(seen, x) || K.has(h <> rest, x) == True{} : Bool}, K.has(h <> seen, x), K.has(rest, x), d_origin(rest, h <> seen, h <> next, x, hx),
          +a => S.has_split({K.has(seen, x) || K.has(h <> rest, x) == True{} : Bool}, h, seen, x, a, +y => L.or_true_r(K.has(seen, x), K.has(h <> rest, x), S.has_here(h, rest, x, y)), +c => L.or_true_l(K.has(seen, x), K.has(h <> rest, x), c)),
          +b => L.or_true_r(K.has(seen, x), K.has(h <> rest, x), S.has_there(h, rest, x, b))))(e)

def d_norigin(+xs: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, +x: Nat, +e: {K.has(fnext(K.discover(xs, K.Frontier{seen, next})), x) == True{} : Bool}) -> {K.has(next, x) || K.has(xs, x) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.or_true_l(K.has(next, x), False{}, e)
    case +h <> +rest:
      disc_dec(w => {K.has(fnext(w), x) == True{} : Bool} -> {K.has(next, x) || K.has(h <> rest, x) == True{} : Bool}, h, rest, seen, next,
        +t => hx => or_weak_r(K.has(next, x), K.has(rest, x), K.has(h <> rest, x), d_norigin(rest, seen, next, x, hx), r => S.has_there(h, rest, x, r)),
        +f => hx => L.or_cases({K.has(next, x) || K.has(h <> rest, x) == True{} : Bool}, K.has(h <> next, x), K.has(rest, x), d_norigin(rest, h <> seen, h <> next, x, hx),
          +a => S.has_split({K.has(next, x) || K.has(h <> rest, x) == True{} : Bool}, h, next, x, a, +y => L.or_true_r(K.has(next, x), K.has(h <> rest, x), S.has_here(h, rest, x, y)), +c => L.or_true_l(K.has(next, x), K.has(h <> rest, x), c)),
          +b => L.or_true_r(K.has(next, x), K.has(h <> rest, x), S.has_there(h, rest, x, b))))(e)

def d_newor(+xs: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, +x: Nat, +e: {K.has(fseen(K.discover(xs, K.Frontier{seen, next})), x) == True{} : Bool}) -> {K.has(seen, x) || K.has(fnext(K.discover(xs, K.Frontier{seen, next})), x) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.or_true_l(K.has(seen, x), K.has(next, x), e)
    case +h <> +rest:
      disc_dec(w => {K.has(fseen(w), x) == True{} : Bool} -> {K.has(seen, x) || K.has(fnext(w), x) == True{} : Bool}, h, rest, seen, next,
        +t => hx => d_newor(rest, seen, next, x, hx),
        +f => hx => L.or_cases({K.has(seen, x) || K.has(fnext(K.discover(rest, K.Frontier{h <> seen, h <> next})), x) == True{} : Bool}, K.has(h <> seen, x), K.has(fnext(K.discover(rest, K.Frontier{h <> seen, h <> next})), x), d_newor(rest, h <> seen, h <> next, x, hx),
          +a => S.has_split({K.has(seen, x) || K.has(fnext(K.discover(rest, K.Frontier{h <> seen, h <> next})), x) == True{} : Bool}, h, seen, x, a, +y => L.or_true_r(K.has(seen, x), K.has(fnext(K.discover(rest, K.Frontier{h <> seen, h <> next})), x), d_nmono(rest, h <> seen, h <> next, x, S.has_here(h, next, x, y))), +c => L.or_true_l(K.has(seen, x), K.has(fnext(K.discover(rest, K.Frontier{h <> seen, h <> next})), x), c)),
          +b => L.or_true_r(K.has(seen, x), K.has(fnext(K.discover(rest, K.Frontier{h <> seen, h <> next})), x), b)))(e)

def d_unique(+xs: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, +u: {K.unique(seen) == True{} : Bool}) -> {K.unique(fseen(K.discover(xs, K.Frontier{seen, next}))) == True{} : Bool}:
  match xs:
    case Nil{}:
      u
    case +h <> +rest:
      disc_dec(w => {K.unique(fseen(w)) == True{} : Bool}, h, rest, seen, next,
        +t => d_unique(rest, seen, next, u),
        +f => d_unique(rest, h <> seen, h <> next, C.unique_cons(h, seen, f, u)))

def d_sub(+xs: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, +z: List<&2, Nat>, +s: {K.subset(seen, z) == True{} : Bool}, +t: {K.subset(xs, z) == True{} : Bool}) -> {K.subset(fseen(K.discover(xs, K.Frontier{seen, next})), z) == True{} : Bool}:
  match xs:
    case Nil{}:
      s
    case +h <> +rest:
      disc_dec(w => {K.subset(fseen(w), z) == True{} : Bool}, h, rest, seen, next,
        +yes => d_sub(rest, seen, next, z, s, L.and_r(K.has(z, h), K.subset(rest, z), t)),
        +no => d_sub(rest, h <> seen, h <> next, z, T.sub_cons(h, seen, z, L.and_l(K.has(z, h), K.subset(rest, z), t), s), L.and_r(K.has(z, h), K.subset(rest, z), t)))

def d_nnew(+xs: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, +x: Nat, +e: {K.has(fnext(K.discover(xs, K.Frontier{seen, next})), x) == True{} : Bool}, +s: {K.has(seen, x) == True{} : Bool}) -> {K.has(next, x) == True{} : Bool}:
  match xs:
    case Nil{}:
      e
    case +h <> +rest:
      disc_dec(w => {K.has(fnext(w), x) == True{} : Bool} -> {K.has(next, x) == True{} : Bool}, h, rest, seen, next,
        +t => hx => d_nnew(rest, seen, next, x, hx, s),
        +f => hx => S.has_split({K.has(next, x) == True{} : Bool}, h, next, x, d_nnew(rest, h <> seen, h <> next, x, hx, S.has_there(h, seen, x, s)),
          +y => L.clash({K.has(next, x) == True{} : Bool}, K.has(seen, h), L.subst(Nat, x, h, w => {K.has(seen, w) == True{} : Bool}, Equal.sym(Nat, h, x, N.eq_of_is_eq(h, x, y)), s), f),
          +r => r))(e)

def d_nsub(+xs: List<&2, Nat>, +seen: List<&2, Nat>, +next: List<&2, Nat>, +u: {K.subset(next, seen) == True{} : Bool}) -> {K.subset(fnext(K.discover(xs, K.Frontier{seen, next})), fseen(K.discover(xs, K.Frontier{seen, next}))) == True{} : Bool}:
  match xs:
    case Nil{}:
      u
    case +h <> +rest:
      disc_dec(w => {K.subset(fnext(w), fseen(w)) == True{} : Bool}, h, rest, seen, next,
        +t => d_nsub(rest, seen, next, u),
        +f => d_nsub(rest, h <> seen, h <> next, T.sub_cons(h, next, h <> seen, S.has_here(h, seen, h, N.is_eq_refl(h)), T.subset_cons_r(next, seen, h, u))))
