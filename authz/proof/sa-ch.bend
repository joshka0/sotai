import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ts-lib.bend as TS
import ./ts-frame.bend as TF
import ./pz-lib.bend as Z
import ./sm-lib.bend as SM
import ./ad-lib.bend as AL
import ./ep-lib.bend as EL
import ./sa-pz.bend as SZ

def ax(+xs: List<&2, T.Fact>, +x: Nat, +p: Nat, e: {Tree.alive_path(1n+p, P.proj(TF.TC(), xs), x) == True{} : Bool}) -> {(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(False{})) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)))(Unit{}) == True{} : Bool}:
  %EL.kdn(xs, x) : {(Nat.is_gt(_, 0n) && Bool.not(False{})) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)))(Unit{}) == True{} : Bool}
  %EL.tbn(xs, x) : {(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), xs), x), 0n) && Bool.not(_)) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), xs), x), 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)))(Unit{}) == True{} : Bool}
  %EL.pan(xs, x) : {(Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), xs), x), 0n) && Bool.not(F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, x, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), xs), x), 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), _))(Unit{}) == True{} : Bool}
  e

def c2b(b0: Bool, b2: Bool, +p: Nat, +xs: List<&2, T.Fact>, +x: Nat, eb0: {Nat.is_eq(x, 0n) == b0 : Bool}, eb2: {Nat.is_eq(Tree.node_kind(xs, x), 2n) == b2 : Bool}, a: {(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(False{})) && Bool.pick(Unit -> Bool, b0 || b2, u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)))(Unit{}) == True{} : Bool}, +iv: {Z.allz(xs) == True{} : Bool}, nz: {b0 == False{} : Bool}, ih: {Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)) == True{} : Bool} -> {Nat.is_eq(Tree.parent(xs, x), 0n) == False{} : Bool} -> {Nat.is_eq(Tree.node_kind(xs, Tree.space_of(p, xs, Tree.parent(xs, x))), 2n) == True{} : Bool}) -> {Nat.is_eq(Tree.node_kind(xs, Bool.pick(Unit -> Nat, b2 || b0, u => x, u => Tree.space_of(p, xs, Tree.parent(xs, x)))(Unit{})), 2n) == True{} : Bool}:
  match b0 b2:
    case True{} _:
      L.absurd({Nat.is_eq(Tree.node_kind(xs, Bool.pick(Unit -> Nat, b2 || True{}, u => x, u => Tree.space_of(p, xs, Tree.parent(xs, x)))(Unit{})), 2n) == True{} : Bool}, nz)
    case False{} True{}:
      eb2
    case False{} False{}:
      +a2 = a
      ih(L.and_r(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(False{}), Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)), a2), SZ.pz_x(xs, x, iv, eb0, eb2, L.and_l(Nat.is_gt(Tree.node_kind(xs, x), 0n), Bool.not(False{}), L.and_l(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(False{}), Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)), a2))))

# A finite chain from a nonzero node ends in a space.
def ch2(f: Nat, +xs: List<&2, T.Fact>, +x: Nat, +iv: {Z.allz(xs) == True{} : Bool}, a: {Tree.alive_path(f, P.proj(TF.TC(), xs), x) == True{} : Bool}, nz: {Nat.is_eq(x, 0n) == False{} : Bool}) -> {Nat.is_eq(Tree.node_kind(xs, Tree.space_of(f, xs, x)), 2n) == True{} : Bool}:
  match f:
    case 0n:
      L.absurd_ft({Nat.is_eq(Tree.node_kind(xs, Tree.space_of(0n, xs, x)), 2n) == True{} : Bool}, a)
    case 1n+(+p):
      c2b(Nat.is_eq(x, 0n), Nat.is_eq(Tree.node_kind(xs, x), 2n), p, xs, x, {==}, {==}, ax(xs, x, p, a), iv, nz, y => z => ch2(p, xs, Tree.parent(xs, x), iv, y, z))

def s0(+xs: List<&2, T.Fact>, +S: Nat, kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}) -> {Nat.is_eq(S, 0n) == False{} : Bool}:
  SZ.s0b(Nat.is_eq(S, 0n), Bool.pick(Nat, F.exists(F.field(xs, T.Space{}, S)), 2n, Bool.pick(Nat, F.exists(F.field(xs, T.Folder{}, S)), 3n, Bool.pick(Nat, F.exists(F.field(xs, T.Page{}, S)), 4n, 0n))), kS)

