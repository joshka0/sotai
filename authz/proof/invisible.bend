import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/authority.bend as Auth
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./roles-basic.bend as RB
import ./dead.bend as Dead
import ./facts-lib.bend as FL
import ./directory.bend as Dir

def zero_of_lt1(x: Nat, e: {Nat.is_ge(x, 1n) == False{} : Bool}) -> {x == 0n : Nat}:
  match x:
    case 0n:
      {==}
    case 1n+p:
      L.clash({1n+p == 0n : Nat}, Nat.is_ge(p, 0n), N.ge_zero(p), e)

# An unreadable target permits nothing to the same request.
def unread_can(+xs: List<&2, T.Fact>, +q: T.Request, action: T.Action, +t: Nat, e: {V.can(xs, q, T.Read{}, t) == False{} : Bool}) -> {V.can(xs, q, action, t) == False{} : Bool}:
  RB.can_zero(xs, q, action, t, zero_of_lt1(V.role(xs, q, t), e))

def vis_cases(al: Bool, cr: Bool, -ka: Bool, -G: Type, e: {al && (cr || ka) == False{} : Bool}, f1: {al == False{} : Bool} -> G, f2: {al == True{} : Bool} -> {cr == False{} : Bool} -> G) -> G:
  match al cr:
    case False{} _:
      f1({==})
    case True{} False{}:
      f2({==})({==})
    case True{} True{}:
      L.absurd(G, e)

# An invisible target permits nothing to a person.
def invis_person(+xs: List<&2, T.Fact>, +u: Nat, +action: T.Action, +t: Nat, e: {V.visible(xs, T.Request{T.User{u}, 0n, None{}}, t) == False{} : Bool}) -> {V.can(xs, T.Request{T.User{u}, 0n, None{}}, action, t) == False{} : Bool}:
  unread_can(xs, T.Request{T.User{u}, 0n, None{}}, action, t, e)

def invis_can(+xs: List<&2, T.Fact>, actor: T.Actor, action: T.Action, +t: Nat, e: {Auth.visible(xs, actor, t) == False{} : Bool}) -> {Auth.can(xs, actor, action, t) == False{} : Bool}:
  match actor:
    case T.Person{+u}:
      invis_person(xs, u, action, t, e)
    case T.Token{+a}:
      unread_can(xs, T.Request{T.Agent{a}, 0n, None{}}, action, t, e)
    case T.Sync{}:
      unread_can(xs, T.Request{T.Anonymous{}, 0n, None{}}, action, t, e)
    case T.SignIn{}:
      unread_can(xs, T.Request{T.Anonymous{}, 0n, None{}}, action, t, e)

def alive_kind0(+xs: List<&2, T.Fact>, +m: Nat, ek: {Tree.node_kind(xs, m) == 0n : Nat}) -> {Tree.alive(xs, m) == False{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(xs, m), 0n, ek) : {Bool.and(Bool.and(Nat.is_gt(_, 0n), Bool.not(F.flag(xs, T.Tombstone{}, m))), Bool.pick(Unit -> Bool, Nat.is_eq(m, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(List.length(&2, T.Fact, xs), xs, Tree.parent(xs, m)))(Unit{})) == False{} : Bool}
  {==}

# A missing node is invisible to every actor.
def missing_invis(+xs: List<&2, T.Fact>, actor: T.Actor, +m: Nat, +ek: {Tree.node_kind(xs, m) == 0n : Nat}) -> {Auth.visible(xs, actor, m) == False{} : Bool}:
  match actor:
    case T.Person{+u}:
      RB.can_zero(xs, T.Request{T.User{u}, 0n, None{}}, T.Read{}, m, Dead.role_dead(xs, T.Request{T.User{u}, 0n, None{}}, m, alive_kind0(xs, m, ek)))
    case T.Token{+a}:
      RB.can_zero(xs, T.Request{T.Agent{a}, 0n, None{}}, T.Read{}, m, Dead.role_dead(xs, T.Request{T.Agent{a}, 0n, None{}}, m, alive_kind0(xs, m, ek)))
    case T.Sync{}:
      RB.can_zero(xs, T.Request{T.Anonymous{}, 0n, None{}}, T.Read{}, m, Dead.role_dead(xs, T.Request{T.Anonymous{}, 0n, None{}}, m, alive_kind0(xs, m, ek)))
    case T.SignIn{}:
      RB.can_zero(xs, T.Request{T.Anonymous{}, 0n, None{}}, T.Read{}, m, Dead.role_dead(xs, T.Request{T.Anonymous{}, 0n, None{}}, m, alive_kind0(xs, m, ek)))
