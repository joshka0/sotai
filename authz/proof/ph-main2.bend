import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./ph-cyc.bend as PC
import ./ph-walk.bend as PW
import ./ph-walk2.bend as PW2
import ./ph-lx2.bend as PX2
import ./ph-cnt.bend as PN
import ./ph-cnt2.bend as PN2
import ./ph-main.bend as PM

def nm(N0: Nat, +p: Nat, +L0: List<&2, T.Fact>, +x: Nat, ge: {Nat.is_ge(N0, 1n+PN.cnt(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x))) == True{} : Bool}, +okv: {Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n})) == True{} : Bool}, +k3: {Nat.is_ge(Tree.node_kind(L0, x), 3n) == True{} : Bool}, etm: {Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n) == False{} : Bool}, ax: {Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, x)) == True{} : Bool}, ih: @n1: Nat -> {Nat.is_ge(n1, PN.cnt(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x))) == True{} : Bool} -> {Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, x)) == True{} : Bool} -> {Tree.alive_path(1n+n1, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, x)) == True{} : Bool}) -> {Tree.alive_path(1n+N0, L0, x) == True{} : Bool}:
  match N0:
    case 0n:
      L.absurd_ft({Tree.alive_path(1n, L0, x) == True{} : Bool}, ge)
    case 1n+(+n1):
      %Equal.sym(Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n), False{}, etm) : {Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n})) && Bool.pick(Unit -> Bool, _, u => True{}, u => Tree.alive_path(1n+n1, L0, Tree.parent(L0, x)))(Unit{}) == True{} : Bool}
      Ox.and_true(Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n})), Tree.alive_path(1n+n1, L0, Tree.parent(L0, x)), okv, PW.walk_up(1n+n1, L0, x, Tree.parent(L0, x), k3, ih(n1, ge, ax)))

def ph_c(tmv: Bool, +N0: Nat, +p: Nat, +L0: List<&2, T.Fact>, +x: Nat, etm: {Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n) == tmv : Bool}, bd: {Nat.is_ge(N0, PN.cnt(L0)) == True{} : Bool}, a: {Tree.alive_path(1n+p, L0, x) == True{} : Bool}, ih: @n1: Nat -> {Nat.is_ge(n1, PN.cnt(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x))) == True{} : Bool} -> {Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, x)) == True{} : Bool} -> {Tree.alive_path(1n+n1, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, x)) == True{} : Bool}) -> {Tree.alive_path(1n+N0, L0, x) == True{} : Bool}:
  match tmv:
    case True{}:
      %Equal.sym(Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n), True{}, etm) : {Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n})) && Bool.pick(Unit -> Bool, _, u => True{}, u => Tree.alive_path(N0, L0, Tree.parent(L0, x)))(Unit{}) == True{} : Bool}
      Ox.and_true(Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n})), True{}, PM.okof(Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n), Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n})), Tree.alive_path(p, L0, Tree.parent(L0, x)), a), {==})
    case False{}:
      +etm2 = etm
      +ka = PM.nxa(Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n), Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n})), Tree.alive_path(p, L0, Tree.parent(L0, x)), etm2, a)
      +okv = L.and_l(Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n})), Tree.alive_path(p, L0, Tree.parent(L0, x)), ka)
      +ap = L.and_r(Nat.is_gt(Tree.node_kind(L0, x), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n})), Tree.alive_path(p, L0, Tree.parent(L0, x)), ka)
      +k3 = PX2.k3_of(Nat.is_eq(x, 0n), F.exists(F.field(L0, T.Space{}, x)), F.exists(F.field(L0, T.Folder{}, x)), F.exists(F.field(L0, T.Page{}, x)), L.and_l(Nat.is_gt(Tree.node_kind(L0, x), 0n), Bool.not(F.has(L0, T.Fact{T.Tombstone{}, x, 0n, 0n})), okv), etm2)
      +ax = PM.or_l(Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, x)), PC.reach(p, L0, Tree.parent(L0, x), x), PW2.walk_dn(p, L0, x, Tree.parent(L0, x), ap), PM.rch(PC.reach(p, L0, Tree.parent(L0, x), x), p, L0, x, {==}, etm2, ap))
      nm(N0, p, L0, x, N.ge_trans(N0, PN.cnt(L0), 1n+PN.cnt(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x)), bd, PN2.cnt_lx(L0, x, k3)), okv, k3, etm2, ax, ih)

# A node alive under any fuel is alive with one step per folder or page fact.
def ph(f: Nat, +N0: Nat, +L0: List<&2, T.Fact>, +x: Nat, bd: {Nat.is_ge(N0, PN.cnt(L0)) == True{} : Bool}, a: {Tree.alive_path(f, L0, x) == True{} : Bool}) -> {Tree.alive_path(1n+N0, L0, x) == True{} : Bool}:
  match f:
    case 0n:
      L.absurd_ft({Tree.alive_path(1n+N0, L0, x) == True{} : Bool}, a)
    case 1n+(+p):
      ph_c(Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(L0, x), 2n), N0, p, L0, x, {==}, bd, a, n1 => b => h => ph(p, n1, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, x), b, h))
