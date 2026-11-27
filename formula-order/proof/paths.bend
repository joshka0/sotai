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

# A positive path from src to x with at most j edges.
def pbool(+p: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +x: Nat, +j: Nat) -> Bool:
  Bool.and(Bool.and(Laws.positive(p), Laws.path_follows(p, g, src, x)), Nat.is_le(List.length(&2, Nat, p), j))

# Any path (maybe empty) from src to x with at most j edges.
def zbool(+p: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +x: Nat, +j: Nat) -> Bool:
  Bool.and(Laws.path_follows(p, g, src, x), Nat.is_le(List.length(&2, Nat, p), j))

def PP(+g: List<&2, K.Column>, +src: Nat, +x: Nat, +j: Nat) -> Data:
  Sigma<&2, &2, List<&2, Nat>, p => {pbool(p, g, src, x, j) == True{} : Bool}>

def PZ(+g: List<&2, K.Column>, +src: Nat, +x: Nat, +j: Nat) -> Data:
  Sigma<&2, &2, List<&2, Nat>, p => {zbool(p, g, src, x, j) == True{} : Bool}>

def AllPP(+l: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +j: Nat) -> Data:
  match l:
    case Nil{}:
      Unit
    case +x <> +t:
      Sigma<&2, &2, PP(g, src, x, j), c => AllPP(t, g, src, j)>

def AllPZ(+l: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +j: Nat) -> Data:
  match l:
    case Nil{}:
      Unit
    case +x <> +t:
      Sigma<&2, &2, PZ(g, src, x, j), c => AllPZ(t, g, src, j)>

def pp_pz(+g: List<&2, K.Column>, +src: Nat, +x: Nat, +j: Nat, +a: PP(g, src, x, j)) -> PZ(g, src, x, j):
  match a:
    case Tuple{p, e}:
      Tuple{p, L.and_i(Laws.path_follows(p, g, src, x), Nat.is_le(List.length(&2, Nat, p), j), L.and_r(Laws.positive(p), Laws.path_follows(p, g, src, x), L.and_l(Bool.and(Laws.positive(p), Laws.path_follows(p, g, src, x)), Nat.is_le(List.length(&2, Nat, p), j), e)), L.and_r(Bool.and(Laws.positive(p), Laws.path_follows(p, g, src, x)), Nat.is_le(List.length(&2, Nat, p), j), e))}

def allpp_get(+l: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +j: Nat, +x: Nat, +a: AllPP(l, g, src, j), +h: {K.has(l, x) == True{} : Bool}) -> PP(g, src, x, j):
  match l:
    case Nil{}:
      L.absurd_ft(PP(g, src, x, j), h)
    case +k <> +t:
      match a:
        case Tuple{ek, rest}:
          S.has_split(PP(g, src, x, j), k, t, x, h,
            +y => L.subst(Nat, k, x, w => PP(g, src, w, j), N.eq_of_is_eq(k, x, y), ek),
            +r => allpp_get(t, g, src, j, x, rest, r))

def allpz_get(+l: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +j: Nat, +x: Nat, +a: AllPZ(l, g, src, j), +h: {K.has(l, x) == True{} : Bool}) -> PZ(g, src, x, j):
  match l:
    case Nil{}:
      L.absurd_ft(PZ(g, src, x, j), h)
    case +k <> +t:
      match a:
        case Tuple{ek, rest}:
          S.has_split(PZ(g, src, x, j), k, t, x, h,
            +y => L.subst(Nat, k, x, w => PZ(g, src, w, j), N.eq_of_is_eq(k, x, y), ek),
            +r => allpz_get(t, g, src, j, x, rest, r))

def pp_mono(+g: List<&2, K.Column>, +src: Nat, +x: Nat, +j: Nat, +k: Nat, +hle: {Nat.is_le(j, k) == True{} : Bool}, +a: PP(g, src, x, j)) -> PP(g, src, x, k):
  match a:
    case Tuple{p, e}:
      Tuple{p, L.and_i(Bool.and(Laws.positive(p), Laws.path_follows(p, g, src, x)), Nat.is_le(List.length(&2, Nat, p), k), L.and_l(Bool.and(Laws.positive(p), Laws.path_follows(p, g, src, x)), Nat.is_le(List.length(&2, Nat, p), j), e), N.le_trans(List.length(&2, Nat, p), j, k, L.and_r(Bool.and(Laws.positive(p), Laws.path_follows(p, g, src, x)), Nat.is_le(List.length(&2, Nat, p), j), e), hle))}

# Appending an edge extends a path.
def path_snoc(+p: List<&2, Nat>, +g: List<&2, K.Column>, +a: Nat, +b: Nat, +d: Nat, +e1: {Laws.path_follows(p, g, a, b) == True{} : Bool}, +e2: {K.has(K.deps_of(g, b), d) == True{} : Bool}) -> {Laws.path_follows(List.append(&2, Nat, p, [d]), g, a, d) == True{} : Bool}:
  match p:
    case Nil{}:
      L.and_i(K.has(K.deps_of(g, a), d), Nat.is_eq(d, d), L.subst(Nat, b, a, w => {K.has(K.deps_of(g, w), d) == True{} : Bool}, Equal.sym(Nat, a, b, N.eq_of_is_eq(a, b, e1)), e2), N.is_eq_refl(d))
    case +k <> +r:
      L.and_i(K.has(K.deps_of(g, a), k), Laws.path_follows(List.append(&2, Nat, r, [d]), g, k, d), L.and_l(K.has(K.deps_of(g, a), k), Laws.path_follows(r, g, k, b), e1), path_snoc(r, g, k, b, d, L.and_r(K.has(K.deps_of(g, a), k), Laws.path_follows(r, g, k, b), e1), e2))

