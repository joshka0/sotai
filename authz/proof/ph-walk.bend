import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./ap-lib2.bend as AL2
import ./ph-cyc.bend as PC
import ./ph-lx.bend as PX
import ./ph-lx2.bend as PX2

# Away from x, one step of the reduced walk is a step of the original.
def step_eq(+L0: List<&2, T.Fact>, +x: Nat, +y: Nat, +p: Nat, +ne: {Nat.is_eq(y, x) == False{} : Bool}) -> {Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y) == Nat.is_gt(Tree.node_kind(L0, y), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n), u => True{}, u => Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, y)))(Unit{}) : Bool}:
  %Equal.sym(Nat, Tree.node_kind(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y), Tree.node_kind(L0, y), PX.kd_lx(L0, x, y, ne)) : {Nat.is_gt(_, 0n) && Bool.not(F.has(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Fact{T.Tombstone{}, y, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y)))(Unit{}) == Nat.is_gt(Tree.node_kind(L0, y), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n), u => True{}, u => Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, y)))(Unit{}) : Bool}
  %Equal.sym(Bool, F.has(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Fact{T.Tombstone{}, y, 0n, 0n}), F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n}), PX.tb_lx(L0, x, y)) : {Nat.is_gt(Tree.node_kind(L0, y), 0n) && Bool.not(_) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n), u => True{}, u => Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y)))(Unit{}) == Nat.is_gt(Tree.node_kind(L0, y), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n), u => True{}, u => Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, y)))(Unit{}) : Bool}
  %Equal.sym(Nat, Tree.parent(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y), Tree.parent(L0, y), PX.pa_lx(L0, x, y, ne)) : {Nat.is_gt(Tree.node_kind(L0, y), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n), u => True{}, u => Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), _))(Unit{}) == Nat.is_gt(Tree.node_kind(L0, y), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n), u => True{}, u => Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, y)))(Unit{}) : Bool}
  {==}

def ap_f(+L0: List<&2, T.Fact>, +x: Nat, +p: Nat, k3: {Nat.is_ge(Tree.node_kind(L0, x), 3n) == True{} : Bool}) -> {Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), x) == False{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), x), 0n, PX2.kd_x(L0, x, k3)) : {Nat.is_gt(_, 0n) && Bool.not(F.has(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Fact{T.Tombstone{}, x, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), x)))(Unit{}) == False{} : Bool}
  {==}

def w_h2(+L0: List<&2, T.Fact>, +x: Nat, +p: Nat, k3: {Nat.is_ge(Tree.node_kind(L0, x), 3n) == True{} : Bool}, e: {Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), x) == True{} : Bool}) -> {False{} == True{} : Bool}:
  L.clash({False{} == True{} : Bool}, Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), x), e, ap_f(L0, x, p, k3))

def at_y(+L0: List<&2, T.Fact>, +x: Nat, -y: Nat, +p: Nat, e: {y == x : Nat}, h: {Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y) == True{} : Bool}) -> {Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), x) == True{} : Bool}:
  %e : {Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), _) == True{} : Bool}
  h

def ap_t(+L0: List<&2, T.Fact>, +x: Nat, +y: Nat, +p: Nat, ne: {Nat.is_eq(y, x) == False{} : Bool}, e: {Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y) == True{} : Bool}) -> {Nat.is_gt(Tree.node_kind(L0, y), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n})) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n), u => True{}, u => Tree.alive_path(p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, y)))(Unit{}) == True{} : Bool}:
  %step_eq(L0, x, y, p, ne) : {_ == True{} : Bool}
  e

def w_hit(+L0: List<&2, T.Fact>, +x: Nat, +p: Nat, -G: Type, k3: {Nat.is_ge(Tree.node_kind(L0, x), 3n) == True{} : Bool}, e: {Tree.alive_path(1n+p, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), x) == True{} : Bool}) -> G:
  L.absurd_ft(G, w_h2(L0, x, p, k3, e))

def w_b(b: Bool, +q1: Nat, +L0: List<&2, T.Fact>, +x: Nat, +y: Nat, eb: {Nat.is_eq(y, x) == b : Bool}, +k3: {Nat.is_ge(Tree.node_kind(L0, x), 3n) == True{} : Bool}, e: {Tree.alive_path(1n+q1, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y) == True{} : Bool}, ih: {Tree.alive_path(q1, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, y)) == True{} : Bool} -> {Tree.alive_path(q1, L0, Tree.parent(L0, y)) == True{} : Bool}) -> {Tree.alive_path(1n+q1, L0, y) == True{} : Bool}:
  match b:
    case True{}:
      w_hit(L0, x, q1, {Tree.alive_path(1n+q1, L0, y) == True{} : Bool}, k3, at_y(L0, x, y, q1, N.eq_of_is_eq(y, x, eb), e))
    case False{}:
      +eb2 = eb
      AL2.am(Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(L0, y), 2n), Nat.is_gt(Tree.node_kind(L0, y), 0n) && Bool.not(F.has(L0, T.Fact{T.Tombstone{}, y, 0n, 0n})), Tree.alive_path(q1, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), Tree.parent(L0, y)), Tree.alive_path(q1, L0, Tree.parent(L0, y)), ap_t(L0, x, y, q1, eb2, e), ih)

# A walk in the reduced list is a walk in the original.
def walk_up(q: Nat, +L0: List<&2, T.Fact>, +x: Nat, +y: Nat, +k3: {Nat.is_ge(Tree.node_kind(L0, x), 3n) == True{} : Bool}, e: {Tree.alive_path(q, F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), y) == True{} : Bool}) -> {Tree.alive_path(q, L0, y) == True{} : Bool}:
  match q:
    case 0n:
      L.absurd_ft({Tree.alive_path(0n, L0, y) == True{} : Bool}, e)
    case 1n+(+q1):
      w_b(Nat.is_eq(y, x), q1, L0, x, y, {==}, k3, e, h => walk_up(q1, L0, x, Tree.parent(L0, y), k3, h))
