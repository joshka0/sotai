import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/commands.bend as C
import ../kernel/authority.bend as Auth
import ../kernel/delegation.bend as D
import ../laws/folder-creator.bend as Laws
import ../laws/intent-folder-creator.bend as Creator
import ../laws/support.bend as S
import ./folder-clause.bend as FC
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./roles-basic.bend as RB

def first6(+a: Bool, +b: Bool, +c: Bool, +d: Bool, +e: Bool, +f: Bool, h: {a && b && c && d && e && f == True{} : Bool}) -> {a == True{} : Bool}:
  L.and_l(a, b, L.and_l(a && b, c, L.and_l(a && b && c, d, L.and_l(a && b && c && d, e, L.and_l(a && b && c && d && e, f, h)))))

def active_case(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, a: Bool, ea: {Sub.active(xs, u) == a : Bool}, can: {V.can(xs, S.request(u), T.Create{}, r) == True{} : Bool}) -> {a == True{} : Bool}:
  match a:
    case True{}: {==}
    case False{}:
      L.clash({False{} == True{} : Bool}, V.can(xs, S.request(u), T.Create{}, r), can, RB.can_zero(xs, S.request(u), T.Create{}, r, RB.user_role_off(xs, u, 0n, None{}, r, ea)))

def active_of_create(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, can: {V.can(xs, S.request(u), T.Create{}, r) == True{} : Bool}) -> {Sub.active(xs, u) == True{} : Bool}:
  active_case(xs, u, r, Sub.active(xs, u), {==}, can)

def kind(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, h: {C.creator_restricts(xs, u, r) == True{} : Bool}) -> {Nat.is_eq(Tree.node_kind(xs, r), 3n) == True{} : Bool}:
  first6(Nat.is_eq(Tree.node_kind(xs, r), 3n), F.exists(F.field(xs, T.FolderCreator{}, r)), Nat.is_eq(F.number(F.field(xs, T.FolderCreator{}, r)), u), Bool.not(F.flag(xs, T.Restricted{}, r)), Bool.not(Tree.live_child(xs, xs, r)), Auth.can(xs, T.Person{u}, T.Create{}, Tree.parent(xs, r)), h)

def create(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, h: {C.creator_restricts(xs, u, r) == True{} : Bool}) -> {Auth.can(xs, T.Person{u}, T.Create{}, Tree.parent(xs, r)) == True{} : Bool}:
  L.and_r(Nat.is_eq(Tree.node_kind(xs, r), 3n) && F.exists(F.field(xs, T.FolderCreator{}, r)) && Nat.is_eq(F.number(F.field(xs, T.FolderCreator{}, r)), u) && Bool.not(F.flag(xs, T.Restricted{}, r)) && Bool.not(Tree.live_child(xs, xs, r)), Auth.can(xs, T.Person{u}, T.Create{}, Tree.parent(xs, r)), h)

def ge_kind(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, h: {C.creator_restricts(xs, u, r) == True{} : Bool}) -> {Nat.is_ge(Tree.node_kind(xs, r), 3n) == True{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(xs, r), 3n, N.eq_of_is_eq(Tree.node_kind(xs, r), 3n, kind(xs, u, r, h))) : {Nat.is_ge(_, 3n) == True{} : Bool}
  {==}

def Laws.creator_restricts_empty_folder(s, valid, at, u, r, alive, eligible):
  +ce = Equal.trans(Bool, C.creator_restricts(R.snapshot(s), u, r), Creator.may_restrict(s, u, r), True{}, FC.clause(s, valid, u, r), eligible)
  +act = active_of_create(R.snapshot(s), u, Tree.parent(R.snapshot(s), r), create(R.snapshot(s), u, r, ce))
  O.succeeds_of(s, T.Person{u}, T.Restrict{r}, at, O.accepted(s, T.Person{u}, T.Restrict{r}, at, Dec.gate_permit(Sub.active(R.snapshot(s), u), C.person_decision(R.snapshot(s), u, T.Restrict{r}, at), T.Forbidden{}, act, Dec.vt_req_permit(Tree.alive(R.snapshot(s), r) && Nat.is_ge(Tree.node_kind(R.snapshot(s), r), 3n), D.manages(R.snapshot(s), u, r) || C.creator_restricts(R.snapshot(s), u, r), O.and_true(Tree.alive(R.snapshot(s), r), Nat.is_ge(Tree.node_kind(R.snapshot(s), r), 3n), alive, ge_kind(R.snapshot(s), u, r, ce)), L.or_true_r2(D.manages(R.snapshot(s), u, r), C.creator_restricts(R.snapshot(s), u, r), ce)))))
