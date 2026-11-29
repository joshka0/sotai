import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./ts-lib.bend as TS
import ./sm-lib.bend as SM
import ./sm-walk.bend as SW
import ./ad-lib.bend as AL
import ./ph-cnt.bend as PN
import ./ph-main2.bend as PM
import ./mw-off.bend as MO
import ./af-frame.bend as AFr

def eq_ap(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +r: Nat, +gp: Nat, +n13: {Nat.is_eq(F.relation_code(rel), 13n) == False{} : Bool}, +n13b: {Nat.is_eq(13n, F.relation_code(rel)) == False{} : Bool}, +ne: {Nat.is_eq(root, r) == False{} : Bool}, +ne2: {Nat.is_eq(r, root) == False{} : Bool}) -> {Tree.alive_path(1n+gp, F.set_field(xs, rel, root, d, 0n), r) == (Nat.is_gt(Tree.node_kind(xs, r), 0n) && Bool.not(F.has(xs, T.Fact{T.Tombstone{}, r, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), u => True{}, u => Tree.alive_path(gp, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, r)))(Unit{}) : Bool}:
  %Equal.sym(Nat, Tree.node_kind(F.set_field(xs, rel, root, d, 0n), r), Tree.node_kind(xs, r), MO.kd_off(xs, rel, root, d, r, ne, ne2)) : {(Nat.is_gt(_, 0n) && Bool.not(F.has(F.set_field(xs, rel, root, d, 0n), T.Fact{T.Tombstone{}, r, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(gp, F.set_field(xs, rel, root, d, 0n), Tree.parent(F.set_field(xs, rel, root, d, 0n), r)))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, r), 0n) && Bool.not(F.has(xs, T.Fact{T.Tombstone{}, r, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), u => True{}, u => Tree.alive_path(gp, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, r)))(Unit{}) : Bool}
  %Equal.sym(Bool, F.has(F.set_field(xs, rel, root, d, 0n), T.Fact{T.Tombstone{}, r, 0n, 0n}), F.has(xs, T.Fact{T.Tombstone{}, r, 0n, 0n}), MO.tb_off(xs, rel, root, d, r, n13, n13b)) : {(Nat.is_gt(Tree.node_kind(xs, r), 0n) && Bool.not(_)) && Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), u => True{}, u => Tree.alive_path(gp, F.set_field(xs, rel, root, d, 0n), Tree.parent(F.set_field(xs, rel, root, d, 0n), r)))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, r), 0n) && Bool.not(F.has(xs, T.Fact{T.Tombstone{}, r, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), u => True{}, u => Tree.alive_path(gp, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, r)))(Unit{}) : Bool}
  %Equal.sym(Nat, Tree.parent(F.set_field(xs, rel, root, d, 0n), r), Tree.parent(xs, r), MO.pa_off(xs, rel, root, d, r, ne, ne2)) : {(Nat.is_gt(Tree.node_kind(xs, r), 0n) && Bool.not(F.has(xs, T.Fact{T.Tombstone{}, r, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), u => True{}, u => Tree.alive_path(gp, F.set_field(xs, rel, root, d, 0n), _))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, r), 0n) && Bool.not(F.has(xs, T.Fact{T.Tombstone{}, r, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), u => True{}, u => Tree.alive_path(gp, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, r)))(Unit{}) : Bool}
  {==}

def trb(-a: Bool, -b: Bool, eq: {a == b : Bool}, e: {a == True{} : Bool}) -> {b == True{} : Bool}:
  %eq : {_ == True{} : Bool}
  e

def pk3(c: Bool, -X: Bool, ec: {c == False{} : Bool}, e: {Bool.pick(Unit -> Bool, c, u => True{}, u => X)(Unit{}) == True{} : Bool}) -> {X == True{} : Bool}:
  match c:
    case True{}:
      L.absurd({X == True{} : Bool}, ec)
    case False{}:
      e

