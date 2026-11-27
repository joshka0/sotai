import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./ph-cyc.bend as PC
import ./ph-cyc3.bend as PC3
import ./ph-walk.bend as PW
import ./ph-walk2.bend as PW2
import ./ph-lx2.bend as PX2
import ./ph-cnt.bend as PN
import ./ph-cnt2.bend as PN2

def okof(c: Bool, K: Bool, -A: Bool, e: {K && Bool.pick(Unit -> Bool, c, u => True{}, u => A)(Unit{}) == True{} : Bool}) -> {K == True{} : Bool}:
  match K:
    case True{}:
      {==}
    case False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def nxa(c: Bool, -K: Bool, -A: Bool, ec: {c == False{} : Bool}, e: {K && Bool.pick(Unit -> Bool, c, u => True{}, u => A)(Unit{}) == True{} : Bool}) -> {K && A == True{} : Bool}:
  match c:
    case True{}:
      L.absurd({K && A == True{} : Bool}, ec)
    case False{}:
      e

def or_l(a: Bool, b: Bool, e: {a || b == True{} : Bool}, eb: {b == False{} : Bool}) -> {a == True{} : Bool}:
  match a b:
    case True{} _:
      {==}
    case False{} True{}:
      L.absurd({False{} == True{} : Bool}, eb)
    case False{} False{}:
      e

def rc_w(+p: Nat, +L0: List<&2, T.Fact>, +x: Nat, w: PC.RW(L0, Tree.parent(L0, x), x), ntx: {Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n) == False{} : Bool}, ap: {Tree.alive_path(p, L0, Tree.parent(L0, x)) == True{} : Bool}) -> {True{} == False{} : Bool}:
  match w:
    case (+j, e):
      match e:
        case (hj, nj):
          L.clash({True{} == False{} : Bool}, Tree.alive_path(p, L0, Tree.parent(L0, x)), ap, PC3.cyc(p, p, L0, x, j, ntx, hj, nj, Nat.ge_refl(p)))

def rch(r: Bool, +p: Nat, +L0: List<&2, T.Fact>, +x: Nat, er: {PC.reach(p, L0, Tree.parent(L0, x), x) == r : Bool}, ntx: {Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n) == False{} : Bool}, ap: {Tree.alive_path(p, L0, Tree.parent(L0, x)) == True{} : Bool}) -> {r == False{} : Bool}:
  match r:
    case True{}:
      rc_w(p, L0, x, PC.reach_w(p, L0, Tree.parent(L0, x), x, er), ntx, ap)
    case False{}:
      {==}
