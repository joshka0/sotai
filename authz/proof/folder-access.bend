import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anon
import ../kernel/agents.bend as Agents
import ../kernel/views.bend as V
import ../laws/intent-folder-creator.bend as Creator
import ../laws/folder-creator.bend as Laws
import ../laws/admin.bend as Admin
import ../laws/support.bend as S
import ./admin-law.bend as AL
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./proj.bend as P
import ./ts-lib.bend as TS
import ./ts-frame.bend as TF
import ./ts-reach.bend as TSR
import ./ts-lib.bend as TSL
import ./ap-lib.bend as AP
import ./ap-lib2.bend as AP2
import ./ep-lib2.bend as EL2
import ./ph-cnt.bend as PN
import ./ph-main2.bend as PH
import ./matrix-order.bend as MO
import ./sv-anc.bend as SA
import ./rc-inh.bend as RI
import ./lm-gw.bend as LG
import ./lm-sp.bend as LS
import ./folder-erasure.bend as E
import ./folder-fuel.bend as FF
import ./folder-paths.bend as FP

# A single canonical chain bound suffices for every access walk.
def chain(+xs: List<&2, T.Fact>, +id: Nat, a: {Tree.alive(xs, id) == True{} : Bool}) -> {Tree.alive_path(1n+PN.cnt(xs), P.proj(TF.TC(), xs), id) == True{} : Bool}:
  EL2.ap_N(1n+PN.cnt(xs), xs, id, PH.ph(1n+List.length(&2, T.Fact, xs), PN.cnt(xs), xs, id, Nat.ge_refl(PN.cnt(xs)), a))

def old_bound(+xs: List<&2, T.Fact>, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}) -> {Nat.is_ge(List.length(&2, T.Fact, xs), 1n+PN.cnt(xs)) == True{} : Bool}:
  N.ge_trans(List.length(&2, T.Fact, xs), List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs), E.length(xs), bd)

def inherited(+xs: List<&2, T.Fact>, +u: Nat, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, +bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, ch: {Tree.alive_path(1n+PN.cnt(xs), P.proj(TF.TC(), xs), id) == True{} : Bool}) -> {Roles.inherited(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), u, id) == Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, id) : Nat}:
  Equal.trans(Nat, Roles.inherited(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), u, id), Roles.inherited(1n+List.length(&2, T.Fact, Creator.erase(xs)), xs, u, id), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, id), E.inherited(1n+List.length(&2, T.Fact, Creator.erase(xs)), xs, u, id), FF.stable(1n+PN.cnt(xs), 1n+List.length(&2, T.Fact, Creator.erase(xs)), 1n+List.length(&2, T.Fact, xs), xs, u, id, ts, ch, bd, old_bound(xs, bd)))

def spaces(+xs: List<&2, T.Fact>, +id: Nat, +a: {Tree.alive(xs, id) == True{} : Bool}) -> {Tree.space_of(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), id) == Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, id) : Nat}:
  +fe : Nat = 1n+List.length(&2, T.Fact, Creator.erase(xs))
  +fo : Nat = 1n+List.length(&2, T.Fact, xs)
  Equal.trans(Nat, Tree.space_of(fe, Creator.erase(xs), id), Tree.space_of(fe, xs, id), Tree.space_of(fo, xs, id), LS.so_eqF(fe, Creator.erase(xs), xs, id, E.projection(AP.TRC(), xs, {==})), MO.space_stable(fe, fo, xs, id, EL2.ap_N(fe, xs, id, PH.ph(fo, List.length(&2, T.Fact, Creator.erase(xs)), xs, id, E.bound(xs), a)), EL2.ap_N(fo, xs, id, a)))

def space_choose(c: Bool, +p: Nat, +xs: List<&2, T.Fact>, +id: Nat, a: {Tree.alive_path(1n+p, P.proj(TF.TC(), xs), id) == True{} : Bool}, rec: {c == False{} : Bool} -> {Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.space_of(p, xs, Tree.parent(xs, id))) == True{} : Bool}) -> {Tree.alive_path(1n+p, P.proj(TF.TC(), xs), Bool.pick(Unit -> Nat, c, z => id, z => Tree.space_of(p, xs, Tree.parent(xs, id)))(Unit{})) == True{} : Bool}:
  match c:
    case True{}: a
    case False{}: AP2.ap_mono(p, 1n+p, P.proj(TF.TC(), xs), Tree.space_of(p, xs, Tree.parent(xs, id)), RI.ge_s1(p), rec({==}))