def pk4(c: Bool, -X: Bool, ec: {c == False{} : Bool}, e: {X == True{} : Bool}) -> {Bool.pick(Unit -> Bool, c, u => True{}, u => X)(Unit{}) == True{} : Bool}:
  match c:
    case True{}:
      L.absurd({True{} == True{} : Bool}, ec)
    case False{}:
      e

def k2f(b2: Bool, +xs: List<&2, T.Fact>, +root: Nat, +r: Nat, +p: Nat, eb2: {Nat.is_eq(Tree.node_kind(xs, r), 2n) == b2 : Bool}, anc: {Tree.ancestor(p, xs, root, Tree.parent(xs, r)) == True{} : Bool}, +rnz: {Nat.is_eq(root, 0n) == False{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}) -> {b2 == False{} : Bool}:
  match b2:
    case True{}:
      L.clash({True{} == False{} : Bool}, Tree.ancestor(p, xs, root, 0n), SW.an_at(xs, root, p, Tree.parent(xs, r), 0n, SM.par0(xs, r, eb2, ts), anc), AL.az(p, xs, root, rnz))
    case False{}:
      {==}

def c3(g: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +r: Nat, +p: Nat, +n13: {Nat.is_eq(F.relation_code(rel), 13n) == False{} : Bool}, +n13b: {Nat.is_eq(13n, F.relation_code(rel)) == False{} : Bool}, +ne: {Nat.is_eq(root, r) == False{} : Bool}, +ez: {Nat.is_eq(r, 0n) == False{} : Bool}, +anc: {Tree.ancestor(p, xs, root, Tree.parent(xs, r)) == True{} : Bool}, al: {Tree.alive_path(g, F.set_field(xs, rel, root, d, 0n), r) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +rnz: {Nat.is_eq(root, 0n) == False{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, ih: @gq: Nat -> {Tree.alive_path(gq, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, r)) == True{} : Bool} -> {Tree.alive(xs, Tree.parent(xs, r)) == True{} : Bool}) -> {Tree.alive(xs, r) == True{} : Bool}:
  match g:
    case 0n:
      L.absurd_ft({Tree.alive(xs, r) == True{} : Bool}, al)
    case 1n+(+gp):
      +bt = trb(Tree.alive_path(1n+gp, F.set_field(xs, rel, root, d, 0n), r), (Nat.is_gt(Tree.node_kind(xs, r), 0n) && Bool.not(F.has(xs, T.Fact{T.Tombstone{}, r, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), u => True{}, u => Tree.alive_path(gp, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, r)))(Unit{}), eq_ap(xs, rel, root, d, r, gp, n13, n13b, ne, AFr.sy(r, root, ne)), al)
      +cf = Ox.or_false(Nat.is_eq(r, 0n), Nat.is_eq(Tree.node_kind(xs, r), 2n), ez, k2f(Nat.is_eq(Tree.node_kind(xs, r), 2n), xs, root, r, p, {==}, anc, rnz, ts))
      +hd = L.and_l(Nat.is_gt(Tree.node_kind(xs, r), 0n) && Bool.not(F.has(xs, T.Fact{T.Tombstone{}, r, 0n, 0n})), Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), u => True{}, u => Tree.alive_path(gp, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, r)))(Unit{}), bt)
      PM.ph(2n+List.length(&2, T.Fact, xs), List.length(&2, T.Fact, xs), xs, r, PN.cnt_len(xs), Ox.and_true(Nat.is_gt(Tree.node_kind(xs, r), 0n) && Bool.not(F.has(xs, T.Fact{T.Tombstone{}, r, 0n, 0n})), Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), u => True{}, u => Tree.alive_path(1n+List.length(&2, T.Fact, xs), xs, Tree.parent(xs, r)))(Unit{}), hd, pk4(Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), Tree.alive_path(1n+List.length(&2, T.Fact, xs), xs, Tree.parent(xs, r)), cf, ih(gp, pk3(Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), Tree.alive_path(gp, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, r)), cf, L.and_r(Nat.is_gt(Tree.node_kind(xs, r), 0n) && Bool.not(F.has(xs, T.Fact{T.Tombstone{}, r, 0n, 0n})), Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(xs, r), 2n), u => True{}, u => Tree.alive_path(gp, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, r)))(Unit{}), bt))))))

