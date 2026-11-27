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
import ./rc-inh.bend as RI
import ./mw-off.bend as MO
import ./ep-lib.bend as EL

def tn(-a: Nat, -b: Nat, -c: Nat, e1: {a == b : Nat}, e2: {b == c : Nat}) -> {a == c : Nat}:
  %e2 : {a == _ : Nat}
  e1

def tb(-a: Bool, -b: Bool, -c: Bool, e1: {a == b : Bool}, e2: {b == c : Bool}) -> {a == c : Bool}:
  %e2 : {a == _ : Bool}
  e1

def nes(+a: Nat, +b: Nat, e: {Nat.is_eq(b, a) == False{} : Bool}) -> {Nat.is_eq(a, b) == False{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(a, b), Nat.is_eq(b, a), N.is_eq_sym(a, b)) : {_ == False{} : Bool}
  e

def kq(+xs: List<&2, T.Fact>, +rel: T.Relation, +r: Nat, +d: Nat, +y: Nat, +ne: {Nat.is_eq(r, y) == False{} : Bool}, +ne2: {Nat.is_eq(y, r) == False{} : Bool}) -> {Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y) == Tree.node_kind(P.proj(TF.TC(), xs), y) : Nat}:
  tn(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), Tree.node_kind(F.set_field(xs, rel, r, d, 0n), y), Tree.node_kind(P.proj(TF.TC(), xs), y), EL.kdn(F.set_field(xs, rel, r, d, 0n), y), tn(Tree.node_kind(F.set_field(xs, rel, r, d, 0n), y), Tree.node_kind(xs, y), Tree.node_kind(P.proj(TF.TC(), xs), y), MO.kd_off(xs, rel, r, d, y, ne, ne2), Equal.sym(Nat, Tree.node_kind(P.proj(TF.TC(), xs), y), Tree.node_kind(xs, y), EL.kdn(xs, y))))

def pq2(+xs: List<&2, T.Fact>, +rel: T.Relation, +r: Nat, +d: Nat, +y: Nat, +ne: {Nat.is_eq(r, y) == False{} : Bool}, +ne2: {Nat.is_eq(y, r) == False{} : Bool}) -> {Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y) == Tree.parent(xs, y) : Nat}:
  tn(Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), Tree.parent(F.set_field(xs, rel, r, d, 0n), y), Tree.parent(xs, y), EL.pan(F.set_field(xs, rel, r, d, 0n), y), MO.pa_off(xs, rel, r, d, y, ne, ne2))

def pq(+xs: List<&2, T.Fact>, +rel: T.Relation, +r: Nat, +d: Nat, +y: Nat, +ne: {Nat.is_eq(r, y) == False{} : Bool}, +ne2: {Nat.is_eq(y, r) == False{} : Bool}) -> {Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y) == Tree.parent(P.proj(TF.TC(), xs), y) : Nat}:
  tn(Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), Tree.parent(xs, y), Tree.parent(P.proj(TF.TC(), xs), y), pq2(xs, rel, r, d, y, ne, ne2), Equal.sym(Nat, Tree.parent(P.proj(TF.TC(), xs), y), Tree.parent(xs, y), EL.pan(xs, y)))

def tq(+xs: List<&2, T.Fact>, +rel: T.Relation, +r: Nat, +d: Nat, +y: Nat) -> {F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, y, 0n, 0n}) == F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, y, 0n, 0n}) : Bool}:
  tb(F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, y, 0n, 0n}), False{}, F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, y, 0n, 0n}), EL.tbn(F.set_field(xs, rel, r, d, 0n), y), Equal.sym(Bool, F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, y, 0n, 0n}), False{}, EL.tbn(xs, y)))