def ofs(b: Bool) -> {b || False{} == b : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def kt(+xs: List<&2, T.Fact>, -S: Nat, -x: Nat, e: {S == x : Nat}, kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}) -> {Nat.is_eq(Tree.node_kind(xs, x), 2n) == True{} : Bool}:
  %e : {Nat.is_eq(Tree.node_kind(xs, _), 2n) == True{} : Bool}
  kS

def txb(b: Bool, +xs: List<&2, T.Fact>, +S: Nat, +x: Nat, eb: {Nat.is_eq(S, x) == b : Bool}, kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, kx: {Nat.is_eq(Tree.node_kind(xs, x), 2n) == False{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, Nat.is_eq(Tree.node_kind(xs, x), 2n), kt(xs, S, x, N.eq_of_is_eq(S, x, eb), kS), kx)
    case False{}:
      {==}

def fin(+S: Nat, +x: Nat) -> {Nat.is_eq(S, x) || False{} == Nat.is_eq(x, S) : Bool}:
  %Equal.sym(Bool, Nat.is_eq(x, S), Nat.is_eq(S, x), N.is_eq_sym(x, S)) : {Nat.is_eq(S, x) || False{} == _ : Bool}
  ofs(Nat.is_eq(S, x))

def c1b(b0: Bool, b2: Bool, +p: Nat, +xs: List<&2, T.Fact>, +x: Nat, +S: Nat, eb0: {Nat.is_eq(x, 0n) == b0 : Bool}, eb2: {Nat.is_eq(Tree.node_kind(xs, x), 2n) == b2 : Bool}, a: {(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(False{})) && Bool.pick(Unit -> Bool, b0 || b2, u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)))(Unit{}) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, ih: {Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)) == True{} : Bool} -> {Tree.ancestor(p, xs, S, Tree.parent(xs, x)) == Nat.is_eq(Tree.space_of(p, xs, Tree.parent(xs, x)), S) : Bool}) -> {Nat.is_eq(S, x) || Bool.pick(Unit -> Bool, b0, u => False{}, u => Tree.ancestor(p, xs, S, Tree.parent(xs, x)))(Unit{}) == Nat.is_eq(Bool.pick(Unit -> Nat, b2 || b0, u => x, u => Tree.space_of(p, xs, Tree.parent(xs, x)))(Unit{}), S) : Bool}:
  match b0 b2:
    case True{} True{}:
      fin(S, x)
    case True{} False{}:
      fin(S, x)
    case False{} True{}:
      %Equal.sym(Nat, Tree.parent(xs, x), 0n, SM.par0(xs, x, eb2, ts)) : {Nat.is_eq(S, x) || Tree.ancestor(p, xs, S, _) == Nat.is_eq(x, S) : Bool}
      %Equal.sym(Bool, Tree.ancestor(p, xs, S, 0n), False{}, AL.az(p, xs, S, s0(xs, S, kS))) : {Nat.is_eq(S, x) || _ == Nat.is_eq(x, S) : Bool}
      fin(S, x)
    case False{} False{}:
      %Equal.sym(Bool, Nat.is_eq(S, x), False{}, txb(Nat.is_eq(S, x), xs, S, x, {==}, kS, eb2)) : {_ || Tree.ancestor(p, xs, S, Tree.parent(xs, x)) == Nat.is_eq(Tree.space_of(p, xs, Tree.parent(xs, x)), S) : Bool}
      ih(L.and_r(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(False{}), Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)), a))

# Along a finite chain, a space is above x exactly when it is the space of x.
def ch(f: Nat, +xs: List<&2, T.Fact>, +x: Nat, +S: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, a: {Tree.alive_path(f, P.proj(TF.TC(), xs), x) == True{} : Bool}) -> {Tree.ancestor(f, xs, S, x) == Nat.is_eq(Tree.space_of(f, xs, x), S) : Bool}:
  match f:
    case 0n:
      L.absurd_ft({Tree.ancestor(0n, xs, S, x) == Nat.is_eq(Tree.space_of(0n, xs, x), S) : Bool}, a)
    case 1n+(+p):
      c1b(Nat.is_eq(x, 0n), Nat.is_eq(Tree.node_kind(xs, x), 2n), p, xs, x, S, {==}, {==}, ax(xs, x, p, a), ts, kS, y => ch(p, xs, Tree.parent(xs, x), S, ts, kS, y))
