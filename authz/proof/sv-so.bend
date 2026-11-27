import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./mw-off.bend as MO
import ./ep-mv2.bend as MV2
import ./sv-anc.bend as SA

def so_q(c: Bool, -x: Nat, -A: Nat, -B: Nat, f: {c == False{} : Bool} -> {A == B : Nat}) -> {Bool.pick(Unit -> Nat, c, u => x, u => A)(Unit{}) == Bool.pick(Unit -> Nat, c, u => x, u => B)(Unit{}) : Nat}:
  match c:
    case True{}:
      {==}
    case False{}:
      f({==})

# Off the moved subtree the space is unchanged.
def so_w2(f: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +x: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, na: {Tree.ancestor(f, xs, root, x) == False{} : Bool}) -> {Tree.space_of(f, F.set_field(xs, rel, root, d, 0n), x) == Tree.space_of(f, xs, x) : Nat}:
  match f:
    case 0n:
      {==}
    case 1n+(+p):
      +na2 = na
      +ne = L.or_false_l(Nat.is_eq(root, x), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(p, xs, root, Tree.parent(xs, x)))(Unit{}), na2)
      +ne2 = MV2.nes(x, root, ne)
      +rest = L.or_false_r(Nat.is_eq(root, x), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(p, xs, root, Tree.parent(xs, x)))(Unit{}), na2)
      %Equal.sym(Nat, Tree.node_kind(F.set_field(xs, rel, root, d, 0n), x), Tree.node_kind(xs, x), MO.kd_off(xs, rel, root, d, x, ne, ne2)) : {Bool.pick(Unit -> Nat, Nat.is_eq(_, 2n) || Nat.is_eq(x, 0n), u => x, u => Tree.space_of(p, F.set_field(xs, rel, root, d, 0n), Tree.parent(F.set_field(xs, rel, root, d, 0n), x)))(Unit{}) == Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, x), 2n) || Nat.is_eq(x, 0n), u => x, u => Tree.space_of(p, xs, Tree.parent(xs, x)))(Unit{}) : Nat}
      %Equal.sym(Nat, Tree.parent(F.set_field(xs, rel, root, d, 0n), x), Tree.parent(xs, x), MO.pa_off(xs, rel, root, d, x, ne, ne2)) : {Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, x), 2n) || Nat.is_eq(x, 0n), u => x, u => Tree.space_of(p, F.set_field(xs, rel, root, d, 0n), _))(Unit{}) == Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, x), 2n) || Nat.is_eq(x, 0n), u => x, u => Tree.space_of(p, xs, Tree.parent(xs, x)))(Unit{}) : Nat}
      so_q(Nat.is_eq(Tree.node_kind(xs, x), 2n) || Nat.is_eq(x, 0n), x, Tree.space_of(p, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, x)), Tree.space_of(p, xs, Tree.parent(xs, x)), c => so_w2(p, xs, rel, root, d, Tree.parent(xs, x), kr, MV2.pkf(Nat.is_eq(x, 0n), Tree.ancestor(p, xs, root, Tree.parent(xs, x)), L.or_false_r(Nat.is_eq(Tree.node_kind(xs, x), 2n), Nat.is_eq(x, 0n), c), rest)))

def sfb(b2: Bool, b0: Bool, +q1: Nat, +f1: Nat, +g1: Nat, +xs: List<&2, T.Fact>, +a: Nat, eb2: {Nat.is_eq(Tree.node_kind(xs, a), 2n) == b2 : Bool}, eb0: {Nat.is_eq(a, 0n) == b0 : Bool}, e: {Tree.alive_path(1n+q1, P.proj(TF.TC(), xs), a) == True{} : Bool}, ih: {Tree.alive_path(q1, P.proj(TF.TC(), xs), Tree.parent(xs, a)) == True{} : Bool} -> {Tree.space_of(f1, xs, Tree.parent(xs, a)) == Tree.space_of(g1, xs, Tree.parent(xs, a)) : Nat}) -> {Bool.pick(Unit -> Nat, b2 || b0, u => a, u => Tree.space_of(f1, xs, Tree.parent(xs, a)))(Unit{}) == Bool.pick(Unit -> Nat, b2 || b0, u => a, u => Tree.space_of(g1, xs, Tree.parent(xs, a)))(Unit{}) : Nat}:
  match b2 b0:
    case True{} _:
      {==}
    case False{} True{}:
      {==}
    case False{} False{}:
      ih(SA.nt_step(xs, a, q1, e, eb0, eb2))

