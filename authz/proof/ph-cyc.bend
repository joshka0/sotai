import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./rc-inh.bend as RI
import ./ph-lib.bend as PL

# The walk from y meets x within q steps.
def reach(q: Nat, +L0: List<&2, T.Fact>, +y: Nat, +x: Nat) -> Bool:
  match q:
    case 0n:
      False{}
    case 1n+p:
      Nat.is_eq(y, x) || (Bool.not(Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n)) && reach(p, L0, Tree.parent(L0, y), x))

def RW(+L0: List<&2, T.Fact>, +y: Nat, +x: Nat) -> Type:
  &j: Nat -> {PL.it(j, L0, y) == x : Nat} & {PL.allnt(j, L0, y) == True{} : Bool}

def rw_lift(+L0: List<&2, T.Fact>, +y: Nat, +x: Nat, nt: {Bool.not(Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n)) == True{} : Bool}, w: RW(L0, Tree.parent(L0, y), x)) -> RW(L0, y, x):
  match w:
    case (+j, e):
      match e:
        case (e1, e2):
          (1n+j, (e1, Ox.and_true(Bool.not(Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n)), PL.allnt(j, L0, Tree.parent(L0, y)), nt, e2)))

def rw_pick(b: Bool, +p: Nat, +L0: List<&2, T.Fact>, +y: Nat, +x: Nat, eb: {Nat.is_eq(y, x) == b : Bool}, e: {b || (Bool.not(Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n)) && reach(p, L0, Tree.parent(L0, y), x)) == True{} : Bool}, ih: {reach(p, L0, Tree.parent(L0, y), x) == True{} : Bool} -> RW(L0, Tree.parent(L0, y), x)) -> RW(L0, y, x):
  match b:
    case True{}:
      (0n, (N.eq_of_is_eq(y, x, eb), {==}))
    case False{}:
      +e2 = e
      rw_lift(L0, y, x, L.and_l(Bool.not(Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n)), reach(p, L0, Tree.parent(L0, y), x), e2), ih(L.and_r(Bool.not(Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n)), reach(p, L0, Tree.parent(L0, y), x), e2)))

# A meeting has a witness step.
def reach_w(q: Nat, +L0: List<&2, T.Fact>, +y: Nat, +x: Nat, e: {reach(q, L0, y, x) == True{} : Bool}) -> RW(L0, y, x):
  match q:
    case 0n:
      L.absurd_ft(RW(L0, y, x), e)
    case 1n+(+p):
      rw_pick(Nat.is_eq(y, x), p, L0, y, x, {==}, e, h => reach_w(p, L0, Tree.parent(L0, y), x, h))
