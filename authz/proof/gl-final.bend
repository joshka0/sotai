import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/replay.bend as R
import ../kernel/grants-view.bend as GV
import ../laws/support.bend as S
import ../laws/view-contracts.bend as ViewContracts
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./gk.bend as GK
import ./uq-lib.bend as U
import ./uq-reach.bend as UR
import ./gl-lib.bend as GL
import ./gl-law.bend as GW
import ./dead.bend as Dead
import ./roles-basic.bend as RB

def bsame(b: Bool) -> {S.bool_same(b, b) == True{} : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      {==}

def and_comm(a: Bool, b: Bool) -> {a && b == b && a : Bool}:
  match a b:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} True{}:
      {==}
    case False{} False{}:
      {==}

def bs_of(+a: Bool, -b: Bool, e: {a == b : Bool}) -> {S.bool_same(a, b) == True{} : Bool}:
  %e : {S.bool_same(a, _) == True{} : Bool}
  bsame(a)

def mem_eq(+xs: List<&2, T.Fact>, +id: Nat, x: T.Fact) -> {F.has(GV.grants(xs, id), x) == ViewContracts.grant_on(xs, id, x) : Bool}:
  match x:
    case T.Fact{+r, +o, +u, +v}:
      %Equal.sym(Bool, F.has(GV.grants(xs, id), T.Fact{r, o, u, v}), F.has(xs, T.Fact{r, o, u, v}) && GL.keep_gv(id, T.Fact{r, o, u, v}), GL.has_gv(xs, id, T.Fact{r, o, u, v})) : {_ == ViewContracts.grant_on(xs, id, T.Fact{r, o, u, v}) : Bool}
      and_comm(F.has(xs, T.Fact{r, o, u, v}), Nat.is_eq(o, id) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{})))

def exact(+xs: List<&2, T.Fact>, +id: Nat, +x: T.Fact, iv: {U.uq(True{}, GK.GC(), xs) == True{} : Bool}) -> {ViewContracts.exact_grant_result(T.GrantResults{GV.grants(xs, id)}, xs, id, x) == True{} : Bool}:
  +m = mem_eq(xs, id, x)
  Ox.and_true(ViewContracts.unique_facts(GV.grants(xs, id)) && ViewContracts.real_grants(GV.grants(xs, id), xs, id), S.bool_same(F.has(GV.grants(xs, id), x), ViewContracts.grant_on(xs, id, x)), Ox.and_true(ViewContracts.unique_facts(GV.grants(xs, id)), ViewContracts.real_grants(GV.grants(xs, id), xs, id), GW.uf(xs, id, iv), GW.rg(xs, xs, id, GW.allin_self(xs))), bs_of(F.has(GV.grants(xs, id), x), ViewContracts.grant_on(xs, id, x), m))

def lg(+s: T.State, +u: Nat, +id: Nat, +x: T.Fact, c: {Tree.alive(R.snapshot(s), id) && V.visible(R.snapshot(s), S.request(u), id) && GV.may_list(R.snapshot(s), S.request(u), id) == True{} : Bool}, iv: {U.uq(True{}, GK.GC(), R.snapshot(s)) == True{} : Bool}) -> {ViewContracts.exact_grant_result(K.list_grants(s, S.request(u), id), R.snapshot(s), id, x) == True{} : Bool}:
  %Equal.sym(Bool, Tree.alive(R.snapshot(s), id) && V.visible(R.snapshot(s), S.request(u), id) && GV.may_list(R.snapshot(s), S.request(u), id), True{}, c) : {ViewContracts.exact_grant_result(Bool.pick(T.GrantAnswer, _, T.GrantResults{GV.grants(R.snapshot(s), id)}, T.GrantsNotFound{}), R.snapshot(s), id, x) == True{} : Bool}
  exact(R.snapshot(s), id, x, iv)

def alive_of(al: Bool, -read: Bool, visible: {read == True{} : Bool}, dead: {al == False{} : Bool} -> {read == False{} : Bool}) -> {al == True{} : Bool}:
  match al:
    case True{}:
      {==}
    case False{}:
      L.clash({False{} == True{} : Bool}, read, visible, dead({==}))

def ViewContracts.grant_listing_is_exact(s, valid, u, r, fact, visible, authorized):
  +vis : {V.visible(R.snapshot(s), S.request(u), r) == True{} : Bool} = visible
  lg(s, u, r, fact, Ox.and_true(Tree.alive(R.snapshot(s), r) && V.visible(R.snapshot(s), S.request(u), r), GV.may_list(R.snapshot(s), S.request(u), r), Ox.and_true(Tree.alive(R.snapshot(s), r), V.visible(R.snapshot(s), S.request(u), r), alive_of(Tree.alive(R.snapshot(s), r), V.visible(R.snapshot(s), S.request(u), r), vis, h => RB.can_zero(R.snapshot(s), S.request(u), T.Read{}, r, Dead.role_dead(R.snapshot(s), S.request(u), r, h))), vis), authorized), UR.reach(s, valid))
