import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/views.bend as V
import ../kernel/anonymous.bend as Anon
import ../kernel/subjects.bend as Sub
import ../kernel/authority.bend as Auth
import ../kernel/commands.bend as C
import ../laws/support.bend as S
import ../kernel/delegation.bend as D
import ./decisions.bend as Dec
import ./manage.bend as Manage
import ./invisible.bend as HV
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ts-lib.bend as TS
import ./ph-cnt.bend as PN
import ./ph-main2.bend as PH
import ./ep-lib2.bend as EL2
import ./ap-lib2.bend as AP2
import ./sv-anc.bend as SA
import ./matrix-order.bend as MO
import ./rc-inh.bend as RI
import ./folder-fuel.bend as FF
import ./folder-progress.bend as FP
import ./outcomes.bend as O
import ./roles-basic.bend as RB
import ./lm-dir.bend as LD
import ./lg-law.bend as LG

# Content kind excludes both terminating node kinds.
def nonzero(-xs: List<&2, T.Fact>, r: Nat, k: {Tree.node_kind(xs, r) == 3n : Nat}) -> {Nat.is_eq(r, 0n) == False{} : Bool}:
  match r:
    case 0n:
      L.absurd_ft({True{} == False{} : Bool}, Equal.cong(Nat, Bool, n => Nat.is_eq(n, 3n), 1n, 3n, k))
    case 1n+p: {==}

def nonspace(+xs: List<&2, T.Fact>, +r: Nat, k: {Tree.node_kind(xs, r) == 3n : Nat}) -> {Nat.is_eq(Tree.node_kind(xs, r), 2n) == False{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(xs, r), 3n, k) : {Nat.is_eq(_, 2n) == False{} : Bool}
  {==}

def parent_chain(+xs: List<&2, T.Fact>, +r: Nat, +k: {Tree.node_kind(xs, r) == 3n : Nat}, a: {Tree.alive(xs, r) == True{} : Bool}) -> {Tree.alive_path(PN.cnt(xs), P.proj(TF.TC(), xs), Tree.parent(xs, r)) == True{} : Bool}:
  SA.nt_step(xs, r, PN.cnt(xs), EL2.ap_N(1n+PN.cnt(xs), xs, r, PH.ph(1n+List.length(&2, T.Fact, xs), PN.cnt(xs), xs, r, Nat.ge_refl(PN.cnt(xs)), a)), nonzero(xs, r, k), nonspace(xs, r, k))

def parent_space(+xs: List<&2, T.Fact>, +r: Nat, +k: {Tree.node_kind(xs, r) == 3n : Nat}, a: {Tree.alive(xs, r) == True{} : Bool}) -> {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r) == Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, Tree.parent(xs, r)) : Nat}:
  %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, r), 2n), False{}, nonspace(xs, r, k)) : {Bool.pick(Unit -> Nat, _ || Nat.is_eq(r, 0n), z => r, z => Tree.space_of(List.length(&2, T.Fact, xs), xs, Tree.parent(xs, r)))(Unit{}) == Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, Tree.parent(xs, r)) : Nat}
  %Equal.sym(Bool, Nat.is_eq(r, 0n), False{}, nonzero(xs, r, k)) : {Bool.pick(Unit -> Nat, False{} || _, z => r, z => Tree.space_of(List.length(&2, T.Fact, xs), xs, Tree.parent(xs, r)))(Unit{}) == Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, Tree.parent(xs, r)) : Nat}
  +ch = parent_chain(xs, r, k, a)
  MO.space_stable(List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, xs), xs, Tree.parent(xs, r), AP2.ap_mono(PN.cnt(xs), List.length(&2, T.Fact, xs), P.proj(TF.TC(), xs), Tree.parent(xs, r), PN.cnt_len(xs), ch), AP2.ap_mono(PN.cnt(xs), 1n+List.length(&2, T.Fact, xs), P.proj(TF.TC(), xs), Tree.parent(xs, r), N.ge_trans(1n+List.length(&2, T.Fact, xs), List.length(&2, T.Fact, xs), PN.cnt(xs), RI.ge_s1(List.length(&2, T.Fact, xs)), PN.cnt_len(xs)), ch))

