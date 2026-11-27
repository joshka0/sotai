import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../laws/move-progress.bend as MP
import ./logic.bend as L
import ./nat.bend as N
import ./rc-inh.bend as RI

def rkb(b1: Bool, b2: Bool, b3: Bool, b4: Bool, e: {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == True{} : Bool}) -> {Nat.is_eq(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 2n) == False{} : Bool}:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      L.absurd_ft({Nat.is_eq(1n, 2n) == False{} : Bool}, e)
    case False{} True{} _ _:
      L.absurd_ft({Nat.is_eq(2n, 2n) == False{} : Bool}, e)
    case False{} False{} True{} _:
      {==}
    case False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{}:
      L.absurd_ft({Nat.is_eq(0n, 2n) == False{} : Bool}, e)

# A folder or page is not a space.
def rk2(+xs: List<&2, T.Fact>, +x: Nat, rk: {Nat.is_ge(Tree.node_kind(xs, x), 3n) == True{} : Bool}) -> {Nat.is_eq(Tree.node_kind(xs, x), 2n) == False{} : Bool}:
  rkb(Nat.is_eq(x, 0n), F.exists(F.field(xs, T.Space{}, x)), F.exists(F.field(xs, T.Folder{}, x)), F.exists(F.field(xs, T.Page{}, x)), rk)

def k2t(+A: List<&2, T.Fact>, +B: List<&2, T.Fact>, +x: Nat, eq: {Tree.node_kind(A, x) == Tree.node_kind(B, x) : Nat}, e: {Nat.is_eq(Tree.node_kind(B, x), 2n) == False{} : Bool}) -> {Nat.is_eq(Tree.node_kind(A, x), 2n) == False{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(A, x), Tree.node_kind(B, x), eq) : {Nat.is_eq(_, 2n) == False{} : Bool}
  e

def ge2(+q: Nat) -> {Nat.is_ge(2n+q, q) == True{} : Bool}:
  N.ge_trans(2n+q, 1n+q, q, RI.ge_s1(1n+q), RI.ge_s1(q))

def otx(+xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, -t: Nat, -x: Nat, e: {t == x : Nat}, ot: {MP.on_parent_chains(xs, S, root, d, t) == False{} : Bool}) -> {MP.on_parent_chains(xs, S, root, d, x) == False{} : Bool}:
  %e : {MP.on_parent_chains(xs, S, root, d, _) == False{} : Bool}
  ot

def ltb(b: Bool, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +t: Nat, +x: Nat, eb: {Nat.is_eq(t, x) == b : Bool}, ot: {MP.on_parent_chains(xs, S, root, d, t) == False{} : Bool}, ox: {MP.on_parent_chains(xs, S, root, d, x) == True{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, MP.on_parent_chains(xs, S, root, d, x), ox, otx(xs, S, root, d, t, x, N.eq_of_is_eq(t, x, eb), ot))
    case False{}:
      {==}

# A link target off the chains is never a chain node.
def lnk_neut(+xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +t: Nat, +x: Nat, ot: {MP.on_parent_chains(xs, S, root, d, t) == False{} : Bool}, ox: {MP.on_parent_chains(xs, S, root, d, x) == True{} : Bool}) -> {Nat.is_eq(t, x) == False{} : Bool}:
  ltb(Nat.is_eq(t, x), xs, S, root, d, t, x, {==}, ot, ox)
