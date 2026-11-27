import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/delegation.bend as D
import ../kernel/authority.bend as Auth
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./facts-lib.bend as FL
import ./directory.bend as Dir
import ./grant-recovery.bend as GR

def del_shape(V0: Bool, K2: Bool, AM: Bool, ABR: Bool, -ABD: Bool, h1: {V0 == True{} : Bool} -> {K2 == True{} : Bool} -> {AM == False{} : Bool}, h2: {V0 == True{} : Bool} -> {K2 == False{} : Bool} -> {ABR == False{} : Bool}) -> {O.rej(D.valid_then(V0, Bool.pick(T.Decision, K2, D.require(AM), Bool.pick(T.Decision, ABR, D.require(ABD), T.Reject{T.NotFoundReason{}})))) == True{} : Bool}:
  match V0 K2:
    case False{} _:
      {==}
    case True{} True{}:
      Dec.require_off(AM, h1({==})({==}))
    case True{} False{}:
      Dec.gate_off(ABR, D.require(ABD), T.NotFoundReason{}, h2({==})({==}))

def adm_false(al: Bool, cr: Bool, k2: Bool, ad: Bool, e: {al && (cr || (k2 && ad)) == False{} : Bool}, ea: {al == True{} : Bool}, ek: {k2 == True{} : Bool}) -> {ad == False{} : Bool}:
  match al cr k2 ad:
    case True{} _ True{} True{}:
      L.absurd({True{} == False{} : Bool}, Equal.trans(Bool, True{}, True{} && (cr || True{}), False{}, Equal.sym(Bool, True{} && (cr || True{}), True{}, L.or_true_r(cr)), e))
    case True{} _ True{} False{}:
      {==}
    case True{} _ False{} _:
      L.absurd_ft({ad == False{} : Bool}, ek)
    case False{} _ _ _:
      L.absurd_ft({ad == False{} : Bool}, ea)

def cand_hit2(+q: T.Relation, +o: Nat, +REL: T.Relation, +r: Nat, +CT: List<&2, Nat>, +inr: {Nat.is_ge(F.relation_code(REL), 10n) && Nat.is_le(F.relation_code(REL), 12n) == True{} : Bool}, +e: {Nat.is_eq(F.relation_code(q), F.relation_code(REL)) && Nat.is_eq(o, r) == True{} : Bool}) -> {V.listed(List.filter.put(Nat, o, CT, Nat.is_ge(F.relation_code(q), 10n) && Nat.is_le(F.relation_code(q), 12n)), r) == True{} : Bool}:
  %Equal.sym(Nat, F.relation_code(q), F.relation_code(REL), N.eq_of_is_eq(F.relation_code(q), F.relation_code(REL), L.and_l(Nat.is_eq(F.relation_code(q), F.relation_code(REL)), Nat.is_eq(o, r), e))) : {V.listed(List.filter.put(Nat, o, CT, Nat.is_ge(_, 10n) && Nat.is_le(_, 12n)), r) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_ge(F.relation_code(REL), 10n) && Nat.is_le(F.relation_code(REL), 12n), True{}, inr) : {V.listed(List.filter.put(Nat, o, CT, _), r) == True{} : Bool}
  L.or_true_l(Nat.is_eq(o, r), V.listed(CT, r), L.and_r(Nat.is_eq(F.relation_code(q), F.relation_code(REL)), Nat.is_eq(o, r), e))

