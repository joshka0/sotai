import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/allocation.bend as A
import ../kernel/replay.bend as R
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anonymous
import ../kernel/views.bend as V
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../laws/support.bend as S
import ../laws/intent-predicates.bend as IP
import ../laws/admin.bend as Admin
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./decisions.bend as Dec
import ./walks.bend as W
import ./agent-admin.bend as AA
import ./ni-reach.bend as NR
import ./ni-lib.bend as NL
import ./ni-lib2.bend as NL2
import ./sc-facts.bend as SC

def ne0(k: Nat, e: {Nat.is_ge(k, 1n) == True{} : Bool}) -> {Nat.is_eq(k, 0n) == False{} : Bool}:
  match k:
    case 0n:
      L.absurd_ft({Nat.is_eq(0n, 0n) == False{} : Bool}, e)
    case 1n+p:
      {==}

def ef_step(+q: T.Relation, +o: Nat, +s2: Nat, +v2: Nat, -t: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +s: Nat, +v: Nat, c: Bool, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id) == c : Bool}, m: {F.has(T.Fact{q, o, s2, v2} <> t, T.Fact{rel, id, s, v}) == True{} : Bool}, ih: {F.has(t, T.Fact{rel, id, s, v}) == True{} : Bool} -> {F.exists(F.field(t, rel, id)) == True{} : Bool}) -> {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s2}, u => F.field(t, rel, id))(Unit{})) == True{} : Bool}:
  match c:
    case True{}:
      {==}
    case False{}:
      FL.or_elim(F.fact_eq(T.Fact{q, o, s2, v2}, T.Fact{rel, id, s, v}), F.has(t, T.Fact{rel, id, s, v}), {F.exists(F.field(t, rel, id)) == True{} : Bool}, m, he => L.clash({F.exists(F.field(t, rel, id)) == True{} : Bool}, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), L.and_l(Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), Nat.is_eq(s2, s), L.and_l(Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id) && Nat.is_eq(s2, s), Nat.is_eq(v2, v), he)), ec), hr => ih(hr))

# A present fact makes its field exist.
def ex_field(L0: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +s: Nat, +v: Nat, m: {F.has(L0, T.Fact{rel, id, s, v}) == True{} : Bool}) -> {F.exists(F.field(L0, rel, id)) == True{} : Bool}:
  match L0:
    case Nil{}:
      L.absurd_ft({F.exists(F.field(Nil{}, rel, id)) == True{} : Bool}, m)
    case T.Fact{+q, +o, +s2, +v2} <> +t:
      ef_step(q, o, s2, v2, t, rel, id, s, v, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), {==}, m, x => ex_field(t, rel, id, s, v, x))

def kind2(+L0: List<&2, T.Fact>, +n: Nat, en: {Nat.is_eq(n, 0n) == False{} : Bool}, es: {F.exists(F.field(L0, T.Space{}, n)) == True{} : Bool}) -> {Tree.node_kind(L0, n) == 2n : Nat}:
  %Equal.sym(Bool, Nat.is_eq(n, 0n), False{}, en) : {Bool.pick(Nat, _, 1n, Bool.pick(Nat, F.exists(F.field(L0, T.Space{}, n)), 2n, Bool.pick(Nat, F.exists(F.field(L0, T.Folder{}, n)), 3n, Bool.pick(Nat, F.exists(F.field(L0, T.Page{}, n)), 4n, 0n)))) == 2n : Nat}
  %Equal.sym(Bool, F.exists(F.field(L0, T.Space{}, n)), True{}, es) : {Bool.pick(Nat, _, 2n, Bool.pick(Nat, F.exists(F.field(L0, T.Folder{}, n)), 3n, Bool.pick(Nat, F.exists(F.field(L0, T.Page{}, n)), 4n, 0n))) == 2n : Nat}
  {==}

def alive2(+L0: List<&2, T.Fact>, +n: Nat, ek: {Tree.node_kind(L0, n) == 2n : Nat}, et: {F.has(L0, T.Fact{T.Tombstone{}, n, 0n, 0n}) == False{} : Bool}, en: {Nat.is_eq(n, 0n) == False{} : Bool}) -> {Tree.alive(L0, n) == True{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(L0, n), 2n, ek) : {Nat.is_gt(_, 0n) && Bool.not(F.flag(L0, T.Tombstone{}, n)) && Bool.pick(Unit -> Bool, Nat.is_eq(n, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(List.length(&2, T.Fact, L0), L0, Tree.parent(L0, n)))(Unit{}) == True{} : Bool}
  %Equal.sym(Bool, F.has(L0, T.Fact{T.Tombstone{}, n, 0n, 0n}), False{}, et) : {True{} && Bool.not(_) && Bool.pick(Unit -> Bool, Nat.is_eq(n, 0n) || True{}, u => True{}, u => Tree.alive_path(List.length(&2, T.Fact, L0), L0, Tree.parent(L0, n)))(Unit{}) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(n, 0n), False{}, en) : {True{} && True{} && Bool.pick(Unit -> Bool, _ || True{}, u => True{}, u => Tree.alive_path(List.length(&2, T.Fact, L0), L0, Tree.parent(L0, n)))(Unit{}) == True{} : Bool}
  {==}

def inh_ge(+L0: List<&2, T.Fact>, +u: Nat, +n: Nat, m: {F.has(L0, T.Fact{T.GrantUser{}, n, u, 4n}) == True{} : Bool}) -> {Nat.is_ge(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, n), 4n) == True{} : Bool}:
  N.ge_max_l(Roles.direct(L0, L0, u, n), Bool.pick(Unit -> Nat, Nat.is_eq(n, 0n) || F.flag(L0, T.Restricted{}, n), x => 0n, x => Roles.inherited(List.length(&2, T.Fact, L0), L0, u, Tree.parent(L0, n)))(Unit{}), 4n, W.direct_ge(L0, L0, u, n, 4n, m))

def pr_ge(+L0: List<&2, T.Fact>, +u: Nat, +n: Nat, ea: {Sub.active(L0, u) == True{} : Bool}, eal: {Tree.alive(L0, n) == True{} : Bool}, ei: {Nat.is_ge(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, n), 4n) == True{} : Bool}) -> {Nat.is_ge(Roles.private_role(L0, u, n), 4n) == True{} : Bool}:
  %Equal.sym(Bool, Sub.active(L0, u), True{}, ea) : {Nat.is_ge(Bool.pick(Nat, _ && Tree.alive(L0, n), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, n), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, L0), L0, n), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, Tree.space_of(1n+List.length(&2, T.Fact, L0), L0, n)), 4n), 4n, 0n)), 0n), 4n) == True{} : Bool}
  %Equal.sym(Bool, Tree.alive(L0, n), True{}, eal) : {Nat.is_ge(Bool.pick(Nat, True{} && _, Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, n), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, L0), L0, n), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, Tree.space_of(1n+List.length(&2, T.Fact, L0), L0, n)), 4n), 4n, 0n)), 0n), 4n) == True{} : Bool}
  N.ge_max_l(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, n), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, L0), L0, n), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, L0), L0, u, Tree.space_of(1n+List.length(&2, T.Fact, L0), L0, n)), 4n), 4n, 0n), 4n, ei)

