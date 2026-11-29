import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./delete-law.bend as DL
import ./rc-anc.bend as RA
import ./ts-lib.bend as TS
import ./sm-lib.bend as SM

def so_self(+p: Nat, +xs: List<&2, T.Fact>, +space: Nat, sk: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == True{} : Bool}) -> {Tree.space_of(1n+p, xs, space) == space : Nat}:
  %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, space), 2n), True{}, sk) : {Bool.pick(Unit -> Nat, _ || Nat.is_eq(space, 0n), u => space, u => Tree.space_of(p, xs, Tree.parent(xs, space)))(Unit{}) == space : Nat}
  {==}

def an_at(+xs: List<&2, T.Fact>, +space: Nat, +p: Nat, -a: Nat, -b: Nat, e: {a == b : Nat}, h: {Tree.ancestor(p, xs, space, a) == True{} : Bool}) -> {Tree.ancestor(p, xs, space, b) == True{} : Bool}:
  %e : {Tree.ancestor(p, xs, space, _) == True{} : Bool}
  h

def so_c2(b2: Bool, +p: Nat, +xs: List<&2, T.Fact>, +space: Nat, +id: Nat, eb2: {Nat.is_eq(Tree.node_kind(xs, id), 2n) == b2 : Bool}, nz: {Nat.is_eq(id, 0n) == False{} : Bool}, an: {Tree.ancestor(p, xs, space, Tree.parent(xs, id)) == True{} : Bool}, gz: {Nat.is_gt(space, 0n) == True{} : Bool}, ts: {TS.ts(xs, xs) == True{} : Bool}, ih: {Tree.ancestor(p, xs, space, Tree.parent(xs, id)) == True{} : Bool} -> {Tree.space_of(p, xs, Tree.parent(xs, id)) == space : Nat}) -> {Tree.space_of(1n+p, xs, id) == space : Nat}:
  match b2:
    case True{}:
      L.clash({Tree.space_of(1n+p, xs, id) == space : Nat}, Tree.ancestor(p, xs, space, 0n), an_at(xs, space, p, Tree.parent(xs, id), 0n, SM.par0(xs, id, eb2, ts), an), DL.anc0(p, xs, space, gz))
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, id), 2n), False{}, eb2) : {Bool.pick(Unit -> Nat, _ || Nat.is_eq(id, 0n), u => id, u => Tree.space_of(p, xs, Tree.parent(xs, id)))(Unit{}) == space : Nat}
      %Equal.sym(Bool, Nat.is_eq(id, 0n), False{}, nz) : {Bool.pick(Unit -> Nat, False{} || _, u => id, u => Tree.space_of(p, xs, Tree.parent(xs, id)))(Unit{}) == space : Nat}
      ih(an)

def so_c1(b1: Bool, +p: Nat, +xs: List<&2, T.Fact>, +space: Nat, +id: Nat, eb1: {Nat.is_eq(space, id) == b1 : Bool}, +anc: {Tree.ancestor(1n+p, xs, space, id) == True{} : Bool}, +sk: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == True{} : Bool}, gz: {Nat.is_gt(space, 0n) == True{} : Bool}, ts: {TS.ts(xs, xs) == True{} : Bool}, ih: {Tree.ancestor(p, xs, space, Tree.parent(xs, id)) == True{} : Bool} -> {Tree.space_of(p, xs, Tree.parent(xs, id)) == space : Nat}) -> {Tree.space_of(1n+p, xs, id) == space : Nat}:
  match b1:
    case True{}:
      %N.eq_of_is_eq(space, id, eb1) : {Tree.space_of(1n+p, xs, _) == space : Nat}
      so_self(p, xs, space, sk)
    case False{}:
      +eb = eb1
      so_c2(Nat.is_eq(Tree.node_kind(xs, id), 2n), p, xs, space, id, {==}, RA.anc_nz(p, xs, space, id, anc, eb), RA.anc_next(p, xs, space, id, anc, eb), gz, ts, ih)

# Below a space, the nearest space is that space.
def so_eq(f: Nat, +xs: List<&2, T.Fact>, +space: Nat, +id: Nat, anc: {Tree.ancestor(f, xs, space, id) == True{} : Bool}, +sk: {Nat.is_eq(Tree.node_kind(xs, space), 2n) == True{} : Bool}, +gz: {Nat.is_gt(space, 0n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}) -> {Tree.space_of(f, xs, id) == space : Nat}:
  match f:
    case 0n:
      L.absurd_ft({Tree.space_of(0n, xs, id) == space : Nat}, anc)
    case 1n+(+p):
      so_c1(Nat.is_eq(space, id), p, xs, space, id, {==}, anc, sk, gz, ts, h => so_eq(p, xs, space, Tree.parent(xs, id), h, sk, gz, ts))
