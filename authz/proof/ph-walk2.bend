import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./ph-cyc.bend as PC
import ./ph-walk.bend as PW

def vstep(tmv: Bool, okv: Bool, -A: Bool, -AXp: Bool, -R: Bool, e: {okv && Bool.pick(Unit -> Bool, tmv, u => True{}, u => A)(Unit{}) == True{} : Bool}, ih: {A == True{} : Bool} -> {AXp || R == True{} : Bool}) -> {(okv && Bool.pick(Unit -> Bool, tmv, u => True{}, u => AXp)(Unit{})) || (Bool.not(tmv) && R) == True{} : Bool}:
  match tmv okv:
    case True{} True{}:
      {==}
    case _ False{}:
      L.absurd_ft({(False{} && Bool.pick(Unit -> Bool, tmv, u => True{}, u => AXp)(Unit{})) || (Bool.not(tmv) && R) == True{} : Bool}, e)
    case False{} True{}:
      ih(e)

def vb(b: Bool, +p: Nat, +L0: List<&2, T.Fact>, +x: Nat, +y: Nat, eb: {Nat.is_eq(y, x) == b : Bool}, e: {Tree.alive_path(1n+p, L0, y) == True{} : Bool}, ih: {Tree.alive_path(p, L0, Tree.parent(L0, y)) == True{} : Bool} -> {Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, y)) || PC.reach(p, L0, Tree.parent(L0, y), x) == True{} : Bool}) -> {Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y) || PC.reach(1n+p, L0, y, x) == True{} : Bool}:
  match b:
    case True{}:
      %Equal.sym(Bool, Nat.is_eq(y, x), True{}, eb) : {Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y) || (_ || (Bool.not(Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n)) && PC.reach(p, L0, Tree.parent(L0, y), x))) == True{} : Bool}
      L.or_true_r(Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y))
    case False{}:
      +eb2 = eb
      %Equal.sym(Bool, Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y), Nat.is_gt(Tree.node_kind(L0, y), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n), u => True{}, u => Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, y)))(Unit{}), PW.step_eq(L0, x, y, p, eb2)) : {_ || PC.reach(1n+p, L0, y, x) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(y, x), False{}, eb2) : {(Nat.is_gt(Tree.node_kind(L0, y), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n), u => True{}, u => Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, y)))(Unit{})) || (_ || (Bool.not(Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n)) && PC.reach(p, L0, Tree.parent(L0, y), x))) == True{} : Bool}
      vstep(Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n), Nat.is_gt(Tree.node_kind(L0, y), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n})), Tree.alive_path(p, L0, Tree.parent(L0, y)), Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, y)), PC.reach(p, L0, Tree.parent(L0, y), x), e, ih)

# An original walk either avoids x, and is a reduced walk, or meets x.
def walk_dn(q: Nat, +L0: List<&2, T.Fact>, +x: Nat, +y: Nat, e: {Tree.alive_path(q, L0, y) == True{} : Bool}) -> {Tree.alive_path(q, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y) || PC.reach(q, L0, y, x) == True{} : Bool}:
  match q:
    case 0n:
      L.absurd_ft({Tree.alive_path(0n, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y) || PC.reach(0n, L0, y, x) == True{} : Bool}, e)
    case 1n+(+p):
      vb(Nat.is_eq(y, x), p, L0, x, y, {==}, e, h => walk_dn(p, L0, x, Tree.parent(L0, y), h))
