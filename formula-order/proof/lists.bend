import Base
import ../Kernel.bend as K
import ./logic.bend as L
import ./nat.bend as N

def any_t(rest: Unit -> Bool, hit: Bool, e: {hit == True{} : Bool}) -> {List.any.if(rest, hit) == True{} : Bool}:
  match hit:
    case True{}:
      {==}
    case False{}:
      L.absurd_ft({List.any.if(rest, False{}) == True{} : Bool}, e)

def any_f(rest: Unit -> Bool, hit: Bool, e: {hit == False{} : Bool}) -> {List.any.if(rest, hit) == rest(Unit{}) : Bool}:
  match hit:
    case True{}:
      L.absurd({List.any.if(rest, True{}) == rest(Unit{}) : Bool}, e)
    case False{}:
      {==}

def has_here(+h: Nat, +t: List<&2, Nat>, +x: Nat, e: {Nat.is_eq(h, x) == True{} : Bool}) -> {K.has(h <> t, x) == True{} : Bool}:
  any_t(u => K.has(t, x), Nat.is_eq(h, x), e)

def has_skip(+h: Nat, +t: List<&2, Nat>, +x: Nat, e: {Nat.is_eq(h, x) == False{} : Bool}) -> {K.has(h <> t, x) == K.has(t, x) : Bool}:
  any_f(u => K.has(t, x), Nat.is_eq(h, x), e)

def has_there(+h: Nat, +t: List<&2, Nat>, +x: Nat, e: {K.has(t, x) == True{} : Bool}) -> {K.has(h <> t, x) == True{} : Bool}:
  N.eq_dec({K.has(h <> t, x) == True{} : Bool}, h, x, +y => has_here(h, t, x, y), +n => Equal.trans(Bool, K.has(h <> t, x), K.has(t, x), True{}, has_skip(h, t, x, n), e))

def has_split(-G: Type, +h: Nat, +t: List<&2, Nat>, +x: Nat, e: {K.has(h <> t, x) == True{} : Bool}, l: {Nat.is_eq(h, x) == True{} : Bool} -> G, r: {K.has(t, x) == True{} : Bool} -> G) -> G:
  N.eq_dec(G, h, x, +y => l(y), +n => r(Equal.trans(Bool, K.has(t, x), K.has(h <> t, x), True{}, Equal.sym(Bool, K.has(h <> t, x), K.has(t, x), has_skip(h, t, x, n)), e)))

def has_nil_f(+x: Nat, e: {K.has(Nil{}, x) == True{} : Bool}) -> {False{} == True{} : Bool}:
  e

def subset_has_head(+a: Nat, +x: Nat, +ys: List<&2, Nat>, e: {K.has(ys, a) == True{} : Bool}, y: {Nat.is_eq(a, x) == True{} : Bool}) -> {K.has(ys, x) == True{} : Bool}:
  %N.eq_of_is_eq(a, x, y) : {K.has(ys, _) == True{} : Bool}
  e

def subset_has(+xs: List<&2, Nat>, +ys: List<&2, Nat>, +x: Nat, +s: {K.subset(xs, ys) == True{} : Bool}, h: {K.has(xs, x) == True{} : Bool}) -> {K.has(ys, x) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({K.has(ys, x) == True{} : Bool}, h)
    case +a <> +t:
      has_split({K.has(ys, x) == True{} : Bool}, a, t, x, h, +y => subset_has_head(a, x, ys, L.and_l(K.has(ys, a), K.subset(t, ys), s), y), +r => subset_has(t, ys, x, L.and_r(K.has(ys, a), K.subset(t, ys), s), r))

def has_split_tail(+h: Nat, +t: List<&2, Nat>, +x: Nat, +n: {Nat.is_eq(h, x) == False{} : Bool}, +e: {K.has(h <> t, x) == True{} : Bool}) -> {K.has(t, x) == True{} : Bool}:
  Equal.trans(Bool, K.has(t, x), K.has(h <> t, x), True{}, Equal.sym(Bool, K.has(h <> t, x), K.has(t, x), has_skip(h, t, x, n)), e)
