import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./rc-inh.bend as RI
import ./ph-lib.bend as PL

def nx_step(b: Bool, +p: Nat, +L0: List<&2, T.Fact>, +x: Nat, eb: {Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n) == b : Bool}, nt: {b == False{} : Bool}, a: {Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.flag(L0, T.Tombstone{}, x)) && Bool.pick(Unit -> Bool, b, u => True{}, u => Tree.alive_path(p, L0, Tree.parent(L0, x)))(Unit{}) == True{} : Bool}) -> {Tree.alive_path(p, L0, Tree.parent(L0, x)) == True{} : Bool}:
  match b:
    case True{}:
      L.absurd({Tree.alive_path(p, L0, Tree.parent(L0, x)) == True{} : Bool}, nt)
    case False{}:
      L.and_r(Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.flag(L0, T.Tombstone{}, x)), Tree.alive_path(p, L0, Tree.parent(L0, x)), a)

def at_x(+L0: List<&2, T.Fact>, -y: Nat, -x: Nat, +q2: Nat, e: {y == x : Nat}, a: {Tree.alive_path(q2, L0, y) == True{} : Bool}) -> {Tree.alive_path(q2, L0, x) == True{} : Bool}:
  %e : {Tree.alive_path(q2, L0, _) == True{} : Bool}
  a

def ge_dn(+B1: Nat, +j: Nat, +q3: Nat, ge: {Nat.is_ge(1n+B1, Nat.add(j, 1n+q3)) == True{} : Bool}) -> {Nat.is_ge(B1, q3) == True{} : Bool}:
  N.ge_trans(1n+B1, Nat.add(j, 1n+q3), 1n+q3, ge, RI.ge_add2(j, 1n+q3))

def ge_at(+B1: Nat, -a: Nat, -b: Nat, e: {a == b : Nat}, g: {Nat.is_ge(1n+B1, b) == True{} : Bool}) -> {Nat.is_ge(1n+B1, a) == True{} : Bool}:
  %Equal.sym(Nat, a, b, e) : {Nat.is_ge(1n+B1, _) == True{} : Bool}
  g

def cy_q(q2: Nat, +L0: List<&2, T.Fact>, +x: Nat, +j: Nat, +B1: Nat, +q: Nat, ntx: {Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n) == False{} : Bool}, a: {Tree.alive_path(q2, L0, x) == True{} : Bool}, eq: {Nat.add(j, q2) == q : Nat}, ge: {Nat.is_ge(1n+B1, q) == True{} : Bool}, ih: @q1: Nat -> {Nat.is_ge(B1, q1) == True{} : Bool} -> {Tree.alive_path(q1, L0, Tree.parent(L0, x)) == False{} : Bool}) -> {True{} == False{} : Bool}:
  match q2:
    case 0n:
      L.absurd_ft({True{} == False{} : Bool}, a)
    case 1n+(+q3):
      L.clash({True{} == False{} : Bool}, Tree.alive_path(q3, L0, Tree.parent(L0, x)), nx_step(Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n), q3, L0, x, {==}, ntx, a), ih(q3, ge_dn(B1, j, q3, ge_at(B1, Nat.add(j, 1n+q3), q, eq, ge))))