def c2(z: Bool, g: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +r: Nat, +p: Nat, +n13: {Nat.is_eq(F.relation_code(rel), 13n) == False{} : Bool}, +n13b: {Nat.is_eq(13n, F.relation_code(rel)) == False{} : Bool}, +ne: {Nat.is_eq(root, r) == False{} : Bool}, ez: {Nat.is_eq(r, 0n) == z : Bool}, anc: {Bool.pick(Unit -> Bool, z, u => False{}, u => Tree.ancestor(p, xs, root, Tree.parent(xs, r)))(Unit{}) == True{} : Bool}, al: {Tree.alive_path(g, F.set_field(xs, rel, root, d, 0n), r) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +rnz: {Nat.is_eq(root, 0n) == False{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, ih: @gq: Nat -> {Tree.alive_path(gq, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, r)) == True{} : Bool} -> {Tree.ancestor(p, xs, root, Tree.parent(xs, r)) == True{} : Bool} -> {Tree.alive(xs, Tree.parent(xs, r)) == True{} : Bool}) -> {Tree.alive(xs, r) == True{} : Bool}:
  match z:
    case True{}:
      L.absurd_ft({Tree.alive(xs, r) == True{} : Bool}, anc)
    case False{}:
      +an = anc
      c3(g, xs, rel, root, d, r, p, n13, n13b, ne, ez, an, al, alr, rnz, ts, gq => x => ih(gq, x, an))

def c1(c: Bool, g: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +r: Nat, +p: Nat, +n13: {Nat.is_eq(F.relation_code(rel), 13n) == False{} : Bool}, +n13b: {Nat.is_eq(13n, F.relation_code(rel)) == False{} : Bool}, ec: {Nat.is_eq(root, r) == c : Bool}, anc: {c || Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n), u => False{}, u => Tree.ancestor(p, xs, root, Tree.parent(xs, r)))(Unit{}) == True{} : Bool}, al: {Tree.alive_path(g, F.set_field(xs, rel, root, d, 0n), r) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +rnz: {Nat.is_eq(root, 0n) == False{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, ih: @gq: Nat -> {Tree.alive_path(gq, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, r)) == True{} : Bool} -> {Tree.ancestor(p, xs, root, Tree.parent(xs, r)) == True{} : Bool} -> {Tree.alive(xs, Tree.parent(xs, r)) == True{} : Bool}) -> {Tree.alive(xs, r) == True{} : Bool}:
  match c:
    case True{}:
      %N.eq_of_is_eq(root, r, ec) : {Tree.alive(xs, _) == True{} : Bool}
      alr
    case False{}:
      c2(Nat.is_eq(r, 0n), g, xs, rel, root, d, r, p, n13, n13b, ec, {==}, anc, al, alr, rnz, ts, ih)

# A node beneath the moved root that is alive after the move was alive before.
def ch(f: Nat, g: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +r: Nat, +n13: {Nat.is_eq(F.relation_code(rel), 13n) == False{} : Bool}, +n13b: {Nat.is_eq(13n, F.relation_code(rel)) == False{} : Bool}, anc: {Tree.ancestor(f, xs, root, r) == True{} : Bool}, al: {Tree.alive_path(g, F.set_field(xs, rel, root, d, 0n), r) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +rnz: {Nat.is_eq(root, 0n) == False{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}) -> {Tree.alive(xs, r) == True{} : Bool}:
  match f:
    case 0n:
      L.absurd_ft({Tree.alive(xs, r) == True{} : Bool}, anc)
    case 1n+(+p):
      c1(Nat.is_eq(root, r), g, xs, rel, root, d, r, p, n13, n13b, {==}, anc, al, alr, rnz, ts, gq => x => y => ch(p, gq, xs, rel, root, d, Tree.parent(xs, r), n13, n13b, y, x, alr, rnz, ts))
