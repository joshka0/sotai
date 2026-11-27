import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./rc-anc.bend as RA

def refl_anc(+p: Nat, +xs: List<&2, T.Fact>, +a: Nat) -> {Tree.ancestor(1n+p, xs, a, a) == True{} : Bool}:
  L.or_true_l(Nat.is_eq(a, a), Bool.pick(Unit -> Bool, Nat.is_eq(a, 0n), u => False{}, u => Tree.ancestor(p, xs, a, Tree.parent(xs, a)))(Unit{}), N.is_eq_refl(a))

def ap_hit(+p: Nat, +xs: List<&2, T.Fact>, +a: Nat, +x: Nat, ex: {a == x : Nat}, na: {Nat.is_eq(a, 0n) == False{} : Bool}) -> {Tree.ancestor(2n+p, xs, Tree.parent(xs, a), x) == True{} : Bool}:
  %ex : {Nat.is_eq(Tree.parent(xs, a), _) || Bool.pick(Unit -> Bool, Nat.is_eq(_, 0n), u => False{}, u => Tree.ancestor(1n+p, xs, Tree.parent(xs, a), Tree.parent(xs, _)))(Unit{}) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(a, 0n), False{}, na) : {Nat.is_eq(Tree.parent(xs, a), a) || Bool.pick(Unit -> Bool, _, u => False{}, u => Tree.ancestor(1n+p, xs, Tree.parent(xs, a), Tree.parent(xs, a)))(Unit{}) == True{} : Bool}
  L.or_true_r2(Nat.is_eq(Tree.parent(xs, a), a), Bool.pick(Unit -> Bool, False{}, u => False{}, u => Tree.ancestor(1n+p, xs, Tree.parent(xs, a), Tree.parent(xs, a)))(Unit{}), refl_anc(p, xs, Tree.parent(xs, a)))

def ap_go(+p: Nat, +xs: List<&2, T.Fact>, +a: Nat, +x: Nat, nx: {Nat.is_eq(x, 0n) == False{} : Bool}, ih: {Tree.ancestor(1n+p, xs, Tree.parent(xs, a), Tree.parent(xs, x)) == True{} : Bool}) -> {Tree.ancestor(2n+p, xs, Tree.parent(xs, a), x) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(x, 0n), False{}, nx) : {Nat.is_eq(Tree.parent(xs, a), x) || Bool.pick(Unit -> Bool, _, u => False{}, u => Tree.ancestor(1n+p, xs, Tree.parent(xs, a), Tree.parent(xs, x)))(Unit{}) == True{} : Bool}
  L.or_true_r2(Nat.is_eq(Tree.parent(xs, a), x), Bool.pick(Unit -> Bool, False{}, u => False{}, u => Tree.ancestor(1n+p, xs, Tree.parent(xs, a), Tree.parent(xs, x)))(Unit{}), ih)

def ap_case(b: Bool, +p: Nat, +xs: List<&2, T.Fact>, +a: Nat, +x: Nat, eb: {Nat.is_eq(a, x) == b : Bool}, +e: {Tree.ancestor(1n+p, xs, a, x) == True{} : Bool}, na: {Nat.is_eq(a, 0n) == False{} : Bool}, ih: {Tree.ancestor(p, xs, a, Tree.parent(xs, x)) == True{} : Bool} -> {Tree.ancestor(1n+p, xs, Tree.parent(xs, a), Tree.parent(xs, x)) == True{} : Bool}) -> {Tree.ancestor(2n+p, xs, Tree.parent(xs, a), x) == True{} : Bool}:
  match b:
    case True{}:
      ap_hit(p, xs, a, x, N.eq_of_is_eq(a, x, eb), na)
    case False{}:
      +eb2 = eb
      ap_go(p, xs, a, x, RA.anc_nz(p, xs, a, x, e, eb2), ih(RA.anc_next(p, xs, a, x, e, eb2)))

# The parent of a reached node is reached one step later.
def anc_par(q: Nat, +xs: List<&2, T.Fact>, +a: Nat, +x: Nat, e: {Tree.ancestor(q, xs, a, x) == True{} : Bool}, +na: {Nat.is_eq(a, 0n) == False{} : Bool}) -> {Tree.ancestor(1n+q, xs, Tree.parent(xs, a), x) == True{} : Bool}:
  match q:
    case 0n:
      L.absurd_ft({Tree.ancestor(1n, xs, Tree.parent(xs, a), x) == True{} : Bool}, e)
    case 1n+(+p):
      ap_case(Nat.is_eq(a, x), p, xs, a, x, {==}, e, na, h => anc_par(p, xs, a, Tree.parent(xs, x), h, na))