def max_zero(p: Nat) -> {Nat.max(p, 0n) == p : Nat}:
  match p:
    case 0n: {==}
    case 1n+q: {==}

# A viewer-only contribution cannot supply Create.
def small(p: Nat, b: Bool, e: {Nat.is_ge(Nat.max(p, Bool.pick(Nat, b, 1n, 0n)), 3n) == True{} : Bool}) -> {Nat.is_ge(p, 3n) == True{} : Bool}:
  match p b:
    case 0n True{}: L.absurd_ft({False{} == True{} : Bool}, e)
    case 0n False{}: L.absurd_ft({False{} == True{} : Bool}, e)
    case 1n+p0 True{}:
      %max_zero(p0) : {Nat.is_ge(1n+_, 3n) == True{} : Bool}
      e
    case 1n+p0 False{}:
      %max_zero(1n+p0) : {Nat.is_ge(_, 3n) == True{} : Bool}
      e

def private_case(a: Bool, +p: Nat, +pu: Bool, +ad: Bool, e: {Nat.is_ge(Nat.max(Bool.pick(Nat, a, Nat.max(p, Bool.pick(Nat, pu, 1n, 0n)), 0n), Bool.pick(Nat, ad, 1n, 0n)), 3n) == True{} : Bool}) -> {Nat.is_ge(p, 3n) == True{} : Bool}:
  match a:
    case True{}: small(p, pu, small(Nat.max(p, Bool.pick(Nat, pu, 1n, 0n)), ad, e))
    case False{}:
      L.absurd_ft({Nat.is_ge(p, 3n) == True{} : Bool}, small(0n, ad, e))

def private_of_create(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, e: {Auth.can(xs, T.Person{u}, T.Create{}, r) == True{} : Bool}) -> {Nat.is_ge(Roles.private_role(xs, u, r), 3n) == True{} : Bool}:
  private_case(Sub.active(xs, u), Roles.private_role(xs, u, r), Tree.alive(xs, r) && (Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || Anon.link_access(xs, 0n, None{}, r)), Sub.admin(xs, u) && Tree.alive(xs, r), e)

def picked(c: Bool, -p: Nat, e: {Nat.is_ge(Bool.pick(Nat, c, p, 0n), 3n) == True{} : Bool}) -> {Nat.is_ge(p, 3n) == True{} : Bool}:
  match c:
    case True{}: e
    case False{}: L.absurd_ft({Nat.is_ge(p, 3n) == True{} : Bool}, e)

def inherited_parent(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +k: {Tree.node_kind(xs, r) == 3n : Nat}, a: {Tree.alive(xs, r) == True{} : Bool}, op: {F.flag(xs, T.Restricted{}, r) == False{} : Bool}, ex: {F.exists(F.field(xs, T.FolderCreator{}, r)) == True{} : Bool}) -> {Nat.is_ge(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r))) == True{} : Bool}:
  +spare = FF.spare_creator(xs, r, ex)
  +eq = FF.stable(PN.cnt(xs), List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r), ts, parent_chain(xs, r, k, a), spare, N.ge_trans(1n+List.length(&2, T.Fact, xs), List.length(&2, T.Fact, xs), 1n+PN.cnt(xs), RI.ge_s1(List.length(&2, T.Fact, xs)), spare))
  %Equal.sym(Bool, Nat.is_eq(r, 0n) || F.flag(xs, T.Restricted{}, r), False{}, O.or_false(Nat.is_eq(r, 0n), F.flag(xs, T.Restricted{}, r), nonzero(xs, r, k), op)) : {Nat.is_ge(Nat.max(Roles.direct(xs, xs, u, r), Bool.pick(Unit -> Nat, _, z => 0n, z => Roles.inherited(List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r)))(Unit{})), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r))) == True{} : Bool}
  N.ge_max_r(Roles.direct(xs, xs, u, r), Roles.inherited(List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r)), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r)), Equal.trans(Bool, Nat.is_ge(Roles.inherited(List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r)), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r))), Nat.is_ge(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r)), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r))), True{}, Equal.cong(Nat, Bool, n => Nat.is_ge(n, Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r))), Roles.inherited(List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r)), Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r)), eq), Nat.ge_refl(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.parent(xs, r)))))

