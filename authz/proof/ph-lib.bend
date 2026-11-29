import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./outcomes.bend as Ox

# The k-th ancestor of x.
def it(n: Nat, +L0: List<&2, T.Fact>, x: Nat) -> Nat:
  match n:
    case 0n:
      x
    case 1n+p:
      it(p, L0, Tree.parent(L0, x))

# The first k nodes on the walk from x are not terminal.
def allnt(k: Nat, +L0: List<&2, T.Fact>, +x: Nat) -> Bool:
  match k:
    case 0n:
      True{}
    case 1n+p:
      Bool.not(Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n)) && allnt(p, L0, Tree.parent(L0, x))

def SFX(+k: Nat, +q: Nat, +L0: List<&2, T.Fact>, +x: Nat) -> Type:
  &q2: Nat -> {Nat.add(k, q2) == q : Nat} & {Tree.alive_path(q2, L0, it(k, L0, x)) == True{} : Bool}

def sx_step(b: Bool, +k: Nat, +p: Nat, +L0: List<&2, T.Fact>, +x: Nat, eb: {Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n) == b : Bool}, nt: {Bool.not(b) == True{} : Bool}, a: {Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.flag(L0, T.Tombstone{}, x)) && Bool.pick(Unit -> Bool, b, u => True{}, u => Tree.alive_path(p, L0, Tree.parent(L0, x)))(Unit{}) == True{} : Bool}) -> {Tree.alive_path(p, L0, Tree.parent(L0, x)) == True{} : Bool}:
  match b:
    case True{}:
      L.absurd_ft({Tree.alive_path(p, L0, Tree.parent(L0, x)) == True{} : Bool}, nt)
    case False{}:
      L.and_r(Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.flag(L0, T.Tombstone{}, x)), Tree.alive_path(p, L0, Tree.parent(L0, x)), a)

def sx_eq(+k: Nat, +q2: Nat, -p: Nat, e: {Nat.add(k, q2) == p : Nat}) -> {Nat.add(1n+k, q2) == 1n+p : Nat}:
  %e : {1n+Nat.add(k, q2) == 1n+_ : Nat}
  {==}

def sx_lift(+k: Nat, +p: Nat, +L0: List<&2, T.Fact>, +x: Nat, w: SFX(k, p, L0, Tree.parent(L0, x))) -> SFX(1n+k, 1n+p, L0, x):
  match w:
    case (+q2, e):
      match e:
        case (eq, a):
          (q2, (sx_eq(k, q2, p, eq), a))

# Walking k non-terminal steps keeps the rest of the fuel.
def sfx(k: Nat, q: Nat, +L0: List<&2, T.Fact>, +x: Nat, nt: {allnt(k, L0, x) == True{} : Bool}, a: {Tree.alive_path(q, L0, x) == True{} : Bool}) -> SFX(k, q, L0, x):
  match k q:
    case 0n +q0:
      (q0, ({==}, a))
    case 1n+k2 0n:
      L.absurd_ft(SFX(1n+k2, 0n, L0, x), a)
    case 1n+(+k2) 1n+(+p):
      +nt2 = nt
      sx_lift(k2, p, L0, x, sfx(k2, p, L0, Tree.parent(L0, x), L.and_r(Bool.not(Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n)), allnt(k2, L0, Tree.parent(L0, x)), nt2), sx_step(Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n), k2, p, L0, x, {==}, L.and_l(Bool.not(Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n)), allnt(k2, L0, Tree.parent(L0, x)), nt2), a)))