def can_ge(+L0: List<&2, T.Fact>, +u: Nat, +n: Nat, ea: {Sub.active(L0, u) == True{} : Bool}, ep: {Nat.is_ge(Roles.private_role(L0, u, n), 4n) == True{} : Bool}) -> {V.can(L0, S.request(u), T.Manage{}, n) == True{} : Bool}:
  %Equal.sym(Bool, Sub.active(L0, u), True{}, ea) : {Nat.is_ge(Nat.max(Bool.pick(Nat, _, Nat.max(Roles.private_role(L0, u, n), Anonymous.public_role(L0, 0n, None{}, n)), 0n), Bool.pick(Nat, Sub.admin(L0, u) && Tree.alive(L0, n), 1n, 0n)), 4n) == True{} : Bool}
  N.ge_max_l(Nat.max(Roles.private_role(L0, u, n), Anonymous.public_role(L0, 0n, None{}, n)), Bool.pick(Nat, Sub.admin(L0, u) && Tree.alive(L0, n), 1n, 0n), 4n, N.ge_max_l(Roles.private_role(L0, u, n), Anonymous.public_role(L0, 0n, None{}, n), 4n, ep))

def chk(+xs: List<&2, T.Fact>, +u: Nat, +ea: {Sub.active(xs, u) == True{} : Bool}, a: {NL.NI(xs) == True{} : Bool}) -> {V.can(R.evolve(xs, T.Person{u}, T.CreateSpace{}), S.request(u), T.Manage{}, A.next_id(xs)) == True{} : Bool}:
  +nz = ne0(A.next_id(xs), NL2.nid_ge1(xs))
  %Equal.sym(List<&2, T.Fact>, R.evolve(xs, T.Person{u}, T.CreateSpace{}), SC.Y(xs, u), SC.ys_eq(xs, u, ea)) : {V.can(_, S.request(u), T.Manage{}, A.next_id(xs)) == True{} : Bool}
  can_ge(SC.Y(xs, u), u, A.next_id(xs), SC.y_act(xs, u, ea), pr_ge(SC.Y(xs, u), u, A.next_id(xs), SC.y_act(xs, u, ea), alive2(SC.Y(xs, u), A.next_id(xs), kind2(SC.Y(xs, u), A.next_id(xs), nz, ex_field(SC.Y(xs, u), T.Space{}, A.next_id(xs), 0n, 0n, SC.y_sp(xs, u))), SC.y_tomb(xs, u, a), nz), inh_ge(SC.Y(xs, u), u, A.next_id(xs), SC.y_g(xs, u))))

def cs_of(+xs: List<&2, T.Fact>, +u: Nat, e: {IP.creates_space(xs, u) == True{} : Bool}) -> {D.creates_space(xs, u) == True{} : Bool}:
  %Equal.sym(Bool, D.creator_groups(xs, xs, u), IP.creator_group(xs, xs, u), AA.cg_eq(xs, xs, u)) : {Sub.active(xs, u) && (Sub.admin(xs, u) || F.flag(xs, T.CreatorUser{}, u) || _) == True{} : Bool}
  e

def req_t(-a: Bool, e: {a == True{} : Bool}) -> {D.require(a) == T.Permit{} : T.Decision}:
  %Equal.sym(Bool, a, True{}, e) : {D.require(_) == T.Permit{} : T.Decision}
  {==}

def Admin.everyone_space_creator(s, valid, at, u, enabled, creator):
  +en : {Sub.active(R.snapshot(s), u) == True{} : Bool} = enabled
  Ox.and_true(S.succeeds(K.apply(s, T.Person{u}, T.CreateSpace{}, at)), K.check(T.Event{s, T.Person{u}, T.CreateSpace{}, at}, S.request(u), T.Manage{}, A.next_id(R.snapshot(s))), Ox.succeeds_of(s, T.Person{u}, T.CreateSpace{}, at, Ox.accepted(s, T.Person{u}, T.CreateSpace{}, at, Dec.gate_permit(Sub.active(R.snapshot(s), u), C.person_decision(R.snapshot(s), u, T.CreateSpace{}, at), T.Forbidden{}, en, req_t(D.creates_space(R.snapshot(s), u), cs_of(R.snapshot(s), u, creator))))), chk(R.snapshot(s), u, en, NR.reach(s, valid)))