# Any space, folder or page id is a content candidate.
def cand_of_rel(scan: List<&2, T.Fact>, +REL: T.Relation, +r: Nat, +inr: {Nat.is_ge(F.relation_code(REL), 10n) && Nat.is_le(F.relation_code(REL), 12n) == True{} : Bool}, e: {F.exists(F.field(scan, REL, r)) == True{} : Bool}) -> {V.listed(V.candidates(scan), r) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({V.listed(Nil{}, r) == True{} : Bool}, e)
    case T.Fact{+q, +o, +s, +v} <> +t:
      Dir.cstep(Nat.is_eq(F.relation_code(q), F.relation_code(REL)) && Nat.is_eq(o, r), s, F.field(t, REL, r), {V.listed(V.candidates(T.Fact{q, o, s, v} <> t), r) == True{} : Bool}, e, hc => cand_hit2(q, o, REL, r, V.candidates(t), inr, hc), hf => Dir.lfn(Nat.is_ge(F.relation_code(q), 10n) && Nat.is_le(F.relation_code(q), 12n), o, V.candidates(t), r, cand_of_rel(t, REL, r, inr, hf)))

def ks34(a: Bool, b: Bool, c: Bool, -G: Type, e1: {Nat.is_gt(Bool.pick(Nat, a, 2n, Bool.pick(Nat, b, 3n, Bool.pick(Nat, c, 4n, 0n))), 0n) == True{} : Bool}, e2: {Nat.is_eq(Bool.pick(Nat, a, 2n, Bool.pick(Nat, b, 3n, Bool.pick(Nat, c, 4n, 0n))), 2n) == False{} : Bool}, fb: {b == True{} : Bool} -> G, fc: {c == True{} : Bool} -> G) -> G:
  match a b c:
    case True{} _ _:
      L.absurd(G, e2)
    case False{} True{} _:
      fb({==})
    case False{} False{} True{}:
      fc({==})
    case False{} False{} False{}:
      L.absurd_ft(G, e1)

def cand_t(+xs: List<&2, T.Fact>, t: Nat, al: {Tree.alive(xs, t) == True{} : Bool}, gp: {Nat.is_gt(t, 0n) == True{} : Bool}, k: {Nat.is_eq(Tree.node_kind(xs, t), 2n) == False{} : Bool}) -> {V.listed(V.candidates(xs), t) == True{} : Bool}:
  match t:
    case 0n:
      L.absurd_ft({V.listed(V.candidates(xs), 0n) == True{} : Bool}, gp)
    case 1n+(+q):
      ks34(F.exists(F.field(xs, T.Space{}, 1n+q)), F.exists(F.field(xs, T.Folder{}, 1n+q)), F.exists(F.field(xs, T.Page{}, 1n+q)), {V.listed(V.candidates(xs), 1n+q) == True{} : Bool}, GR.kind_pos(xs, 1n+q, al), k, hb => cand_of_rel(xs, T.Folder{}, 1n+q, {==}, hb), hc => cand_of_rel(xs, T.Page{}, 1n+q, {==}, hc))

def term_root(+xs: List<&2, T.Fact>, +actor: T.Actor, +root: Nat, +action: T.Action, al: {Tree.alive(xs, root) == True{} : Bool}, cf: {Auth.can(xs, actor, action, root) == False{} : Bool}) -> {Bool.not(Tree.alive(xs, root) && Tree.beneath(xs, root, root)) || Auth.can(xs, actor, action, root) == False{} : Bool}:
  %Equal.sym(Bool, Tree.alive(xs, root), True{}, al) : {Bool.not(_ && Tree.beneath(xs, root, root)) || Auth.can(xs, actor, action, root) == False{} : Bool}
  %Equal.sym(Bool, Tree.beneath(xs, root, root), True{}, L.or_true_l(Nat.is_eq(root, root), Bool.pick(Unit -> Bool, Nat.is_eq(root, 0n), u => False{}, u => Tree.ancestor(List.length(&2, T.Fact, xs), xs, root, Tree.parent(xs, root)))(Unit{}), N.is_eq_refl(root))) : {Bool.not(True{} && _) || Auth.can(xs, actor, action, root) == False{} : Bool}
  %Equal.sym(Bool, Auth.can(xs, actor, action, root), False{}, cf) : {Bool.not(True{} && True{}) || _ == False{} : Bool}
  {==}

def hit_root(+h: Nat, +rest: List<&2, Nat>, +xs: List<&2, T.Fact>, +actor: T.Actor, +root: Nat, +action: T.Action, al: {Tree.alive(xs, root) == True{} : Bool}, cf: {Auth.can(xs, actor, action, root) == False{} : Bool}, he: {Nat.is_eq(h, root) == True{} : Bool}) -> {Auth.all_below(h <> rest, xs, actor, root, action) == False{} : Bool}:
  %Equal.sym(Nat, h, root, N.eq_of_is_eq(h, root, he)) : {Auth.all_below(_ <> rest, xs, actor, root, action) == False{} : Bool}
  L.and_false_l(Bool.not(Tree.alive(xs, root) && Tree.beneath(xs, root, root)) || Auth.can(xs, actor, action, root), Auth.all_below(rest, xs, actor, root, action), term_root(xs, actor, root, action, al, cf))

# A listed live root that the actor cannot act on blocks all_below.
def all_below_false(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +actor: T.Actor, +root: Nat, +action: T.Action, inl: {V.listed(ids, root) == True{} : Bool}, +al: {Tree.alive(xs, root) == True{} : Bool}, +cf: {Auth.can(xs, actor, action, root) == False{} : Bool}) -> {Auth.all_below(ids, xs, actor, root, action) == False{} : Bool}:
  match ids:
    case Nil{}:
      L.absurd_ft({True{} == False{} : Bool}, inl)
    case +h <> +rest:
      FL.or_elim(Nat.is_eq(h, root), V.listed(rest, root), {Auth.all_below(h <> rest, xs, actor, root, action) == False{} : Bool}, inl, he => hit_root(h, rest, xs, actor, root, action, al, cf, he), hl => L.and_false_r(Bool.not(Tree.alive(xs, h) && Tree.beneath(xs, root, h)) || Auth.can(xs, actor, action, h), Auth.all_below(rest, xs, actor, root, action), all_below_false(rest, xs, actor, root, action, hl, al, cf)))