def child_private(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +k: {Tree.node_kind(xs, r) == 3n : Nat}, +a: {Tree.alive(xs, r) == True{} : Bool}, op: {F.flag(xs, T.Restricted{}, r) == False{} : Bool}, ex: {F.exists(F.field(xs, T.FolderCreator{}, r)) == True{} : Bool}, +act: {Sub.active(xs, u) == True{} : Bool}, e: {Nat.is_ge(Roles.private_role(xs, u, Tree.parent(xs, r)), 3n) == True{} : Bool}) -> {Nat.is_ge(Roles.private_role(xs, u, r), 3n) == True{} : Bool}:
  +f : Nat = 1n+List.length(&2, T.Fact, xs)
  +p = Tree.parent(xs, r)
  +sp = Tree.space_of(f, xs, p)
  +bonus = Bool.pick(Nat, Nat.is_gt(sp, 0n) && Nat.is_eq(Roles.inherited(f, xs, u, sp), 4n), 4n, 0n)
  %Equal.sym(Bool, Sub.active(xs, u) && Tree.alive(xs, r), True{}, O.and_true(Sub.active(xs, u), Tree.alive(xs, r), act, a)) : {Nat.is_ge(Bool.pick(Nat, _, Nat.max(Roles.inherited(f, xs, u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(f, xs, r), 0n) && Nat.is_eq(Roles.inherited(f, xs, u, Tree.space_of(f, xs, r)), 4n), 4n, 0n)), 0n), 3n) == True{} : Bool}
  %Equal.sym(Nat, Tree.space_of(f, xs, r), sp, parent_space(xs, r, k, a)) : {Nat.is_ge(Nat.max(Roles.inherited(f, xs, u, r), Bool.pick(Nat, Nat.is_gt(_, 0n) && Nat.is_eq(Roles.inherited(f, xs, u, _), 4n), 4n, 0n)), 3n) == True{} : Bool}
  N.ge_trans(Nat.max(Roles.inherited(f, xs, u, r), bonus), Nat.max(Roles.inherited(f, xs, u, p), bonus), 3n, LD.max_mono(Roles.inherited(f, xs, u, p), Roles.inherited(f, xs, u, r), bonus, bonus, inherited_parent(xs, u, r, ts, k, a, op, ex), Nat.ge_refl(bonus)), picked(Sub.active(xs, u) && Tree.alive(xs, p), Nat.max(Roles.inherited(f, xs, u, p), bonus), e))

def creator_exists(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, h: {C.creator_restricts(xs, u, r) == True{} : Bool}) -> {F.exists(F.field(xs, T.FolderCreator{}, r)) == True{} : Bool}:
  L.and_r(Nat.is_eq(Tree.node_kind(xs, r), 3n), F.exists(F.field(xs, T.FolderCreator{}, r)), L.and_l(Nat.is_eq(Tree.node_kind(xs, r), 3n) && F.exists(F.field(xs, T.FolderCreator{}, r)), Nat.is_eq(F.number(F.field(xs, T.FolderCreator{}, r)), u), L.and_l(Nat.is_eq(Tree.node_kind(xs, r), 3n) && F.exists(F.field(xs, T.FolderCreator{}, r)) && Nat.is_eq(F.number(F.field(xs, T.FolderCreator{}, r)), u), Bool.not(F.flag(xs, T.Restricted{}, r)), L.and_l(Nat.is_eq(Tree.node_kind(xs, r), 3n) && F.exists(F.field(xs, T.FolderCreator{}, r)) && Nat.is_eq(F.number(F.field(xs, T.FolderCreator{}, r)), u) && Bool.not(F.flag(xs, T.Restricted{}, r)), Bool.not(Tree.live_child(xs, xs, r)), L.and_l(Nat.is_eq(Tree.node_kind(xs, r), 3n) && F.exists(F.field(xs, T.FolderCreator{}, r)) && Nat.is_eq(F.number(F.field(xs, T.FolderCreator{}, r)), u) && Bool.not(F.flag(xs, T.Restricted{}, r)) && Bool.not(Tree.live_child(xs, xs, r)), Auth.can(xs, T.Person{u}, T.Create{}, Tree.parent(xs, r)), h)))))

