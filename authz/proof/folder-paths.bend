import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/anonymous.bend as Anon
import ../laws/intent-folder-creator.bend as Creator
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ts-lib.bend as TS
import ./sm-lib.bend as SM
import ./sv-anc.bend as SA
import ./rc-inh.bend as RI
import ./folder-erasure.bend as E
import ./lm-gw.bend as LG
import ./ap-lib.bend as AP

# One shared walk shape for publication and share-link paths.
def head(+pub: Bool, +xs: List<&2, T.Fact>, +target: Nat, +id: Nat) -> Bool:
  Bool.pick(Bool, pub, F.flag(xs, T.Published{}, id), Nat.is_eq(target, id))

def walk(f: Nat, +pub: Bool, +cut: Bool, +xs: List<&2, T.Fact>, +target: Nat, +id: Nat) -> Bool:
  match f:
    case 0n: False{}
    case 1n+p:
      head(pub, xs, target, id) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || (cut && F.flag(xs, T.Restricted{}, id)), z => False{}, z => walk(p, pub, cut, xs, target, Tree.parent(xs, id)))(Unit{})

def public(f: Nat, +xs: List<&2, T.Fact>, +id: Nat) -> {walk(f, True{}, True{}, xs, 0n, id) == Anon.public_path(f, xs, id) : Bool}:
  match f:
    case 0n: {==}
    case 1n+(+p):
      %public(p, xs, Tree.parent(xs, id)) : {head(True{}, xs, 0n, id) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), z => False{}, z => walk(p, True{}, True{}, xs, 0n, Tree.parent(xs, id)))(Unit{}) == head(True{}, xs, 0n, id) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), z => False{}, z => _)(Unit{}) : Bool}
      {==}

def link(f: Nat, +xs: List<&2, T.Fact>, +target: Nat, +id: Nat) -> {walk(f, False{}, True{}, xs, target, id) == Anon.link_path(f, xs, target, id) : Bool}:
  match f:
    case 0n: {==}
    case 1n+(+p):
      %link(p, xs, target, Tree.parent(xs, id)) : {head(False{}, xs, target, id) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), z => False{}, z => walk(p, False{}, True{}, xs, target, Tree.parent(xs, id)))(Unit{}) == head(False{}, xs, target, id) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), z => False{}, z => _)(Unit{}) : Bool}
      {==}

def root(p: Nat, +pub: Bool, +cut: Bool, +xs: List<&2, T.Fact>, +target: Nat, e: {Nat.is_ge(p, 1n) == True{} : Bool}) -> {walk(p, pub, cut, xs, target, 0n) == walk(1n, pub, cut, xs, target, 0n) : Bool}:
  match p:
    case 0n: L.absurd_ft({False{} == walk(1n, pub, cut, xs, target, 0n) : Bool}, e)
    case 1n+p0: {==}

def walk_pick(c: Bool, +h: Bool, -a: Bool, -b: Bool, e: {a == b : Bool}) -> {h || Bool.pick(Unit -> Bool, c, z => False{}, z => a)(Unit{}) == h || Bool.pick(Unit -> Bool, c, z => False{}, z => b)(Unit{}) : Bool}:
  match c:
    case True{}: {==}
    case False{}:
      %e : {h || a == h || _ : Bool}
      {==}

def space(p: Nat, +pub: Bool, +cut: Bool, +xs: List<&2, T.Fact>, +target: Nat, +id: Nat, +p0: {Tree.parent(xs, id) == 0n : Nat}, ge: {Nat.is_ge(p, 1n) == True{} : Bool}) -> {walk(1n+p, pub, cut, xs, target, id) == walk(2n, pub, cut, xs, target, id) : Bool}:
  %Equal.sym(Nat, Tree.parent(xs, id), 0n, p0) : {head(pub, xs, target, id) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || (cut && F.flag(xs, T.Restricted{}, id)), z => False{}, z => walk(p, pub, cut, xs, target, _))(Unit{}) == head(pub, xs, target, id) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || (cut && F.flag(xs, T.Restricted{}, id)), z => False{}, z => walk(1n, pub, cut, xs, target, _))(Unit{}) : Bool}
  walk_pick(Nat.is_eq(id, 0n) || (cut && F.flag(xs, T.Restricted{}, id)), head(pub, xs, target, id), walk(p, pub, cut, xs, target, 0n), walk(1n, pub, cut, xs, target, 0n), root(p, pub, cut, xs, target, ge))