def space_path(p: Nat, +xs: List<&2, T.Fact>, +id: Nat, a: {Tree.alive_path(p, P.proj(TF.TC(), xs), id) == True{} : Bool}) -> {Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.space_of(p, xs, id)) == True{} : Bool}:
  match p:
    case 0n: L.absurd_ft({False{} == True{} : Bool}, a)
    case 1n+(+q):
      +aa = a
      space_choose(Nat.is_eq(Tree.node_kind(xs, id), 2n) || Nat.is_eq(id, 0n), q, xs, id, aa, +cf => space_path(q, xs, Tree.parent(xs, id), SA.nt_step(xs, id, q, aa, L.or_false_r(Nat.is_eq(Tree.node_kind(xs, id), 2n), Nat.is_eq(id, 0n), cf), L.or_false_l(Nat.is_eq(Tree.node_kind(xs, id), 2n), Nat.is_eq(id, 0n), cf))))

def space_chain(+xs: List<&2, T.Fact>, +id: Nat, +a: {Tree.alive(xs, id) == True{} : Bool}) -> {Tree.alive_path(1n+PN.cnt(xs), P.proj(TF.TC(), xs), Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, id)) == True{} : Bool}:
  +ch = chain(xs, id, a)
  %MO.space_stable(1n+PN.cnt(xs), 1n+List.length(&2, T.Fact, xs), xs, id, ch, EL2.ap_N(1n+List.length(&2, T.Fact, xs), xs, id, a)) : {Tree.alive_path(1n+PN.cnt(xs), P.proj(TF.TC(), xs), _) == True{} : Bool}
  space_path(1n+PN.cnt(xs), xs, id, ch)

def paths(+xs: List<&2, T.Fact>, +pub: Bool, +cut: Bool, +target: Nat, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, +bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, a: {Tree.alive(xs, id) == True{} : Bool}) -> {FP.walk(1n+List.length(&2, T.Fact, Creator.erase(xs)), pub, cut, Creator.erase(xs), target, id) == FP.walk(1n+List.length(&2, T.Fact, xs), pub, cut, xs, target, id) : Bool}:
  +fe : Nat = 1n+List.length(&2, T.Fact, Creator.erase(xs))
  +fo : Nat = 1n+List.length(&2, T.Fact, xs)
  Equal.trans(Bool, FP.walk(fe, pub, cut, Creator.erase(xs), target, id), FP.walk(fe, pub, cut, xs, target, id), FP.walk(fo, pub, cut, xs, target, id), FP.frame(fe, pub, cut, xs, target, id), FP.stable(1n+PN.cnt(xs), fe, fo, pub, cut, xs, target, id, ts, chain(xs, id, a), bd, old_bound(xs, bd)))

def public_path(+xs: List<&2, T.Fact>, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, a: {Tree.alive(xs, id) == True{} : Bool}) -> {Anon.public_path(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), id) == Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, id) : Bool}:
  %FP.public(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), id) : {_ == Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, id) : Bool}
  %FP.public(1n+List.length(&2, T.Fact, xs), xs, id) : {FP.walk(1n+List.length(&2, T.Fact, Creator.erase(xs)), True{}, True{}, Creator.erase(xs), 0n, id) == _ : Bool}
  paths(xs, True{}, True{}, 0n, id, ts, bd, a)

def link_path(+xs: List<&2, T.Fact>, +target: Nat, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, a: {Tree.alive(xs, id) == True{} : Bool}) -> {Anon.link_path(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), target, id) == Anon.link_path(1n+List.length(&2, T.Fact, xs), xs, target, id) : Bool}:
  %FP.link(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), target, id) : {_ == Anon.link_path(1n+List.length(&2, T.Fact, xs), xs, target, id) : Bool}
  %FP.link(1n+List.length(&2, T.Fact, xs), xs, target, id) : {FP.walk(1n+List.length(&2, T.Fact, Creator.erase(xs)), False{}, True{}, Creator.erase(xs), target, id) == _ : Bool}
  paths(xs, False{}, True{}, target, id, ts, bd, a)