def an3(k0: Bool, t: Bool, c: Bool, -A: Bool, -B: Bool, e: {(k0 && Bool.not(t)) && Bool.pick(Unit -> Bool, c, u => True{}, u => A)(Unit{}) == True{} : Bool}, f: {c == False{} : Bool} -> {A == True{} : Bool} -> {B == True{} : Bool}) -> {(k0 && Bool.not(t)) && Bool.pick(Unit -> Bool, c, u => True{}, u => B)(Unit{}) == True{} : Bool}:
  match k0 t c:
    case True{} False{} True{}:
      {==}
    case True{} False{} False{}:
      f({==}, e)
    case True{} True{} _:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case False{} _ _:
      L.absurd_ft({False{} == True{} : Bool}, e)

def pkf(c: Bool, -X: Bool, ec: {c == False{} : Bool}, e: {Bool.pick(Unit -> Bool, c, u => False{}, u => X)(Unit{}) == False{} : Bool}) -> {X == False{} : Bool}:
  match c:
    case True{}:
      L.absurd({X == False{} : Bool}, ec)
    case False{}:
      e

def cp(+q: Nat, +L0: List<&2, T.Fact>, -a: Nat, -b: Nat, eq: {a == b : Nat}, e: {Tree.alive_path(q, L0, a) == True{} : Bool}) -> {Tree.alive_path(q, L0, b) == True{} : Bool}:
  %eq : {Tree.alive_path(q, L0, _) == True{} : Bool}
  e

def tm_b(b: Bool, +p: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +r: Nat, +d: Nat, +G: Nat, +y: Nat, eb: {Nat.is_eq(y, r) == b : Bool}, e: {Tree.alive_path(1n+p, P.proj(TF.TC(), xs), y) == True{} : Bool}, +kr: {Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 0n) == True{} : Bool}, +ntr: {Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 2n) == False{} : Bool}, +pr: {Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r) == d : Nat}, +ad: {Tree.alive_path(G, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), d) == True{} : Bool}, ih: @z: Nat -> {Tree.alive_path(p, P.proj(TF.TC(), xs), z) == True{} : Bool} -> {Tree.alive_path(Nat.add(p, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), z) == True{} : Bool}) -> {Tree.alive_path(Nat.add(1n+p, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y) == True{} : Bool}:
  match b:
    case True{}:
      %Equal.sym(Nat, y, r, N.eq_of_is_eq(y, r, eb)) : {Tree.alive_path(Nat.add(1n+p, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), _) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 2n), False{}, ntr) : {(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 0n) && Bool.not(F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, r, 0n, 0n}))) && Bool.pick(Unit -> Bool, _, u => True{}, u => Tree.alive_path(Nat.add(p, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r)))(Unit{}) == True{} : Bool}
      %Equal.sym(Nat, Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), d, pr) : {(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 0n) && Bool.not(F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, r, 0n, 0n}))) && Tree.alive_path(Nat.add(p, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), _) == True{} : Bool}
      Ox.and_true(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 0n) && Bool.not(F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, r, 0n, 0n})), Tree.alive_path(Nat.add(p, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), d), Ox.and_true(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 0n), Bool.not(F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, r, 0n, 0n})), kr, L.not_false(F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, r, 0n, 0n}), EL.tbn(F.set_field(xs, rel, r, d, 0n), r))), AP2.ap_mono(G, Nat.add(p, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), d, RI.ge_add2(p, G), ad))
    case False{}:
      +eb2 = eb
      +ne = nes(r, y, eb2)
      %Equal.sym(Nat, Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), Tree.node_kind(P.proj(TF.TC(), xs), y), kq(xs, rel, r, d, y, ne, eb2)) : {(Nat.is_gt(_, 0n) && Bool.not(F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, y, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(Nat.add(p, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y)))(Unit{}) == True{} : Bool}
      %Equal.sym(Bool, F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, y, 0n, 0n}), F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, y, 0n, 0n}), tq(xs, rel, r, d, y)) : {(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), xs), y), 0n) && Bool.not(_)) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), xs), y), 2n), u => True{}, u => Tree.alive_path(Nat.add(p, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y)))(Unit{}) == True{} : Bool}
      %Equal.sym(Nat, Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), Tree.parent(P.proj(TF.TC(), xs), y), pq(xs, rel, r, d, y, ne, eb2)) : {(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), xs), y), 0n) && Bool.not(F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, y, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), xs), y), 2n), u => True{}, u => Tree.alive_path(Nat.add(p, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), _))(Unit{}) == True{} : Bool}
      an3(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), xs), y), 0n), F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, y, 0n, 0n}), Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), xs), y), 2n), Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(P.proj(TF.TC(), xs), y)), Tree.alive_path(Nat.add(p, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), Tree.parent(P.proj(TF.TC(), xs), y)), e, ec => x => ih(Tree.parent(P.proj(TF.TC(), xs), y), x))

