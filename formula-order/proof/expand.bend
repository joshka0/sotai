import Base
import ../Kernel.bend as K
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C
import ./disc.bend as D

def d_mono_st(+xs: List<&2, Nat>, +st: K.Frontier, +x: Nat, +e: {K.has(D.fseen(st), x) == True{} : Bool}) -> {K.has(D.fseen(K.discover(xs, st)), x) == True{} : Bool}:
  match st:
    case K.Frontier{+seen, +next}:
      D.d_mono(xs, seen, next, x, e)

def d_nmono_st(+xs: List<&2, Nat>, +st: K.Frontier, +x: Nat, +e: {K.has(D.fnext(st), x) == True{} : Bool}) -> {K.has(D.fnext(K.discover(xs, st)), x) == True{} : Bool}:
  match st:
    case K.Frontier{+seen, +next}:
      D.d_nmono(xs, seen, next, x, e)

def d_cover_st(+xs: List<&2, Nat>, +st: K.Frontier, +x: Nat, +e: {K.has(xs, x) == True{} : Bool}) -> {K.has(D.fseen(K.discover(xs, st)), x) == True{} : Bool}:
  match st:
    case K.Frontier{+seen, +next}:
      D.d_cover(xs, seen, next, x, e)

def d_newor_st(+xs: List<&2, Nat>, +st: K.Frontier, +x: Nat, +e: {K.has(D.fseen(K.discover(xs, st)), x) == True{} : Bool}) -> {K.has(D.fseen(st), x) || K.has(D.fnext(K.discover(xs, st)), x) == True{} : Bool}:
  match st:
    case K.Frontier{+seen, +next}:
      D.d_newor(xs, seen, next, x, e)

def d_unique_st(+xs: List<&2, Nat>, +st: K.Frontier, +u: {K.unique(D.fseen(st)) == True{} : Bool}) -> {K.unique(D.fseen(K.discover(xs, st))) == True{} : Bool}:
  match st:
    case K.Frontier{+seen, +next}:
      D.d_unique(xs, seen, next, u)

def d_sub_st(+xs: List<&2, Nat>, +st: K.Frontier, +z: List<&2, Nat>, +s: {K.subset(D.fseen(st), z) == True{} : Bool}, +t: {K.subset(xs, z) == True{} : Bool}) -> {K.subset(D.fseen(K.discover(xs, st)), z) == True{} : Bool}:
  match st:
    case K.Frontier{+seen, +next}:
      D.d_sub(xs, seen, next, z, s, t)

def e_mono(+fr: List<&2, Nat>, +g: List<&2, K.Column>, +st: K.Frontier, +x: Nat, +e: {K.has(D.fseen(st), x) == True{} : Bool}) -> {K.has(D.fseen(K.expand(fr, g, st)), x) == True{} : Bool}:
  match fr:
    case Nil{}:
      e
    case +h <> +rest:
      e_mono(rest, g, K.discover(K.deps_of(g, h), st), x, d_mono_st(K.deps_of(g, h), st, x, e))

def e_nmono(+fr: List<&2, Nat>, +g: List<&2, K.Column>, +st: K.Frontier, +x: Nat, +e: {K.has(D.fnext(st), x) == True{} : Bool}) -> {K.has(D.fnext(K.expand(fr, g, st)), x) == True{} : Bool}:
  match fr:
    case Nil{}:
      e
    case +h <> +rest:
      e_nmono(rest, g, K.discover(K.deps_of(g, h), st), x, d_nmono_st(K.deps_of(g, h), st, x, e))

