import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./tm-lib.bend as TL
import ./mw-chain.bend as MCh
import ./ep-lib.bend as EL
import ./ep-mv2.bend as MV2
import ./sa-ch.bend as SC

def pkm(c: Bool, -A: Bool, -B: Bool, e: {Bool.pick(Unit -> Bool, c, u => False{}, u => A)(Unit{}) == True{} : Bool}, f: {A == True{} : Bool} -> {B == True{} : Bool}) -> {Bool.pick(Unit -> Bool, c, u => False{}, u => B)(Unit{}) == True{} : Bool}:
  match c:
    case True{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case False{}:
      f(e)

# A walk that meets a node within some fuel meets it with more.
def anc_mono(f: Nat, g: Nat, +xs: List<&2, T.Fact>, +a: Nat, +x: Nat, ge: {Nat.is_ge(g, f) == True{} : Bool}, e: {Tree.ancestor(f, xs, a, x) == True{} : Bool}) -> {Tree.ancestor(g, xs, a, x) == True{} : Bool}:
  match f g:
    case 0n _:
      L.absurd_ft({Tree.ancestor(g, xs, a, x) == True{} : Bool}, e)
    case 1n+p 0n:
      L.absurd_ft({Tree.ancestor(0n, xs, a, x) == True{} : Bool}, ge)
    case 1n+(+p) 1n+(+q):
      TL.orm(Nat.is_eq(a, x), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(p, xs, a, Tree.parent(xs, x)))(Unit{}), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(q, xs, a, Tree.parent(xs, x)))(Unit{}), e, y => pkm(Nat.is_eq(x, 0n), Tree.ancestor(p, xs, a, Tree.parent(xs, x)), Tree.ancestor(q, xs, a, Tree.parent(xs, x)), y, z => anc_mono(p, q, xs, a, Tree.parent(xs, x), ge, z)))

def amf(b: Bool, f: Nat, g: Nat, +xs: List<&2, T.Fact>, +a: Nat, +x: Nat, eb: {Tree.ancestor(f, xs, a, x) == b : Bool}, ge: {Nat.is_ge(g, f) == True{} : Bool}, e: {Tree.ancestor(g, xs, a, x) == False{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, Tree.ancestor(g, xs, a, x), anc_mono(f, g, xs, a, x, ge, eb), e)
    case False{}:
      {==}

# A walk that misses a node misses it with less fuel.
def anc_low(+f: Nat, +g: Nat, +xs: List<&2, T.Fact>, +a: Nat, +x: Nat, ge: {Nat.is_ge(g, f) == True{} : Bool}, e: {Tree.ancestor(g, xs, a, x) == False{} : Bool}) -> {Tree.ancestor(f, xs, a, x) == False{} : Bool}:
  amf(Tree.ancestor(f, xs, a, x), f, g, xs, a, x, {==}, ge, e)

def anc_refl(p: Nat, +xs: List<&2, T.Fact>, +a: Nat) -> {Tree.ancestor(1n+p, xs, a, a) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(a, a), True{}, N.is_eq_refl(a)) : {_ || Bool.pick(Unit -> Bool, Nat.is_eq(a, 0n), u => False{}, u => Tree.ancestor(p, xs, a, Tree.parent(xs, a)))(Unit{}) == True{} : Bool}
  {==}

def asb(b: Bool, +p: Nat, +xs: List<&2, T.Fact>, +a: Nat, +x: Nat, eb: {Nat.is_eq(a, x) == b : Bool}, e: {b || Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(p, xs, a, Tree.parent(xs, x)))(Unit{}) == True{} : Bool}, +nz: {Nat.is_eq(a, 0n) == False{} : Bool}, ih: {Tree.ancestor(p, xs, a, Tree.parent(xs, x)) == True{} : Bool} -> {Tree.ancestor(1n+p, xs, Tree.parent(xs, a), Tree.parent(xs, x)) == True{} : Bool}) -> {Tree.ancestor(2n+p, xs, Tree.parent(xs, a), x) == True{} : Bool}:
  match b:
    case True{}:
      %N.eq_of_is_eq(a, x, eb) : {Tree.ancestor(2n+p, xs, Tree.parent(xs, a), _) == True{} : Bool}
      %Equal.sym(Bool, Nat.is_eq(a, 0n), False{}, nz) : {Nat.is_eq(Tree.parent(xs, a), a) || Bool.pick(Unit -> Bool, _, u => False{}, u => Tree.ancestor(1n+p, xs, Tree.parent(xs, a), Tree.parent(xs, a)))(Unit{}) == True{} : Bool}
      L.or_true_r2(Nat.is_eq(Tree.parent(xs, a), a), Tree.ancestor(1n+p, xs, Tree.parent(xs, a), Tree.parent(xs, a)), anc_refl(p, xs, Tree.parent(xs, a)))
    case False{}:
      L.or_true_r2(Nat.is_eq(Tree.parent(xs, a), x), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(1n+p, xs, Tree.parent(xs, a), Tree.parent(xs, x)))(Unit{}), pkm(Nat.is_eq(x, 0n), Tree.ancestor(p, xs, a, Tree.parent(xs, x)), Tree.ancestor(1n+p, xs, Tree.parent(xs, a), Tree.parent(xs, x)), e, ih))

