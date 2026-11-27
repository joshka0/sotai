import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./ph-lib.bend as PL
import ./ph-cyc2.bend as PC2

def cy_w(+L0: List<&2, T.Fact>, +x: Nat, +j: Nat, +B1: Nat, +q: Nat, w: PL.SFX(j, q, L0, Tree.parent(L0, x)), hj: {PL.it(j, L0, Tree.parent(L0, x)) == x : Nat}, ntx: {Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n) == False{} : Bool}, ge: {Nat.is_ge(1n+B1, q) == True{} : Bool}, ih: @q1: Nat -> {Nat.is_ge(B1, q1) == True{} : Bool} -> {Tree.alive_path(q1, L0, Tree.parent(L0, x)) == False{} : Bool}) -> {True{} == False{} : Bool}:
  match w:
    case (+q2, e):
      match e:
        case (eq, a):
          PC2.cy_q(q2, L0, x, j, B1, q, ntx, PC2.at_x(L0, PL.it(j, L0, Tree.parent(L0, x)), x, q2, hj, a), eq, ge, ih)

def cy_b(b: Bool, +L0: List<&2, T.Fact>, +x: Nat, +j: Nat, +B1: Nat, +q: Nat, eb: {Tree.alive_path(q, L0, Tree.parent(L0, x)) == b : Bool}, ntx: {Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n) == False{} : Bool}, hj: {PL.it(j, L0, Tree.parent(L0, x)) == x : Nat}, nj: {PL.allnt(j, L0, Tree.parent(L0, x)) == True{} : Bool}, ge: {Nat.is_ge(1n+B1, q) == True{} : Bool}, ih: @q1: Nat -> {Nat.is_ge(B1, q1) == True{} : Bool} -> {Tree.alive_path(q1, L0, Tree.parent(L0, x)) == False{} : Bool}) -> {Tree.alive_path(q, L0, Tree.parent(L0, x)) == False{} : Bool}:
  match b:
    case True{}:
      L.absurd({Tree.alive_path(q, L0, Tree.parent(L0, x)) == False{} : Bool}, cy_w(L0, x, j, B1, q, PL.sfx(j, q, L0, Tree.parent(L0, x), nj, eb), hj, ntx, ge, ih))
    case False{}:
      eb

def z0(q: Nat, +L0: List<&2, T.Fact>, -y: Nat, ge: {Nat.is_ge(0n, q) == True{} : Bool}) -> {Tree.alive_path(q, L0, y) == False{} : Bool}:
  match q:
    case 0n:
      {==}
    case 1n+k:
      L.absurd_ft({Tree.alive_path(1n+k, L0, y) == False{} : Bool}, ge)

# A walk that returns to a non-terminal node never terminates.
def cyc(B: Nat, +q: Nat, +L0: List<&2, T.Fact>, +x: Nat, +j: Nat, +ntx: {Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n) == False{} : Bool}, +hj: {PL.it(j, L0, Tree.parent(L0, x)) == x : Nat}, +nj: {PL.allnt(j, L0, Tree.parent(L0, x)) == True{} : Bool}, ge: {Nat.is_ge(B, q) == True{} : Bool}) -> {Tree.alive_path(q, L0, Tree.parent(L0, x)) == False{} : Bool}:
  match B:
    case 0n:
      z0(q, L0, Tree.parent(L0, x), ge)
    case 1n+(+B1):
      cy_b(Tree.alive_path(q, L0, Tree.parent(L0, x)), L0, x, j, B1, q, {==}, ntx, hj, nj, ge, q1 => g => cyc(B1, q1, L0, x, j, ntx, hj, nj, g))