def len_snoc(+p: List<&2, Nat>, +d: Nat) -> {List.length(&2, Nat, List.append(&2, Nat, p, [d])) == 1n+List.length(&2, Nat, p) : Nat}:
  match p:
    case Nil{}:
      {==}
    case +k <> +r:
      %len_snoc(r, d) : {1n+List.length(&2, Nat, List.append(&2, Nat, r, [d])) == 1n+_ : Nat}
      {==}

def pos_snoc(+p: List<&2, Nat>, +d: Nat) -> {Laws.positive(List.append(&2, Nat, p, [d])) == True{} : Bool}:
  match p:
    case Nil{}:
      {==}
    case +k <> +r:
      {==}

def pz_snoc(+g: List<&2, K.Column>, +src: Nat, +h: Nat, +j: Nat, +d: Nat, +a: PZ(g, src, h, j), +hd: {K.has(K.deps_of(g, h), d) == True{} : Bool}) -> PP(g, src, d, 1n+j):
  match a:
    case Tuple{p, e}:
      Tuple{List.append(&2, Nat, p, [d]),
        L.and_i(Bool.and(Laws.positive(List.append(&2, Nat, p, [d])), Laws.path_follows(List.append(&2, Nat, p, [d]), g, src, d)), Nat.is_le(List.length(&2, Nat, List.append(&2, Nat, p, [d])), 1n+j),
          L.and_i(Laws.positive(List.append(&2, Nat, p, [d])), Laws.path_follows(List.append(&2, Nat, p, [d]), g, src, d), pos_snoc(p, d), path_snoc(p, g, src, h, d, L.and_l(Laws.path_follows(p, g, src, h), Nat.is_le(List.length(&2, Nat, p), j), e), hd)),
          L.subst(Nat, 1n+List.length(&2, Nat, p), List.length(&2, Nat, List.append(&2, Nat, p, [d])), w => {Nat.is_le(w, 1n+j) == True{} : Bool}, Equal.sym(Nat, List.length(&2, Nat, List.append(&2, Nat, p, [d])), 1n+List.length(&2, Nat, p), len_snoc(p, d)), N.le_succ_mono(List.length(&2, Nat, p), j, L.and_r(Laws.path_follows(p, g, src, h), Nat.is_le(List.length(&2, Nat, p), j), e))))}

def deps_pp(+ds: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +h: Nat, +j: Nat, +a: PZ(g, src, h, j), +hs: {K.subset(ds, K.deps_of(g, h)) == True{} : Bool}) -> AllPP(ds, g, src, 1n+j):
  match ds:
    case Nil{}:
      Unit{}
    case +d <> +t:
      Tuple{pz_snoc(g, src, h, j, d, a, L.and_l(K.has(K.deps_of(g, h), d), K.subset(t, K.deps_of(g, h)), hs)), deps_pp(t, g, src, h, j, a, L.and_r(K.has(K.deps_of(g, h), d), K.subset(t, K.deps_of(g, h)), hs))}

def pz_mono(+g: List<&2, K.Column>, +src: Nat, +x: Nat, +j: Nat, +a: PZ(g, src, x, j)) -> PZ(g, src, x, 1n+j):
  match a:
    case Tuple{p, e}:
      Tuple{p, L.and_i(Laws.path_follows(p, g, src, x), Nat.is_le(List.length(&2, Nat, p), 1n+j), L.and_l(Laws.path_follows(p, g, src, x), Nat.is_le(List.length(&2, Nat, p), j), e), N.le_trans(List.length(&2, Nat, p), j, 1n+j, L.and_r(Laws.path_follows(p, g, src, x), Nat.is_le(List.length(&2, Nat, p), j), e), N.le_succ(j)))}

def allpp_pz(+l: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +j: Nat, +a: AllPP(l, g, src, j)) -> AllPZ(l, g, src, j):
  match l:
    case Nil{}:
      Unit{}
    case +x <> +t:
      match a:
        case Tuple{px, rest}:
          Tuple{pp_pz(g, src, x, j, px), allpp_pz(t, g, src, j, rest)}

def allpz_mono(+l: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +j: Nat, +a: AllPZ(l, g, src, j)) -> AllPZ(l, g, src, 1n+j):
  match l:
    case Nil{}:
      Unit{}
    case +x <> +t:
      match a:
        case Tuple{pz, rest}:
          Tuple{pz_mono(g, src, x, j, pz), allpz_mono(t, g, src, j, rest)}

def allpp_mono(+l: List<&2, Nat>, +g: List<&2, K.Column>, +src: Nat, +j: Nat, +a: AllPP(l, g, src, j)) -> AllPP(l, g, src, 1n+j):
  match l:
    case Nil{}:
      Unit{}
    case +x <> +t:
      match a:
        case Tuple{pp, rest}:
          Tuple{pp_mono(g, src, x, j, 1n+j, N.le_succ(j), pp), allpp_mono(t, g, src, j, rest)}
