import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anon
import ../kernel/views.bend as V
import ../kernel/exposure.bend as Ex
import ../kernel/delegation.bend as D
import ../kernel/authority.bend as Auth
import ../kernel/commands.bend as C
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./facts-lib.bend as FL
import ./ts-lib.bend as TS
import ./ul-dec.bend as UD
import ./dead.bend as Dead
import ./roles-basic.bend as RB

def pk_c(c: Bool, -M: Nat, e: {Nat.is_ge(Bool.pick(Nat, c, M, 0n), 1n) == True{} : Bool}) -> {c == True{} : Bool}:
  match c:
    case True{}:
      {==}
    case False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def pa1(a: Bool, -M: Nat, e: {Nat.is_ge(Bool.pick(Nat, a, M, 0n), 1n) == True{} : Bool}) -> {Nat.is_ge(M, 1n) == True{} : Bool}:
  match a:
    case True{}:
      e
    case False{}:
      L.absurd_ft({Nat.is_ge(M, 1n) == True{} : Bool}, e)

def mx1(pr: Nat, +pub: Nat, e: {Nat.is_ge(Nat.max(pr, pub), 1n) == True{} : Bool}) -> {Nat.is_ge(pr, 1n) || Nat.is_ge(pub, 1n) == True{} : Bool}:
  match pr:
    case 0n:
      L.or_true_r2(False{}, Nat.is_ge(pub, 1n), e)
    case 1n+(+p):
      L.or_true_l(Nat.is_ge(1n+p, 1n), Nat.is_ge(pub, 1n), N.ge_zero(p))

def alive_read(al: Bool, -read: Bool, e: {read == True{} : Bool}, dead: {al == False{} : Bool} -> {read == False{} : Bool}) -> {al == True{} : Bool}:
  match al:
    case True{}: {==}
    case False{}: L.clash({False{} == True{} : Bool}, read, e, dead({==}))

# Read access implies the node is alive.
def al_of(+who: T.Subject, +L0: List<&2, T.Fact>, +at: Nat, +link: Maybe<&2, Nat>, +r: Nat, -hoa: {S.human_or_anonymous(who) == True{} : Bool}, e: {V.can(L0, T.Request{who, at, link}, T.Read{}, r) == True{} : Bool}) -> {Tree.alive(L0, r) == True{} : Bool}:
  alive_read(Tree.alive(L0, r), V.can(L0, T.Request{who, at, link}, T.Read{}, r), e, h => RB.can_zero(L0, T.Request{who, at, link}, T.Read{}, r, Dead.role_dead(L0, T.Request{who, at, link}, r, h)))

def pa_a(a: Bool, -M: Nat, e: {Nat.is_ge(Bool.pick(Nat, a, M, 0n), 1n) == True{} : Bool}) -> {a == True{} : Bool}:
  match a:
    case True{}:
      {==}
    case False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def active_read(A: Bool, +flag: Bool, +alive: Bool, +role: Nat, e: {Nat.is_ge(Nat.max(Bool.pick(Nat, A, role, 0n), Bool.pick(Nat, (A && flag) && alive, 1n, 0n)), 1n) == True{} : Bool}) -> {A == True{} : Bool}:
  match A:
    case True{}: {==}
    case False{}: L.absurd_ft({False{} == True{} : Bool}, e)

# A user with read access is known.
def ku_of(+L0: List<&2, T.Fact>, +u: Nat, +at: Nat, +link: Maybe<&2, Nat>, +r: Nat, e: {V.can(L0, T.Request{T.User{u}, at, link}, T.Read{}, r) == True{} : Bool}) -> {F.flag(L0, T.KnownUser{}, u) == True{} : Bool}:
  L.and_l(F.flag(L0, T.KnownUser{}, u), F.flag(L0, T.Active{}, u), L.and_l(F.flag(L0, T.KnownUser{}, u) && F.flag(L0, T.Active{}, u), Bool.not(F.flag(L0, T.SyncDisabled{}, u) || F.flag(L0, T.LocalDisabled{}, u)), active_read(Sub.active(L0, u), F.flag(L0, T.Admin{}, u), Tree.alive(L0, r), Nat.max(Roles.private_role(L0, u, r), Anon.public_role(L0, at, link, r)), e)))