# One step up from a met node is met one step later.
def anc_step(k: Nat, +xs: List<&2, T.Fact>, +a: Nat, +x: Nat, e: {Tree.ancestor(k, xs, a, x) == True{} : Bool}, +nz: {Nat.is_eq(a, 0n) == False{} : Bool}) -> {Tree.ancestor(1n+k, xs, Tree.parent(xs, a), x) == True{} : Bool}:
  match k:
    case 0n:
      L.absurd_ft({Tree.ancestor(1n, xs, Tree.parent(xs, a), x) == True{} : Bool}, e)
    case 1n+(+p):
      asb(Nat.is_eq(a, x), p, xs, a, x, {==}, e, nz, z => anc_step(p, xs, a, Tree.parent(xs, x), z, nz))

def add_s(k: Nat, +q: Nat) -> {Nat.add(k, 1n+q) == 1n+Nat.add(k, q) : Nat}:
  match k:
    case 0n:
      {==}
    case 1n+(+p):
      %Equal.sym(Nat, Nat.add(p, 1n+q), 1n+Nat.add(p, q), add_s(p, q)) : {1n+_ == 1n+(1n+Nat.add(p, q)) : Nat}
      {==}

def sxb(b1: Bool, b2: Bool, b3: Bool, b4: Bool, e1: {b1 == False{} : Bool}, e2: {Nat.is_eq(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 2n) == True{} : Bool}) -> {b2 == True{} : Bool}:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      L.absurd({b2 == True{} : Bool}, e1)
    case False{} True{} _ _:
      {==}
    case False{} False{} True{} _:
      L.absurd_ft({False{} == True{} : Bool}, e2)
    case False{} False{} False{} True{}:
      L.absurd_ft({False{} == True{} : Bool}, e2)
    case False{} False{} False{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, e2)

# A nonzero node of kind 2 has a space field.
def sp_ex(+xs: List<&2, T.Fact>, +x: Nat, n0: {Nat.is_eq(x, 0n) == False{} : Bool}, k2: {Nat.is_eq(Tree.node_kind(xs, x), 2n) == True{} : Bool}) -> {F.exists(F.field(xs, T.Space{}, x)) == True{} : Bool}:
  sxb(Nat.is_eq(x, 0n), F.exists(F.field(xs, T.Space{}, x)), F.exists(F.field(xs, T.Folder{}, x)), F.exists(F.field(xs, T.Page{}, x)), n0, k2)

# A chain through a folder or page continues at its parent.
def nt_step(+xs: List<&2, T.Fact>, +x: Nat, +p: Nat, e: {Tree.alive_path(1n+p, P.proj(TF.TC(), xs), x) == True{} : Bool}, n0: {Nat.is_eq(x, 0n) == False{} : Bool}, n2: {Nat.is_eq(Tree.node_kind(xs, x), 2n) == False{} : Bool}) -> {Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)) == True{} : Bool}:
  MCh.pk3(Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)), Ox.or_false(Nat.is_eq(x, 0n), Nat.is_eq(Tree.node_kind(xs, x), 2n), n0, n2), L.and_r(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(False{}), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)))(Unit{}), SC.ax(xs, x, p, e)))

# A chain of the new node projection that avoids the moved node is an old chain.
def av_rev(q: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +r: Nat, +d: Nat, +y: Nat, e: {Tree.alive_path(q, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y) == True{} : Bool}, na: {Tree.ancestor(q, xs, r, y) == False{} : Bool}) -> {Tree.alive_path(q, P.proj(TF.TC(), xs), y) == True{} : Bool}:
  match q:
    case 0n:
      e
    case 1n+(+p):
      +na2 = na
      +ne = L.or_false_l(Nat.is_eq(r, y), Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n), u => False{}, u => Tree.ancestor(p, xs, r, Tree.parent(xs, y)))(Unit{}), na2)
      +ne2 = MV2.nes(y, r, ne)
      +rest = L.or_false_r(Nat.is_eq(r, y), Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n), u => False{}, u => Tree.ancestor(p, xs, r, Tree.parent(xs, y)))(Unit{}), na2)
      %MV2.kq(xs, rel, r, d, y, ne, ne2) : {(Nat.is_gt(_, 0n) && Bool.not(F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, y, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(P.proj(TF.TC(), xs), y)))(Unit{}) == True{} : Bool}
      %MV2.tq(xs, rel, r, d, y) : {(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), 0n) && Bool.not(_)) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(P.proj(TF.TC(), xs), y)))(Unit{}) == True{} : Bool}
      %Equal.sym(Nat, Tree.parent(P.proj(TF.TC(), xs), y), Tree.parent(xs, y), EL.pan(xs, y)) : {(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), 0n) && Bool.not(F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, y, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), _))(Unit{}) == True{} : Bool}
      MV2.an3(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), 0n), F.has(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{T.Tombstone{}, y, 0n, 0n}), Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), 2n), Tree.alive_path(p, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y)), Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, y)), e, ec => x => av_rev(p, xs, rel, r, d, Tree.parent(xs, y), MV2.cp(p, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), Tree.parent(xs, y), MV2.pq2(xs, rel, r, d, y, ne, ne2), x), MV2.pkf(Nat.is_eq(y, 0n), Tree.ancestor(p, xs, r, Tree.parent(xs, y)), L.or_false_l(Nat.is_eq(y, 0n), Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), y), 2n), ec), rest)))
