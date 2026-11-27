import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N

def am_step(b1: Bool, b2: Bool, -A: Bool, -B: Bool, e: {b1 || Bool.pick(Unit -> Bool, b2, u => False{}, u => A)(Unit{}) == True{} : Bool}, ih: {A == True{} : Bool} -> {B == True{} : Bool}) -> {b1 || Bool.pick(Unit -> Bool, b2, u => False{}, u => B)(Unit{}) == True{} : Bool}:
  match b1 b2:
    case True{} _:
      {==}
    case False{} True{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case False{} False{}:
      ih(e)

# More fuel never loses an ancestor.
def anc_mono(f: Nat, g: Nat, +xs: List<&2, T.Fact>, +a: Nat, +x: Nat, ge: {Nat.is_ge(g, f) == True{} : Bool}, e: {Tree.ancestor(f, xs, a, x) == True{} : Bool}) -> {Tree.ancestor(g, xs, a, x) == True{} : Bool}:
  match f g:
    case 0n _:
      L.absurd_ft({Tree.ancestor(g, xs, a, x) == True{} : Bool}, e)
    case 1n+p 0n:
      L.absurd_ft({Tree.ancestor(0n, xs, a, x) == True{} : Bool}, ge)
    case 1n+p 1n+q:
      am_step(Nat.is_eq(a, x), Nat.is_eq(x, 0n), Tree.ancestor(p, xs, a, Tree.parent(xs, x)), Tree.ancestor(q, xs, a, Tree.parent(xs, x)), e, h => anc_mono(p, q, xs, a, Tree.parent(xs, x), ge, h))

def an_step(b1: Bool, b2: Bool, -A: Bool, e: {b1 || Bool.pick(Unit -> Bool, b2, u => False{}, u => A)(Unit{}) == True{} : Bool}, eb1: {b1 == False{} : Bool}) -> {A == True{} : Bool}:
  match b1 b2:
    case True{} _:
      L.absurd({A == True{} : Bool}, eb1)
    case False{} True{}:
      L.absurd_ft({A == True{} : Bool}, e)
    case False{} False{}:
      e

def an_nz(b1: Bool, b2: Bool, -A: Bool, e: {b1 || Bool.pick(Unit -> Bool, b2, u => False{}, u => A)(Unit{}) == True{} : Bool}, eb1: {b1 == False{} : Bool}) -> {b2 == False{} : Bool}:
  match b1 b2:
    case True{} _:
      L.absurd({b2 == False{} : Bool}, eb1)
    case False{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case False{} False{}:
      {==}

# A walk that has not yet met a moves to the parent.
def anc_next(+p: Nat, +xs: List<&2, T.Fact>, +a: Nat, +x: Nat, +e: {Tree.ancestor(1n+p, xs, a, x) == True{} : Bool}, ne: {Nat.is_eq(a, x) == False{} : Bool}) -> {Tree.ancestor(p, xs, a, Tree.parent(xs, x)) == True{} : Bool}:
  an_step(Nat.is_eq(a, x), Nat.is_eq(x, 0n), Tree.ancestor(p, xs, a, Tree.parent(xs, x)), e, ne)

def anc_nz(+p: Nat, +xs: List<&2, T.Fact>, +a: Nat, +x: Nat, +e: {Tree.ancestor(1n+p, xs, a, x) == True{} : Bool}, ne: {Nat.is_eq(a, x) == False{} : Bool}) -> {Nat.is_eq(x, 0n) == False{} : Bool}:
  an_nz(Nat.is_eq(a, x), Nat.is_eq(x, 0n), Tree.ancestor(p, xs, a, Tree.parent(xs, x)), e, ne)
