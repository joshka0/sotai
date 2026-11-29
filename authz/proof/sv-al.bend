import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ap-lib2.bend as AP2
import ./mw-off.bend as MO
import ./mw-chain.bend as MCh
import ./ep-mv2.bend as MV2
import ./sv-fr.bend as FR
import ./sv-anc.bend as SA

def aq(k0: Bool, -t: Bool, c: Bool, -A: Bool, -B: Bool, f: {c == False{} : Bool} -> {A == B : Bool}) -> {(k0 && Bool.not(t)) && Bool.pick(Unit -> Bool, c, u => True{}, u => A)(Unit{}) == (k0 && Bool.not(t)) && Bool.pick(Unit -> Bool, c, u => True{}, u => B)(Unit{}) : Bool}:
  match c:
    case True{}:
      {==}
    case False{}:
      %Equal.sym(Bool, A, B, f({==})) : {(k0 && Bool.not(t)) && _ == (k0 && Bool.not(t)) && B : Bool}
      {==}

# Off the moved subtree liveness is unchanged.
def al_w2(f: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +x: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, na: {Tree.ancestor(f, xs, root, x) == False{} : Bool}) -> {Tree.alive_path(f, F.set_field(xs, rel, root, d, 0n), x) == Tree.alive_path(f, xs, x) : Bool}:
  match f:
    case 0n:
      {==}
    case 1n+(+p):
      +na2 = na
      +ne = L.or_false_l(Nat.is_eq(root, x), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(p, xs, root, Tree.parent(xs, x)))(Unit{}), na2)
      +ne2 = MV2.nes(x, root, ne)
      +rest = L.or_false_r(Nat.is_eq(root, x), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(p, xs, root, Tree.parent(xs, x)))(Unit{}), na2)
      %Equal.sym(Nat, Tree.node_kind(F.set_field(xs, rel, root, d, 0n), x), Tree.node_kind(xs, x), MO.kd_off(xs, rel, root, d, x, ne, ne2)) : {(Nat.is_gt(_, 0n) && Bool.not(F.flag(F.set_field(xs, rel, root, d, 0n), T.Tombstone{}, x))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(p, F.set_field(xs, rel, root, d, 0n), Tree.parent(F.set_field(xs, rel, root, d, 0n), x)))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, x))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(p, xs, Tree.parent(xs, x)))(Unit{}) : Bool}
      %Equal.sym(Bool, F.flag(F.set_field(xs, rel, root, d, 0n), T.Tombstone{}, x), F.flag(xs, T.Tombstone{}, x), FR.hs_off(xs, rel, root, d, T.Tombstone{}, x, 0n, 0n, FR.nc(rel, 13n, kr, {==}, {==}), FR.ncr(rel, 13n, kr, {==}, {==}))) : {(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(_)) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(p, F.set_field(xs, rel, root, d, 0n), Tree.parent(F.set_field(xs, rel, root, d, 0n), x)))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, x))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(p, xs, Tree.parent(xs, x)))(Unit{}) : Bool}
      %Equal.sym(Nat, Tree.parent(F.set_field(xs, rel, root, d, 0n), x), Tree.parent(xs, x), MO.pa_off(xs, rel, root, d, x, ne, ne2)) : {(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, x))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(p, F.set_field(xs, rel, root, d, 0n), _))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, x))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(p, xs, Tree.parent(xs, x)))(Unit{}) : Bool}
      aq(Nat.is_gt(Tree.node_kind(xs, x), 0n), F.flag(xs, T.Tombstone{}, x), Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), Tree.alive_path(p, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, x)), Tree.alive_path(p, xs, Tree.parent(xs, x)), c => al_w2(p, xs, rel, root, d, Tree.parent(xs, x), kr, MV2.pkf(Nat.is_eq(x, 0n), Tree.ancestor(p, xs, root, Tree.parent(xs, x)), L.or_false_l(Nat.is_eq(x, 0n), Nat.is_eq(Tree.node_kind(xs, x), 2n), c), rest)))

def alb(b: Bool, +q1: Nat, +g1: Nat, +xs: List<&2, T.Fact>, +y: Nat, eb: {Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(xs, y), 2n) == b : Bool}, +e: {(Nat.is_gt(Tree.node_kind(xs, y), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, y))) && Bool.pick(Unit -> Bool, b, u => True{}, u => Tree.alive_path(g1, xs, Tree.parent(xs, y)))(Unit{}) == True{} : Bool}, c: {Tree.alive_path(1n+q1, P.proj(TF.TC(), xs), y) == True{} : Bool}, ih: {Tree.alive_path(g1, xs, Tree.parent(xs, y)) == True{} : Bool} -> {Tree.alive_path(q1, P.proj(TF.TC(), xs), Tree.parent(xs, y)) == True{} : Bool} -> {Tree.alive_path(q1, xs, Tree.parent(xs, y)) == True{} : Bool}) -> {(Nat.is_gt(Tree.node_kind(xs, y), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, y))) && Bool.pick(Unit -> Bool, b, u => True{}, u => Tree.alive_path(q1, xs, Tree.parent(xs, y)))(Unit{}) == True{} : Bool}:
  match b:
    case True{}:
      Ox.and_true(Nat.is_gt(Tree.node_kind(xs, y), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, y)), True{}, L.and_l(Nat.is_gt(Tree.node_kind(xs, y), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, y)), True{}, e), {==})
    case False{}:
      +eb2 = eb
      Ox.and_true(Nat.is_gt(Tree.node_kind(xs, y), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, y)), Tree.alive_path(q1, xs, Tree.parent(xs, y)), L.and_l(Nat.is_gt(Tree.node_kind(xs, y), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, y)), Tree.alive_path(g1, xs, Tree.parent(xs, y)), e), ih(L.and_r(Nat.is_gt(Tree.node_kind(xs, y), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, y)), Tree.alive_path(g1, xs, Tree.parent(xs, y)), e), SA.nt_step(xs, y, q1, c, L.or_false_l(Nat.is_eq(y, 0n), Nat.is_eq(Tree.node_kind(xs, y), 2n), eb2), L.or_false_r(Nat.is_eq(y, 0n), Nat.is_eq(Tree.node_kind(xs, y), 2n), eb2))))

# A live node with a finite chain is live within that chain's length.
def aln(q: Nat, g: Nat, +xs: List<&2, T.Fact>, +y: Nat, e: {Tree.alive_path(g, xs, y) == True{} : Bool}, c: {Tree.alive_path(q, P.proj(TF.TC(), xs), y) == True{} : Bool}) -> {Tree.alive_path(q, xs, y) == True{} : Bool}:
  match q g:
    case 0n _:
      c
    case 1n+q1 0n:
      L.absurd_ft({Tree.alive_path(1n+q1, xs, y) == True{} : Bool}, e)
    case 1n+(+q1) 1n+(+g1):
      alb(Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(xs, y), 2n), q1, g1, xs, y, {==}, e, c, a => b => aln(q1, g1, xs, Tree.parent(xs, y), a, b))