def nz_b(b: Bool, -K: Nat, e: {Nat.is_ge(Bool.pick(Nat, b, 1n, K), 3n) == True{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case False{}:
      {==}

def rnz(+xs: List<&2, T.Fact>, +root: Nat, rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}) -> {Nat.is_eq(root, 0n) == False{} : Bool}:
  nz_b(Nat.is_eq(root, 0n), Bool.pick(Nat, F.exists(F.field(xs, T.Space{}, root)), 2n, Bool.pick(Nat, F.exists(F.field(xs, T.Folder{}, root)), 3n, Bool.pick(Nat, F.exists(F.field(xs, T.Page{}, root)), 4n, 0n))), rk)

def fdx(+cs: List<&2, Nat>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, +inr: {Sub.nat_member(cs, F.relation_code(rel)) == True{} : Bool}, fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}) -> {F.field(L1, rel, id) == F.field(L2, rel, id) : Maybe<&2, Nat>}:
  %TS.field_proj(cs, L1, rel, id, inr) : {_ == F.field(L2, rel, id) : Maybe<&2, Nat>}
  %Equal.sym(List<&2, T.Fact>, P.proj(cs, L1), P.proj(cs, L2), fr) : {F.field(_, rel, id) == F.field(L2, rel, id) : Maybe<&2, Nat>}
  TS.field_proj(cs, L2, rel, id, inr)

# A permitted move has its shape and either does not widen or is managed.
def ok_of(actor: T.Actor, +xs: List<&2, T.Fact>, +root: Nat, +d: Nat, +at: Nat, dp: {C.decision(xs, actor, T.MoveResource{root, d}, at) == T.Permit{} : T.Decision}) -> {Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, actor, T.Manage{}, root)) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      +g1 = Ox.gate_inv(Sub.active(xs, u), Auth.move(xs, T.Person{u}, root, d, at), T.Forbidden{}, dp)
      +rq = Ox.gate_inv(Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)), D.require(Auth.can(xs, T.Person{u}, T.MoveContent{}, root) && Auth.can(xs, T.Person{u}, T.Create{}, d) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, T.Person{u}, T.Manage{}, root))), T.Invalid{}, g1)
      Ox.and_true(Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)), Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, T.Person{u}, T.Manage{}, root), UD.gate_b(Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)), D.require(Auth.can(xs, T.Person{u}, T.MoveContent{}, root) && Auth.can(xs, T.Person{u}, T.Create{}, d) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, T.Person{u}, T.Manage{}, root))), T.Invalid{}, g1), L.and_r(Auth.can(xs, T.Person{u}, T.MoveContent{}, root) && Auth.can(xs, T.Person{u}, T.Create{}, d), Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, T.Person{u}, T.Manage{}, root), UD.gate_b(Auth.can(xs, T.Person{u}, T.MoveContent{}, root) && Auth.can(xs, T.Person{u}, T.Create{}, d) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, T.Person{u}, T.Manage{}, root)), T.Permit{}, T.Forbidden{}, rq)))
    case T.Token{+a}:
      +g1 = Ox.gate_inv(F.exists(Sub.actor_owner(xs, T.Token{a})), Auth.move(xs, T.Token{a}, root, d, at), T.Forbidden{}, dp)
      +rq = Ox.gate_inv(Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)), D.require(Auth.can(xs, T.Token{a}, T.MoveContent{}, root) && Auth.can(xs, T.Token{a}, T.Create{}, d) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, T.Token{a}, T.Manage{}, root))), T.Invalid{}, g1)
      Ox.and_true(Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)), Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, T.Token{a}, T.Manage{}, root), UD.gate_b(Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)), D.require(Auth.can(xs, T.Token{a}, T.MoveContent{}, root) && Auth.can(xs, T.Token{a}, T.Create{}, d) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, T.Token{a}, T.Manage{}, root))), T.Invalid{}, g1), L.and_r(Auth.can(xs, T.Token{a}, T.MoveContent{}, root) && Auth.can(xs, T.Token{a}, T.Create{}, d), Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, T.Token{a}, T.Manage{}, root), UD.gate_b(Auth.can(xs, T.Token{a}, T.MoveContent{}, root) && Auth.can(xs, T.Token{a}, T.Create{}, d) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, T.Token{a}, T.Manage{}, root)), T.Permit{}, T.Forbidden{}, rq)))
    case T.Sync{}:
      Ox.rp_absurd({Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, T.Sync{}, T.Manage{}, root)) == True{} : Bool}, T.Forbidden{}, dp)
    case T.SignIn{}:
      Ox.rp_absurd({Tree.alive(xs, root) && Nat.is_ge(Tree.node_kind(xs, root), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) && Bool.not(Tree.beneath(xs, root, d)) && (Bool.not(Ex.widens(xs, root, d, at)) || Auth.can(xs, T.SignIn{}, T.Manage{}, root)) == True{} : Bool}, T.Forbidden{}, dp)