def beneath(+xs: List<&2, T.Fact>, +target: Nat, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, a: {Tree.alive(xs, id) == True{} : Bool}) -> {Tree.beneath(Creator.erase(xs), target, id) == Tree.beneath(xs, target, id) : Bool}:
  %FP.ancestor(1n+List.length(&2, T.Fact, Creator.erase(xs)), Creator.erase(xs), target, id) : {_ == Tree.beneath(xs, target, id) : Bool}
  %FP.ancestor(1n+List.length(&2, T.Fact, xs), xs, target, id) : {FP.walk(1n+List.length(&2, T.Fact, Creator.erase(xs)), False{}, False{}, Creator.erase(xs), target, id) == _ : Bool}
  paths(xs, False{}, False{}, target, id, ts, bd, a)

# Private roles are compared only after their active/live guard passes.
def core(+xs: List<&2, T.Fact>, +u: Nat, +id: Nat) -> Nat:
  +f : Nat = 1n+List.length(&2, T.Fact, xs)
  +sp = Tree.space_of(f, xs, id)
  Nat.max(Roles.inherited(f, xs, u, id), Bool.pick(Nat, Nat.is_gt(sp, 0n) && Nat.is_eq(Roles.inherited(f, xs, u, sp), 4n), 4n, 0n))

def core_equal(+xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, +a: {Tree.alive(xs, id) == True{} : Bool}) -> {core(Creator.erase(xs), u, id) == core(xs, u, id) : Nat}:
  +fe : Nat = 1n+List.length(&2, T.Fact, Creator.erase(xs))
  +fo : Nat = 1n+List.length(&2, T.Fact, xs)
  +sp = Tree.space_of(fo, xs, id)
  %Equal.sym(Nat, Roles.inherited(fe, Creator.erase(xs), u, id), Roles.inherited(fo, xs, u, id), inherited(xs, u, id, ts, bd, chain(xs, id, a))) : {Nat.max(_, Bool.pick(Nat, Nat.is_gt(Tree.space_of(fe, Creator.erase(xs), id), 0n) && Nat.is_eq(Roles.inherited(fe, Creator.erase(xs), u, Tree.space_of(fe, Creator.erase(xs), id)), 4n), 4n, 0n)) == core(xs, u, id) : Nat}
  %Equal.sym(Nat, Tree.space_of(fe, Creator.erase(xs), id), sp, spaces(xs, id, a)) : {Nat.max(Roles.inherited(fo, xs, u, id), Bool.pick(Nat, Nat.is_gt(_, 0n) && Nat.is_eq(Roles.inherited(fe, Creator.erase(xs), u, _), 4n), 4n, 0n)) == core(xs, u, id) : Nat}
  %Equal.sym(Nat, Roles.inherited(fe, Creator.erase(xs), u, sp), Roles.inherited(fo, xs, u, sp), inherited(xs, u, sp, ts, bd, space_chain(xs, id, a))) : {Nat.max(Roles.inherited(fo, xs, u, id), Bool.pick(Nat, Nat.is_gt(sp, 0n) && Nat.is_eq(_, 4n), 4n, 0n)) == core(xs, u, id) : Nat}
  {==}

def private_gate(+xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}, k: Bool, ek: {Sub.active(xs, u) && Tree.alive(xs, id) == k : Bool}) -> {Bool.pick(Nat, k, core(Creator.erase(xs), u, id), 0n) == Bool.pick(Nat, k, core(xs, u, id), 0n) : Nat}:
  match k:
    case False{}: {==}
    case True{}: core_equal(xs, u, id, ts, bd, L.and_r(Sub.active(xs, u), Tree.alive(xs, id), ek))

def private(+xs: List<&2, T.Fact>, +u: Nat, +id: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, bd: {Nat.is_ge(List.length(&2, T.Fact, Creator.erase(xs)), 1n+PN.cnt(xs)) == True{} : Bool}) -> {Roles.private_role(Creator.erase(xs), u, id) == Roles.private_role(xs, u, id) : Nat}:
  %Equal.sym(Bool, Sub.active(Creator.erase(xs), u), Sub.active(xs, u), LG.act_eq(Creator.erase(xs), xs, u, E.projection(LG.GW(), xs, {==}))) : {Bool.pick(Nat, _ && Tree.alive(Creator.erase(xs), id), core(Creator.erase(xs), u, id), 0n) == Roles.private_role(xs, u, id) : Nat}
  %Equal.sym(Bool, Tree.alive(Creator.erase(xs), id), Tree.alive(xs, id), E.alive(xs, id)) : {Bool.pick(Nat, Sub.active(xs, u) && _, core(Creator.erase(xs), u, id), 0n) == Roles.private_role(xs, u, id) : Nat}
  private_gate(xs, u, id, ts, bd, Sub.active(xs, u) && Tree.alive(xs, id), {==})