def stable_case(z: Bool, k: Bool, +q: Nat, +p: Nat, +r: Nat, +pub: Bool, +cut: Bool, +xs: List<&2, T.Fact>, +target: Nat, +id: Nat, ez: {Nat.is_eq(id, 0n) == z : Bool}, ek: {Nat.is_eq(Tree.node_kind(xs, id), 2n) == k : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, a: {Tree.alive_path(1n+q, P.proj(TF.TC(), xs), id) == True{} : Bool}, +gp: {Nat.is_ge(p, 1n+q) == True{} : Bool}, +gr: {Nat.is_ge(r, 1n+q) == True{} : Bool}, ih: {Tree.alive_path(q, P.proj(TF.TC(), xs), Tree.parent(xs, id)) == True{} : Bool} -> {walk(p, pub, cut, xs, target, Tree.parent(xs, id)) == walk(r, pub, cut, xs, target, Tree.parent(xs, id)) : Bool}) -> {walk(1n+p, pub, cut, xs, target, id) == walk(1n+r, pub, cut, xs, target, id) : Bool}:
  match z k:
    case True{} _:
      %Equal.sym(Nat, id, 0n, N.eq_of_is_eq(id, 0n, ez)) : {walk(1n+p, pub, cut, xs, target, _) == walk(1n+r, pub, cut, xs, target, _) : Bool}
      {==}
    case False{} True{}:
      +p0 = SM.par0(xs, id, ek, ts)
      Equal.trans(Bool, walk(1n+p, pub, cut, xs, target, id), walk(2n, pub, cut, xs, target, id), walk(1n+r, pub, cut, xs, target, id), space(p, pub, cut, xs, target, id, p0, N.ge_trans(p, 1n+q, 1n, gp, N.ge_zero(q))), Equal.sym(Bool, walk(1n+r, pub, cut, xs, target, id), walk(2n, pub, cut, xs, target, id), space(r, pub, cut, xs, target, id, p0, N.ge_trans(r, 1n+q, 1n, gr, N.ge_zero(q)))))
    case False{} False{}:
      walk_pick(Nat.is_eq(id, 0n) || (cut && F.flag(xs, T.Restricted{}, id)), head(pub, xs, target, id), walk(p, pub, cut, xs, target, Tree.parent(xs, id)), walk(r, pub, cut, xs, target, Tree.parent(xs, id)), ih(SA.nt_step(xs, id, q, a, ez, ek)))

def stable(q: Nat, p: Nat, r: Nat, +pub: Bool, +cut: Bool, +xs: List<&2, T.Fact>, +target: Nat, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, a: {Tree.alive_path(q, P.proj(TF.TC(), xs), id) == True{} : Bool}, gp: {Nat.is_ge(p, 1n+q) == True{} : Bool}, gr: {Nat.is_ge(r, 1n+q) == True{} : Bool}) -> {walk(p, pub, cut, xs, target, id) == walk(r, pub, cut, xs, target, id) : Bool}:
  match q p r:
    case 0n _ _: L.absurd_ft({walk(p, pub, cut, xs, target, id) == walk(r, pub, cut, xs, target, id) : Bool}, a)
    case 1n+q0 0n _: L.absurd_ft({False{} == walk(r, pub, cut, xs, target, id) : Bool}, gp)
    case 1n+q0 1n+p0 0n: L.absurd_ft({walk(1n+p0, pub, cut, xs, target, id) == False{} : Bool}, gr)
    case 1n+(+q0) 1n+(+p0) 1n+(+r0):
      +gpp = gp
      +grr = gr
      stable_case(Nat.is_eq(id, 0n), Nat.is_eq(Tree.node_kind(xs, id), 2n), q0, p0, r0, pub, cut, xs, target, id, {==}, {==}, ts, a, gpp, grr, e => stable(q0, p0, r0, pub, cut, xs, target, Tree.parent(xs, id), ts, e, gpp, grr))

def head_frame(pub: Bool, +xs: List<&2, T.Fact>, +target: Nat, +id: Nat) -> {head(pub, Creator.erase(xs), target, id) == head(pub, xs, target, id) : Bool}:
  match pub:
    case True{}: LG.has_eq([17n], Creator.erase(xs), xs, T.Fact{T.Published{}, id, 0n, 0n}, {==}, E.projection([17n], xs, {==}))
    case False{}: {==}

def frame(f: Nat, +pub: Bool, +cut: Bool, +xs: List<&2, T.Fact>, +target: Nat, +id: Nat) -> {walk(f, pub, cut, Creator.erase(xs), target, id) == walk(f, pub, cut, xs, target, id) : Bool}:
  match f:
    case 0n: {==}
    case 1n+(+p):
      %Equal.sym(Bool, head(pub, Creator.erase(xs), target, id), head(pub, xs, target, id), head_frame(pub, xs, target, id)) : {_ || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || (cut && F.flag(Creator.erase(xs), T.Restricted{}, id)), z => False{}, z => walk(p, pub, cut, Creator.erase(xs), target, Tree.parent(Creator.erase(xs), id)))(Unit{}) == walk(1n+p, pub, cut, xs, target, id) : Bool}
      %Equal.sym(Bool, F.flag(Creator.erase(xs), T.Restricted{}, id), F.flag(xs, T.Restricted{}, id), LG.has_eq([16n], Creator.erase(xs), xs, T.Fact{T.Restricted{}, id, 0n, 0n}, {==}, E.projection([16n], xs, {==}))) : {head(pub, xs, target, id) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || (cut && _), z => False{}, z => walk(p, pub, cut, Creator.erase(xs), target, Tree.parent(Creator.erase(xs), id)))(Unit{}) == walk(1n+p, pub, cut, xs, target, id) : Bool}
      %Equal.sym(Nat, Tree.parent(Creator.erase(xs), id), Tree.parent(xs, id), AP.pa_eq(Creator.erase(xs), xs, id, E.projection(AP.TRC(), xs, {==}))) : {head(pub, xs, target, id) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || (cut && F.flag(xs, T.Restricted{}, id)), z => False{}, z => walk(p, pub, cut, Creator.erase(xs), target, _))(Unit{}) == walk(1n+p, pub, cut, xs, target, id) : Bool}
      walk_pick(Nat.is_eq(id, 0n) || (cut && F.flag(xs, T.Restricted{}, id)), head(pub, xs, target, id), walk(p, pub, cut, Creator.erase(xs), target, Tree.parent(xs, id)), walk(p, pub, cut, xs, target, Tree.parent(xs, id)), frame(p, pub, cut, xs, target, Tree.parent(xs, id)))

def or_false(b: Bool) -> {b || False{} == b : Bool}:
  match b:
    case True{}: {==}
    case False{}: {==}

def ancestor(f: Nat, +xs: List<&2, T.Fact>, +target: Nat, +id: Nat) -> {walk(f, False{}, False{}, xs, target, id) == Tree.ancestor(f, xs, target, id) : Bool}:
  match f:
    case 0n: {==}
    case 1n+(+p):
      %Equal.sym(Bool, Nat.is_eq(id, 0n) || False{}, Nat.is_eq(id, 0n), or_false(Nat.is_eq(id, 0n))) : {Nat.is_eq(target, id) || Bool.pick(Unit -> Bool, _, z => False{}, z => walk(p, False{}, False{}, xs, target, Tree.parent(xs, id)))(Unit{}) == Tree.ancestor(1n+p, xs, target, id) : Bool}
      walk_pick(Nat.is_eq(id, 0n), Nat.is_eq(target, id), walk(p, False{}, False{}, xs, target, Tree.parent(xs, id)), Tree.ancestor(p, xs, target, Tree.parent(xs, id)), ancestor(p, xs, target, Tree.parent(xs, id)))
