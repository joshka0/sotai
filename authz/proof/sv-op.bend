import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../laws/move-progress.bend as MP
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./nat.bend as N
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ts-lib.bend as TS
import ./ap-lib2.bend as AP2
import ./ad-lib.bend as AL
import ./ep-mv2.bend as MV2
import ./sa-ch.bend as SC
import ./sv-anc.bend as SA

def wb(which: Bool, +xs: List<&2, T.Fact>, +root: Nat, +d: Nat, +a: Nat, e: {Tree.ancestor(1n+List.length(&2, T.Fact, xs), xs, a, Bool.pick(Nat, which, Tree.parent(xs, root), d)) == True{} : Bool}) -> {Tree.beneath(xs, a, Tree.parent(xs, root)) || Tree.beneath(xs, a, d) == True{} : Bool}:
  match which:
    case True{}:
      L.or_true_l(Tree.beneath(xs, a, Tree.parent(xs, root)), Tree.beneath(xs, a, d), e)
    case False{}:
      L.or_true_r2(Tree.beneath(xs, a, Tree.parent(xs, root)), Tree.beneath(xs, a, d), e)

def ach(+j: Nat, +xs: List<&2, T.Fact>, +a: Nat, +S: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, ap: {Tree.alive_path(j, P.proj(TF.TC(), xs), a) == True{} : Bool}, sj: {Tree.space_of(j, xs, a) == S : Nat}) -> {Tree.ancestor(j, xs, S, a) == True{} : Bool}:
  %Equal.sym(Bool, Tree.ancestor(j, xs, S, a), Nat.is_eq(Tree.space_of(j, xs, a), S), SC.ch(j, xs, a, S, ts, kS, ap)) : {_ == True{} : Bool}
  %Equal.sym(Nat, Tree.space_of(j, xs, a), S, sj) : {Nat.is_eq(_, S) == True{} : Bool}
  N.is_eq_refl(S)

# A node on a parent chain, below the space, lies on the chains named by the law.
def opc_of(+xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +a: Nat, +which: Bool, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, ka2: {Nat.is_eq(Tree.node_kind(xs, a), 2n) == False{} : Bool}, +j: Nat, sj: {Tree.space_of(j, xs, a) == S : Nat}, apj: {Tree.alive_path(j, P.proj(TF.TC(), xs), a) == True{} : Bool}, jF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), j) == True{} : Bool}, +k: Nat, ka: {Tree.ancestor(k, xs, a, Bool.pick(Nat, which, Tree.parent(xs, root), d)) == True{} : Bool}, kF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), k) == True{} : Bool}) -> {MP.on_parent_chains(xs, S, root, d, a) == True{} : Bool}:
  Ox.and_true(Nat.is_ne(a, S) && Tree.beneath(xs, S, a), Tree.beneath(xs, a, Tree.parent(xs, root)) || Tree.beneath(xs, a, d), Ox.and_true(Nat.is_ne(a, S), Tree.beneath(xs, S, a), L.not_false(Nat.is_eq(a, S), MV2.nes(a, S, SC.txb(Nat.is_eq(S, a), xs, S, a, {==}, kS, ka2))), SA.anc_mono(j, 1n+List.length(&2, T.Fact, xs), xs, S, a, jF, ach(j, xs, a, S, ts, kS, apj, sj))), wb(which, xs, root, d, a, SA.anc_mono(k, 1n+List.length(&2, T.Fact, xs), xs, a, Bool.pick(Nat, which, Tree.parent(xs, root), d), kF, ka)))

def so0(j: Nat, +xs: List<&2, T.Fact>, jg: {Nat.is_ge(j, 1n) == True{} : Bool}) -> {Tree.space_of(j, xs, 0n) == 0n : Nat}:
  match j:
    case 0n:
      L.absurd_ft({Tree.space_of(0n, xs, 0n) == 0n : Nat}, jg)
    case 1n+p:
      {==}