# A finite chain gives the same space for every adequate fuel.
def so_fi(q: Nat, f: Nat, g: Nat, +xs: List<&2, T.Fact>, +a: Nat, e: {Tree.alive_path(q, P.proj(TF.TC(), xs), a) == True{} : Bool}, ef: {Nat.is_ge(f, q) == True{} : Bool}, eg: {Nat.is_ge(g, q) == True{} : Bool}) -> {Tree.space_of(f, xs, a) == Tree.space_of(g, xs, a) : Nat}:
  match q f g:
    case 0n _ _:
      L.absurd_ft({Tree.space_of(f, xs, a) == Tree.space_of(g, xs, a) : Nat}, e)
    case 1n+q1 0n _:
      L.absurd_ft({Tree.space_of(0n, xs, a) == Tree.space_of(g, xs, a) : Nat}, ef)
    case 1n+q1 1n+f1 0n:
      L.absurd_ft({Tree.space_of(1n+f1, xs, a) == Tree.space_of(0n, xs, a) : Nat}, eg)
    case 1n+(+q1) 1n+(+f1) 1n+(+g1):
      sfb(Nat.is_eq(Tree.node_kind(xs, a), 2n), Nat.is_eq(a, 0n), q1, f1, g1, xs, a, {==}, {==}, e, z => so_fi(q1, f1, g1, xs, Tree.parent(xs, a), z, ef, eg))

def skb(b2: Bool, b0: Bool, +p: Nat, +xs: List<&2, T.Fact>, +x: Nat, eb2: {Nat.is_eq(Tree.node_kind(xs, x), 2n) == b2 : Bool}, eb0: {Nat.is_eq(x, 0n) == b0 : Bool}, ih: {Nat.is_eq(Tree.space_of(p, xs, Tree.parent(xs, x)), 0n) || Nat.is_eq(Tree.node_kind(xs, Tree.space_of(p, xs, Tree.parent(xs, x))), 2n) == True{} : Bool}) -> {Nat.is_eq(Bool.pick(Unit -> Nat, b2 || b0, u => x, u => Tree.space_of(p, xs, Tree.parent(xs, x)))(Unit{}), 0n) || Nat.is_eq(Tree.node_kind(xs, Bool.pick(Unit -> Nat, b2 || b0, u => x, u => Tree.space_of(p, xs, Tree.parent(xs, x)))(Unit{})), 2n) == True{} : Bool}:
  match b2 b0:
    case True{} _:
      L.or_true_r2(Nat.is_eq(x, 0n), Nat.is_eq(Tree.node_kind(xs, x), 2n), eb2)
    case False{} True{}:
      L.or_true_l(Nat.is_eq(x, 0n), Nat.is_eq(Tree.node_kind(xs, x), 2n), eb0)
    case False{} False{}:
      ih

# A space lookup yields the root or a space.
def so_k(f: Nat, +xs: List<&2, T.Fact>, +x: Nat) -> {Nat.is_eq(Tree.space_of(f, xs, x), 0n) || Nat.is_eq(Tree.node_kind(xs, Tree.space_of(f, xs, x)), 2n) == True{} : Bool}:
  match f:
    case 0n:
      {==}
    case 1n+(+p):
      skb(Nat.is_eq(Tree.node_kind(xs, x), 2n), Nat.is_eq(x, 0n), p, xs, x, {==}, {==}, so_k(p, xs, Tree.parent(xs, x)))