# Every chain of the old node projection ends in the new one.
def tm(q: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +r: Nat, +d: Nat, +G: Nat, +y: Nat, e: {Tree.alive_path(q, P.proj(TF.TC(), xs), y) == True{} : Bool}, +kr: {Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 0n) == True{} : Bool}, +ntr: {Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 2n) == False{} : Bool}, +pr: {Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r) == d : Nat}, +ad: {Tree.alive_path(G, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), d) == True{} : Bool}) -> {Tree.alive_path(Nat.add(q, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y) == True{} : Bool}:
  match q:
    case 0n:
      L.absurd_ft({Tree.alive_path(Nat.add(0n, G), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y) == True{} : Bool}, e)
    case 1n+(+p):
      tm_b(Nat.is_eq(y, r), p, xs, rel, r, d, G, y, {==}, e, kr, ntr, pr, ad, z => x => tm(p, xs, rel, r, d, G, z, x, kr, ntr, pr, ad))

# A chain that avoids the moved node is unchanged.
def av(q: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +r: Nat, +d: Nat, +y: Nat, e: {Tree.alive_path(q, P.proj(TF.TC(), xs), y) == True{} : Bool}, na: {Tree.ancestor(q, xs, r, y) == False{} : Bool}) -> {Tree.alive_path(q, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y) == True{} : Bool}:
  match q:
    case 0n:
      e
    case 1n+(+p):
      +na2 = na
      +ne = L.or_false_l(Nat.is_eq(r, y), Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n), u => False{}, u => Tree.ancestor(p, xs, r, Tree.parent(xs, y)))(Unit{}), na2)
      +ne2 = nes(y, r, ne)
      +rest = L.or_false_r(Nat.is_eq(r, y), Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n), u => False{}, u => Tree.ancestor(p, xs, r, Tree.parent(xs, y)))(Unit{}), na2)
      %Equal.sym(Nat, Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), Tree.node_kind(P.proj(TF.TC(), xs), y), kq(xs, rel, r, d, y, ne, ne2)) : {(Nat.is_gt(_, 0n) && Bool.not(F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, y, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y)))(Unit{}) == True{} : Bool}
      %Equal.sym(Bool, F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, y, 0n, 0n}), F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, y, 0n, 0n}), tq(xs, rel, r, d, y)) : {(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), xs), y), 0n) && Bool.not(_)) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), xs), y), 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y)))(Unit{}) == True{} : Bool}
      %Equal.sym(Nat, Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), Tree.parent(xs, y), pq2(xs, rel, r, d, y, ne, ne2)) : {(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), xs), y), 0n) && Bool.not(F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, y, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), xs), y), 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), _))(Unit{}) == True{} : Bool}
      an3(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), xs), y), 0n), F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, y, 0n, 0n}), Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), xs), y), 2n), Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(P.proj(TF.TC(), xs), y)), Tree.alive_path(p, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), Tree.parent(xs, y)), e, ec => x => av(p, xs, rel, r, d, Tree.parent(xs, y), cp(p, P.proj(TF.TC(), xs), Tree.parent(P.proj(TF.TC(), xs), y), Tree.parent(xs, y), EL.pan(xs, y), x), pkf(Nat.is_eq(y, 0n), Tree.ancestor(p, xs, r, Tree.parent(xs, y)), L.or_false_l(Nat.is_eq(y, 0n), Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), xs), y), 2n), ec), rest)))