# The space of the root node 0 is 0.
def sz(-a: Nat, +j: Nat, +xs: List<&2, T.Fact>, -S: Nat, e0: {a == 0n : Nat}, sj: {Tree.space_of(j, xs, a) == S : Nat}, jg: {Nat.is_ge(j, 1n) == True{} : Bool}) -> {S == 0n : Nat}:
  %sj : {_ == 0n : Nat}
  %Equal.sym(Nat, a, 0n, e0) : {Tree.space_of(j, xs, _) == 0n : Nat}
  so0(j, xs, jg)

# A space on its own chain is that chain's space.
def sk2(j: Nat, +xs: List<&2, T.Fact>, +a: Nat, -S: Nat, eb2: {Nat.is_eq(Tree.node_kind(xs, a), 2n) == True{} : Bool}, sj: {Tree.space_of(j, xs, a) == S : Nat}, jg: {Nat.is_ge(j, 1n) == True{} : Bool}) -> {a == S : Nat}:
  match j:
    case 0n:
      L.absurd_ft({a == S : Nat}, jg)
    case 1n+(+p):
      %sj : {a == _ : Nat}
      %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, a), 2n), True{}, eb2) : {a == Bool.pick(Unit -> Nat, _ || Nat.is_eq(a, 0n), u => a, u => Tree.space_of(p, xs, Tree.parent(xs, a)))(Unit{}) : Nat}
      {==}

# Below a folder or page the space of the parent is the same.
def sup(+j: Nat, +xs: List<&2, T.Fact>, +a: Nat, -S: Nat, eb0: {Nat.is_eq(a, 0n) == False{} : Bool}, eb2: {Nat.is_eq(Tree.node_kind(xs, a), 2n) == False{} : Bool}, sj: {Tree.space_of(1n+j, xs, a) == S : Nat}) -> {Tree.space_of(j, xs, Tree.parent(xs, a)) == S : Nat}:
  %sj : {Tree.space_of(j, xs, Tree.parent(xs, a)) == _ : Nat}
  %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, a), 2n), False{}, eb2) : {Tree.space_of(j, xs, Tree.parent(xs, a)) == Bool.pick(Unit -> Nat, _ || Nat.is_eq(a, 0n), u => a, u => Tree.space_of(j, xs, Tree.parent(xs, a)))(Unit{}) : Nat}
  %Equal.sym(Bool, Nat.is_eq(a, 0n), False{}, eb0) : {Tree.space_of(j, xs, Tree.parent(xs, a)) == Bool.pick(Unit -> Nat, False{} || _, u => a, u => Tree.space_of(j, xs, Tree.parent(xs, a)))(Unit{}) : Nat}
  {==}

def kfs(+F0: Nat, +k: Nat, +q: Nat, e: {Nat.is_ge(F0, Nat.add(k, 1n+q)) == True{} : Bool}) -> {Nat.is_ge(F0, 1n+Nat.add(k, q)) == True{} : Bool}:
  %SA.add_s(k, q) : {Nat.is_ge(F0, _) == True{} : Bool}
  e

def pkx(c: Bool, -X: Bool, e: {Bool.pick(Unit -> Bool, c, u => False{}, u => X)(Unit{}) == True{} : Bool}) -> {X == True{} : Bool}:
  match c:
    case True{}:
      L.absurd_ft({X == True{} : Bool}, e)
    case False{}:
      e

def pkt(c: Bool, -X: Bool, e: {Bool.pick(Unit -> Bool, c, u => False{}, u => X)(Unit{}) == True{} : Bool}) -> {c == False{} : Bool}:
  match c:
    case True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case False{}:
      {==}

def k2b(b: Bool, +xs: List<&2, T.Fact>, +root: Nat, +x: Nat, eb: {Nat.is_eq(Tree.node_kind(xs, x), 2n) == b : Bool}, n0: {Nat.is_eq(x, 0n) == False{} : Bool}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, bn: {Tree.beneath(xs, root, x) == True{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, Tree.beneath(xs, root, x), bn, AL.nsb(xs, root, x, SA.sp_ex(xs, x, n0, eb), rk, rp, ts))
    case False{}:
      {==}