def creator_open(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, h: {C.creator_restricts(xs, u, r) == True{} : Bool}) -> {Bool.not(F.flag(xs, T.Restricted{}, r)) == True{} : Bool}:
  L.and_r(Nat.is_eq(Tree.node_kind(xs, r), 3n) && F.exists(F.field(xs, T.FolderCreator{}, r)) && Nat.is_eq(F.number(F.field(xs, T.FolderCreator{}, r)), u), Bool.not(F.flag(xs, T.Restricted{}, r)), L.and_l(Nat.is_eq(Tree.node_kind(xs, r), 3n) && F.exists(F.field(xs, T.FolderCreator{}, r)) && Nat.is_eq(F.number(F.field(xs, T.FolderCreator{}, r)), u) && Bool.not(F.flag(xs, T.Restricted{}, r)), Bool.not(Tree.live_child(xs, xs, r)), L.and_l(Nat.is_eq(Tree.node_kind(xs, r), 3n) && F.exists(F.field(xs, T.FolderCreator{}, r)) && Nat.is_eq(F.number(F.field(xs, T.FolderCreator{}, r)), u) && Bool.not(F.flag(xs, T.Restricted{}, r)) && Bool.not(Tree.live_child(xs, xs, r)), Auth.can(xs, T.Person{u}, T.Create{}, Tree.parent(xs, r)), h)))

def creator_visible(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, ts: {TS.ts(xs, xs) == True{} : Bool}, +alive: {Tree.alive(xs, r) == True{} : Bool}, +eligible: {C.creator_restricts(xs, u, r) == True{} : Bool}) -> {Auth.visible(xs, T.Person{u}, r) == True{} : Bool}:
  +act = FP.active_of_create(xs, u, Tree.parent(xs, r), FP.create(xs, u, r, eligible))
  N.ge_trans(V.role(xs, S.request(u), r), 3n, 1n, LG.can3(xs, u, r, act, child_private(xs, u, r, ts, N.eq_of_is_eq(Tree.node_kind(xs, r), 3n, FP.kind(xs, u, r, eligible)), alive, L.not_true(F.flag(xs, T.Restricted{}, r), creator_open(xs, u, r, eligible)), creator_exists(xs, u, r, eligible), act, private_of_create(xs, u, Tree.parent(xs, r), FP.create(xs, u, r, eligible)))), {==})

def creator_off(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +alive: {Tree.alive(xs, r) == True{} : Bool}, +inv: {Auth.visible(xs, T.Person{u}, r) == False{} : Bool}, c: Bool, ec: {C.creator_restricts(xs, u, r) == c : Bool}) -> {c == False{} : Bool}:
  match c:
    case True{}: L.clash({True{} == False{} : Bool}, Auth.visible(xs, T.Person{u}, r), creator_visible(xs, u, r, ts, alive, ec), inv)
    case False{}: {==}

# Validity supplies liveness before the creator clause is relevant.
def reject_case(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +ts: {TS.ts(xs, xs) == True{} : Bool}, +inv: {Auth.visible(xs, T.Person{u}, r) == False{} : Bool}, k: Bool, ek: {Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n) == k : Bool}) -> {O.rej(D.valid_then(k, D.require(D.manages(xs, u, r) || C.creator_restricts(xs, u, r)))) == True{} : Bool}:
  match k:
    case False{}: {==}
    case True{}:
      Dec.vt_req(True{}, D.manages(xs, u, r) || C.creator_restricts(xs, u, r), O.or_false(D.manages(xs, u, r), C.creator_restricts(xs, u, r), Manage.not_manages(xs, u, r, HV.invis_can(xs, T.Person{u}, T.Manage{}, r, inv)), creator_off(xs, u, r, ts, L.and_l(Tree.alive(xs, r), Nat.is_ge(Tree.node_kind(xs, r), 3n), ek), inv, C.creator_restricts(xs, u, r), {==})))