# A dependency of a frontier id lands in the new seen list.
def e_cover(+fr: List<&2, Nat>, +g: List<&2, K.Column>, +st: K.Frontier, +h: Nat, +x: Nat, +eh: {K.has(fr, h) == True{} : Bool}, +ex: {K.has(K.deps_of(g, h), x) == True{} : Bool}) -> {K.has(D.fseen(K.expand(fr, g, st)), x) == True{} : Bool}:
  match fr:
    case Nil{}:
      L.absurd_ft({K.has(D.fseen(K.expand(Nil{}, g, st)), x) == True{} : Bool}, eh)
    case +k <> +rest:
      S.has_split({K.has(D.fseen(K.expand(k <> rest, g, st)), x) == True{} : Bool}, k, rest, h, eh,
        +y => e_mono(rest, g, K.discover(K.deps_of(g, k), st), x, d_cover_st(K.deps_of(g, k), st, x, L.subst(Nat, h, k, w => {K.has(K.deps_of(g, w), x) == True{} : Bool}, Equal.sym(Nat, k, h, N.eq_of_is_eq(k, h, y)), ex))),
        +r => e_cover(rest, g, K.discover(K.deps_of(g, k), st), h, x, r, ex))

def e_newor(+fr: List<&2, Nat>, +g: List<&2, K.Column>, +st: K.Frontier, +x: Nat, +e: {K.has(D.fseen(K.expand(fr, g, st)), x) == True{} : Bool}) -> {K.has(D.fseen(st), x) || K.has(D.fnext(K.expand(fr, g, st)), x) == True{} : Bool}:
  match fr:
    case Nil{}:
      L.or_true_l(K.has(D.fseen(st), x), K.has(D.fnext(st), x), e)
    case +h <> +rest:
      L.or_cases({K.has(D.fseen(st), x) || K.has(D.fnext(K.expand(h <> rest, g, st)), x) == True{} : Bool}, K.has(D.fseen(K.discover(K.deps_of(g, h), st)), x), K.has(D.fnext(K.expand(rest, g, K.discover(K.deps_of(g, h), st))), x), e_newor(rest, g, K.discover(K.deps_of(g, h), st), x, e),
        +a => L.or_cases({K.has(D.fseen(st), x) || K.has(D.fnext(K.expand(h <> rest, g, st)), x) == True{} : Bool}, K.has(D.fseen(st), x), K.has(D.fnext(K.discover(K.deps_of(g, h), st)), x), d_newor_st(K.deps_of(g, h), st, x, a),
          +c => L.or_true_l(K.has(D.fseen(st), x), K.has(D.fnext(K.expand(h <> rest, g, st)), x), c),
          +d => L.or_true_r(K.has(D.fseen(st), x), K.has(D.fnext(K.expand(h <> rest, g, st)), x), e_nmono(rest, g, K.discover(K.deps_of(g, h), st), x, d))),
        +b => L.or_true_r(K.has(D.fseen(st), x), K.has(D.fnext(K.expand(h <> rest, g, st)), x), b))

def e_unique(+fr: List<&2, Nat>, +g: List<&2, K.Column>, +st: K.Frontier, +u: {K.unique(D.fseen(st)) == True{} : Bool}) -> {K.unique(D.fseen(K.expand(fr, g, st))) == True{} : Bool}:
  match fr:
    case Nil{}:
      u
    case +h <> +rest:
      e_unique(rest, g, K.discover(K.deps_of(g, h), st), d_unique_st(K.deps_of(g, h), st, u))

def d_nnew_st(+xs: List<&2, Nat>, +st: K.Frontier, +x: Nat, +e: {K.has(D.fnext(K.discover(xs, st)), x) == True{} : Bool}, +s: {K.has(D.fseen(st), x) == True{} : Bool}) -> {K.has(D.fnext(st), x) == True{} : Bool}:
  match st:
    case K.Frontier{+seen, +next}:
      D.d_nnew(xs, seen, next, x, e, s)

def d_nsub_st(+xs: List<&2, Nat>, +st: K.Frontier, +u: {K.subset(D.fnext(st), D.fseen(st)) == True{} : Bool}) -> {K.subset(D.fnext(K.discover(xs, st)), D.fseen(K.discover(xs, st))) == True{} : Bool}:
  match st:
    case K.Frontier{+seen, +next}:
      D.d_nsub(xs, seen, next, u)

def e_nnew(+fr: List<&2, Nat>, +g: List<&2, K.Column>, +st: K.Frontier, +x: Nat, +e: {K.has(D.fnext(K.expand(fr, g, st)), x) == True{} : Bool}, +s: {K.has(D.fseen(st), x) == True{} : Bool}) -> {K.has(D.fnext(st), x) == True{} : Bool}:
  match fr:
    case Nil{}:
      e
    case +h <> +rest:
      d_nnew_st(K.deps_of(g, h), st, x, e_nnew(rest, g, K.discover(K.deps_of(g, h), st), x, e, d_mono_st(K.deps_of(g, h), st, x, s)), s)

def e_nsub(+fr: List<&2, Nat>, +g: List<&2, K.Column>, +st: K.Frontier, +u: {K.subset(D.fnext(st), D.fseen(st)) == True{} : Bool}) -> {K.subset(D.fnext(K.expand(fr, g, st)), D.fseen(K.expand(fr, g, st))) == True{} : Bool}:
  match fr:
    case Nil{}:
      u
    case +h <> +rest:
      e_nsub(rest, g, K.discover(K.deps_of(g, h), st), d_nsub_st(K.deps_of(g, h), st, u))

def e_subs(+ds: List<&2, Nat>, +fr: List<&2, Nat>, +g: List<&2, K.Column>, +st: K.Frontier, +s: {K.subset(ds, D.fseen(st)) == True{} : Bool}) -> {K.subset(ds, D.fseen(K.expand(fr, g, st))) == True{} : Bool}:
  match ds:
    case Nil{}:
      {==}
    case +d <> +t:
      T.sub_cons(d, t, D.fseen(K.expand(fr, g, st)), e_mono(fr, g, st, d, L.and_l(K.has(D.fseen(st), d), K.subset(t, D.fseen(st)), s)), e_subs(t, fr, g, st, L.and_r(K.has(D.fseen(st), d), K.subset(t, D.fseen(st)), s)))

def deps_sub(fr: List<&2, Nat>, +g: List<&2, K.Column>, +z: List<&2, Nat>) -> Bool:
  match fr:
    case Nil{}:
      True{}
    case +h <> +rest:
      K.subset(K.deps_of(g, h), z) && deps_sub(rest, g, z)

def e_sub(+fr: List<&2, Nat>, +g: List<&2, K.Column>, +st: K.Frontier, +z: List<&2, Nat>, +s: {K.subset(D.fseen(st), z) == True{} : Bool}, +t: {deps_sub(fr, g, z) == True{} : Bool}) -> {K.subset(D.fseen(K.expand(fr, g, st)), z) == True{} : Bool}:
  match fr:
    case Nil{}:
      s
    case +h <> +rest:
      e_sub(rest, g, K.discover(K.deps_of(g, h), st), z, d_sub_st(K.deps_of(g, h), st, z, s, L.and_l(K.subset(K.deps_of(g, h), z), deps_sub(rest, g, z), t)), L.and_r(K.subset(K.deps_of(g, h), z), deps_sub(rest, g, z), t))

# Every dependency of a frontier id lands in the new seen list.
def e_cover_sub(+ds: List<&2, Nat>, +fr: List<&2, Nat>, +g: List<&2, K.Column>, +st: K.Frontier, +h: Nat, +eh: {K.has(fr, h) == True{} : Bool}, +s: {K.subset(ds, K.deps_of(g, h)) == True{} : Bool}) -> {K.subset(ds, D.fseen(K.expand(fr, g, st))) == True{} : Bool}:
  match ds:
    case Nil{}:
      {==}
    case +d <> +t:
      T.sub_cons(d, t, D.fseen(K.expand(fr, g, st)), e_cover(fr, g, st, h, d, eh, L.and_l(K.has(K.deps_of(g, h), d), K.subset(t, K.deps_of(g, h)), s)), e_cover_sub(t, fr, g, st, h, eh, L.and_r(K.has(K.deps_of(g, h), d), K.subset(t, K.deps_of(g, h)), s)))
